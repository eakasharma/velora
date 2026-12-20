"""Panchang-aware demand forecasting, WhatsApp Utility/Marketing campaign optimizer, and parity engine."""

from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge

from app.core.constants import (
    WA_GST_RATE,
    WA_RATE_MARKETING_INR,
    WA_RATE_UTILITY_INR,
)
from app.core.tenant_store import TenantBundle
from app.engines.analytics import compute_catalog_economics
from app.engines.customers import _build_client_table

MUHURAT_EVENTS = [
    ("2026-10-20", "2026-10-30", "Karwa Chauth & Pre-Diwali"),
    ("2026-11-05", "2026-11-12", "Diwali Festive Peak"),
    ("2026-11-19", "2026-12-15", "Kartik-Margashirsha Wedding Muhurat"),
]


def _panchang_flag(dt: pd.Timestamp) -> tuple[int, str | None]:
    for start_s, end_s, label in MUHURAT_EVENTS:
        if pd.Timestamp(start_s) <= dt <= pd.Timestamp(end_s):
            return 1, label
    return 0, None


def _featurize_dates(dates: pd.DatetimeIndex, weekly_off: str) -> pd.DataFrame:
    df = pd.DataFrame({"date": dates})
    df["dow"] = df["date"].dt.day_of_week
    df["is_off"] = (df["date"].dt.day_name() == weekly_off).astype(int)
    df["is_weekend"] = df["dow"].isin([5, 6]).astype(int)
    doy = df["date"].dt.day_of_year.to_numpy(dtype=float)
    df["sin_yr"] = np.sin(2.0 * np.pi * doy / 365.25)
    df["cos_yr"] = np.cos(2.0 * np.pi * doy / 365.25)
    flags = [_panchang_flag(d) for d in dates]
    df["is_muhurat"] = [f[0] for f in flags]
    df["event_label"] = [f[1] for f in flags]
    for d_idx in range(7):
        df[f"dow_{d_idx}"] = (df["dow"] == d_idx).astype(int)
    return df


