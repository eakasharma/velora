"""Commercial constants for Indian salon GST, Meta WhatsApp India rates, and Velora plans."""

from __future__ import annotations

import os
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[3]
DATA_DIR = Path(os.getenv("VELORA_DATA_DIR", str(ROOT_DIR / "data")))
TENANTS_DIR = DATA_DIR / "tenants"
DISCOVERY_DIR = DATA_DIR / "discovery"
MARKET_DIR = DATA_DIR / "market"

# Post-22 September 2025 Indian GST rules for beauty & salon services
OUTPUT_GST_RATE_REGISTERED = 0.05
INPUT_GST_RATE_CONSUMABLES = 0.18
INPUT_GST_RATE_COMMERCIAL_RENT = 0.18

# Meta WhatsApp Business Platform India rate card (effective 1 October 2026, pre-GST INR)
WA_RATE_UTILITY_INR = 0.115
WA_RATE_MARKETING_INR = 0.8631
WA_RATE_SERVICE_EXCESS_INR = 0.115
WA_FREE_SERVICE_MONTHLY_QUOTA = 1000
WA_GST_RATE = 0.18

# Velora SaaS subscription tiers (INR/outlet/month, pre-GST)
VELORA_PLANS = {
    "starter": {
        "name": "Starter",
        "monthly_inr": 999,
        "target_chairs": "2-3 chairs",
        "included_wa_utility": 500,
    },
    "growth": {
        "name": "Growth",
        "monthly_inr": 2199,
        "target_chairs": "3-6 chairs",
        "included_wa_utility": 1500,
    },
    "studio": {
        "name": "Studio",
        "monthly_inr": 3999,
        "target_chairs": "5-10 chairs",
        "included_wa_utility": 3500,
    },
}

VALID_SAC_CODES = ["999721", "999722", "999723"]
VALID_BOOKING_STATUSES = ["completed", "cancelled", "no_show"]
VALID_REBOOK_STAGES = ["not_rebooked", "first_rebook", "second_plus_rebook"]
VALID_CHANNELS = ["walk_in", "google_maps", "instagram", "referral", "whatsapp", "repeat"]
