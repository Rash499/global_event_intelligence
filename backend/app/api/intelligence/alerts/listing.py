"""Alert listing API routes."""

from __future__ import annotations

import json
from collections import defaultdict

from fastapi import APIRouter, Depends, Query

from ....database.db import get_connection
from ...auth import get_optional_user

router = APIRouter(tags=["intelligence"])

# Leave headroom under SQLite builds with the traditional 999-variable limit.
_SQLITE_ID_CHUNK_SIZE = 400


def _chunks(values: list[int], size: int = _SQLITE_ID_CHUNK_SIZE):
    for offset in range(0, len(values), size):
        yield values[offset : offset + size]


def _load_listing_details(conn, alert_rows: list[dict]) -> None:
    """Attach related rule/update/source data with a bounded set of queries."""
    if not alert_rows:
        return

    alert_ids = list(dict.fromkeys(int(row["id"]) for row in alert_rows))
    event_ids = list(
        dict.fromkeys(int(row["event_id"]) for row in alert_rows if row.get("event_id") is not None)
    )
    matched_rules = defaultdict(list)
    updates_by_alert = defaultdict(list)
    sources_by_event = defaultdict(list)
    source_rows_seen = defaultdict(int)

    for row in alert_rows:
        row["matched_rules"] = matched_rules[row["id"]]
        row["updates"] = updates_by_alert[row["id"]]
        row["source_links"] = sources_by_event.get(row.get("event_id"), [])

    for batch in _chunks(alert_ids):
        placeholders = ",".join("?" for _ in batch)
        for item in conn.execute(
            f"""SELECT DISTINCT candidates.alert_id, r.id, r.name
                FROM (
                    SELECT a.id AS alert_id, a.rule_id AS rule_id
                    FROM alerts a WHERE a.id IN ({placeholders})
                    UNION
                    SELECT m.alert_id, m.rule_id
                    FROM alert_rule_matches m WHERE m.alert_id IN ({placeholders})
                ) candidates
                JOIN alert_rules r ON r.id=candidates.rule_id
                ORDER BY candidates.alert_id, r.id""",
            (*batch, *batch),
        ).fetchall():
            matched_rules[item["alert_id"]].append({"id": item["id"], "name": item["name"]})
        for item in conn.execute(
            f"""SELECT alert_id,id,occurred_at,severity,event_state,country_code,trigger,evidence
                FROM alert_updates WHERE alert_id IN ({placeholders})
                ORDER BY alert_id,occurred_at,id""",
            batch,
        ).fetchall():
            update = {
                key: item[key]
                for key in (
                    "id",
                    "occurred_at",
                    "severity",
                    "event_state",
                    "country_code",
                    "trigger",
                    "evidence",
                )
            }
            try:
                update["evidence"] = json.loads(update.get("evidence") or "{}")
            except (TypeError, ValueError):
                update["evidence"] = {}
            updates_by_alert[item["alert_id"]].append(update)

    for batch in _chunks(event_ids):
        placeholders = ",".join("?" for _ in batch)
        for item in conn.execute(
            f"""WITH source_candidates AS (
                    SELECT DISTINCT ea.event_id,ar.title,ar.url,ar.publisher,ar.published_at
                    FROM event_articles ea JOIN articles ar ON ar.id=ea.article_id
                    WHERE ea.event_id IN ({placeholders}) AND ar.url IS NOT NULL
                ), ranked_sources AS (
                    SELECT event_id,title,url,publisher,
                           ROW_NUMBER() OVER (
                               PARTITION BY event_id ORDER BY published_at DESC
                           ) AS source_rank
                    FROM source_candidates
                )
                SELECT event_id,title,url,publisher FROM ranked_sources
                WHERE source_rank <= 10 ORDER BY event_id,source_rank""",
            batch,
        ).fetchall():
            event_sources = sources_by_event[item["event_id"]]
            # Match the prior per-event query: SQL limited the first 10
            # non-NULL URLs before application-level HTTP(S) validation.
            source_rows_seen[item["event_id"]] += 1
            if source_rows_seen[item["event_id"]] > 10:
                continue
            if str(item["url"]).startswith(("https://", "http://")):
                event_sources.append(
                    {"title": item["title"], "url": item["url"], "publisher": item["publisher"]}
                )

    # The initial placeholders above reference empty lists for alerts without
    # any matching data; copy the now-populated mappings onto the response rows.
    for row in alert_rows:
        row["matched_rules"] = matched_rules[row["id"]]
        row["updates"] = updates_by_alert[row["id"]]
        row["source_links"] = sources_by_event.get(row.get("event_id"), [])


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
    for column, value in (
        ("e.country_code", country.upper() if country else None),
        ("e.category", category),
        ("a.rule_id", rule_id),
    ):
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
    if rows:
        detail_conn = get_connection()
        try:
            _load_listing_details(detail_conn, rows)
        finally:
            detail_conn.close()
    next_cursor = str(rows[-1]["id"]) if len(rows) == limit and rows else None
    return {"items": rows, "by_status": counts, "next_cursor": next_cursor}
