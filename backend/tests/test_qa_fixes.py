"""Regression tests for the QA-report fixes (SEC-01, SEC-02, REL-01,
H4 retention floor, H5 headers, H6 image cache).

Deterministic, isolated databases, synthetic credentials only.
"""

from __future__ import annotations

import asyncio

import pytest


def _register(client, email):
    client.post(
        "/api/auth/register",
        json={"email": email, "password": "password123", "display_name": "User"},
    )
    token = client.post(
        "/api/auth/login", json={"email": email, "password": "password123"}
    ).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


# ----------------------------------------------------------------------
# SEC-01 — ownership of alert rules, saved searches, alerts
# ----------------------------------------------------------------------
def test_alert_rules_and_saved_searches_are_owner_scoped(client, db_path):
    alice = _register(client, "alice@example.com")
    bob = _register(client, "bob@example.com")

    rule = client.post(
        "/api/alert-rules", json={"name": "Alice rule"}, headers=alice
    )
    assert rule.status_code == 201
    rule_id = rule.json()["id"]
    search = client.post(
        "/api/saved-searches", json={"name": "Alice search"}, headers=alice
    )
    assert search.status_code == 201
    search_id = search.json()["id"]

    # Bob cannot see or delete Alice's records.
    bob_rules = client.get("/api/alert-rules", headers=bob).json()["items"]
    assert all(item["id"] != rule_id for item in bob_rules)
    assert client.delete(f"/api/alert-rules/{rule_id}", headers=bob).status_code == 404
    bob_searches = client.get("/api/saved-searches", headers=bob).json()["items"]
    assert all(item["id"] != search_id for item in bob_searches)
    assert client.delete(f"/api/saved-searches/{search_id}", headers=bob).status_code == 404

    # Anonymous callers cannot see or mutate private records; mutations require sign-in.
    anon_rules = client.get("/api/alert-rules").json()["items"]
    assert all(item["id"] != rule_id for item in anon_rules)
    assert client.delete(f"/api/alert-rules/{rule_id}").status_code == 401
    assert client.patch(f"/api/alert-rules/{rule_id}", json={"enabled": False}).status_code == 401

    # Shared rows remain readable to everyone but can only be created and
    # changed by an administrator.
    admin = _register(client, "shared-admin@example.com")
    from app.database.db import get_connection

    conn = get_connection()
    try:
        conn.execute("UPDATE users SET role='admin' WHERE email=?", ("shared-admin@example.com",))
        conn.commit()
    finally:
        conn.close()
    shared = client.post("/api/alert-rules?shared=true", headers=admin, json={"name": "Shared rule"})
    assert shared.status_code == 201
    shared_id = shared.json()["id"]
    assert any(item["id"] == shared_id for item in client.get("/api/alert-rules").json()["items"])
    assert client.patch(f"/api/alert-rules/{shared_id}", headers=bob, json={"enabled": False}).status_code == 403
    assert client.delete(f"/api/alert-rules/{shared_id}", headers=bob).status_code == 403
    assert client.delete(f"/api/alert-rules/{shared_id}").status_code == 401
    assert client.delete(f"/api/alert-rules/{shared_id}", headers=admin).status_code == 204

    # The owner can still delete her own records.
    assert client.delete(f"/api/alert-rules/{rule_id}", headers=alice).status_code == 204
    assert client.delete(f"/api/saved-searches/{search_id}", headers=alice).status_code == 204


def test_alerts_inherit_rule_ownership(client, conn):
    alice = _register(client, "carol@example.com")
    bob = _register(client, "dave@example.com")
    rule_id = client.post(
        "/api/alert-rules", json={"name": "Carol rule"}, headers=alice
    ).json()["id"]

    event_id = conn.execute(
        "INSERT INTO events (title, category) VALUES ('Test event', 'politics')"
    ).lastrowid
    alert_id = conn.execute(
        "INSERT INTO alerts (rule_id, event_id, triggered_at, title) VALUES (?, ?, ?, 't')",
        (rule_id, event_id, "2026-12-02T00:00:00Z"),
    ).lastrowid
    conn.commit()

    # Bob and anonymous callers neither see nor mutate Carol's alert.
    assert client.get("/api/alerts", headers=bob).json()["items"] == []
    assert client.get("/api/alerts").json()["items"] == []
    assert client.post(
        f"/api/alerts/{alert_id}/status", json={"status": "acknowledged"}, headers=bob
    ).status_code == 404
    assert client.post(
        f"/api/alerts/{alert_id}/status", json={"status": "acknowledged"}
    ).status_code == 401

    # The owner sees it and can transition it.
    items = client.get("/api/alerts", headers=alice).json()["items"]
    assert [item["id"] for item in items] == [alert_id]
    assert client.post(
        f"/api/alerts/{alert_id}/status", json={"status": "acknowledged"}, headers=alice
    ).status_code == 200


# ----------------------------------------------------------------------
# SEC-02 — credential redaction
# ----------------------------------------------------------------------
def test_redact_secrets_removes_configured_and_patterned_credentials(monkeypatch):
    from app.config import settings
    from app.security.redaction import redact_secrets

    monkeypatch.setattr(settings, "firms_map_key", "SYNTHETIC-KEY-123")
    text = "GET https://firms.example/api/SYNTHETIC-KEY-123/VIIRS failed ?api_key=abc123 Bearer tok123"
    redacted = redact_secrets(text)
    assert "SYNTHETIC-KEY-123" not in redacted
    assert "abc123" not in redacted
    assert "tok123" not in redacted
    assert "[redacted]" in redacted


