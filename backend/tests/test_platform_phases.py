"""Master plan Phases 5, 6, 7, 8, 10, 11, 12, 14, 15 increments."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from app.intelligence.language import detect_language
from tests.factories import insert_event


def _iso(days_ago: float) -> str:
    return (datetime.now(timezone.utc) - timedelta(days=days_ago)).isoformat()


def _headers(client, email="analyst@example.com"):
    assert client.post(
        "/api/auth/register",
        json={"email": email, "password": "password123", "display_name": "Analyst"},
    ).status_code == 201
    login = client.post(
        "/api/auth/login", json={"email": email, "password": "password123"}
    )
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def test_geoint_geojson_exports_carry_precision(client, conn):
    insert_event(conn, 0, title="Quake near Sendai", summary="Quake",
                 latitude=38.27, longitude=141.02, location_precision="city",
                 occurred_at=_iso(1), hours_ago=24)
    conn.commit()
    payload = client.get("/api/geoint/events.geojson?days=7").json()
    assert payload["type"] == "FeatureCollection"
    feature = payload["features"][0]
    assert feature["geometry"] == {"type": "Point", "coordinates": [141.02, 38.27]}
    assert feature["properties"]["location_precision"] == "city"
    situations = client.get("/api/geoint/situations.geojson").json()
    assert situations == {"type": "FeatureCollection", "features": []}


def test_early_warning_bands_have_evidence_and_method(client, conn):
    # Baseline: 1 event per window for three windows; now: 5 events.
    for i in range(3):
        insert_event(conn, i, title=f"Earlier Nairobi report {i}", summary="x",
                     category="protest_unrest", country="Kenya", country_code="KE",
                     occurred_at=_iso(10 + i * 7), hours_ago=(10 + i * 7) * 24, severity=5)
    for i in range(5):
        insert_event(conn, 10 + i, title=f"Nairobi unrest report {i}", summary="x",
                     category="protest_unrest", country="Kenya", country_code="KE",
                     occurred_at=_iso(1), hours_ago=24, severity=8.5)
    conn.commit()
    payload = client.get("/api/early-warning?days=7").json()
    finding = next(f for f in payload["findings"] if f["country_code"] == "KE")
    assert finding["risk_band"] in ("elevated", "high")
    assert finding["evidence_events"]
    assert "not a forecast" in payload["method"]


def test_impact_summary_labels_reported_not_modelled(client, conn):
    insert_event(conn, 0, title="Cholera spreads", summary="x",
                 category="public_health", country="Sudan", country_code="SD",
                 occurred_at=_iso(2), hours_ago=48, severity=7)
    conn.commit()
    payload = client.get("/api/impact/countries/SD").json()
    health = next(i for i in payload["indicators"] if i["category"] == "public_health")
    assert health["events"] == 1 and health["kind"] == "reported"
    assert "not confirmed casualties" in payload["method"]


def test_graph_explore_walks_existing_tables(client, conn):
    event_id = insert_event(conn, 0, title="Port strike", summary="x")
    cursor = conn.execute(
        "INSERT INTO entities (name, normalized_name, entity_type, mention_count) VALUES ('Dock Workers Union','dock workers union','organization',3)"
    )
    entity_id = cursor.lastrowid
    conn.execute(
        "INSERT INTO event_entity_mentions (event_id, entity_id, role, confidence) VALUES (?, ?, 'actor', 0.9)",
        (event_id, entity_id),
    )
    conn.commit()
    payload = client.get(f"/api/graph/explore?item_type=event&item_id={event_id}").json()
    labels = {(n["type"], n["label"]) for n in payload["nodes"]}
    assert ("entity", "Dock Workers Union") in labels
    assert payload["edges"][0]["relationship"] == "mentions"
    assert client.get("/api/graph/explore?item_type=event&item_id=999999").status_code == 404
    assert client.get("/api/graph/explore?item_type=bogus&item_id=1").status_code == 422


def test_multilingual_classification_and_detection():
    from app.intelligence.classification import classify_article

    assert detect_language("Un terremoto sacudió la costa y dejó daños en edificios de la ciudad") == "es"
    assert detect_language("Des centaines de personnes ont manifesté dans les rues de Paris") == "fr"
    assert classify_article({
        "title": "Terremoto de magnitud 6.8 sacude la costa de Valparaíso",
        "description": "Un terremoto sacudió la costa",
    })["category"] == "natural_disaster"
    assert classify_article({
        "title": "Manifestations massives à Paris",
        "description": "Des milliers de personnes ont manifesté à Paris",
    })["category"] == "protest_unrest"


def test_pipeline_stage_metrics_aggregate_runs(client, conn):
    import json as json_lib

    conn.execute(
        "INSERT INTO collection_runs (provider_key, trigger, status, started_at, duration_ms, details) "
        "VALUES ('rss', 'manual', 'success', datetime('now'), 900, ?)",
        (json_lib.dumps({"stages_ms": {"fetch": 300.0, "classify": 120.0}}),),
    )
    conn.commit()
    payload = client.get("/api/system/pipeline-stages").json()
    assert payload["stages"]["fetch"]["median_ms"] == 300.0
    assert payload["providers"]["rss"]["runs"] == 1


def test_evidence_search_abstains_without_evidence(client, conn):
    insert_event(conn, 0, title="Earthquake strikes Sendai", summary="Strong quake")
    conn.commit()
    headers = _headers(client)
    found = client.post(
        "/api/ai/evidence", json={"query": "earthquake Sendai"}, headers=headers
    ).json()
    assert found["status"] == "evidence"
    assert found["results"][0]["title"] == "Earthquake strikes Sendai"
    abstained = client.post(
        "/api/ai/evidence", json={"query": "volcano Reykjavik harbour"}, headers=headers
    ).json()
    assert abstained["status"] == "abstained"
    assert abstained["results"] == []
    # Conversational assistant endpoints require authentication; evidence retrieval does too.
    assert client.post("/api/ai/query", json={"question": "hi"}).status_code == 401
    assert client.post("/api/ai/evidence", json={"query": "earthquake"}).status_code == 401


def test_request_id_is_echoed(client):
    response = client.get("/api/health", headers={"X-Request-ID": "trace-123"})
    assert response.headers.get("x-request-id") == "trace-123"
    minted = client.get("/api/health")
    assert minted.headers.get("x-request-id")


def test_alert_quiet_period_and_assignment(client, conn):
    from app.alerts.evaluator import evaluate_all_rules

    headers = _headers(client)
    rule = client.post(
        "/api/alert-rules",
        json={"name": "Nairobi watch", "country_code": "KE", "quiet_hours": 12},
        headers=headers,
    ).json()
    event_id = insert_event(conn, 0, title="Nairobi protest turns violent",
                            summary="Protest", category="protest_unrest",
                            country="Kenya", country_code="KE", severity=9.0,
                            confidence=0.9, occurred_at=_iso(0.003), hours_ago=0.1)
    article = conn.execute(
        "INSERT INTO articles (title, url, source_tier) VALUES ('Wire report', 'https://example.invalid/w1', 1)"
    ).lastrowid
    conn.execute(
        "INSERT INTO event_articles (event_id, article_id) VALUES (?, ?)",
        (event_id, article),
    )
    conn.commit()
    assert evaluate_all_rules() >= 1
    # Second evaluation inside the quiet period creates nothing new.
    assert evaluate_all_rules() == 0
    alerts = client.get("/api/alerts", headers=headers).json()["items"]
    mine = next(a for a in alerts if a["event_id"] == event_id)
    assigned = client.post(
        f"/api/alerts/{mine['id']}/assign", json={"assigned": True}, headers=headers
    )
    assert assigned.status_code == 200
    assert assigned.json()["assigned_to"] is not None
