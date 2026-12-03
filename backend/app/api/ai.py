"""Internal AI-processing endpoints.

The conversational assistant endpoints (query/status/suggestions)
were removed on 2026-11-29 by product decision: AI in this platform
operates as an internal event-intelligence processing engine
(classification assist, evidence indexing), not as a chatbot. What
remains here is the administrator-triggered evidence indexing used
by that internal pipeline. The retrieval library in `app/rag/`
stays as internal infrastructure; it has no chat surface.

Phase 12 adds exactly one analyst-facing surface and it is not a
chatbot: deterministic *evidence retrieval*. Given a question-like
query it returns the stored events that match, each with citations
to its stored articles. When nothing matches it abstains with an
empty result and a reason — it never invents an answer, a source,
a quotation or a coordinate.
"""

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from ..config import settings
from ..database.db import get_connection
from ..rag import service as rag_service
from ..rag.indexer import index_pending
from ..rag.models import IndexRequest, IndexResult
from .auth import get_optional_user, require_admin, require_user

router = APIRouter(prefix="/api/ai", tags=["ai"])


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
