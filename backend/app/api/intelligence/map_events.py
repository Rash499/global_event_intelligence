"""Map Events intelligence API routes."""

from __future__ import annotations

from fastapi import APIRouter
from fastapi import APIRouter, Body, Depends, HTTPException, Query
from ...intelligence.taxonomy import TAXONOMY, TAXONOMY_VERSION, category_label, taxonomy_payload
from ...intelligence.geolocation import COUNTRY_BY_CODE, coordinate_for_country
from datetime import datetime, timedelta, timezone
from ...database.db import get_connection, write_connection
from ..auth import get_optional_user, require_user
from .common import _iso

router = APIRouter(tags=["intelligence"])

MAJOR_SEVERITY_THRESHOLD = 6.5


MAJOR_IMPORTANCE_THRESHOLD = 8


MAJOR_DEFINITION = (
    f"severity >= {MAJOR_SEVERITY_THRESHOLD} (high/critical) or importance >= {MAJOR_IMPORTANCE_THRESHOLD}"
)


@router.get("/map/events")
def map_events(
    days: int = Query(7, ge=1, le=90),
    category: str | None = None,
    categories: str | None = Query(
        None,
        description="Comma-separated taxonomy categories (map layer filter).",
    ),
    country_code: str | None = None,
    min_severity: float | None = Query(None, ge=0, le=10),
    major_only: bool = Query(False),
    limit: int = Query(500, ge=1, le=2000),
    precision: str = Query("all", pattern="^(all|coordinates|country)$"),
    start: str | None = Query(
        None, description="Historical window start (ISO 8601); with `end`, overrides `days`."
    ),
    end: str | None = Query(
        None, description="Historical window end (ISO 8601); with `start`, overrides `days`."
    ),
    north: float | None = Query(
        None, ge=-90, le=90, description="Viewport north latitude; requires south/east/west."
    ),
    south: float | None = Query(
        None, ge=-90, le=90, description="Viewport south latitude; requires north/east/west."
    ),
    east: float | None = Query(
        None, ge=-180, le=180, description="Viewport east longitude; requires north/south/west."
    ),
    west: float | None = Query(
        None, ge=-180, le=180, description="Viewport west longitude; requires north/south/east."
    ),
    user=Depends(get_optional_user),
):
    """Events for the map, with their location precision made explicit.

    A country-level event never carries coordinates in ``items``: putting
    a point on it would fabricate an incident location. Each item carries
    ``location_precision`` so the caller can render it honestly - the UI
    draws smaller, disclosed "country dots" for such events from the
    ``country_shading`` display anchors (never described as incident
    locations) plus region shading and lists. Events without any
    location are excluded from placement and counted in ``coverage``.
    """
    # Historical mode (Phase 5 §8): an explicit start/end window
    # overrides the rolling `days` window so the globe can show the
    # world as it was at a chosen moment. Both must be supplied
    # together and parse as ISO timestamps; anything else is a 422.
    if (start is None) != (end is None):
        raise HTTPException(status_code=422, detail="start and end must be supplied together")
    historical = start is not None
    if historical:
        try:
            start_dt = datetime.fromisoformat(start.replace("Z", "+00:00"))
            end_dt = datetime.fromisoformat(end.replace("Z", "+00:00"))
        except (ValueError, AttributeError):
            raise HTTPException(status_code=422, detail="start/end must be ISO 8601 timestamps")
        if end_dt < start_dt:
            raise HTTPException(status_code=422, detail="end precedes start")
        since = _iso(start_dt)
        until = _iso(end_dt)
    else:
        since = _iso(datetime.now(timezone.utc) - timedelta(days=days))
        until = None
    conditions = [
        "julianday(COALESCE(e.occurred_at, e.event_time, e.created_at)) >= julianday(?)",
    ]
    params: list = [since]
    if historical:
        conditions.append("julianday(COALESCE(e.occurred_at, e.event_time, e.created_at)) <= julianday(?)")
        params.append(until)
    if category:
        conditions.append("e.category = ?")
        params.append(category)
    selected_categories: list[str] = []
    if categories is not None:
        selected_categories = [part.strip() for part in categories.split(",") if part.strip()]
        unknown = [key for key in selected_categories if key not in TAXONOMY]
        if unknown:
            raise HTTPException(
                status_code=422,
                detail=f"Unknown categories: {', '.join(sorted(set(unknown)))}",
            )
        if selected_categories:
            placeholders = ", ".join("?" for _ in selected_categories)
            conditions.append(f"e.category IN ({placeholders})")
            params.extend(selected_categories)
        elif categories is not None:
            # The parameter was supplied but names no layer (every layer
            # toggled off): an explicit empty selection, not "no filter".
            conditions.append("1 = 0")
    if country_code:
        conditions.append("e.country_code = ?")
        params.append(country_code.upper())
    if min_severity is not None:
        conditions.append("e.severity >= ?")
        params.append(min_severity)
    if major_only:
        conditions.append("(COALESCE(e.severity, 0) >= ? OR COALESCE(e.importance, 0) >= ?)")
        params.extend([MAJOR_SEVERITY_THRESHOLD, MAJOR_IMPORTANCE_THRESHOLD])
    if precision == "coordinates":
        conditions.append("e.latitude IS NOT NULL AND e.longitude IS NOT NULL")
        conditions.append(
            "e.location_precision IN ('exact','city','admin_region','region','locality','approximate')"
        )
    elif precision == "country":
        conditions.append("e.location_precision = 'country'")

    # Viewport bounds (frontend performance Phase 1): all four or none.
    # Applied ONLY to the items query: country_shading aggregates are
    # country-precision events with no coordinates, so bounding them by
    # lat/lng would silently erase country bubbles from the map.
    bounds = None
    bounds_where = ""
    bounds_params: list = []
    bound_values = [north, south, east, west]
    if any(value is not None for value in bound_values):
        if not all(value is not None for value in bound_values):
            raise HTTPException(
                status_code=422,
                detail="Viewport bounds require north, south, east and west together",
            )
        if north <= south:
            raise HTTPException(status_code=422, detail="north must be greater than south")
        bounds = {"north": north, "south": south, "east": east, "west": west}
        bounds_where = (
            " AND e.latitude IS NOT NULL AND e.longitude IS NOT NULL AND e.latitude BETWEEN ? AND ?"
        )
        bounds_params.extend([south, north])
        if west <= east:
            bounds_where += " AND e.longitude BETWEEN ? AND ?"
            bounds_params.extend([west, east])
        else:
            # Antimeridian-crossing viewport (e.g. west=170, east=-170).
            bounds_where += " AND (e.longitude >= ? OR e.longitude <= ?)"
            bounds_params.extend([west, east])

    where = " AND ".join(conditions)
    conn = get_connection()
    try:
        rows = [
            dict(row)
            for row in conn.execute(
                f"""
                SELECT e.id, e.title, e.category, e.subcategory, e.country,
                       e.country_code, e.latitude, e.longitude, e.location_precision,
                       e.location_text, e.severity, e.severity_label, e.confidence,
                       e.priority_score, e.priority_label, e.event_state, e.importance,
                       e.occurred_at, e.corroboration_level, e.independent_source_count,
                       e.is_structured_observation
                FROM events e
                WHERE {where}{bounds_where}
                ORDER BY COALESCE(e.priority_score, 0) DESC,
                         COALESCE(e.severity, 0) DESC,
                         e.id DESC
                LIMIT ?
                """,
                (*params, *bounds_params, limit),
            ).fetchall()
        ]
        # Coverage figures for the same window/filters, so the map legend can
        # say how many events it is *not* showing.
        base_where = " AND ".join(conditions)
        plotted = conn.execute(
            f"""
            SELECT COUNT(*) FROM events e WHERE {base_where}
              AND e.latitude IS NOT NULL AND e.longitude IS NOT NULL
              AND e.location_precision IN ('exact','city','admin_region','region','locality','approximate')
            """,
            params,
        ).fetchone()[0]
        country_only = conn.execute(
            f"SELECT COUNT(*) FROM events e WHERE {base_where} AND e.location_precision = 'country'",
            params,
        ).fetchone()[0]
        no_location = conn.execute(
            f"""
            SELECT COUNT(*) FROM events e WHERE {base_where}
              AND (e.location_precision IS NULL OR e.location_precision = 'unknown')
            """,
            params,
        ).fetchone()[0]

        # Country-level events are grouped per country so the UI can shade a
        # region instead of inventing a point.
        country_rows = [
            dict(row)
            for row in conn.execute(
                f"""
                SELECT e.country_code, e.country, COUNT(*) AS events,
                       MAX(e.severity) AS max_severity,
                       SUM(CASE WHEN e.severity >= 6.5 THEN 1 ELSE 0 END) AS high_severity
                FROM events e
                WHERE {base_where} AND e.country_code IS NOT NULL
                  AND e.location_precision = 'country'
                GROUP BY e.country_code
                """,
                params,
            ).fetchall()
        ]
        # Display anchor for each aggregate (country centroid from the local
        # registry). This is explicitly a *display anchor for an aggregate*,
        # never an event coordinate: `is_country_aggregate` tells the UI to
        # render it as a country bubble labelled with its event count, not
        # as an incident pin. Individual country-level events keep
        # latitude/longitude = None everywhere.
        for row in country_rows:
            anchor = coordinate_for_country(row.get("country_code"))
            row["latitude"] = anchor[0] if anchor else None
            row["longitude"] = anchor[1] if anchor else None
            row["is_country_aggregate"] = True

        # Per-category freshness for the map's layer panel. Computed over the
        # same window/scope but *without* the category and precision filters,
        # so a layer the user turned off still reports how fresh its data is
        # instead of pretending to be empty. Counts are stored events only.
        fresh_conditions = [
            "julianday(COALESCE(e.occurred_at, e.event_time, e.created_at)) >= julianday(?)",
        ]
        fresh_params: list = [since]
        if historical:
            fresh_conditions.append(
                "julianday(COALESCE(e.occurred_at, e.event_time, e.created_at)) <= julianday(?)"
            )
            fresh_params.append(until)
        if country_code:
            fresh_conditions.append("e.country_code = ?")
            fresh_params.append(country_code.upper())
        if min_severity is not None:
            fresh_conditions.append("e.severity >= ?")
            fresh_params.append(min_severity)
        if major_only:
            fresh_conditions.append("(COALESCE(e.severity, 0) >= ? OR COALESCE(e.importance, 0) >= ?)")
            fresh_params.extend([MAJOR_SEVERITY_THRESHOLD, MAJOR_IMPORTANCE_THRESHOLD])
        fresh_where = " AND ".join(fresh_conditions)
        category_freshness = [
            dict(row)
            for row in conn.execute(
                f"""
                SELECT e.category AS category, COUNT(*) AS events,
                       MAX(e.severity) AS max_severity,
                       MAX(COALESCE(e.last_seen_at, e.updated_at, e.occurred_at,
                                    e.event_time, e.created_at)) AS latest_event_at
                FROM events e
                WHERE {fresh_where} AND e.category IS NOT NULL
                GROUP BY e.category
                """,
                fresh_params,
            ).fetchall()
        ]
        latest_event_at = conn.execute(
            f"""
            SELECT MAX(COALESCE(e.last_seen_at, e.updated_at, e.occurred_at,
                                e.event_time, e.created_at))
            FROM events e WHERE {fresh_where}
            """,
            fresh_params,
        ).fetchone()[0]
        try:
            latest_ingestion_at = conn.execute(
                "SELECT MAX(finished_at) FROM collection_runs WHERE status IN ('healthy','degraded')"
            ).fetchone()[0]
        except Exception:  # noqa: BLE001 - freshness is advisory, never fatal
            latest_ingestion_at = None
    finally:
        conn.close()

    return {
        "generated_at": _iso(datetime.now(timezone.utc)),
        "window_days": days,
        "historical_window": {"start": since, "end": until} if historical else None,
        "major_only": major_only,
        "major_definition": MAJOR_DEFINITION if major_only else None,
        "precision_mode": precision,
        "bounds": bounds,
        "categories": selected_categories,
        "items": rows,
        "country_shading": country_rows,
        "freshness": {
            "latest_event_at": latest_event_at,
            "latest_ingestion_at": latest_ingestion_at,
            "category_freshness": category_freshness,
            "note": (
                "Freshness describes stored data in this window only; a quiet "
                "layer means little was collected, not that nothing happened."
            ),
        },
        "coverage": {
            "returned": len(rows),
            "plotted_with_coordinates": plotted,
            "country_level_only": country_only,
            "no_location": no_location,
        },
        "legend": {
            "severity_bands": [
                {"label": "critical", "min": 8.5, "colour": "#ff5d7a"},
                {"label": "high", "min": 6.5, "colour": "#ff9f43"},
                {"label": "moderate", "min": 4.5, "colour": "#ffd166"},
                {"label": "low", "min": 2.5, "colour": "#36b8ff"},
                {"label": "minimal", "min": 0, "colour": "#7d93a8"},
            ],
            "note": (
                "Pins use coordinates reported by the source or resolved by the "
                "geocoder. Country-level events are shaded by country and shown "
                "as smaller country dots at a display anchor; a country dot is "
                "not an incident location."
            ),
        },
    }
