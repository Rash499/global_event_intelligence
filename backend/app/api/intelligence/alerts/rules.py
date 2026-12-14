"""Alert rule API routes."""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Body, Depends, HTTPException, Query
from pydantic import ValidationError

from ....database.db import get_connection, write_connection
from ...auth import get_optional_user, require_user
from .common import (
    AlertRuleRequest,
    _iso,
    require_admin_role,
    require_resource_mutation,
)

router = APIRouter(tags=["intelligence"])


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
        stats_by_rule = {}
        if rows:
            rule_ids = [rule["id"] for rule in rows]
            placeholders = ",".join("?" for _ in rule_ids)
            stats_by_rule = {
                row["rule_id"]: row
                for row in conn.execute(
                    f"""
                    WITH rule_alerts AS (
                        SELECT a.rule_id, a.id, a.status
                        FROM alerts a
                        WHERE a.rule_id IN ({placeholders})
                        UNION
                        SELECT m.rule_id, a.id, a.status
                        FROM alert_rule_matches m
                        JOIN alerts a ON a.id = m.alert_id
                        WHERE m.rule_id IN ({placeholders})
                    )
                    SELECT rule_id, COUNT(*) AS fired,
                        SUM(CASE WHEN status = 'acknowledged' THEN 1 ELSE 0 END) AS acknowledged,
                        SUM(CASE WHEN status = 'dismissed' THEN 1 ELSE 0 END) AS dismissed,
                        SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolved
                    FROM rule_alerts
                    GROUP BY rule_id
                    """,
                    [*rule_ids, *rule_ids],
                ).fetchall()
            }

        for rule in rows:
            stats = stats_by_rule.get(rule["id"])
            fired = int(stats["fired"] or 0) if stats else 0
            acknowledged = int(stats["acknowledged"] or 0) if stats else 0
            dismissed = int(stats["dismissed"] or 0) if stats else 0
            resolved = int(stats["resolved"] or 0) if stats else 0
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
def create_alert_rule(
    payload: AlertRuleRequest,
    shared: bool = Query(default=False),
    user=Depends(require_user),
):
    with write_connection() as conn:
        if shared:
            require_admin_role(conn, user)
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
                None if shared else user["id"],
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
    with write_connection() as conn:
        row = conn.execute("SELECT * FROM alert_rules WHERE id=?", (rule_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Alert rule not found")
        require_resource_mutation(conn, row, user, "Alert rule")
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
    from ....alerts.evaluator import _matches, alert_gate_decision
    from ....config import get_settings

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
    with write_connection() as conn:
        row = conn.execute("SELECT * FROM alert_rules WHERE id = ?", (rule_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Alert rule not found")
        require_resource_mutation(conn, row, user, "Alert rule")
        cursor = conn.execute("DELETE FROM alert_rules WHERE id = ?", (rule_id,))
    if not cursor.rowcount:
        raise HTTPException(status_code=404, detail="Alert rule not found")
