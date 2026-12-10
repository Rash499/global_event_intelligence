"""Shared models and small utilities for intelligence API route modules."""

from __future__ import annotations
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from datetime import datetime, timedelta, timezone


def _iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).isoformat()


class RelationshipVerificationRequest(BaseModel):
    verification_status: str


class AlertRuleRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=2, max_length=120)
    enabled: bool = True
    country_code: str | None = None
    country_codes: list[str] | None = Field(None, max_length=100)
    latitude: float | None = Field(None, ge=-90, le=90)
    longitude: float | None = Field(None, ge=-180, le=180)
    radius_km: float | None = Field(None, gt=0, le=20000)
    exclude_keywords: str | None = Field(None, max_length=2000)
    min_corroboration: int | None = Field(None, ge=1, le=10000)
    min_source_tier: int | None = Field(None, ge=1, le=4)
    allow_low_tier_source: bool = False
    category: str | None = None
    subcategory: str | None = None
    min_severity: float | None = Field(None, ge=0, le=10)
    min_confidence: float | None = Field(None, ge=0, le=1)
    min_importance: float | None = Field(None, ge=0, le=100)
    min_magnitude: float | None = Field(None, ge=0, le=10)
    event_state: str | None = None
    entity: str | None = None
    keywords: str | None = None
    # Phase 10 watchlists: silence after firing, and/or watch every
    # event that joins a situation.
    quiet_hours: int = Field(default=0, ge=0, le=720)
    situation_id: int | None = None


def _channel_secret_key(channel: str, key: str) -> bool:
    normalized = key.lower()
    if any(fragment in normalized for fragment in ("token", "secret", "password", "private_key")):
        return True
    return (channel == "webhook" and key == "url") or (channel == "ntfy" and key == "topic_url")
