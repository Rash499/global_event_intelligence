"""Phase 2 pipeline reliability: shared coordination, per-provider
statistics, structured-observation failure tracking, stage observability.

Deterministic: fake providers only, isolated tmp databases, no network.
"""

from __future__ import annotations

import asyncio
import json

import pytest

from app.ingestion.providers.base import CollectionResult, SourceProvider


def _article(title, url, source="Example Wire"):
    return {
        "title": title,
        "url": url,
        "source": source,
        "published_at": "2026-11-27T04:00:00Z",
        "description": title,
    }


QUAKE = "Magnitude 6.8 earthquake strikes central Japan, tsunami advisory issued"
PROTEST = "Kenya protests over fuel prices enter third day"


class NewsProvider(SourceProvider):
    provider_type = "news"

    def __init__(self, key, records):
        super().__init__()
        self.key = key
        self.records = records

    async def fetch_raw(self):
        return self.records


class BlockingProvider(NewsProvider):
    """fetch_raw blocks until released, so overlap is deterministic."""

    def __init__(self, key, records):
        super().__init__(key, records)
        self.entered = None
        self.release = None

    async def fetch_raw(self):
        self.entered.set()
        await self.release.wait()
        return self.records


class StructuredProvider(SourceProvider):
    provider_type = "structured"
    produces_structured_observations = True

    def __init__(self, key, observations):
        super().__init__()
        self.key = key
        self.observations = observations

    async def fetch_raw(self):
        return self.observations

    def normalise(self, record):
        return record


def _observation(record_id, title="Magnitude 5.1 earthquake - Honshu", **overrides):
    observation = {
        "provider": "usgs",
        "provider_record_id": record_id,
        "title": title,
        "summary": title,
        "category": "natural_disaster",
        "subcategory": "earthquake",
        "event_time": "2026-11-27T04:00:00Z",
        "latitude": 36.0,
        "longitude": 138.0,
        "location_precision": "exact",
        "country_code": "JP",
    }
    observation.update(overrides)
    return observation


def _runs(db_rows=False):
    from app.database.db import get_connection

    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT provider_key, trigger, status, events_created, events_updated, details "
            "FROM collection_runs ORDER BY id"
        ).fetchall()
        return [dict(row) for row in rows]
    finally:
        conn.close()


# ----------------------------------------------------------------------
# Priority 1 — shared coordination
# ----------------------------------------------------------------------
def test_same_provider_cannot_overlap_and_skip_is_recorded(db_path, monkeypatch):
    from app.ingestion import service
    from app.ingestion.registry import PROVIDERS

    async def scenario():
        provider = BlockingProvider(
            "rss", [_article(QUAKE, "https://x.example/overlap-quake")]
        )
        provider.entered = asyncio.Event()
        provider.release = asyncio.Event()
        monkeypatch.setitem(PROVIDERS, "rss", provider)

        task = asyncio.create_task(service.ingest(providers=["rss"]))
        await asyncio.wait_for(provider.entered.wait(), timeout=5)

        second = await service.ingest(providers=["rss"])
        assert second["providers_skipped"] == ["rss"]
        assert second["providers_run"] == 0
        # A skip is not a successful empty collection.
        skipped_row = second["providers"][0]
        assert skipped_row["status"] == "skipped"
        assert skipped_row["records_received"] == 0

        provider.release.set()
        first = await task
        assert first["providers_skipped"] == []
        assert first["events_created"] >= 1
        return first

    asyncio.run(scenario())

    runs = _runs()
    assert [run["status"] for run in runs] == ["skipped", "healthy"]
    assert all(run["trigger"] == "manual" for run in runs)


def test_manual_and_scheduled_cannot_overlap_either_direction(db_path, monkeypatch):
    from app.ingestion import service
    from app.ingestion.registry import PROVIDERS
    from app.scheduler import runner

    # Other tests can successfully run this provider in the same process.
    # Seed a prior value so the skip assertion verifies we preserve history,
    # rather than relying on an empty module-global dict from test order.
    prior_last_run = "2026-01-02T03:04:05+00:00"
    monkeypatch.setattr(runner, "_last_run", {"rss": prior_last_run})

    async def scenario():
        provider = BlockingProvider(
            "rss", [_article(QUAKE, "https://x.example/ms-quake")]
        )
        provider.entered = asyncio.Event()
        provider.release = asyncio.Event()
        monkeypatch.setitem(PROVIDERS, "rss", provider)

        # Manual first, scheduled second.
        manual = asyncio.create_task(service.ingest(providers=["rss"]))
        await asyncio.wait_for(provider.entered.wait(), timeout=5)
        await runner._run_job("rss")
        assert runner._last_run["rss"] == prior_last_run  # a skip preserves the previous successful run
        provider.release.set()
        await manual

        # Scheduled first, manual second.
        provider.entered = asyncio.Event()
        provider.release = asyncio.Event()
        scheduled = asyncio.create_task(runner._run_job("rss"))
        await asyncio.wait_for(provider.entered.wait(), timeout=5)
        manual_result = await service.ingest(providers=["rss"])
        assert manual_result["providers_skipped"] == ["rss"]
        provider.release.set()
        await scheduled
        assert runner._last_run["rss"] != prior_last_run

    asyncio.run(scenario())
    statuses = [run["status"] for run in _runs()]
    assert statuses.count("skipped") == 2
    assert statuses.count("healthy") == 2


