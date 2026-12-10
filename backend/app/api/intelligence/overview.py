"""Overview intelligence API routes."""

from __future__ import annotations

from fastapi import APIRouter
from ...intelligence.geolocation import COUNTRY_BY_CODE, coordinate_for_country
from fastapi import APIRouter, Body, Depends, HTTPException, Query
from ...intelligence.taxonomy import TAXONOMY, TAXONOMY_VERSION, category_label, taxonomy_payload
from datetime import datetime, timedelta, timezone
from ...database.db import get_connection, write_connection
from ..auth import get_optional_user, require_user
from .common import _iso

router = APIRouter(tags=["intelligence"])
dashboard_router = APIRouter(tags=["intelligence"])


@dashboard_router.get("/dashboard/overview")
def dashboard_overview(hours: int = Query(24, ge=1, le=168)):
    """One query set that powers the overview dashboard.

    Everything here is counted from the database; nothing is estimated or
    hardcoded. Freshness fields let the UI show how old the picture is.
    """
    from ...intelligence.digest_cache import read_snapshot, write_snapshot

    cache_key = f"dashboard-overview:{hours}"
    cached = read_snapshot(cache_key)
    if cached is not None:
        return cached
    now = datetime.now(timezone.utc)
    window_start = _iso(now - timedelta(hours=hours))
    day_start = _iso(now - timedelta(hours=24))

    conn = get_connection()
    try:

        def scalar(sql: str, params=()):
            return conn.execute(sql, params).fetchone()[0]

        totals = {
            "events": scalar("SELECT COUNT(*) FROM events"),
            "active_events": scalar(
                "SELECT COUNT(*) FROM events WHERE event_state NOT IN ('resolved','archived')"
            ),
            "critical_events": scalar("SELECT COUNT(*) FROM events WHERE severity >= 8.5"),
            "high_events": scalar("SELECT COUNT(*) FROM events WHERE severity >= 6.5"),
            "developing_events": scalar(
                "SELECT COUNT(*) FROM events WHERE event_state IN ('developing','escalating')"
            ),
            "countries_affected": scalar(
                "SELECT COUNT(DISTINCT country_code) FROM events WHERE country_code IS NOT NULL"
            ),
            "events_24h": scalar(
                "SELECT COUNT(*) FROM events WHERE julianday(COALESCE(occurred_at,event_time,created_at)) >= julianday(?)",
                (day_start,),
            ),
            "high_confidence_events": scalar("SELECT COUNT(*) FROM events WHERE confidence >= 0.75"),
            "active_alerts": scalar("SELECT COUNT(*) FROM alerts WHERE status = 'new'"),
            "articles": scalar("SELECT COUNT(*) FROM articles"),
            "last_event_at": scalar("SELECT MAX(COALESCE(last_seen_at, updated_at)) FROM events"),
            "latest_ingestion": scalar(
                "SELECT MAX(finished_at) FROM collection_runs WHERE status IN ('healthy','degraded')"
            ),
        }

        severity_distribution = [
            {"label": "critical", "count": scalar("SELECT COUNT(*) FROM events WHERE severity >= 8.5")},
            {
                "label": "high",
                "count": scalar("SELECT COUNT(*) FROM events WHERE severity >= 6.5 AND severity < 8.5"),
            },
            {
                "label": "moderate",
                "count": scalar("SELECT COUNT(*) FROM events WHERE severity >= 4.5 AND severity < 6.5"),
            },
            {
                "label": "low",
                "count": scalar("SELECT COUNT(*) FROM events WHERE severity >= 2.5 AND severity < 4.5"),
            },
            {
                "label": "minimal",
                "count": scalar("SELECT COUNT(*) FROM events WHERE severity IS NOT NULL AND severity < 2.5"),
            },
            {"label": "unknown", "count": scalar("SELECT COUNT(*) FROM events WHERE severity IS NULL")},
        ]

        categories = [
            dict(row)
            for row in conn.execute(
                """
                SELECT category, COUNT(*) AS count,
                       SUM(CASE WHEN severity >= 8.5 THEN 1 ELSE 0 END) AS critical,
                       ROUND(AVG(severity), 2) AS average_severity
                FROM events
                WHERE category IS NOT NULL
                GROUP BY category
                ORDER BY count DESC
                """
            ).fetchall()
        ]

        countries = [
            dict(row)
            for row in conn.execute(
                """
                SELECT country, country_code, COUNT(*) AS event_count,
                       MAX(severity) AS max_severity,
                       ROUND(AVG(confidence), 2) AS average_confidence,
                       SUM(CASE WHEN event_state IN ('developing','escalating') THEN 1 ELSE 0 END) AS developing
                FROM events
                WHERE country_code IS NOT NULL
                GROUP BY country_code
                ORDER BY event_count DESC
                LIMIT 12
                """
            ).fetchall()
        ]

        activity = [
            dict(row)
            for row in conn.execute(
                """
                SELECT substr(COALESCE(occurred_at, event_time, created_at), 1, 13) AS hour,
                       COUNT(*) AS events,
                       SUM(CASE WHEN severity >= 6.5 THEN 1 ELSE 0 END) AS high_severity
                FROM events
                WHERE julianday(COALESCE(occurred_at, event_time, created_at)) >= julianday(?)
                GROUP BY hour
                ORDER BY hour ASC
                """,
                (window_start,),
            ).fetchall()
        ]

        states = [
            dict(row)
            for row in conn.execute(
                "SELECT event_state AS state, COUNT(*) AS count FROM events GROUP BY event_state"
            ).fetchall()
        ]

        source_mix = [
            dict(row)
            for row in conn.execute(
                """
                SELECT provider, COUNT(*) AS articles,
                       COUNT(DISTINCT publisher_domain) AS publishers
                FROM articles
                WHERE provider IS NOT NULL
                GROUP BY provider
                ORDER BY articles DESC
                """
            ).fetchall()
        ]

        important = [
            dict(row)
            for row in conn.execute(
                """
                SELECT id, title, category, subcategory, country, country_code,
                       latitude, longitude, location_precision, severity, severity_label,
                       confidence, priority_score, priority_label, event_state,
                       occurred_at, corroboration_level, independent_source_count
                FROM events
                WHERE julianday(COALESCE(occurred_at, event_time, created_at)) >= julianday(?)
                  AND severity IS NOT NULL
                ORDER BY COALESCE(priority_score, 0) DESC, severity DESC
                LIMIT 10
                """,
                (window_start,),
            ).fetchall()
        ]

        recent_feed = [
            dict(row)
            for row in conn.execute(
                """
                SELECT id, title, category, subcategory, country, country_code,
                       latitude, longitude, location_precision, severity, severity_label,
                       confidence, event_state, occurred_at, priority_score
                FROM events
                ORDER BY COALESCE(occurred_at, event_time, created_at) DESC, id DESC
                LIMIT 25
                """
            ).fetchall()
        ]

        coverage = {
            "events_with_coordinates": scalar(
                "SELECT COUNT(*) FROM events WHERE latitude IS NOT NULL AND longitude IS NOT NULL"
            ),
            "events_country_only": scalar("SELECT COUNT(*) FROM events WHERE location_precision = 'country'"),
            "events_unknown_location": scalar(
                "SELECT COUNT(*) FROM events WHERE location_precision = 'unknown' OR location_precision IS NULL"
            ),
            "earliest_event_at": scalar(
                "SELECT MIN(COALESCE(occurred_at, event_time, created_at)) FROM events"
            ),
            "latest_event_at": totals["last_event_at"],
        }
    finally:
        conn.close()

    from ...ingestion.registry import provider_status_summary

    response = {
        "generated_at": _iso(now),
        "window_hours": hours,
        "taxonomy_version": TAXONOMY_VERSION,
        "totals": totals,
        "severity_distribution": severity_distribution,
        "categories": categories,
        "countries": countries,
        "activity": activity,
        "event_states": states,
        "source_mix": source_mix,
        "important_events": important,
        "recent_events": recent_feed,
        "coverage": coverage,
        "providers": provider_status_summary(),
        "freshness": {
            "latest_ingestion": totals["latest_ingestion"],
            "latest_event": totals["last_event_at"],
        },
    }
    response["cache_age_seconds"] = 0
    write_snapshot(cache_key, response, generated_at=now)
    return response


