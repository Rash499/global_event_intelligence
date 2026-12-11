"""Alert channels API routes."""

from __future__ import annotations

import base64
import json
from datetime import datetime, timezone

from fastapi import APIRouter, Body, Depends, HTTPException

from ....database.db import get_connection, write_connection
from ...auth import require_user
from .common import _CHANNEL_SECRET_MASK, _channel_secret_key, _iso

router = APIRouter(tags=["intelligence"])


@router.get("/alerts/web-push/public-key")
def get_web_push_public_key():
    from cryptography.hazmat.primitives.serialization import (
        Encoding,
        NoEncryption,
        PrivateFormat,
        PublicFormat,
    )
    from py_vapid import Vapid

    with write_connection() as conn:
        row = conn.execute("SELECT public_key FROM alert_vapid_keys WHERE id=1").fetchone()
        if row is None:
            vapid = Vapid()
            vapid.generate_keys()
            public_raw = vapid.public_key.public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)
            public_key = base64.urlsafe_b64encode(public_raw).decode("ascii").rstrip("=")
            private_pem = vapid.private_key.private_bytes(
                Encoding.PEM, PrivateFormat.PKCS8, NoEncryption()
            ).decode("ascii")
            conn.execute(
                "INSERT INTO alert_vapid_keys(id,private_key_pem,public_key,created_at) VALUES(1,?,?,?)",
                (private_pem, public_key, _iso(datetime.now(timezone.utc))),
            )
        else:
            public_key = row["public_key"]
    return {"public_key": public_key}


@router.get("/alerts/channels")
def list_alert_channels(user=Depends(require_user)):
    conn = get_connection()
    try:
        rows = [
            dict(row)
            for row in conn.execute(
                "SELECT * FROM notification_channels WHERE user_id=? ORDER BY id", (user["id"],)
            ).fetchall()
        ]
    finally:
        conn.close()
    for row in rows:
        try:
            config = json.loads(row.get("config") or "{}")
        except (TypeError, ValueError):
            config = {}
        row["config"] = {
            key: (_CHANNEL_SECRET_MASK if _channel_secret_key(row["channel"], key) and value else value)
            for key, value in config.items()
        }
    return {"items": rows}


@router.post("/alerts/channels")
def save_alert_channel(payload: dict = Body(...), user=Depends(require_user)):
    from ....alerts.channels import CHANNELS

    channel = payload.get("channel")
    if channel not in CHANNELS:
        raise HTTPException(status_code=422, detail="Unsupported notification channel")
    config = payload.get("config")
    if not isinstance(config, dict):
        raise HTTPException(status_code=422, detail="config must be an object")
    enabled = bool(payload.get("enabled", True))
    now = _iso(datetime.now(timezone.utc))
    with write_connection() as conn:
        existing = conn.execute(
            "SELECT config FROM notification_channels WHERE user_id=? AND channel=?", (user["id"], channel)
        ).fetchone()
        if existing:
            try:
                stored_config = json.loads(existing["config"] or "{}")
            except (TypeError, ValueError):
                stored_config = {}
            for key, value in stored_config.items():
                if _channel_secret_key(channel, key) and (
                    key not in config or config.get(key) == _CHANNEL_SECRET_MASK
                ):
                    config[key] = value
        conn.execute(
            """INSERT INTO notification_channels(user_id,channel,enabled,config,quiet_start,quiet_end,timezone,created_at,updated_at)
            VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,channel) DO UPDATE SET enabled=excluded.enabled,config=excluded.config,
            quiet_start=excluded.quiet_start,quiet_end=excluded.quiet_end,timezone=excluded.timezone,updated_at=excluded.updated_at""",
            (
                user["id"],
                channel,
                int(enabled),
                json.dumps(config),
                payload.get("quiet_start"),
                payload.get("quiet_end"),
                payload.get("timezone") or "UTC",
                now,
                now,
            ),
        )
        row = conn.execute(
            "SELECT id FROM notification_channels WHERE user_id=? AND channel=?", (user["id"], channel)
        ).fetchone()
    return {"id": row["id"], "channel": channel, "enabled": enabled}


@router.post("/alerts/channels/{channel_id}/test")
async def test_alert_channel(channel_id: int, user=Depends(require_user)):
    from ....alerts.delivery import send_alert

    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT * FROM notification_channels WHERE id=? AND user_id=?", (channel_id, user["id"])
        ).fetchone()
    finally:
        conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Notification channel not found")
    result, error, _ = await send_alert(
        {
            "title": "Test notification",
            "severity": 9,
            "event_id": "test",
            "reason": "Channel connectivity test",
        },
        dict(row),
    )
    if result != "sent":
        raise HTTPException(status_code=502, detail=error or "Notification test failed")
    return {"sent": True}
