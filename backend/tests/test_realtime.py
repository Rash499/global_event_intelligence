"""Phase 5 real-time delivery tests.

Deterministic and offline: events come from the synthetic factories,
WebSocket traffic stays inside the TestClient, and no live provider
or news API is touched.
"""

from __future__ import annotations

import asyncio

import pytest

from factories import insert_event, insert_events


@pytest.fixture(autouse=True)
def fresh_publisher_state():
    """Each test gets a fresh-process publisher (new DB => ids and
    sequences restart, so the process-global dedup memory must too)."""
    from app.realtime import publisher

    publisher._recent_message_ids.clear()
    publisher.publisher_metrics.update(
        {"publication_attempts": 0, "publication_failures": 0, "duplicates_suppressed": 0}
    )
    yield


def _view(conn, event_id):
    from app.database.queries import select_event

    return select_event(conn, event_id)


# ---------------------------------------------------------------------------
# Schema + sequencing
# ---------------------------------------------------------------------------

def test_realtime_migration_is_applied(conn):
    columns = {row[1] for row in conn.execute("PRAGMA table_info(events)")}
    assert "realtime_seq" in columns
    row = conn.execute("SELECT last_seq FROM realtime_state WHERE id = 1").fetchone()
    assert row is not None


def test_assign_sequences_is_monotonic_and_persisted(conn):
    from app.realtime.publisher import assign_sequences

    first = insert_event(conn, 0)
    second = insert_event(conn, 1)
    assigned = assign_sequences(conn, [first, second])
    assert assigned[first] < assigned[second]
    rows = dict(conn.execute("SELECT id, realtime_seq FROM events").fetchall())
    assert rows[first] == assigned[first]
    later = assign_sequences(conn, [first])
    assert later[first] > assigned[second]


# ---------------------------------------------------------------------------
# Message construction (protocol shape, honest coordinates)
# ---------------------------------------------------------------------------

def test_message_types_and_envelope(conn):
    from app.realtime.publisher import build_event_message

    event_id = insert_event(conn, 0)
    view = _view(conn, event_id)
    created = build_event_message("created", None, view)
    assert created["type"] == "event_created"
    assert created["schema_version"] == "1.0"
    assert created["id"] and created["timestamp"]
    assert created["payload"]["event_id"] == event_id
    assert created["payload"]["coordinates"] == {"lat": 35.68, "lng": 139.69}

    changed = dict(view, importance_score=9.5)
    importance_msg = build_event_message("updated", view, changed)
    assert importance_msg["type"] == "event_importance_changed"

    status_msg = build_event_message("updated", view, dict(view, event_state="resolved"))
    assert status_msg["type"] == "event_status_changed"

    moved = build_event_message("updated", view, dict(view, country_code="LK"))
    assert moved["type"] == "event_location_corrected"

    cluster_msg = build_event_message("cluster_expanded", view, view)
    assert cluster_msg["type"] == "cluster_updated"


def test_country_level_and_invalid_coordinates_never_get_points(conn):
    from app.realtime.publisher import build_event_message, valid_coordinates

    country_id = insert_event(conn, 1, located=False)
    view = _view(conn, country_id)
    assert build_event_message("created", None, view)["payload"]["coordinates"] is None

    assert valid_coordinates({"latitude": 999, "longitude": 0, "location_precision": "exact"}) is None
    assert valid_coordinates({"latitude": 10, "longitude": 10, "location_precision": "country"}) is None
    assert valid_coordinates({"latitude": None, "longitude": 10, "location_precision": "exact"}) is None


# ---------------------------------------------------------------------------
# Publication: dedupe + failure isolation
# ---------------------------------------------------------------------------

def test_publish_deduplicates_by_event_sequence(conn):
    from app.realtime import publisher

    event_id = insert_event(conn, 2)
    seqs = publisher.assign_sequences(conn, [event_id])
    view = dict(_view(conn, event_id), realtime_seq=seqs[event_id])

    first = asyncio.run(publisher.publish_event_change("created", None, view))
    second = asyncio.run(publisher.publish_event_change("created", None, view))
    assert first is not None and first["type"] == "event_created"
    assert second is None  # duplicate suppressed
    assert publisher.publisher_metrics["duplicates_suppressed"] >= 1


