"""Anomalies intelligence API routes."""

from __future__ import annotations

from fastapi import APIRouter
from fastapi import APIRouter, Body, Depends, HTTPException, Query
from ...database.db import get_connection, write_connection
import json

router = APIRouter(tags=["intelligence"])


@router.get("/anomalies")
def anomalies(limit: int = Query(50, ge=1, le=200), include_dismissed: bool = False):
    conn = get_connection()
    try:
        from ...intelligence.anomaly import detect_anomalies

        fresh = detect_anomalies(conn)
        rows = [
            dict(row)
            for row in conn.execute(
                f"""
                SELECT * FROM anomalies
                {"WHERE dismissed = 0" if not include_dismissed else ""}
                ORDER BY detected_at DESC, score DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()
        ]
    finally:
        conn.close()

    for row in rows:
        if isinstance(row.get("sample_event_ids"), str):
            try:
                row["sample_event_ids"] = json.loads(row["sample_event_ids"])
            except (TypeError, ValueError):
                row["sample_event_ids"] = []
    return {"items": rows, "newly_detected": fresh, "count": len(rows)}


@router.post("/anomalies/{anomaly_id}/dismiss", status_code=204)
def dismiss_anomaly(anomaly_id: int):
    with write_connection() as conn:
        cursor = conn.execute("UPDATE anomalies SET dismissed = 1 WHERE id = ?", (anomaly_id,))
    if not cursor.rowcount:
        raise HTTPException(status_code=404, detail="Anomaly not found")
