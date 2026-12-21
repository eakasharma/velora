"""Multi-salon pilot benchmark, 28-owner discovery WTP analysis, and 24-month SaaS unit economics."""

from __future__ import annotations

import numpy as np
import pandas as pd

from app.core.constants import DISCOVERY_DIR, MARKET_DIR, VELORA_PLANS
from app.core.tenant_store import list_tenants, load_tenant, read_parquet_df
from app.engines.analytics import build_overview_dashboard
from app.schemas import OwnerInterviewSchema, SaasCompetitorSchema


def build_pilot_cohort_report() -> dict:
    rows = []
    sus_scores = []
    wao_rates = []
    for prof in list_tenants():
        if prof.get("pilot_status") == "uploaded_custom":
            continue
        bundle = load_tenant(prof["tenant_id"])
        ov = build_overview_dashboard(bundle)
        base = ov["kpis"]["baseline"]
        pilot = ov["kpis"]["pilot"]
        deltas = ov["kpis"]["deltas"]
        sus_scores.append(float(prof["sus_score"]))
        wao_rates.append(float(prof["wao_sessions_per_week"]))
        rows.append(
            {
                "tenant_id": prof["tenant_id"],
                "name": prof["name"],
                "city": prof["city"],
                "city_tier": prof["city_tier"],
                "format": prof["format"],
                "chairs": prof["chairs"],
                "gst_registered": prof["gst_registered"],
                "previous_tool": prof["previous_tool"],
                "pilot_status": prof["pilot_status"],
                "converted_plan": prof["converted_plan"],
                "pilot_weeks_active": prof["pilot_weeks_active"],
                "onboarding_minutes": prof["onboarding_minutes"],
                "wao_sessions_per_week": prof["wao_sessions_per_week"],
                "sus_score": prof["sus_score"],
                "rev_lift_pct": deltas["rev_per_open_day_lift_pct"],
                "cm_lift_pct": deltas["cm_per_open_day_lift_pct"],
                "atv_lift_pct": deltas["atv_lift_pct"],
                "offpeak_util_baseline_pct": base["offpeak_util_pct"],
                "offpeak_util_pilot_pct": pilot["offpeak_util_pct"],
                "offpeak_util_delta_pp": deltas["offpeak_util_delta_pp"],
                "first_rebook_cancel_baseline_pct": base["first_rebook_cancel_pct"],
                "first_rebook_cancel_pilot_pct": pilot["first_rebook_cancel_pct"],
                "first_rebook_cancel_delta_pp": deltas["first_rebook_cancel_delta_pp"],
                "csat_pilot": pilot["avg_csat"],
                "owner_feedback": prof["owner_feedback"],
            }
        )

    converted = [r for r in rows if r["pilot_status"] == "converted_paid"]
    churned = [r for r in rows if r["pilot_status"] == "churned_week_5"]
    active_mrr = sum(VELORA_PLANS[r["converted_plan"]]["monthly_inr"] for r in converted)

    return {
        "summary": {
            "total_pilot_salons": len(rows),
            "converted_paid_count": len(converted),
            "evaluating_count": sum(1 for r in rows if r["pilot_status"] == "active_evaluating"),
            "churned_count": len(churned),
            "pilot_to_paid_conversion_pct": round(100.0 * len(converted) / max(len(rows), 1), 1),
            "mean_sus_score": round(float(np.mean(sus_scores)), 1),
            "mean_wao_sessions_per_week": round(float(np.mean(wao_rates)), 1),
            "initial_committed_mrr_inr": active_mrr,
            "icp_finding": (
                "Strong PMF in 3-6 chair GST-registered urban studios already using digital billing "
                "(SUS 79-84, +18-24% off-peak uplift). 2-chair paper-register parlours churn due to "
                "daily manual digitization overhead and <Rs 800/mo budget ceiling."
            ),
        },
        "salons": rows,
    }


