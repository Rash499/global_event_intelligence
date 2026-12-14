"""Shared alert/search rows are readable globally but admin-managed only."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone


def _register(client, email: str) -> dict[str, str]:
    response = client.post(
        "/api/auth/register",
        json={"email": email, "password": "password123", "display_name": email.split("@")[0]},
    )
    assert response.status_code == 201
    login = client.post(
        "/api/auth/login", json={"email": email, "password": "password123"}
    )
    assert login.status_code == 200
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def _make_admin(client, conn, email: str) -> dict[str, str]:
    headers = _register(client, email)
    conn.execute("UPDATE users SET role = 'admin' WHERE email = ?", (email,))
    conn.commit()
    login = client.post(
        "/api/auth/login", json={"email": email, "password": "password123"}
    )
    assert login.status_code == 200
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def test_alert_rule_private_owner_and_shared_admin_permissions(client, conn):
    owner = _register(client, "rule-owner@example.com")
    other = _register(client, "rule-other@example.com")
    admin = _make_admin(client, conn, "rule-admin@example.com")

    assert client.post("/api/alert-rules", json={"name": "Anonymous rule"}).status_code == 401

    private = client.post(
        "/api/alert-rules", headers=owner, json={"name": "Private rule"}
    )
    assert private.status_code == 201
    private_id = private.json()["id"]
    assert client.get("/api/alert-rules").json()["items"] == []
    assert client.get("/api/alert-rules", headers=other).json()["items"] == []
    assert client.patch(
        f"/api/alert-rules/{private_id}", headers=other, json={"enabled": False}
    ).status_code == 404
    assert client.delete(f"/api/alert-rules/{private_id}", headers=other).status_code == 404
    assert client.patch(
        f"/api/alert-rules/{private_id}", json={"enabled": False}
    ).status_code == 401
    assert client.delete(f"/api/alert-rules/{private_id}").status_code == 401
    assert client.patch(
        f"/api/alert-rules/{private_id}", headers=owner, json={"enabled": False}
    ).status_code == 200
    assert client.delete(f"/api/alert-rules/{private_id}", headers=owner).status_code == 204

    assert client.post(
        "/api/alert-rules?shared=true", headers=owner, json={"name": "Not admin"}
    ).status_code == 403
    shared = client.post(
        "/api/alert-rules?shared=true", headers=admin, json={"name": "Shared rule"}
    )
    assert shared.status_code == 201
    shared_id = shared.json()["id"]
    assert any(
        item["id"] == shared_id
        for item in client.get("/api/alert-rules").json()["items"]
    )
    assert any(
        item["id"] == shared_id
        for item in client.get("/api/alert-rules", headers=other).json()["items"]
    )
    assert client.patch(
        f"/api/alert-rules/{shared_id}", json={"enabled": False}
    ).status_code == 401
    assert client.delete(f"/api/alert-rules/{shared_id}").status_code == 401
    assert client.patch(
        f"/api/alert-rules/{shared_id}", headers=owner, json={"enabled": False}
    ).status_code == 403
    assert client.delete(f"/api/alert-rules/{shared_id}", headers=owner).status_code == 403
    assert client.patch(
        f"/api/alert-rules/{shared_id}", headers=admin, json={"enabled": False}
    ).status_code == 200
    assert client.delete(f"/api/alert-rules/{shared_id}", headers=admin).status_code == 204


def test_saved_search_private_owner_and_shared_admin_permissions(client, conn):
    owner = _register(client, "search-owner@example.com")
    other = _register(client, "search-other@example.com")
    admin = _make_admin(client, conn, "search-admin@example.com")

    payload = {"name": "Private search", "query": "earthquake", "filters": {}}
    assert client.post("/api/saved-searches", json=payload).status_code == 401
    private = client.post("/api/saved-searches", headers=owner, json=payload)
    assert private.status_code == 201
    private_id = private.json()["id"]
    assert all(item["id"] != private_id for item in client.get("/api/saved-searches").json()["items"])
    assert all(item["id"] != private_id for item in client.get("/api/saved-searches", headers=other).json()["items"])
    assert client.delete(f"/api/saved-searches/{private_id}", headers=other).status_code == 404
    assert client.delete(f"/api/saved-searches/{private_id}").status_code == 401
    assert client.delete(f"/api/saved-searches/{private_id}", headers=owner).status_code == 204

    assert client.post(
        "/api/saved-searches?shared=true", headers=owner,
        json={"name": "Unauthorized shared", "query": "q"},
    ).status_code == 403
    shared = client.post(
        "/api/saved-searches?shared=true", headers=admin,
        json={"name": "Shared search", "query": "earthquake", "filters": {}},
    )
    assert shared.status_code == 201
    shared_id = shared.json()["id"]
    assert any(item["id"] == shared_id for item in client.get("/api/saved-searches").json()["items"])
    assert any(item["id"] == shared_id for item in client.get("/api/saved-searches", headers=other).json()["items"])
    assert client.delete(f"/api/saved-searches/{shared_id}").status_code == 401
    assert client.delete(f"/api/saved-searches/{shared_id}", headers=owner).status_code == 403
    assert client.delete(f"/api/saved-searches/{shared_id}", headers=admin).status_code == 204


def test_shared_alert_lifecycle_mutations_require_administrator(client, conn):
    owner = _register(client, "lifecycle-owner@example.com")
    admin = _make_admin(client, conn, "lifecycle-admin@example.com")
    rule = client.post(
        "/api/alert-rules?shared=true", headers=admin, json={"name": "Shared lifecycle"}
    )
    assert rule.status_code == 201
    rule_id = rule.json()["id"]
    event_id = conn.execute(
        "INSERT INTO events (title, category) VALUES ('Shared authorization event', 'other')"
    ).lastrowid
    alert_id = conn.execute(
        "INSERT INTO alerts (rule_id, event_id, triggered_at, title) VALUES (?, ?, ?, ?)",
        (rule_id, event_id, datetime.now(timezone.utc).isoformat(), "Shared authorization alert"),
    ).lastrowid
    conn.commit()
    until = (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat()

    for headers in (None, owner):
        kwargs = {"headers": headers} if headers else {}
        assert client.post(
            f"/api/alert-rules/{rule_id}/mute", json={"until": until}, **kwargs
        ).status_code == (401 if headers is None else 403)
        assert client.post(
            f"/api/alerts/{alert_id}/status", json={"status": "acknowledged"}, **kwargs
        ).status_code == (401 if headers is None else 403)
        assert client.post(
            f"/api/alerts/{alert_id}/snooze", json={"until": until}, **kwargs
        ).status_code == (401 if headers is None else 403)
        assert client.post(
            f"/api/alerts/{alert_id}/assign", json={"assigned": True}, **kwargs
        ).status_code == (401 if headers is None else 403)

    assert client.post(
        f"/api/alert-rules/{rule_id}/mute", headers=admin, json={"until": until}
    ).status_code == 200
    assert client.post(
        f"/api/alerts/{alert_id}/status", headers=admin, json={"status": "acknowledged"}
    ).status_code == 200
    assert client.post(
        f"/api/alerts/{alert_id}/snooze", headers=admin, json={"until": until}
    ).status_code == 200
    assert client.post(
        f"/api/alerts/{alert_id}/assign", headers=admin, json={"assigned": True}
    ).status_code == 200
