"""Lightweight in-process scheduler.

Deliberately not a distributed queue: the platform runs as a single FastAPI
process against SQLite, and that is the requirement it must satisfy.

Properties:

* each provider is scheduled **independently** at its configured interval, with
  a small initial jitter so all providers do not fire in the same second;
* a provider job never overlaps itself;
* one provider failing (or timing out) does not affect the others;
* the loop is cancellable and shuts down promptly;
* the last/next run times are persisted through the normal collection-run and
  provider-health tables, so the UI reflects real history.
"""

from __future__ import annotations

import asyncio
import logging
import random
from datetime import datetime, timedelta, timezone

from ..config import settings
from ..ingestion.registry import PROVIDERS, provider_interval_seconds

logger = logging.getLogger(__name__)

_next_run: dict[str, datetime] = {}
_last_run: dict[str, str] = {}
_next_digest_refresh: datetime | None = None

# Child tasks spawned by the loop (provider jobs, digest refreshes).
# Tracked so application shutdown can cancel/drain them explicitly
# instead of leaving untracked work running past the lifespan (REL-01).
_job_tasks: set[asyncio.Task] = set()


def _spawn(coro) -> asyncio.Task:
    task = asyncio.create_task(coro)
    _job_tasks.add(task)
    task.add_done_callback(_job_tasks.discard)
    return task


async def cancel_running_jobs(timeout: float = 10.0) -> None:
    """Cancel and drain in-flight scheduler child tasks (shutdown)."""
    tasks = [task for task in _job_tasks if not task.done()]
    if not tasks:
        return
    for task in tasks:
        task.cancel()
    try:
        await asyncio.wait_for(
            asyncio.gather(*tasks, return_exceptions=True), timeout=timeout
        )
    except asyncio.TimeoutError:
        logger.warning(
            "[SCHEDULER] %s job task(s) did not finish within %ss of shutdown",
            len(tasks),
            timeout,
        )


def _refresh_digest_snapshots() -> None:
    """Prewarm the bounded dashboard, country, and convergence snapshots."""
    from ..api.intelligence import dashboard_overview, country_risk, convergence, spatial_convergence
    from ..database.db import get_connection
    from ..intelligence.geolocation import COUNTRY_BY_CODE

    dashboard_overview(24)
    convergence(7, 3, 10)
    spatial_convergence(24, 100)
    conn = get_connection()
    try:
        codes = [row[0] for row in conn.execute("SELECT DISTINCT country_code FROM events WHERE country_code IS NOT NULL").fetchall()]
    finally:
        conn.close()
    for code in codes:
        if code in COUNTRY_BY_CODE:
            country_risk(code, 30)


def schedule_state() -> dict:
    from ..ingestion.coordination import running_providers

    return {
        "enabled": settings.scheduler_enabled,
        "tick_seconds": settings.scheduler_tick_seconds,
        # Shared coordination state: manual runs are visible here too.
        "running": running_providers(),
        "jobs": [
            {
                "provider": key,
                "interval_seconds": provider_interval_seconds(key),
                "next_run_at": _next_run.get(key).isoformat() if key in _next_run else None,
                "last_run_at": _last_run.get(key),
                "enabled": provider.is_enabled() and provider.validate_config()[0],
            }
            for key, provider in PROVIDERS.items()
        ],
    }


async def _run_job(key: str) -> None:
    provider = PROVIDERS.get(key)
    if provider is None or not provider.is_enabled() or not provider.validate_config()[0]:
        return

    try:
        logger.info("[SCHEDULER] collecting %s", key)
        # Canonical processing path: scheduled collection goes through
        # the same ingestion service as the manual Collect endpoint —
        # collect → normalise → dedupe → classify → match/create
        # events → structured observations → assessments → alerts →
        # realtime publication after commit. The service also records
        # the run itself (trigger="scheduled"). Previously this job
        # called provider.collect() + record_run() directly, which
        # silently discarded every collected record.
        from ..ingestion.service import ingest_provider

        summary = await ingest_provider(key, trigger="scheduled")
        if key in (summary.get("providers_skipped") or []):
            # Another run (manual or scheduled) holds this provider.
            # The skip is already recorded in collection history by
            # the service; reschedule at the normal interval without
            # claiming a run happened.
            logger.info("[SCHEDULER] %s already running elsewhere; skipped", key)
            _next_run[key] = datetime.now(timezone.utc) + timedelta(
                seconds=provider_interval_seconds(key)
            )
            return
        _last_run[key] = datetime.now(timezone.utc).isoformat()
        provider_rows = summary.get("providers") or []
        status = provider_rows[0].get("status") if provider_rows else None
        if summary.get("provider_errors"):
            logger.warning(
                "[SCHEDULER] %s completed with provider errors: %s",
                key,
                summary["provider_errors"][:3],
            )
        # A provider that hit its circuit breaker backs off further.
        multiplier = 3 if status == "unavailable" else 1
        _next_run[key] = datetime.now(timezone.utc) + timedelta(
            seconds=provider_interval_seconds(key) * multiplier
        )
    except asyncio.CancelledError:
        raise
    except Exception:
        logger.exception("[SCHEDULER] provider %s failed", key)
        _next_run[key] = datetime.now(timezone.utc) + timedelta(
            seconds=provider_interval_seconds(key)
        )


async def scheduler_loop() -> None:
    """Main scheduling loop. Runs until cancelled."""
    global _next_digest_refresh
    now = datetime.now(timezone.utc)
    _next_digest_refresh = now + timedelta(seconds=10)
    next_alert_digest = now.replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(days=1)
    next_delivery_retry = now
    for index, key in enumerate(PROVIDERS):
        # Spread the first runs over the first couple of minutes.
        _next_run[key] = now + timedelta(seconds=5 + (index * 4) + random.uniform(0, 3))

    tick = max(5, settings.scheduler_tick_seconds)
    logger.info("[SCHEDULER] started with a %ss tick", tick)

    while True:
        try:
            now = datetime.now(timezone.utc)
            if now >= next_delivery_retry:
                from ..alerts.delivery import retry_due_deliveries
                _spawn(asyncio.to_thread(retry_due_deliveries))
                next_delivery_retry = now + timedelta(seconds=30)
            if now >= next_alert_digest:
                from ..alerts.delivery import send_daily_digests
                _spawn(asyncio.to_thread(send_daily_digests))
                next_alert_digest += timedelta(days=1)
            due = [key for key, when in _next_run.items() if when <= now]
            for key in due:
                # Independent jobs, never awaited in sequence — but
                # tracked in _job_tasks so shutdown can drain them.
                _spawn(_run_job(key))
                _next_run[key] = now + timedelta(seconds=provider_interval_seconds(key))
            if _next_digest_refresh is not None and now >= _next_digest_refresh:
                _spawn(asyncio.to_thread(_refresh_digest_snapshots))
                _next_digest_refresh = now + timedelta(minutes=15)
            await asyncio.sleep(tick)
        except asyncio.CancelledError:
            logger.info("[SCHEDULER] stopping")
            raise
        except Exception:
            logger.exception("[SCHEDULER] tick failed; continuing")
            await asyncio.sleep(tick)