def _compute_saas_van_westendorp(df: pd.DataFrame) -> dict:
    valid_mask = (
        (df["wtp_too_cheap_inr"] < df["wtp_cheap_inr"])
        & (df["wtp_cheap_inr"] < df["wtp_expensive_inr"])
        & (df["wtp_expensive_inr"] < df["wtp_too_expensive_inr"])
    )
    valid = df[valid_mask].copy()
    discarded = int((~valid_mask).sum())

    grid = np.arange(400, 6200, 50)
    too_cheap = np.array([(valid["wtp_too_cheap_inr"] >= p).mean() * 100.0 for p in grid])
    cheap = np.array([(valid["wtp_cheap_inr"] >= p).mean() * 100.0 for p in grid])
    expensive = np.array([(valid["wtp_expensive_inr"] <= p).mean() * 100.0 for p in grid])
    too_exp = np.array([(valid["wtp_too_expensive_inr"] <= p).mean() * 100.0 for p in grid])

    def _cross(a: np.ndarray, b: np.ndarray) -> int:
        idx = int(np.argmin(np.abs(a - b)))
        return int(grid[idx])

    pmc = _cross(too_cheap, expensive)
    opp = _cross(too_cheap, too_exp)
    idp = _cross(cheap, expensive)
    pme = _cross(cheap, too_exp)

    curve = [
        {
            "price_inr": int(p),
            "too_cheap_pct": round(float(tc), 1),
            "cheap_pct": round(float(ch), 1),
            "expensive_pct": round(float(ex), 1),
            "too_expensive_pct": round(float(te), 1),
        }
        for p, tc, ch, ex, te in zip(
            grid[::4], too_cheap[::4], cheap[::4], expensive[::4], too_exp[::4], strict=True
        )
    ]

    return {
        "total_interviews": int(len(df)),
        "valid_wtp_responses": int(len(valid)),
        "discarded_inconsistent": discarded,
        "point_of_marginal_cheapness_inr": pmc,
        "optimal_price_point_inr": opp,
        "indifference_price_point_inr": idp,
        "point_of_marginal_expensiveness_inr": pme,
        "acceptable_range_inr": [pmc, pme],
        "curve": curve,
    }


def build_discovery_report() -> dict:
    df = OwnerInterviewSchema.validate(read_parquet_df(DISCOVERY_DIR / "owner_interviews.parquet"))

    pain_cols = {
        "pain_retention": "Client Retention & Repeat Drop-Off",
        "pain_weekday_idle": "Weekday Off-Peak Dead Capacity",
        "pain_gst_margins": "Post-Sep 2025 GST Margin Erosion",
        "pain_noshows": "1st-Rebook Cancellations & No-Shows",
        "pain_whatsapp_cost": "WhatsApp Marketing Broadcast Cost",
    }
    pain_summary = [
        {
            "metric": col,
            "label": label,
            "mean_score_5": round(float(df[col].mean()), 2),
            "pct_severe_4_or_5": round(float((df[col] >= 4).mean() * 100.0), 1),
        }
        for col, label in pain_cols.items()
    ]
    pain_summary.sort(key=lambda x: x["mean_score_5"], reverse=True)

    by_city = (
        df.groupby(["city", "city_tier"], as_index=False)
        .agg(
            interviews=("interview_id", "count"),
            avg_chairs=("chair_count", "mean"),
            pilot_interest_pct=("open_to_60d_pilot", lambda s: round(100.0 * s.mean(), 1)),
            median_cheap_wtp=("wtp_cheap_inr", "median"),
            median_expensive_wtp=("wtp_expensive_inr", "median"),
        )
        .sort_values("interviews", ascending=False)
    )
    by_city["avg_chairs"] = by_city["avg_chairs"].round(1)

    software_mix = (
        df.groupby("current_software", as_index=False)
        .agg(count=("interview_id", "count"))
        .sort_values("count", ascending=False)
    )

    interviews_out = df.copy()
    interviews_out["interview_date"] = interviews_out["interview_date"].dt.strftime("%Y-%m-%d")

    return {
        "summary": {
            "total_interviews": int(len(df)),
            "cities_covered": int(df["city"].nunique()),
            "gst_registered_share_pct": round(float(df["gst_registered"].mean() * 100.0), 1),
            "open_to_pilot_pct": round(float(df["open_to_60d_pilot"].mean() * 100.0), 1),
            "icp_3_to_7_chairs_count": int(
                ((df["chair_count"] >= 3) & (df["chair_count"] <= 7)).sum()
            ),
        },
        "pain_ranking": pain_summary,
        "van_westendorp_saas_wtp": _compute_saas_van_westendorp(df),
        "city_breakdown": by_city.to_dict(orient="records"),
        "software_landscape": software_mix.to_dict(orient="records"),
        "interviews": interviews_out.to_dict(orient="records"),
    }


