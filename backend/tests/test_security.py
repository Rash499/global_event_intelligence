"""SSRF protections, demo-data gating and API hardening."""

from __future__ import annotations

import pytest

from app.security.ssrf import SsrfError, validate_url


@pytest.mark.parametrize(
    "url",
    [
        "http://localhost/admin",
        "http://127.0.0.1:8000/api",
        "http://127.0.0.1./x",
        "http://[::1]/x",
        "http://10.0.0.5/internal",
        "http://192.168.1.1/router",
        "http://172.16.0.1/x",
        "http://169.254.169.254/latest/meta-data/",  # cloud metadata
        "http://100.64.0.1/x",
        "http://0.0.0.0/x",
        "http://metadata.google.internal/computeMetadata/v1/",
        "http://service.internal/x",
        "http://router.local/x",
    ],
)
def test_internal_addresses_are_rejected(url):
    with pytest.raises(SsrfError):
        validate_url(url)


@pytest.mark.parametrize(
    "url",
    ["file:///etc/passwd", "ftp://example.com/x", "gopher://example.com/", "javascript:alert(1)"],
)
def test_non_http_schemes_are_rejected(url):
    with pytest.raises(SsrfError):
        validate_url(url)


def test_credentials_in_url_are_rejected():
    with pytest.raises(SsrfError):
        validate_url("http://user:pass@example.com/x")


def test_public_url_is_allowed(monkeypatch):
    # Keep URL validation hermetic: public DNS is simulated, never queried.
    import socket

    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda host, port, **kwargs: [
            (socket.AF_INET, socket.SOCK_STREAM, socket.IPPROTO_TCP, "", ("93.184.216.34", 443))
        ],
    )
    assert validate_url("https://example.com/article") == "https://example.com/article"


def test_public_ipv6_destination_is_allowed(monkeypatch):
    import socket

    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda host, port, **kwargs: [
            (socket.AF_INET6, socket.SOCK_STREAM, socket.IPPROTO_TCP, "", ("2606:4700:4700::1111", 443, 0, 0))
        ],
    )
    assert validate_url("https://example.com/article") == "https://example.com/article"


def test_mixed_public_and_private_dns_is_rejected(monkeypatch):
    import socket

    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda host, port, **kwargs: [
            (socket.AF_INET, socket.SOCK_STREAM, socket.IPPROTO_TCP, "", ("93.184.216.34", 443)),
            (socket.AF_INET, socket.SOCK_STREAM, socket.IPPROTO_TCP, "", ("10.0.0.4", 443)),
        ],
    )
    with pytest.raises(SsrfError):
        validate_url("https://mixed.example/article")


@pytest.mark.parametrize(
    "url",
    [
        "http://[::ffff:127.0.0.1]/x",
        "http://[::ffff:10.0.0.1]/x",
        "http://[::ffff:169.254.169.254]/x",
    ],
)
def test_ipv4_mapped_ipv6_destinations_are_rejected(url):
    with pytest.raises(SsrfError):
        validate_url(url)


def test_dns_failure_is_rejected(monkeypatch):
    import socket

    def boom(*args, **kwargs):
        raise socket.gaierror("no such host")

    monkeypatch.setattr(socket, "getaddrinfo", boom)
    with pytest.raises(SsrfError):
        validate_url("https://this-host-does-not-exist.invalid/x")


def test_hostname_resolving_to_private_ip_is_rejected(monkeypatch):
    import socket

    def fake_getaddrinfo(*args, **kwargs):
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("10.1.2.3", 80))]

    monkeypatch.setattr(socket, "getaddrinfo", fake_getaddrinfo)
    with pytest.raises(SsrfError):
        validate_url("https://rebind.example.com/x")


def test_safe_fetch_revalidates_each_redirect(monkeypatch):
    """A redirect pointing at an internal address is refused, not followed."""
    import asyncio

    from app.security import ssrf
    async def fake_pinned(url, addresses, port, timeout, max_bytes):
        return 302, {"location": "http://169.254.169.254/latest/meta-data/"}, b"", url

    original = ssrf._read_pinned_response
    original_resolve = ssrf._resolve_valid_addresses
    ssrf._read_pinned_response = fake_pinned
    monkeypatch.setattr(
        ssrf,
        "_resolve_valid_addresses",
        lambda url, allow_private=None: (["93.184.216.34"], 443),
    )
    try:
        with pytest.raises(SsrfError):
            asyncio.run(ssrf.safe_fetch("https://example.com/article"))
    finally:
        ssrf._read_pinned_response = original
        ssrf._resolve_valid_addresses = original_resolve


