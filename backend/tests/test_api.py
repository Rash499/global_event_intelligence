"""API behaviour: pagination, filtering, alerts, anomalies, reports, country intel."""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone

import pytest

from tests.factories import authenticated_headers, create_shared_alert_rule, admin_headers_for_test


def _iso(hours_ago: float = 0) -> str:
    return (datetime.now(timezone.utc) - timedelta(hours=hours_ago)).isoformat()


@pytest.fixture()
def seeded(conn):
    """Insert a small, realistic event set."""
    rows = [
        ("Magnitude 7.2 earthquake strikes Japan", "natural_disaster", "earthquake", "Japan", "JP", 35.0, 139.0, "exact", 9.1, 0.88, "critical", 9.2, 2),
        ("Protesters clash with police in Nairobi", "protest_unrest", "riot", "Kenya", "KE", -1.29, 36.82, "city", 5.2, 0.71, "moderate", 6.1, 3),
        ("Flooding displaces thousands in Sri Lanka", "natural_disaster", "flood", "Sri Lanka", "LK", None, None, "country", 6.4, 0.66, "high", 6.8, 5),
        ("Parliament passes budget in Brazil", "political_development", "legislative_development", "Brazil", "BR", None, None, "country", 3.1, 0.62, "moderate", 3.4, 9),
    ]
    for title, category, sub, country, code, lat, lon, precision, severity, confidence, label, priority, hours in rows:
        conn.execute(
            """
            INSERT INTO events (
                title, summary, category, subcategory, country, country_code,
                latitude, longitude, location_precision, severity, severity_label,
                confidence, priority_score, priority_label, importance, event_state,
                occurred_at, event_time, first_seen_at, last_seen_at, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ongoing', ?, ?, ?, ?, ?)
            """,
            (
                title, title, category, sub, country, code, lat, lon, precision,
                severity, label, confidence, priority, "elevated",
                round(severity), _iso(hours), _iso(hours), _iso(hours), _iso(hours), _iso(hours),
            ),
        )
    return conn


# ----------------------------------------------------------------------
# Events
# ----------------------------------------------------------------------
def test_events_endpoint_returns_paginated_envelope(client, seeded):
    response = client.get("/api/events?limit=2")
    assert response.status_code == 200
    body = response.json()
    assert body["count"] == 2
    assert body["has_more"] is True
    assert body["next_cursor"]

    second = client.get("/api/events", params={"limit": 2, "cursor": body["next_cursor"]}).json()
    first_ids = {event["id"] for event in body["items"]}
    second_ids = {event["id"] for event in second["items"]}
    assert not (first_ids & second_ids)


def test_invalid_cursor_is_rejected(client, seeded):
    assert client.get("/api/events?cursor=not-a-cursor").status_code == 400


def test_event_filters(client, seeded):
    assert len(client.get("/api/events?category=natural_disaster").json()["items"]) == 2
    assert len(client.get("/api/events?country_code=JP").json()["items"]) == 1
    assert len(client.get("/api/events?min_severity=6").json()["items"]) == 2
    assert len(client.get("/api/events?min_confidence=0.8").json()["items"]) == 1
    assert len(client.get("/api/events?search=flood").json()["items"]) == 1


def test_event_sorting_by_severity(client, seeded):
    items = client.get("/api/events?sort=severity").json()["items"]
    severities = [event["severity"] for event in items]
    assert severities == sorted(severities, reverse=True)


def test_event_payload_exposes_precision_and_assessments(client, seeded):
    event = client.get("/api/events?country_code=LK").json()["items"][0]
    assert event["location"]["precision"] == "country"
    assert event["location"]["latitude"] is None  # no fabricated coordinates
    assert event["severity_label"] == "high"
    assert event["corroboration"]["level"] is not None


def test_event_detail_returns_sources_and_timeline(client, seeded, conn):
    event_id = conn.execute("SELECT id FROM events LIMIT 1").fetchone()["id"]
    conn.execute(
        "INSERT INTO articles (title, url, publisher, publisher_domain) VALUES (?,?,?,?)",
        ("Source article", "https://x.example/1", "Reuters", "reuters.com"),
    )
    article_id = conn.execute("SELECT id FROM articles LIMIT 1").fetchone()["id"]
    conn.execute("INSERT INTO event_articles (event_id, article_id) VALUES (?,?)", (event_id, article_id))
    conn.execute(
        "INSERT INTO event_timeline (event_id, occurred_at, change_type, description) VALUES (?,?,?,?)",
        (event_id, _iso(), "initial_report", "First report received."),
    )

    detail = client.get(f"/api/events/{event_id}").json()
    assert detail["sources"][0]["publisher"] == "Reuters"
    assert detail["timeline"][0]["change_type"] == "initial_report"
    assert "relationships" in detail
    assert "entities" in detail


def test_missing_event_returns_404(client, seeded):
    assert client.get("/api/events/999999").status_code == 404


# ----------------------------------------------------------------------
# Dashboard / statistics
# ----------------------------------------------------------------------
def test_dashboard_overview_uses_real_data(client, seeded):
    body = client.get("/api/dashboard/overview").json()
    assert body["totals"]["events"] == 4
    assert body["totals"]["critical_events"] == 1
    assert body["totals"]["countries_affected"] == 4
    assert body["coverage"]["events_with_coordinates"] == 2
    assert body["coverage"]["events_country_only"] == 2
    assert len(body["severity_distribution"]) == 6
    assert body["generated_at"]


