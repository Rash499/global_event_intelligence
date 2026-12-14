"""API input-validation and failure-handling regression tests.

Phase 3 quality gates: malformed, mistyped, oversized and
out-of-range input must be rejected with a client error — never a
500, never silently accepted, and never leaking internals. Protected
endpoints must reject anonymous callers. All behaviours asserted
here were verified against the running API before being pinned.
"""

from __future__ import annotations

from tests.factories import authenticated_headers


def test_malformed_json_body_is_rejected_not_500(client):
    response = client.post(
        "/api/alert-rules",
        content="{not json",
        headers={**authenticated_headers(client), "content-type": "application/json"},
    )
    assert response.status_code == 422


def test_wrong_field_types_are_rejected(client):
    response = client.post(
        "/api/alert-rules",
        json={"name": "Watch", "min_severity": "high"},
        headers=authenticated_headers(client),
    )
    assert response.status_code == 422


def test_oversized_string_fields_are_rejected(client):
    # AlertRuleCreate caps name at 120 characters (Pydantic max_length).
    response = client.post(
        "/api/alert-rules",
        json={"name": "x" * 5000, "country_code": "JP"},
        headers=authenticated_headers(client),
    )
    assert response.status_code == 422


def test_invalid_query_parameter_types_are_rejected(client):
    assert client.get("/api/events", params={"min_severity": "abc"}).status_code == 422
    assert client.get(
        "/api/intelligence/countries/history", params={"days": "abc"}
    ).status_code == 422


def test_history_rejects_inverted_date_range(client):
    response = client.get(
        "/api/intelligence/history",
        params={"start": "2026-11-29T00:00:00Z", "end": "2026-11-28T00:00:00Z"},
    )
    assert response.status_code == 422
    assert "earlier" in response.json()["detail"]


def test_history_rejects_unparseable_timestamps(client):
    response = client.get(
        "/api/intelligence/history",
        params={"start": "not-a-date", "end": "2026-11-28T00:00:00Z"},
    )
    assert response.status_code == 422


def test_history_empty_range_returns_valid_empty_result(client):
    response = client.get(
        "/api/intelligence/history",
        params={"start": "2020-01-01T00:00:00Z", "end": "2020-01-02T00:00:00Z"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["events"] == []
    assert body["statistics"] is not None


def test_personal_actions_require_authentication(client):
    # Likes/comments are require_user endpoints (api/interactions.py).
    assert client.post("/api/events/1/like").status_code == 401
    assert client.post(
        "/api/events/1/comments", json={"body": "hello"}
    ).status_code == 401


def test_missing_event_returns_404_not_500(client):
    assert client.get("/api/events/999999").status_code == 404


def test_validation_errors_do_not_leak_internals(client):
    response = client.post(
        "/api/alert-rules", json={"min_severity": "high"},
        headers=authenticated_headers(client),
    )
    assert response.status_code == 422
    text = response.text.lower()
    # No tracebacks, file paths or SQL in the error surface.
    assert "traceback" not in text
    assert "sqlite" not in text
    assert "/app/" not in text
