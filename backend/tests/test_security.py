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


class _FakeReader:
    """Minimal asyncio.StreamReader stand-in over a fixed byte buffer."""

    def __init__(self, payload: bytes):
        self._buffer = bytearray(payload)

    async def readline(self) -> bytes:
        index = self._buffer.find(b"\n")
        if index == -1:
            line = bytes(self._buffer)
            self._buffer.clear()
            return line
        line = bytes(self._buffer[: index + 1])
        del self._buffer[: index + 1]
        return line

    async def readexactly(self, size: int) -> bytes:
        chunk = bytes(self._buffer[:size])
        del self._buffer[:size]
        if len(chunk) < size:
            raise AssertionError("fake response exhausted")
        return chunk

    async def read(self, size: int = -1) -> bytes:
        if size is None or size < 0:
            size = len(self._buffer)
        chunk = bytes(self._buffer[:size])
        del self._buffer[:size]
        return chunk


class _FakeWriter:
    def __init__(self):
        self.written = bytearray()

    def write(self, data: bytes) -> None:
        self.written.extend(data)

    async def drain(self) -> None:
        return None

    def close(self) -> None:
        return None

    async def wait_closed(self) -> None:
        return None


def _hermetic_dns(monkeypatch, mapping):
    import socket

    def fake_getaddrinfo(host, port, **kwargs):
        address = mapping[host]
        family = socket.AF_INET6 if ":" in address else socket.AF_INET
        return [(family, socket.SOCK_STREAM, socket.IPPROTO_TCP, "", (address, port))]

    monkeypatch.setattr(socket, "getaddrinfo", fake_getaddrinfo)


def test_safe_fetch_connects_to_the_validated_ip_not_the_hostname(monkeypatch):
    """SEC-01 core property: the socket is opened against an address
    produced by validation (never a fresh DNS lookup by the HTTP
    layer), while Host/SNI still carry the original hostname."""
    import asyncio

    from app.security import ssrf

    _hermetic_dns(monkeypatch, {"example.com": "93.184.216.34"})
    writer = _FakeWriter()
    reader = _FakeReader(
        b"HTTP/1.1 200 OK\r\n"
        b"Content-Type: text/html; charset=utf-8\r\n"
        b"Content-Length: 5\r\n\r\n"
        b"hello"
    )
    seen = {}

    async def fake_open_connection(host, port, **kwargs):
        seen["host"] = host
        seen["port"] = port
        seen["server_hostname"] = kwargs.get("server_hostname")
        return reader, writer

    monkeypatch.setattr(asyncio, "open_connection", fake_open_connection)
    result = asyncio.run(ssrf.safe_fetch("https://example.com/article"))

    assert seen == {"host": "93.184.216.34", "port": 443, "server_hostname": "example.com"}
    request = bytes(writer.written).decode("ascii")
    assert request.startswith("GET /article HTTP/1.1")
    assert "Host: example.com" in request
    assert result.status_code == 200
    assert result.text == "hello"
    assert result.final_url == "https://example.com/article"


def test_safe_fetch_rejects_oversized_content_length(monkeypatch):
    import asyncio

    from app.security import ssrf

    _hermetic_dns(monkeypatch, {"example.com": "93.184.216.34"})
    writer = _FakeWriter()
    reader = _FakeReader(
        b"HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nContent-Length: 10\r\n\r\n0123456789"
    )

    async def fake_open_connection(host, port, **kwargs):
        return reader, writer

    monkeypatch.setattr(asyncio, "open_connection", fake_open_connection)
    with pytest.raises(SsrfError):
        asyncio.run(ssrf.safe_fetch("https://example.com/big", max_bytes=4))


def test_safe_fetch_rejects_oversized_chunked_body(monkeypatch):
    import asyncio

    from app.security import ssrf

    _hermetic_dns(monkeypatch, {"example.com": "93.184.216.34"})
    writer = _FakeWriter()
    reader = _FakeReader(
        b"HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nTransfer-Encoding: chunked\r\n\r\n"
        b"4\r\n0123\r\n4\r\n4567\r\n0\r\n\r\n"
    )

    async def fake_open_connection(host, port, **kwargs):
        return reader, writer

    monkeypatch.setattr(asyncio, "open_connection", fake_open_connection)
    with pytest.raises(SsrfError):
        asyncio.run(ssrf.safe_fetch("https://example.com/chunked", max_bytes=5))


