"""Independent economic verification suite for Velora's 5 pilot studios and venture telemetry."""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.tenant_store import list_tenants, load_tenant  # noqa: E402
from app.engines.analytics import (  # noqa: E402
    INPUT_GST_RATE_COMMERCIAL_RENT,
    INPUT_GST_RATE_CONSUMABLES,
    build_overview_dashboard,
)
from app.engines.venture import (  # noqa: E402
    build_discovery_report,
    build_pilot_cohort_report,
)


def verify_gst_constants() -> dict[str, float]:
    assert INPUT_GST_RATE_COMMERCIAL_RENT == 0.18, (
        f"Expected 18% rent input GST, got {INPUT_GST_RATE_COMMERCIAL_RENT}"
    )
    assert INPUT_GST_RATE_CONSUMABLES == 0.18, (
        f"Expected 18% consumables input GST, got {INPUT_GST_RATE_CONSUMABLES}"
    )
    return {
        "input_gst_rent": INPUT_GST_RATE_COMMERCIAL_RENT,
        "input_gst_consumables": INPUT_GST_RATE_CONSUMABLES,
    }


def verify_tenants() -> list[dict[str, object]]:
    tenants = list_tenants()
    assert len(tenants) == 5, f"Expected 5 pilot tenants, found {len(tenants)}"

    results: list[dict[str, object]] = []
    for meta in tenants:
        tid = meta["tenant_id"]
        bundle = load_tenant(tid)
        ov = build_overview_dashboard(bundle)
        kpis = ov["kpis"]
        base = kpis["baseline"]
        pilot = kpis["pilot"]
        causal = kpis["causal"]
        deltas = kpis["deltas"]
        ue = kpis["unit_economics"]

        # Structural accounting invariants
        assert base["total_revenue_inr"] > 0, f"{tid}: baseline revenue must be positive"
        assert pilot["total_revenue_inr"] > 0, f"{tid}: pilot revenue must be positive"
        assert 0.0 < ue["blended_cm_pct"] < 100.0, (
            f"{tid}: blended CM% out of bounds ({ue['blended_cm_pct']})"
        )

        # Verify contribution margin ratio matches total CM / total revenue within rounding
        computed_base_cm_pct = round(base["total_cm_inr"] / base["total_revenue_inr"] * 100, 1)
        computed_pilot_cm_pct = round(pilot["total_cm_inr"] / pilot["total_revenue_inr"] * 100, 1)
        assert abs(computed_pilot_cm_pct - ue["blended_cm_pct"]) <= 1.0, (
            f"{tid}: pilot CM% {computed_pilot_cm_pct} diverges from blended {ue['blended_cm_pct']}"
        )

        # Verify off-peak delta consistency
        expected_offpeak_delta = round(pilot["offpeak_util_pct"] - base["offpeak_util_pct"], 1)
        assert abs(expected_offpeak_delta - deltas["offpeak_util_delta_pp"]) <= 0.2, (
            f"{tid}: off-peak delta mismatch ({expected_offpeak_delta} vs {deltas['offpeak_util_delta_pp']})"
        )

        # Verify first-rebook cancellation delta consistency
        expected_cancel_delta = round(
            pilot["first_rebook_cancel_pct"] - base["first_rebook_cancel_pct"], 1
        )
        assert abs(expected_cancel_delta - deltas["first_rebook_cancel_delta_pp"]) <= 0.2, (
            f"{tid}: cancel delta mismatch ({expected_cancel_delta} vs {deltas['first_rebook_cancel_delta_pp']})"
        )

        results.append(
            {
                "tenant_id": tid,
                "city": meta.get("city", tid),
                "chairs": meta.get("chairs"),
                "baseline_rev_per_day_inr": base["rev_per_open_day"],
                "pilot_rev_per_day_inr": pilot["rev_per_open_day"],
                "causal_rev_lift_pct": causal["causal_rev_lift_pct"],
                "causal_cm_lift_pct": causal["causal_cm_lift_pct"],
                "offpeak_util_delta_pp": deltas["offpeak_util_delta_pp"],
                "first_rebook_cancel_delta_pp": deltas["first_rebook_cancel_delta_pp"],
                "baseline_cm_pct": computed_base_cm_pct,
                "pilot_cm_pct": computed_pilot_cm_pct,
                "monthly_fixed_cost_inr": ue["monthly_fixed_cost_effective_inr"],
                "monthly_baseline_ebitda_inr": ue["monthly_baseline_ebitda_inr"],
                "monthly_pilot_ebitda_inr": ue["monthly_pilot_ebitda_inr"],
                "monthly_ebitda_delta_inr": round(
                    ue["monthly_pilot_ebitda_inr"] - ue["monthly_baseline_ebitda_inr"], 2
                ),
                "annualized_pilot_revenue_inr": ue["annualized_pilot_revenue_inr"],
            }
        )

    return results


