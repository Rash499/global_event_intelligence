"""Alerts intelligence API routes."""

from __future__ import annotations

from fastapi import APIRouter
from fastapi import APIRouter, Body, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, ValidationError
import base64
from datetime import datetime, timedelta, timezone
from ...database.db import get_connection, write_connection
from ..auth import get_optional_user, require_user
import json
from .common import AlertRuleRequest, _channel_secret_key, _iso

router = APIRouter(tags=["intelligence"])

_CHANNEL_SECRET_MASK = "••••••"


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
    from ...alerts.channels import CHANNELS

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
    from ...alerts.delivery import send_alert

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


@router.get("/alerts/preferences")
def get_alert_preferences(user=Depends(get_optional_user)):
    if not user:
        raise HTTPException(status_code=401, detail="Sign in to manage alert sensitivity")
    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT sensitivity FROM user_alert_preferences WHERE user_id=?", (user["id"],)
        ).fetchone()
    finally:
        conn.close()
    return {"sensitivity": row["sensitivity"] if row else "critical_and_high"}


@router.put("/alerts/preferences")
def update_alert_preferences(payload: dict = Body(...), user=Depends(get_optional_user)):
    if not user:
        raise HTTPException(status_code=401, detail="Sign in to manage alert sensitivity")
    sensitivity = payload.get("sensitivity")
    if sensitivity not in {"critical_only", "critical_and_high"}:
        raise HTTPException(status_code=422, detail="Sensitivity must be critical_only or critical_and_high")
    with write_connection() as conn:
        conn.execute(
            """
            INSERT INTO user_alert_preferences(user_id,sensitivity,updated_at) VALUES(?,?,?)
            ON CONFLICT(user_id) DO UPDATE SET sensitivity=excluded.sensitivity,updated_at=excluded.updated_at
        """,
            (user["id"], sensitivity, _iso(datetime.now(timezone.utc))),
        )
    return {"sensitivity": sensitivity}


