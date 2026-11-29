"""Internal AI-processing endpoints.

The conversational assistant endpoints (query/status/suggestions)
were removed on 2026-11-29 by product decision: AI in this platform
operates as an internal event-intelligence processing engine
(classification assist, evidence indexing), not as a chatbot. What
remains here is the administrator-triggered evidence indexing used
by that internal pipeline. The retrieval library in `app/rag/`
stays as internal infrastructure; it has no chat surface.
"""

from fastapi import APIRouter, Depends

from ..config import settings
from ..rag import service as rag_service
from ..rag.indexer import index_pending
from ..rag.models import IndexRequest, IndexResult
from .auth import get_optional_user, require_admin

router = APIRouter(prefix="/api/ai", tags=["ai"])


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
