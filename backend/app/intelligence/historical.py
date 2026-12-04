"""Historical intelligence services built on the existing events/articles model.

All numerical results come from SQLite. Change and conflict detection is
deterministic; Ollama is not required to calculate historical facts.
"""
import re
from collections import Counter
from datetime import timezone
from urllib.parse import urlparse

from .clustering import haversine_distance_km

# Two events sharing only country/category are related only inside this window.
RELATED_WINDOW_SECONDS = 14 * 24 * 3600
from ..rag.timestamps import parse_timestamp, to_iso

# Metric-preserving patterns: "killed" and "injured" are different claims and
# must never be collapsed into one number, and a bare year in the text is not a
# casualty figure.
CLAIM_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("killed", re.compile(
        r"\b(\d{1,7})\s+(?:(?:people|persons|individuals|victims)\s+)?"
        r"(?:were\s+)?(?:reported\s+)?(?:killed|dead|died|deaths?|fatalities)\b", re.I)),
    ("injured", re.compile(
        r"\b(\d{1,7})\s+(?:(?:people|persons|individuals|victims)\s+)?"
        r"(?:were\s+)?(?:reported\s+)?(?:injured|wounded|hurt)\b", re.I)),
    ("missing", re.compile(
        r"\b(\d{1,7})\s+(?:(?:people|persons|individuals)\s+)?"
        r"(?:were\s+)?(?:reported\s+)?missing\b", re.I)),
    ("casualties", re.compile(r"\b(\d{1,7})\s+(?:total\s+)?casualties\b", re.I)),
    ("killed", re.compile(r"\b(?:killed|dead|deaths?|fatalities)\s*[:,-]?\s*(\d{1,7})\b", re.I)),
    ("injured", re.compile(r"\b(?:injured|wounded|injuries)\s*[:,-]?\s*(\d{1,7})\b", re.I)),
)


def _extract_metric_claims(text: str) -> list[dict]:
    """Return ``[{"claim_type": "casualties", "metric": "killed", "value": n}]``."""
    claims: list[dict] = []
    for metric, pattern in CLAIM_PATTERNS:
        for match in pattern.finditer(text or ""):
            value = int(match.group(1))
            # Years and implausible magnitudes are not casualty counts.
            if 1900 <= value <= 2100 and metric == "casualties":
                continue
            if value <= 0 or value > 1_000_000:
                continue
            claims.append({"claim_type": "casualties", "metric": metric, "value": value})
    return claims


def _article_text(row):
    return " ".join(str(row.get(k) or "") for k in ("title", "description"))


def _extract_claims(text):
    """Keep the backwards-compatible ``_extract_claims`` API."""
    return _extract_metric_claims(text)


def _domain(url, source):
    try:
        return (urlparse(url or "").hostname or "").lower().removeprefix("www.") or (source or "unknown")
    except ValueError:
        return source or "unknown"


def event_articles(conn, event_id):
    rows = conn.execute(
        """
        SELECT a.id article_id, a.title, a.description, a.url, a.source,
               a.published_at, e.event_time, e.title event_title,
               e.summary event_summary, e.category, e.country, e.country_code,
               e.latitude, e.longitude, e.importance, e.confidence,
               e.corroboration_level
        FROM articles a
        JOIN event_articles ea ON ea.article_id = a.id
        JOIN events e ON e.id = ea.event_id
        WHERE ea.event_id = ?
        ORDER BY COALESCE(a.published_at, e.event_time, e.created_at), a.id
        """,
        (event_id,),
    ).fetchall()
    return [dict(r) for r in rows]