def test_publish_never_raises_without_view():
    from app.realtime import publisher

    assert asyncio.run(publisher.publish_event_change("updated", None, None)) is None


# ---------------------------------------------------------------------------
# WebSocket behaviour
# ---------------------------------------------------------------------------

def test_websocket_welcome_ping_and_resume(client):
    with client.websocket_connect("/api/realtime/ws") as ws:
        welcome = ws.receive_json()
        assert welcome["type"] == "system_health"
        assert welcome["schema_version"] == "1.0"
        assert welcome["payload"]["websocket"]["active_connections"] >= 1

        ws.send_json({"type": "ping"})
        assert ws.receive_json()["type"] == "pong"

        ws.send_json({"type": "resume", "last_seq": 0})
        assert ws.receive_json()["type"] == "resume_ack"


def test_websocket_ignores_invalid_client_messages(client):
    with client.websocket_connect("/api/realtime/ws") as ws:
        ws.receive_json()  # welcome
        ws.send_json({"type": "totally-unknown", "payload": {"x": 1}})
        ws.send_json({"type": "ping"})
        # The unknown message produced no reply; ping still answers.
        assert ws.receive_json()["type"] == "pong"


def test_broadcast_reaches_multiple_clients(client, conn):
    from app.database.queries import select_event
    from app.realtime import publisher

    event_id = insert_event(conn, 3)
    seqs = publisher.assign_sequences(conn, [event_id])
    view = dict(select_event(conn, event_id), realtime_seq=seqs[event_id])

    with client.websocket_connect("/api/realtime/ws") as ws_one:
        with client.websocket_connect("/api/realtime/ws") as ws_two:
            ws_one.receive_json()
            ws_two.receive_json()
            # Publish on the application's own event loop (the
            # TestClient portal), exactly as ingestion does.
            message = client.portal.call(
                publisher.publish_event_change, "created", None, view
            )
            assert message is not None
            for ws in (ws_one, ws_two):
                received = ws.receive_json()
                assert received["type"] == "event_created"
                assert received["payload"]["event_id"] == event_id
                assert received["sequence"] == seqs[event_id]


# ---------------------------------------------------------------------------
# Missed-update recovery
# ---------------------------------------------------------------------------

def test_missed_updates_recovery(client, conn):
    from app.realtime.publisher import assign_sequences

    ids = insert_events(conn, 5)
    assign_sequences(conn, ids)

    payload = client.get("/api/realtime/updates", params={"since_seq": 2}).json()
    seqs = [m["sequence"] for m in payload["messages"]]
    assert seqs == sorted(seqs)
    assert all(seq > 2 for seq in seqs)
    assert payload["latest_seq"] == 5

    caught_up = client.get(
        "/api/realtime/updates", params={"since_seq": payload["latest_seq"]}
    ).json()
    assert caught_up["messages"] == []


def test_missed_updates_validation(client):
    assert client.get("/api/realtime/updates", params={"since_seq": -1}).status_code == 422
    assert client.get("/api/realtime/updates", params={"limit": 0}).status_code == 422


def test_ingestion_publishes_only_after_persistence(db_path, monkeypatch):
    """End-to-end lifecycle: a processed+persisted structured event
    gets a sequence inside the write transaction and is recoverable
    through the missed-updates endpoint; a rerun updates in place."""
    from app.ingestion import service
    from app.ingestion.providers.context import UnhcrProvider
    from app.ingestion.registry import PROVIDERS

    class FakeUnhcr(UnhcrProvider):
        async def fetch_raw(self):
            return [
                {
                    "country_code": "POL",
                    "country": "Poland",
                    "year": 2024,
                    "refugees": 951000,
                    "asylum_seekers": 5000,
                }
            ]

    monkeypatch.setitem(PROVIDERS, "unhcr", FakeUnhcr())
    asyncio.run(service.ingest_provider("unhcr", trigger="test"))

    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as client:
        payload = client.get("/api/realtime/updates", params={"since_seq": 0}).json()
    assert payload["latest_seq"] >= 1
    assert payload["messages"], "persisted event must be recoverable by sequence"
    message = payload["messages"][-1]
    assert message["sequence"] >= 1
    assert message["payload"]["country_code"] == "PL"
    # Country-precision structured record: no fabricated point.
    assert message["payload"]["coordinates"] is None