def test_provider_error_persistence_is_redacted(db_path, monkeypatch):
    from app.config import settings
    from app.database.db import get_connection
    from app.ingestion.providers.base import CollectionResult
    from app.ingestion.registry import ensure_provider_rows, record_run

    monkeypatch.setattr(settings, "firms_map_key", "SYNTHETIC-KEY-123")
    ensure_provider_rows()
    result = CollectionResult(
        provider="firms", status="unavailable",
        errors=["HTTP 401 for https://firms.example/api/SYNTHETIC-KEY-123/x"],
    ).finish("unavailable")
    record_run(result, trigger="manual")

    conn = get_connection()
    try:
        run_error = conn.execute("SELECT error FROM collection_runs").fetchone()[0]
        provider_error = conn.execute(
            "SELECT last_error FROM providers WHERE key = 'firms'"
        ).fetchone()[0]
    finally:
        conn.close()
    assert "SYNTHETIC-KEY-123" not in (run_error or "")
    assert "SYNTHETIC-KEY-123" not in (provider_error or "")


def test_synthetic_secret_never_reaches_health_api(client, db_path, monkeypatch):
    """QA spec marker: the exact synthetic credential must not appear
    in persisted errors, provider state, or the provider-health API."""
    from app.config import settings
    from app.ingestion.providers.base import CollectionResult
    from app.ingestion.registry import ensure_provider_rows, record_run

    marker = "QA_SYNTHETIC_SECRET_DO_NOT_LEAK_12345"
    monkeypatch.setattr(settings, "firms_map_key", marker)
    ensure_provider_rows()
    record_run(
        CollectionResult(
            provider="firms", status="unavailable",
            errors=[f"HTTP 401 for https://firms.example/api/{marker}/VIIRS ?api_key={marker}"],
        ).finish("unavailable"),
        trigger="manual",
    )
    response = client.get("/api/providers")
    assert response.status_code == 200
    assert marker not in response.text


def test_large_json_responses_are_gzip_compressed(client, conn):
    """QA Phase 4/6: the ~796 KB map payload must transfer compressed."""
    import json as json_lib

    from tests.factories import insert_event

    for i in range(60):
        insert_event(conn, i, hours_ago=(i % 100) + 1)
    conn.commit()
    response = client.get(
        "/api/map/events?days=7&limit=200",
        headers={"Accept-Encoding": "gzip"},
    )
    assert response.status_code == 200
    assert response.headers.get("content-encoding") == "gzip"
    # httpx transparently decodes; the header proves the wire format.
    payload = json_lib.loads(response.content)
    assert payload["items"]
    assert len(response.content) > 1024  # above the middleware floor
    # Clients that do not accept gzip still get the plain body.
    plain = client.get("/api/map/events?days=7&limit=200", headers={"Accept-Encoding": "identity"})
    assert "content-encoding" not in plain.headers


# ----------------------------------------------------------------------
# H4 — retention floor; H5 — hardening headers
# ----------------------------------------------------------------------
def test_retention_floor_is_thirty_days():
    from app.config import Settings

    assert Settings(historical_retention_days=7).historical_retention_days == 30
    assert Settings(historical_retention_days=90).historical_retention_days == 90


def test_security_headers_include_csp(client):
    response = client.get("/api/health")
    assert "Content-Security-Policy" in response.headers
    assert "default-src 'self'" in response.headers["Content-Security-Policy"]
    assert response.headers.get("Permissions-Policy")


# ----------------------------------------------------------------------
# REL-01 — scheduler child tasks drain on shutdown
# ----------------------------------------------------------------------
def test_scheduler_jobs_are_tracked_and_drained(db_path, monkeypatch):
    from app.ingestion.providers.base import SourceProvider
    from app.ingestion.registry import PROVIDERS
    from app.scheduler import runner

    class Blocking(SourceProvider):
        key = "rss"
        provider_type = "news"

        def __init__(self):
            super().__init__()
            self.entered = None
            self.release = None

        async def fetch_raw(self):
            self.entered.set()
            await self.release.wait()
            return []

    async def scenario():
        provider = Blocking()
        provider.entered = asyncio.Event()
        provider.release = asyncio.Event()
        monkeypatch.setitem(PROVIDERS, "rss", provider)

        task = runner._spawn(runner._run_job("rss"))
        await asyncio.wait_for(provider.entered.wait(), timeout=5)
        assert task in runner._job_tasks

        await runner.cancel_running_jobs(timeout=5)
        assert task.done()
        assert runner._job_tasks == set()
        from app.ingestion.coordination import provider_running

        assert provider_running("rss") is False

    asyncio.run(scenario())


# ----------------------------------------------------------------------
# H6 — image discovery is cached
# ----------------------------------------------------------------------
def test_image_discovery_caches_results(monkeypatch):
    from app.api import events as events_api

    calls = {"count": 0}

    class Result:
        text = '<html><head><meta property="og:image" content="https://img.example/x.jpg"></head></html>'
        final_url = "https://publisher.example/article"

    async def fake_fetch(url):
        calls["count"] += 1
        return Result()

    monkeypatch.setattr(events_api, "safe_fetch", fake_fetch)
    events_api._IMAGE_CACHE.clear()

    async def scenario():
        first = await events_api.discover_image_url("https://publisher.example/article")
        second = await events_api.discover_image_url("https://publisher.example/article")
        return first, second

    first, second = asyncio.run(scenario())
    assert first == second == "https://img.example/x.jpg"
    assert calls["count"] == 1
