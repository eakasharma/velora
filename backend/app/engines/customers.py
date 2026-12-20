"""Probabilistic CLV scoring, behavioral customer segmentation, and retention queue."""

from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler

from app.core.tenant_store import TenantBundle
from app.engines.analytics import compute_catalog_economics

SEGMENT_POLICY = {
    "VIP High-CLV": {
        "max_discount_pct": 5,
        "preferred_channel": "WhatsApp Utility + Personal Concierge",
        "offer_playbook": "Priority Muhurat pre-booking and complimentary Olaplex/De-Tan add-on on full-price visits.",
    },
    "Core Regular": {
        "max_discount_pct": 8,
        "preferred_channel": "WhatsApp Utility (Rs 0.115/msg)",
        "offer_playbook": "48h/24h appointment reminders and quarterly prepaid skin/hair care pack.",
    },
    "Off-Peak Opportunity": {
        "max_discount_pct": 10,
        "preferred_channel": "WhatsApp Marketing (Targeted)",
        "offer_playbook": "Mon/Wed/Thu 11 AM-4 PM Guiltinan mixed bundle (Color + Olaplex or Facial + De-Tan).",
    },
    "At-Risk Overdue": {
        "max_discount_pct": 12,
        "preferred_channel": "WhatsApp Marketing (High-CLV Only)",
        "offer_playbook": "Personal win-back nudge anchored to last stylist and exact overdue cycle.",
    },
    "New Client": {
        "max_discount_pct": 10,
        "preferred_channel": "WhatsApp Utility (48h/24h Confirm)",
        "offer_playbook": "Second-visit habit lock within 35 days; eliminate 1st-rebook cancellation drop-off.",
    },
}


def _build_client_table(bundle: TenantBundle) -> pd.DataFrame:
    cat = compute_catalog_economics(bundle.catalog, bundle.profile["gst_registered"])
    tx = bundle.transactions.merge(
        cat[
            [
                "service_id",
                "service_name",
                "category",
                "duration_hours",
                "consumable_effective_inr",
                "stylist_commission_rate",
                "cm_pach_inr",
            ]
        ],
        on="service_id",
        how="left",
    )
    comp = tx[tx["booking_status"] == "completed"].copy()
    comp["line_cm_inr"] = (
        comp["net_billed_inr"]
        - comp["consumable_effective_inr"]
        - (comp["net_billed_inr"] * comp["stylist_commission_rate"])
    )
    comp["is_weekday"] = ~comp["transaction_ts"].dt.day_name().isin(["Saturday", "Sunday"])

    as_of = comp["transaction_ts"].max()
    inv_level = (
        comp.groupby(["client_id", "invoice_id"], as_index=False)
        .agg(
            visit_ts=("transaction_ts", "min"),
            invoice_rev=("net_billed_inr", "sum"),
            invoice_cm=("line_cm_inr", "sum"),
            invoice_hrs=("duration_hours", "sum"),
            is_weekday=("is_weekday", "first"),
            top_service=("service_name", "first"),
            stylist_id=("stylist_id", "first"),
        )
        .sort_values(["client_id", "visit_ts"])
    )

    clients = inv_level.groupby("client_id", as_index=False).agg(
        total_visits=("invoice_id", "nunique"),
        first_visit=("visit_ts", "min"),
        last_visit=("visit_ts", "max"),
        total_spend_inr=("invoice_rev", "sum"),
        total_cm_inr=("invoice_cm", "sum"),
        avg_ticket_inr=("invoice_rev", "mean"),
        avg_cm_per_visit=("invoice_cm", "mean"),
        weekday_share=("is_weekday", "mean"),
        total_hours=("invoice_hrs", "sum"),
        last_service=("top_service", "last"),
        preferred_stylist=("stylist_id", "last"),
    )

    clients["recency_days"] = (as_of - clients["last_visit"]).dt.days.astype(int)
    clients["tenure_days"] = (as_of - clients["first_visit"]).dt.days.clip(lower=1).astype(int)
    clients["avg_gap_days"] = np.where(
        clients["total_visits"] > 1,
        (
            (clients["last_visit"] - clients["first_visit"]).dt.days / (clients["total_visits"] - 1)
        ).clip(lower=14.0),
        42.0,
    )
    clients["cm_pach_inr"] = (
        clients["total_cm_inr"] / clients["total_hours"].clip(lower=0.25)
    ).round(0)

    # Empirical Bayes survival probability p_alive (BG/NBD-aligned hazard decay)
    x = (clients["total_visits"] - 1).to_numpy(dtype=float)
    t_x = ((clients["last_visit"] - clients["first_visit"]).dt.days / 30.0).to_numpy(dtype=float)
    t_obs = (clients["tenure_days"] / 30.0).clip(lower=0.25).to_numpy(dtype=float)
    alpha, a_prior, b_prior = 1.65, 0.55, 2.85
    dropout_odds = (a_prior / (b_prior + np.maximum(x - 1.0, 0.0))) * (
        ((alpha + t_obs) / (alpha + t_x)) ** (x + 1.0)
    )
    p_alive = np.where(
        x == 0, np.exp(-clients["recency_days"].to_numpy() / 75.0), 1.0 / (1.0 + dropout_odds)
    )
    clients["p_alive"] = np.clip(p_alive, 0.05, 0.98).round(3)

    # Gamma-Gamma shrunk expected 12m visits & CLV
    annual_rate = (clients["total_visits"] + 0.8) / (t_obs / 12.0 + 0.35)
    clients["expected_12m_visits"] = (clients["p_alive"] * annual_rate).clip(0.2, 16.0).round(2)
    global_avg_cm = float(clients["avg_cm_per_visit"].mean())
    shrunk_cm = (clients["total_visits"] * clients["avg_cm_per_visit"] + 2.0 * global_avg_cm) / (
        clients["total_visits"] + 2.0
    )
    clients["expected_12m_clv_inr"] = (clients["expected_12m_visits"] * shrunk_cm).round(0)
    clients["clv_low_inr"] = (clients["expected_12m_clv_inr"] * 0.78).round(0)
    clients["clv_high_inr"] = (clients["expected_12m_clv_inr"] * 1.24).round(0)
    clients["overdue_days"] = (
        (clients["recency_days"] - clients["avg_gap_days"]).round(0).astype(int)
    )

    # Behavioral clustering anchored to commercial tiers
    feat_cols = ["total_visits", "recency_days", "avg_ticket_inr", "cm_pach_inr", "weekday_share"]
    if len(clients) >= 15:
        scaler = StandardScaler()
        x_scaled = scaler.fit_transform(clients[feat_cols].fillna(0.0))
        km = KMeans(n_clusters=5, n_init=10, random_state=42)
        clients["cluster_id"] = km.fit_predict(x_scaled)
    else:
        clients["cluster_id"] = 0

    clv_p75 = float(clients["expected_12m_clv_inr"].quantile(0.75))

    def _assign_segment(r: pd.Series) -> str:
        if r["total_visits"] == 1 and r["recency_days"] <= 45:
            return "New Client"
        if r["p_alive"] < 0.48 or r["overdue_days"] >= 22:
            return "At-Risk Overdue"
        if r["expected_12m_clv_inr"] >= clv_p75 and r["avg_ticket_inr"] >= float(
            clients["avg_ticket_inr"].median()
        ):
            return "VIP High-CLV"
        if r["weekday_share"] >= 0.60 and r["total_visits"] >= 2:
            return "Off-Peak Opportunity"
        return "Core Regular"

    clients["segment"] = clients.apply(_assign_segment, axis=1)
    return clients


