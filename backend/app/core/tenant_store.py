"""Multi-tenant workspace loader with slug validation and live CSV upload isolation."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass

import pandas as pd

from app.core.constants import TENANTS_DIR
from app.schemas import (
    TenantCapacitySchema,
    TenantCatalogSchema,
    TenantCompetitorSchema,
    TenantTransactionsSchema,
)

SLUG_RE = re.compile(r"^[a-z0-9-]+$")


@dataclass(frozen=True)
class TenantBundle:
    profile: dict
    catalog: pd.DataFrame
    capacity: pd.DataFrame
    transactions: pd.DataFrame
    competitors: pd.DataFrame


_MEMORY_TENANTS: dict[str, TenantBundle] = {}


def _validate_slug(tenant_id: str) -> str:
    if not SLUG_RE.match(tenant_id):
        raise ValueError(f"Invalid tenant identifier: {tenant_id}")
    return tenant_id


def register_memory_tenant(tenant_id: str, bundle: TenantBundle) -> None:
    slug = _validate_slug(tenant_id)
    _MEMORY_TENANTS[slug] = bundle


def clear_memory_tenants() -> None:
    _MEMORY_TENANTS.clear()


def list_tenants() -> list[dict]:
    profiles: list[dict] = []
    for path in sorted(TENANTS_DIR.iterdir()):
        profile_path = path / "profile.json"
        if path.is_dir() and profile_path.exists():
            profiles.append(json.loads(profile_path.read_text(encoding="utf-8")))
    for slug, bundle in _MEMORY_TENANTS.items():
        if all(p["tenant_id"] != slug for p in profiles):
            profiles.append(bundle.profile)
    return profiles


def load_tenant(tenant_id: str) -> TenantBundle:
    slug = _validate_slug(tenant_id)
    if slug in _MEMORY_TENANTS:
        return _MEMORY_TENANTS[slug]

    tdir = TENANTS_DIR / slug
    profile_path = tdir / "profile.json"
    if not profile_path.exists():
        raise FileNotFoundError(f"Tenant not found: {slug}")

    profile = json.loads(profile_path.read_text(encoding="utf-8"))
    catalog = TenantCatalogSchema.validate(pd.read_parquet(tdir / "service_catalog.parquet"))
    capacity = TenantCapacitySchema.validate(pd.read_parquet(tdir / "capacity.parquet"))
    transactions = TenantTransactionsSchema.validate(pd.read_parquet(tdir / "transactions.parquet"))
    competitors = TenantCompetitorSchema.validate(pd.read_parquet(tdir / "competitors.parquet"))
    return TenantBundle(
        profile=profile,
        catalog=catalog,
        capacity=capacity,
        transactions=transactions,
        competitors=competitors,
    )
