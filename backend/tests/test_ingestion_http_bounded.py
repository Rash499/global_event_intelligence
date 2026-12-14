import httpx
import pytest

from app.ingestion.http import bounded_get, bounded_text


@pytest.mark.asyncio
async def test_bounded_get_reads_successful_response_with_limit():
    async def handler(request):
        return httpx.Response(200, content=b"safe payload", request=request)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        response = await bounded_get(client, "https://example.test/feed", max_bytes=20)
    assert bounded_text(response) == "safe payload"


@pytest.mark.asyncio
async def test_bounded_get_rejects_oversized_stream():
    class ChunkedStream(httpx.AsyncByteStream):
        async def __aiter__(self):
            yield b"1234"
            yield b"5678"

        async def aclose(self):
            pass

    async def handler(request):
        return httpx.Response(200, stream=ChunkedStream(), request=request)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        with pytest.raises(ValueError, match="exceeds 5 bytes"):
            await bounded_get(client, "https://example.test/feed", max_bytes=5)


def test_bounded_text_preserves_legacy_truncation_behavior():
    response = httpx.Response(200, content=b"abcdef")
    assert bounded_text(response, limit=3) == "abc"