def build_timeline(conn, event_id):
    rows = event_articles(conn, event_id)
    timeline = []
    for row in rows:
        timestamp = to_iso(row["published_at"]) or to_iso(row["event_time"])
        timeline.append({
            "timestamp": timestamp,
            "article_id": row["article_id"],
            "event_id": event_id,
            "source": row["source"] or _domain(row["url"], None),
            "domain": _domain(row["url"], row["source"]),
            "title": row["title"],
            "summary": row["description"] or row["event_summary"] or "",
            "event_status": "reported",
            "importance": row["importance"],
            "confidence": row["confidence"],
            "verification_status": row["corroboration_level"] or "insufficient_evidence",
            "location": {"country": row["country"], "country_code": row["country_code"],
                         "latitude": row["latitude"], "longitude": row["longitude"]},
            "category": row["category"],
            "changes": [],
            "evidence_reference": {"article_id": row["article_id"], "url": row["url"]},
        })
    return timeline


def source_diversity(conn, event_id):
    rows = event_articles(conn, event_id)
    domains = [_domain(r["url"], r["source"]) for r in rows if _domain(r["url"], r["source"])]
    timestamps = [parse_timestamp(r["published_at"]) or parse_timestamp(r["event_time"]) for r in rows]
    timestamps = [t for t in timestamps if t]
    first = min(timestamps).astimezone(timezone.utc).isoformat() if timestamps else None
    latest = max(timestamps).astimezone(timezone.utc).isoformat() if timestamps else None
    duration = (max(timestamps) - min(timestamps)).total_seconds() if len(timestamps) > 1 else 0
    return {
        "total_articles": len(rows),
        "unique_domains": len(set(domains)),
        "unique_sources": len(set((r["source"] or "").strip().lower() for r in rows if r["source"])),
        "independent_domain_count": len(set(domains)),
        "first_reported": first,
        "latest_reported": latest,
        "reporting_duration_seconds": int(duration),
        "domains": sorted(set(domains)),
    }


def detect_changes(conn, event_id):
    rows = event_articles(conn, event_id)
    changes = []
    previous = None
    for row in rows:
        text = _article_text(row)
        claims = _extract_claims(text)
        current = {"row": row, "claims": claims}
        if previous:
            prev_row = previous["row"]
            if claims and previous["claims"] and claims[0]["value"] != previous["claims"][0]["value"]:
                changes.append({"type": "casualty_change", "from": previous["claims"][0]["value"],
                                "to": claims[0]["value"], "article_id": row["article_id"]})
            if row["country_code"] and prev_row["country_code"] and row["country_code"] != prev_row["country_code"]:
                changes.append({"type": "location_change", "from": prev_row["country_code"],
                                "to": row["country_code"], "article_id": row["article_id"]})
        if re.search(r"\b(official|government|police|authorities)\b", text, re.I):
            changes.append({"type": "official_statement", "article_id": row["article_id"]})
        previous = current

    claims = []
    for row in rows:
        for claim in _extract_claims(_article_text(row)):
            claims.append({"article_id": row["article_id"], "source": row["source"],
                            "timestamp": to_iso(row["published_at"]) or to_iso(row["event_time"]),
                            **claim})
    for metric in ("killed", "injured", "missing", "casualties"):
        values = sorted({c["value"] for c in claims if c.get("metric") == metric})
        if len(values) > 1:
            changes.append({
                "type": "conflicting_information",
                "claim_type": "casualties",
                "metric": metric,
                "values": values,
                "claims": [c for c in claims if c.get("metric") == metric],
            })
    return changes, claims