def test_safe_fetch_rejects_redirect_to_localhost(monkeypatch):
    """Redirect hops are revalidated with the real resolver: a hop to
    localhost is refused before any connection is attempted."""
    import asyncio

    from app.security import ssrf

    _hermetic_dns(monkeypatch, {"example.com": "93.184.216.34"})
    writer = _FakeWriter()
    reader = _FakeReader(
        b"HTTP/1.1 302 Found\r\nLocation: http://localhost:8000/admin\r\nContent-Length: 0\r\n\r\n"
    )

    async def fake_open_connection(host, port, **kwargs):
        writer_target.append(host)
        return reader, writer

    writer_target = []
    monkeypatch.setattr(asyncio, "open_connection", fake_open_connection)
    with pytest.raises(SsrfError):
        asyncio.run(ssrf.safe_fetch("http://example.com/start"))
    assert writer_target == ["93.184.216.34"]  # localhost hop never connected


def test_safe_fetch_enforces_the_redirect_limit(monkeypatch):
    import asyncio

    from app.security import ssrf

    calls = []

    async def fake_pinned(url, addresses, port, timeout, max_bytes):
        calls.append(url)
        return 302, {"location": f"https://example.com/hop-{len(calls)}"}, b"", url

    monkeypatch.setattr(ssrf, "_read_pinned_response", fake_pinned)
    monkeypatch.setattr(
        ssrf,
        "_resolve_valid_addresses",
        lambda url, allow_private=None: (["93.184.216.34"], 443),
    )
    with pytest.raises(SsrfError):
        asyncio.run(ssrf.safe_fetch("https://example.com/hop-0"))
    assert len(calls) == 4  # initial request + 3 permitted redirects


def test_safe_fetch_timeout_becomes_a_generic_ssrf_error(monkeypatch):
    import asyncio

    from app.security import ssrf

    _hermetic_dns(monkeypatch, {"example.com": "93.184.216.34"})

    async def hanging_open_connection(host, port, **kwargs):
        raise TimeoutError("simulated connect timeout")

    monkeypatch.setattr(asyncio, "open_connection", hanging_open_connection)
    with pytest.raises(SsrfError):
        asyncio.run(ssrf.safe_fetch("https://example.com/slow"))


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


def test_ingestion_run_allows_any_signed_in_user(client, conn, monkeypatch):
    """Product decision: Collect is not administrator-only.

    Anonymous callers are still rejected (401); every signed-in
    account — admin or not — may run a collection cycle.
    """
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

    async def fake_ingest(providers=None):
        return {"providers": providers or []}

    monkeypatch.setattr("app.api.ingestion.ingest", fake_ingest)

    # A regular (non-admin) account can collect.
    allowed = client.post(
        "/api/ingestion/run",
        headers={"Authorization": f"Bearer {regular_token}"},
    )
    assert allowed.status_code == 200

    # And an admin account still can.
    conn.execute(
        "UPDATE users SET role = 'admin' WHERE email = ?",
        ("regular@example.com",),
    )
    conn.commit()
    admin_allowed = client.post(
        "/api/ingestion/run",
        headers={"Authorization": f"Bearer {regular_token}"},
    )
    assert admin_allowed.status_code == 200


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


def test_expired_session_is_rejected_on_admin_routes(client, conn):
    """SEC-02: an expired session is unauthenticated (401), even for a
    user whose role would otherwise pass the admin check."""
    registered = client.post(
        "/api/auth/register",
        json={
            "email": "expired-admin@example.com",
            "password": "password123",
            "display_name": "Expired Admin",
        },
    )
    assert registered.status_code == 201
    token = registered.json()["access_token"]
    conn.execute(
        "UPDATE users SET role = 'admin' WHERE email = ?",
        ("expired-admin@example.com",),
    )
    conn.execute(
        "UPDATE auth_sessions SET expires_at = '2000-01-01T00:00:00+00:00'"
    )
    conn.commit()

    for path in ("/api/ingestion/run", "/api/ai/index"):
        response = client.post(
            path,
            headers={"Authorization": f"Bearer {token}"},
        )
        assert response.status_code == 401, path