def test_safe_fetch_blocks_non_html_content_types(monkeypatch):
    """Binary/unknown content types are not fetched into the app."""
    import asyncio

    from app.security import ssrf
    async def fake_pinned(url, addresses, port, timeout, max_bytes):
        return 200, {"content-type": "application/octet-stream"}, b"binary", url

    original = ssrf._read_pinned_response
    original_resolve = ssrf._resolve_valid_addresses
    ssrf._read_pinned_response = fake_pinned
    monkeypatch.setattr(
        ssrf,
        "_resolve_valid_addresses",
        lambda url, allow_private=None: (["93.184.216.34"], 443),
    )
    try:
        with pytest.raises(SsrfError):
            asyncio.run(ssrf.safe_fetch("https://example.com/file.bin"))
    finally:
        ssrf._read_pinned_response = original
        ssrf._resolve_valid_addresses = original_resolve


# ----------------------------------------------------------------------
# API hardening
# ----------------------------------------------------------------------
def test_demo_seed_is_disabled_by_default(client):
    response = client.post("/api/events/seed", json={"confirm": True})
    assert response.status_code == 403
    assert "disabled" in response.json()["detail"].lower()


def test_demo_seed_requires_confirmation(client, monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "demo_data_enabled", True)
    response = client.post("/api/events/seed", json={"confirm": False})
    assert response.status_code == 400


def test_demo_seed_inserts_labelled_records(client, monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "demo_data_enabled", True)
    response = client.post("/api/events/seed", json={"confirm": True})
    assert response.status_code == 200
    assert response.json()["seeded"] > 0

    events = client.get("/api/events/history").json()
    assert all(event["title"].startswith("[DEMO]") for event in events)


def test_security_headers_are_present(client):
    response = client.get("/api/health")
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert response.headers["X-Frame-Options"] == "DENY"


def test_error_response_does_not_leak_internals(client, monkeypatch):
    from app.api import intelligence

    def boom(*args, **kwargs):
        raise RuntimeError("internal detail: /secret/path")

    monkeypatch.setattr(intelligence, "dashboard_overview", boom)
    response = client.get("/api/dashboard/overview")
    # Either a 500 with a generic message or a normal response if the route
    # object was already bound; both must never contain the internal path.
    assert "/secret/path" not in response.text


def test_openapi_is_available(client):
    schema = client.get("/openapi.json").json()
    assert schema["info"]["title"]
    assert "/api/events" in schema["paths"]


def test_rate_limit_blocks_repeated_demo_seeding(client, monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "demo_data_enabled", True)
    statuses = [
        client.post("/api/events/seed", json={"confirm": True}).status_code for _ in range(3)
    ]
    # Write bucket for the seed route is 2 requests per minute.
    assert statuses[:2] == [200, 200]
    assert statuses[2] == 429

    blocked = client.post("/api/events/seed", json={"confirm": True})
    assert blocked.headers["Retry-After"]
    # The rate-limit response never echoes internals.
    assert blocked.json() == {"detail": "Rate limit exceeded. Retry shortly."}


def test_read_endpoints_report_remaining_budget(client):
    response = client.get("/api/taxonomy")
    assert response.status_code == 200
    assert int(response.headers["X-RateLimit-Remaining"]) >= 0


def test_health_is_never_rate_limited(client):
    for _ in range(300):
        assert client.get("/api/health").status_code == 200


def test_ingestion_run_requires_admin(client, conn, monkeypatch):
    unauthenticated = client.post("/api/ingestion/run")
    assert unauthenticated.status_code == 401

    registered = client.post(
        "/api/auth/register",
        json={
            "email": "regular@example.com",
            "password": "password123",
            "display_name": "Regular User",
        },
    )
    assert registered.status_code == 201
    regular = client.post(
        "/api/auth/login",
        json={"email": "regular@example.com", "password": "password123"},
    )
    regular_token = regular.json()["access_token"]
    forbidden = client.post(
        "/api/ingestion/run",
        headers={"Authorization": f"Bearer {regular_token}"},
    )
    assert forbidden.status_code == 403

    conn.execute(
        "UPDATE users SET role = 'admin' WHERE email = ?",
        ("regular@example.com",),
    )
    conn.commit()

    async def fake_ingest(providers=None):
        return {"providers": providers or []}

    monkeypatch.setattr("app.api.ingestion.ingest", fake_ingest)
    allowed = client.post(
        "/api/ingestion/run",
        headers={"Authorization": f"Bearer {regular_token}"},
    )
    assert allowed.status_code == 200


def test_ai_index_requires_admin(client, conn):
    registered = client.post(
        "/api/auth/register",
        json={
            "email": "user@example.com",
            "password": "password123",
            "display_name": "User",
        },
    )
    assert registered.status_code == 201
    token = registered.json()["access_token"]

    forbidden = client.post(
        "/api/ai/index",
        json={"limit": 10},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert forbidden.status_code == 403