@router.get("/alerts")
def alerts(
    status: str | None = Query(None, pattern="^(new|acknowledged|resolved|dismissed)$"),
    limit: int = Query(100, ge=1, le=300),
    cursor: int | None = Query(None, ge=1),
    severity: str | None = Query(None, pattern="^(low|medium|high|critical)$"),
    country: str | None = Query(None, max_length=3),
    category: str | None = Query(None, max_length=80),
    rule_id: int | None = Query(None, ge=1),
    since: str | None = Query(None),
    until: str | None = Query(None),
    q: str | None = Query(None, max_length=200),
    user=Depends(get_optional_user),
):
    # Alerts inherit their rule's ownership (QA SEC-01 follow-up):
    # alerts from shared rules (user_id NULL) or rule-less alerts are
    # visible to everyone; alerts from a signed-in user's rule only
    # to that user. Anonymous callers no longer see or mutate other
    # accounts' alerts.
    owner_id = user["id"] if user else -1
    conditions = ["(r.user_id IS NULL OR r.user_id = ?)"]
    params: list = [owner_id]
    if status:
        conditions.append("a.status = ?")
        params.append(status)
    severity_bounds = {"low": (None, 4), "medium": (4, 6.5), "high": (6.5, 8.5), "critical": (8.5, None)}
    if severity:
        lower, upper = severity_bounds[severity]
        if lower is not None:
            conditions.append("a.severity >= ?")
            params.append(lower)
        if upper is not None:
            conditions.append("a.severity < ?")
            params.append(upper)
    for column, value in (
        ("e.country_code", country.upper() if country else None),
        ("e.category", category),
        ("a.rule_id", rule_id),
    ):
        if value is not None:
            conditions.append(f"{column} = ?")
            params.append(value)
    if since:
        conditions.append("a.triggered_at >= ?")
        params.append(since)
    if until:
        conditions.append("a.triggered_at <= ?")
        params.append(until)
    if q:
        conditions.append("(a.title LIKE ? OR e.title LIKE ? OR a.reason LIKE ?)")
        params.extend([f"%{q}%"] * 3)
    if cursor:
        conditions.append("a.id < ?")
        params.append(cursor)
    condition = "WHERE " + " AND ".join(conditions)
    params.append(limit)
    conn = get_connection()
    try:
        rows = [
            dict(row)
            for row in conn.execute(
                f"""
                SELECT a.*, e.title AS event_title, e.category, e.country_code,
                       e.severity AS event_severity, e.confidence AS event_confidence,
                       COALESCE(e.occurred_at, e.event_time) AS occurred_at,
                       r.name AS rule_name
                FROM alerts a
                LEFT JOIN events e ON e.id = a.event_id
                LEFT JOIN alert_rules r ON r.id = a.rule_id
                {condition}
                ORDER BY a.id DESC
                LIMIT ?
                """,
                params,
            ).fetchall()
        ]
        counts = {
            row["status"]: row["count"]
            for row in conn.execute(
                """
                SELECT a.status, COUNT(*) AS count FROM alerts a
                LEFT JOIN alert_rules r ON r.id = a.rule_id
                WHERE (r.user_id IS NULL OR r.user_id = ?)
                GROUP BY a.status
                """,
                (owner_id,),
            ).fetchall()
        }
    finally:
        conn.close()

    for row in rows:
        if isinstance(row.get("evidence"), str):
            try:
                row["evidence"] = json.loads(row["evidence"])
            except (TypeError, ValueError):
                pass
    detail_conn = get_connection()
    try:
        for row in rows:
            row["matched_rules"] = [
                dict(item)
                for item in detail_conn.execute(
                    """SELECT DISTINCT r.id,r.name FROM alert_rules r WHERE r.id=? OR r.id IN
                   (SELECT rule_id FROM alert_rule_matches WHERE alert_id=?) ORDER BY r.id""",
                    (row.get("rule_id"), row["id"]),
                ).fetchall()
            ]
            row["updates"] = [
                dict(item)
                for item in detail_conn.execute(
                    "SELECT id,occurred_at,severity,event_state,country_code,trigger,evidence FROM alert_updates WHERE alert_id=? ORDER BY occurred_at,id",
                    (row["id"],),
                ).fetchall()
            ]
            for update in row["updates"]:
                try:
                    update["evidence"] = json.loads(update.get("evidence") or "{}")
                except (TypeError, ValueError):
                    update["evidence"] = {}
            row["source_links"] = (
                [
                    dict(item)
                    for item in detail_conn.execute(
                        """SELECT DISTINCT ar.title,ar.url,ar.publisher FROM event_articles ea
                   JOIN articles ar ON ar.id=ea.article_id WHERE ea.event_id=? AND ar.url IS NOT NULL
                   ORDER BY ar.published_at DESC LIMIT 10""",
                        (row.get("event_id"),),
                    ).fetchall()
                    if str(item["url"]).startswith(("https://", "http://"))
                ]
                if row.get("event_id")
                else []
            )
    finally:
        detail_conn.close()
    next_cursor = str(rows[-1]["id"]) if len(rows) == limit and rows else None
    return {"items": rows, "by_status": counts, "next_cursor": next_cursor}


@router.get("/alerts/diagnostics")
def alert_diagnostics(limit: int = Query(25, ge=1, le=100)):
    conn = get_connection()
    try:
        runs = [
            dict(row)
            for row in conn.execute(
                "SELECT * FROM alert_evaluations ORDER BY id DESC LIMIT ?", (limit,)
            ).fetchall()
        ]
    finally:
        conn.close()
    for run in runs:
        try:
            run["rejection_counts"] = json.loads(run.get("rejection_counts") or "{}")
        except (TypeError, ValueError):
            run["rejection_counts"] = {}
    return {"items": runs}