def test_statistics_endpoint_is_unchanged_for_old_clients(client, seeded):
    body = client.get("/api/statistics/global").json()
    assert body["total_events"] == 4
    assert body["categories"]


# ----------------------------------------------------------------------
# Providers
# ----------------------------------------------------------------------
def test_providers_endpoint_lists_every_provider(client):
    body = client.get("/api/providers").json()
    keys = {item["provider"] for item in body["items"]}
    assert {"rss", "gdelt", "google_news", "usgs", "who", "reliefweb", "firms", "cap", "acled"} <= keys
    for item in body["items"]:
        assert item["status"] in {
            "healthy", "degraded", "unavailable", "not_configured", "disabled", "idle"
        }
        assert "last_success_at" in item
        assert "config_satisfied" in item


def test_unconfigured_providers_do_not_break_health(client):
    assert client.get("/api/health").json()["status"] == "ok"


# ----------------------------------------------------------------------
# Country intelligence
# ----------------------------------------------------------------------
def test_country_risk_explains_methodology_and_coverage(client, seeded):
    body = client.get("/api/countries/JP/risk").json()
    assert body["country"] == "Japan"
    assert body["total_events"] == 1
    assert body["coverage"]["note"]
    assert body["methodology"]
    assert body["limitations"]
    dimensions = {dimension["dimension"]: dimension for dimension in body["dimensions"]}
    assert dimensions["conflict_security"]["event_count"] == 0
    assert dimensions["natural_disasters"]["event_count"] == 1


def test_country_risk_severity_distribution_counts_unassessed(client, seeded):
    body = client.get("/api/countries/JP/risk").json()
    distribution = body["severity_distribution"]
    # The seeded earthquake (severity 9.1) is the only JP event.
    assert distribution == {
        "critical": 1, "high": 0, "moderate": 0,
        "low": 0, "minimal": 0, "unassessed": 0,
    }
    assert sum(distribution.values()) == body["total_events"]

    # An event with no recorded severity is unassessed - never folded
    # into a low band, which would claim knowledge we do not have.
    seeded.execute(
        """
        INSERT INTO events (title, category, country, country_code, severity, occurred_at, created_at)
        VALUES (?, ?, ?, ?, NULL, ?, ?)
        """,
        ("Unscored report from Japan", "protest_unrest", "Japan", "JP", _iso(1), _iso(1)),
    )
    seeded.commit()
    from app.intelligence.digest_cache import invalidate_snapshots

    invalidate_snapshots()
    body = client.get("/api/countries/JP/risk").json()
    assert body["total_events"] == 2
    assert body["severity_distribution"]["unassessed"] == 1
    assert body["severity_distribution"]["low"] == 0
    assert sum(body["severity_distribution"].values()) == body["total_events"]


def test_country_risk_reports_movement_timeline_and_signals(client, seeded):
    body = client.get("/api/countries/JP/risk").json()

    # Japan's earthquake was 2 hours ago: inside both the 24h and 7d windows,
    # with nothing in the preceding windows.
    assert body["movement"] == {
        "events_24h": 1,
        "events_previous_24h": 0,
        "events_7d": 1,
        "events_previous_7d": 0,
    }

    days = body["timeline"]["days"]
    assert len(days) == 7
    assert sum(day["total"] for day in days) == 1
    active = [day for day in days if day["total"]]
    assert len(active) == 1
    assert active[0]["by_category"]["natural_disaster"]["events"] == 1
    assert active[0]["by_category"]["natural_disaster"]["max_severity"] == 9.1

    signals = {signal["category"]: signal for signal in body["active_signals"]}
    assert signals["natural_disaster"]["event_count"] == 1
    assert signals["natural_disaster"]["max_severity"] == 9.1
    assert signals["natural_disaster"]["label"] == "Natural Disasters"


def test_countries_summary_reports_fixed_window_trend(client, seeded):
    body = client.get("/api/countries?days=30").json()
    rows = {row["country_code"]: row for row in body["items"]}
    # All seeded events are within the last 24 hours, none in the prior 7d.
    assert rows["JP"]["trend"] == {
        "events_24h": 1,
        "events_7d": 1,
        "events_previous_7d": 0,
        "direction": "rising",
    }
    assert rows["LK"]["trend"]["events_24h"] == 1


