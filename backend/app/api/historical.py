from datetime import timezone

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from ..database.db import get_connection
from ..intelligence.historical import compare_periods, event_history, historical_stats
from ..rag.timestamps import parse_timestamp

router = APIRouter(prefix="/api/intelligence", tags=["historical-intelligence"])


def _date(value: str, field: str):
    parsed = parse_timestamp(value)
    if not parsed:
        raise HTTPException(status_code=422, detail=f"Invalid {field} timestamp")
    return parsed.astimezone(timezone.utc).isoformat()


def _csv(value: str | None) -> list[str]:
    if not value:
        return []
    return [part.strip() for part in value.split(",") if part.strip()]


@router.get("/explore")
def explore(
    start: str,
    end: str,
    search: str | None = Query(None, max_length=200),
    countries: str | None = None,
    regions: str | None = None,
    categories: str | None = None,
    actors: str | None = None,
    sources: str | None = None,
    min_importance: float | None = Query(None, ge=0, le=10),
    min_confidence: float | None = Query(None, ge=0, le=1),
    sort: str = "event_date",
    direction: str = "desc",
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
):
    """Historical Event Explorer: one filtered scope drives the result
    page, the totals, the statistics, the trend and the facets, so the
    dashboard can never show numbers from different filters."""
    from ..intelligence.historical import EXPLORER_SORTS, REGIONS, explore_history

    start_iso, end_iso = _date(start, "start"), _date(end, "end")
    if parse_timestamp(start_iso) >= parse_timestamp(end_iso):
        raise HTTPException(status_code=422, detail="start must be earlier than end")
    if sort not in EXPLORER_SORTS:
        raise HTTPException(status_code=422, detail=f"Unsupported sort: {sort}")
    if direction not in ("asc", "desc"):
        raise HTTPException(status_code=422, detail="direction must be asc or desc")

    country_codes = [code.upper() for code in _csv(countries)]
    for code in country_codes:
        if len(code) != 2 or not code.isalpha():
            raise HTTPException(status_code=422, detail=f"Invalid country code: {code}")
    region_names = _csv(regions)
    unknown_regions = [name for name in region_names if name not in REGIONS]
    if unknown_regions:
        raise HTTPException(status_code=422, detail=f"Unknown region: {unknown_regions[0]}")
    actor_ids = []
    for raw in _csv(actors):
        try:
            actor_ids.append(int(raw))
        except ValueError:
            raise HTTPException(status_code=422, detail=f"Invalid actor id: {raw}") from None

    filters = {
        "start": start_iso, "end": end_iso,
        "search": (search or "").strip() or None,
        "countries": country_codes, "regions": region_names,
        "categories": _csv(categories), "actors": actor_ids,
        "sources": _csv(sources),
        "min_importance": min_importance, "min_confidence": min_confidence,
        "sort": sort, "direction": direction,
        "page": page, "page_size": page_size,
    }
    conn = get_connection()
    try:
        return explore_history(conn, filters)
    finally:
        conn.close()


@router.get("/history")
def history(start: str, end: str, country: str | None = None,
            category: str | None = None, limit: int = Query(50, ge=1, le=200)):
    start_iso, end_iso = _date(start, "start"), _date(end, "end")
    if parse_timestamp(start_iso) >= parse_timestamp(end_iso):
        raise HTTPException(status_code=422, detail="start must be earlier than end")
    conn = get_connection()
    try:
        stats = historical_stats(conn, start_iso, end_iso, country=country, category=category)
        rows = conn.execute(
            """SELECT e.id, e.title, e.summary, e.category, e.country, e.country_code,
                      e.importance, e.confidence, e.event_time
               FROM events e
               WHERE julianday(COALESCE(e.occurred_at, e.event_time)) >= julianday(?)
                 AND julianday(COALESCE(e.occurred_at, e.event_time)) < julianday(?)
                 AND (? IS NULL OR e.country_code = ?)
                 AND (? IS NULL OR e.category = ?)
               ORDER BY e.importance DESC, COALESCE(e.occurred_at, e.event_time) DESC LIMIT ?""",
            (start_iso, end_iso, country, country, category, category, limit),
        ).fetchall()
        return {"start": start_iso, "end": end_iso, "statistics": stats,
                "events": [dict(r) for r in rows]}
    finally:
        conn.close()