@router.get("/alerts/explain")
def explain_alert_decision(event_id: int, rule_id: int, user=Depends(get_optional_user)):
    from ...alerts.evaluator import _matches, _event_activity_time, _parse_time, alert_gate_decision
    from ...config import get_settings

    owner_id = user["id"] if user else -1
    conn = get_connection()
    try:
        rule_row = conn.execute(
            "SELECT * FROM alert_rules WHERE id=? AND (user_id IS NULL OR user_id=?)",
            (rule_id, owner_id),
        ).fetchone()
        event_row = conn.execute("SELECT * FROM events WHERE id=?", (event_id,)).fetchone()
        if not rule_row or not event_row:
            raise HTTPException(status_code=404, detail="Event or alert rule not found")
        event = dict(event_row)
        event["_entity_names"] = [
            row["name"]
            for row in conn.execute(
                """SELECT e.name FROM event_entity_mentions m JOIN entities e ON e.id=m.entity_id WHERE m.event_id=?
               UNION ALL SELECT ea.alias AS name FROM event_entity_mentions m JOIN entity_aliases ea ON ea.entity_id=m.entity_id WHERE m.event_id=?""",
                (event_id, event_id),
            ).fetchall()
        ]
        source = conn.execute(
            "SELECT COUNT(*) n,MIN(a.source_tier) tier FROM event_articles ea JOIN articles a ON a.id=ea.article_id WHERE ea.event_id=?",
            (event_id,),
        ).fetchone()
        suppression = conn.execute(
            "SELECT suppressed_until FROM alert_event_suppressions WHERE event_id=?", (event_id,)
        ).fetchone()
        rule = dict(rule_row)
    finally:
        conn.close()
    matched, reasons = _matches(rule, event)
    if not matched:
        return {
            "event_id": event_id,
            "rule_id": rule_id,
            "would_fire": False,
            "rejected_by": "rule_match",
            "details": reasons,
        }
    suppressed_until = _parse_time(suppression["suppressed_until"]) if suppression else None
    if suppressed_until and suppressed_until > datetime.now(timezone.utc):
        return {
            "event_id": event_id,
            "rule_id": rule_id,
            "would_fire": False,
            "rejected_by": "event_dedup",
            "details": reasons,
        }
    allowed, gate = alert_gate_decision(
        event,
        now=datetime.now(timezone.utc),
        source_tier=source["tier"] or "undeclared",
        has_news_source=bool(source["n"]),
        story_phase=event.get("escalation_trend"),
        max_age_hours=get_settings().alert_max_age_hours,
        min_severity=rule.get("min_severity"),
        min_importance=rule.get("min_importance"),
    )
    return {
        "event_id": event_id,
        "rule_id": rule_id,
        "would_fire": allowed,
        "rejected_by": None if allowed else gate,
        "details": reasons,
    }


@router.post("/alerts/{alert_id}/status", status_code=200)
def update_alert_status(
    alert_id: int,
    payload: dict = Body(...),
    user=Depends(get_optional_user),
):
    status = payload.get("status")
    if status not in {"new", "acknowledged", "resolved", "dismissed"}:
        raise HTTPException(status_code=422, detail="Invalid alert status")
    # Ownership: only the rule's owner (or anyone, for shared rules)
    # may transition the alert; anonymous mutation of an account's
    # alerts is rejected as not-found.
    owner_id = user["id"] if user else -1
    conn = get_connection()
    try:
        owner_row = conn.execute(
            """
            SELECT r.user_id AS owner FROM alerts a
            LEFT JOIN alert_rules r ON r.id = a.rule_id
            WHERE a.id = ?
            """,
            (alert_id,),
        ).fetchone()
    finally:
        conn.close()
    if owner_row is None or (owner_row["owner"] is not None and owner_row["owner"] != owner_id):
        raise HTTPException(status_code=404, detail="Alert not found")
    now = _iso(datetime.now(timezone.utc))
    with write_connection() as conn:
        cursor = conn.execute(
            """
            UPDATE alerts SET status = ?,
                acknowledged_at = CASE WHEN ? = 'acknowledged' THEN COALESCE(acknowledged_at, ?) ELSE acknowledged_at END,
                resolved_at = CASE WHEN ? IN ('resolved','dismissed') THEN COALESCE(resolved_at, ?) ELSE resolved_at END
            WHERE id = ?
            """,
            (status, status, now, status, now, alert_id),
        )
    if not cursor.rowcount:
        raise HTTPException(status_code=404, detail="Alert not found")
    return {"id": alert_id, "status": status}


