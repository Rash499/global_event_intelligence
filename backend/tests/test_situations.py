"""Phase 2 situation intelligence: discovery, lifecycle, analyst
corrections and authorization. The grouping scenario is the master
plan's governing example — several distinct reports (protests,
transport disruption, emergency announcement, police deployment)
must surface as ONE developing situation, linked and never merged.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from app.intelligence import situations as svc
from tests.factories import insert_event


def _iso(hours_ago: float) -> str:
    return (datetime.now(timezone.utc) - timedelta(hours=hours_ago)).isoformat()


def _headers(client, conn, email="analyst@example.com"):
    registered = client.post(
        "/api/auth/register",
        json={"email": email, "password": "password123", "display_name": "Analyst"},
    )
    assert registered.status_code == 201
    login = client.post(
        "/api/auth/login", json={"email": email, "password": "password123"}
    )
    assert login.status_code == 200
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def _six_event_scenario(conn):
    """Six distinct reports, one developing situation in Nairobi."""
    specs = [
        ("Demonstrations reported across Nairobi city centre", "protest_unrest", 30),
        ("Transport disruptions spread across Nairobi region", "transportation", 26),
        ("Government emergency announcement on Nairobi unrest", "political_development", 22),
        ("Additional demonstrations reported in Nairobi suburbs", "protest_unrest", 18),
        ("Internet connectivity disruptions hit Nairobi", "cyber_technology", 12),
        ("Police deployments reported across Nairobi", "crime_public_safety", 6),
    ]
    ids = []
    for index, (title, category, hours) in enumerate(specs):
        ids.append(
            insert_event(
                conn,
                index,
                title=title,
                summary=title,
                category=category,
                country="Kenya",
                country_code="KE",
                latitude=-1.29,
                longitude=36.82,
                location_precision="city",
                severity=6.0,
                confidence=0.8,
                occurred_at=_iso(hours),
                hours_ago=hours,
            )
        )
    # One shared actor ties the reports together.
    cursor = conn.execute(
        "INSERT INTO entities (name, normalized_name, entity_type, mention_count) "
        "VALUES (?, ?, ?, ?)",
        ("National Police Service", "national police service", "organization", 6),
    )
    entity_id = cursor.lastrowid
    for event_id in ids:
        conn.execute(
            "INSERT INTO event_entity_mentions (event_id, entity_id, role, confidence) "
            "VALUES (?, ?, 'actor', 0.9)",
            (event_id, entity_id),
        )
    # An unrelated event: different country, far away in place, no
    # shared actors — it must NOT join the situation.
    other = insert_event(
        conn,
        99,
        title="Magnitude 6.0 earthquake strikes off the coast of Sendai, Japan",
        summary="Offshore earthquake near Sendai, Japan",
        category="natural_disaster",
        country="Japan",
        country_code="JP",
        latitude=38.27,
        longitude=141.02,
        location_precision="city",
        severity=8.0,
        occurred_at=_iso(10),
        hours_ago=10,
    )
    conn.commit()
    return ids, other


def test_discovery_groups_six_reports_into_one_situation(conn):
    ids, other = _six_event_scenario(conn)
    result = svc.discover_situations(conn, days=14)
    assert result["created"] == 1
    detail = svc.situation_detail(conn, result["situations"][0])
    member_ids = {e["id"] for e in detail["events"]}
    assert member_ids == set(ids)
    assert other not in member_ids
    # Events are linked, not merged: six distinct events remain.
    assert detail["event_count"] == 6
    assert detail["primary_country_code"] == "KE"
    assert detail["actors"][0]["name"] == "National Police Service"
    assert detail["geographic_extent"]["country_codes"] == ["KE"]
    assert detail["status"] in svc.STATUSES
    assert detail["status_reason"]  # explainable, never bare
    # Link evidence is stored per event.
    assert all(e["link_reason"] for e in detail["events"])

    # Idempotent: a second run updates nothing and creates nothing.
    again = svc.discover_situations(conn, days=14)
    assert again["created"] == 0
    assert svc.list_situations(conn)["count"] == 1


def test_stale_situation_is_monitoring_not_resolved(conn):
    old = [
        insert_event(
            conn, i, title=f"Border clash report {i} near Juba",
            summary="Border clash near Juba", category="armed_conflict",
            country="South Sudan", country_code="SS", latitude=4.85,
            longitude=31.57, location_precision="city", severity=7.0,
            occurred_at=_iso(24 * 6 + i), hours_ago=24 * 6 + i,
        )
        for i in range(3)
    ]
    conn.commit()
    result = svc.discover_situations(conn, days=14)
    assert result["created"] == 1
    detail = svc.situation_detail(conn, result["situations"][0])
    assert {e["id"] for e in detail["events"]} == set(old)
    assert detail["status"] == "monitoring"
    assert "not resolved" in detail["status_reason"]


def test_api_requires_auth_for_mutations_and_audits_corrections(client, conn):
    ids, _other = _six_event_scenario(conn)
    assert client.post("/api/situations/discover", json={}).status_code == 401
    assert client.post("/api/situations", json={"title": "x"}).status_code == 401

    headers = _headers(client, conn)
    discovered = client.post("/api/situations/discover", json={"days": 14}, headers=headers)
    assert discovered.status_code == 200
    assert discovered.json()["created"] == 1
    situation_id = discovered.json()["situations"][0]

    # Reads are public; detail carries timeline, actors and sources.
    detail = client.get(f"/api/situations/{situation_id}")
    assert detail.status_code == 200
    body = detail.json()
    assert body["event_count"] == 6
    assert body["timeline"]
    assert body["source_coverage"]["domain_count"] >= 0
    assert client.get("/api/situations").json()["count"] == 1
    assert client.get("/api/situations/999999").status_code == 404

    # Analyst note + status change are recorded in history.
    note = client.post(
        f"/api/situations/{situation_id}/notes",
        json={"body": "Watching for escalation overnight."},
        headers=headers,
    )
    assert note.status_code == 201
    patched = client.patch(
        f"/api/situations/{situation_id}",
        json={"status": "monitoring"},
        headers=headers,
    )
    assert patched.status_code == 200
    assert patched.json()["status"] == "monitoring"
    actions = {h["action"] for h in patched.json()["history"]}
    assert {"discovered", "status_changed"} <= actions
    assert patched.json()["notes"][0]["body"] == "Watching for escalation overnight."

    # Invalid status is a validation error, not a silent write.
    assert client.patch(
        f"/api/situations/{situation_id}", json={"status": "bogus"}, headers=headers
    ).status_code == 422

    # Manual statuses survive re-discovery (analyst intent wins).
    svc.discover_situations(conn, days=14)
    assert svc.get_situation(conn, situation_id)["status"] == "monitoring"


def test_merge_and_split_preserve_events_and_history(client, conn):
    headers = _headers(client, conn)
    a_ids = [
        insert_event(conn, i, title=f"Port strike day {i} in Mombasa",
                     summary="Port strike in Mombasa", category="protest_unrest",
                     country="Kenya", country_code="KE", latitude=-4.05,
                     longitude=39.67, location_precision="city", severity=5.0,
                     occurred_at=_iso(5 - i), hours_ago=5 - i)
        for i in range(3)
    ]
    b_ids = [
        insert_event(conn, 10 + i, title=f"Depot fire hour {i} in Mombasa",
                     summary="Depot fire in Mombasa", category="crime_public_safety",
                     country="Kenya", country_code="KE", latitude=-4.05,
                     longitude=39.67, location_precision="city", severity=6.0,
                     occurred_at=_iso(4 - i), hours_ago=4 - i)
        for i in range(2)
    ]
    conn.commit()
    first = client.post(
        "/api/situations", json={"title": "Mombasa port unrest", "event_ids": a_ids},
        headers=headers,
    ).json()
    second = client.post(
        "/api/situations", json={"title": "Mombasa depot fire", "event_ids": b_ids},
        headers=headers,
    ).json()

    merged = client.post(
        f"/api/situations/{first['id']}/merge",
        json={"source_id": second["id"]}, headers=headers,
    )
    assert merged.status_code == 200
    assert merged.json()["event_count"] == 5
    # The merged-away situation leaves listings and detail.
    assert client.get("/api/situations").json()["count"] == 1
    assert client.get(f"/api/situations/{second['id']}").status_code == 404

    split = client.post(
        f"/api/situations/{first['id']}/split",
        json={"event_ids": b_ids, "title": "Depot fire (split out)"},
        headers=headers,
    )
    assert split.status_code == 201
    assert split.json()["event_count"] == 2
    assert client.get(f"/api/situations/{first['id']}").json()["event_count"] == 3
    # Splitting everything (not a proper subset) is rejected.
    assert client.post(
        f"/api/situations/{first['id']}/split",
        json={"event_ids": a_ids}, headers=headers,
    ).status_code == 422
