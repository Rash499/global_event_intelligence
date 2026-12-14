"""Bounded HTTP helpers shared by ingestion providers."""

from __future__ import annotations

import logging

import httpx

from ..config import settings

logger = logging.getLogger(__name__)
USER_AGENT = "GlobalEventIntelligence/1.0 (+https://github.com/Rash499/global_event_intelligence)"
DEFAULT_MAX_RESPONSE_BYTES = 4_000_000


def async_client(**overrides) -> httpx.AsyncClient:
    options = {
        "timeout": httpx.Timeout(
            settings.external_request_timeout_seconds,
            connect=min(10.0, settings.external_request_timeout_seconds),
        ),
        "follow_redirects": True,
        "max_redirects": 5,
        "headers": {"User-Agent": USER_AGENT, "Accept": "*/*"},
    }
    options.update(overrides)
    return httpx.AsyncClient(**options)


async def bounded_get(
    client: httpx.AsyncClient, url: str, *, max_bytes: int = DEFAULT_MAX_RESPONSE_BYTES, **kwargs
) -> httpx.Response:
    """GET a response while enforcing a hard cap during download, not after buffering."""
    # Lightweight provider test doubles may expose only get(); production clients
    # are httpx.AsyncClient instances and always take the streaming path.
    if not hasattr(client, "stream"):
        response = await client.get(url, **kwargs)
        if len(response.content) > max_bytes:
            raise ValueError(f"Response exceeds {max_bytes} bytes")
        return response
    async with client.stream("GET", url, **kwargs) as streamed:
        streamed.raise_for_status()
        chunks: list[bytes] = []
        size = 0
        async for chunk in streamed.aiter_bytes():
            size += len(chunk)
            if size > max_bytes:
                raise ValueError(f"Response from {streamed.url} exceeds {max_bytes} bytes")
            chunks.append(chunk)
        return httpx.Response(
            status_code=streamed.status_code,
            headers=streamed.headers,
            content=b"".join(chunks),
            request=streamed.request,
        )


def bounded_text(response: httpx.Response, limit: int = DEFAULT_MAX_RESPONSE_BYTES) -> str:
    content = response.content or b""
    if len(content) > limit:
        logger.warning("Truncating %s response to %s bytes", len(content), limit)
        content = content[:limit]
    return content.decode(response.encoding or "utf-8", errors="replace")
