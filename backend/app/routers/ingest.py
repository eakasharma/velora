"""Live POS CSV validation and workspace onboarding endpoints."""

from __future__ import annotations

import io
import re
from typing import Annotated

import pandas as pd
import pandera.errors as pa_errors
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import PlainTextResponse

from app.core.tenant_store import TenantBundle, load_tenant, register_memory_tenant
from app.schemas import TenantCapacitySchema, TenantTransactionsSchema

router = APIRouter(prefix="/api/ingest", tags=["ingest"])


@router.get("/template.csv", response_class=PlainTextResponse)
def download_csv_template() -> str:
    tx = load_tenant("pilot-01-gurugram").transactions
    base = tx[tx["period"] == "baseline"].head(12)
    pilot = tx[tx["period"] == "pilot"].head(13)
    sample = pd.concat([base, pilot], ignore_index=True).copy()
    sample["transaction_ts"] = sample["transaction_ts"].dt.strftime("%Y-%m-%d %H:%M:%S")
    return sample.to_csv(index=False)


@router.post("/upload")
async def upload_pos_csv(
    file: Annotated[UploadFile, File()],
    salon_name: Annotated[str, Form()] = "Custom Uploaded Salon",
    city: Annotated[str, Form()] = "Delhi NCR",
    chairs: Annotated[int, Form(ge=1, le=15)] = 4,
    weekly_off: Annotated[str, Form()] = "Tuesday",
    gst_registered: Annotated[bool, Form()] = True,
) -> dict:
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only .csv files are accepted.")

    raw_bytes = await file.read()
    try:
        df = pd.read_csv(io.BytesIO(raw_bytes), encoding="utf-8-sig")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Unable to parse CSV: {exc}") from exc

    if len(df) < 5:
        raise HTTPException(
            status_code=400, detail="Upload must contain at least 5 transaction rows."
        )

    try:
        df["transaction_ts"] = pd.to_datetime(df["transaction_ts"])
        validated_tx = TenantTransactionsSchema.validate(df)
    except (KeyError, ValueError, pa_errors.SchemaError, pa_errors.SchemaErrors) as exc:
        raise HTTPException(status_code=422, detail=f"Schema validation failed: {exc}") from exc

    validated_tx = validated_tx.sort_values("transaction_ts").reset_index(drop=True)

    # Guarantee both baseline and pilot periods exist so period comparison queries never crash
    if validated_tx["period"].nunique() < 2:
        unique_dates = sorted(validated_tx["transaction_ts"].dt.normalize().unique())
        if len(unique_dates) >= 2:
            split_dt = unique_dates[len(unique_dates) // 2]
            validated_tx["period"] = (
                validated_tx["transaction_ts"]
                .dt.normalize()
                .map(lambda d: "pilot" if d >= split_dt else "baseline")
            )
        else:
            mid = len(validated_tx) // 2
            validated_tx.loc[: mid - 1, "period"] = "baseline"
            validated_tx.loc[mid:, "period"] = "pilot"

    ref = load_tenant("pilot-01-gurugram")
    min_dt = validated_tx["transaction_ts"].min().normalize()
    max_dt = validated_tx["transaction_ts"].max().normalize()

    pilot_tx = validated_tx[validated_tx["period"] == "pilot"]
    pilot_cutoff = pilot_tx["transaction_ts"].min().normalize() if not pilot_tx.empty else max_dt

    cap_start = min_dt - pd.Timedelta(days=1) if pilot_cutoff <= min_dt else min_dt
    all_dates = pd.date_range(cap_start, max_dt, freq="D")

    base_dates = [dt for dt in all_dates if dt < pilot_cutoff]
    pilot_dates = [dt for dt in all_dates if dt >= pilot_cutoff]
    base_has_open = any(dt.day_name() != weekly_off for dt in base_dates)
    pilot_has_open = any(dt.day_name() != weekly_off for dt in pilot_dates)

    cap_rows = []
    for dt in all_dates:
        dow = dt.day_name()
        period = "pilot" if dt >= pilot_cutoff else "baseline"
        if period == "baseline":
            is_open = True if not base_has_open else (dow != weekly_off)
        else:
            is_open = True if not pilot_has_open else (dow != weekly_off)
        for hr in range(10, 20):
            cap_rows.append(
                {
                    "date": dt,
                    "period": period,
                    "day_of_week": dow,
                    "hour_of_day": hr,
                    "active_chairs": chairs if is_open else 0,
                    "is_salon_open": is_open,
                }
            )
    cap_df = TenantCapacitySchema.validate(pd.DataFrame(cap_rows))

    slug_base = re.sub(r"[^a-z0-9]+", "-", salon_name.lower()).strip("-") or "custom-salon"
    tenant_id = f"uploaded-{slug_base[:24]}"

    profile = {
        "tenant_id": tenant_id,
        "name": salon_name,
        "city": city,
        "locality": "Uploaded POS Workspace",
        "city_tier": "Tier-1",
        "format": "Custom Uploaded Salon",
        "chairs": chairs,
        "weekly_off": weekly_off,
        "gst_registered": gst_registered,
        "monthly_fixed_cost_inr": chairs * 58000,
        "pilot_start": pilot_cutoff.strftime("%Y-%m-%d"),
        "pilot_end": max_dt.strftime("%Y-%m-%d"),
        "pilot_status": "uploaded_custom",
        "converted_plan": "growth",
        "pilot_weeks_active": 1,
        "wao_sessions_per_week": 1.0,
        "sus_score": 80.0,
        "onboarding_minutes": 3,
        "previous_tool": "CSV Upload",
        "owner_feedback": [],
    }
    register_memory_tenant(
        tenant_id,
        TenantBundle(
            profile=profile,
            catalog=ref.catalog,
            capacity=cap_df,
            transactions=validated_tx,
            competitors=ref.competitors,
        ),
    )

    return {
        "status": "ingested",
        "tenant_id": tenant_id,
        "rows_validated": int(len(validated_tx)),
        "unique_clients": int(validated_tx["client_id"].nunique()),
        "date_range": [min_dt.strftime("%Y-%m-%d"), max_dt.strftime("%Y-%m-%d")],
    }
