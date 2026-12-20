"""Post-Sep 2025 GST unit economics, seasonally controlled causal lift, and capacity engine."""

from __future__ import annotations

import duckdb
import numpy as np
import pandas as pd

from app.core.constants import INPUT_GST_RATE_COMMERCIAL_RENT, INPUT_GST_RATE_CONSUMABLES
from app.core.tenant_store import TenantBundle


def compute_catalog_economics(catalog: pd.DataFrame, gst_registered: bool) -> pd.DataFrame:
    df = catalog.copy()
    input_tax_mult = 1.0 + INPUT_GST_RATE_CONSUMABLES
    consumable_effective = df["consumable_base_inr"] * input_tax_mult
    commission_inr = df["net_price_inr"] * df["stylist_commission_rate"]

    legacy_cm = df["net_price_inr"] - df["consumable_base_inr"] - commission_inr
    current_cm = df["net_price_inr"] - consumable_effective - commission_inr

    df["consumable_effective_inr"] = consumable_effective.round(1)
    df["commission_inr"] = commission_inr.round(1)
    df["cm_inr"] = current_cm.round(1)
    df["cm_pct"] = (100.0 * current_cm / df["net_price_inr"]).round(1)
    df["itc_drag_pp"] = (
        (100.0 * (current_cm - legacy_cm) / df["net_price_inr"]).round(2) if gst_registered else 0.0
    )
    df["rev_per_chair_hour"] = (df["net_price_inr"] / df["duration_hours"]).round(0)
    df["cm_pach_inr"] = (current_cm / df["duration_hours"]).round(0)
    return df


def _period_summary(
    con: duckdb.DuckDBPyConnection,
    period_filter: str | None,
    weekly_off: str,
) -> dict[str, float]:
    where_tx = f"AND t.period = '{period_filter}'" if period_filter else ""
    where_cap = f"AND period = '{period_filter}'" if period_filter else ""
    off_days = [d for d in ("Monday", "Wednesday", "Thursday") if d != weekly_off]
    off_days_sql = ", ".join(f"'{d}'" for d in off_days)

    row = (
        con.execute(
            f"""
            WITH open_days AS (
                SELECT
                    COUNT(DISTINCT date) AS n_open_days,
                    SUM(active_chairs) AS avail_hrs
                FROM cap
                WHERE is_salon_open {where_cap}
            ),
            offpeak_avail AS (
                SELECT SUM(active_chairs) AS offpeak_hrs
                FROM cap
                WHERE is_salon_open
                  AND day_of_week IN ({off_days_sql})
                  AND hour_of_day BETWEEN 11 AND 15
                  {where_cap}
            ),
            comp AS (
                SELECT
                    t.invoice_id,
                    t.client_id,
                    t.net_billed_inr,
                    t.discount_inr,
                    t.csat_score,
                    t.acquisition_channel,
                    DAYNAME(t.transaction_ts) AS dow,
                    EXTRACT(HOUR FROM t.transaction_ts) AS hr,
                    c.duration_hours,
                    c.consumable_effective_inr,
                    c.stylist_commission_rate
                FROM tx t
                JOIN cat c ON t.service_id = c.service_id
                WHERE t.booking_status = 'completed' {where_tx}
            ),
            rebook AS (
                SELECT
                    100.0 * COUNT(DISTINCT CASE WHEN booking_status != 'completed' THEN invoice_id END)
                    / NULLIF(COUNT(DISTINCT invoice_id), 0) AS first_rebook_cancel_pct
                FROM tx t
                WHERE t.rebook_stage = 'first_rebook' {where_tx}
            ),
            acq AS (
                SELECT
                    100.0 * COUNT(DISTINCT CASE WHEN acquisition_channel IN ('google_maps', 'whatsapp', 'instagram') THEN invoice_id END)
                    / NULLIF(COUNT(DISTINCT invoice_id), 0) AS digital_acq_pct
                FROM tx t
                WHERE t.booking_status = 'completed'
                  AND t.acquisition_channel != 'repeat'
                  {where_tx}
            )
            SELECT
                o.n_open_days,
                COUNT(DISTINCT c.invoice_id) AS completed_visits,
                COUNT(DISTINCT c.client_id) AS active_clients,
                SUM(c.net_billed_inr) AS total_revenue_inr,
                SUM(c.net_billed_inr) / NULLIF(o.n_open_days, 0) AS rev_per_open_day,
                SUM(c.net_billed_inr) / NULLIF(COUNT(DISTINCT c.invoice_id), 0) AS atv_inr,
                SUM(
                    c.net_billed_inr - c.consumable_effective_inr - (c.net_billed_inr * c.stylist_commission_rate)
                ) AS total_cm_inr,
                SUM(
                    c.net_billed_inr - c.consumable_effective_inr - (c.net_billed_inr * c.stylist_commission_rate)
                ) / NULLIF(o.n_open_days, 0) AS cm_per_open_day,
                100.0 * SUM(c.duration_hours) / NULLIF(o.avail_hrs, 0) AS overall_util_pct,
                100.0 * SUM(
                    CASE WHEN c.dow IN ({off_days_sql}) AND c.hr BETWEEN 11 AND 15
                    THEN c.duration_hours ELSE 0 END
                ) / NULLIF(oa.offpeak_hrs, 0) AS offpeak_util_pct,
                AVG(c.csat_score) AS avg_csat,
                COALESCE(r.first_rebook_cancel_pct, 0.0) AS first_rebook_cancel_pct,
                COALESCE(a.digital_acq_pct, 0.0) AS digital_acq_pct
            FROM comp c, open_days o, offpeak_avail oa, rebook r, acq a
            GROUP BY
                o.n_open_days, o.avail_hrs, oa.offpeak_hrs,
                r.first_rebook_cancel_pct, a.digital_acq_pct
            """
        )
        .df()
        .iloc[0]
    )
    return {k: round(float(v), 2) if pd.notna(v) else 0.0 for k, v in row.items()}