@router.get("/trends")
def trends(start: str, end: str, country: str | None = None, category: str | None = None):
    start_iso, end_iso = _date(start, "start"), _date(end, "end")
    conn = get_connection()
    try:
        rows = conn.execute(
            """SELECT substr(COALESCE(e.occurred_at, e.event_time),1,10) day,
                      COUNT(*) events, COALESCE(SUM(e.article_count),0) articles,
                      ROUND(AVG(e.importance),2) average_importance
               FROM events e
               WHERE julianday(COALESCE(e.occurred_at, e.event_time)) >= julianday(?)
                 AND julianday(COALESCE(e.occurred_at, e.event_time)) < julianday(?)
                 AND (? IS NULL OR e.country_code = ?)
                 AND (? IS NULL OR e.category = ?)
               GROUP BY day ORDER BY day""",
            (start_iso, end_iso, country, country, category, category),
        ).fetchall()
        return {"start": start_iso, "end": end_iso, "trend": [dict(r) for r in rows]}
    finally:
        conn.close()


@router.get("/categories/history")
def category_history(start: str, end: str):
    start_iso, end_iso = _date(start, "start"), _date(end, "end")
    conn = get_connection()
    try:
        rows = conn.execute(
            """SELECT category, substr(COALESCE(occurred_at, event_time),1,10) day, COUNT(*) count
               FROM events
               WHERE julianday(COALESCE(occurred_at, event_time)) >= julianday(?)
                 AND julianday(COALESCE(occurred_at, event_time)) < julianday(?)
               GROUP BY category, day ORDER BY day, count DESC""",
            (start_iso, end_iso),
        ).fetchall()
        return {"trend": [dict(r) for r in rows]}
    finally:
        conn.close()


@router.get("/countries/history")
def countries_history(start: str, end: str, limit: int = Query(20, ge=1, le=100)):
    start_iso, end_iso = _date(start, "start"), _date(end, "end")
    conn = get_connection()
    try:
        rows = conn.execute(
            """SELECT country_code, country, COUNT(*) events, COALESCE(SUM(article_count),0) articles,
                      COUNT(DISTINCT category) categories
               FROM events
               WHERE julianday(COALESCE(occurred_at, event_time)) >= julianday(?)
                 AND julianday(COALESCE(occurred_at, event_time)) < julianday(?)
               GROUP BY country_code, country ORDER BY events DESC LIMIT ?""",
            (start_iso, end_iso, limit),
        ).fetchall()
        return {"countries": [dict(r) for r in rows]}
    finally:
        conn.close()


class Period(BaseModel):
    start: str
    end: str


class CompareRequest(BaseModel):
    period_a: Period
    period_b: Period
    scope: dict = Field(default_factory=dict)


@router.post("/compare")
def compare(request: CompareRequest):
    a = {"start": _date(request.period_a.start, "period_a.start"),
         "end": _date(request.period_a.end, "period_a.end")}
    b = {"start": _date(request.period_b.start, "period_b.start"),
         "end": _date(request.period_b.end, "period_b.end")}
    if parse_timestamp(a["start"]) >= parse_timestamp(a["end"]) or parse_timestamp(b["start"]) >= parse_timestamp(b["end"]):
        raise HTTPException(status_code=422, detail="Each period start must be earlier than its end")
    conn = get_connection()
    try:
        return compare_periods(conn, a, b, request.scope)
    finally:
        conn.close()


@router.get("/events/{event_id}/timeline")
def event_timeline(event_id: int):
    conn = get_connection()
    try:
        if not conn.execute("SELECT 1 FROM events WHERE id = ?", (event_id,)).fetchone():
            raise HTTPException(status_code=404, detail="Event not found")
        return event_history(conn, event_id)
    finally:
        conn.close()


@router.get("/events/{event_id}/related")
def related_events(event_id: int):
    conn = get_connection()
    try:
        if not conn.execute("SELECT 1 FROM events WHERE id = ?", (event_id,)).fetchone():
            raise HTTPException(status_code=404, detail="Event not found")
        return {"event_id": event_id, "related_events": event_history(conn, event_id)["related_events"]}
    finally:
        conn.close()


@router.get("/events/{event_id}/sources")
def event_sources(event_id: int):
    conn = get_connection()
    try:
        if not conn.execute("SELECT 1 FROM events WHERE id = ?", (event_id,)).fetchone():
            raise HTTPException(status_code=404, detail="Event not found")
        history = event_history(conn, event_id)
        return {"event_id": event_id, "source_diversity": history["source_diversity"],
                "sources": history["timeline"]}
    finally:
        conn.close()