@router.post("/alerts/{alert_id}/snooze")
def snooze_alert(alert_id: int, payload: dict = Body(...), user=Depends(get_optional_user)):
    owner_id = user["id"] if user else -1
    try:
        until = datetime.fromisoformat(str(payload.get("until", "")).replace("Z", "+00:00"))
        until = until.replace(tzinfo=timezone.utc) if until.tzinfo is None else until.astimezone(timezone.utc)
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=422, detail="until must be an ISO timestamp") from exc
    if until <= datetime.now(timezone.utc):
        raise HTTPException(status_code=422, detail="Snooze timestamp must be in the future")
    with write_connection() as conn:
        cursor = conn.execute(
            """UPDATE alerts SET snoozed_until=?,last_updated_at=? WHERE id=? AND
               (rule_id IS NULL OR rule_id IN (SELECT id FROM alert_rules WHERE user_id IS NULL OR user_id=?))""",
            (_iso(until), _iso(datetime.now(timezone.utc)), alert_id, owner_id),
        )
    if not cursor.rowcount:
        raise HTTPException(status_code=404, detail="Alert not found")
    return {"id": alert_id, "snoozed_until": _iso(until)}


@router.post("/alert-rules/{rule_id}/mute")
def mute_alert_rule(rule_id: int, payload: dict = Body(...), user=Depends(get_optional_user)):
    owner_id = user["id"] if user else -1
    try:
        until = datetime.fromisoformat(str(payload.get("until", "")).replace("Z", "+00:00"))
        until = until.replace(tzinfo=timezone.utc) if until.tzinfo is None else until.astimezone(timezone.utc)
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=422, detail="until must be an ISO timestamp") from exc
    if until <= datetime.now(timezone.utc):
        raise HTTPException(status_code=422, detail="Mute timestamp must be in the future")
    with write_connection() as conn:
        cursor = conn.execute(
            "UPDATE alert_rules SET muted_until=?,updated_at=? WHERE id=? AND (user_id IS NULL OR user_id=?)",
            (_iso(until), _iso(datetime.now(timezone.utc)), rule_id, owner_id),
        )
    if not cursor.rowcount:
        raise HTTPException(status_code=404, detail="Alert rule not found")
    return {"id": rule_id, "muted_until": _iso(until)}


@router.post("/alerts/{alert_id}/assign", status_code=200)
def assign_alert(
    alert_id: int,
    payload: dict = Body(...),
    user=Depends(require_user),
):
    """Assign/unassign an alert to the signed-in analyst (Phase 10).
    Same visibility rule as status transitions: the rule owner's
    alerts are invisible to everyone else (404)."""
    conn = get_connection()
    try:
        owner_row = conn.execute(
            """
            SELECT r.user_id AS owner FROM alerts a
            LEFT JOIN alert_rules r ON r.id = a.rule_id
            WHERE a.id = ?
            """,
            (alert_id,),
        ).fetchone()
    finally:
        conn.close()
    if owner_row is None or (owner_row["owner"] is not None and owner_row["owner"] != user["id"]):
        raise HTTPException(status_code=404, detail="Alert not found")
    assigned_to = user["id"] if payload.get("assigned", True) else None
    with write_connection() as conn:
        conn.execute(
            "UPDATE alerts SET assigned_to = ? WHERE id = ?",
            (assigned_to, alert_id),
        )
    return {"id": alert_id, "assigned_to": assigned_to}