def build_customer_intelligence(
    bundle: TenantBundle, segment: str | None = None, limit: int = 80
) -> dict:
    clients = _build_client_table(bundle)

    seg_summary = (
        clients.groupby("segment", as_index=False)
        .agg(
            client_count=("client_id", "count"),
            avg_visits=("total_visits", "mean"),
            avg_recency_days=("recency_days", "mean"),
            avg_p_alive=("p_alive", "mean"),
            avg_ticket_inr=("avg_ticket_inr", "mean"),
            total_12m_clv_inr=("expected_12m_clv_inr", "sum"),
            avg_12m_clv_inr=("expected_12m_clv_inr", "mean"),
        )
        .sort_values("total_12m_clv_inr", ascending=False)
    )

    seg_records = []
    total_clients = max(len(clients), 1)
    for row in seg_summary.to_dict(orient="records"):
        policy = SEGMENT_POLICY[row["segment"]]
        seg_records.append(
            {
                "segment": row["segment"],
                "client_count": int(row["client_count"]),
                "client_share_pct": round(100.0 * row["client_count"] / total_clients, 1),
                "avg_visits": round(float(row["avg_visits"]), 1),
                "avg_recency_days": round(float(row["avg_recency_days"]), 1),
                "avg_p_alive": round(float(row["avg_p_alive"]), 2),
                "avg_ticket_inr": round(float(row["avg_ticket_inr"]), 0),
                "avg_12m_clv_inr": round(float(row["avg_12m_clv_inr"]), 0),
                "total_12m_clv_inr": round(float(row["total_12m_clv_inr"]), 0),
                **policy,
            }
        )

    filtered = clients if not segment else clients[clients["segment"] == segment]
    top_clients = filtered.sort_values("expected_12m_clv_inr", ascending=False).head(limit).copy()
    top_clients["last_visit"] = top_clients["last_visit"].dt.strftime("%Y-%m-%d")
    top_clients["first_visit"] = top_clients["first_visit"].dt.strftime("%Y-%m-%d")

    cols = [
        "client_id",
        "segment",
        "total_visits",
        "recency_days",
        "overdue_days",
        "p_alive",
        "avg_ticket_inr",
        "cm_pach_inr",
        "expected_12m_visits",
        "expected_12m_clv_inr",
        "clv_low_inr",
        "clv_high_inr",
        "last_visit",
        "last_service",
        "preferred_stylist",
    ]
    return {
        "total_active_clients": int(len(clients)),
        "total_projected_12m_clv_inr": round(float(clients["expected_12m_clv_inr"].sum()), 0),
        "segments": seg_records,
        "clients": top_clients[cols].to_dict(orient="records"),
    }