def build_saas_competitors_report() -> dict:
    df = SaasCompetitorSchema.validate(read_parquet_df(MARKET_DIR / "saas_competitors.parquet"))
    velora_row = {
        "platform_name": "Velora (This Venture)",
        "segment_focus": "3-6 chair independent urban studios",
        "entry_monthly_inr": 999,
        "growth_monthly_inr": 2199,
        "billing_model": "Transparent monthly INR tiers + zero setup fee",
        "whatsapp_cost_model": "Zero-markup Meta pass-through + Utility/Marketing router (7.5x savings)",
        "onboarding_setup_inr": 0,
        "supports_gst_cm_pach": True,
        "supports_bayesian_clv": True,
        "supports_panchang_forecast": True,
        "supports_pos_overlay_import": True,
        "core_strength": "Commercial decision engine & overlay analytics without POS rip-and-replace",
        "primary_gap": "Early-stage product; relies on CSV/API export rather than full hardware billing POS",
    }
    return {
        "total_benchmarked": int(len(df)),
        "velora": velora_row,
        "competitors": df.to_dict(orient="records"),
    }


def build_business_model_projection(
    monthly_churn_pct: float = 5.5,
    blended_cac_inr: float = 7800.0,
    starter_share: float = 0.25,
    growth_share: float = 0.60,
    studio_share: float = 0.15,
) -> dict:
    total_share = starter_share + growth_share + studio_share
    s_w, g_w, st_w = (
        starter_share / total_share,
        growth_share / total_share,
        studio_share / total_share,
    )

    blended_arpu = round(
        s_w * VELORA_PLANS["starter"]["monthly_inr"]
        + g_w * VELORA_PLANS["growth"]["monthly_inr"]
        + st_w * VELORA_PLANS["studio"]["monthly_inr"],
        0,
    )
    variable_cogs_per_salon = 385.0
    gross_margin_pct = round(100.0 * (blended_arpu - variable_cogs_per_salon) / blended_arpu, 1)
    gross_profit_per_salon = blended_arpu - variable_cogs_per_salon

    churn_rate = max(monthly_churn_pct / 100.0, 0.01)
    avg_lifetime_months = round(1.0 / churn_rate, 1)
    ltv_inr = round(gross_profit_per_salon * avg_lifetime_months, 0)
    ltv_cac_ratio = round(ltv_inr / max(blended_cac_inr, 1.0), 2)
    cac_payback_months = round(blended_cac_inr / max(gross_profit_per_salon, 1.0), 1)

    # 24-month operating projection starting from 3 converted pilot salons
    salons_active = 3.0
    monthly_adds = [
        3,
        4,
        5,
        6,
        7,
        8,
        9,
        10,
        12,
        13,
        15,
        16,
        18,
        19,
        21,
        22,
        24,
        25,
        27,
        28,
        30,
        32,
        34,
        36,
    ]
    timeline = []
    cum_cash = 0.0
    breakeven_month = None

    for month_idx, new_logos in enumerate(monthly_adds, start=1):
        churned = salons_active * churn_rate
        salons_active = max(1.0, salons_active - churned + new_logos)
        mrr = salons_active * blended_arpu
        gross_profit = salons_active * gross_profit_per_salon
        acq_spend = new_logos * blended_cac_inr
        fixed_opex = 115000.0 if month_idx <= 8 else (195000.0 if month_idx <= 16 else 290000.0)
        ebitda = gross_profit - acq_spend - fixed_opex
        cum_cash += ebitda
        if breakeven_month is None and ebitda >= 0:
            breakeven_month = month_idx

        timeline.append(
            {
                "month": month_idx,
                "active_salons": int(round(salons_active)),
                "new_salons": new_logos,
                "mrr_inr": round(mrr, 0),
                "arr_inr": round(mrr * 12.0, 0),
                "gross_profit_inr": round(gross_profit, 0),
                "cac_spend_inr": round(acq_spend, 0),
                "fixed_opex_inr": round(fixed_opex, 0),
                "monthly_ebitda_inr": round(ebitda, 0),
                "cumulative_cashflow_inr": round(cum_cash, 0),
            }
        )

    return {
        "pricing_tiers": list(VELORA_PLANS.values()),
        "unit_economics": {
            "blended_arpu_inr": blended_arpu,
            "variable_cogs_per_salon_inr": variable_cogs_per_salon,
            "gross_margin_pct": gross_margin_pct,
            "monthly_logo_churn_pct": monthly_churn_pct,
            "avg_customer_lifetime_months": avg_lifetime_months,
            "blended_cac_inr": blended_cac_inr,
            "ltv_inr": ltv_inr,
            "ltv_to_cac_ratio": ltv_cac_ratio,
            "cac_payback_months": cac_payback_months,
            "monthly_breakeven_month": breakeven_month,
            "month_24_mrr_inr": timeline[-1]["mrr_inr"],
            "month_24_arr_inr": timeline[-1]["arr_inr"],
            "month_24_active_salons": timeline[-1]["active_salons"],
        },
        "projection_24m": timeline,
    }