@router.get("/intelligence-gaps")
def intelligence_gaps(window_days: int = Query(7, ge=1, le=30)):
    """Summarize provider and taxonomy coverage gaps without inferring calm."""
    from ...ingestion.registry import provider_health_payload

    since = _iso(datetime.now(timezone.utc) - timedelta(days=window_days))
    provider_items = provider_health_payload()
    conn = get_connection()
    try:
        observed = {
            row["category"]
            for row in conn.execute(
                "SELECT DISTINCT category FROM events WHERE category IS NOT NULL AND julianday(COALESCE(occurred_at,event_time,created_at)) >= julianday(?)",
                (since,),
            ).fetchall()
        }
        categories = sorted(TAXONOMY.keys()) if isinstance(TAXONOMY, dict) else []
        category_gaps = [category for category in categories if category not in observed]
        location = conn.execute(
            "SELECT COUNT(*) AS total,SUM(CASE WHEN latitude IS NULL OR longitude IS NULL THEN 1 ELSE 0 END) AS unlocated FROM events WHERE julianday(COALESCE(occurred_at,event_time,created_at)) >= julianday(?)",
            (since,),
        ).fetchone()
    finally:
        conn.close()
    unavailable = [
        item
        for item in provider_items
        if item.get("freshness_status") in {"error", "no_data", "stale", "very_stale", "disabled"}
    ]
    silent_zero = [item["provider"] for item in provider_items if item.get("silent_zero")]
    gaps = [
        {
            "type": "provider",
            "provider": item["provider"],
            "status": item.get("freshness_status"),
            "detail": item.get("notes") or item.get("last_error") or "Provider has no recent data.",
        }
        for item in unavailable
    ]
    gaps.extend(
        {
            "type": "category",
            "category": category,
            "detail": "No events in this taxonomy category were stored in the selected window.",
        }
        for category in category_gaps
    )
    gaps.extend(
        {
            "type": "silent_zero",
            "provider": key,
            "detail": "Three or more consecutive successful runs returned zero records.",
        }
        for key in silent_zero
    )
    return {
        "generated_at": _iso(datetime.now(timezone.utc)),
        "window_days": window_days,
        "gaps": gaps,
        "count": len(gaps),
        "providers": provider_items,
        "categories": {"observed": sorted(observed), "no_events": category_gaps},
        "location_coverage": {
            "events": location["total"] or 0,
            "without_coordinates": location["unlocated"] or 0,
        },
        "caveat": "A reporting gap is unknown coverage, not evidence that there is no event or that conditions are calm.",
    }