def test_convergence_requires_multiple_escalating_groups(client, conn):
    """Convergence = several category groups escalating in the same country
    and window, with per-group counts and evidence events attached."""

    def insert(title, category, code, severity, hours_ago):
        conn.execute(
            """
            INSERT INTO events (
                title, summary, category, country, country_code, severity,
                importance, occurred_at, event_time, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (title, title, category, code, code, severity, severity,
             _iso(hours_ago), _iso(hours_ago), _iso(hours_ago)),
        )

    # Japan: three groups escalating by volume (current > previous, >= 2).
    insert("Clash A", "armed_conflict", "JP", 7.0, 5)
    insert("Clash B", "armed_conflict", "JP", 6.0, 6)
    insert("Clash old", "armed_conflict", "JP", 6.0, 24 * 8)
    insert("Protest A", "protest_unrest", "JP", 5.0, 4)
    insert("Protest B", "protest_unrest", "JP", 5.5, 3)
    insert("Quake A", "natural_disaster", "JP", 7.5, 2)
    insert("Quake B", "natural_disaster", "JP", 6.5, 1)
    # Sri Lanka: only one group present - must not qualify.
    insert("Flood A", "natural_disaster", "LK", 6.0, 2)
    insert("Flood B", "natural_disaster", "LK", 6.0, 3)

    body = client.get("/api/convergence").json()
    assert body["min_groups"] == 3
    assert "preceding equal window" in body["definition"]
    countries = {item["country_code"]: item for item in body["items"]}
    assert set(countries) == {"JP"}

    japan = countries["JP"]
    assert japan["escalated_groups"] == 3
    groups = {group["group"]: group for group in japan["groups"]}
    assert groups["conflict_security"]["current"] == 2
    assert groups["conflict_security"]["previous"] == 1
    assert groups["conflict_security"]["reasons"] == ["volume_increase"]
    assert groups["natural_weather"]["evidence"]
    assert groups["natural_weather"]["evidence"][0]["title"] == "Quake A"

    # A single critical event can make a group escalate on severity alone.
    insert("Massive quake", "natural_disaster", "LK", 9.4, 1)
    insert("Outbreak A", "public_health", "LK", 5.0, 2)
    insert("Outbreak B", "public_health", "LK", 5.0, 3)
    insert("Riot A", "protest_unrest", "LK", 5.0, 2)
    insert("Riot B", "protest_unrest", "LK", 5.0, 4)
    from app.intelligence.digest_cache import invalidate_snapshots
    invalidate_snapshots()  # direct fixture inserts bypass the ingestion invalidation hook
    body = client.get("/api/convergence").json()
    countries = {item["country_code"]: item for item in body["items"]}
    assert "LK" in countries
    lk_groups = {group["group"]: group for group in countries["LK"]["groups"]}
    # Both routes fire here (3 current vs 0 previous, plus a critical event);
    # the critical-severity route must be among the stated reasons.
    assert "critical_severity" in lk_groups["natural_weather"]["reasons"]


def test_spatial_convergence_bins_three_categories(client, conn):
    from datetime import datetime, timezone
    now = datetime.now(timezone.utc).isoformat()
    for title, category in [("Flood observation", "natural_disaster"), ("Protest observation", "protest_unrest"), ("Clash observation", "armed_conflict")]:
        conn.execute("""
            INSERT INTO events(title,category,country,country_code,latitude,longitude,severity,occurred_at,event_time,created_at,importance)
            VALUES(?,?,?,?,?,?,?,?,?,?,?)
        """, (title, category, "Testland", "LK", 7.2, 79.8, 7, now, now, now, 8))
    body = client.get("/api/spatial-convergence").json()
    assert body["count"] == 1
    item = body["items"][0]
    assert item["distinct_event_types"] == 3
    assert item["score"] == 81
    assert item["severity"] == "high"
    assert item["nearest_country"]
    from app.alerts.evaluator import evaluate_all_rules
    assert evaluate_all_rules() == 1
    alert = client.get("/api/alerts").json()["items"][0]
    assert alert["reason"] == "Spatial convergence"
    assert alert["evidence"]["cell"] == item["cell"]


def test_intelligence_gaps_endpoint_reports_coverage_caveat(client, seeded):
    body = client.get("/api/intelligence-gaps").json()
    assert "gaps" in body and "providers" in body
    assert "not evidence" in body["caveat"]


def test_country_without_reporting_is_not_described_as_safe(client, seeded):
    body = client.get("/api/countries/NO/risk").json()
    assert body["coverage"]["level"] == "none"
    assert "does not indicate that conditions are safe" in body["coverage"]["note"]


def test_unknown_country_code_is_404(client):
    assert client.get("/api/countries/ZZ/risk").status_code == 404


# ----------------------------------------------------------------------
# Alerts
# ----------------------------------------------------------------------
def _refresh_alert_fixture(seeded):
    """Alert gate integration cases use events inside the 15-minute window."""
    seeded.execute(
        "UPDATE events SET occurred_at=?, event_time=?, last_seen_at=?, importance_score=80",
        (_iso(), _iso(), _iso()),
    )


def test_alert_freshness_prefers_latest_activity_over_old_occurrence(client, seeded):
    now = datetime.now(timezone.utc)
    old = (now - timedelta(days=20)).isoformat()
    recent = (now - timedelta(minutes=4)).isoformat()
    seeded.execute(
        "UPDATE events SET occurred_at=?, event_time=?, created_at=?, last_seen_at=?, importance_score=80 WHERE category='natural_disaster' AND country_code='JP'",
        (old, old, old, recent),
    )
    create_shared_alert_rule(client, {"name": "Recent Japan activity", "country_code": "JP", "category": "natural_disaster"})
    from app.alerts.evaluator import evaluate_all_rules

    assert evaluate_all_rules(now=now) == 1
    alert = client.get("/api/alerts").json()["items"][0]
    assert alert["event_title"] == "Magnitude 7.2 earthquake strikes Japan"


def test_alert_freshness_excludes_stale_latest_activity(client, seeded):
    now = datetime.now(timezone.utc)
    old = (now - timedelta(days=20)).isoformat()
    stale = (now - timedelta(hours=7)).isoformat()
    seeded.execute(
        "UPDATE events SET category='stale_alert_test', occurred_at=?, event_time=?, created_at=?, last_seen_at=?, updated_at=?, importance_score=80 WHERE category='natural_disaster' AND country_code='JP'",
        (old, old, old, stale, stale),
    )
    create_shared_alert_rule(client, {"name": "Stale Japan", "country_code": "JP", "category": "stale_alert_test"})
    from app.alerts.evaluator import evaluate_all_rules

    assert evaluate_all_rules(now=now) == 0


def test_alert_sensitivity_preference_persists_per_account(client):
    email = "alerts-user@example.com"
    registered = client.post("/api/auth/register", json={"email": email, "password": "long-demo-password", "display_name": "Alert User"})
    assert registered.status_code == 201
    token = registered.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    assert client.get("/api/alerts/preferences", headers=headers).json()["sensitivity"] == "critical_and_high"
    updated = client.put("/api/alerts/preferences", headers=headers, json={"sensitivity": "critical_only"})
    assert updated.status_code == 200
    assert client.get("/api/alerts/preferences", headers=headers).json()["sensitivity"] == "critical_only"
    assert client.get("/api/alerts/preferences").status_code == 401


def test_alert_rule_creation_and_evaluation(client, seeded):
    _refresh_alert_fixture(seeded)
    created = create_shared_alert_rule(
        client,
        {"name": "Japan earthquakes", "country_code": "jp", "category": "natural_disaster", "min_severity": 7},
    )
    assert created.status_code == 201

    from app.alerts.evaluator import evaluate_all_rules

    assert evaluate_all_rules() == 1

    alerts = client.get("/api/alerts").json()
    assert alerts["items"]
    alert = alerts["items"][0]
    assert alert["rule_name"] == "Japan earthquakes"
    assert alert["evidence"]["reasons"]
    assert alert["status"] == "new"


def test_alert_evaluation_is_idempotent(client, seeded):
    _refresh_alert_fixture(seeded)
    create_shared_alert_rule(client, {"name": "All disasters", "category": "natural_disaster"})
    from app.alerts.evaluator import evaluate_all_rules

    first = evaluate_all_rules()
    second = evaluate_all_rules()
    assert first == 1  # event-level suppression prevents duplicates in a later evaluation
    assert second == 0


def test_alert_status_transitions(client, seeded):
    _refresh_alert_fixture(seeded)
    create_shared_alert_rule(client, {"name": "Any disaster", "category": "natural_disaster"})
    from app.alerts.evaluator import evaluate_all_rules

    evaluate_all_rules()
    alert_id = client.get("/api/alerts").json()["items"][0]["id"]

    admin_headers = admin_headers_for_test(client)
    response = client.post(
        f"/api/alerts/{alert_id}/status", json={"status": "acknowledged"}, headers=admin_headers
    )
    assert response.status_code == 200
    alert = client.get("/api/alerts?status=acknowledged").json()["items"][0]
    assert alert["id"] == alert_id
    acknowledged_at = alert["acknowledged_at"]
    assert client.post(
        f"/api/alerts/{alert_id}/status", json={"status": "acknowledged"}, headers=admin_headers
    ).status_code == 200
    repeated = client.get("/api/alerts?status=acknowledged").json()["items"][0]
    assert repeated["acknowledged_at"] == acknowledged_at


def test_invalid_alert_status_is_rejected(client, seeded):
    assert client.post("/api/alerts/1/status", json={"status": "exploded"}).status_code == 422


def test_alert_rule_deletion(client):
    rule_id = create_shared_alert_rule(client, {"name": "Temp"}).json()["id"]
    admin_headers = admin_headers_for_test(client)
    assert client.delete(f"/api/alert-rules/{rule_id}", headers=admin_headers).status_code == 204
    assert client.get("/api/alert-rules").json()["items"] == []


# ----------------------------------------------------------------------
# Anomalies
# ----------------------------------------------------------------------
def test_anomaly_detection_requires_a_baseline(client, seeded):
    """A single busy window with no history must not raise an anomaly."""
    body = client.get("/api/anomalies").json()
    assert body["count"] == 0


def test_anomaly_is_detected_against_a_real_baseline(client, conn):
    now = datetime.now(timezone.utc)
    # Seven quiet windows, then a burst of 8 conflict events in the last window.
    for index in range(7):
        occurred = now - timedelta(hours=24 * (index + 1) + 6)
        for _ in range(2):
            conn.execute(
                "INSERT INTO events (title, category, country_code, occurred_at, event_time) "
                "VALUES ('Background', 'armed_conflict', 'UA', ?, ?)",
                (occurred.isoformat(), occurred.isoformat()),
            )
    burst_ids = []
    for _ in range(8):
        occurred = now - timedelta(hours=2)
        cursor = conn.execute(
            "INSERT INTO events (title, category, country_code, occurred_at, event_time) "
            "VALUES ('Burst event', 'armed_conflict', 'UA', ?, ?)",
            (occurred.isoformat(), occurred.isoformat()),
        )
        burst_ids.append(cursor.lastrowid)
    # Anomaly detection requires at least two independent publishers.
    for index, event_id in enumerate(burst_ids):
        conn.execute(
            "INSERT INTO articles (title, url, publisher_domain) VALUES (?,?,?)",
            (f"Report {index}", f"https://outlet{index}.example/a", f"outlet{index}.example"),
        )
        article_id = conn.execute("SELECT last_insert_rowid() AS id").fetchone()["id"]
        conn.execute("INSERT INTO event_articles (event_id, article_id) VALUES (?,?)", (event_id, article_id))
    conn.execute(
        "INSERT INTO collection_runs (provider_key, trigger, status, started_at) VALUES ('rss','scheduled','healthy',?)",
        (_iso(1),),
    )

    body = client.get("/api/anomalies").json()
    assert body["count"] >= 1
    anomaly = body["items"][0]
    assert anomaly["dimension"] in {"category", "country"}
    assert anomaly["observed"] >= 8
    assert anomaly["expected"] < anomaly["observed"]
    assert anomaly["sample_event_ids"]


# ----------------------------------------------------------------------
# Reports and export
# ----------------------------------------------------------------------
def test_report_generation_contains_evidence_and_limitations(client, seeded):
    report = client.post("/api/reports", json={"scope": "global", "days": 30}).json()
    assert report["title"]
    assert report["all_events"]
    assert report["executive_summary"]
    assert report["methodology"]
    assert report["contradictions_and_uncertainty"]
    assert report["coverage"]


def test_report_export_csv_and_html(client, seeded):
    report_id = client.post("/api/reports", json={"scope": "country", "scope_value": "JP"}).json()["id"]

    csv_response = client.get(f"/api/reports/{report_id}/export?format=csv")
    assert csv_response.status_code == 200
    assert "text/csv" in csv_response.headers["content-type"]
    assert "event_id" in csv_response.text

    html_response = client.get(f"/api/reports/{report_id}/export?format=html")
    assert html_response.status_code == 200
    assert "<html" in html_response.text
    assert "Methodology and limitations" in html_response.text


def test_unknown_report_is_404(client):
    assert client.get("/api/reports/999/export?format=csv").status_code == 404


def test_report_is_persisted(client, seeded):
    client.post("/api/reports", json={"scope": "global"})
    listed = client.get("/api/reports").json()["items"]
    assert len(listed) == 1


# ----------------------------------------------------------------------
# Search / saved searches / entities / system
# ----------------------------------------------------------------------
def test_unified_search_across_types(client, seeded):
    body = client.get("/api/search", params={"q": "Japan"}).json()
    assert body["events"]
    assert body["countries"][0]["country_code"] == "JP"


def test_saved_search_lifecycle(client):
    headers = authenticated_headers(client)
    created = client.post(
        "/api/saved-searches", headers=headers,
        json={"name": "Japan quakes", "query": "japan", "filters": {"category": "natural_disaster"}},
    )
    assert created.status_code == 201
    listed = client.get("/api/saved-searches", headers=headers).json()["items"]
    assert listed[0]["filters"]["category"] == "natural_disaster"
    assert client.delete(f"/api/saved-searches/{created.json()['id']}", headers=headers).status_code == 204


def test_saved_search_requires_a_name(client):
    assert client.post(
        "/api/saved-searches", headers=authenticated_headers(client), json={"query": "x"}
    ).status_code == 422


def test_entity_endpoints(client, seeded, conn):
    from app.intelligence.entities import extract_entities, upsert_entities

    event_id = conn.execute("SELECT id FROM events LIMIT 1").fetchone()["id"]
    upsert_entities(conn, event_id, extract_entities("The Ministry of Interior and NATO responded to Hezbollah."))

    listed = client.get("/api/entities").json()
    assert listed["count"] >= 3
    entity_id = listed["items"][0]["id"]
    detail = client.get(f"/api/entities/{entity_id}").json()
    assert detail["events"]
    assert "relationships" in detail


def test_entity_extraction_keeps_types_separate():
    from app.intelligence.entities import extract_entities

    entities = extract_entities("Georgia the country and Georgia the state disagree.")
    types = {entity["entity_type"] for entity in entities}
    assert "country" in types


def test_system_status_requires_admin_and_retains_public_health(client, conn):
    assert client.get("/api/system/status").status_code == 401
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json() == {
        "status": "ok",
        "service": "global-event-intelligence-api",
    }

    registered = client.post(
        "/api/auth/register",
        json={
            "email": "status-operator@example.com",
            "password": "long-demo-password",
            "display_name": "Status Operator",
        },
    )
    assert registered.status_code == 201
    token = registered.json()["access_token"]
    assert client.get(
        "/api/system/status", headers={"Authorization": f"Bearer {token}"}
    ).status_code == 403

    conn.execute("UPDATE users SET role = 'admin' WHERE email = ?", ("status-operator@example.com",))
    conn.commit()
    response = client.get(
        "/api/system/status", headers={"Authorization": f"Bearer {token}"}
    )
    assert response.status_code == 200
    body = response.json()
    assert body["database"]["available"] is True
    assert body["database"]["migrations"]["up_to_date"] is True
    assert body["database"]["path"]
    assert "jobs" in body["scheduler"]
    assert body["security"]["demo_data_enabled"] is False


def test_taxonomy_endpoint(client):
    body = client.get("/api/taxonomy").json()
    assert body["version"] == "1.0"
    assert len(body["categories"]) == 16


# ----------------------------------------------------------------------
# Map layer: location precision must be explicit
# ----------------------------------------------------------------------
def test_map_layer_separates_coordinates_from_country_level(client, seeded):
    body = client.get("/api/map/events?days=7").json()

    plotted = {item["id"] for item in body["items"] if item["latitude"] is not None}
    assert plotted, "coordinate events should be returned"
    # Country-only rows may appear in the payload but must be labelled as such,
    # so the UI can shade a region instead of inventing a pin.
    for item in body["items"]:
        assert "location_precision" in item
        if item["location_precision"] == "country":
            assert item["latitude"] is None

    # Country aggregates carry a display anchor for the UI bubble, while the
    # individual country-level events themselves keep latitude = None.
    for row in body["country_shading"]:
        assert row["is_country_aggregate"] is True
        assert row["latitude"] is not None and row["longitude"] is not None
    assert body["coverage"]["country_level_only"] >= 1
    assert body["coverage"]["plotted_with_coordinates"] >= 1
    assert body["legend"]["severity_bands"]


def test_map_layer_precision_filter(client, seeded):
    coords = client.get("/api/map/events?days=7&precision=coordinates").json()
    assert all(item["latitude"] is not None for item in coords["items"])

    country = client.get("/api/map/events?days=7&precision=country").json()
    assert country["items"]
    assert all(item["location_precision"] == "country" for item in country["items"])
    # The shading payload groups country-only events per country.
    assert {row["country_code"] for row in country["country_shading"]} <= {"LK", "BR"}


def test_map_layer_major_only_last_7_days(client, seeded, conn):
    # An old major event (10 days ago) must fall outside the 7-day window.
    conn.execute(
        """
        INSERT INTO events (
            title, summary, category, subcategory, country, country_code,
            latitude, longitude, location_precision, severity, severity_label,
            confidence, priority_score, priority_label, importance, event_state,
            occurred_at, event_time, first_seen_at, last_seen_at, created_at
        ) VALUES ('Old major quake', 'Old major quake', 'natural_disaster',
                  'earthquake', 'Japan', 'JP', 35.0, 139.0, 'exact', 9.5,
                  'critical', 0.9, 9.5, 'elevated', 9, 'ongoing',
                  ?, ?, ?, ?, ?)
        """,
        (_iso(240), _iso(240), _iso(240), _iso(240), _iso(240)),
    )
    body = client.get("/api/map/events?days=7&major_only=true").json()
    assert body["major_only"] is True
    assert "severity >= 6.5" in body["major_definition"]
    titles = {item["title"] for item in body["items"]}
    # Only the recent severity-9.1/importance-9 earthquake qualifies; the
    # moderate/minor recent events and the old major event are excluded.
    assert titles == {"Magnitude 7.2 earthquake strikes Japan"}

    everything = client.get("/api/map/events?days=7").json()
    assert everything["major_only"] is False
    assert len(everything["items"]) > len(body["items"])


def test_map_layer_plots_approximate_and_admin_region_coordinates(client, conn):
    """'near <city>' (approximate) and admin_region events carry real
    coordinates and must be counted/plotted - a stale whitelist dropped them."""
    rows = [
        ("Quake near Tokyo", "JP", 35.67, 139.65, "approximate"),
        ("Flooding in Bavaria region", "DE", 49.0, 11.4, "admin_region"),
        ("Country only report", "LK", None, None, "country"),
    ]
    for title, code, lat, lon, precision in rows:
        conn.execute(
            """
            INSERT INTO events (
                title, summary, category, country, country_code, latitude,
                longitude, location_precision, severity, importance,
                occurred_at, event_time, created_at
            ) VALUES (?, ?, 'natural_disaster', 'X', ?, ?, ?, ?, 7.0, 7, ?, ?, ?)
            """,
            (title, title, code, lat, lon, precision, _iso(2), _iso(2), _iso(2)),
        )
    body = client.get("/api/map/events?days=7&precision=coordinates").json()
    precisions = {item["location_precision"] for item in body["items"]}
    assert precisions == {"approximate", "admin_region"}
    assert body["coverage"]["plotted_with_coordinates"] == 2


def test_map_layer_rejects_unknown_precision(client, seeded):
    assert client.get("/api/map/events?precision=guessed").status_code == 422


def test_map_layer_categories_filter_and_freshness(client, seeded):
    """Map layers filter by taxonomy categories, and freshness is reported
    for every category in the window - including filtered-out layers, so a
    switched-off layer still shows how fresh its stored data is."""
    body = client.get("/api/map/events?days=7&categories=natural_disaster").json()
    assert {item["category"] for item in body["items"]} == {"natural_disaster"}
    assert body["categories"] == ["natural_disaster"]

    fresh = {row["category"]: row for row in body["freshness"]["category_freshness"]}
    assert fresh["natural_disaster"]["events"] == 2
    assert fresh["protest_unrest"]["events"] == 1
    assert fresh["natural_disaster"]["latest_event_at"]
    assert body["freshness"]["latest_event_at"]
    assert "latest_ingestion_at" in body["freshness"]

    # Unknown categories are rejected, never silently ignored.
    assert client.get("/api/map/events?categories=not_a_category").status_code == 422
    # An explicitly empty layer selection means "no layers", not "no filter".
    empty = client.get("/api/map/events?days=7&categories=").json()
    assert empty["items"] == []
    assert empty["country_shading"] == []


def test_ingestion_status_reports_lock_state(client):
    body = client.get("/api/ingestion/status").json()
    assert body["running"] is False
    assert isinstance(body["enabled_providers"], list)
    assert isinstance(body["recent_runs"], list)


def test_round_is_null_safe_on_empty_aggregates(client):
    """Aggregates over empty tables must return null, never a 500.

    SQLite's own ``round(NULL, 2)`` behaviour varies by build; the connection
    registers a NULL-safe implementation so this is stable everywhere.
    """
    for path in ["/api/statistics/overview", "/api/countries?days=30", "/api/dashboard/overview"]:
        response = client.get(path)
        assert response.status_code == 200, path

    payload = client.get("/api/statistics/overview").json()
    assert payload["total_events"] == 0
    assert payload["categories"] == []
    assert payload["category_breakdown"] == []
    assert payload["timeline"] == []


def test_country_risk_on_empty_country_returns_null_averages(client):
    body = client.get("/api/countries/JP/risk").json()
    assert body["total_events"] == 0
    assert all(dimension["average_severity"] is None for dimension in body["dimensions"])
    assert body["coverage"]["level"] == "none"


def test_alerts_do_not_starve_other_events_or_rules(client, conn):
    """One evaluation should alert every eligible event, deduping across rules."""
    now = datetime.now(timezone.utc)
    timestamp = now.isoformat()
    for index in range(4):
        conn.execute(
            """INSERT INTO events(title,category,country_code,severity,confidence,importance,
                       importance_score,occurred_at,event_time,last_seen_at,created_at)
               VALUES(?,?,?,?,?,?,?,?,?,?,?)""",
            (f"Conflict report {index}", "armed_conflict", "LK", 7.1, 0.9, 8, 80,
             timestamp, timestamp, timestamp, timestamp),
        )
    create_shared_alert_rule(client, {"name": "Conflict rule A", "category": "armed_conflict"})
    create_shared_alert_rule(client, {"name": "Conflict rule B", "category": "armed_conflict"})

    from app.alerts.evaluator import evaluate_all_rules

    assert evaluate_all_rules(now=now) == 4
    body = client.get("/api/alerts").json()
    assert len(body["items"]) == 4
    assert len({item["event_id"] for item in body["items"]}) == 4
    assert all(len(item["evidence"]["matched_rules"]) == 2 for item in body["items"])


def test_alert_rule_threshold_overrides_global_severity_and_importance_floors(client, conn):
    now = datetime.now(timezone.utc)
    timestamp = now.isoformat()
    conn.execute(
        """INSERT INTO events(title,category,country_code,severity,confidence,importance,
                   importance_score,occurred_at,event_time,last_seen_at,updated_at,created_at)
           VALUES(?,?,?,?,?,?,?,?,?,?,?,?)""",
        ("Small monitored protest", "threshold_override_test", "LK", 4.0, 0.8, 2, 20,
         timestamp, timestamp, timestamp, timestamp, timestamp),
    )
    response = create_shared_alert_rule(client, {
        "name": "Low-threshold monitoring", "category": "threshold_override_test",
        "min_severity": 3.0, "min_importance": 10,
    })
    assert response.status_code == 201

    from app.alerts.evaluator import evaluate_all_rules

    assert evaluate_all_rules(now=now) == 1


def test_alert_cursor_filters_diagnostics_and_explain(client, conn):
    now = datetime.now(timezone.utc)
    timestamp = now.isoformat()
    for index in range(2):
        conn.execute(
            """INSERT INTO events(title,category,country_code,severity,confidence,importance,
                       importance_score,occurred_at,event_time,last_seen_at,updated_at,created_at)
               VALUES(?,?,?,?,?,?,?,?,?,?,?,?)""",
            (f"Cursor incident {index}", "cursor_alert_test", "LK", 7, 0.9, 8, 80,
             timestamp, timestamp, timestamp, timestamp, timestamp),
        )
    rule_id = create_shared_alert_rule(client, {
        "name": "Cursor test", "category": "cursor_alert_test",
    }).json()["id"]
    from app.alerts.evaluator import evaluate_all_rules

    assert evaluate_all_rules(now=now) == 2
    first = client.get("/api/alerts?limit=1&category=cursor_alert_test").json()
    assert len(first["items"]) == 1
    assert first["next_cursor"]
    second = client.get(
        f"/api/alerts?limit=1&category=cursor_alert_test&cursor={first['next_cursor']}"
    ).json()
    assert len(second["items"]) == 1
    assert second["items"][0]["id"] != first["items"][0]["id"]
    assert client.get("/api/alerts/diagnostics").json()["items"]
    explanation = client.get(
        f"/api/alerts/explain?event_id={first['items'][0]['event_id']}&rule_id={rule_id}"
    ).json()
    assert explanation["would_fire"] is False
    assert explanation["rejected_by"] == "event_dedup"


def test_alert_rule_patch_enable_disable_and_preview(client, conn):
    now = datetime.now(timezone.utc)
    stamp = now.isoformat()
    conn.execute(
        """INSERT INTO events(title,category,country_code,severity,confidence,importance,
                   importance_score,occurred_at,event_time,last_seen_at,updated_at,created_at)
           VALUES(?,?,?,?,?,?,?,?,?,?,?,?)""",
        ("Preview conflict", "preview_alert_test", "LK", 7, .9, 8, 80,
         stamp, stamp, stamp, stamp, stamp),
    )
    body = {"name": "Preview rule", "category": "preview_alert_test"}
    rule_id = create_shared_alert_rule(client, body).json()["id"]
    preview = client.post("/api/alert-rules/preview", json=body).json()
    assert preview["would_match"] == 1
    assert preview["would_pass_noise_gates"] == 1
    patched = client.patch(
        f"/api/alert-rules/{rule_id}", json={"enabled": False}, headers=admin_headers_for_test(client)
    )
    assert patched.status_code == 200
    assert patched.json()["enabled"] is False


def test_alert_escalation_updates_existing_alert_and_timeline(client, conn):
    now = datetime.now(timezone.utc)
    stamp = now.isoformat()
    event_id = conn.execute(
        """INSERT INTO events(title,category,country_code,severity,confidence,importance,
                   importance_score,occurred_at,event_time,last_seen_at,updated_at,created_at)
           VALUES(?,?,?,?,?,?,?,?,?,?,?,?)""",
        ("Escalating event", "escalation_test", "LK", 7.0, .9, 8, 80,
         stamp, stamp, stamp, stamp, stamp),
    ).lastrowid
    create_shared_alert_rule(client, {"name": "Escalation rule", "category": "escalation_test"})
    from app.alerts.evaluator import evaluate_all_rules

    assert evaluate_all_rules(now=now) == 1
    original = client.get("/api/alerts").json()["items"][0]
    later = now + timedelta(minutes=2)
    conn.execute("UPDATE events SET severity=8.8, updated_at=?, last_seen_at=? WHERE id=?", (later.isoformat(), later.isoformat(), event_id))
    assert evaluate_all_rules(now=later) == 0
    updated = client.get("/api/alerts").json()["items"][0]
    assert updated["id"] == original["id"]
    assert updated["occurrence_count"] == 2
    assert updated["peak_severity"] == 8.8
    assert conn.execute("SELECT COUNT(*) FROM alert_updates WHERE alert_id=? AND trigger='crossed_critical'", (original["id"],)).fetchone()[0] == 1


def test_alert_evaluator_5000_events_by_50_matching_rules_sqlite_budget(client, conn, monkeypatch):
    import time
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "alert_max_per_evaluation", 5001)
    stamp = datetime.now(timezone.utc).isoformat()
    conn.executemany(
        "INSERT INTO events(title,category,severity,importance_score,last_seen_at,updated_at,created_at) VALUES(?,?,?,?,?,?,?)",
        ((f"Benchmark event {i}", "benchmark_events", 8, 80, stamp, stamp, stamp) for i in range(5000)),
    )
    conn.executemany(
        "INSERT INTO alert_rules(name,category,enabled) VALUES(?,?,1)",
        ((f"Benchmark rule {i}", "benchmark_events") for i in range(50)),
    )
    from app.alerts.evaluator import evaluate_all_rules

    started = time.perf_counter()
    assert evaluate_all_rules(now=datetime.now(timezone.utc)) == 5000
    elapsed = time.perf_counter() - started
    created = conn.execute("SELECT COUNT(*) FROM alerts").fetchone()[0]
    matched = conn.execute("SELECT COUNT(*) FROM alert_rule_matches").fetchone()[0]
    print(f"SQLite alert benchmark: 5000 events x 50 matching rules, {created} alerts, {matched} rule matches in {elapsed:.3f}s")
    assert created == 5000
    assert matched == 250000
    assert elapsed < 120, f"5,000 events x 50 matching rules took {elapsed:.2f}s (budget 120s)"


def test_notification_channel_secrets_are_never_returned(client):
    registered = client.post("/api/auth/register", json={
        "email": "channel-user@example.com", "password": "long-demo-password", "display_name": "Channel User",
    })
    headers = {"Authorization": f"Bearer {registered.json()['access_token']}"}
    saved = client.post("/api/alerts/channels", headers=headers, json={
        "channel": "ntfy", "enabled": True,
        "config": {"topic_url": "https://ntfy.example/private", "token": "never-return-this"},
    })
    assert saved.status_code == 200
    listed = client.get("/api/alerts/channels", headers=headers).json()["items"][0]
    assert listed["config"]["token"] == "••••••"
    assert "never-return-this" not in str(listed)
