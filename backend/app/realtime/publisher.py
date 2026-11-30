"""The single real-time publication chokepoint.

Rules enforced here (Phase 5 §2):
* Only events that are already processed and persisted are
  published — this module loads rows from the database; it never
  accepts raw article payloads.
* Publication failures are recorded and never raised into the
  ingestion pipeline.
* Recent message ids are remembered so rebroadcasts are
  deduplicated, and every message carries a per-event sequence
  (``event_sequence``) derived from the persisted row, so clients
  can detect duplicates and recover missed updates via
  ``GET /api/realtime/updates?since_seq=...``.
"""

from __future__ import annotations

import logging
import time
import uuid
from collections import OrderedDict

logger = logging.getLogger(__name__)

SCHEMA_VERSION = "1.0"

# Bounded FIFO of recently published message ids (duplicate guard).
_recent_message_ids: "OrderedDict[str, float]" = OrderedDict()
_MAX_RECENT = 512

# Publisher observability (in-memory; see hub.health for scope note).
publisher_metrics: dict[str, int] = {
    "publication_attempts": 0,
    "publication_failures": 0,
    "duplicates_suppressed": 0,
}


def _remember(message_id: str) -> bool:
    """True if this id was already seen recently (duplicate)."""
    now = time.time()
    if message_id in _recent_message_ids:
        publisher_metrics["duplicates_suppressed"] += 1
        return True
    _recent_message_ids[message_id] = now
    while len(_recent_message_ids) > _MAX_RECENT:
        _recent_message_ids.popitem(last=False)
    return False


def _envelope(message_type: str, payload: dict, sequence: int | None = None) -> dict:
    return {
        "id": uuid.uuid4().hex,
        "type": message_type,
        "schema_version": SCHEMA_VERSION,
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "sequence": sequence,
        "payload": payload,
    }


def assign_sequences(conn, event_ids) -> dict[int, int]:
    """Assign the next global sequence to each event, in order.

    Must be called inside the caller's write transaction, after the
    events are processed and persisted, so a published sequence
    always refers to a committed row. Returns {event_id: seq}.
    """
    assigned: dict[int, int] = {}
    if not event_ids:
        return assigned
    row = conn.execute("SELECT last_seq FROM realtime_state WHERE id = 1").fetchone()
    last = int(row[0]) if row else 0
    for event_id in event_ids:
        last += 1
        conn.execute(
            "UPDATE events SET realtime_seq = ? WHERE id = ?", (last, event_id)
        )
        assigned[int(event_id)] = last
    conn.execute("UPDATE realtime_state SET last_seq = ? WHERE id = 1", (last,))
    return assigned


def _row_get(row, key):  # sqlite3.Row has no .get
    try:
        return row[key]
    except (KeyError, IndexError):
        return None


def _importance_of(view: dict):
    score = view.get("importance_score")
    return score if score is not None else view.get("importance")


def _importance_changed(old: dict | None, new: dict) -> bool:
    return bool(old) and (_importance_of(old) or 0) != (_importance_of(new) or 0)


def _status_of(view: dict):
    return view.get("event_state") or view.get("status")


_POINT_PRECISIONS = {"exact", "city", "admin_region", "region", "locality", "approximate"}


def valid_coordinates(view: dict) -> dict | None:
    """Coordinates only when they are real and point-grade.

    Country-level and unresolved locations never produce a point:
    placing them would fabricate geography (Phase 5 §4).
    """
    lat, lng = view.get("latitude"), view.get("longitude")
    precision = view.get("location_precision")
    if lat is None or lng is None or precision not in _POINT_PRECISIONS:
        return None
    try:
        lat, lng = float(lat), float(lng)
    except (TypeError, ValueError):
        return None
    if not (-90 <= lat <= 90 and -180 <= lng <= 180):
        return None
    return {"lat": lat, "lng": lng}


def event_message_type(kind: str, old_view: dict | None, new_view: dict) -> str:
    """Map a change kind + before/after views to a protocol type."""
    if kind == "created":
        return "event_created"
    if kind == "cluster_expanded":
        return "cluster_updated"
    if kind == "withdrawn":
        return "event_withdrawn"
    if old_view and _status_of(new_view) and _status_of(new_view) != _status_of(old_view):
        return "event_status_changed"
    if (
        old_view
        and new_view.get("country_code")
        and new_view["country_code"] != old_view.get("country_code")
    ):
        return "event_location_corrected"
    if _importance_changed(old_view, new_view):
        return "event_importance_changed"
    return "event_updated"


def _safe_payload(view: dict) -> dict:
    """Public event summary fields only — never raw DB documents."""
    return {
        "event_id": view["id"],
        "event_sequence": view.get("realtime_seq"),
        "title": view.get("title"),
        "summary": view.get("summary"),
        "category": view.get("category"),
        "country": view.get("country"),
        "country_code": view.get("country_code"),
        "severity": view.get("severity"),
        "importance": _importance_of(view),
        "confidence": view.get("confidence"),
        "status": _status_of(view),
        "source_count": view.get("source_count", 0),
        "independent_source_count": view.get("independent_source_count", 0),
        "location_precision": view.get("location_precision"),
        "occurred_at": view.get("occurred_at"),
        "updated_at": view.get("updated_at"),
        "coordinates": valid_coordinates(view),
    }


def build_event_message(kind: str, old_view: dict | None, new_view: dict) -> dict:
    return _envelope(
        event_message_type(kind, old_view, new_view),
        _safe_payload(new_view),
        sequence=new_view.get("realtime_seq"),
    )


async def publish_event_change(
    kind: str, old_view: dict | None, new_view: dict | None
) -> dict | None:
    """Publish one persisted change. Never raises; returns the message."""
    if new_view is None:
        publisher_metrics["publication_failures"] += 1
        return None
    publisher_metrics["publication_attempts"] += 1
    message = build_event_message(kind, old_view, new_view)
    dedup_key = f"{kind}:{new_view['id']}:{new_view.get('realtime_seq')}"
    if _remember(dedup_key):
        return None
    try:
        from .hub import manager

        await manager.broadcast(message)
    except Exception:  # noqa: BLE001 - publication must never break ingestion
        publisher_metrics["publication_failures"] += 1
        logger.exception("realtime publication failed kind=%s", kind)
        return None
    return message


async def publish_system_health() -> None:
    """Broadcast a health snapshot (used by the heartbeat task)."""
    from .hub import manager

    message = _envelope("system_health", {"websocket": manager.health()})
    try:
        await manager.broadcast(message)
    except Exception:  # noqa: BLE001
        publisher_metrics["publication_failures"] += 1
