"""Post-commit delivery dispatcher; never called while the evaluator holds a write transaction."""
from __future__ import annotations

import asyncio
import json
import logging
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from ..database.db import get_connection, write_connection
from .channels import ChannelError, channel_from_config

logger = logging.getLogger(__name__)


def _quiet_now(channel: dict, now: datetime) -> bool:
    start, end = channel.get("quiet_start"), channel.get("quiet_end")
    if not start or not end:
        return False
    try:
        local = now.astimezone(ZoneInfo(channel.get("timezone") or "UTC"))
        current = local.strftime("%H:%M")
        if start == end:
            return True  # equal boundaries explicitly mean all-day quiet hours
        return start <= current < end if start < end else current >= start or current < end
    except (ValueError, KeyError):
        return False


async def send_alert(alert: dict, channel: dict) -> tuple[str, str | None, float | None]:
    """Return delivery status/error/retry delay; transport failures are isolated."""
    try:
        config = json.loads(channel.get("config") or "{}")
        if channel.get("channel") == "web_push":
            key_conn = get_connection()
            try:
                vapid = key_conn.execute("SELECT private_key_pem FROM alert_vapid_keys WHERE id=1").fetchone()
            finally:
                key_conn.close()
            if vapid:
                config["vapid_private_key"] = vapid["private_key_pem"]
        await channel_from_config(channel["channel"], config).send(alert)
        return "sent", None, None
    except ChannelError as exc:
        if channel.get("channel") == "web_push" and exc.status_code in {404, 410} and channel.get("id"):
            with write_connection() as conn:
                conn.execute("UPDATE notification_channels SET enabled=0,updated_at=? WHERE id=?",
                             (datetime.now(timezone.utc).isoformat(), channel["id"]))
        return "failed", str(exc), exc.retry_after
    except Exception as exc:  # failing integrations must never escape to ingestion
        logger.warning("Alert channel send failed channel_id=%s error=%s", channel.get("id"), type(exc).__name__)
        return "failed", "Delivery failed", None


def dispatch_alert(alert_id: int) -> None:
    """Load and deliver one committed alert, recording per-channel attempts."""
    conn = get_connection()
    try:
        row = conn.execute("""SELECT a.*,e.title event_title,r.user_id owner_id
            FROM alerts a LEFT JOIN events e ON e.id=a.event_id
            LEFT JOIN alert_rules r ON r.id=a.rule_id WHERE a.id=?""", (alert_id,)).fetchone()
        if not row:
            return
        alert = dict(row)
        rule_owners = {
            item["user_id"]
            for item in conn.execute(
                """SELECT DISTINCT r.user_id FROM alert_rule_matches m
                   JOIN alert_rules r ON r.id=m.rule_id WHERE m.alert_id=? AND r.user_id IS NOT NULL""",
                (alert_id,),
            ).fetchall()
        }
        if alert.get("rule_id") is not None and alert.get("owner_id") is not None:
            rule_owners.add(alert["owner_id"])
        is_system_alert = alert.get("rule_id") is None
        channel_rows = conn.execute("SELECT * FROM notification_channels WHERE enabled=1 ORDER BY id").fetchall()
        channels = [dict(item) for item in channel_rows if
                    is_system_alert or item["user_id"] is None or item["user_id"] in rule_owners]
    finally:
        conn.close()
    severity = float(alert.get("severity") or 0)
    if severity < 6.5:
        return  # low/medium alerts are grouped by the digest job
    now = datetime.now(timezone.utc)
    for channel in channels:
        previous = get_connection()
        try:
            already_recorded = previous.execute(
                "SELECT 1 FROM alert_deliveries WHERE alert_id=? AND channel_id=? LIMIT 1",
                (alert_id, channel["id"]),
            ).fetchone()
        finally:
            previous.close()
        if already_recorded:
            continue
        deferred = _quiet_now(channel, now) and severity < 8.5
        with write_connection() as conn:
            delivery_id = conn.execute(
                "INSERT INTO alert_deliveries(alert_id,channel_id,status,next_attempt_at,created_at,updated_at) VALUES(?,?,?,?,?,?)",
                (alert_id, channel["id"], "deferred" if deferred else "pending",
                 (now + timedelta(minutes=30)).isoformat() if deferred else None, now.isoformat(), now.isoformat()),
            ).lastrowid
        if deferred:
            continue
        status, error, retry_after = asyncio.run(send_alert(alert, channel))
        attempts = 1
        next_attempt = None
        if status == "failed":
            delay = retry_after or min(3600, 30 * (2 ** attempts))
            next_attempt = (now + timedelta(seconds=delay)).isoformat()
        with write_connection() as conn:
            conn.execute("UPDATE alert_deliveries SET status=?,attempts=?,next_attempt_at=?,last_error=?,updated_at=? WHERE id=?",
                         (status, attempts, next_attempt, error, datetime.now(timezone.utc).isoformat(), delivery_id))


