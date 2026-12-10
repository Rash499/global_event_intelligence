"""Country Risk intelligence API routes."""

from __future__ import annotations

from fastapi import APIRouter
from ...intelligence.geolocation import COUNTRY_BY_CODE, coordinate_for_country
from fastapi import APIRouter, Body, Depends, HTTPException, Query
from ...intelligence.country_risk import calculate_country_risk
from ...intelligence.taxonomy import TAXONOMY, TAXONOMY_VERSION, category_label, taxonomy_payload
from datetime import datetime, timedelta, timezone
from ...database.db import get_connection, write_connection
from .common import _iso

router = APIRouter(tags=["intelligence"])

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
    from ...intelligence.digest_cache import read_snapshot, write_snapshot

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
                sql += " AND julianday(COALESCE(occurred_at, event_time, created_at)) < julianday(?)"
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
        trend = {key: raw_trend.get(key, 0) or 0 for key in ("events_24h", "events_7d", "events_previous_7d")}
        if trend["events_7d"] > trend["events_previous_7d"]:
            direction = "rising"
        elif trend["events_7d"] < trend["events_previous_7d"]:
            direction = "falling"
        else:
            direction = "steady"
        row["trend"] = {**trend, "direction": direction}
    return {"items": rows, "count": len(rows), "period_days": days}
