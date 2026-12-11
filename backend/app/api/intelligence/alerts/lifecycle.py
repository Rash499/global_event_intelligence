"""Alert lifecycle API routes."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Body, Depends, HTTPException

from ....database.db import get_connection, write_connection
from ...auth import get_optional_user, require_user
from .common import _iso

router = APIRouter(tags=["intelligence"])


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
