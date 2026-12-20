"""End-to-end API tests covering multi-tenancy, WhatsApp cost math, CSV ingestion, and venture models."""

from __future__ import annotations

from app.core.tenant_store import clear_memory_tenants
from app.main import app
from fastapi.testclient import TestClient

client = TestClient(app)


def test_health_and_tenant_listing():
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    tenants = client.get("/api/tenants").json()["tenants"]
    assert len(tenants) == 5
    assert {t["tenant_id"] for t in tenants} == {
        "pilot-01-gurugram",
        "pilot-02-pune",
        "pilot-03-bengaluru",
        "pilot-04-jaipur",
        "pilot-05-lucknow",
    }


def test_tenant_isolation_and_path_traversal_rejection():
    assert client.get("/api/tenants/unknown-salon/overview").status_code == 404
    assert client.get("/api/tenants/..%2Fdiscovery/overview").status_code == 404


def test_core_analytics_and_booking_endpoints():
    ov = client.get("/api/tenants/pilot-01-gurugram/overview").json()
    assert ov["kpis"]["deltas"]["offpeak_util_delta_pp"] > 0
    assert ov["kpis"]["deltas"]["first_rebook_cancel_delta_pp"] < 0
    assert len(ov["service_economics"]) == 9

    bk = client.get("/api/tenants/pilot-01-gurugram/bookings").json()
    assert bk["weekly_off"] == "Tuesday"
    assert len(bk["heatmap"]) == 60
    assert len(bk["dead_capacity_slots"]) == 6


def test_customers_detail_and_retention_queue():
    cust = client.get("/api/tenants/pilot-02-pune/customers").json()
    assert cust["total_active_clients"] > 200
    assert len(cust["segments"]) >= 4

    sample_id = cust["clients"][0]["client_id"]
    detail = client.get(f"/api/tenants/pilot-02-pune/customers/{sample_id}").json()
    assert detail["client_id"] == sample_id
    assert len(detail["visit_history"]) >= 1

    ret = client.get("/api/tenants/pilot-02-pune/retention").json()
    assert ret["recoverable_cm_pool_inr"] > 0
    assert len(ret["queue"]) > 0


def test_forecast_campaigns_and_competitors():
    fc = client.get("/api/tenants/pilot-03-bengaluru/forecast?horizon_days=14").json()
    assert len(fc["forecast"]) == 14
    assert fc["model_mase"] > 0
    closed_days = [r for r in fc["forecast"] if not r["is_salon_open"]]
    assert all(r["predicted_visits"] == 0.0 for r in closed_days)

    cmp_studio = client.get("/api/tenants/pilot-01-gurugram/campaigns").json()
    rates = cmp_studio["meta_india_rate_card_oct_2026"]
    assert rates["utility_pre_gst_inr"] == 0.115
    assert rates["marketing_pre_gst_inr"] == 0.8631
    assert rates["arbitrage_multiple"] == 7.5
    assert cmp_studio["cost_comparison"]["monthly_wa_savings_inr"] > 0
    assert len(cmp_studio["campaigns"]) == 4

    bench = client.get("/api/tenants/pilot-03-bengaluru/competitors").json()
    assert len(bench["competitors"]) == 6
    assert len(bench["service_moat_matrix"]) == 9


def test_csv_upload_validation_and_live_workspace():
    clear_memory_tenants()
    template_csv = client.get("/api/ingest/template.csv").text
    res = client.post(
        "/api/ingest/upload",
        data={
            "salon_name": "Kora Test Studio",
            "city": "Mumbai",
            "chairs": "4",
            "weekly_off": "Monday",
            "gst_registered": "true",
        },
        files={"file": ("pos.csv", template_csv.encode("utf-8"), "text/csv")},
    )
    assert res.status_code == 200
    tenant_id = res.json()["tenant_id"]
    assert tenant_id.startswith("uploaded-")

    bad_res = client.post(
        "/api/ingest/upload",
        data={"salon_name": "Broken CSV"},
        files={"file": ("bad.csv", b"a,b\n1,2\n3,4\n5,6\n7,8\n9,10\n", "text/csv")},
    )
    assert bad_res.status_code == 422
    clear_memory_tenants()


def test_venture_pilots_discovery_and_business_model():
    pilots = client.get("/api/venture/pilots").json()
    assert pilots["summary"]["total_pilot_salons"] == 5
    assert pilots["summary"]["converted_paid_count"] == 3
    assert pilots["summary"]["churned_count"] == 1

    disc = client.get("/api/venture/discovery").json()
    assert disc["summary"]["total_interviews"] == 28
    vw = disc["van_westendorp_saas_wtp"]
    assert vw["discarded_inconsistent"] == 1
    assert vw["point_of_marginal_cheapness_inr"] < vw["point_of_marginal_expensiveness_inr"]

    saas_cmp = client.get("/api/venture/competitors").json()
    assert saas_cmp["total_benchmarked"] == 8

    bm = client.get("/api/venture/business-model?monthly_churn_pct=5.5&blended_cac_inr=7800").json()
    ue = bm["unit_economics"]
    assert ue["gross_margin_pct"] > 75.0
    assert ue["ltv_to_cac_ratio"] > 2.5
    assert len(bm["projection_24m"]) == 24
