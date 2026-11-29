"""SSRF-safe fetching of externally supplied URLs.

The image discovery feature fetched article URLs (untrusted input) with
``follow_redirects=True`` and no validation, so a crafted article URL could make
the backend request internal services.  This module is the only way the
application may fetch a URL that came from article content.

Protections:

* only ``http``/``https`` schemes;
* hostname resolved first and every resolved address checked against private,
  loopback, link-local, multicast, reserved and unspecified ranges;
* redirects are followed **manually**, and each hop is re-validated (this is
  what prevents DNS-rebinding style bypasses where the first hop is public);
* a hard redirect limit, timeout, response size cap and content-type check;
* errors returned to callers are generic — internal addresses and DNS details
  are never echoed to the client or written into API responses.
"""

from __future__ import annotations

import asyncio
import ipaddress
import logging
import socket
import ssl
from dataclasses import dataclass
from urllib.parse import urljoin, urlparse

from ..config import settings

logger = logging.getLogger(__name__)

ALLOWED_SCHEMES = {"http", "https"}
ALLOWED_CONTENT_TYPES = {"text/html", "application/xhtml+xml"}
BLOCKED_HOSTNAMES = {
    "localhost", "localhost.localdomain", "ip6-localhost", "ip6-loopback",
    "metadata", "metadata.google.internal", "instance-data",
    "kubernetes.default", "kubernetes.default.svc",
}


class SsrfError(Exception):
    """Raised when a URL must not be fetched. Message is safe to log."""


@dataclass
class FetchResult:
    url: str
    status_code: int
    content_type: str
    text: str
    final_url: str


# Networks that must never be reached. ``ipaddress`` flags most of these, but
# CGNAT (RFC 6598) and the benchmark/documentation ranges are not reported as
# private, and they are exactly the kind of range reachable inside cloud VPCs.
BLOCKED_NETWORKS = [
    ipaddress.ip_network(net)
    for net in (
        "0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8",
        "169.254.0.0/16", "172.16.0.0/12", "192.0.0.0/24", "192.0.2.0/24",
        "192.88.99.0/24", "192.168.0.0/16", "198.18.0.0/15", "198.51.100.0/24",
        "203.0.113.0/24", "224.0.0.0/4", "240.0.0.0/4", "255.255.255.255/32",
        "::1/128", "::/128", "fc00::/7", "fe80::/10", "ff00::/8",
        "64:ff9b::/96", "2001:db8::/32",
    )
]


def _is_blocked_ip(address: str) -> bool:
    try:
        ip = ipaddress.ip_address(address)
    except ValueError:
        return True
    if settings.ssrf_allow_private_hosts:
        return False
    if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_multicast:
        return True
    if ip.is_reserved or ip.is_unspecified or getattr(ip, "is_site_local", False):
        return True
    # A v4-mapped v6 address must be judged by the v4 rules it embeds.
    mapped = getattr(ip, "ipv4_mapped", None)
    if mapped is not None:
        return _is_blocked_ip(str(mapped))
    return any(ip in network for network in BLOCKED_NETWORKS if network.version == ip.version)


def _resolve_valid_addresses(url: str, allow_private: bool | None = None) -> tuple[list[str], int]:
    if not url or not isinstance(url, str):
        raise SsrfError("Empty URL")

    try:
        parsed = urlparse(url.strip())
    except ValueError as exc:
        raise SsrfError("Malformed URL") from exc

    if parsed.scheme.lower() not in ALLOWED_SCHEMES:
        raise SsrfError("Only http and https URLs may be fetched")
    if not parsed.hostname:
        raise SsrfError("URL has no hostname")
    if parsed.username or parsed.password:
        raise SsrfError("URLs with embedded credentials are rejected")

    hostname = parsed.hostname.lower().strip(".")
    if hostname in BLOCKED_HOSTNAMES or hostname.endswith(".local") or hostname.endswith(".internal"):
        raise SsrfError("Target host is not permitted")

    try:
        port = parsed.port or (443 if parsed.scheme.lower() == "https" else 80)
    except ValueError as exc:
        raise SsrfError("URL has an invalid port") from exc
    try:
        literal = ipaddress.ip_address(hostname)
    except ValueError:
        literal = None

    if literal is not None:
        if not (allow_private or settings.ssrf_allow_private_hosts) and _is_blocked_ip(str(literal)):
            raise SsrfError("Target address is not permitted")
        return [str(literal)], port

    try:
        infos = socket.getaddrinfo(
            hostname,
            port,
            family=socket.AF_UNSPEC,
            type=socket.SOCK_STREAM,
        )
    except socket.gaierror as exc:
        raise SsrfError("Hostname could not be resolved") from exc

    addresses = list(dict.fromkeys(info[4][0] for info in infos if info[4]))
    if not addresses:
        raise SsrfError("Hostname could not be resolved")
    if not (allow_private or settings.ssrf_allow_private_hosts):
        for address in addresses:
            if _is_blocked_ip(address):
                raise SsrfError("Target resolves to a non-public address")
    return addresses, port


def validate_url(url: str, allow_private: bool | None = None) -> str:
    """Validate scheme/host and resolve DNS, rejecting internal targets.

    Returns the normalised URL. Raises :class:`SsrfError` otherwise.
    """
    _resolve_valid_addresses(url, allow_private)
    return url.strip()


def _check_content_type(content_type: str) -> None:
    main = (content_type or "").split(";")[0].strip().lower()
    if main and main not in ALLOWED_CONTENT_TYPES:
        raise SsrfError(f"Unsupported content type: {main}")