def build_client_detail(bundle: TenantBundle, client_id: str) -> dict:
    clients = _build_client_table(bundle)
    match = clients[clients["client_id"] == client_id]
    if match.empty:
        raise KeyError(f"Client not found: {client_id}")

    row = match.iloc[0]
    cat = compute_catalog_economics(bundle.catalog, bundle.profile["gst_registered"])
    hist = (
        bundle.transactions[bundle.transactions["client_id"] == client_id]
        .merge(cat[["service_id", "service_name", "category"]], on="service_id", how="left")
        .sort_values("transaction_ts", ascending=False)
    )
    hist_out = hist[
        [
            "invoice_id",
            "transaction_ts",
            "service_name",
            "category",
            "stylist_id",
            "booking_status",
            "net_billed_inr",
            "discount_inr",
            "csat_score",
        ]
    ].copy()
    hist_out["transaction_ts"] = hist_out["transaction_ts"].dt.strftime("%Y-%m-%d %H:%M")

    policy = SEGMENT_POLICY[str(row["segment"])]
    return {
        "client_id": client_id,
        "segment": str(row["segment"]),
        "total_visits": int(row["total_visits"]),
        "recency_days": int(row["recency_days"]),
        "overdue_days": int(row["overdue_days"]),
        "p_alive": float(row["p_alive"]),
        "expected_12m_clv_inr": float(row["expected_12m_clv_inr"]),
        "clv_interval_inr": [float(row["clv_low_inr"]), float(row["clv_high_inr"])],
        "preferred_stylist": str(row["preferred_stylist"]),
        "policy": policy,
        "visit_history": hist_out.where(pd.notna(hist_out), None).to_dict(orient="records"),
    }


def build_retention_queue(bundle: TenantBundle, limit: int = 40) -> dict:
    clients = _build_client_table(bundle)
    candidates = clients[
        (clients["segment"].isin(["At-Risk Overdue", "New Client"]))
        | ((clients["overdue_days"] >= 8) & (clients["p_alive"] <= 0.72))
    ].copy()

    candidates["recoverable_cm_inr"] = (
        candidates["avg_cm_per_visit"] * candidates["p_alive"].clip(lower=0.18)
    ).round(0)
    candidates = candidates.sort_values("recoverable_cm_inr", ascending=False).head(limit)

    queue = []
    for r in candidates.to_dict(orient="records"):
        seg = r["segment"]
        is_new = seg == "New Client"
        wa_type = "utility" if is_new else "marketing"
        priority = (
            "High"
            if r["recoverable_cm_inr"] >= 750
            else ("Medium" if r["recoverable_cm_inr"] >= 350 else "Standard")
        )
        action = (
            f"Send 48h WhatsApp Utility check-in & second-visit slot lock ({r['last_service']})"
            if is_new
            else f"Send targeted win-back with {r['preferred_stylist']} (max {SEGMENT_POLICY[seg]['max_discount_pct']}% cap)"
        )
        queue.append(
            {
                "client_id": r["client_id"],
                "segment": seg,
                "priority": priority,
                "recency_days": int(r["recency_days"]),
                "overdue_days": int(r["overdue_days"]),
                "p_alive": float(r["p_alive"]),
                "last_service": r["last_service"],
                "preferred_stylist": r["preferred_stylist"],
                "recoverable_cm_inr": float(r["recoverable_cm_inr"]),
                "max_discount_pct": SEGMENT_POLICY[seg]["max_discount_pct"],
                "wa_template_type": wa_type,
                "recommended_action": action,
            }
        )

    return {
        "total_at_risk_clients": int(len(clients[clients["segment"] == "At-Risk Overdue"])),
        "total_new_clients_needing_second_visit": int(
            len(clients[clients["segment"] == "New Client"])
        ),
        "recoverable_cm_pool_inr": round(float(candidates["recoverable_cm_inr"].sum()), 0),
        "queue": queue,
    }
