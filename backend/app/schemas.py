"""Pandera DataFrame schemas for multi-tenant POS ingestion, discovery, and market datasets."""

from __future__ import annotations

import pandas as pd
import pandera.pandas as pa
from pandera.typing import Series

from app.core.constants import (
    VALID_BOOKING_STATUSES,
    VALID_CHANNELS,
    VALID_REBOOK_STAGES,
    VALID_SAC_CODES,
)


class TenantCatalogSchema(pa.DataFrameModel):
    service_id: Series[str] = pa.Field(unique=True)
    service_name: Series[str]
    category: Series[str]
    sac_code: Series[str] = pa.Field(isin=VALID_SAC_CODES)
    duration_hours: Series[float] = pa.Field(gt=0.0, le=8.0)
    net_price_inr: Series[float] = pa.Field(gt=0.0)
    consumable_base_inr: Series[float] = pa.Field(ge=0.0)
    stylist_commission_rate: Series[float] = pa.Field(ge=0.0, le=0.50)
    physical_moat_score: Series[int] = pa.Field(ge=1, le=5)

    @pa.dataframe_check
    def consumables_below_price(cls, df: pd.DataFrame) -> Series[bool]:
        return df["consumable_base_inr"] < df["net_price_inr"]

    class Config:
        coerce = True
        strict = True


class TenantTransactionsSchema(pa.DataFrameModel):
    invoice_id: Series[str]
    line_item_id: Series[str] = pa.Field(unique=True)
    transaction_ts: Series[pa.DateTime]
    period: Series[str] = pa.Field(isin=["baseline", "pilot"])
    client_id: Series[str] = pa.Field(str_matches=r"^CL_[A-Z0-9]{2}_\d{5}$")
    service_id: Series[str]
    stylist_id: Series[str]
    chair_id: Series[str]
    booking_status: Series[str] = pa.Field(isin=VALID_BOOKING_STATUSES)
    rebook_stage: Series[str] = pa.Field(isin=VALID_REBOOK_STAGES)
    acquisition_channel: Series[str] = pa.Field(isin=VALID_CHANNELS)
    discount_inr: Series[float] = pa.Field(ge=0.0)
    net_billed_inr: Series[float] = pa.Field(ge=0.0)
    output_gst_rate: Series[float] = pa.Field(ge=0.0, le=0.18)
    payment_mode: Series[str] = pa.Field(isin=["upi", "card", "cash"])
    csat_score: Series[float] = pa.Field(ge=1.0, le=5.0, nullable=True)

    @pa.dataframe_check
    def zero_revenue_on_non_completed(cls, df: pd.DataFrame) -> Series[bool]:
        non_comp = df["booking_status"] != "completed"
        return (~non_comp) | (df["net_billed_inr"] == 0.0)

    class Config:
        coerce = True
        strict = True


class TenantCapacitySchema(pa.DataFrameModel):
    date: Series[pa.DateTime]
    period: Series[str] = pa.Field(isin=["baseline", "pilot"])
    day_of_week: Series[str]
    hour_of_day: Series[int] = pa.Field(ge=9, le=21)
    active_chairs: Series[int] = pa.Field(ge=0, le=15)
    is_salon_open: Series[bool]

    class Config:
        coerce = True
        strict = True


class TenantCompetitorSchema(pa.DataFrameModel):
    competitor_id: Series[str] = pa.Field(unique=True)
    competitor_name: Series[str]
    tier: Series[str] = pa.Field(isin=["organized_chain", "at_home_app", "local_peer"])
    distance_km: Series[float] = pa.Field(ge=0.0, le=5.0)
    google_rating: Series[float] = pa.Field(ge=1.0, le=5.0)
    review_count: Series[int] = pa.Field(ge=0)
    owner_reply_rate_pct: Series[float] = pa.Field(ge=0.0, le=100.0)
    price_parity_index: Series[float] = pa.Field(gt=40.0, le=250.0)
    primary_threat_category: Series[str]

    class Config:
        coerce = True
        strict = True


class OwnerInterviewSchema(pa.DataFrameModel):
    interview_id: Series[str] = pa.Field(unique=True)
    interview_date: Series[pa.DateTime]
    city: Series[str]
    city_tier: Series[str] = pa.Field(isin=["Tier-1", "Tier-2"])
    format_type: Series[str]
    chair_count: Series[int] = pa.Field(ge=2, le=10)
    monthly_revenue_band_lakh: Series[str]
    gst_registered: Series[bool]
    current_software: Series[str]
    pain_retention: Series[int] = pa.Field(ge=1, le=5)
    pain_weekday_idle: Series[int] = pa.Field(ge=1, le=5)
    pain_gst_margins: Series[int] = pa.Field(ge=1, le=5)
    pain_noshows: Series[int] = pa.Field(ge=1, le=5)
    pain_whatsapp_cost: Series[int] = pa.Field(ge=1, le=5)
    wtp_too_cheap_inr: Series[int] = pa.Field(ge=100)
    wtp_cheap_inr: Series[int] = pa.Field(ge=200)
    wtp_expensive_inr: Series[int] = pa.Field(ge=300)
    wtp_too_expensive_inr: Series[int] = pa.Field(ge=400)
    open_to_60d_pilot: Series[bool]
    primary_blocker: Series[str]
    verbatim_note: Series[str]

    class Config:
        coerce = True
        strict = True


class SaasCompetitorSchema(pa.DataFrameModel):
    platform_name: Series[str] = pa.Field(unique=True)
    segment_focus: Series[str]
    entry_monthly_inr: Series[int] = pa.Field(ge=0)
    growth_monthly_inr: Series[int] = pa.Field(ge=0)
    billing_model: Series[str]
    whatsapp_cost_model: Series[str]
    onboarding_setup_inr: Series[int] = pa.Field(ge=0)
    supports_gst_cm_pach: Series[bool]
    supports_bayesian_clv: Series[bool]
    supports_panchang_forecast: Series[bool]
    supports_pos_overlay_import: Series[bool]
    core_strength: Series[str]
    primary_gap: Series[str]

    class Config:
        coerce = True
        strict = True
