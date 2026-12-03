"""Platform APIs for Phases 5, 6, 7, 11 and 14.

- Phase 5 (GEOINT): RFC 7946 GeoJSON exports of events and
  situation extents — coordinates are only as precise as the stored
  `location_precision`, which travels with every feature.
- Phase 6: country impact indicators (reported, not modelled).
- Phase 7: early-warning findings over observed reporting change.
- Phase 11: unified graph exploration over existing tables.
- Phase 14: ingestion stage timing aggregates from collection runs.
"""

from __future__ import annotations

import json
from collections import defaultdict

from fastapi import APIRouter, HTTPException, Query

from ..database.db import get_connection
from ..intelligence import insights

router = APIRouter(prefix="/api", tags=["platform"])


@router.get("/geoint/events.geojson")
def events_geojson(days: int = Query(default=7, ge=1, le=90), limit: int = Query(default=1000, ge=1, le=5000)):
    conn = get_connection()
    try:
        rows = conn.execute(
            """
            SELECT id, title, category, country_code, latitude, longitude,
                   location_precision, severity, importance,
                   COALESCE(occurred_at, event_time) AS occurred_at
            FROM events
            WHERE latitude IS NOT NULL AND longitude IS NOT NULL
              AND COALESCE(occurred_at, event_time, first_seen_at, created_at)
                  >= datetime('now', ?)
            ORDER BY severity DESC LIMIT ?
            """,
            (f"-{days} days", limit),
        ).fetchall()
    finally:
        conn.close()
    return {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "id": row["id"],
                "geometry": {"type": "Point", "coordinates": [row["longitude"], row["latitude"]]},
                "properties": {
                    "title": row["title"], "category": row["category"],
                    "country_code": row["country_code"],
                    "location_precision": row["location_precision"] or "unknown",
                    "severity": row["severity"], "importance": row["importance"],
                    "occurred_at": row["occurred_at"],
                },
            }
            for row in rows
        ],
    }


@router.get("/geoint/situations.geojson")
def situations_geojson():
    conn = get_connection()
    try:
        from ..intelligence.situations import list_situations, situation_detail

        listing = list_situations(conn, limit=200)
        features = []
        for item in listing["items"]:
            detail = situation_detail(conn, item["id"])
            bbox = (detail or {}).get("geographic_extent", {}).get("bbox")
            if not bbox:
                continue
            ring = [
                [bbox["min_lng"], bbox["min_lat"]], [bbox["max_lng"], bbox["min_lat"]],
                [bbox["max_lng"], bbox["max_lat"]], [bbox["min_lng"], bbox["max_lat"]],
                [bbox["min_lng"], bbox["min_lat"]],
            ]
            features.append({
                "type": "Feature",
                "id": item["id"],
                "geometry": {"type": "Polygon", "coordinates": [ring]},
                "properties": {
                    "title": item["title"], "status": item["status"],
                    "severity": item["severity"], "event_count": item["event_count"],
                    "country_codes": item["country_codes"],
                    "note": "Bounding box of located member events, not an affected-area boundary.",
                },
            })
    finally:
        conn.close()
    return {"type": "FeatureCollection", "features": features}


@router.get("/early-warning")
def early_warning(days: int = Query(default=7, ge=1, le=30)):
    conn = get_connection()
    try:
        return insights.early_warning(conn, days=days)
    finally:
        conn.close()


@router.get("/impact/countries/{country_code}")
def impact(country_code: str, days: int = Query(default=30, ge=1, le=365)):
    conn = get_connection()
    try:
        return insights.country_impact(conn, country_code, days=days)
    finally:
        conn.close()


@router.get("/graph/explore")
def graph_explore(item_type: str, item_id: int, depth: int = Query(default=1, ge=1, le=2)):
    conn = get_connection()
    try:
        try:
            return insights.explore_graph(conn, item_type, item_id, depth=depth)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except LookupError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
    finally:
        conn.close()


@router.get("/system/pipeline-stages")
def pipeline_stages(limit: int = Query(default=50, ge=1, le=500)):
    """Per-stage ingestion timing from recent collection runs
    (Phase 14). Stage durations are recorded per run in
    `collection_runs.details.stages_ms`; this aggregates them so
    slow stages are visible before they become incidents."""
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT provider_key, duration_ms, details FROM collection_runs "
            "ORDER BY started_at DESC LIMIT ?",
            (limit,),
        ).fetchall()
    finally:
        conn.close()
    stages: dict[str, list[float]] = defaultdict(list)
    providers: dict[str, list[float]] = defaultdict(list)
    for row in rows:
        if row["duration_ms"] is not None:
            providers[row["provider_key"]].append(row["duration_ms"])
        try:
            details = json.loads(row["details"] or "{}")
        except (TypeError, ValueError):
            continue
        for stage, ms in (details.get("stages_ms") or {}).items():
            if isinstance(ms, (int, float)):
                stages[stage].append(ms)

    def summarise(values: list[float]) -> dict:
        ordered = sorted(values)
        return {
            "runs": len(ordered),
            "median_ms": round(ordered[len(ordered) // 2], 2) if ordered else None,
            "max_ms": round(ordered[-1], 2) if ordered else None,
        }

    return {
        "runs_considered": len(rows),
        "stages": {name: summarise(values) for name, values in sorted(stages.items())},
        "providers": {name: summarise(values) for name, values in sorted(providers.items())},
    }
