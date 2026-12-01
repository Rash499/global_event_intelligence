"""Reusable stage-level observability for ingestion cycles (Phase 2 §4).

One :class:`StageTracker` exists per ingestion cycle, correlated by
the cycle's ``run_id``. Stages accumulate monotonic-clock durations
and record counts so operators can answer: which stage was slow,
which stage failed, and how many records it affected.

Rules honoured here:

* durations come from ``time.perf_counter()`` (monotonic), never
  wall-clock subtraction;
* a stage that raises still records its duration and a ``failed``
  status before the exception propagates — no false successes;
* stages that did not execute are simply absent from the snapshot
  (callers may add an explicit ``status="not_applicable"`` entry);
  the tracker never manufactures zero-duration successes;
* the snapshot is a plain list of dicts, stored on the cycle summary
  and inside each collection run's ``details`` JSON — no extra
  database tables or writes.
"""

from __future__ import annotations

import time
from contextlib import contextmanager

# Canonical lifecycle order used for snapshots (unknown stages sort last).
STAGE_ORDER = (
    "collection",
    "normalization",
    "validation",
    "deduplication",
    "classification",
    "geolocation",
    "event_matching",
    "article_persistence",
    "structured_observation_persistence",
    "intelligence_assessment",
    "realtime_publication",
    "alert_evaluation",
    "rag_indexing",
)


class StageTracker:
    """Accumulates per-stage durations, counts and outcomes for one cycle."""

    def __init__(self, run_id: str, trigger: str) -> None:
        self.run_id = run_id
        self.trigger = trigger
        self._stages: dict[str, dict] = {}

    def _entry(self, name: str) -> dict:
        entry = self._stages.get(name)
        if entry is None:
            entry = {
                "stage": name,
                "status": "success",
                "duration_ms": 0.0,
                "records_received": 0,
                "records_processed": 0,
                "records_accepted": 0,
                "records_rejected": 0,
                "records_skipped": 0,
                "failures": 0,
                "error_categories": {},
            }
            self._stages[name] = entry
        return entry

    def add(
        self,
        name: str,
        duration_ms: float = 0.0,
        *,
        received: int = 0,
        processed: int = 0,
        accepted: int = 0,
        rejected: int = 0,
        skipped: int = 0,
        failures: int = 0,
        error_category: str | None = None,
        error_categories: dict[str, int] | None = None,
        status: str | None = None,
    ) -> None:
        """Accumulate an already-measured stage segment."""
        entry = self._entry(name)
        entry["duration_ms"] = round(entry["duration_ms"] + duration_ms, 2)
        entry["records_received"] += received
        entry["records_processed"] += processed
        entry["records_accepted"] += accepted
        entry["records_rejected"] += rejected
        entry["records_skipped"] += skipped
        entry["failures"] += failures
        if error_category:
            categories = entry["error_categories"]
            categories[error_category] = categories.get(error_category, 0) + 1
        for category, count in (error_categories or {}).items():
            categories = entry["error_categories"]
            categories[category] = categories.get(category, 0) + count
        if status is not None:
            entry["status"] = status
        elif failures and entry["status"] == "success":
            entry["status"] = "partial"

    @contextmanager
    def measure(self, name: str, **counts):
        """Time a stage block; failures are recorded, then re-raised."""
        started = time.perf_counter()
        try:
            yield
        except Exception:
            self.add(
                name,
                (time.perf_counter() - started) * 1000,
                failures=1,
                error_category="unexpected_failure",
                status="failed",
                **counts,
            )
            raise
        self.add(name, (time.perf_counter() - started) * 1000, **counts)

    def snapshot(self) -> list[dict]:
        """Stage records in canonical lifecycle order."""
        ordered = [self._stages[name] for name in STAGE_ORDER if name in self._stages]
        ordered.extend(
            entry for name, entry in self._stages.items() if name not in STAGE_ORDER
        )
        return [dict(entry) for entry in ordered]