@router.get("/providers")
def providers(history: bool = False):
    from ...ingestion.registry import provider_health_payload

    items = provider_health_payload(include_history=history)
    summary: dict[str, int] = {}
    for item in items:
        summary[item["status"]] = summary.get(item["status"], 0) + 1
    return {"items": items, "by_status": summary, "count": len(items)}


@router.get("/providers/history")
def provider_history(
    provider: str | None = None,
    limit: int = Query(50, ge=1, le=200),
):
    from ...ingestion.registry import collection_history

    return {"items": collection_history(provider_key=provider, limit=limit)}


@router.get("/taxonomy")
def taxonomy():
    return taxonomy_payload()


@router.get("/search")
def unified_search(
    q: str = Query(..., min_length=2, max_length=120),
    limit: int = Query(20, ge=1, le=50),
    user=Depends(get_optional_user),
):
    """Search events, entities and countries with one query."""
    like = f"%{q}%"
    conn = get_connection()
    try:
        events = [
            dict(row)
            for row in conn.execute(
                """
                SELECT id, title, category, country_code, severity, confidence,
                       COALESCE(occurred_at, event_time) AS occurred_at
                FROM events
                WHERE title LIKE ? OR summary LIKE ?
                ORDER BY COALESCE(priority_score, 0) DESC, COALESCE(occurred_at, event_time) DESC
                LIMIT ?
                """,
                (like, like, limit),
            ).fetchall()
        ]
        entities = [
            dict(row)
            for row in conn.execute(
                """
                SELECT id, name, entity_type, country_code, mention_count
                FROM entities
                WHERE name LIKE ? OR normalized_name LIKE ?
                ORDER BY mention_count DESC
                LIMIT ?
                """,
                (like, like, limit),
            ).fetchall()
        ]
        countries = [
            {"country_code": entry["code"], "country": entry["name"]}
            for entry in COUNTRY_BY_CODE.values()
            if q.lower() in entry["name"].lower() or q.upper() == entry["code"]
        ][:limit]
        articles = [
            dict(row)
            for row in conn.execute(
                """
                SELECT id, title, url, publisher, published_at
                FROM articles
                WHERE title LIKE ?
                ORDER BY COALESCE(published_at, first_seen_at) DESC
                LIMIT ?
                """,
                (like, limit),
            ).fetchall()
        ]
    finally:
        conn.close()

    return {
        "query": q,
        "events": events,
        "entities": entities,
        "countries": countries,
        "articles": articles,
        "total": len(events) + len(entities) + len(countries) + len(articles),
    }
