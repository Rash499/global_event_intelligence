"""Alert diagnostics API routes."""

from __future__ import annotations

import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query

from ....database.db import get_connection
from ...auth import get_optional_user

router = APIRouter(tags=["intelligence"])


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
    from ....alerts.evaluator import _matches, _event_activity_time, _parse_time, alert_gate_decision
    from ....config import get_settings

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