def send_daily_digests() -> int:
    """Send one grouped daily message per enabled user/channel for non-high alerts."""
    now = datetime.now(timezone.utc)
    since = (now - timedelta(days=7)).isoformat()
    conn = get_connection()
    try:
        channels = [dict(row) for row in conn.execute("SELECT * FROM notification_channels WHERE enabled=1").fetchall()]
        pending: dict[tuple[int, int], list[dict]] = {}
        for channel in channels:
            alerts = [dict(row) for row in conn.execute(
                """SELECT a.*,e.title event_title,r.user_id owner_id FROM alerts a
                   LEFT JOIN events e ON e.id=a.event_id LEFT JOIN alert_rules r ON r.id=a.rule_id
                   WHERE a.triggered_at>=? AND COALESCE(a.severity,0)<6.5
                     AND (r.user_id IS NULL OR r.user_id=?)
                     AND NOT EXISTS(SELECT 1 FROM alert_deliveries d WHERE d.alert_id=a.id AND d.channel_id=? AND d.status='sent')
                   ORDER BY a.triggered_at DESC LIMIT 200""", (since, channel.get("user_id"), channel["id"])
            ).fetchall()]
            if alerts:
                pending[(int(channel["id"]), int(channel["user_id"] or 0))] = alerts
    finally:
        conn.close()
    delivered = 0
    for (channel_id, _), alerts in pending.items():
        channel = next(item for item in channels if int(item["id"]) == channel_id)
        if _quiet_now(channel, now):
            continue
        digest = {"title": f"Daily event digest ({len(alerts)} alerts)", "severity": 5,
                  "event_id": "daily-digest", "reason": "\n".join(f"• {item.get('event_title') or item.get('title')} — {item.get('severity', 'n/a')}" for item in alerts)}
        status, error, _ = asyncio.run(send_alert(digest, channel))
        stamp = datetime.now(timezone.utc).isoformat()
        with write_connection() as write:
            for item in alerts:
                write.execute("INSERT INTO alert_deliveries(alert_id,channel_id,status,attempts,last_error,created_at,updated_at) VALUES(?,?,?,?,?,?,?)",
                              (item["id"], channel_id, status, 1, error, stamp, stamp))
        delivered += int(status == "sent")
    return delivered


def retry_due_deliveries() -> int:
    now = datetime.now(timezone.utc)
    conn = get_connection()
    try:
        rows = [dict(row) for row in conn.execute(
            """SELECT d.id delivery_id,d.attempts,d.status delivery_status,a.id alert_id,
                      a.title,a.severity,a.reason,e.title event_title,c.*
               FROM alert_deliveries d JOIN alerts a ON a.id=d.alert_id
               LEFT JOIN events e ON e.id=a.event_id JOIN notification_channels c ON c.id=d.channel_id
               WHERE d.status IN ('failed','deferred') AND d.attempts<5
                 AND d.next_attempt_at<=? AND c.enabled=1
               ORDER BY d.next_attempt_at LIMIT 50""", (now.isoformat(),)
        ).fetchall()]
    finally:
        conn.close()

    deferred_by_channel: dict[int, list[dict]] = {}
    failed_rows: list[dict] = []
    for row in rows:
        channel = {key: row[key] for key in ("id", "channel", "config", "quiet_start", "quiet_end", "timezone")}
        if row["delivery_status"] == "deferred":
            if _quiet_now(channel, now):
                with write_connection() as write:
                    write.execute("UPDATE alert_deliveries SET next_attempt_at=?,updated_at=? WHERE id=?",
                                  ((now + timedelta(minutes=30)).isoformat(), now.isoformat(), row["delivery_id"]))
                continue
            deferred_by_channel.setdefault(int(channel["id"]), []).append(row)
        else:
            failed_rows.append(row)

    for channel_id, deferred in deferred_by_channel.items():
        first = deferred[0]
        channel = {key: first[key] for key in ("id", "channel", "config", "quiet_start", "quiet_end", "timezone")}
        grouped = {"title": f"Deferred event alerts ({len(deferred)} deferred alerts)",
                   "severity": max(float(item.get("severity") or 0) for item in deferred),
                   "event_id": "deferred-digest",
                   "reason": "\n".join(f"• {item.get('event_title') or item.get('title')} — {item.get('severity', 'n/a')}" for item in deferred)}
        status, error, retry_after = asyncio.run(send_alert(grouped, channel))
        attempts = max(int(item["attempts"]) for item in deferred) + 1
        delay = retry_after or min(3600, 30 * (2 ** attempts))
        next_attempt = (now + timedelta(seconds=delay)).isoformat() if status == "failed" and attempts < 5 else None
        with write_connection() as write:
            for item in deferred:
                write.execute("UPDATE alert_deliveries SET status=?,attempts=?,next_attempt_at=?,last_error=?,updated_at=? WHERE id=?",
                              (status, attempts, next_attempt, error, now.isoformat(), item["delivery_id"]))

    for row in failed_rows:
        channel = {key: row[key] for key in ("id", "channel", "config", "quiet_start", "quiet_end", "timezone")}
        alert = {key: row[key] for key in ("alert_id", "title", "severity", "reason", "event_title")}
        alert["id"] = alert.pop("alert_id")
        status, error, retry_after = asyncio.run(send_alert(alert, channel))
        attempts = int(row["attempts"]) + 1
        delay = retry_after or min(3600, 30 * (2 ** attempts))
        next_attempt = (now + timedelta(seconds=delay)).isoformat() if status == "failed" and attempts < 5 else None
        with write_connection() as write:
            write.execute("UPDATE alert_deliveries SET status=?,attempts=?,next_attempt_at=?,last_error=?,updated_at=? WHERE id=?",
                          (status, attempts, next_attempt, error, now.isoformat(), row["delivery_id"]))
    return len(rows)


def send_alert_background(alert_id: int) -> None:
    import threading

    threading.Thread(target=dispatch_alert, args=(alert_id,), daemon=True, name=f"alert-delivery-{alert_id}").start()