def ensure_relationships(conn, event_id):
    event = conn.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
    if not event:
        return []
    rows = conn.execute(
        "SELECT * FROM events WHERE id != ? ORDER BY event_time DESC LIMIT 500", (event_id,)
    ).fetchall()
    relationships = []
    for other in rows:
        rel = None
        confidence = 0.0
        reason = None
        if event["latitude"] is not None and event["longitude"] is not None and other["latitude"] is not None and other["longitude"] is not None:
            distance = haversine_distance_km(event["latitude"], event["longitude"], other["latitude"], other["longitude"])
            if distance <= 100:
                rel, confidence, reason = "same_location", 0.88, f"Locations are approximately {distance:.1f} km apart."
        # Category/country similarity only implies a relationship when the two
        # events are also close in time; otherwise they are separate incidents
        # that happen to share metadata.
        within_window = False
        event_time = parse_timestamp(event["event_time"])
        other_time = parse_timestamp(other["event_time"])
        if event_time and other_time:
            within_window = abs((event_time - other_time).total_seconds()) <= RELATED_WINDOW_SECONDS

        if (not rel and within_window and event["category"]
                and event["category"] == other["category"]
                and event["country_code"] == other["country_code"]):
            rel, confidence, reason = "same_category", 0.78, "Both events share country and category within two weeks."
        if not rel and within_window and event["country_code"] and event["country_code"] == other["country_code"]:
            rel, confidence, reason = "same_country", 0.65, "Both events are attributed to the same country and are close in time."
        if rel:
            relationships.append({"event_id": other["id"], "relationship": rel,
                                  "confidence": confidence, "reason": reason,
                                  "title": other["title"], "category": other["category"],
                                  "country": other["country"], "event_time": to_iso(other["event_time"])})
    return relationships[:20]


# Canonical event-occurrence expression (Historical Explorer, brief
# §4.3/§14): occurrence time first, legacy event_time second, and never
# the ingestion timestamp. Events whose occurrence time is unknown are
# excluded from historical windows rather than silently re-dated to
# when the platform happened to collect them.
OCCURRENCE = "COALESCE(e.occurred_at, e.event_time)"


def historical_stats(conn, start, end, country=None, region_codes=None, category=None):
    conditions = [f"julianday({OCCURRENCE}) >= julianday(?)",
                  f"julianday({OCCURRENCE}) < julianday(?)"]
    params = [start, end]
    if country:
        conditions.append("e.country_code = ?")
        params.append(country)
    if region_codes:
        conditions.append("e.country_code IN (%s)" % ",".join("?" * len(region_codes)))
        params.extend(region_codes)
    if category:
        conditions.append("e.category = ?")
        params.append(category)
    where = " AND ".join(conditions)
    summary = conn.execute(
        f"""SELECT COUNT(*) events, COALESCE(SUM(e.article_count),0) articles,
                   AVG(e.importance) average_importance,
                   AVG(e.confidence) average_confidence,
                   COUNT(e.confidence) confidence_scored,
                   COUNT(DISTINCT e.country_code) countries,
                   COUNT(CASE WHEN e.importance >= 8 THEN 1 END) major_events
            FROM events e WHERE {where}""", params).fetchone()
    categories = conn.execute(
        f"SELECT e.category, COUNT(*) count FROM events e WHERE {where} GROUP BY e.category ORDER BY count DESC", params).fetchall()
    countries = conn.execute(
        f"SELECT e.country_code, e.country, COUNT(*) count FROM events e WHERE {where} GROUP BY e.country_code, e.country ORDER BY count DESC LIMIT 20", params).fetchall()
    return {"summary": dict(summary), "categories": [dict(x) for x in categories],
            "countries": [dict(x) for x in countries]}


def compare_periods(conn, period_a, period_b, scope=None):
    scope = scope or {}
    a = historical_stats(conn, period_a["start"], period_a["end"], scope.get("country"), scope.get("region_codes"), scope.get("category"))
    b = historical_stats(conn, period_b["start"], period_b["end"], scope.get("country"), scope.get("region_codes"), scope.get("category"))
    def delta(key):
        return (b["summary"].get(key) or 0) - (a["summary"].get(key) or 0)
    return {
        "period_a": a, "period_b": b,
        "summary": {"events_change": delta("events"), "articles_change": delta("articles"),
                    "major_events_change": delta("major_events"),
                    "average_importance_change": round(delta("average_importance"), 3),
                    "average_confidence_change": round(delta("average_confidence"), 3)},
        "category_changes": _merge_deltas(a["categories"], b["categories"], "category"),
        "country_changes": _merge_deltas(a["countries"], b["countries"], "country_code"),
    }


def _merge_deltas(a, b, key):
    left = {x[key]: x["count"] for x in a}
    right = {x[key]: x["count"] for x in b}
    return [{"key": k, "before": left.get(k, 0), "after": right.get(k, 0), "change": right.get(k, 0)-left.get(k, 0)}
            for k in sorted(set(left)|set(right), key=lambda x: -(right.get(x, 0)))]


