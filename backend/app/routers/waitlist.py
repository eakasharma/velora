"""Cohort waitlist signup and lead storage endpoints."""

from __future__ import annotations

import csv
import logging
import os
import re
import smtplib
import threading
from datetime import UTC, datetime
from email.message import EmailMessage
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks
from pydantic import BaseModel, field_validator

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/waitlist", tags=["waitlist"])

EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")
DATA_FILE = (
    Path("/tmp/waitlist.csv")
    if os.getenv("VERCEL")
    else Path(__file__).resolve().parents[2] / "data" / "waitlist.csv"
)
_WRITE_LOCK = threading.Lock()


class WaitlistSignup(BaseModel):
    email: str
    source: str = "footer"

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if len(cleaned) > 254 or not EMAIL_RE.match(cleaned):
            raise ValueError("Enter a valid email address.")
        return cleaned


def _read_entries() -> list[dict[str, str]]:
    if not DATA_FILE.exists():
        return []
    with DATA_FILE.open("r", encoding="utf-8", newline="") as handle:
        return list(csv.DictReader(handle))


def _send_smtp_notification(subscriber_email: str, source: str, created_at: str) -> None:
    host = (os.getenv("SMTP_HOST") or "").strip()
    user = (os.getenv("SMTP_USER") or "").strip()
    password = (os.getenv("SMTP_PASS") or "").strip()
    notify_to = (os.getenv("WAITLIST_NOTIFY_TO") or "").strip()
    if not (host and user and password and notify_to):
        return

    try:
        port = int((os.getenv("SMTP_PORT") or "587").strip())
        msg = EmailMessage()
        msg["Subject"] = f"Velora Cohort Request: {subscriber_email}"
        msg["From"] = user
        msg["To"] = notify_to
        msg.set_content(
            f"New cohort access request:\n\n"
            f"Email: {subscriber_email}\n"
            f"Source: {source}\n"
            f"Timestamp (UTC): {created_at}\n"
        )

        with smtplib.SMTP(host, port, timeout=6) as smtp:
            smtp.starttls()
            smtp.login(user, password)
            smtp.send_message(msg)
    except Exception:
        logger.exception("Failed to send waitlist SMTP alert")


@router.post("")
def register_waitlist_email(
    payload: WaitlistSignup, background_tasks: BackgroundTasks
) -> dict[str, object]:
    now_iso = datetime.now(UTC).isoformat(timespec="seconds")

    with _WRITE_LOCK:
        try:
            DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
            existing = _read_entries()
            if any(row.get("email", "").lower() == payload.email for row in existing):
                return {
                    "status": "already_registered",
                    "email": payload.email,
                    "message": "This email is already on the cohort list.",
                }

            write_header = not DATA_FILE.exists() or DATA_FILE.stat().st_size == 0
            with DATA_FILE.open("a", encoding="utf-8", newline="") as handle:
                writer = csv.DictWriter(handle, fieldnames=["timestamp_utc", "email", "source"])
                if write_header:
                    writer.writeheader()
                writer.writerow(
                    {
                        "timestamp_utc": now_iso,
                        "email": payload.email,
                        "source": payload.source,
                    }
                )
        except OSError:
            logger.exception("Could not persist waitlist entry to %s", DATA_FILE)

    if os.getenv("VERCEL"):
        _send_smtp_notification(payload.email, payload.source, now_iso)
    else:
        background_tasks.add_task(_send_smtp_notification, payload.email, payload.source, now_iso)

    return {
        "status": "registered",
        "email": payload.email,
        "message": "Request received. We will reach out with onboarding details.",
    }


@router.get("")
def list_waitlist_entries() -> dict[str, object]:
    try:
        entries = _read_entries()
    except OSError:
        entries = []
    return {"count": len(entries), "entries": entries}
