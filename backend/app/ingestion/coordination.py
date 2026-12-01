"""Shared provider-level ingestion coordination (Phase 2 §1).

Both ingestion entry points — the manual ``POST /api/ingestion/run``
endpoint and the in-process scheduler — run providers through this
module so the *same* provider can never be collected/processed by two
runs at once, while unrelated providers still run concurrently.

Design constraints (single-process architecture, no external broker):

* process-local ``asyncio.Lock`` per provider key — no distributed
  locking, matching the documented single-process deployment;
* acquisition is **non-blocking**: a caller that finds its provider
  busy gets an explicit "skipped" outcome immediately instead of
  queueing behind a run it cannot observe (the API turns an
  all-skipped request into the historical 409 response);
* locks are always released by the owner in a ``finally`` block (see
  ``ingestion.service.ingest``), including on cancellation — the
  release itself is synchronous, so a cancelled task cannot leave a
  lock held once its cleanup runs;
* no global lock is held across a cycle: coordination is strictly
  per provider key.
"""

from __future__ import annotations

import asyncio
import logging

logger = logging.getLogger(__name__)

_locks: dict[str, asyncio.Lock] = {}


def _lock_for(key: str) -> asyncio.Lock:
    lock = _locks.get(key)
    if lock is None:
        lock = asyncio.Lock()
        _locks[key] = lock
    return lock


def provider_running(key: str) -> bool:
    """Whether any run (manual or scheduled) currently holds ``key``."""
    lock = _locks.get(key)
    return bool(lock and lock.locked())


def running_providers() -> list[str]:
    """Sorted keys currently held by any ingestion run."""
    return sorted(key for key, lock in _locks.items() if lock.locked())


async def try_acquire_providers(keys: list[str]) -> tuple[list[str], list[str]]:
    """Non-blocking acquisition. Returns ``(acquired, skipped)``.

    Each key is independent: busy providers are reported as skipped,
    free providers are locked for the caller, which must release them
    via :func:`release_providers`. Acquiring a free ``asyncio.Lock``
    completes without yielding to the event loop, so the
    check-and-acquire sequence below is atomic per key.
    """
    acquired: list[str] = []
    skipped: list[str] = []
    for key in dict.fromkeys(keys):  # dedupe, preserve order
        lock = _lock_for(key)
        if lock.locked():
            skipped.append(key)
            continue
        await lock.acquire()
        acquired.append(key)
    if skipped:
        logger.info("[INGESTION] providers already running, skipped: %s", skipped)
    return acquired, skipped


def release_providers(keys: list[str]) -> None:
    """Release locks previously taken via :func:`try_acquire_providers`."""
    for key in keys:
        lock = _locks.get(key)
        if lock is not None and lock.locked():
            lock.release()