# ----------------------------------------------------------------------
# Historical Event Explorer (brief Phase 1)
# ----------------------------------------------------------------------

from ..rag.countries import COUNTRY_CONTINENTS

REGION_CODES: dict[str, list[str]] = {}
for _code, _continent in COUNTRY_CONTINENTS.items():
    REGION_CODES.setdefault(_continent, []).append(_code)
REGIONS = sorted(REGION_CODES)

# Whitelisted sort keys — client input never reaches SQL unvalidated.
EXPLORER_SORTS = {
    "event_date": OCCURRENCE,
    "importance": "e.importance",
    "confidence": "e.confidence",
    # Reporting volume = stored linked-article count, the same figure
    # the rest of the platform reports.
    "reporting_volume": "COALESCE(e.article_count, 0)",
    "recently_updated": "COALESCE(e.updated_at, e.created_at)",
}


def _like_pattern(term: str) -> str:
    escaped = term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


def _explorer_where(f: dict, exclude: str | None = None):
    """Build the shared WHERE for items, totals, stats, trend, facets.

    Every explorer widget uses these exact predicates so a KPI can never
    disagree with the result list (brief §9). ``exclude`` drops one
    filter group so a facet list is not narrowed by its own selection.
    """
    conditions = [f"julianday({OCCURRENCE}) >= julianday(?)",
                  f"julianday({OCCURRENCE}) < julianday(?)"]
    params: list = [f["start"], f["end"]]

    if f.get("search"):
        pattern = _like_pattern(f["search"])
        conditions.append(
            "(e.title LIKE ? ESCAPE '\\' OR e.summary LIKE ? ESCAPE '\\'"
            " OR e.country LIKE ? ESCAPE '\\' OR e.location_text LIKE ? ESCAPE '\\'"
            " OR EXISTS (SELECT 1 FROM event_articles sx JOIN articles sa"
            "             ON sa.id = sx.article_id"
            "             WHERE sx.event_id = e.id"
            "               AND (sa.title LIKE ? ESCAPE '\\'"
            "                    OR sa.description LIKE ? ESCAPE '\\'))"
            " OR EXISTS (SELECT 1 FROM event_entity_mentions sm JOIN entities se"
            "             ON se.id = sm.entity_id"
            "             WHERE sm.event_id = e.id AND se.name LIKE ? ESCAPE '\\'))"
        )
        params.extend([pattern] * 7)
    if exclude != "geo":
        codes = list(f.get("countries") or [])
        for region in f.get("regions") or []:
            codes.extend(REGION_CODES.get(region, []))
        codes = sorted(set(codes))
        if codes:
            conditions.append("e.country_code IN (%s)" % ",".join("?" * len(codes)))
            params.extend(codes)
    if exclude != "categories" and f.get("categories"):
        cats = list(f["categories"])
        conditions.append("e.category IN (%s)" % ",".join("?" * len(cats)))
        params.extend(cats)
    if exclude != "actors" and f.get("actors"):
        actors = list(f["actors"])
        conditions.append(
            "EXISTS (SELECT 1 FROM event_entity_mentions am"
            " WHERE am.event_id = e.id AND am.entity_id IN (%s))"
            % ",".join("?" * len(actors))
        )
        params.extend(actors)
    if exclude != "sources" and f.get("sources"):
        sources = list(f["sources"])
        conditions.append(
            "EXISTS (SELECT 1 FROM event_articles xa JOIN articles xa2"
            " ON xa2.id = xa.article_id"
            " WHERE xa.event_id = e.id AND xa2.source IN (%s))"
            % ",".join("?" * len(sources))
        )
        params.extend(sources)
    if f.get("min_importance") is not None:
        conditions.append("e.importance >= ?")
        params.append(f["min_importance"])
    if f.get("min_confidence") is not None:
        # Missing confidence is not zero: unscored events are excluded
        # from a confidence floor, and the UI says so.
        conditions.append("e.confidence IS NOT NULL AND e.confidence >= ?")
        params.append(f["min_confidence"])
    return " AND ".join(conditions), params


