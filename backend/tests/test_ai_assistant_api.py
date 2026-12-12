"""Authenticated conversational API contract using the existing RAG service."""

from __future__ import annotations

from app.rag.models import AiAnswer, AiStatus, SuggestionList


def _signed_in(client, email="analyst@example.com"):
    response = client.post(
        "/api/auth/register",
        json={"email": email, "password": "password123", "display_name": "Analyst"},
    )
    assert response.status_code == 201
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_assistant_endpoints_require_authentication(client):
    assert client.post("/api/ai/query", json={"question": "What happened in Japan?"}).status_code == 401
    assert client.get("/api/ai/status").status_code == 401
    assert client.get("/api/ai/suggestions").status_code == 401


def test_authenticated_query_uses_service_and_sanitizes_provider_diagnostics(client, monkeypatch):
    from app.api import ai

    calls = []

    async def answer(payload, config):
        calls.append((payload.question, [turn.model_dump() for turn in payload.conversation]))
        return AiAnswer(
            status="llm_unavailable",
            answer="Generation unavailable; evidence is available.",
            message="Ollama at http://secret.internal/path is down",
            llm_available=False,
        )

    monkeypatch.setattr(ai.rag_service, "answer", answer)
    response = client.post(
        "/api/ai/query",
        headers=_signed_in(client),
        json={
            "question": "What happened in Japan?",
            "conversation": [{"role": "user", "content": "Earlier question about Japan"}],
            "filters": {"country_code": "jp", "days": 14},
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "llm_unavailable"
    assert "secret.internal" not in response.text
    assert calls[0][0] == "What happened in Japan?"
    assert calls[0][1][0]["role"] == "user"


def test_ungrounded_answer_and_model_supplied_url_are_not_returned(client, monkeypatch):
    from app.api import ai
    from app.rag.models import RetrievalDiagnostics

    async def answer(_payload, _config):
        return AiAnswer(
            status="ok",
            answer="Unsupported claim. Read https://model.invalid/fake",
            grounded=False,
            retrieval=RetrievalDiagnostics(
                mode="hybrid",
                vector_store="qdrant",
                vector_store_detail="/private/qdrant/data",
                notes=["credential=private"],
            ),
        )

    monkeypatch.setattr(ai.rag_service, "answer", answer)
    response = client.post(
        "/api/ai/query", headers=_signed_in(client),
        json={"question": "What happened in Ukraine?"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "insufficient_data"
    assert body["answer"] is None
    assert "model.invalid" not in response.text
    assert "/private/" not in response.text
    assert "credential" not in response.text
    assert body["retrieval"]["vector_store_detail"] == "Qdrant vector index"
    assert body["retrieval"]["notes"] == []


def test_query_rejects_oversized_and_invalid_history(client):
    headers = _signed_in(client)
    oversized = client.post(
        "/api/ai/query", headers=headers,
        json={"question": "q" * 501},
    )
    assert oversized.status_code == 422
    too_many_turns = client.post(
        "/api/ai/query", headers=headers,
        json={
            "question": "What happened recently?",
            "conversation": [{"role": "user", "content": "previous question"}] * 9,
        },
    )
    assert too_many_turns.status_code == 422


def test_status_redacts_infrastructure_details(client, monkeypatch):
    from app.api import ai

    async def status(_settings):
        return AiStatus(
            enabled=True,
            llm_available=False,
            chat_model="local-model:3b",
            embedding_provider="hashing",
            vector_store="sqlite",
            vector_store_detail="/private/server/path/events.db",
            indexed_documents=3,
            pending_documents=2,
            notes=["token=super-secret", "http://private-host/"],
        )

    monkeypatch.setattr(ai.rag_service, "status", status)
    response = client.get("/api/ai/status", headers=_signed_in(client))
    assert response.status_code == 200
    body = response.json()
    assert body["vector_store_detail"] == "SQLite vector index"
    assert body["notes"] == [
        "Local answer generation is unavailable; evidence retrieval may still work.",
        "Some platform documents are not yet indexed.",
    ]
    assert "super-secret" not in response.text
    assert "/private/" not in response.text


def test_suggestions_are_service_backed_and_validated(client, monkeypatch):
    from app.api import ai

    expected = SuggestionList(suggestions=[])
    monkeypatch.setattr(ai.rag_service, "suggestions", lambda _settings: expected)
    response = client.get("/api/ai/suggestions", headers=_signed_in(client))
    assert response.status_code == 200
    assert response.json()["suggestions"] == []


def test_query_errors_return_safe_message(client, monkeypatch):
    from app.api import ai

    async def fail(*_args, **_kwargs):
        raise RuntimeError("secret path /srv/db and token=abc")

    monkeypatch.setattr(ai.rag_service, "answer", fail)
    response = client.post(
        "/api/ai/query", headers=_signed_in(client),
        json={"question": "What happened in Ukraine?"},
    )
    assert response.status_code == 503
    assert response.json()["detail"] == "The assistant is temporarily unavailable."
    assert "srv/db" not in response.text and "token=abc" not in response.text


def test_query_rate_limit_bucket_is_bounded():
    from app.security.ratelimit import FixedWindowLimiter

    limiter = FixedWindowLimiter(240)
    allowed = [limiter.check("analyst", "/api/ai/query")[0] for _ in range(21)]
    assert allowed[:20] == [True] * 20
    assert allowed[20] is False