def _compute_seasonal_its_and_sparklines(con: duckdb.DuckDBPyConnection) -> tuple[dict, dict]:
    daily = con.execute(
        """
        WITH open_cap AS (
            SELECT
                date,
                MAX(period) AS period,
                MAX(day_of_week) AS dow,
                SUM(active_chairs) AS avail_hrs
            FROM cap
            WHERE is_salon_open
            GROUP BY date
        ),
        daily_tx AS (
            SELECT
                DATE_TRUNC('day', t.transaction_ts) AS date,
                COUNT(DISTINCT CASE WHEN t.booking_status = 'completed' THEN t.invoice_id END) AS visits,
                COALESCE(SUM(CASE WHEN t.booking_status = 'completed' THEN t.net_billed_inr ELSE 0 END), 0) AS rev_inr,
                COALESCE(SUM(
                    CASE WHEN t.booking_status = 'completed'
                    THEN t.net_billed_inr - c.consumable_effective_inr - (t.net_billed_inr * c.stylist_commission_rate)
                    ELSE 0 END
                ), 0) AS cm_inr,
                COALESCE(SUM(CASE WHEN t.booking_status = 'completed' THEN c.duration_hours ELSE 0 END), 0) AS used_hrs,
                100.0 * COUNT(DISTINCT CASE WHEN t.booking_status != 'completed' THEN t.invoice_id END)
                    / NULLIF(COUNT(DISTINCT t.invoice_id), 0) AS cancel_pct
            FROM tx t
            JOIN cat c ON t.service_id = c.service_id
            GROUP BY 1
        )
        SELECT
            o.date,
            o.period,
            o.dow,
            COALESCE(d.visits, 0) AS visits,
            COALESCE(d.rev_inr, 0.0) AS rev_inr,
            COALESCE(d.cm_inr, 0.0) AS cm_inr,
            ROUND(100.0 * COALESCE(d.used_hrs, 0.0) / NULLIF(o.avail_hrs, 0), 1) AS util_pct,
            ROUND(COALESCE(d.cancel_pct, 0.0), 1) AS cancel_pct
        FROM open_cap o
        LEFT JOIN daily_tx d ON o.date = d.date
        ORDER BY o.date
        """
    ).df()

    daily["dt"] = pd.to_datetime(daily["date"])
    is_weekend = daily["dow"].isin(["Saturday", "Sunday"]).astype(float).to_numpy()
    is_monsoon = daily["dt"].dt.month.isin([7, 8]).astype(float).to_numpy()
    is_festive = (
        (((daily["dt"].dt.month == 10) & (daily["dt"].dt.day >= 20)) | (daily["dt"].dt.month == 11))
        .astype(float)
        .to_numpy()
    )
    is_pilot = (daily["period"] == "pilot").astype(float).to_numpy()

    non_festive_pilot_n = int(np.sum((is_pilot == 1.0) & (is_festive == 0.0)))
    base_n = int(np.sum(is_pilot == 0.0))

    def _fit_lift(y: np.ndarray) -> tuple[float, float]:
        if non_festive_pilot_n >= 5 and base_n >= 14:
            x_mat = np.column_stack([np.ones(len(y)), is_weekend, is_monsoon, is_festive, is_pilot])
            beta, *_ = np.linalg.lstsq(x_mat, y, rcond=None)
            cf_mat = x_mat.copy()
            cf_mat[:, 4] = 0.0
            cf_pilot = float(np.mean(cf_mat[is_pilot == 1.0] @ beta))
            pilot_effect = float(beta[4])
            lift_pct = round(100.0 * pilot_effect / max(cf_pilot, 1.0), 1)
            seasonal_adj_daily = round(
                max(0.0, float(np.mean(y[is_pilot == 0.0])) + pilot_effect), 0
            )
            return lift_pct, seasonal_adj_daily
        base_mean = float(np.mean(y[is_pilot == 0.0])) if base_n > 0 else float(np.mean(y))
        pilot_mean = float(np.mean(y[is_pilot == 1.0])) if np.any(is_pilot == 1.0) else base_mean
        return round(100.0 * (pilot_mean / max(base_mean, 1.0) - 1.0), 1), round(pilot_mean, 0)

    causal_rev_lift_pct, adj_rev_day = _fit_lift(daily["rev_inr"].to_numpy(dtype=float))
    causal_cm_lift_pct, adj_cm_day = _fit_lift(daily["cm_inr"].to_numpy(dtype=float))
    causal_visits_lift_pct, _ = _fit_lift(daily["visits"].to_numpy(dtype=float))

    tail = daily.tail(14)
    sparklines = {
        "dates": [d.strftime("%b %d") for d in tail["dt"]],
        "revenue_inr": [round(float(v), 0) for v in tail["rev_inr"]],
        "cm_inr": [round(float(v), 0) for v in tail["cm_inr"]],
        "utilization_pct": [round(float(v), 1) for v in tail["util_pct"]],
        "cancel_pct": [round(float(v), 1) for v in tail["cancel_pct"]],
    }
    causal = {
        "causal_rev_lift_pct": causal_rev_lift_pct,
        "causal_cm_lift_pct": causal_cm_lift_pct,
        "causal_visits_lift_pct": causal_visits_lift_pct,
        "seasonally_adjusted_rev_per_day": adj_rev_day,
        "seasonally_adjusted_cm_per_day": adj_cm_day,
    }
    return causal, sparklines