def verify_venture_telemetry() -> dict[str, object]:
    pilots = build_pilot_cohort_report()
    discovery = build_discovery_report()

    p_sum = pilots["summary"]
    d_sum = discovery["summary"]
    wtp_low, wtp_high = discovery["van_westendorp_saas_wtp"]["acceptable_range_inr"]

    assert p_sum["total_pilot_salons"] == 5
    assert 1 <= p_sum["converted_paid_count"] <= p_sum["total_pilot_salons"]
    assert 0.0 < p_sum["mean_sus_score"] <= 100.0
    assert d_sum["total_interviews"] >= 20
    assert 0 < wtp_low < wtp_high

    return {
        "pilot_summary": p_sum,
        "discovery_summary": d_sum,
        "van_westendorp_acceptable_range_inr": [wtp_low, wtp_high],
    }


def main() -> None:
    gst = verify_gst_constants()
    tenants = verify_tenants()
    venture = verify_venture_telemetry()

    payload = {
        "gst_assumptions": gst,
        "tenants": tenants,
        "venture": venture,
    }

    reports_dir = ROOT_DIR / "reports"
    reports_dir.mkdir(parents=True, exist_ok=True)
    out_path = reports_dir / "verified_metrics.json"
    out_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    print("=== VELORA ECONOMIC VERIFICATION PASSED ===")
    print(
        f"GST Input Tax (No-ITC): Rent={gst['input_gst_rent']:.0%}, Consumables={gst['input_gst_consumables']:.0%}"
    )
    print(
        f"{'Tenant':<22} {'Causal Rev':>10} {'Off-Peak':>10} {'1st-Rebook':>11} "
        f"{'Base EBITDA':>13} {'Pilot EBITDA':>13} {'CM %':>7}"
    )
    print("-" * 92)
    for row in tenants:
        print(
            f"{row['tenant_id']:<22} "
            f"{row['causal_rev_lift_pct']:>+9.1f}% "
            f"{row['offpeak_util_delta_pp']:>+8.1f}pp "
            f"{row['first_rebook_cancel_delta_pp']:>+9.1f}pp "
            f"INR {row['monthly_baseline_ebitda_inr']:>9,.0f} "
            f"INR {row['monthly_pilot_ebitda_inr']:>9,.0f} "
            f"{row['pilot_cm_pct']:>6.1f}%"
        )

    p_sum = venture["pilot_summary"]
    wtp = venture["van_westendorp_acceptable_range_inr"]
    print("-" * 92)
    print(
        f"Cohort: {p_sum['converted_paid_count']}/{p_sum['total_pilot_salons']} converted paid | "
        f"Mean SUS: {p_sum['mean_sus_score']} | Committed MRR: INR {p_sum['initial_committed_mrr_inr']:,.0f}"
    )
    print(
        f"Discovery: n={venture['discovery_summary']['total_interviews']} owners | "
        f"Van Westendorp WTP: INR {wtp[0]:,.0f} - INR {wtp[1]:,.0f}/mo"
    )
    print(f"Audit snapshot written to: {out_path}")


if __name__ == "__main__":
    main()