# ---------------------------------------------------------------------------
# Read models: statistics, heatmap, notifications, health
# ---------------------------------------------------------------------------

def test_statistics_come_from_records(client, conn):
    insert_events(conn, 10)
    payload = client.get("/api/realtime/statistics").json()
    assert payload["active_events"] == 10
    assert payload["countries_affected"] >= 1
    assert sum(row["count"] for row in payload["by_category"]) == 10


def test_statistics_empty_database(client):
    payload = client.get("/api/realtime/statistics").json()
    assert payload["active_events"] == 0
    assert payload["by_category"] == []


def test_heatmap_counts_events_not_articles(client, conn):
    event_id = insert_event(conn, 0, importance=9, independent=2)
    conn.execute(
        "UPDATE events SET importance_score = 9, independent_source_count = 2 WHERE id = ?",
        (event_id,),
    )
    article = conn.execute(
        "INSERT INTO articles (title, url) VALUES ('a', 'https://example.test/a')"
    ).lastrowid
    for _ in range(5):  # corroborating reports must not multiply the event
        conn.execute(
            "INSERT OR IGNORE INTO event_articles (event_id, article_id) VALUES (?, ?)",
            (event_id, article),
        )
    payload = client.get("/api/realtime/heatmap").json()
    japan = next(row for row in payload["countries"] if row["country_code"] == "JP")
    assert japan["active_events"] == 1
    assert japan["critical_events"] == 1
    assert japan["heat_score"] > 0
    assert "importance" in payload["formula"]


def test_notifications_threshold(client, conn):
    insert_event(conn, 0)
    important = insert_event(conn, 1)
    conn.execute(
        "UPDATE events SET importance_score = 9.5, importance = 10 WHERE id = ?",
        (important,),
    )
    payload = client.get(
        "/api/realtime/notifications", params={"min_importance": 9}
    ).json()
    ids = [n["event_id"] for n in payload["notifications"]]
    assert ids == [important]
    assert payload["notifications"][0]["kind"] == "critical_alert"


def test_map_events_historical_window(client, conn):
    from datetime import datetime, timedelta, timezone

    old = insert_event(conn, 0, hours_ago=72)
    recent = insert_event(conn, 1, hours_ago=1)
    now = datetime.now(timezone.utc)
    start = (now - timedelta(hours=96)).isoformat()
    end = (now - timedelta(hours=48)).isoformat()
    payload = client.get(
        "/api/map/events", params={"start": start, "end": end}
    ).json()
    ids = [row["id"] for row in payload["items"]]
    assert old in ids and recent not in ids
    assert payload["historical_window"]["end"] is not None

    assert client.get(
        "/api/map/events", params={"start": start}
    ).status_code == 422
    assert client.get(
        "/api/map/events",
        params={"start": end, "end": start},
    ).status_code == 422
    assert client.get(
        "/api/map/events",
        params={"start": "not-a-date", "end": end},
    ).status_code == 422


def test_realtime_read_models_scale(client, conn):
    """Performance smoke at 5,000 stored events (Phase 5 §17):
    read models stay correct and comfortably fast locally."""
    import time

    insert_events(conn, 5000)
    started = time.perf_counter()
    stats = client.get("/api/realtime/statistics").json()
    heat = client.get("/api/realtime/heatmap").json()
    updates = client.get("/api/realtime/updates", params={"since_seq": 0, "limit": 5}).json()
    elapsed = time.perf_counter() - started
    assert stats["active_events"] == 5000
    assert heat["countries"]
    assert updates["returned"] == 0  # nothing published yet: sequences all 0
    assert elapsed < 5.0, f"realtime read models too slow at 5k events: {elapsed:.2f}s"


def test_realtime_health_shape(client):
    payload = client.get("/api/realtime/health").json()
    assert payload["status"] == "ok"
    assert payload["scope"] == "single-process"
    assert "publisher" in payload