def build_overview_dashboard(bundle: TenantBundle) -> dict:
    cat_econ = compute_catalog_economics(bundle.catalog, bundle.profile["gst_registered"])
    con = duckdb.connect(database=":memory:")
    con.register("cat", cat_econ)
    con.register("tx", bundle.transactions)
    con.register("cap", bundle.capacity)

    baseline = _period_summary(con, "baseline", bundle.profile["weekly_off"])
    pilot = _period_summary(con, "pilot", bundle.profile["weekly_off"])
    causal, sparklines = _compute_seasonal_its_and_sparklines(con)

    monthly_df = con.execute(
        """
        SELECT
            STRFTIME(t.transaction_ts, '%Y-%m') AS month,
            MAX(t.period) AS period,
            COUNT(DISTINCT t.invoice_id) AS completed_visits,
            ROUND(SUM(t.net_billed_inr), 0) AS revenue_inr,
            ROUND(SUM(
                t.net_billed_inr - c.consumable_effective_inr - (t.net_billed_inr * c.stylist_commission_rate)
            ), 0) AS net_cm_inr,
            ROUND(SUM(t.net_billed_inr) / NULLIF(COUNT(DISTINCT t.invoice_id), 0), 0) AS atv_inr
        FROM tx t
        JOIN cat c ON t.service_id = c.service_id
        WHERE t.booking_status = 'completed'
        GROUP BY 1
        ORDER BY 1
        """
    ).df()

    service_perf = con.execute(
        """
        SELECT
            c.service_id,
            c.service_name,
            c.category,
            c.duration_hours,
            c.net_price_inr,
            c.cm_pct,
            c.itc_drag_pp,
            c.cm_pach_inr,
            c.physical_moat_score,
            COUNT(*) AS completed_units,
            ROUND(SUM(t.net_billed_inr), 0) AS total_revenue_inr,
            ROUND(SUM(
                t.net_billed_inr - c.consumable_effective_inr - (t.net_billed_inr * c.stylist_commission_rate)
            ), 0) AS total_cm_inr
        FROM tx t
        JOIN cat c ON t.service_id = c.service_id
        WHERE t.booking_status = 'completed'
        GROUP BY 1, 2, 3, 4, 5, 6, 7, 8, 9
        ORDER BY c.cm_pach_inr DESC
        """
    ).df()

    monthly_fixed = float(bundle.profile["monthly_fixed_cost_inr"])
    effective_fixed_with_rent_gst = (
        monthly_fixed * (1.0 + 0.42 * INPUT_GST_RATE_COMMERCIAL_RENT)
        if bundle.profile["gst_registered"]
        else monthly_fixed
    )
    annualized_adj_rev = causal["seasonally_adjusted_rev_per_day"] * 313.0
    annualized_adj_cm = causal["seasonally_adjusted_cm_per_day"] * 313.0
    monthly_pilot_ebitda = (annualized_adj_cm / 12.0) - effective_fixed_with_rent_gst
    monthly_base_ebitda = (
        baseline["cm_per_open_day"] * 313.0 / 12.0
    ) - effective_fixed_with_rent_gst

    raw_rev_lift_pct = round(
        100.0 * (pilot["rev_per_open_day"] / max(baseline["rev_per_open_day"], 1.0) - 1.0), 1
    )
    raw_cm_lift_pct = round(
        100.0 * (pilot["cm_per_open_day"] / max(baseline["cm_per_open_day"], 1.0) - 1.0), 1
    )
    atv_lift_pct = round(100.0 * (pilot["atv_inr"] / max(baseline["atv_inr"], 1.0) - 1.0), 1)

    return {
        "profile": bundle.profile,
        "kpis": {
            "baseline": baseline,
            "pilot": pilot,
            "causal": causal,
            "deltas": {
                "rev_per_open_day_lift_pct": causal["causal_rev_lift_pct"],
                "raw_festive_rev_lift_pct": raw_rev_lift_pct,
                "cm_per_open_day_lift_pct": causal["causal_cm_lift_pct"],
                "raw_festive_cm_lift_pct": raw_cm_lift_pct,
                "atv_lift_pct": atv_lift_pct,
                "overall_util_delta_pp": round(
                    pilot["overall_util_pct"] - baseline["overall_util_pct"], 1
                ),
                "offpeak_util_delta_pp": round(
                    pilot["offpeak_util_pct"] - baseline["offpeak_util_pct"], 1
                ),
                "first_rebook_cancel_delta_pp": round(
                    pilot["first_rebook_cancel_pct"] - baseline["first_rebook_cancel_pct"], 1
                ),
                "digital_acq_delta_pp": round(
                    pilot["digital_acq_pct"] - baseline["digital_acq_pct"], 1
                ),
                "csat_delta": round(pilot["avg_csat"] - baseline["avg_csat"], 2),
            },
            "unit_economics": {
                "monthly_fixed_cost_effective_inr": round(effective_fixed_with_rent_gst, 0),
                "monthly_baseline_ebitda_inr": round(monthly_base_ebitda, 0),
                "monthly_pilot_ebitda_inr": round(monthly_pilot_ebitda, 0),
                "annualized_pilot_revenue_inr": round(annualized_adj_rev, 0),
                "blended_cm_pct": round(
                    100.0 * pilot["total_cm_inr"] / max(pilot["total_revenue_inr"], 1.0), 1
                ),
            },
        },
        "sparklines": sparklines,
        "monthly_trend": monthly_df.to_dict(orient="records"),
        "service_economics": service_perf.to_dict(orient="records"),
    }