def _facet(conn, f, exclude, sql_template):
    where, params = _explorer_where(f, exclude=exclude)
    rows = conn.execute(sql_template.format(where=where), params).fetchall()
    return [dict(r) for r in rows]


def explore_history(conn, f: dict) -> dict:
    sort_key = f.get("sort") or "event_date"
    direction = "ASC" if (f.get("direction") or "desc").lower() == "asc" else "DESC"
    sort_expr = EXPLORER_SORTS[sort_key]
    where, params = _explorer_where(f)

    total = conn.execute(
        f"SELECT COUNT(*) total FROM events e WHERE {where}", params
    ).fetchone()["total"]

    page = max(1, int(f.get("page") or 1))
    page_size = min(100, max(1, int(f.get("page_size") or 25)))
    offset = (page - 1) * page_size
    rows = conn.execute(
        f"""SELECT e.id, e.title, e.summary, e.category, e.subcategory,
                   e.country, e.country_code, e.location_text,
                   {OCCURRENCE} occurred_at, e.occurred_at_precision,
                   e.importance, e.severity, e.confidence,
                   COALESCE(e.article_count, 0) reporting_volume,
                   e.updated_at, e.created_at
            FROM events e WHERE {where}
            ORDER BY ({sort_expr} IS NULL) ASC, {sort_expr} {direction}, e.id {direction}
            LIMIT ? OFFSET ?""",
        [*params, page_size, offset],
    ).fetchall()
    items = [dict(r) for r in rows]

    # Article-source attribution for the page, one batched query.
    if items:
        ids = [item["id"] for item in items]
        source_rows = conn.execute(
            """SELECT ea.event_id, a.source, COUNT(*) n
               FROM event_articles ea JOIN articles a ON a.id = ea.article_id
               WHERE ea.event_id IN (%s) AND a.source IS NOT NULL AND a.source != ''
               GROUP BY ea.event_id, a.source ORDER BY n DESC""" % ",".join("?" * len(ids)),
            ids,
        ).fetchall()
        by_event: dict[int, list[str]] = {}
        for row in source_rows:
            bucket = by_event.setdefault(row["event_id"], [])
            if len(bucket) < 5:
                bucket.append(row["source"])
        for item in items:
            item["sources"] = by_event.get(item["id"], [])

    summary = conn.execute(
        f"""SELECT COUNT(*) events, COALESCE(SUM(COALESCE(e.article_count,0)),0) articles,
                   AVG(e.importance) average_importance,
                   AVG(e.confidence) average_confidence,
                   COUNT(e.confidence) confidence_scored,
                   COUNT(DISTINCT e.country_code) countries,
                   COUNT(CASE WHEN e.importance >= 8 THEN 1 END) major_events
            FROM events e WHERE {where}""", params).fetchone()
    summary = dict(summary)
    total_events = summary["events"] or 0
    summary["confidence_coverage"] = (
        round(summary["confidence_scored"] / total_events, 3) if total_events else 0.0
    )
    # Severity distribution over the same window (Analyse overview).
    # Thresholds are the canonical product bands (frontend
    # SEVERITY_BANDS: critical 8.5, high 6.5, moderate 4.5, low 2.5);
    # unassessed severity is counted separately, never folded into the
    # lowest band.
    bands = conn.execute(
        f"""SELECT COUNT(CASE WHEN e.severity >= 8.5 THEN 1 END) critical,
                   COUNT(CASE WHEN e.severity >= 6.5 AND e.severity < 8.5 THEN 1 END) high,
                   COUNT(CASE WHEN e.severity >= 4.5 AND e.severity < 6.5 THEN 1 END) moderate,
                   COUNT(CASE WHEN e.severity >= 2.5 AND e.severity < 4.5 THEN 1 END) low,
                   COUNT(CASE WHEN e.severity < 2.5 THEN 1 END) minimal,
                   COUNT(CASE WHEN e.severity IS NULL THEN 1 END) unassessed
            FROM events e WHERE {where}""", params).fetchone()
    summary["severity_bands"] = dict(bands)

    trend = conn.execute(
        f"""SELECT substr({OCCURRENCE}, 1, 10) day, COUNT(*) events,
                   COALESCE(SUM(COALESCE(e.article_count,0)),0) articles
            FROM events e WHERE {where} GROUP BY day ORDER BY day""", params).fetchall()

    facets = {
        "countries": _facet(conn, f, "geo",
            "SELECT e.country_code code, e.country name, COUNT(*) count FROM events e"
            " WHERE {where} AND e.country_code IS NOT NULL"
            " GROUP BY e.country_code, e.country ORDER BY count DESC, name LIMIT 250"),
        "categories": _facet(conn, f, "categories",
            "SELECT e.category category, COUNT(*) count FROM events e"
            " WHERE {where} AND e.category IS NOT NULL"
            " GROUP BY e.category ORDER BY count DESC LIMIT 100"),
        "sources": _facet(conn, f, "sources",
            "SELECT a.source source, COUNT(DISTINCT ea.event_id) count"
            " FROM event_articles ea JOIN articles a ON a.id = ea.article_id"
            " JOIN events e ON e.id = ea.event_id"
            " WHERE {where} AND a.source IS NOT NULL AND a.source != ''"
            " GROUP BY a.source ORDER BY count DESC LIMIT 50"),
        "actors": _facet(conn, f, "actors",
            "SELECT ent.id id, ent.name name, COUNT(DISTINCT m.event_id) count"
            " FROM event_entity_mentions m JOIN entities ent ON ent.id = m.entity_id"
            " JOIN events e ON e.id = m.event_id"
            " WHERE {where} GROUP BY ent.id, ent.name ORDER BY count DESC, name LIMIT 100"),
        "regions": REGIONS,
    }

    without_time = conn.execute(
        "SELECT COUNT(*) n FROM events WHERE occurred_at IS NULL AND event_time IS NULL"
    ).fetchone()["n"]

    return {
        "start": f["start"], "end": f["end"],
        "total": total, "page": page, "page_size": page_size,
        "total_pages": (total + page_size - 1) // page_size if total else 0,
        "items": items,
        "statistics": {"summary": summary},
        "trend": [dict(r) for r in trend],
        "facets": facets,
        "data_quality": {"events_without_occurrence_time": without_time},
    }


