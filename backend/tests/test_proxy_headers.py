from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from pydantic import ValidationError
import pytest
from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware

from app.config import Settings


def _proxy_probe(trusted_hosts, peer, headers=None):
    probe = FastAPI()

    @probe.get("/")
    async def inspect_request(request: Request):
        return {"client": request.client.host, "scheme": request.url.scheme}

    wrapped = ProxyHeadersMiddleware(probe, trusted_hosts=trusted_hosts)
    with TestClient(wrapped, client=(peer, 4321)) as client:
        return client.get("/", headers=headers or {}).json()


def test_direct_request_without_proxy_headers_uses_peer_identity():
    result = _proxy_probe("", "198.51.100.10")
    assert result == {"client": "198.51.100.10", "scheme": "http"}


def test_forged_forwarded_headers_from_untrusted_peer_are_ignored():
    result = _proxy_probe(
        "10.0.0.0/8",
        "198.51.100.10",
        {
            "X-Forwarded-For": "203.0.113.99",
            "X-Forwarded-Proto": "https",
            "X-Real-IP": "192.0.2.44",
            "Forwarded": "for=192.0.2.45;proto=https",
        },
    )
    assert result == {"client": "198.51.100.10", "scheme": "http"}


def test_trusted_proxy_can_forward_client_ip_and_https_scheme():
    result = _proxy_probe(
        "10.0.0.0/8",
        "10.1.2.3",
        {"X-Forwarded-For": "198.51.100.10", "X-Forwarded-Proto": "https"},
    )
    assert result == {"client": "198.51.100.10", "scheme": "https"}


def test_multiple_forwarded_ips_walk_back_through_trusted_proxy_chain():
    result = _proxy_probe(
        "10.0.0.0/8",
        "10.1.2.3",
        {
            "X-Forwarded-For": "198.51.100.10, 10.2.3.4, 10.5.6.7",
            "X-Forwarded-Proto": "https",
        },
    )
    assert result == {"client": "198.51.100.10", "scheme": "https"}


def test_unsupported_forwarded_protocol_is_ignored():
    result = _proxy_probe(
        "10.0.0.0/8",
        "10.1.2.3",
        {"X-Forwarded-Proto": "javascript"},
    )
    assert result["scheme"] == "http"


def test_missing_trusted_proxy_configuration_is_no_trust_default():
    assert Settings().trusted_proxy_ips == ""
    assert _proxy_probe(Settings().trusted_proxy_ips, "198.51.100.10", {
        "X-Forwarded-For": "203.0.113.99",
    })["client"] == "198.51.100.10"


def test_trusted_proxy_configuration_normalizes_ip_and_cidr():
    settings = Settings(trusted_proxy_ips="10.1.2.3, 192.0.2.0/24")
    assert settings.trusted_proxy_ips == "10.1.2.3/32,192.0.2.0/24"


@pytest.mark.parametrize("value", ["*", "proxy.local", "192.0.2.0/99", "10.0.0.1,,10.0.0.2"])
def test_invalid_or_wildcard_proxy_configuration_fails_fast(value):
    with pytest.raises(ValidationError, match="TRUSTED_PROXY_IPS"):
        Settings(trusted_proxy_ips=value)


def test_rate_limit_identity_uses_peer_when_forwarded_headers_are_untrusted(
    db_path, monkeypatch
):
    from app import main
    from app.main import app

    identities = []

    class RecordingLimiter:
        def check(self, identity, path):
            identities.append(identity)
            return True, 10, 60

    monkeypatch.setattr(main, "get_limiter", lambda _limit: RecordingLimiter())
    wrapped = ProxyHeadersMiddleware(app, trusted_hosts="")
    with TestClient(wrapped, client=("198.51.100.10", 4321)) as client:
        assert client.get("/api/no-such-endpoint", headers={
            "X-Forwarded-For": "203.0.113.1",
        }).status_code == 404
        assert client.get("/api/no-such-endpoint", headers={
            "X-Forwarded-For": "203.0.113.2",
        }).status_code == 404
    assert identities == ["198.51.100.10", "198.51.100.10"]


def test_rate_limit_identity_uses_validated_client_from_trusted_proxy(
    db_path, monkeypatch
):
    from app import main
    from app.main import app

    identities = []

    class RecordingLimiter:
        def check(self, identity, path):
            identities.append(identity)
            return True, 10, 60

    monkeypatch.setattr(main, "get_limiter", lambda _limit: RecordingLimiter())
    wrapped = ProxyHeadersMiddleware(app, trusted_hosts="10.0.0.0/8")
    with TestClient(wrapped, client=("10.1.2.3", 4321)) as client:
        client.get("/api/no-such-endpoint", headers={
            "X-Forwarded-For": "198.51.100.10, 10.2.3.4",
        })
    assert identities == ["198.51.100.10"]