@router.get("/alert-rules")
def alert_rules(user=Depends(get_optional_user)):
    # Ownership (QA SEC-01): shared rules (user_id NULL, created
    # signed-out) are visible to everyone; a signed-in user's rules
    # are visible only to that user.
    owner_id = user["id"] if user else -1
    conn = get_connection()
    try:
        rows = [
            dict(row)
            for row in conn.execute(
                "SELECT * FROM alert_rules WHERE user_id IS NULL OR user_id = ? ORDER BY id",
                (owner_id,),
            ).fetchall()
        ]
        for rule in rows:
            stats = conn.execute(
                """SELECT COUNT(DISTINCT a.id) fired,
                    COUNT(DISTINCT CASE WHEN a.status='acknowledged' THEN a.id END) acknowledged,
                    COUNT(DISTINCT CASE WHEN a.status='dismissed' THEN a.id END) dismissed,
                    COUNT(DISTINCT CASE WHEN a.status='resolved' THEN a.id END) resolved
                   FROM alerts a WHERE a.rule_id=? OR EXISTS(
                     SELECT 1 FROM alert_rule_matches m WHERE m.alert_id=a.id AND m.rule_id=?)""",
                (rule["id"], rule["id"]),
            ).fetchone()
            fired = int(stats["fired"] or 0)
            acknowledged, dismissed, resolved = (
                int(stats["acknowledged"] or 0),
                int(stats["dismissed"] or 0),
                int(stats["resolved"] or 0),
            )
            dismissed_share = dismissed / fired if fired else 0.0
            rule["stats"] = {
                "fired": fired,
                "acknowledged": acknowledged,
                "dismissed": dismissed,
                "resolved": resolved,
                "precision": (acknowledged + resolved) / fired if fired else None,
                "dismissed_share": dismissed_share,
                "noisy": fired >= 10 and dismissed_share > 0.7,
            }
    finally:
        conn.close()
    return {"items": rows}