def test_different_providers_run_concurrently(db_path, monkeypatch):
    from app.ingestion import service
    from app.ingestion.registry import PROVIDERS

    async def scenario():
        rss = BlockingProvider("rss", [_article(QUAKE, "https://x.example/c-quake")])
        gdelt = BlockingProvider("gdelt", [_article(PROTEST, "https://x.example/c-protest")])
        for provider in (rss, gdelt):
            provider.entered = asyncio.Event()
            provider.release = asyncio.Event()
        monkeypatch.setitem(PROVIDERS, "rss", rss)
        monkeypatch.setitem(PROVIDERS, "gdelt", gdelt)

        task_a = asyncio.create_task(service.ingest(providers=["rss"]))
        task_b = asyncio.create_task(service.ingest(providers=["gdelt"]))
        # Both collections in flight at once proves there is no global lock.
        await asyncio.wait_for(
            asyncio.gather(rss.entered.wait(), gdelt.entered.wait()), timeout=5
        )
        rss.release.set()
        gdelt.release.set()
        first, second = await asyncio.gather(task_a, task_b)
        assert first["providers_skipped"] == []
        assert second["providers_skipped"] == []

    asyncio.run(scenario())


def test_locks_release_after_collection_and_processing_failure(db_path, monkeypatch):
    from app.ingestion import service
    from app.ingestion.coordination import provider_running
    from app.ingestion.registry import PROVIDERS

    class FailingProvider(NewsProvider):
        async def fetch_raw(self):
            raise RuntimeError("upstream exploded")

    monkeypatch.setitem(PROVIDERS, "rss", FailingProvider("rss", []))

    async def scenario():
        result = await service.ingest(providers=["rss"])
        assert result["providers"][0]["status"] == "unavailable"
        assert provider_running("rss") is False

        # Processing (persistence) failure must also release the lock.
        monkeypatch.setitem(
            PROVIDERS, "rss",
            NewsProvider("rss", [_article(QUAKE, "https://x.example/pf-quake")]),
        )
        original_store = service.store_article
        monkeypatch.setattr(
            service, "store_article",
            lambda *a, **k: (_ for _ in ()).throw(RuntimeError("disk gone")),
        )
        with pytest.raises(RuntimeError):
            await service.ingest(providers=["rss"])
        assert provider_running("rss") is False
        monkeypatch.setattr(service, "store_article", original_store)
        monkeypatch.setitem(
            PROVIDERS, "rss",
            NewsProvider("rss", [_article(QUAKE, "https://x.example/pf-quake")]),
        )
        recovered = await service.ingest(providers=["rss"])
        assert recovered["events_created"] >= 1

    asyncio.run(scenario())


def test_lock_releases_on_cancellation(db_path, monkeypatch):
    from app.ingestion import service
    from app.ingestion.coordination import provider_running
    from app.ingestion.registry import PROVIDERS

    async def scenario():
        provider = BlockingProvider(
            "rss", [_article(QUAKE, "https://x.example/cancel-quake")]
        )
        provider.entered = asyncio.Event()
        provider.release = asyncio.Event()
        monkeypatch.setitem(PROVIDERS, "rss", provider)

        task = asyncio.create_task(service.ingest(providers=["rss"]))
        await asyncio.wait_for(provider.entered.wait(), timeout=5)
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task
        assert provider_running("rss") is False

        provider.release.set()
        result = await service.ingest(providers=["rss"])
        assert result["providers_skipped"] == []
        assert result["events_created"] >= 1

    asyncio.run(scenario())