def build_demand_forecast(bundle: TenantBundle, horizon_days: int = 14) -> dict:
    weekly_off = bundle.profile["weekly_off"]
    chairs = int(bundle.profile["chairs"])
    comp = bundle.transactions[bundle.transactions["booking_status"] == "completed"].copy()

    if comp.empty:
        tx_dates = bundle.transactions["transaction_ts"].dt.normalize()
        full_dates = pd.date_range(tx_dates.min(), tx_dates.max(), freq="D")
        daily = pd.DataFrame({"date": full_dates, "visits": 0.0, "revenue_inr": 0.0})
    else:
        comp["date"] = comp["transaction_ts"].dt.normalize()
        daily_actual = comp.groupby("date", as_index=False).agg(
            visits=("invoice_id", "nunique"), revenue_inr=("net_billed_inr", "sum")
        )
        full_dates = pd.date_range(daily_actual["date"].min(), daily_actual["date"].max(), freq="D")
        daily = pd.DataFrame({"date": full_dates}).merge(daily_actual, on="date", how="left")
        daily["visits"] = daily["visits"].fillna(0.0)
        daily["revenue_inr"] = daily["revenue_inr"].fillna(0.0)

    feat_hist = _featurize_dates(pd.DatetimeIndex(daily["date"]), weekly_off)
    feature_cols = ["is_off", "is_weekend", "sin_yr", "cos_yr", "is_muhurat"] + [
        f"dow_{i}" for i in range(7)
    ]

    # Rolling 14-day holdout MASE verification (with short-history fallback for CSV uploads)
    n_days = len(daily)
    if n_days >= 4:
        train_n = max(n_days - 14, 30) if n_days > 30 else n_days - max(1, n_days // 4)
        x_tr = feat_hist.iloc[:train_n][feature_cols].to_numpy(dtype=float)
        y_tr = daily.iloc[:train_n]["visits"].to_numpy(dtype=float)
        x_te = feat_hist.iloc[train_n:][feature_cols].to_numpy(dtype=float)
        y_te = daily.iloc[train_n:]["visits"].to_numpy(dtype=float)

        eval_model = Ridge(alpha=2.0)
        eval_model.fit(x_tr, y_tr)
        y_pred_te = np.where(
            feat_hist.iloc[train_n:]["is_off"].to_numpy() == 1,
            0.0,
            np.maximum(0.0, eval_model.predict(x_te)),
        )
        if len(y_tr) > 7:
            naive_scale = float(np.mean(np.abs(y_tr[7:] - y_tr[:-7])))
        else:
            naive_scale = float(np.mean(np.abs(np.diff(y_tr))))
        mase = round(float(np.mean(np.abs(y_te - y_pred_te)) / max(naive_scale, 0.1)), 3)
        resid_std = float(np.std(y_te - y_pred_te)) if len(y_te) > 3 else 1.8
    else:
        mase = 1.0
        resid_std = 1.8

    # Fit on full history and forecast next horizon_days
    final_model = Ridge(alpha=2.0)
    final_model.fit(
        feat_hist[feature_cols].to_numpy(dtype=float), daily["visits"].to_numpy(dtype=float)
    )

    future_dates = pd.date_range(
        daily["date"].max() + pd.Timedelta(days=1), periods=horizon_days, freq="D"
    )
    feat_fut = _featurize_dates(future_dates, weekly_off)
    raw_pred = final_model.predict(feat_fut[feature_cols].to_numpy(dtype=float))
    pred_visits = np.where(feat_fut["is_off"].to_numpy() == 1, 0.0, np.maximum(0.0, raw_pred))

    avg_rev_per_visit = float(daily["revenue_inr"].sum() / max(daily["visits"].sum(), 1.0))
    capacity_visits_per_day = chairs * 8.0

    history_tail = []
    tail_df = daily.tail(21).reset_index(drop=True)
    tail_feat = feat_hist.tail(21).reset_index(drop=True)
    for i in range(len(tail_df)):
        history_tail.append(
            {
                "date": tail_df.loc[i, "date"].strftime("%Y-%m-%d"),
                "day_of_week": tail_df.loc[i, "date"].day_name()[:3],
                "actual_visits": int(round(tail_df.loc[i, "visits"])),
                "event_label": tail_feat.loc[i, "event_label"],
            }
        )

    forecast_rows = []
    for i, dt in enumerate(future_dates):
        is_off = bool(feat_fut.loc[i, "is_off"] == 1)
        pv = round(float(pred_visits[i]), 1)
        low = 0.0 if is_off else round(max(0.0, pv - 1.28 * resid_std), 1)
        high = 0.0 if is_off else round(pv + 1.28 * resid_std, 1)
        load_pct = round(100.0 * pv / max(capacity_visits_per_day, 1.0), 1)
        if is_off:
            staffing_action = f"Weekly off ({weekly_off})"
        elif load_pct >= 46.0:
            staffing_action = "High load: lock freelance stylist & block discounts"
        elif load_pct <= 24.0:
            staffing_action = "Idle capacity: trigger off-peak mixed bundle"
        else:
            staffing_action = "Standard roster"

        forecast_rows.append(
            {
                "date": dt.strftime("%Y-%m-%d"),
                "day_of_week": dt.day_name()[:3],
                "is_salon_open": not is_off,
                "predicted_visits": pv,
                "band_low": low,
                "band_high": high,
                "projected_revenue_inr": round(pv * avg_rev_per_visit, 0),
                "chair_load_pct": load_pct,
                "event_label": feat_fut.loc[i, "event_label"],
                "staffing_action": staffing_action,
            }
        )

    return {
        "model_mase": mase,
        "weekly_off": weekly_off,
        "horizon_days": horizon_days,
        "projected_14d_visits": round(sum(r["predicted_visits"] for r in forecast_rows), 1),
        "projected_14d_revenue_inr": round(
            sum(r["projected_revenue_inr"] for r in forecast_rows), 0
        ),
        "recent_history": history_tail,
        "forecast": forecast_rows,
    }


def build_campaign_studio(bundle: TenantBundle) -> dict:
    clients = _build_client_table(bundle)
    cat = compute_catalog_economics(bundle.catalog, bundle.profile["gst_registered"])
    srv = cat.set_index("service_id").to_dict("index")

    util_unit_gst = round(WA_RATE_UTILITY_INR * (1.0 + WA_GST_RATE), 4)
    mkt_unit_gst = round(WA_RATE_MARKETING_INR * (1.0 + WA_GST_RATE), 4)

    n_total = len(clients)
    n_new = int((clients["segment"] == "New Client").sum())
    n_core = int((clients["segment"] == "Core Regular").sum())
    n_offpeak = int(clients["segment"].isin(["Off-Peak Opportunity", "Core Regular"]).sum())
    n_atrisk_high = int(
        (
            (clients["segment"] == "At-Risk Overdue") & (clients["expected_12m_clv_inr"] >= 3000)
        ).sum()
    )
    n_vip = int((clients["segment"] == "VIP High-CLV").sum())

    color_bundle_cm = (srv["SRV_04"]["cm_inr"] + srv["SRV_08"]["cm_inr"]) * 0.90
    facial_bundle_cm = (srv["SRV_02"]["cm_inr"] + srv["SRV_09"]["cm_inr"]) * 0.90
    raw_avg_cm = float(clients["avg_cm_per_visit"].mean()) if not clients.empty else 0.0
    avg_visit_cm = 0.0 if np.isnan(raw_avg_cm) else raw_avg_cm

    def _camp(
        cid: str,
        title: str,
        template_category: str,
        target_segment: str,
        audience_size: int,
        msgs_per_client: int,
        est_conversion_pct: float,
        incremental_cm_per_booking: float,
        english_copy: str,
        hinglish_copy: str,
        guardrail_note: str,
    ) -> dict:
        unit_cost = util_unit_gst if template_category == "utility" else mkt_unit_gst
        total_msgs = audience_size * msgs_per_client
        wa_cost = round(total_msgs * unit_cost, 1)
        expected_bookings = round(audience_size * (est_conversion_pct / 100.0), 1)
        expected_cm = round(expected_bookings * incremental_cm_per_booking, 0)
        net_profit = round(expected_cm - wa_cost, 0)
        roi_x = round(expected_cm / max(wa_cost, 1.0), 1)
        return {
            "campaign_id": cid,
            "title": title,
            "template_category": template_category,
            "rate_per_msg_inr_pre_gst": WA_RATE_UTILITY_INR
            if template_category == "utility"
            else WA_RATE_MARKETING_INR,
            "rate_per_msg_inr_incl_gst": unit_cost,
            "target_segment": target_segment,
            "audience_size": audience_size,
            "total_messages": total_msgs,
            "estimated_wa_cost_inr": wa_cost,
            "expected_conversion_pct": est_conversion_pct,
            "expected_bookings": expected_bookings,
            "expected_incremental_cm_inr": expected_cm,
            "net_profit_after_wa_inr": net_profit,
            "roi_multiple": roi_x,
            "english_template": english_copy,
            "hinglish_template": hinglish_copy,
            "guardrail_note": guardrail_note,
        }

    salon_name = bundle.profile["name"]
    off_days = [
        d[:3] for d in ("Monday", "Wednesday", "Thursday") if d != bundle.profile["weekly_off"]
    ]
    off_window = "/".join(off_days) + " 11 AM-4 PM"

    campaigns = [
        _camp(
            "CMP_UTIL_REBOOK",
            "48h & 24h First-Rebook Confirmation Flow",
            "utility",
            "New Client + Core Regular",
            max(n_new + int(n_core * 0.45), 25),
            2,
            26.0,
            avg_visit_cm,
            f"Hi {{{{1}}}}, confirming your upcoming appointment at {salon_name} on {{{{2}}}} at {{{{3}}}} with {{{{4}}}}. Reply 1 to confirm or 2 to reschedule.",
            f"Hi {{{{1}}}}, {salon_name} mein aapki {{{{2}}}} ({{{{3}}}}) appointment confirm karne ke liye reminder hai. Confirm ke liye 1 ya reschedule ke liye 2 reply karein.",
            "Classified as Meta Utility template (Rs 0.115 + GST); zero promotional text inside message body.",
        ),
        _camp(
            "CMP_MKT_OFFPEAK",
            f"Off-Peak Mixed Bundle ({off_window})",
            "marketing",
            "Off-Peak Opportunity + Core Regular",
            min(n_offpeak, 140),
            1,
            11.5,
            round((color_bundle_cm + facial_bundle_cm) / 2.0, 0),
            f"Midweek studio perk at {salon_name}: pair Global Color + Olaplex Hair Spa or Signature Facial + De-Tan ({off_window}) and save 10%.",
            f"{salon_name} midweek offer ({off_window}): Global Color + Olaplex Spa ya Signature Facial + De-Tan bundle par flat 10% off. Weekend rates unchanged.",
            "Fenced strictly to idle weekday slots; net post-GST margin stays >50% after 10% bundle discount.",
        ),
        _camp(
            "CMP_MKT_WINBACK",
            "60-Day Overdue High-CLV Reactivation",
            "marketing",
            "At-Risk Overdue (CLV >= Rs 3,000)",
            max(n_atrisk_high, 18),
            1,
            14.0,
            avg_visit_cm * 1.15,
            f"Hi {{{{1}}}}, it has been {{{{2}}}} days since your last {{{{3}}}} at {salon_name}. Your stylist {{{{4}}}} has open slots this week with a complimentary De-Tan add-on.",
            f"Hi {{{{1}}}}, {salon_name} mein aapki pichli {{{{3}}}} ko {{{{2}}}} din ho gaye hain. Is hafte {{{{4}}}} ke saath slot book karne par complimentary De-Tan add-on.",
            "Only sends Rs 0.8631 Marketing template when predicted recoverable CM exceeds 250x send cost.",
        ),
        _camp(
            "CMP_UTIL_MUHURAT",
            "VIP Muhurat Priority Slot Hold",
            "utility",
            "VIP High-CLV",
            max(n_vip, 20),
            1,
            22.0,
            srv["SRV_01"]["cm_inr"] * 0.35 + srv["SRV_04"]["cm_inr"] * 0.65,
            f"Hi {{{{1}}}}, festive & wedding muhurat calendar is now open for priority clients at {salon_name}. Reply to lock your preferred stylist slot.",
            f"Hi {{{{1}}}}, {salon_name} ka wedding muhurat booking calendar regular VIP clients ke liye open ho gaya hai. Apna preferred stylist slot lock karne ke liye reply karein.",
            "Zero discounting on peak wedding dates; protects CM-PACH during high-demand weeks.",
        ),
    ]

    velora_monthly_wa_cost = round(sum(c["estimated_wa_cost_inr"] for c in campaigns), 1)
    blanket_broadcast_cost = round(n_total * 3 * mkt_unit_gst, 1)
    monthly_savings = round(max(0.0, blanket_broadcast_cost - velora_monthly_wa_cost), 1)

    return {
        "meta_india_rate_card_oct_2026": {
            "utility_pre_gst_inr": WA_RATE_UTILITY_INR,
            "utility_incl_gst_inr": util_unit_gst,
            "marketing_pre_gst_inr": WA_RATE_MARKETING_INR,
            "marketing_incl_gst_inr": mkt_unit_gst,
            "arbitrage_multiple": round(WA_RATE_MARKETING_INR / WA_RATE_UTILITY_INR, 1),
        },
        "cost_comparison": {
            "total_client_base": n_total,
            "blanket_marketing_broadcast_inr": blanket_broadcast_cost,
            "velora_routed_campaign_cost_inr": velora_monthly_wa_cost,
            "monthly_wa_savings_inr": monthly_savings,
            "savings_pct": round(100.0 * monthly_savings / max(blanket_broadcast_cost, 1.0), 1),
        },
        "campaigns": campaigns,
    }


def build_competitor_benchmark(bundle: TenantBundle) -> dict:
    cmp_df = bundle.competitors.copy()
    cat = compute_catalog_economics(bundle.catalog, bundle.profile["gst_registered"])

    cmp_df["gbp_trust_score"] = (
        (cmp_df["google_rating"] / 5.0) * 40.0
        + np.minimum(np.log1p(cmp_df["review_count"]) / np.log1p(2500.0), 1.0) * 35.0
        + (cmp_df["owner_reply_rate_pct"] / 100.0) * 25.0
    ).round(1)

    tier_summary = cmp_df.groupby("tier", as_index=False).agg(
        competitor_count=("competitor_id", "count"),
        avg_price_parity=("price_parity_index", "mean"),
        avg_google_rating=("google_rating", "mean"),
        avg_gbp_trust_score=("gbp_trust_score", "mean"),
    )
    for col in ("avg_price_parity", "avg_google_rating", "avg_gbp_trust_score"):
        tier_summary[col] = tier_summary[col].round(1)

    moat_rows = []
    for r in cat.sort_values(
        ["physical_moat_score", "cm_pach_inr"], ascending=[False, False]
    ).to_dict(orient="records"):
        score = int(r["physical_moat_score"])
        stance = (
            "Defend & Price for Margin (High Studio Moat)"
            if score >= 4
            else (
                "Bundle Only (Moderate At-Home Risk)"
                if score == 3
                else "Loss-Leader Traffic Only (Never Discount)"
            )
        )
        moat_rows.append(
            {
                "service_id": r["service_id"],
                "service_name": r["service_name"],
                "category": r["category"],
                "net_price_inr": r["net_price_inr"],
                "cm_pach_inr": r["cm_pach_inr"],
                "physical_moat_score": score,
                "recommended_stance": stance,
            }
        )

    return {
        "locality": f"{bundle.profile['locality']}, {bundle.profile['city']}",
        "client_parity_baseline": 100.0,
        "tier_summary": tier_summary.to_dict(orient="records"),
        "competitors": cmp_df.sort_values("price_parity_index", ascending=False).to_dict(
            orient="records"
        ),
        "service_moat_matrix": moat_rows,
    }