def event_momentum(conn, event_id):
    rows = event_articles(conn, event_id)
    if len(rows) < 2:
        return {"state": "insufficient_data", "report_counts": [], "message": "At least two reports are required."}
    buckets = Counter()
    for row in rows:
        ts = parse_timestamp(row["published_at"]) or parse_timestamp(row["event_time"])
        if ts:
            buckets[ts.strftime("%Y-%m-%d %H:00")] += 1
    counts = list(buckets.values())
    if len(counts) < 2:
        state = "insufficient_data"
    elif counts[-1] > counts[0]:
        state = "increasing"
    elif counts[-1] < counts[0]:
        state = "declining"
    else:
        state = "stable"
    return {"state": state, "report_counts": [{"timestamp": k, "count": v} for k, v in sorted(buckets.items())],
            "message": f"Reporting activity is {state} during the observed period."}


def event_history(conn, event_id):
    timeline = build_timeline(conn, event_id)
    changes, claims = detect_changes(conn, event_id)
    diversity = source_diversity(conn, event_id)
    momentum = event_momentum(conn, event_id)
    relationships = ensure_relationships(conn, event_id)
    for item in timeline:
        item["changes"] = [c for c in changes if c.get("article_id") == item["article_id"]]
    return {"event_id": event_id, "timeline": timeline, "changes": changes,
            "claims": claims, "conflicting_reports": any(c["type"] == "conflicting_information" for c in changes),
            "source_diversity": diversity, "momentum": momentum,
            "related_events": relationships}
