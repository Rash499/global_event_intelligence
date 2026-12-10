"""Intelligence aggregation API.

Serves the data the workspace needs, computed from stored records only:

* ``/api/dashboard/overview``      live operational picture
* ``/api/providers``               provider health + ingestion history
* ``/api/taxonomy``                the versioned taxonomy
* ``/api/search``                  unified search across events/entities/countries
* ``/api/countries/{code}/risk``   explainable country indicators
* ``/api/anomalies``               emerging-event detection
* ``/api/entities``                entity intelligence
* ``/api/alerts``                  alert centre
* ``/api/reports``                 report generation/export
"""

from __future__ import annotations

import base64
import json
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Body, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from ..config import settings
from ..database.db import get_connection, write_connection
from ..intelligence.taxonomy import (
    TAXONOMY,
    TAXONOMY_VERSION,
    category_label,
    taxonomy_payload,
)
from ..intelligence.geolocation import COUNTRY_BY_CODE, coordinate_for_country
from ..intelligence.country_risk import calculate_country_risk
from .auth import get_optional_user, require_user

router = APIRouter(prefix="/api", tags=["intelligence"])


def _iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).isoformat()


# ----------------------------------------------------------------------
# Dashboard
# ----------------------------------------------------------------------
@router.get("/dashboard/overview")
def dashboard_overview(hours: int = Query(24, ge=1, le=168)):
    """One query set that powers the overview dashboard.

    Everything here is counted from the database; nothing is estimated or
    hardcoded. Freshness fields let the UI show how old the picture is.
    """
    from ..intelligence.digest_cache import read_snapshot, write_snapshot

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
            "high_confidence_events": scalar(
                "SELECT COUNT(*) FROM events WHERE confidence >= 0.75"
            ),
            "active_alerts": scalar("SELECT COUNT(*) FROM alerts WHERE status = 'new'"),
            "articles": scalar("SELECT COUNT(*) FROM articles"),
            "last_event_at": scalar(
                "SELECT MAX(COALESCE(last_seen_at, updated_at)) FROM events"
            ),
            "latest_ingestion": scalar(
                "SELECT MAX(finished_at) FROM collection_runs WHERE status IN ('healthy','degraded')"
            ),
        }

        severity_distribution = [
            {"label": "critical", "count": scalar("SELECT COUNT(*) FROM events WHERE severity >= 8.5")},
            {"label": "high", "count": scalar("SELECT COUNT(*) FROM events WHERE severity >= 6.5 AND severity < 8.5")},
            {"label": "moderate", "count": scalar("SELECT COUNT(*) FROM events WHERE severity >= 4.5 AND severity < 6.5")},
            {"label": "low", "count": scalar("SELECT COUNT(*) FROM events WHERE severity >= 2.5 AND severity < 4.5")},
            {"label": "minimal", "count": scalar("SELECT COUNT(*) FROM events WHERE severity IS NOT NULL AND severity < 2.5")},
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
            "events_country_only": scalar(
                "SELECT COUNT(*) FROM events WHERE location_precision = 'country'"
            ),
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

    from ..ingestion.registry import provider_status_summary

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


# ----------------------------------------------------------------------
# Providers
# ----------------------------------------------------------------------
@router.get("/intelligence-gaps")
def intelligence_gaps(window_days: int = Query(7, ge=1, le=30)):
    """Summarize provider and taxonomy coverage gaps without inferring calm."""
    from ..ingestion.registry import provider_health_payload
    since = _iso(datetime.now(timezone.utc) - timedelta(days=window_days))
    provider_items = provider_health_payload()
    conn = get_connection()
    try:
        observed = {row["category"] for row in conn.execute("SELECT DISTINCT category FROM events WHERE category IS NOT NULL AND julianday(COALESCE(occurred_at,event_time,created_at)) >= julianday(?)", (since,)).fetchall()}
        categories = sorted(TAXONOMY.keys()) if isinstance(TAXONOMY, dict) else []
        category_gaps = [category for category in categories if category not in observed]
        location = conn.execute("SELECT COUNT(*) AS total,SUM(CASE WHEN latitude IS NULL OR longitude IS NULL THEN 1 ELSE 0 END) AS unlocated FROM events WHERE julianday(COALESCE(occurred_at,event_time,created_at)) >= julianday(?)", (since,)).fetchone()
    finally:
        conn.close()
    unavailable = [item for item in provider_items if item.get("freshness_status") in {"error", "no_data", "stale", "very_stale", "disabled"}]
    silent_zero = [item["provider"] for item in provider_items if item.get("silent_zero")]
    gaps = [{"type":"provider", "provider":item["provider"], "status":item.get("freshness_status"), "detail":item.get("notes") or item.get("last_error") or "Provider has no recent data."} for item in unavailable]
    gaps.extend({"type":"category", "category":category, "detail":"No events in this taxonomy category were stored in the selected window."} for category in category_gaps)
    gaps.extend({"type":"silent_zero", "provider":key, "detail":"Three or more consecutive successful runs returned zero records."} for key in silent_zero)
    return {"generated_at":_iso(datetime.now(timezone.utc)), "window_days":window_days, "gaps":gaps, "count":len(gaps), "providers":provider_items, "categories": {"observed":sorted(observed), "no_events":category_gaps}, "location_coverage":{"events":location["total"] or 0,"without_coordinates":location["unlocated"] or 0}, "caveat":"A reporting gap is unknown coverage, not evidence that there is no event or that conditions are calm."}


@router.get("/providers")
def providers(history: bool = False):
    from ..ingestion.registry import provider_health_payload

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
    from ..ingestion.registry import collection_history

    return {"items": collection_history(provider_key=provider, limit=limit)}


@router.get("/taxonomy")
def taxonomy():
    return taxonomy_payload()


# ----------------------------------------------------------------------
# Unified search
# ----------------------------------------------------------------------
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


# ----------------------------------------------------------------------
# Country intelligence
# ----------------------------------------------------------------------
COUNTRY_DIMENSIONS = {
    "conflict_security": ("armed_conflict", "terrorism_extremism"),
    "political_instability": ("political_development", "protest_unrest"),
    "civil_unrest": ("protest_unrest",),
    "natural_disasters": ("natural_disaster",),
    "public_health": ("public_health",),
    "humanitarian": ("humanitarian",),
    "economic": ("economic_financial",),
    "energy_infrastructure": ("energy_infrastructure", "transportation"),
    "environment": ("environmental", "severe_weather"),
}


@router.get("/countries/{country_code}/risk")
def country_risk(
    country_code: str,
    days: int = Query(30, ge=1, le=365),
):
    """Return a transparent composite indicator with component coverage notes.

    The score is descriptive over ingested records, not a forecast. The response
    retains the underlying indicators and a warning whenever input coverage is
    missing or sparse.
    """
    code = country_code.upper()
    if code not in COUNTRY_BY_CODE:
        raise HTTPException(status_code=404, detail="Unknown country code")
    from ..intelligence.digest_cache import read_snapshot, write_snapshot
    cache_key = f"country-risk:{code}:{days}"
    cached = read_snapshot(cache_key)
    if cached is not None:
        return cached

    since = _iso(datetime.now(timezone.utc) - timedelta(days=days))
    conn = get_connection()
    try:
        rows = [
            dict(row)
            for row in conn.execute(
                """
                SELECT id, title, category, subcategory, severity, severity_label,
                       confidence, event_state, occurred_at, priority_score, provider_keys,
                       data_sources
                FROM events
                WHERE country_code = ?
                  AND julianday(COALESCE(occurred_at, event_time, created_at)) >= julianday(?)
                ORDER BY COALESCE(occurred_at, event_time) DESC
                """,
                (code, since),
            ).fetchall()
        ]
        article_count = conn.execute(
            """
            SELECT COUNT(*) FROM articles a
            JOIN event_articles ea ON ea.article_id = a.id
            JOIN events e ON e.id = ea.event_id
            WHERE e.country_code = ?
              AND julianday(COALESCE(e.occurred_at, e.event_time, e.created_at)) >= julianday(?)
            """,
            (code, since),
        ).fetchone()[0]
        publisher_count = conn.execute(
            """
            SELECT COUNT(DISTINCT a.publisher_domain) FROM articles a
            JOIN event_articles ea ON ea.article_id = a.id
            JOIN events e ON e.id = ea.event_id
            WHERE e.country_code = ?
            """,
            (code,),
        ).fetchone()[0]

        # Movement: fixed 24h / 7d windows against the immediately preceding
        # equal windows, independent of the selected period, so "rising" and
        # "falling" always mean the same comparison. Counts of stored events
        # only - a fall can mean less reporting, not a calmer country.
        now_dt = datetime.now(timezone.utc)

        def count_between(start_iso: str, end_iso: str | None = None) -> int:
            sql = (
                "SELECT COUNT(*) FROM events WHERE country_code = ? "
                "AND julianday(COALESCE(occurred_at, event_time, created_at)) >= julianday(?)"
            )
            window_params: list = [code, start_iso]
            if end_iso is not None:
                sql += (
                    " AND julianday(COALESCE(occurred_at, event_time, created_at)) < julianday(?)"
                )
                window_params.append(end_iso)
            return conn.execute(sql, window_params).fetchone()[0]

        movement = {
            "events_24h": count_between(_iso(now_dt - timedelta(hours=24))),
            "events_previous_24h": count_between(
                _iso(now_dt - timedelta(hours=48)), _iso(now_dt - timedelta(hours=24))
            ),
            "events_7d": count_between(_iso(now_dt - timedelta(days=7))),
            "events_previous_7d": count_between(
                _iso(now_dt - timedelta(days=14)), _iso(now_dt - timedelta(days=7))
            ),
        }

        # Seven-day daily activity by taxonomy category. The frontend groups
        # categories into map layers for the lane display; the API stays at
        # category granularity so no grouping decision is baked in twice.
        timeline_rows = [
            dict(row)
            for row in conn.execute(
                """
                SELECT substr(COALESCE(occurred_at, event_time, created_at), 1, 10) AS day,
                       category, COUNT(*) AS events, MAX(severity) AS max_severity
                FROM events
                WHERE country_code = ?
                  AND julianday(COALESCE(occurred_at, event_time, created_at)) >= julianday(?)
                GROUP BY day, category
                """,
                (code, _iso(now_dt - timedelta(days=7))),
            ).fetchall()
        ]
    finally:
        conn.close()

    country_score = calculate_country_risk(code, rows, article_count, publisher_count)
    by_day: dict[str, dict] = {}
    for row in timeline_rows:
        day = by_day.setdefault(
            row["day"], {"date": row["day"], "total": 0, "max_severity": None, "by_category": {}}
        )
        day["total"] += row["events"]
        if row["max_severity"] is not None:
            day["max_severity"] = (
                row["max_severity"]
                if day["max_severity"] is None
                else max(day["max_severity"], row["max_severity"])
            )
        if row["category"]:
            day["by_category"][row["category"]] = {
                "events": row["events"],
                "max_severity": row["max_severity"],
            }
    timeline_days = []
    for offset in range(6, -1, -1):
        date_key = (now_dt - timedelta(days=offset)).strftime("%Y-%m-%d")
        timeline_days.append(
            by_day.get(
                date_key,
                {"date": date_key, "total": 0, "max_severity": None, "by_category": {}},
            )
        )

    # Active signals: the reporting categories actually present in the
    # selected period, ranked by their worst severity. Absence of a signal
    # means nothing was collected in that category - not that it is quiet.
    signal_map: dict[str, dict] = {}
    for row in rows:
        category = row.get("category")
        if not category:
            continue
        signal = signal_map.setdefault(
            category,
            {
                "category": category,
                "label": category_label(category),
                "event_count": 0,
                "max_severity": None,
                "latest_at": None,
            },
        )
        signal["event_count"] += 1
        if row.get("severity") is not None:
            signal["max_severity"] = (
                row["severity"]
                if signal["max_severity"] is None
                else max(signal["max_severity"], row["severity"])
            )
        occurred = row.get("occurred_at")
        if occurred and (signal["latest_at"] is None or occurred > signal["latest_at"]):
            signal["latest_at"] = occurred
    active_signals = sorted(
        signal_map.values(),
        key=lambda s: (s["max_severity"] or 0, s["event_count"]),
        reverse=True,
    )[:8]

    # Severity distribution over every stored event in the window.
    # recent_events (below) is capped at 20 rows, so it cannot support
    # an honest distribution. Events without a valid severity count as
    # unassessed - never folded into the lowest band, which would read
    # as "known to be mild" when nothing is actually known.
    severity_distribution = {
        "critical": 0,
        "high": 0,
        "moderate": 0,
        "low": 0,
        "minimal": 0,
        "unassessed": 0,
    }
    for row in rows:
        try:
            severity = float(row.get("severity"))
        except (TypeError, ValueError):
            severity = None
        if severity is None or severity < 0:
            severity_distribution["unassessed"] += 1
        elif severity >= 8.5:
            severity_distribution["critical"] += 1
        elif severity >= 6.5:
            severity_distribution["high"] += 1
        elif severity >= 4.5:
            severity_distribution["moderate"] += 1
        elif severity >= 2.5:
            severity_distribution["low"] += 1
        else:
            severity_distribution["minimal"] += 1

    dimensions = []
    for name, categories in COUNTRY_DIMENSIONS.items():
        subset = [row for row in rows if row["category"] in categories]
        severities = [row["severity"] for row in subset if row["severity"] is not None]
        dimensions.append(
            {
                "dimension": name,
                "event_count": len(subset),
                "average_severity": round(sum(severities) / len(severities), 2) if severities else None,
                "max_severity": max(severities) if severities else None,
                "developing_events": sum(
                    1 for row in subset if row["event_state"] in {"developing", "escalating"}
                ),
                "categories": list(categories),
                "input_event_ids": [row["id"] for row in subset[:10]],
                "coverage": "no_events" if not subset else "observed",
            }
        )

    # Coverage caveat: reporting volume is the honest denominator.
    if article_count == 0:
        coverage_note = (
            "No reporting was collected for this country in the selected period. "
            "This does not indicate that conditions are safe."
        )
        coverage_level = "none"
    elif article_count < 5:
        coverage_note = (
            f"Only {article_count} article(s) from {publisher_count} publisher(s) were "
            "collected. Indicator comparisons are unreliable at this coverage level."
        )
        coverage_level = "sparse"
    elif article_count < 25:
        coverage_note = (
            f"{article_count} articles from {publisher_count} publishers provide partial coverage."
        )
        coverage_level = "partial"
    else:
        coverage_note = (
            f"{article_count} articles from {publisher_count} publishers provide reasonable coverage."
        )
        coverage_level = "good"

    generated_at = datetime.now(timezone.utc)
    response = {
        "country_code": code,
        "country": COUNTRY_BY_CODE[code]["name"],
        "period_days": days,
        "generated_at": _iso(generated_at),
        "total_events": len(rows),
        "articles": article_count,
        "publishers": publisher_count,
        "coverage": {"level": coverage_level, "note": coverage_note},
        "risk_score": country_score,
        "severity_distribution": severity_distribution,
        "dimensions": dimensions,
        "movement": movement,
        "timeline": {"window_days": 7, "days": timeline_days},
        "active_signals": active_signals,
        "recent_events": rows[:20],
        "methodology": (
            "The composite instability indicator is 0.40 × curated baseline + 0.60 × eventScore; "
            "eventScore is 0.25 × unrest + 0.30 × conflict + 0.20 × security + 0.25 × information. "
            "Provider boosts are shown separately, capped, and the result is clamped to 0–100. "
            "Underlying indicators are descriptive statistics over collected reporting and inherit the coverage caveat."
        ),
        "limitations": [
            "Countries with less collected reporting will show fewer events regardless of the real situation.",
            "Severity is derived from reported impact, which itself depends on how well a region is covered by media.",
            "No forecasting or prediction is implied by these indicators.",
        ],
    }
    response["cache_age_seconds"] = 0
    write_snapshot(cache_key, response, generated_at=generated_at)
    return response


@router.get("/countries")
def countries_summary(days: int = Query(30, ge=1, le=365)):
    since = _iso(datetime.now(timezone.utc) - timedelta(days=days))
    conn = get_connection()
    try:
        rows = [
            dict(row)
            for row in conn.execute(
                """
                SELECT country_code, country, COUNT(*) AS event_count,
                       MAX(severity) AS max_severity,
                       ROUND(AVG(severity), 2) AS average_severity,
                       SUM(CASE WHEN event_state IN ('developing','escalating') THEN 1 ELSE 0 END) AS developing
                FROM events
                WHERE country_code IS NOT NULL
                  AND julianday(COALESCE(occurred_at, event_time, created_at)) >= julianday(?)
                GROUP BY country_code
                ORDER BY event_count DESC
                """,
                (since,),
            ).fetchall()
        ]
        # Fixed-window trend (last 24h, last 7d vs the previous 7d), computed
        # over the same fixed windows for every country regardless of the
        # selected period so rows stay comparable.
        trend_by_code = {
            row["country_code"]: dict(row)
            for row in conn.execute(
                """
                SELECT country_code,
                       SUM(CASE WHEN julianday(COALESCE(occurred_at, event_time, created_at)) >= julianday('now', '-24 hours') THEN 1 ELSE 0 END) AS events_24h,
                       SUM(CASE WHEN julianday(COALESCE(occurred_at, event_time, created_at)) >= julianday('now', '-7 days') THEN 1 ELSE 0 END) AS events_7d,
                       SUM(CASE WHEN julianday(COALESCE(occurred_at, event_time, created_at)) >= julianday('now', '-14 days')
                                 AND julianday(COALESCE(occurred_at, event_time, created_at)) < julianday('now', '-7 days') THEN 1 ELSE 0 END) AS events_previous_7d
                FROM events
                WHERE country_code IS NOT NULL
                GROUP BY country_code
                """
            ).fetchall()
        }
    finally:
        conn.close()
    for row in rows:
        raw_trend = trend_by_code.get(row["country_code"], {})
        trend = {
            key: raw_trend.get(key, 0) or 0
            for key in ("events_24h", "events_7d", "events_previous_7d")
        }
        if trend["events_7d"] > trend["events_previous_7d"]:
            direction = "rising"
        elif trend["events_7d"] < trend["events_previous_7d"]:
            direction = "falling"
        else:
            direction = "steady"
        row["trend"] = {**trend, "direction": direction}
    return {"items": rows, "count": len(rows), "period_days": days}


# ----------------------------------------------------------------------
# Convergence (multi-category escalation per country)
# ----------------------------------------------------------------------
# Category groups mirror the frontend map layer registry
# (frontend/src/components/globe/mapLayers.jsx). The taxonomy categories are
# the shared vocabulary; if a category is ever added to the taxonomy it must
# be added to a group here and a layer there.
CONVERGENCE_GROUPS = {
    "conflict_security": ("Conflict & security", ("armed_conflict", "terrorism_extremism")),
    "politics_unrest": (
        "Politics & unrest",
        ("political_development", "protest_unrest", "international_relations"),
    ),
    "natural_weather": ("Natural & weather", ("natural_disaster", "severe_weather", "environmental")),
    "health_humanitarian": ("Health & humanitarian", ("public_health", "humanitarian")),
    "economy_infrastructure": (
        "Economy & infrastructure",
        ("economic_financial", "energy_infrastructure", "transportation"),
    ),
    "cyber_safety": ("Cyber & public safety", ("cyber_technology", "crime_public_safety")),
    "other": ("Other / unclassified", ("other",)),
}
CONVERGENCE_CATEGORY_GROUP = {
    category: group_key
    for group_key, (_label, categories) in CONVERGENCE_GROUPS.items()
    for category in categories
}

CONVERGENCE_DEFINITION = (
    "A category group counts as escalating for a country when, in the current "
    "window, either (a) it has at least 2 stored events and more than in the "
    "preceding equal window, or (b) it contains a critical event (severity "
    ">= 8.5). A country is listed when at least {min_groups} distinct groups "
    "are escalating. This measures convergence in collected reporting, which "
    "can reflect collection volume as well as conditions on the ground."
)


@router.get("/convergence")
def convergence(
    window_days: int = Query(7, ge=1, le=30),
    min_groups: int = Query(3, ge=2, le=7),
    limit: int = Query(10, ge=1, le=50),
):
    """Countries where several category groups escalated in the same window.

    Deterministic counting over stored events only; every listed country
    carries the per-group counts and the highest-severity evidence events so
    the claim can be inspected rather than trusted.
    """
    from ..intelligence.digest_cache import read_snapshot, write_snapshot
    cache_key = f"convergence:{window_days}:{min_groups}:{limit}"
    cached = read_snapshot(cache_key)
    if cached is not None:
        return cached
    now = datetime.now(timezone.utc)
    current_start = _iso(now - timedelta(days=window_days))
    previous_start = _iso(now - timedelta(days=window_days * 2))
    ts = "COALESCE(e.occurred_at, e.event_time, e.created_at)"

    conn = get_connection()
    try:
        stats = [
            dict(row)
            for row in conn.execute(
                f"""
                SELECT e.country_code, e.country, e.category,
                       SUM(CASE WHEN julianday({ts}) >= julianday(?) THEN 1 ELSE 0 END) AS current_events,
                       SUM(CASE WHEN julianday({ts}) < julianday(?) THEN 1 ELSE 0 END) AS previous_events,
                       MAX(CASE WHEN julianday({ts}) >= julianday(?) THEN e.severity END) AS max_severity
                FROM events e
                WHERE e.country_code IS NOT NULL AND e.category IS NOT NULL
                  AND julianday({ts}) >= julianday(?)
                GROUP BY e.country_code, e.category
                """,
                (current_start, current_start, current_start, previous_start),
            ).fetchall()
        ]

        per_country: dict[str, dict] = {}
        for row in stats:
            group_key = CONVERGENCE_CATEGORY_GROUP.get(row["category"], "other")
            country = per_country.setdefault(
                row["country_code"],
                {
                    "country_code": row["country_code"],
                    "country": row["country"],
                    "groups": {},
                    "total_current": 0,
                    "total_previous": 0,
                    "max_severity": None,
                },
            )
            group = country["groups"].setdefault(
                group_key,
                {
                    "group": group_key,
                    "label": CONVERGENCE_GROUPS[group_key][0],
                    "current": 0,
                    "previous": 0,
                    "max_severity": None,
                },
            )
            group["current"] += row["current_events"] or 0
            group["previous"] += row["previous_events"] or 0
            country["total_current"] += row["current_events"] or 0
            country["total_previous"] += row["previous_events"] or 0
            for holder in (group, country):
                if row["max_severity"] is not None:
                    holder["max_severity"] = (
                        row["max_severity"]
                        if holder["max_severity"] is None
                        else max(holder["max_severity"], row["max_severity"])
                    )

        qualifying = []
        for country in per_country.values():
            escalated = []
            for group in country["groups"].values():
                reasons = []
                if group["current"] >= 2 and group["current"] > group["previous"]:
                    reasons.append("volume_increase")
                if group["current"] >= 1 and (group["max_severity"] or 0) >= 8.5:
                    reasons.append("critical_severity")
                group["escalated"] = bool(reasons)
                group["reasons"] = reasons
                group["evidence"] = []
                if reasons:
                    escalated.append(group)
            if len(escalated) >= min_groups:
                country["escalated_groups"] = len(escalated)
                country["groups"] = sorted(
                    country["groups"].values(),
                    key=lambda g: (not g["escalated"], -(g["max_severity"] or 0), -g["current"]),
                )
                qualifying.append(country)

        qualifying.sort(
            key=lambda c: (-c["escalated_groups"], -c["total_current"], -(c["max_severity"] or 0))
        )
        qualifying = qualifying[:limit]

        if qualifying:
            codes = [country["country_code"] for country in qualifying]
            placeholders = ", ".join("?" for _ in codes)
            evidence_rows = [
                dict(row)
                for row in conn.execute(
                    f"""
                    SELECT e.id, e.title, e.category, e.country_code, e.severity,
                           {ts} AS occurred_at
                    FROM events e
                    WHERE e.country_code IN ({placeholders})
                      AND julianday({ts}) >= julianday(?)
                    ORDER BY COALESCE(e.severity, 0) DESC, e.id DESC
                    """,
                    (*codes, current_start),
                ).fetchall()
            ]
            by_key: dict[tuple[str, str], list] = {}
            for row in evidence_rows:
                key = (row["country_code"], CONVERGENCE_CATEGORY_GROUP.get(row["category"], "other"))
                bucket = by_key.setdefault(key, [])
                if len(bucket) < 3:
                    bucket.append(
                        {
                            "id": row["id"],
                            "title": row["title"],
                            "category": row["category"],
                            "severity": row["severity"],
                            "occurred_at": row["occurred_at"],
                        }
                    )
            for country in qualifying:
                for group in country["groups"]:
                    group["evidence"] = by_key.get((country["country_code"], group["group"]), [])
    finally:
        conn.close()

    response = {
        "generated_at": _iso(now),
        "window_days": window_days,
        "min_groups": min_groups,
        "definition": CONVERGENCE_DEFINITION.format(min_groups=min_groups),
        "items": qualifying,
        "count": len(qualifying),
        "cache_age_seconds": 0,
    }
    write_snapshot(cache_key, response, generated_at=now)
    return response


@router.get("/spatial-convergence")
def spatial_convergence(window_hours: int = Query(24, ge=1, le=24), limit: int = Query(100, ge=1, le=500)):
    """Find 1-degree cells with at least three distinct event categories."""
    from ..intelligence.digest_cache import read_snapshot, write_snapshot
    cache_key = f"spatial-convergence:{window_hours}:{limit}"
    cached = read_snapshot(cache_key)
    if cached is not None:
        return cached
    from ..intelligence.convergence import spatial_convergence_cells

    now = datetime.now(timezone.utc)
    conn = get_connection()
    try:
        items = spatial_convergence_cells(conn, now=now, window_hours=window_hours)
    finally:
        conn.close()
    items = items[:limit]
    for item in items:
        item.pop("representative_event", None)
    response = {"generated_at": _iso(now), "window_hours": window_hours, "cell_size_degrees": 1, "count": len(items), "items": items, "cache_age_seconds": 0}
    write_snapshot(cache_key, response, generated_at=now)
    return response


# ----------------------------------------------------------------------
# Anomalies
# ----------------------------------------------------------------------
@router.get("/anomalies")
def anomalies(limit: int = Query(50, ge=1, le=200), include_dismissed: bool = False):
    conn = get_connection()
    try:
        from ..intelligence.anomaly import detect_anomalies

        fresh = detect_anomalies(conn)
        rows = [
            dict(row)
            for row in conn.execute(
                f"""
                SELECT * FROM anomalies
                {'WHERE dismissed = 0' if not include_dismissed else ''}
                ORDER BY detected_at DESC, score DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()
        ]
    finally:
        conn.close()

    for row in rows:
        if isinstance(row.get("sample_event_ids"), str):
            try:
                row["sample_event_ids"] = json.loads(row["sample_event_ids"])
            except (TypeError, ValueError):
                row["sample_event_ids"] = []
    return {"items": rows, "newly_detected": fresh, "count": len(rows)}


@router.post("/anomalies/{anomaly_id}/dismiss", status_code=204)
def dismiss_anomaly(anomaly_id: int):
    with write_connection() as conn:
        cursor = conn.execute(
            "UPDATE anomalies SET dismissed = 1 WHERE id = ?", (anomaly_id,)
        )
    if not cursor.rowcount:
        raise HTTPException(status_code=404, detail="Anomaly not found")


# ----------------------------------------------------------------------
# Entities
# ----------------------------------------------------------------------
@router.get("/entities")
def entity_list(
    entity_type: str | None = None,
    q: str | None = None,
    limit: int = Query(50, ge=1, le=200),
):
    conditions, params = [], []
    if entity_type:
        conditions.append("entity_type = ?")
        params.append(entity_type)
    if q:
        conditions.append("(name LIKE ? OR description LIKE ?)")
        params.extend([f"%{q}%", f"%{q}%"])
    where = f"WHERE {' AND '.join(conditions)}" if conditions else ""
    conn = get_connection()
    try:
        rows = [
            dict(row)
            for row in conn.execute(
                f"""
                SELECT * FROM entities {where}
                ORDER BY mention_count DESC, name ASC
                LIMIT ?
                """,
                (*params, limit),
            ).fetchall()
        ]
    finally:
        conn.close()
    return {"items": rows, "count": len(rows)}


@router.get("/entities/{entity_id}")
def entity_detail(entity_id: int):
    conn = get_connection()
    try:
        entity = conn.execute("SELECT * FROM entities WHERE id = ?", (entity_id,)).fetchone()
        if not entity:
            raise HTTPException(status_code=404, detail="Entity not found")
        events = [
            dict(row)
            for row in conn.execute(
                """
                SELECT e.id, e.title, e.category, e.country_code, e.severity,
                       COALESCE(e.occurred_at, e.event_time) AS occurred_at, m.role
                FROM event_entity_mentions m
                JOIN events e ON e.id = m.event_id
                WHERE m.entity_id = ?
                ORDER BY COALESCE(e.occurred_at, e.event_time) DESC
                LIMIT 50
                """,
                (entity_id,),
            ).fetchall()
        ]
        aliases = [
            row["alias"]
            for row in conn.execute(
                "SELECT alias FROM entity_aliases WHERE entity_id = ?", (entity_id,)
            ).fetchall()
        ]
        relationships = [
            dict(row)
            for row in conn.execute(
                """
                SELECT r.id AS relationship_id, r.relationship, r.confidence, r.evidence,
                       r.verification_status,
                       en.id AS entity_id, en.name, en.entity_type
                FROM entity_relationships r
                JOIN entities en ON en.id = CASE
                    WHEN r.source_entity_id = ? THEN r.target_entity_id
                    ELSE r.source_entity_id END
                WHERE r.source_entity_id = ? OR r.target_entity_id = ?
                """,
                (entity_id, entity_id, entity_id),
            ).fetchall()
        ]
    finally:
        conn.close()
    return {**dict(entity), "aliases": aliases, "events": events, "relationships": relationships}


RELATIONSHIP_VERIFICATION_STATES = ("confirmed", "inferred", "disputed")


class RelationshipVerificationRequest(BaseModel):
    verification_status: str


@router.get("/entities/{entity_id}/graph")
def entity_graph(entity_id: int):
    """One-hop relationship graph for the entity explorer (Phase 3).

    Nodes are the entity and its direct neighbours; edges carry the
    relationship type, extractor confidence, evidence text and the
    analyst verification state. Relationships are never invented:
    every edge comes from `entity_relationships`."""
    conn = get_connection()
    try:
        center = conn.execute(
            "SELECT * FROM entities WHERE id = ?", (entity_id,)
        ).fetchone()
        if not center:
            raise HTTPException(status_code=404, detail="Entity not found")
        edges = [
            dict(row)
            for row in conn.execute(
                """
                SELECT r.id, r.source_entity_id AS source, r.target_entity_id AS target,
                       r.relationship, r.confidence, r.evidence,
                       r.verification_status, r.valid_from, r.valid_to
                FROM entity_relationships r
                WHERE r.source_entity_id = ? OR r.target_entity_id = ?
                """,
                (entity_id, entity_id),
            ).fetchall()
        ]
        neighbour_ids = sorted(
            {e["source"] for e in edges} | {e["target"] for e in edges}
        )
        nodes = []
        if neighbour_ids:
            placeholders = ",".join("?" * len(neighbour_ids))
            nodes = [
                {
                    "id": row["id"], "name": row["name"],
                    "entity_type": row["entity_type"],
                    "mention_count": row["mention_count"],
                }
                for row in conn.execute(
                    f"SELECT id, name, entity_type, mention_count FROM entities WHERE id IN ({placeholders})",
                    neighbour_ids,
                ).fetchall()
            ]
    finally:
        conn.close()
    return {"center": dict(center), "nodes": nodes, "edges": edges}


@router.patch("/entity-relationships/{relationship_id}")
def set_relationship_verification(
    relationship_id: int,
    payload: RelationshipVerificationRequest,
    user=Depends(require_user),
):
    if payload.verification_status not in RELATIONSHIP_VERIFICATION_STATES:
        raise HTTPException(
            status_code=422,
            detail=f"verification_status must be one of {RELATIONSHIP_VERIFICATION_STATES}",
        )
    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT * FROM entity_relationships WHERE id = ?", (relationship_id,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Relationship not found")
        conn.execute(
            "UPDATE entity_relationships SET verification_status = ? WHERE id = ?",
            (payload.verification_status, relationship_id),
        )
        conn.commit()
        updated = conn.execute(
            "SELECT * FROM entity_relationships WHERE id = ?", (relationship_id,)
        ).fetchone()
        return dict(updated)
    finally:
        conn.close()


# ----------------------------------------------------------------------
# Alerts
# ----------------------------------------------------------------------
class AlertRuleRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=2, max_length=120)
    enabled: bool = True
    country_code: str | None = None
    country_codes: list[str] | None = Field(None, max_length=100)
    latitude: float | None = Field(None, ge=-90, le=90)
    longitude: float | None = Field(None, ge=-180, le=180)
    radius_km: float | None = Field(None, gt=0, le=20000)
    exclude_keywords: str | None = Field(None, max_length=2000)
    min_corroboration: int | None = Field(None, ge=1, le=10000)
    min_source_tier: int | None = Field(None, ge=1, le=4)
    allow_low_tier_source: bool = False
    category: str | None = None
    subcategory: str | None = None
    min_severity: float | None = Field(None, ge=0, le=10)
    min_confidence: float | None = Field(None, ge=0, le=1)
    min_importance: float | None = Field(None, ge=0, le=100)
    min_magnitude: float | None = Field(None, ge=0, le=10)
    event_state: str | None = None
    entity: str | None = None
    keywords: str | None = None
    # Phase 10 watchlists: silence after firing, and/or watch every
    # event that joins a situation.
    quiet_hours: int = Field(default=0, ge=0, le=720)
    situation_id: int | None = None


_CHANNEL_SECRET_MASK = "••••••"


def _channel_secret_key(channel: str, key: str) -> bool:
    normalized = key.lower()
    if any(fragment in normalized for fragment in ("token", "secret", "password", "private_key")):
        return True
    return (channel == "webhook" and key == "url") or (channel == "ntfy" and key == "topic_url")


@router.get("/alerts/web-push/public-key")
def get_web_push_public_key():
    from cryptography.hazmat.primitives.serialization import Encoding, NoEncryption, PrivateFormat, PublicFormat
    from py_vapid import Vapid

    with write_connection() as conn:
        row = conn.execute("SELECT public_key FROM alert_vapid_keys WHERE id=1").fetchone()
        if row is None:
            vapid = Vapid()
            vapid.generate_keys()
            public_raw = vapid.public_key.public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)
            public_key = base64.urlsafe_b64encode(public_raw).decode("ascii").rstrip("=")
            private_pem = vapid.private_key.private_bytes(Encoding.PEM, PrivateFormat.PKCS8, NoEncryption()).decode("ascii")
            conn.execute("INSERT INTO alert_vapid_keys(id,private_key_pem,public_key,created_at) VALUES(1,?,?,?)",
                         (private_pem, public_key, _iso(datetime.now(timezone.utc))))
        else:
            public_key = row["public_key"]
    return {"public_key": public_key}


@router.get("/alerts/channels")
def list_alert_channels(user=Depends(require_user)):
    conn = get_connection()
    try:
        rows = [dict(row) for row in conn.execute(
            "SELECT * FROM notification_channels WHERE user_id=? ORDER BY id", (user["id"],)
        ).fetchall()]
    finally:
        conn.close()
    for row in rows:
        try:
            config = json.loads(row.get("config") or "{}")
        except (TypeError, ValueError):
            config = {}
        row["config"] = {key: (_CHANNEL_SECRET_MASK if _channel_secret_key(row["channel"], key) and value else value)
                         for key, value in config.items()}
    return {"items": rows}


@router.post("/alerts/channels")
def save_alert_channel(payload: dict = Body(...), user=Depends(require_user)):
    from ..alerts.channels import CHANNELS
    channel = payload.get("channel")
    if channel not in CHANNELS:
        raise HTTPException(status_code=422, detail="Unsupported notification channel")
    config = payload.get("config")
    if not isinstance(config, dict):
        raise HTTPException(status_code=422, detail="config must be an object")
    enabled = bool(payload.get("enabled", True))
    now = _iso(datetime.now(timezone.utc))
    with write_connection() as conn:
        existing = conn.execute("SELECT config FROM notification_channels WHERE user_id=? AND channel=?", (user["id"], channel)).fetchone()
        if existing:
            try:
                stored_config = json.loads(existing["config"] or "{}")
            except (TypeError, ValueError):
                stored_config = {}
            for key, value in stored_config.items():
                if _channel_secret_key(channel, key) and (key not in config or config.get(key) == _CHANNEL_SECRET_MASK):
                    config[key] = value
        conn.execute("""INSERT INTO notification_channels(user_id,channel,enabled,config,quiet_start,quiet_end,timezone,created_at,updated_at)
            VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,channel) DO UPDATE SET enabled=excluded.enabled,config=excluded.config,
            quiet_start=excluded.quiet_start,quiet_end=excluded.quiet_end,timezone=excluded.timezone,updated_at=excluded.updated_at""",
            (user["id"], channel, int(enabled), json.dumps(config), payload.get("quiet_start"), payload.get("quiet_end"), payload.get("timezone") or "UTC", now, now))
        row = conn.execute("SELECT id FROM notification_channels WHERE user_id=? AND channel=?", (user["id"], channel)).fetchone()
    return {"id": row["id"], "channel": channel, "enabled": enabled}


@router.post("/alerts/channels/{channel_id}/test")
async def test_alert_channel(channel_id: int, user=Depends(require_user)):
    from ..alerts.delivery import send_alert
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM notification_channels WHERE id=? AND user_id=?", (channel_id, user["id"])).fetchone()
    finally:
        conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Notification channel not found")
    result, error, _ = await send_alert({"title": "Test notification", "severity": 9, "event_id": "test", "reason": "Channel connectivity test"}, dict(row))
    if result != "sent":
        raise HTTPException(status_code=502, detail=error or "Notification test failed")
    return {"sent": True}


@router.get("/alerts/preferences")
def get_alert_preferences(user=Depends(get_optional_user)):
    if not user:
        raise HTTPException(status_code=401, detail="Sign in to manage alert sensitivity")
    conn = get_connection()
    try:
        row = conn.execute("SELECT sensitivity FROM user_alert_preferences WHERE user_id=?", (user["id"],)).fetchone()
    finally:
        conn.close()
    return {"sensitivity": row["sensitivity"] if row else "critical_and_high"}


@router.put("/alerts/preferences")
def update_alert_preferences(payload: dict = Body(...), user=Depends(get_optional_user)):
    if not user:
        raise HTTPException(status_code=401, detail="Sign in to manage alert sensitivity")
    sensitivity = payload.get("sensitivity")
    if sensitivity not in {"critical_only", "critical_and_high"}:
        raise HTTPException(status_code=422, detail="Sensitivity must be critical_only or critical_and_high")
    with write_connection() as conn:
        conn.execute("""
            INSERT INTO user_alert_preferences(user_id,sensitivity,updated_at) VALUES(?,?,?)
            ON CONFLICT(user_id) DO UPDATE SET sensitivity=excluded.sensitivity,updated_at=excluded.updated_at
        """, (user["id"], sensitivity, _iso(datetime.now(timezone.utc))))
    return {"sensitivity": sensitivity}


@router.get("/alerts")
def alerts(
    status: str | None = Query(None, pattern="^(new|acknowledged|resolved|dismissed)$"),
    limit: int = Query(100, ge=1, le=300),
    cursor: int | None = Query(None, ge=1),
    severity: str | None = Query(None, pattern="^(low|medium|high|critical)$"),
    country: str | None = Query(None, max_length=3),
    category: str | None = Query(None, max_length=80),
    rule_id: int | None = Query(None, ge=1),
    since: str | None = Query(None),
    until: str | None = Query(None),
    q: str | None = Query(None, max_length=200),
    user=Depends(get_optional_user),
):
    # Alerts inherit their rule's ownership (QA SEC-01 follow-up):
    # alerts from shared rules (user_id NULL) or rule-less alerts are
    # visible to everyone; alerts from a signed-in user's rule only
    # to that user. Anonymous callers no longer see or mutate other
    # accounts' alerts.
    owner_id = user["id"] if user else -1
    conditions = ["(r.user_id IS NULL OR r.user_id = ?)"]
    params: list = [owner_id]
    if status:
        conditions.append("a.status = ?")
        params.append(status)
    severity_bounds = {"low": (None, 4), "medium": (4, 6.5), "high": (6.5, 8.5), "critical": (8.5, None)}
    if severity:
        lower, upper = severity_bounds[severity]
        if lower is not None:
            conditions.append("a.severity >= ?")
            params.append(lower)
        if upper is not None:
            conditions.append("a.severity < ?")
            params.append(upper)
    for column, value in (("e.country_code", country.upper() if country else None), ("e.category", category), ("a.rule_id", rule_id)):
        if value is not None:
            conditions.append(f"{column} = ?")
            params.append(value)
    if since:
        conditions.append("a.triggered_at >= ?")
        params.append(since)
    if until:
        conditions.append("a.triggered_at <= ?")
        params.append(until)
    if q:
        conditions.append("(a.title LIKE ? OR e.title LIKE ? OR a.reason LIKE ?)")
        params.extend([f"%{q}%"] * 3)
    if cursor:
        conditions.append("a.id < ?")
        params.append(cursor)
    condition = "WHERE " + " AND ".join(conditions)
    params.append(limit)
    conn = get_connection()
    try:
        rows = [
            dict(row)
            for row in conn.execute(
                f"""
                SELECT a.*, e.title AS event_title, e.category, e.country_code,
                       e.severity AS event_severity, e.confidence AS event_confidence,
                       COALESCE(e.occurred_at, e.event_time) AS occurred_at,
                       r.name AS rule_name
                FROM alerts a
                LEFT JOIN events e ON e.id = a.event_id
                LEFT JOIN alert_rules r ON r.id = a.rule_id
                {condition}
                ORDER BY a.id DESC
                LIMIT ?
                """,
                params,
            ).fetchall()
        ]
        counts = {
            row["status"]: row["count"]
            for row in conn.execute(
                """
                SELECT a.status, COUNT(*) AS count FROM alerts a
                LEFT JOIN alert_rules r ON r.id = a.rule_id
                WHERE (r.user_id IS NULL OR r.user_id = ?)
                GROUP BY a.status
                """,
                (owner_id,),
            ).fetchall()
        }
    finally:
        conn.close()

    for row in rows:
        if isinstance(row.get("evidence"), str):
            try:
                row["evidence"] = json.loads(row["evidence"])
            except (TypeError, ValueError):
                pass
    detail_conn = get_connection()
    try:
        for row in rows:
            row["matched_rules"] = [dict(item) for item in detail_conn.execute(
                """SELECT DISTINCT r.id,r.name FROM alert_rules r WHERE r.id=? OR r.id IN
                   (SELECT rule_id FROM alert_rule_matches WHERE alert_id=?) ORDER BY r.id""",
                (row.get("rule_id"), row["id"]),
            ).fetchall()]
            row["updates"] = [dict(item) for item in detail_conn.execute(
                "SELECT id,occurred_at,severity,event_state,country_code,trigger,evidence FROM alert_updates WHERE alert_id=? ORDER BY occurred_at,id",
                (row["id"],),
            ).fetchall()]
            for update in row["updates"]:
                try:
                    update["evidence"] = json.loads(update.get("evidence") or "{}")
                except (TypeError, ValueError):
                    update["evidence"] = {}
            row["source_links"] = [dict(item) for item in detail_conn.execute(
                """SELECT DISTINCT ar.title,ar.url,ar.publisher FROM event_articles ea
                   JOIN articles ar ON ar.id=ea.article_id WHERE ea.event_id=? AND ar.url IS NOT NULL
                   ORDER BY ar.published_at DESC LIMIT 10""",
                (row.get("event_id"),),
            ).fetchall() if str(item["url"]).startswith(("https://", "http://"))] if row.get("event_id") else []
    finally:
        detail_conn.close()
    next_cursor = str(rows[-1]["id"]) if len(rows) == limit and rows else None
    return {"items": rows, "by_status": counts, "next_cursor": next_cursor}


@router.get("/alerts/diagnostics")
def alert_diagnostics(limit: int = Query(25, ge=1, le=100)):
    conn = get_connection()
    try:
        runs = [dict(row) for row in conn.execute(
            "SELECT * FROM alert_evaluations ORDER BY id DESC LIMIT ?", (limit,)
        ).fetchall()]
    finally:
        conn.close()
    for run in runs:
        try:
            run["rejection_counts"] = json.loads(run.get("rejection_counts") or "{}")
        except (TypeError, ValueError):
            run["rejection_counts"] = {}
    return {"items": runs}


@router.get("/alerts/explain")
def explain_alert_decision(event_id: int, rule_id: int, user=Depends(get_optional_user)):
    from ..alerts.evaluator import _matches, _event_activity_time, _parse_time, alert_gate_decision
    from ..config import get_settings

    owner_id = user["id"] if user else -1
    conn = get_connection()
    try:
        rule_row = conn.execute(
            "SELECT * FROM alert_rules WHERE id=? AND (user_id IS NULL OR user_id=?)",
            (rule_id, owner_id),
        ).fetchone()
        event_row = conn.execute("SELECT * FROM events WHERE id=?", (event_id,)).fetchone()
        if not rule_row or not event_row:
            raise HTTPException(status_code=404, detail="Event or alert rule not found")
        event = dict(event_row)
        event["_entity_names"] = [row["name"] for row in conn.execute(
            """SELECT e.name FROM event_entity_mentions m JOIN entities e ON e.id=m.entity_id WHERE m.event_id=?
               UNION ALL SELECT ea.alias AS name FROM event_entity_mentions m JOIN entity_aliases ea ON ea.entity_id=m.entity_id WHERE m.event_id=?""",
            (event_id, event_id),
        ).fetchall()]
        source = conn.execute(
            "SELECT COUNT(*) n,MIN(a.source_tier) tier FROM event_articles ea JOIN articles a ON a.id=ea.article_id WHERE ea.event_id=?",
            (event_id,),
        ).fetchone()
        suppression = conn.execute(
            "SELECT suppressed_until FROM alert_event_suppressions WHERE event_id=?", (event_id,)
        ).fetchone()
        rule = dict(rule_row)
    finally:
        conn.close()
    matched, reasons = _matches(rule, event)
    if not matched:
        return {"event_id": event_id, "rule_id": rule_id, "would_fire": False,
                "rejected_by": "rule_match", "details": reasons}
    suppressed_until = _parse_time(suppression["suppressed_until"]) if suppression else None
    if suppressed_until and suppressed_until > datetime.now(timezone.utc):
        return {"event_id": event_id, "rule_id": rule_id, "would_fire": False,
                "rejected_by": "event_dedup", "details": reasons}
    allowed, gate = alert_gate_decision(
        event, now=datetime.now(timezone.utc), source_tier=source["tier"] or "undeclared",
        has_news_source=bool(source["n"]), story_phase=event.get("escalation_trend"),
        max_age_hours=get_settings().alert_max_age_hours,
        min_severity=rule.get("min_severity"), min_importance=rule.get("min_importance"),
    )
    return {"event_id": event_id, "rule_id": rule_id, "would_fire": allowed,
            "rejected_by": None if allowed else gate, "details": reasons}


@router.post("/alerts/{alert_id}/status", status_code=200)
def update_alert_status(
    alert_id: int,
    payload: dict = Body(...),
    user=Depends(get_optional_user),
):
    status = payload.get("status")
    if status not in {"new", "acknowledged", "resolved", "dismissed"}:
        raise HTTPException(status_code=422, detail="Invalid alert status")
    # Ownership: only the rule's owner (or anyone, for shared rules)
    # may transition the alert; anonymous mutation of an account's
    # alerts is rejected as not-found.
    owner_id = user["id"] if user else -1
    conn = get_connection()
    try:
        owner_row = conn.execute(
            """
            SELECT r.user_id AS owner FROM alerts a
            LEFT JOIN alert_rules r ON r.id = a.rule_id
            WHERE a.id = ?
            """,
            (alert_id,),
        ).fetchone()
    finally:
        conn.close()
    if owner_row is None or (
        owner_row["owner"] is not None and owner_row["owner"] != owner_id
    ):
        raise HTTPException(status_code=404, detail="Alert not found")
    now = _iso(datetime.now(timezone.utc))
    with write_connection() as conn:
        cursor = conn.execute(
            """
            UPDATE alerts SET status = ?,
                acknowledged_at = CASE WHEN ? = 'acknowledged' THEN COALESCE(acknowledged_at, ?) ELSE acknowledged_at END,
                resolved_at = CASE WHEN ? IN ('resolved','dismissed') THEN COALESCE(resolved_at, ?) ELSE resolved_at END
            WHERE id = ?
            """,
            (status, status, now, status, now, alert_id),
        )
    if not cursor.rowcount:
        raise HTTPException(status_code=404, detail="Alert not found")
    return {"id": alert_id, "status": status}


@router.post("/alerts/{alert_id}/snooze")
def snooze_alert(alert_id: int, payload: dict = Body(...), user=Depends(get_optional_user)):
    owner_id = user["id"] if user else -1
    try:
        until = datetime.fromisoformat(str(payload.get("until", "")).replace("Z", "+00:00"))
        until = until.replace(tzinfo=timezone.utc) if until.tzinfo is None else until.astimezone(timezone.utc)
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=422, detail="until must be an ISO timestamp") from exc
    if until <= datetime.now(timezone.utc):
        raise HTTPException(status_code=422, detail="Snooze timestamp must be in the future")
    with write_connection() as conn:
        cursor = conn.execute(
            """UPDATE alerts SET snoozed_until=?,last_updated_at=? WHERE id=? AND
               (rule_id IS NULL OR rule_id IN (SELECT id FROM alert_rules WHERE user_id IS NULL OR user_id=?))""",
            (_iso(until), _iso(datetime.now(timezone.utc)), alert_id, owner_id),
        )
    if not cursor.rowcount:
        raise HTTPException(status_code=404, detail="Alert not found")
    return {"id": alert_id, "snoozed_until": _iso(until)}


@router.post("/alert-rules/{rule_id}/mute")
def mute_alert_rule(rule_id: int, payload: dict = Body(...), user=Depends(get_optional_user)):
    owner_id = user["id"] if user else -1
    try:
        until = datetime.fromisoformat(str(payload.get("until", "")).replace("Z", "+00:00"))
        until = until.replace(tzinfo=timezone.utc) if until.tzinfo is None else until.astimezone(timezone.utc)
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=422, detail="until must be an ISO timestamp") from exc
    if until <= datetime.now(timezone.utc):
        raise HTTPException(status_code=422, detail="Mute timestamp must be in the future")
    with write_connection() as conn:
        cursor = conn.execute(
            "UPDATE alert_rules SET muted_until=?,updated_at=? WHERE id=? AND (user_id IS NULL OR user_id=?)",
            (_iso(until), _iso(datetime.now(timezone.utc)), rule_id, owner_id),
        )
    if not cursor.rowcount:
        raise HTTPException(status_code=404, detail="Alert rule not found")
    return {"id": rule_id, "muted_until": _iso(until)}


@router.post("/alerts/{alert_id}/assign", status_code=200)
def assign_alert(
    alert_id: int,
    payload: dict = Body(...),
    user=Depends(require_user),
):
    """Assign/unassign an alert to the signed-in analyst (Phase 10).
    Same visibility rule as status transitions: the rule owner's
    alerts are invisible to everyone else (404)."""
    conn = get_connection()
    try:
        owner_row = conn.execute(
            """
            SELECT r.user_id AS owner FROM alerts a
            LEFT JOIN alert_rules r ON r.id = a.rule_id
            WHERE a.id = ?
            """,
            (alert_id,),
        ).fetchone()
    finally:
        conn.close()
    if owner_row is None or (
        owner_row["owner"] is not None and owner_row["owner"] != user["id"]
    ):
        raise HTTPException(status_code=404, detail="Alert not found")
    assigned_to = user["id"] if payload.get("assigned", True) else None
    with write_connection() as conn:
        conn.execute(
            "UPDATE alerts SET assigned_to = ? WHERE id = ?",
            (assigned_to, alert_id),
        )
    return {"id": alert_id, "assigned_to": assigned_to}


@router.get("/alert-rules")
def alert_rules(user=Depends(get_optional_user)):
    # Ownership (QA SEC-01): shared rules (user_id NULL, created
    # signed-out) are visible to everyone; a signed-in user's rules
    # are visible only to that user.
    owner_id = user["id"] if user else -1
    conn = get_connection()
    try:
        rows = [dict(row) for row in conn.execute(
            "SELECT * FROM alert_rules WHERE user_id IS NULL OR user_id = ? ORDER BY id",
            (owner_id,),
        ).fetchall()]
        for rule in rows:
            stats = conn.execute(
                """SELECT COUNT(DISTINCT a.id) fired,
                    COUNT(DISTINCT CASE WHEN a.status='acknowledged' THEN a.id END) acknowledged,
                    COUNT(DISTINCT CASE WHEN a.status='dismissed' THEN a.id END) dismissed,
                    COUNT(DISTINCT CASE WHEN a.status='resolved' THEN a.id END) resolved
                   FROM alerts a WHERE a.rule_id=? OR EXISTS(
                     SELECT 1 FROM alert_rule_matches m WHERE m.alert_id=a.id AND m.rule_id=?)""",
                (rule["id"], rule["id"]),
            ).fetchone()
            fired = int(stats["fired"] or 0)
            acknowledged, dismissed, resolved = int(stats["acknowledged"] or 0), int(stats["dismissed"] or 0), int(stats["resolved"] or 0)
            dismissed_share = dismissed / fired if fired else 0.0
            rule["stats"] = {"fired": fired, "acknowledged": acknowledged, "dismissed": dismissed,
                             "resolved": resolved, "precision": (acknowledged + resolved) / fired if fired else None,
                             "dismissed_share": dismissed_share, "noisy": fired >= 10 and dismissed_share > 0.7}
    finally:
        conn.close()
    return {"items": rows}


@router.post("/alert-rules", status_code=201)
def create_alert_rule(payload: AlertRuleRequest, user=Depends(get_optional_user)):
    with write_connection() as conn:
        rule_id = conn.execute(
            """
            INSERT INTO alert_rules (
                user_id, name, enabled, country_code, category, subcategory,
                min_severity, min_confidence, min_magnitude, event_state, entity, keywords,
                quiet_hours, situation_id, min_importance, country_codes,
                latitude, longitude, radius_km, exclude_keywords, min_corroboration,
                min_source_tier, allow_low_tier_source
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                user["id"] if user else None,
                payload.name,
                1 if payload.enabled else 0,
                payload.country_code.upper() if payload.country_code else None,
                payload.category,
                payload.subcategory,
                payload.min_severity,
                payload.min_confidence,
                payload.min_magnitude,
                payload.event_state,
                payload.entity,
                payload.keywords,
                payload.quiet_hours,
                payload.situation_id,
                payload.min_importance,
                json.dumps([code.upper() for code in payload.country_codes]) if payload.country_codes else None,
                payload.latitude,
                payload.longitude,
                payload.radius_km,
                payload.exclude_keywords,
                payload.min_corroboration,
                payload.min_source_tier,
                1 if payload.allow_low_tier_source else 0,
            ),
        ).lastrowid
    return {"id": rule_id, **payload.model_dump()}


@router.patch("/alert-rules/{rule_id}")
def patch_alert_rule(rule_id: int, payload: dict = Body(...), user=Depends(get_optional_user)):
    owner_id = user["id"] if user else -1
    with write_connection() as conn:
        row = conn.execute(
            "SELECT * FROM alert_rules WHERE id=? AND (user_id IS NULL OR user_id=?)",
            (rule_id, owner_id),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Alert rule not found")
        existing = dict(row)
        if existing.get("country_codes"):
            try:
                existing["country_codes"] = json.loads(existing["country_codes"])
            except (TypeError, ValueError):
                existing["country_codes"] = []
        allowed_fields = AlertRuleRequest.model_fields.keys()
        merged = {key: existing.get(key) for key in allowed_fields}
        merged.update(payload)
        try:
            validated = AlertRuleRequest.model_validate(merged)
        except ValidationError as exc:
            raise HTTPException(status_code=422, detail=exc.errors()) from exc
        values = validated.model_dump()
        values["enabled"] = int(values["enabled"])
        values["allow_low_tier_source"] = int(values["allow_low_tier_source"])
        values["country_code"] = values["country_code"].upper() if values["country_code"] else None
        values["country_codes"] = json.dumps([code.upper() for code in values["country_codes"]]) if values["country_codes"] else None
        columns = list(values)
        conn.execute(
            f"UPDATE alert_rules SET {', '.join(f'{column}=?' for column in columns)}, updated_at=? WHERE id=?",
            [values[column] for column in columns] + [_iso(datetime.now(timezone.utc)), rule_id],
        )
    return {"id": rule_id, **validated.model_dump()}


@router.post("/alert-rules/preview")
def preview_alert_rule(payload: AlertRuleRequest, user=Depends(get_optional_user)):
    from ..alerts.evaluator import _matches, alert_gate_decision
    from ..config import get_settings

    rule = payload.model_dump()
    now = datetime.now(timezone.utc)
    cutoff = _iso(now - timedelta(days=7))
    conn = get_connection()
    try:
        events = [dict(row) for row in conn.execute(
            """SELECT e.*, (SELECT COUNT(*) FROM event_articles x WHERE x.event_id=e.id) news_source_count,
                      (SELECT MIN(a.source_tier) FROM event_articles x JOIN articles a ON a.id=x.article_id WHERE x.event_id=e.id) lowest_source_tier
               FROM events e WHERE COALESCE(e.updated_at,e.last_seen_at,e.occurred_at,e.event_time,e.created_at)>=?
               ORDER BY COALESCE(e.updated_at,e.last_seen_at,e.occurred_at,e.event_time,e.created_at) DESC""",
            (cutoff,),
        ).fetchall()]
        rejection_counts: dict[str, int] = {}
        matched_count = 0
        passed_count = 0
        samples = []
        for event in events:
            event["_entity_names"] = [row["name"] for row in conn.execute(
                """SELECT e.name FROM event_entity_mentions m JOIN entities e ON e.id=m.entity_id WHERE m.event_id=?
                   UNION ALL SELECT ea.alias AS name FROM event_entity_mentions m JOIN entity_aliases ea ON ea.entity_id=m.entity_id WHERE m.event_id=?""",
                (event["id"], event["id"]),
            ).fetchall()]
            matched, reasons = _matches(rule, event)
            if not matched:
                reason = "rule_match"
                rejection_counts[reason] = rejection_counts.get(reason, 0) + 1
                continue
            matched_count += 1
            source = event.get("lowest_source_tier") or "undeclared"
            allowed, gate = alert_gate_decision(
                event, now=now, source_tier=source, has_news_source=bool(event.get("news_source_count")),
                story_phase=event.get("escalation_trend"), max_age_hours=get_settings().alert_max_age_hours,
                min_severity=rule.get("min_severity"), min_importance=rule.get("min_importance"),
                allow_low_tier_source=bool(rule.get("allow_low_tier_source")),
            )
            if not allowed:
                rejection_counts[gate] = rejection_counts.get(gate, 0) + 1
                continue
            passed_count += 1
            if len(samples) < 5:
                samples.append({"event_id": event["id"], "title": event["title"], "country_code": event.get("country_code"), "severity": event.get("severity"), "reasons": reasons})
    finally:
        conn.close()
    return {"events_considered": len(events), "would_match": matched_count,
            "would_pass_noise_gates": passed_count, "rejection_reasons": rejection_counts,
            "samples": samples}


@router.delete("/alert-rules/{rule_id}", status_code=204)
def delete_alert_rule(rule_id: int, user=Depends(get_optional_user)):
    owner_id = user["id"] if user else -1
    with write_connection() as conn:
        cursor = conn.execute(
            "DELETE FROM alert_rules WHERE id = ? AND (user_id IS NULL OR user_id = ?)",
            (rule_id, owner_id),
        )
    if not cursor.rowcount:
        # 404 for both missing and not-owned rows: no existence leak.
        raise HTTPException(status_code=404, detail="Alert rule not found")


# ----------------------------------------------------------------------
# Saved searches / watchlists
# ----------------------------------------------------------------------
@router.get("/saved-searches")
def saved_searches(user=Depends(get_optional_user)):
    owner_id = user["id"] if user else -1
    conn = get_connection()
    try:
        rows = [dict(row) for row in conn.execute(
            "SELECT * FROM saved_searches WHERE user_id IS NULL OR user_id = ? "
            "ORDER BY COALESCE(last_used_at, created_at) DESC",
            (owner_id,),
        ).fetchall()]
    finally:
        conn.close()
    for row in rows:
        if isinstance(row.get("filters"), str):
            try:
                row["filters"] = json.loads(row["filters"])
            except (TypeError, ValueError):
                pass
    return {"items": rows}


@router.post("/saved-searches", status_code=201)
def create_saved_search(payload: dict = Body(...), user=Depends(get_optional_user)):
    name = str(payload.get("name") or "").strip()
    if not name:
        raise HTTPException(status_code=422, detail="A name is required")
    with write_connection() as conn:
        search_id = conn.execute(
            "INSERT INTO saved_searches (user_id, name, query, filters) VALUES (?, ?, ?, ?)",
            (
                user["id"] if user else None,
                name[:120],
                str(payload.get("query") or "")[:300],
                json.dumps(payload.get("filters") or {}),
            ),
        ).lastrowid
    return {"id": search_id, "name": name}


@router.delete("/saved-searches/{search_id}", status_code=204)
def delete_saved_search(search_id: int, user=Depends(get_optional_user)):
    owner_id = user["id"] if user else -1
    with write_connection() as conn:
        cursor = conn.execute(
            "DELETE FROM saved_searches WHERE id = ? AND (user_id IS NULL OR user_id = ?)",
            (search_id, owner_id),
        )
    if not cursor.rowcount:
        raise HTTPException(status_code=404, detail="Saved search not found")


# ----------------------------------------------------------------------
# Reports
# ----------------------------------------------------------------------
@router.post("/reports")
def generate_report(payload: dict = Body(...), user=Depends(get_optional_user)):
    from ..reports.builder import build_report

    scope = str(payload.get("scope") or "global")
    if scope not in {"global", "country", "category", "event", "anomaly"}:
        raise HTTPException(status_code=422, detail="Unsupported report scope")
    report = build_report(
        scope=scope,
        scope_value=payload.get("scope_value"),
        days=int(payload.get("days") or 7),
        include_ai=bool(payload.get("include_ai")),
    )
    return report


@router.get("/reports")
def list_reports(limit: int = Query(20, ge=1, le=100), user=Depends(get_optional_user)):
    conn = get_connection()
    try:
        rows = [
            dict(row)
            for row in conn.execute(
                "SELECT id, title, scope, scope_value, period_start, period_end, format, generated_at "
                "FROM reports ORDER BY id DESC LIMIT ?",
                (limit,),
            ).fetchall()
        ]
    finally:
        conn.close()
    return {"items": rows}


@router.get("/system/status")
def system_status():
    """Operational status: database, migrations, scheduler, AI availability."""
    from ..database.migrations import verify_migrations
    from ..scheduler.runner import schedule_state

    db_status = {"available": False}
    try:
        conn = get_connection()
        try:
            conn.execute("SELECT 1").fetchone()
            db_status["available"] = True
            integrity = conn.execute("PRAGMA quick_check").fetchone()[0]
            db_status["integrity"] = integrity
            db_status["migrations"] = verify_migrations(conn)
            from ..database.db import current_db_path

            active_db = current_db_path()
            db_status["path"] = str(active_db)
            db_status["size_bytes"] = active_db.stat().st_size if active_db.exists() else 0
        finally:
            conn.close()
    except Exception as exc:  # noqa: BLE001 - reported, not raised
        db_status["error"] = type(exc).__name__

    return {
        "environment": settings.environment,
        "version": settings.app_version,
        "database": db_status,
        "scheduler": schedule_state(),
        "ai": {
            "ingestion_enabled": settings.ollama_enabled,
            "classification_enabled": settings.ai_classification_enabled,
            "rag_enabled": settings.rag_enabled,
        },
        "security": {
            "demo_data_enabled": settings.demo_data_enabled,
            "cors_origins": settings.cors_origin_list,
            "ssrf_private_hosts_allowed": settings.ssrf_allow_private_hosts,
        },
        "retention_days": settings.historical_retention_days,
    }


@router.get("/reports/{report_id}/export")
def export_report(
    report_id: int,
    format: str = Query("csv", pattern="^(csv|html)$"),
):
    from fastapi.responses import Response

    from ..reports.builder import build_report
    from ..reports.export import report_to_csv, report_to_html

    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM reports WHERE id = ?", (report_id,)).fetchone()
    finally:
        conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Report not found")

    report = json.loads(row["body"])
    report.setdefault("id", report_id)

    if format == "csv":
        return Response(
            content=report_to_csv(report),
            media_type="text/csv",
            headers={
                "Content-Disposition": f'attachment; filename="intelligence-report-{report_id}.csv"'
            },
        )
    return Response(
        content=report_to_html(report),
        media_type="text/html",
        headers={
            "Content-Disposition": f'inline; filename="intelligence-report-{report_id}.html"'
        },
    )


# ----------------------------------------------------------------------
# Map layer
# ----------------------------------------------------------------------
# "Major" on the map uses the platform's existing definitions, combined:
# high/critical severity bands (severity >= 6.5) or the statistics layer's
# major-event threshold (importance >= 8). Either signal qualifies, so an
# event with a legacy importance score but no severity assessment (or vice
# versa) is not silently dropped.
MAJOR_SEVERITY_THRESHOLD = 6.5
MAJOR_IMPORTANCE_THRESHOLD = 8
MAJOR_DEFINITION = (
    f"severity >= {MAJOR_SEVERITY_THRESHOLD} (high/critical) "
    f"or importance >= {MAJOR_IMPORTANCE_THRESHOLD}"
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
    start: str | None = Query(None, description="Historical window start (ISO 8601); with `end`, overrides `days`."),
    end: str | None = Query(None, description="Historical window end (ISO 8601); with `start`, overrides `days`."),
    north: float | None = Query(None, ge=-90, le=90, description="Viewport north latitude; requires south/east/west."),
    south: float | None = Query(None, ge=-90, le=90, description="Viewport south latitude; requires north/east/west."),
    east: float | None = Query(None, ge=-180, le=180, description="Viewport east longitude; requires north/south/west."),
    west: float | None = Query(None, ge=-180, le=180, description="Viewport west longitude; requires north/south/east."),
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
        conditions.append(
            "julianday(COALESCE(e.occurred_at, e.event_time, e.created_at)) <= julianday(?)"
        )
        params.append(until)
    if category:
        conditions.append("e.category = ?")
        params.append(category)
    selected_categories: list[str] = []
    if categories is not None:
        selected_categories = [
            part.strip() for part in categories.split(",") if part.strip()
        ]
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
        conditions.append(
            "(COALESCE(e.severity, 0) >= ? OR COALESCE(e.importance, 0) >= ?)"
        )
        params.extend([MAJOR_SEVERITY_THRESHOLD, MAJOR_IMPORTANCE_THRESHOLD])
    if precision == "coordinates":
        conditions.append("e.latitude IS NOT NULL AND e.longitude IS NOT NULL")
        conditions.append("e.location_precision IN ('exact','city','admin_region','region','locality','approximate')")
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
        bounds_where = " AND e.latitude IS NOT NULL AND e.longitude IS NOT NULL AND e.latitude BETWEEN ? AND ?"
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
            fresh_conditions.append(
                "(COALESCE(e.severity, 0) >= ? OR COALESCE(e.importance, 0) >= ?)"
            )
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
                "SELECT MAX(finished_at) FROM collection_runs "
                "WHERE status IN ('healthy','degraded')"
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
