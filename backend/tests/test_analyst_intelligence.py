"""Master plan Phases 3, 4 and 9: relationship verification and
graph, claim extraction/verification, and owner-scoped cases."""

from __future__ import annotations

from app.intelligence.claims import agreement_summary, extract_claims
from tests.factories import insert_event


def _headers(client, email="analyst@example.com"):
    assert client.post(
        "/api/auth/register",
        json={"email": email, "password": "password123", "display_name": "Analyst"},
    ).status_code == 201
    login = client.post(
        "/api/auth/login", json={"email": email, "password": "password123"}
    )
    assert login.status_code == 200
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def _entity(conn, name, entity_type="organization"):
    cursor = conn.execute(
        "INSERT INTO entities (name, normalized_name, entity_type, mention_count) "
        "VALUES (?, ?, ?, 5)",
        (name, name.lower(), entity_type),
    )
    return cursor.lastrowid


# ---------------------------------------------------------------- Phase 3


def test_entity_graph_and_relationship_verification(client, conn):
    alpha = _entity(conn, "Alpha Relief")
    beta = _entity(conn, "Beta Agency", "government_agency")
    cursor = conn.execute(
        "INSERT INTO entity_relationships (source_entity_id, target_entity_id, relationship, confidence, evidence) "
        "VALUES (?, ?, 'affiliated_with', 0.7, 'Joint statement, 2026-11-01')",
        (alpha, beta),
    )
    relationship_id = cursor.lastrowid
    conn.commit()

    graph = client.get(f"/api/entities/{alpha}/graph")
    assert graph.status_code == 200
    body = graph.json()
    assert body["center"]["name"] == "Alpha Relief"
    assert {n["name"] for n in body["nodes"]} == {"Alpha Relief", "Beta Agency"}
    assert body["edges"][0]["verification_status"] == "inferred"
    assert body["edges"][0]["evidence"] == "Joint statement, 2026-11-01"
    assert client.get("/api/entities/999999/graph").status_code == 404

    # Verification changes are analyst actions.
    assert client.patch(
        f"/api/entity-relationships/{relationship_id}",
        json={"verification_status": "confirmed"},
    ).status_code == 401
    headers = _headers(client)
    updated = client.patch(
        f"/api/entity-relationships/{relationship_id}",
        json={"verification_status": "confirmed"}, headers=headers,
    )
    assert updated.status_code == 200
    assert updated.json()["verification_status"] == "confirmed"
    assert client.patch(
        f"/api/entity-relationships/{relationship_id}",
        json={"verification_status": "proven"}, headers=headers,
    ).status_code == 422
    # Entity detail exposes the state too.
    detail = client.get(f"/api/entities/{alpha}").json()
    assert detail["relationships"][0]["verification_status"] == "confirmed"


# ---------------------------------------------------------------- Phase 4


def test_claim_extraction_is_conservative_and_passage_bound():
    claims = extract_claims(
        "At least 12 people were killed and 30 people were injured in the "
        "collapse. A magnitude 6.3 earthquake struck offshore. Officials "
        "said the situation was calm."
    )
    found = {(c["claim_type"], c["value"]) for c in claims}
    assert ("deaths", "12") in found
    assert ("injuries", "30") in found
    assert ("magnitude", "6.3") in found
    assert all(c["passage"] for c in claims)
    # No numbers bound to measures -> no claims invented.
    assert extract_claims("The situation was calm on Monday.") == []


def test_agreement_summary_suggests_but_never_decides():
    agreed = agreement_summary([
        {"claim_type": "deaths", "value": "12", "article_id": 1},
        {"claim_type": "deaths", "value": "12", "article_id": 2},
    ])
    assert agreed["deaths"]["suggested_status"] == "corroborated"
    disputed = agreement_summary([
        {"claim_type": "deaths", "value": "12", "article_id": 1},
        {"claim_type": "deaths", "value": "40", "article_id": 2},
    ])
    assert disputed["deaths"]["suggested_status"] == "disputed"


def test_claim_workflow_via_api(client, conn):
    event_id = insert_event(conn, 0, title="Bridge collapse in Genoa",
                            summary="Bridge collapse")
    article = conn.execute(
        "INSERT INTO articles (title, url, description, publisher, publisher_domain) "
        "VALUES (?, ?, ?, ?, ?)",
        ("Bridge collapse kills 12", "https://example.invalid/a1",
         "At least 12 people were killed when the bridge collapsed.",
         "Wire", "wire.example"),
    ).lastrowid
    conn.execute(
        "INSERT INTO event_articles (event_id, article_id) VALUES (?, ?)",
        (event_id, article),
    )
    conn.commit()

    assert client.post(f"/api/events/{event_id}/claims/extract").status_code == 401
    headers = _headers(client)
    extracted = client.post(
        f"/api/events/{event_id}/claims/extract", headers=headers
    )
    assert extracted.json() == {"created": 1, "articles_scanned": 1}
    # Idempotent re-extraction.
    assert client.post(
        f"/api/events/{event_id}/claims/extract", headers=headers
    ).json()["created"] == 0

    listing = client.get(f"/api/events/{event_id}/claims").json()
    claim = listing["claims"][0]
    assert claim["claim_type"] == "deaths" and claim["value"] == "12"
    assert claim["verification_status"] == "unverified"
    assert "people were killed" in claim["passage"]

    patched = client.patch(
        f"/api/claims/{claim['id']}",
        json={"verification_status": "disputed", "analyst_note": "Second wire says 4."},
        headers=headers,
    )
    assert patched.status_code == 200
    assert patched.json()["verification_status"] == "disputed"
    assert patched.json()["verified_by"] is not None
    assert client.get("/api/events/999999/claims").status_code == 404


# ---------------------------------------------------------------- Phase 9


def test_cases_are_owner_scoped_with_items(client, conn):
    event_id = insert_event(conn, 0, title="Port strike in Mombasa",
                            summary="Strike")
    conn.commit()
    headers = _headers(client)
    other = _headers(client, "other@example.com")

    created = client.post(
        "/api/cases", json={"title": "Mombasa port unrest", "description": "Track."},
        headers=headers,
    )
    assert created.status_code == 201
    case_id = created.json()["id"]

    item = client.post(
        f"/api/cases/{case_id}/items",
        json={"item_type": "event", "item_id": event_id, "note": "Trigger event"},
        headers=headers,
    )
    assert item.status_code == 201
    detail = client.get(f"/api/cases/{case_id}", headers=headers).json()
    assert detail["item_count"] == 1
    assert detail["items"][0]["target"]["title"] == "Port strike in Mombasa"

    # Another analyst cannot see, patch or delete the case (404, no leak).
    assert client.get(f"/api/cases/{case_id}", headers=other).status_code == 404
    assert client.patch(
        f"/api/cases/{case_id}", json={"status": "closed"}, headers=other
    ).status_code == 404
    assert client.delete(f"/api/cases/{case_id}", headers=other).status_code == 404
    # Anonymous cannot list cases at all.
    assert client.get("/api/cases").status_code == 401
    # Bad references are validation errors.
    assert client.post(
        f"/api/cases/{case_id}/items",
        json={"item_type": "event", "item_id": 999999}, headers=headers,
    ).status_code == 422

    closed = client.patch(
        f"/api/cases/{case_id}", json={"status": "closed"}, headers=headers
    )
    assert closed.json()["status"] == "closed"
    assert client.delete(f"/api/cases/{case_id}", headers=headers).status_code == 204
    assert client.get(f"/api/cases/{case_id}", headers=headers).status_code == 404
