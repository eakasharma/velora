"""Venture validation endpoints: 5-salon pilots, 28-owner discovery, competitors, and SaaS P&L."""

from __future__ import annotations

from fastapi import APIRouter, Query

from app.engines.venture import (
    build_business_model_projection,
    build_discovery_report,
    build_pilot_cohort_report,
    build_saas_competitors_report,
)

router = APIRouter(prefix="/api/venture", tags=["venture"])


@router.get("/pilots")
def get_pilots() -> dict:
    return build_pilot_cohort_report()


@router.get("/discovery")
def get_discovery() -> dict:
    return build_discovery_report()


@router.get("/competitors")
def get_saas_competitors() -> dict:
    return build_saas_competitors_report()


@router.get("/business-model")
def get_business_model(
    monthly_churn_pct: float = Query(default=5.5, ge=1.5, le=15.0),
    blended_cac_inr: float = Query(default=7800.0, ge=2000.0, le=25000.0),
) -> dict:
    return build_business_model_projection(
        monthly_churn_pct=monthly_churn_pct,
        blended_cac_inr=blended_cac_inr,
    )
