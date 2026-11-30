"""Read-side queries for real-time delivery (Phase 5 §7, §11, §12).

Everything here is computed from persisted event rows at request
time. No hardcoded scores: the country heat score is a documented
function of active events, their importance, recency, confidence
and independent corroboration, with duplicate/syndicated coverage
excluded by counting each event once and weighting only
*independent* sources.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

# Heatmap weights (documented in docs/architecture/realtime-system.md).
HEAT_RECENCY_HALF_LIFE_HOURS = 48.0
HEAT_FORMULA = (
    "per country: sum over distinct active events of "
    "importance(0-10)/10 * confidence(0-1) * recency_decay * "
    "(1 + 0.1 * min(independent_sources, 5)), where recency_decay "
    "= 0.5 ** (age_hours / 48). Duplicated/syndicated reports never "
    "add events, so they cannot inflate the score."
)


def _parse_ts(value) -> datetime | None:
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed


def country_heatmap(
    conn,
    *,
    days: int = 7,
    category: str | None = None,
    min_importance: float | None = None,
    now: datetime | None = None,
) -> list[dict]:
    """Per-country heat rows from actual event records."""
    now = now or datetime.now(timezone.utc)
    since = now - timedelta(days=days)
    conditions = ["e.country_code IS NOT NULL"]
    params: list = []
    if category:
        conditions.append("e.category = ?")
        params.append(category)
    if min_importance is not None:
        conditions.append("COALESCE(e.importance_score, e.importance, 0) >= ?")
        params.append(min_importance)
    where = " AND ".join(conditions)
    rows = conn.execute(
        f"""
        SELECT e.id, e.country, e.country_code, e.category,
               COALESCE(e.importance_score, e.importance, 0) AS importance,
               COALESCE(e.confidence, 0) AS confidence,
               COALESCE(e.independent_source_count, 0) AS independent_sources,
               e.occurred_at, e.event_time, e.created_at, e.updated_at
        FROM events e WHERE {where}
        """,
        params,
    ).fetchall()

    by_country: dict[str, dict] = {}
    for row in rows:
        occurred = _parse_ts(row["occurred_at"] or row["event_time"] or row["created_at"])
        if occurred is None or occurred < since:
            continue
        code = row["country_code"]
        entry = by_country.setdefault(
            code,
            {
                "country_code": code,
                "country": row["country"] or code,
                "heat_score": 0.0,
                "active_events": 0,
                "critical_events": 0,
                "max_importance": 0.0,
                "categories": {},
                "last_event_at": None,
            },
        )
        age_hours = max(0.0, (now - occurred).total_seconds() / 3600.0)
        decay = 0.5 ** (age_hours / HEAT_RECENCY_HALF_LIFE_HOURS)
        importance = float(row["importance"] or 0)
        confidence = float(row["confidence"] or 0)
        corroboration = 1.0 + 0.1 * min(int(row["independent_sources"] or 0), 5)
        entry["heat_score"] += (importance / 10.0) * confidence * decay * corroboration
        entry["active_events"] += 1
        if importance >= 9:
            entry["critical_events"] += 1
        entry["max_importance"] = max(entry["max_importance"], importance)
        entry["categories"][row["category"]] = entry["categories"].get(row["category"], 0) + 1
        stamp = row["occurred_at"] or row["event_time"]
        if stamp and (entry["last_event_at"] is None or stamp > entry["last_event_at"]):
            entry["last_event_at"] = stamp

    result = sorted(by_country.values(), key=lambda r: r["heat_score"], reverse=True)
    for entry in result:
        entry["heat_score"] = round(entry["heat_score"], 4)
    return result


def realtime_statistics(conn, *, now: datetime | None = None) -> dict:
    """Live counters from actual records (never hardcoded)."""
    now = now or datetime.now(timezone.utc)
    today = now.date().isoformat()
    hour_ago = (now - timedelta(hours=1)).isoformat()

    def count(sql: str, params: tuple = ()) -> int:
        return int(conn.execute(sql, params).fetchone()[0])

    by_category = [
        {"category": row[0], "count": int(row[1])}
        for row in conn.execute(
            "SELECT category, COUNT(*) FROM events WHERE category IS NOT NULL "
            "GROUP BY category ORDER BY COUNT(*) DESC"
        ).fetchall()
    ]
    return {
        "active_events": count("SELECT COUNT(*) FROM events"),
        "critical_events": count(
            "SELECT COUNT(*) FROM events WHERE COALESCE(importance_score, importance, 0) >= 9"
        ),
        "major_events": count(
            "SELECT COUNT(*) FROM events WHERE COALESCE(importance_score, importance, 0) >= 7 "
            "AND COALESCE(importance_score, importance, 0) < 9"
        ),
        "events_today": count(
            "SELECT COUNT(*) FROM events WHERE substr(COALESCE(occurred_at, event_time, created_at), 1, 10) = ?",
            (today,),
        ),
        "countries_affected": count(
            "SELECT COUNT(DISTINCT country_code) FROM events WHERE country_code IS NOT NULL"
        ),
        "newly_updated_last_hour": count(
            "SELECT COUNT(*) FROM events WHERE updated_at >= ?", (hour_ago,)
        ),
        "independently_corroborated": count(
            "SELECT COUNT(*) FROM events WHERE COALESCE(independent_source_count, 0) >= 2"
        ),
        "by_category": by_category,
        "generated_at": now.isoformat(),
    }


def notification_candidates(conn, *, min_importance: float = 7.0, limit: int = 50) -> list[dict]:
    """Notification-worthy events, derived from persisted rows.

    Only meaningful events qualify: importance at/above the caller's
    threshold. Each event appears once (deduplicated by event id);
    the client applies its own read/dismiss state locally.
    """
    rows = conn.execute(
        """
        SELECT id, title, category, country, country_code,
               COALESCE(importance_score, importance, 0) AS importance,
               confidence, event_state, independent_source_count,
               occurred_at, updated_at, realtime_seq, created_at
        FROM events
        WHERE COALESCE(importance_score, importance, 0) >= ?
        ORDER BY COALESCE(updated_at, created_at) DESC
        LIMIT ?
        """,
        (min_importance, limit),
    ).fetchall()
    notifications = []
    for row in rows:
        importance = float(row["importance"] or 0)
        kind = "critical_alert" if importance >= 9 else "new_event"
        notifications.append(
            {
                "id": f"event-{row['id']}",
                "kind": kind,
                "event_id": row["id"],
                "title": row["title"],
                "category": row["category"],
                "country": row["country"],
                "country_code": row["country_code"],
                "importance": importance,
                "confidence": row["confidence"],
                "status": row["event_state"],
                "independent_source_count": row["independent_source_count"],
                "occurred_at": row["occurred_at"],
                "updated_at": row["updated_at"],
                "event_sequence": row["realtime_seq"],
            }
        )
    return notifications