def test_api_returns_409_when_requested_provider_already_running(client, db_path):
    import asyncio as _asyncio

    from app.ingestion import coordination

    client.post(
        "/api/auth/register",
        json={"email": "ops@example.com", "password": "password123", "display_name": "Ops"},
    )
    token = client.post(
        "/api/auth/login",
        json={"email": "ops@example.com", "password": "password123"},
    ).json()["access_token"]

    async def grab():
        await coordination.try_acquire_providers(["rss"])

    _asyncio.run(grab())
    try:
        response = client.post(
            "/api/ingestion/run?providers=rss",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert response.status_code == 409
        status = client.get("/api/ingestion/status")
        assert status.json()["providers_running"] == ["rss"]
    finally:
        coordination.release_providers(["rss"])


# ----------------------------------------------------------------------
# Priority 2 — per-provider statistics
# ----------------------------------------------------------------------
def test_provider_statistics_are_attributed_not_cycle_totals(db_path, monkeypatch):
    from app.ingestion import service
    from app.ingestion.registry import PROVIDERS

    monkeypatch.setitem(
        PROVIDERS, "rss",
        NewsProvider("rss", [_article(QUAKE, "https://x.example/s-quake", "BBC")]),
    )
    monkeypatch.setitem(
        PROVIDERS, "gdelt",
        NewsProvider("gdelt", [_article(PROTEST, "https://x.example/s-protest", "GDELT")]),
    )

    summary = asyncio.run(service.ingest(providers=["rss", "gdelt"]))
    rows = {row["provider"]: row for row in summary["providers"]}
    assert rows["rss"]["events_created"] == 1
    assert rows["gdelt"]["events_created"] == 1
    assert rows["rss"]["articles_created"] == 1
    assert rows["gdelt"]["articles_created"] == 1
    # Overall totals equal the sum of provider attributions.
    assert summary["events_created"] == 2
    assert summary["events_created"] == sum(
        row["events_created"] for row in rows.values()
    )

    runs = {run["provider_key"]: run for run in _runs()}
    assert runs["rss"]["events_created"] == 1
    assert runs["gdelt"]["events_created"] == 1


def test_shared_event_update_attributed_once_per_provider(db_path, monkeypatch):
    from app.ingestion import service
    from app.ingestion.registry import PROVIDERS

    # Distinct publisher domains matter: article dedupe treats
    # same-publisher near-identical headlines as duplicates (correctly),
    # so cross-provider corroboration is exercised with real domains.
    first = NewsProvider(
        "rss", [_article(QUAKE, "https://www.bbc.com/news/u-quake", "BBC")]
    )
    monkeypatch.setitem(PROVIDERS, "rss", first)
    asyncio.run(service.ingest(providers=["rss"]))

    monkeypatch.setitem(
        PROVIDERS, "rss",
        NewsProvider("rss", [_article(
            "Japan quake: magnitude 6.8 hits central Honshu",
            "https://www.reuters.com/world/u2", "Reuters",
        )]),
    )
    gdelt_article = _article(
        "Magnitude 6.8 earthquake hits Japan, tsunami advisory follows for coastal prefectures",
        "https://apnews.com/article/u3", "AP",
    )
    # A distinct body text: identical title-as-description would
    # (correctly) trip the description-overlap duplicate rule.
    gdelt_article["description"] = (
        "A powerful earthquake struck central Japan early on Friday, "
        "prompting a tsunami advisory for coastal communities."
    )
    monkeypatch.setitem(PROVIDERS, "gdelt", NewsProvider("gdelt", [gdelt_article]))
    # GDELT first: its report corroborates the stored event, then the
    # RSS follow-up merges into the same event in the same cycle.
    summary = asyncio.run(service.ingest(providers=["gdelt", "rss"]))
    rows = {row["provider"]: row for row in summary["providers"]}
    # Both providers contributed evidence to the one pre-existing event;
    # neither is credited with creating it, and the shared update is
    # counted once per contributing provider (never as a creation).
    assert rows["rss"]["events_created"] == 0
    assert rows["gdelt"]["events_created"] == 0
    assert rows["rss"]["events_updated"] == 1
    assert rows["gdelt"]["events_updated"] == 1
    assert summary["events_created"] == 0
    assert summary["events_updated"] == 2

    from app.database.db import get_connection

    conn = get_connection()
    try:
        assert conn.execute("SELECT COUNT(*) FROM events").fetchone()[0] == 1
    finally:
        conn.close()


def test_empty_provider_result_is_successful_empty(db_path, monkeypatch):
    from app.ingestion import service
    from app.ingestion.registry import PROVIDERS

    monkeypatch.setitem(PROVIDERS, "rss", NewsProvider("rss", []))
    summary = asyncio.run(service.ingest(providers=["rss"]))
    row = summary["providers"][0]
    assert row["status"] == "healthy"
    assert row["processing_status"] == "empty"
    assert summary["events_created"] == 0


# ----------------------------------------------------------------------
# Priority 3 — structured observation failure tracking
# ----------------------------------------------------------------------
def test_observation_lifecycle_counts_and_categories(db_path, monkeypatch):
    from app.ingestion import service
    from app.ingestion.registry import PROVIDERS

    observations = [
        _observation("usgs-1"),
        _observation(None, provider_record_id=None),  # missing identifier
        _observation("usgs-bad-coords", latitude=999.0),  # invalid coordinates
        _observation("usgs-1"),  # duplicate re-delivery -> update, not failure
    ]
    monkeypatch.setitem(PROVIDERS, "usgs", StructuredProvider("usgs", observations))

    summary = asyncio.run(service.ingest(providers=["usgs"]))
    row = summary["providers"][0]
    assert row["observations_received"] == 4
    assert row["observations_created"] == 1
    assert row["observations_updated"] == 1
    assert row["observations_rejected"] == 2
    assert row["observations_failed"] == 0
    assert row["processing_status"] == "partial"

    run = _runs()[0]
    details = json.loads(run["details"])
    categories = [f["category"] for f in details["observation_failures"]]
    assert categories == ["missing_identifier", "invalid_coordinates"]
    assert all(f["run_id"] == summary["run_id"] for f in details["observation_failures"])
    assert all(f["provider"] == "usgs" for f in details["observation_failures"])


def test_observation_persistence_failure_isolated_and_degrades_provider(db_path, monkeypatch):
    from app.ingestion import service
    from app.ingestion.registry import PROVIDERS

    monkeypatch.setitem(
        PROVIDERS, "usgs", StructuredProvider("usgs", [_observation("usgs-x")])
    )
    monkeypatch.setitem(
        PROVIDERS, "rss",
        NewsProvider("rss", [_article(PROTEST, "https://x.example/iso-protest")]),
    )
    monkeypatch.setattr(
        service, "_upsert_structured_observation",
        lambda *a, **k: (_ for _ in ()).throw(RuntimeError("constraint exploded")),
    )

    summary = asyncio.run(service.ingest(providers=["usgs", "rss"]))
    rows = {row["provider"]: row for row in summary["providers"]}
    assert rows["usgs"]["observations_failed"] == 1
    assert rows["usgs"]["processing_status"] == "failed"
    assert rows["usgs"]["status"] == "degraded"
    # The other provider's valid work still processed and persisted.
    assert rows["rss"]["events_created"] == 1

    runs = {run["provider_key"]: run for run in _runs()}
    assert runs["usgs"]["status"] == "degraded"
    details = json.loads(runs["usgs"]["details"])
    failure = details["observation_failures"][0]
    assert failure["category"] == "unexpected_failure"
    assert failure["stage"] == "persistence"
    assert failure["observation_id"] == "usgs-x"
    assert "payload" not in failure  # no raw payloads recorded


# ----------------------------------------------------------------------
# Priority 4 — stage-level observability
# ----------------------------------------------------------------------
def test_stage_records_cover_lifecycle_and_correlate_with_run(db_path, monkeypatch):
    from app.ingestion import service
    from app.ingestion.registry import PROVIDERS
    from app.ingestion.stages import STAGE_ORDER

    monkeypatch.setitem(
        PROVIDERS, "rss",
        NewsProvider("rss", [_article(QUAKE, "https://x.example/st-quake")]),
    )
    monkeypatch.setitem(
        PROVIDERS, "usgs", StructuredProvider("usgs", [_observation("usgs-st")])
    )

    summary = asyncio.run(service.ingest(providers=["rss", "usgs"]))
    assert summary["run_id"]
    stages = {entry["stage"]: entry for entry in summary["stages"]}
    for name in STAGE_ORDER:
        assert name in stages, name
        assert stages[name]["duration_ms"] >= 0
        assert stages[name]["status"] in {
            "success", "partial", "failed", "scheduled",
            "not_applicable", "measured_with_normalization",
        }
    assert stages["collection"]["records_received"] == 2
    assert stages["deduplication"]["records_accepted"] == 1
    assert stages["structured_observation_persistence"]["records_accepted"] == 1

    # The same run id and stage snapshot are persisted on the run rows.
    for run in _runs():
        details = json.loads(run["details"])
        assert details["run_id"] == summary["run_id"]
        assert details["stages"] == summary["stages"]
        assert details["processing_status"] in {"success", "empty", "partial"}


def test_stage_tracker_records_failed_stage_with_duration():
    import time as _time

    from app.ingestion.stages import StageTracker

    tracker = StageTracker("run-1", "manual")
    with pytest.raises(ValueError):
        with tracker.measure("classification", processed=3):
            _time.sleep(0.01)
            raise ValueError("boom")
    entry = tracker.snapshot()[0]
    assert entry["stage"] == "classification"
    assert entry["status"] == "failed"
    assert entry["failures"] == 1
    assert entry["duration_ms"] > 0
    assert entry["error_categories"] == {"unexpected_failure": 1}