def build_booking_analysis(bundle: TenantBundle) -> dict:
    cat_econ = compute_catalog_economics(bundle.catalog, bundle.profile["gst_registered"])
    con = duckdb.connect(database=":memory:")
    con.register("cat", cat_econ)
    con.register("tx", bundle.transactions)
    con.register("cap", bundle.capacity)

    heatmap_df = con.execute(
        """
        WITH avail AS (
            SELECT
                day_of_week,
                hour_of_day,
                SUM(active_chairs) AS avail_chair_hours
            FROM cap
            WHERE is_salon_open
            GROUP BY 1, 2
        ),
        used AS (
            SELECT
                DAYNAME(t.transaction_ts) AS day_of_week,
                CAST(EXTRACT(HOUR FROM t.transaction_ts) AS INTEGER) AS hour_of_day,
                SUM(c.duration_hours) AS used_chair_hours,
                COUNT(DISTINCT t.invoice_id) AS visits,
                SUM(t.net_billed_inr) AS revenue_inr
            FROM tx t
            JOIN cat c ON t.service_id = c.service_id
            WHERE t.booking_status = 'completed'
            GROUP BY 1, 2
        )
        SELECT
            a.day_of_week,
            a.hour_of_day,
            ROUND(COALESCE(u.used_chair_hours, 0.0), 1) AS used_chair_hours,
            a.avail_chair_hours,
            ROUND(100.0 * COALESCE(u.used_chair_hours, 0.0) / NULLIF(a.avail_chair_hours, 0), 1) AS utilization_pct,
            COALESCE(u.visits, 0) AS completed_visits,
            ROUND(COALESCE(u.revenue_inr, 0.0), 0) AS revenue_inr
        FROM avail a
        LEFT JOIN used u
          ON a.day_of_week = u.day_of_week AND a.hour_of_day = u.hour_of_day
        ORDER BY
            CASE a.day_of_week
                WHEN 'Monday' THEN 1 WHEN 'Tuesday' THEN 2 WHEN 'Wednesday' THEN 3
                WHEN 'Thursday' THEN 4 WHEN 'Friday' THEN 5 WHEN 'Saturday' THEN 6 ELSE 7
            END,
            a.hour_of_day
        """
    ).df()

    rebook_audit = con.execute(
        """
        SELECT
            period,
            rebook_stage,
            COUNT(DISTINCT invoice_id) AS total_bookings,
            COUNT(DISTINCT CASE WHEN booking_status = 'completed' THEN invoice_id END) AS completed,
            COUNT(DISTINCT CASE WHEN booking_status = 'cancelled' THEN invoice_id END) AS cancelled,
            COUNT(DISTINCT CASE WHEN booking_status = 'no_show' THEN invoice_id END) AS no_show,
            ROUND(
                100.0 * COUNT(DISTINCT CASE WHEN booking_status != 'completed' THEN invoice_id END)
                / NULLIF(COUNT(DISTINCT invoice_id), 0),
                1
            ) AS leakage_pct
        FROM tx
        GROUP BY 1, 2
        ORDER BY 1, 2
        """
    ).df()

    channel_mix = con.execute(
        """
        SELECT
            period,
            acquisition_channel,
            COUNT(DISTINCT invoice_id) AS completed_visits,
            ROUND(SUM(net_billed_inr), 0) AS revenue_inr
        FROM tx
        WHERE booking_status = 'completed'
        GROUP BY 1, 2
        ORDER BY 1, completed_visits DESC
        """
    ).df()

    payment_mix = con.execute(
        """
        SELECT
            payment_mode,
            COUNT(DISTINCT invoice_id) AS invoices,
            ROUND(SUM(net_billed_inr), 0) AS revenue_inr
        FROM tx
        WHERE booking_status = 'completed'
        GROUP BY 1
        ORDER BY revenue_inr DESC
        """
    ).df()

    dead_slots = (
        heatmap_df.sort_values("utilization_pct", ascending=True).head(6).to_dict(orient="records")
    )
    peak_slots = (
        heatmap_df.sort_values("utilization_pct", ascending=False).head(6).to_dict(orient="records")
    )

    return {
        "weekly_off": bundle.profile["weekly_off"],
        "heatmap": heatmap_df.to_dict(orient="records"),
        "dead_capacity_slots": dead_slots,
        "peak_bottleneck_slots": peak_slots,
        "rebook_leakage_audit": rebook_audit.to_dict(orient="records"),
        "channel_mix": channel_mix.to_dict(orient="records"),
        "payment_mix": payment_mix.to_dict(orient="records"),
    }
