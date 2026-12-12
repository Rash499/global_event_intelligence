"""Authenticated AI assistant, evidence-only retrieval, and admin indexing routes."""

import logging
import re
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from ..config import settings
from ..database.db import get_connection
from ..rag import service as rag_service
from ..rag.indexer import index_pending
from ..rag.models import AiAnswer, AiQueryRequest, AiStatus, IndexRequest, IndexResult, SuggestionList
from .auth import get_optional_user, require_admin, require_user

router = APIRouter(prefix="/api/ai", tags=["ai"])
logger = logging.getLogger(__name__)


@router.post("/query", response_model=AiAnswer)
async def assistant_query(payload: AiQueryRequest, user=Depends(require_user)) -> AiAnswer:
    """Answer with the existing hybrid RAG pipeline and database-validated citations."""
    try:
        result = await rag_service.answer(payload, settings)
        answer = AiAnswer.model_validate(result)
    except Exception:
        logger.exception("RAG assistant request failed for user %s", user["id"])
        raise HTTPException(status_code=503, detail="The assistant is temporarily unavailable.") from None

    # Service failures may contain model-server URLs or provider diagnostics.
    # Keep the structured status, but return only stable user-safe messages.
    safe_messages = {
        "llm_unavailable": "Local answer generation is unavailable. Retrieved platform evidence is shown below.",
        "retrieval_unavailable": "The evidence retrieval service is temporarily unavailable.",
        "insufficient_data": "There is not enough matching platform evidence to answer this question.",
        "disabled": "The assistant is currently disabled by the operator.",
        "error": "The assistant could not process this question.",
    }
    if answer.status in safe_messages:
        answer.message = safe_messages[answer.status]
    if answer.status == "ok" and not answer.grounded:
        answer.status = "insufficient_data"
        answer.answer = None
        answer.message = "The generated response could not be grounded in validated citations from retrieved records."
    # Source links are accepted only from source records the RAG service
    # marked as database-verified. Plain URLs written by the model are removed;
    # the evidence panel is the sole place to open verified article links.
    def is_safe_source(source):
        parsed = urlsplit(source.url)
        return (
            source.verified_in_database
            and parsed.scheme in {"http", "https"}
            and parsed.hostname
            and not parsed.username
            and not parsed.password
        )

    answer.sources = [source for source in answer.sources if is_safe_source(source)]
    for record in answer.evidence:
        record.sources = [source for source in record.sources if is_safe_source(source)]
    if answer.answer:
        url_pattern = re.compile(r"https?://[^\s<>()]+", re.IGNORECASE)
        if url_pattern.search(answer.answer):
            answer.answer = url_pattern.sub("[unverified link removed]", answer.answer)
            answer.validation_warnings.append("Unverified links were removed from the generated text.")
    if answer.retrieval is not None:
        answer.retrieval.vector_store_detail = {
            "sqlite": "SQLite vector index",
            "qdrant": "Qdrant vector index",
        }.get(answer.retrieval.vector_store or "", "Configured vector index")
        answer.retrieval.notes = []
    return answer


@router.get("/status", response_model=AiStatus)
async def assistant_status(_user=Depends(require_user)) -> AiStatus:
    """Return cached assistant health without filesystem paths or provider details."""
    try:
        raw = AiStatus.model_validate(await rag_service.status(settings))
    except Exception:
        logger.exception("RAG status check failed")
        raise HTTPException(status_code=503, detail="Assistant status is temporarily unavailable.") from None

    notes = []
    if not raw.enabled:
        notes.append("The assistant is disabled by configuration.")
    elif not raw.llm_available:
        notes.append("Local answer generation is unavailable; evidence retrieval may still work.")
    if raw.indexed_documents == 0:
        notes.append("The search index is empty. Collect or index platform data first.")
    elif raw.pending_documents > 0:
        notes.append("Some platform documents are not yet indexed.")
    provider_detail = {
        "sqlite": "SQLite vector index",
        "qdrant": "Qdrant vector index",
    }.get(raw.vector_store or "", "Configured vector index")
    return raw.model_copy(update={"vector_store_detail": provider_detail, "notes": notes})


@router.get("/suggestions", response_model=SuggestionList)
def assistant_suggestions(_user=Depends(require_user)) -> SuggestionList:
    """Return service-generated starters, including database-derived prompts only when present."""
    try:
        return SuggestionList.model_validate(rag_service.suggestions(settings))
    except Exception:
        logger.exception("RAG suggestion generation failed")
        raise HTTPException(status_code=503, detail="Assistant suggestions are temporarily unavailable.") from None


class EvidenceRequest(BaseModel):
    query: str = Field(min_length=3, max_length=300)
    limit: int = Field(default=8, ge=1, le=25)


@router.post("/evidence")
def evidence_search(payload: EvidenceRequest, user=Depends(require_user)):
    """Grounded evidence retrieval (Phase 12 safeguards).

    Keyword retrieval over stored events only. The response is the
    evidence itself with citations; generation, if ever added, must
    consume exactly this payload and cite from it."""
    terms = [t for t in payload.query.lower().split() if len(t) > 2]
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT * FROM events ORDER BY COALESCE(occurred_at, event_time, created_at) DESC LIMIT 500"
        ).fetchall()
        scored = []
        for row in rows:
            haystack = f"{row['title']} {row['summary'] or ''} {row['category']} {row['country'] or ''}".lower()
            hits = sum(1 for term in terms if term in haystack)
            if hits:
                scored.append((hits, row))
        scored.sort(key=lambda item: (-item[0], -(item[1]["severity"] or 0)))
        results = []
        for hits, row in scored[: payload.limit]:
            articles = [
                {
                    "article_id": a["id"], "title": a["title"],
                    "publisher": a["publisher"], "url": a["url"],
                    "published_at": a["published_at"],
                }
                for a in conn.execute(
                    """
                    SELECT a.id, a.title, a.publisher, a.url, a.published_at
                    FROM articles a JOIN event_articles ea ON ea.article_id = a.id
                    WHERE ea.event_id = ? LIMIT 5
                    """,
                    (row["id"],),
                ).fetchall()
            ]
            results.append({
                "event_id": row["id"],
                "title": row["title"],
                "category": row["category"],
                "country": row["country"],
                "country_code": row["country_code"],
                "severity": row["severity"],
                "confidence": row["confidence"],
                "occurred_at": row["occurred_at"] or row["event_time"],
                "matched_terms": hits,
                "citations": articles,
            })
    finally:
        conn.close()
    if not results:
        return {
            "status": "abstained",
            "reason": "No stored events match this query. The platform will not answer from outside its evidence base.",
            "query": payload.query,
            "results": [],
        }
    return {"status": "evidence", "query": payload.query, "results": results}


@router.post("/index")
async def run_index(
    payload: IndexRequest | None = None,
    user=Depends(get_optional_user),
    _admin=Depends(require_admin),
) -> IndexResult:
    """Run (or re-run) incremental indexing of the SQLite database.

    Never raises: embedding/vector-store failures are reported in the
    ``IndexResult`` so ingestion and the rest of the platform are unaffected.
    """
    payload = payload or IndexRequest()
    result = await index_pending(
        limit=payload.limit,
        force=payload.force,
        config=settings,
    )
    # Index counts just changed, so drop the cached internal status.
    await rag_service.status(settings, force=True)
    return result
