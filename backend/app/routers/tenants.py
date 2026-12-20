"""Multi-tenant commercial intelligence REST endpoints."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query

from app.core.tenant_store import list_tenants, load_tenant
from app.engines.analytics import build_booking_analysis, build_overview_dashboard
from app.engines.customers import (
    build_client_detail,
    build_customer_intelligence,
    build_retention_queue,
)
from app.engines.forecast_campaigns import (
    build_campaign_studio,
    build_competitor_benchmark,
    build_demand_forecast,
)

router = APIRouter(prefix="/api/tenants", tags=["tenants"])


def _get_bundle_or_404(tenant_id: str):
    try:
        return load_tenant(tenant_id)
    except (FileNotFoundError, ValueError) as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("")
def get_tenants() -> dict:
    return {"tenants": list_tenants()}


@router.get("/{tenant_id}/overview")
def get_overview(tenant_id: str) -> dict:
    return build_overview_dashboard(_get_bundle_or_404(tenant_id))


@router.get("/{tenant_id}/bookings")
def get_bookings(tenant_id: str) -> dict:
    return build_booking_analysis(_get_bundle_or_404(tenant_id))


@router.get("/{tenant_id}/customers")
def get_customers(
    tenant_id: str,
    segment: str | None = Query(default=None),
    limit: int = Query(default=80, ge=10, le=300),
) -> dict:
    return build_customer_intelligence(_get_bundle_or_404(tenant_id), segment=segment, limit=limit)


@router.get("/{tenant_id}/customers/{client_id}")
def get_customer_detail(tenant_id: str, client_id: str) -> dict:
    bundle = _get_bundle_or_404(tenant_id)
    try:
        return build_client_detail(bundle, client_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/{tenant_id}/retention")
def get_retention(tenant_id: str, limit: int = Query(default=40, ge=5, le=150)) -> dict:
    return build_retention_queue(_get_bundle_or_404(tenant_id), limit=limit)


@router.get("/{tenant_id}/forecast")
def get_forecast(tenant_id: str, horizon_days: int = Query(default=14, ge=7, le=30)) -> dict:
    return build_demand_forecast(_get_bundle_or_404(tenant_id), horizon_days=horizon_days)


@router.get("/{tenant_id}/campaigns")
def get_campaigns(tenant_id: str) -> dict:
    return build_campaign_studio(_get_bundle_or_404(tenant_id))


@router.get("/{tenant_id}/competitors")
def get_competitors(tenant_id: str) -> dict:
    return build_competitor_benchmark(_get_bundle_or_404(tenant_id))