async def _read_pinned_response(
    url: str,
    addresses: list[str],
    port: int,
    timeout: float,
    max_bytes: int,
) -> tuple[int, dict[str, str], bytes, str]:
    parsed = urlparse(url)
    hostname = parsed.hostname
    if hostname is None:
        raise SsrfError("URL has no hostname")

    ssl_context = None
    if parsed.scheme.lower() == "https":
        ssl_context = ssl.create_default_context()

    target = parsed.path or "/"
    if parsed.query:
        target = f"{target}?{parsed.query}"
    default_port = 443 if parsed.scheme.lower() == "https" else 80
    host_header = hostname
    if port != default_port:
        host_header = f"{host_header}:{port}"

    request = (
        f"GET {target} HTTP/1.1\r\n"
        f"Host: {host_header}\r\n"
        "User-Agent: GlobalEventIntelligence/1.0\r\n"
        "Accept: text/html,application/xhtml+xml\r\n"
        "Connection: close\r\n\r\n"
    ).encode("ascii", errors="strict")

    last_error: Exception | None = None
    for address in addresses:
        try:
            reader, writer = await asyncio.wait_for(
                asyncio.open_connection(
                    address,
                    port,
                    ssl=ssl_context,
                    server_hostname=hostname if ssl_context is not None else None,
                ),
                timeout=timeout,
            )
            try:
                writer.write(request)
                await asyncio.wait_for(writer.drain(), timeout=timeout)

                status_line = await asyncio.wait_for(reader.readline(), timeout=timeout)
                if not status_line:
                    raise SsrfError("Upstream returned an empty response")
                parts = status_line.decode("iso-8859-1", errors="replace").strip().split(" ", 2)
                if len(parts) < 2:
                    raise SsrfError("Invalid HTTP response")
                try:
                    status_code = int(parts[1])
                except ValueError as exc:
                    raise SsrfError("Invalid HTTP response status") from exc

                headers: dict[str, str] = {}
                while True:
                    line = await asyncio.wait_for(reader.readline(), timeout=timeout)
                    if line in (b"\r\n", b"\n", b""):
                        break
                    name, sep, value = line.decode("iso-8859-1", errors="replace").partition(":")
                    if sep:
                        headers[name.strip().lower()] = value.strip()

                body = await asyncio.wait_for(
                    _read_response_body(reader, headers, max_bytes),
                    timeout=timeout,
                )
                return status_code, headers, body, url
            finally:
                writer.close()
                await writer.wait_closed()
        except (
            TimeoutError,
            asyncio.TimeoutError,
            asyncio.IncompleteReadError,
            ssl.SSLError,
            OSError,
        ) as exc:
            last_error = exc

    if last_error is not None:
        raise SsrfError(f"Request failed: {type(last_error).__name__}")
    raise SsrfError("No validated destination address was available")


async def _read_response_body(
    reader: asyncio.StreamReader,
    headers: dict[str, str],
    max_bytes: int,
) -> bytes:
    transfer_encoding = headers.get("transfer-encoding", "").lower()
    if "chunked" in transfer_encoding:
        chunks: list[bytes] = []
        total = 0
        while True:
            size_line = await reader.readline()
            if not size_line:
                break
            size_text = size_line.split(b";", 1)[0].strip()
            try:
                size = int(size_text, 16)
            except ValueError as exc:
                raise SsrfError("Invalid chunked HTTP response") from exc
            if size == 0:
                await reader.readline()
                break
            if total + size > max_bytes:
                raise SsrfError("Response exceeds the configured size limit")
            chunks.append(await reader.readexactly(size))
            total += size
            await reader.readexactly(2)
        return b"".join(chunks)

    content_length = headers.get("content-length")
    if content_length:
        try:
            length = int(content_length)
        except ValueError as exc:
            raise SsrfError("Invalid HTTP response length") from exc
        if length < 0:
            raise SsrfError("Invalid HTTP response length")
        if length > max_bytes:
            raise SsrfError("Response exceeds the configured size limit")
        return await reader.readexactly(length)
    chunks = []
    total = 0
    while True:
        remaining = max_bytes - total
        if remaining <= 0:
            if await reader.read(1):
                raise SsrfError("Response exceeds the configured size limit")
            return b"".join(chunks)
        chunk = await reader.read(min(64 * 1024, remaining))
        if not chunk:
            break
        chunks.append(chunk)
        total += len(chunk)
    return b"".join(chunks)


async def safe_fetch(
    url: str,
    *,
    max_bytes: int | None = None,
    timeout: float | None = None,
    allowed_content_types: set[str] | None = None,
) -> FetchResult:
    """Fetch a URL with redirect-by-redirect validation and size limits."""
    max_bytes = max_bytes or settings.ssrf_max_response_bytes
    timeout = timeout or settings.ssrf_timeout_seconds
    allowed = allowed_content_types or ALLOWED_CONTENT_TYPES
    max_redirects = max(0, settings.ssrf_max_redirects)

    current = url.strip()
    for hop in range(max_redirects + 1):
        addresses, port = _resolve_valid_addresses(current)
        status_code, headers, body, _ = await _read_pinned_response(
            current,
            addresses,
            port,
            timeout,
            max_bytes,
        )

        if status_code in {301, 302, 303, 307, 308}:
            location = headers.get("location")
            if not location or hop >= max_redirects:
                raise SsrfError("Too many redirects")
            current = urljoin(current, location)
            continue

        if status_code >= 400:
            raise SsrfError(f"Upstream responded with status {status_code}")

        content_type = headers.get("content-type", "")
        main = content_type.split(";")[0].strip().lower()
        if main and main not in allowed:
            raise SsrfError("Unsupported content type")
        if len(body) > max_bytes:
            raise SsrfError("Response exceeds the configured size limit")

        return FetchResult(
            url=url,
            status_code=status_code,
            content_type=main or "unknown",
            text=body.decode("utf-8", errors="replace"),
            final_url=current,
        )

    raise SsrfError("Too many redirects")