@router.post("/alert-rules", status_code=201)
def create_alert_rule(payload: AlertRuleRequest, user=Depends(get_optional_user)):
    with write_connection() as conn:
        rule_id = conn.execute(
            """
            INSERT INTO alert_rules (
                user_id, name, enabled, country_code, category, subcategory,
                min_severity, min_confidence, min_magnitude, event_state, entity, keywords,
                quiet_hours, situation_id, min_importance, country_codes,
                latitude, longitude, radius_km, exclude_keywords, min_corroboration,
                min_source_tier, allow_low_tier_source
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                user["id"] if user else None,
                payload.name,
                1 if payload.enabled else 0,
                payload.country_code.upper() if payload.country_code else None,
                payload.category,
                payload.subcategory,
                payload.min_severity,
                payload.min_confidence,
                payload.min_magnitude,
                payload.event_state,
                payload.entity,
                payload.keywords,
                payload.quiet_hours,
                payload.situation_id,
                payload.min_importance,
                json.dumps([code.upper() for code in payload.country_codes])
                if payload.country_codes
                else None,
                payload.latitude,
                payload.longitude,
                payload.radius_km,
                payload.exclude_keywords,
                payload.min_corroboration,
                payload.min_source_tier,
                1 if payload.allow_low_tier_source else 0,
            ),
        ).lastrowid
    return {"id": rule_id, **payload.model_dump()}


@router.patch("/alert-rules/{rule_id}")
def patch_alert_rule(rule_id: int, payload: dict = Body(...), user=Depends(get_optional_user)):
    owner_id = user["id"] if user else -1
    with write_connection() as conn:
        row = conn.execute(
            "SELECT * FROM alert_rules WHERE id=? AND (user_id IS NULL OR user_id=?)",
            (rule_id, owner_id),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Alert rule not found")
        existing = dict(row)
        if existing.get("country_codes"):
            try:
                existing["country_codes"] = json.loads(existing["country_codes"])
            except (TypeError, ValueError):
                existing["country_codes"] = []
        allowed_fields = AlertRuleRequest.model_fields.keys()
        merged = {key: existing.get(key) for key in allowed_fields}
        merged.update(payload)
        try:
            validated = AlertRuleRequest.model_validate(merged)
        except ValidationError as exc:
            raise HTTPException(status_code=422, detail=exc.errors()) from exc
        values = validated.model_dump()
        values["enabled"] = int(values["enabled"])
        values["allow_low_tier_source"] = int(values["allow_low_tier_source"])
        values["country_code"] = values["country_code"].upper() if values["country_code"] else None
        values["country_codes"] = (
            json.dumps([code.upper() for code in values["country_codes"]])
            if values["country_codes"]
            else None
        )
        columns = list(values)
        conn.execute(
            f"UPDATE alert_rules SET {', '.join(f'{column}=?' for column in columns)}, updated_at=? WHERE id=?",
            [values[column] for column in columns] + [_iso(datetime.now(timezone.utc)), rule_id],
        )
    return {"id": rule_id, **validated.model_dump()}


@router.post("/alert-rules/preview")
def preview_alert_rule(payload: AlertRuleRequest, user=Depends(get_optional_user)):
    from ...alerts.evaluator import _matches, alert_gate_decision
    from ...config import get_settings

    rule = payload.model_dump()
    now = datetime.now(timezone.utc)
    cutoff = _iso(now - timedelta(days=7))
    conn = get_connection()
    try:
        events = [
            dict(row)
            for row in conn.execute(
                """SELECT e.*, (SELECT COUNT(*) FROM event_articles x WHERE x.event_id=e.id) news_source_count,
                      (SELECT MIN(a.source_tier) FROM event_articles x JOIN articles a ON a.id=x.article_id WHERE x.event_id=e.id) lowest_source_tier
               FROM events e WHERE COALESCE(e.updated_at,e.last_seen_at,e.occurred_at,e.event_time,e.created_at)>=?
               ORDER BY COALESCE(e.updated_at,e.last_seen_at,e.occurred_at,e.event_time,e.created_at) DESC""",
                (cutoff,),
            ).fetchall()
        ]
        rejection_counts: dict[str, int] = {}
        matched_count = 0
        passed_count = 0
        samples = []
        for event in events:
            event["_entity_names"] = [
                row["name"]
                for row in conn.execute(
                    """SELECT e.name FROM event_entity_mentions m JOIN entities e ON e.id=m.entity_id WHERE m.event_id=?
                   UNION ALL SELECT ea.alias AS name FROM event_entity_mentions m JOIN entity_aliases ea ON ea.entity_id=m.entity_id WHERE m.event_id=?""",
                    (event["id"], event["id"]),
                ).fetchall()
            ]
            matched, reasons = _matches(rule, event)
            if not matched:
                reason = "rule_match"
                rejection_counts[reason] = rejection_counts.get(reason, 0) + 1
                continue
            matched_count += 1
            source = event.get("lowest_source_tier") or "undeclared"
            allowed, gate = alert_gate_decision(
                event,
                now=now,
                source_tier=source,
                has_news_source=bool(event.get("news_source_count")),
                story_phase=event.get("escalation_trend"),
                max_age_hours=get_settings().alert_max_age_hours,
                min_severity=rule.get("min_severity"),
                min_importance=rule.get("min_importance"),
                allow_low_tier_source=bool(rule.get("allow_low_tier_source")),
            )
            if not allowed:
                rejection_counts[gate] = rejection_counts.get(gate, 0) + 1
                continue
            passed_count += 1
            if len(samples) < 5:
                samples.append(
                    {
                        "event_id": event["id"],
                        "title": event["title"],
                        "country_code": event.get("country_code"),
                        "severity": event.get("severity"),
                        "reasons": reasons,
                    }
                )
    finally:
        conn.close()
    return {
        "events_considered": len(events),
        "would_match": matched_count,
        "would_pass_noise_gates": passed_count,
        "rejection_reasons": rejection_counts,
        "samples": samples,
    }


@router.delete("/alert-rules/{rule_id}", status_code=204)
def delete_alert_rule(rule_id: int, user=Depends(get_optional_user)):
    owner_id = user["id"] if user else -1
    with write_connection() as conn:
        cursor = conn.execute(
            "DELETE FROM alert_rules WHERE id = ? AND (user_id IS NULL OR user_id = ?)",
            (rule_id, owner_id),
        )
    if not cursor.rowcount:
        # 404 for both missing and not-owned rows: no existence leak.
        raise HTTPException(status_code=404, detail="Alert rule not found")
