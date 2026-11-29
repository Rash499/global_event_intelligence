"""Real-time delivery endpoints (Phase 5).

* ``WS /api/realtime/ws`` — the single broadcast channel. Messages
  follow the versioned envelope built in `app/realtime/publisher.py`.
* ``GET /api/realtime/health`` — connection + publisher metrics.
* ``GET /api/realtime/updates?since_seq=`` — missed-update recovery:
  persisted event changes after a sequence, in order.
* ``GET /api/realtime/statistics`` / ``/heatmap`` / ``/notifications``
  — read models computed from actual database records.

Broadcast scope is honestly single-process: see the hub's
``worker_note``. No sensitive data is ever put on the socket —
payloads are the public event summary only.
"""

from __future__ import annotations

import asyncio
import logging
import time

from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect

from ..database.db import get_connection
from ..database.queries import select_events
from ..realtime.hub import manager
from ..realtime.publisher import build_event_message, publisher_metrics
from ..realtime.queries import (
    HEAT_FORMULA,
    country_heatmap,
    notification_candidates,
    realtime_statistics,
)
from .auth import get_optional_user
from fastapi import Depends

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/realtime", tags=["realtime"])

HEARTBEAT_SECONDS = 30


@router.get("/health")
def realtime_health(user=Depends(get_optional_user)):
    return {**manager.health(), "publisher": dict(publisher_metrics)}


@router.get("/updates")
def missed_updates(
    since_seq: int = Query(0, ge=0),
    limit: int = Query(200, ge=1, le=1000),
    user=Depends(get_optional_user),
):
    """Persisted changes after ``since_seq`` (reconnection recovery).

    Returns protocol-shaped messages in sequence order plus the
    server's latest sequence, so a client can apply them without
    duplicates and then resume live delivery.
    """
    conn = get_connection()
    try:
        latest = conn.execute(
            "SELECT COALESCE(MAX(last_seq), 0) FROM realtime_state"
        ).fetchone()[0]
        rows = select_events(
            conn,
            where_clause="e.realtime_seq > ?",
            params=(since_seq,),
            order_clause="e.realtime_seq ASC",
            limit=limit,
        )
    finally:
        conn.close()
    messages = [build_event_message("updated", None, row) for row in rows]
    return {
        "messages": messages,
        "latest_seq": int(latest or 0),
        "returned": len(messages),
        "has_more": len(messages) == limit,
    }


@router.get("/statistics")
def statistics(user=Depends(get_optional_user)):
    conn = get_connection()
    try:
        return realtime_statistics(conn)
    finally:
        conn.close()


@router.get("/heatmap")
def heatmap(
    days: int = Query(7, ge=1, le=90),
    category: str | None = None,
    min_importance: float | None = Query(None, ge=0, le=10),
    user=Depends(get_optional_user),
):
    conn = get_connection()
    try:
        countries = country_heatmap(
            conn, days=days, category=category, min_importance=min_importance
        )
    finally:
        conn.close()
    return {"countries": countries, "formula": HEAT_FORMULA, "days": days}


@router.get("/notifications")
def notifications(
    min_importance: float = Query(7.0, ge=1, le=10),
    limit: int = Query(50, ge=1, le=200),
    user=Depends(get_optional_user),
):
    conn = get_connection()
    try:
        items = notification_candidates(conn, min_importance=min_importance, limit=limit)
    finally:
        conn.close()
    return {"notifications": items, "min_importance": min_importance}


async def _heartbeat_loop() -> None:
    """Periodic ping + health snapshot; started from the app lifespan."""
    from ..realtime.publisher import publish_system_health

    while True:
        await asyncio.sleep(HEARTBEAT_SECONDS)
        try:
            await manager.broadcast(
                {
                    "id": f"hb-{int(asyncio.get_event_loop().time())}",
                    "type": "heartbeat",
                    "schema_version": "1.0",
                    "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                    "sequence": None,
                    "payload": {},
                }
            )
            await publish_system_health()
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001 - heartbeat must never crash the app
            logger.exception("realtime heartbeat failed")


@router.websocket("/ws")
async def realtime_ws(websocket: WebSocket):
    connection_id = await manager.connect(websocket)
    try:
        await manager.send_to(
            connection_id,
            {
                "id": f"welcome-{connection_id}",
                "type": "system_health",
                "schema_version": "1.0",
                "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                "sequence": None,
                "payload": {"websocket": manager.health(), "connection_id": connection_id},
            },
        )
        while True:
            try:
                data = await asyncio.wait_for(
                    websocket.receive_json(), timeout=HEARTBEAT_SECONDS * 2
                )
            except asyncio.TimeoutError:
                # No client traffic for two heartbeat intervals: probe.
                if not await manager.send_to(
                    connection_id,
                    {
                        "id": f"ping-{connection_id}",
                        "type": "heartbeat",
                        "schema_version": "1.0",
                        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                        "sequence": None,
                        "payload": {},
                    },
                ):
                    break
                continue
            if not isinstance(data, dict):
                continue
            message_type = data.get("type")
            if message_type == "ping":
                await manager.send_to(
                    connection_id,
                    {
                        "id": f"pong-{connection_id}",
                        "type": "pong",
                        "schema_version": "1.0",
                        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                        "sequence": None,
                        "payload": {},
                    },
                )
            elif message_type == "resume":
                # Client reconnected: acknowledge; missed updates are
                # fetched over HTTP so they can be applied in order.
                manager.note_reconnect()
                await manager.send_to(
                    connection_id,
                    {
                        "id": f"resume-ack-{connection_id}",
                        "type": "resume_ack",
                        "schema_version": "1.0",
                        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                        "sequence": None,
                        "payload": {"status": "ok"},
                    },
                )
            # Unknown client messages are ignored, never trusted.
    except WebSocketDisconnect:
        pass
    except Exception:  # noqa: BLE001 - one bad client must not affect others
        manager.metrics["connection_failures"] += 1
        logger.exception("realtime websocket error id=%s", connection_id)
    finally:
        manager.disconnect(connection_id)
