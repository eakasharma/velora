"""Validation suite for multi-tenant pilot workspaces, discovery interviews, and market benchmarks."""

from __future__ import annotations

import json

from app.core.constants import DISCOVERY_DIR, MARKET_DIR, TENANTS_DIR
from app.core.tenant_store import read_parquet_df
from app.schemas import (
    OwnerInterviewSchema,
    SaasCompetitorSchema,
    TenantCapacitySchema,
    TenantCatalogSchema,
    TenantCompetitorSchema,
    TenantTransactionsSchema,
)

EXPECTED_TENANTS = [
    "pilot-01-gurugram",
    "pilot-02-pune",
    "pilot-03-bengaluru",
    "pilot-04-jaipur",
    "pilot-05-lucknow",
]


def test_all_five_tenant_workspaces_validate():
    found = sorted(p.name for p in TENANTS_DIR.iterdir() if p.is_dir())
    assert found == sorted(EXPECTED_TENANTS)

    statuses = {}
    for slug in EXPECTED_TENANTS:
        tdir = TENANTS_DIR / slug
        profile = json.loads((tdir / "profile.json").read_text(encoding="utf-8"))
        statuses[slug] = profile["pilot_status"]

        cat = TenantCatalogSchema.validate(read_parquet_df(tdir / "service_catalog.parquet"))
        cap = TenantCapacitySchema.validate(read_parquet_df(tdir / "capacity.parquet"))
        tx = TenantTransactionsSchema.validate(read_parquet_df(tdir / "transactions.parquet"))
        cmp_df = TenantCompetitorSchema.validate(read_parquet_df(tdir / "competitors.parquet"))

        assert len(cat) == 9
        assert set(tx["service_id"]).issubset(set(cat["service_id"]))
        assert set(tx["period"]) == {"baseline", "pilot"}
        assert len(cmp_df) == 6
        assert cap[cap["day_of_week"] == profile["weekly_off"]]["active_chairs"].sum() == 0

    assert statuses["pilot-05-lucknow"] == "churned_week_5"
    assert sum(1 for v in statuses.values() if v == "converted_paid") == 3


def test_discovery_and_market_datasets_validate():
    interviews = OwnerInterviewSchema.validate(
        read_parquet_df(DISCOVERY_DIR / "owner_interviews.parquet")
    )
    competitors = SaasCompetitorSchema.validate(
        read_parquet_df(MARKET_DIR / "saas_competitors.parquet")
    )

    assert len(interviews) == 28
    assert interviews["city"].nunique() >= 5
    assert len(competitors) == 8
    assert not competitors["supports_gst_cm_pach"].any()
