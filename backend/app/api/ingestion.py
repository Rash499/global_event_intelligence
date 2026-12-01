import logging

from fastapi import APIRouter, Depends, HTTPException

from ..ingestion.service import ingest
from .auth import require_user

router = APIRouter(prefix="/api")
logger = logging.getLogger(__name__)


@router.post("/ingestion/run")
async def run_ingestion(
    providers: str | None = None,
    _user=Depends(require_user),
):
    """Run one ingestion cycle.

    Coordination is provider-level and shared with the scheduler
    (``ingestion.coordination``): providers already being collected by
    any run are reported in the summary's ``providers_skipped`` instead
    of running twice, while unrelated providers proceed concurrently.
    When *every* requested provider is already running there is no work
    this request can do, so the historical 409 response is preserved.

    Access: any signed-in user may collect (product decision — the
    Collect button is not administrator-only). Anonymous callers are
    still rejected, and abuse stays bounded by the per-route rate
    limit plus provider-level coordination.
    """
    requested = (
        [key.strip() for key in providers.split(",") if key.strip()]
        if providers
        else None
    )

    try:
        summary = await ingest(providers=requested)
    except Exception as exc:
        logger.exception("Ingestion failed")
        raise HTTPException(
            status_code=503,
            detail=f"News collection failed: {type(exc).__name__}. Check the backend logs for details.",
        ) from exc

    if summary.get("providers_skipped") and not summary.get("providers_run"):
        raise HTTPException(
            status_code=409,
            detail="News collection is already running. Please wait for the current run to finish.",
        )
    return summary


@router.get("/ingestion/status")
def ingestion_status():
    """Whether collection runs are in progress, and recent run history."""
    from ..ingestion.coordination import running_providers
    from ..ingestion.registry import collection_history, enabled_provider_keys

    running = running_providers()
    history = collection_history(limit=5)
    return {
        "running": bool(running),
        "providers_running": running,
        "enabled_providers": enabled_provider_keys(),
        "recent_runs": history,
    }
