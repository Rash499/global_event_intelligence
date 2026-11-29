"""Performance smoke tests over synthetic datasets (Phase 3).

These are regression tripwires, not benchmarks: generous bounds
catch pathological regressions (e.g. an N+1 query appearing in a
listing path) without flaking on shared CI hardware. Datasets are
deterministic (tests/factories.py) and live in the isolated test
database. Measured locally: both endpoints answer in well under a
second at this size; the bound is set far above that.
"""

from __future__ import annotations

import time

from tests.factories import insert_events

EVENT_COUNT = 1500
TIME_BUDGET_SECONDS = 10.0


def test_map_events_scales_to_large_dataset(client, conn):
    insert_events(conn, EVENT_COUNT)

    started = time.perf_counter()
    response = client.get("/api/map/events", params={"days": 7, "limit": 2000})
    elapsed = time.perf_counter() - started

    assert response.status_code == 200
    body = response.json()
    # Correctness first: coverage must account for every stored event,
    # split honestly between coordinate-plotted, country-level and
    # unlocated — country-level events are never silently plotted.
    coverage = body["coverage"]
    assert coverage["returned"] == len(body["items"])
    accounted = (
        coverage["plotted_with_coordinates"]
        + coverage["country_level_only"]
        + coverage["no_location"]
    )
    assert accounted == EVENT_COUNT
    assert coverage["plotted_with_coordinates"] == 1200  # 80% of the fixture
    assert elapsed < TIME_BUDGET_SECONDS, f"map/events took {elapsed:.2f}s"


def test_event_listing_pagination_stays_fast(client, conn):
    insert_events(conn, EVENT_COUNT)

    started = time.perf_counter()
    response = client.get("/api/events", params={"limit": 50})
    elapsed = time.perf_counter() - started

    assert response.status_code == 200
    body = response.json()
    assert body["count"] == 50
    assert body["has_more"] is True
    assert body["next_cursor"]
    assert elapsed < TIME_BUDGET_SECONDS, f"events listing took {elapsed:.2f}s"
