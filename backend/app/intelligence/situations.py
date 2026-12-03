"""Situation intelligence (master plan Phase 2).

A *situation* is a developing real-world development composed of
DISTINCT events that belong together: demonstrations in a city,
transport disruption in the same region, a government emergency
announcement, protests in nearby cities, connectivity loss, police
deployments. Showing those as six unrelated events hides the story;
merging them into one event would destroy evidence. Situations are
the middle layer: events keep their identity, sources and scores,
and the situation links them with an explainable reason.

Discovery reuses the explainable event matcher
(`clustering.compare_events`) plus a shared-actor rule, and groups
with union-find. Every aggregate (severity, confidence, extent,
status) is recomputed from member events and carries its reason, so
an analyst can always see *why* the system believes something.
Analyst corrections (attach/detach/merge/split/status/notes) are
audited in `situation_history`.
"""

from __future__ import annotations

import json
from collections import Counter
from datetime import datetime, timedelta, timezone

from .clustering import RELATED_EVENT, SAME_EVENT, SIMILAR_EVENT, compare_events
from .normalize_time import parse_timestamp

STATUSES = (
    "emerging",
    "developing",
    "escalating",
    "stabilizing",
    "monitoring",
    "resolved",
)
# Statuses an analyst sets deliberately; auto-suggestion never
# overrides them on re-discovery.
MANUAL_STATUSES = {"resolved", "monitoring"}
_LINK_DECISIONS = {SAME_EVENT, RELATED_EVENT, SIMILAR_EVENT}
_SHARED_ACTOR_WINDOW = timedelta(days=7)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _event_time(row) -> datetime | None:
    for key in ("occurred_at", "event_time", "first_seen_at", "created_at"):
        parsed = parse_timestamp(row[key]) if row[key] else None
        if parsed:
            return parsed
    return None


def _event_view(row) -> dict:
    return {
        "id": row["id"],
        "title": row["title"],
        "summary": row["summary"],
        "category": row["category"],
        "country_code": row["country_code"],
        "latitude": row["latitude"],
        "longitude": row["longitude"],
        "location_precision": row["location_precision"],
        "event_time": row["occurred_at"] or row["event_time"],
        "published_at": row["first_seen_at"],
    }


def _shared_actor_link(left, right, shared_entities: int) -> bool:
    """Shared actor + same country + within a week: the six-events
    pattern (protests, police deployment, emergency announcement all
    naming the same services/city actors) links even when categories
    differ and headlines share few tokens."""
    if shared_entities < 1:
        return False
    if not left["country_code"] or left["country_code"] != right["country_code"]:
        return False
    lt, rt = _event_time(left), _event_time(right)
    if lt and rt and abs(lt - rt) > _SHARED_ACTOR_WINDOW:
        return False
    return True


def discover_situations(conn, *, days: int = 14, user_id: int | None = None) -> dict:
    """Group recent distinct events into situations. Idempotent:
    groups that overlap an existing situation update it in place."""
    since = (_now() - timedelta(days=days)).isoformat()
    rows = conn.execute(
        """
        SELECT * FROM events
        WHERE COALESCE(occurred_at, event_time, first_seen_at, created_at) >= ?
        ORDER BY COALESCE(occurred_at, event_time, first_seen_at, created_at)
        """,
        (since,),
    ).fetchall()
    rows = [dict(r) for r in rows]
    by_id = {r["id"]: r for r in rows}

    # Shared actors per event.
    actors: dict[int, set[int]] = {}
    for mention in conn.execute(
        "SELECT event_id, entity_id FROM event_entity_mentions"
    ).fetchall():
        if mention["event_id"] in by_id:
            actors.setdefault(mention["event_id"], set()).add(mention["entity_id"])

    # Union-find over link decisions. Pairwise comparison is bounded
    # by country buckets (plus a country-less bucket keyed by
    # category), so this stays cheap on single-node data volumes.
    parent = {r["id"]: r["id"] for r in rows}

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a, b):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra

    link_evidence: dict[tuple[int, int], dict] = {}
    buckets: dict[str, list[dict]] = {}
    for row in rows:
        key = row["country_code"] or f"cat:{row['category']}"
        buckets.setdefault(key, []).append(row)
    for bucket in buckets.values():
        for i, left in enumerate(bucket):
            for right in bucket[i + 1 :]:
                shared = len(
                    actors.get(left["id"], set()) & actors.get(right["id"], set())
                )
                match = compare_events(_event_view(left), _event_view(right))
                if match.decision in _LINK_DECISIONS:
                    union(left["id"], right["id"])
                    link_evidence[(left["id"], right["id"])] = {
                        "relationship": match.decision,
                        "confidence": round(match.score, 3),
                        "reason": match.reason,
                        "signals": match.signals,
                    }
                elif _shared_actor_link(left, right, shared):
                    union(left["id"], right["id"])
                    link_evidence[(left["id"], right["id"])] = {
                        "relationship": RELATED_EVENT,
                        "confidence": 0.55,
                        "reason": f"Shared actor(s) ({shared}) in the same country within 7 days",
                        "signals": [{"signal": "shared_actor", "value": shared}],
                    }

    groups: dict[int, list[int]] = {}
    for row in rows:
        groups.setdefault(find(row["id"]), []).append(row["id"])

    created = updated = 0
    situation_ids: list[int] = []
    for member_ids in groups.values():
        if len(member_ids) < 2:
            continue
        member_set = set(member_ids)
        existing = _find_overlapping_situation(conn, member_set)
        if existing:
            situation_id = existing
            before = _situation_snapshot(conn, situation_id)
            _attach_events(conn, situation_id, member_ids, link_evidence, user_id)
            recompute_situation(conn, situation_id)
            after = _situation_snapshot(conn, situation_id)
            _record_discovery_changes(conn, situation_id, before, after, user_id)
            updated += 1
        else:
            members = [by_id[i] for i in member_ids]
            situation_id = _insert_situation(
                conn,
                title=_situation_title(members),
                user_id=user_id,
            )
            _attach_events(conn, situation_id, member_ids, link_evidence, user_id)
            recompute_situation(conn, situation_id)
            _history(conn, situation_id, user_id, "discovered", {
                "event_ids": sorted(member_set),
                "reason": "Automatic discovery grouped related events (linked, not merged)",
            })
            created += 1
        situation_ids.append(situation_id)

    conn.commit()
    return {
        "created": created,
        "updated": updated,
        "situations": sorted(situation_ids),
        "events_considered": len(rows),
    }


def _find_overlapping_situation(conn, member_set: set[int]) -> int | None:
    if not member_set:
        return None
    placeholders = ",".join("?" * len(member_set))
    row = conn.execute(
        f"""
        SELECT situation_id, COUNT(*) AS overlap FROM situation_events
        WHERE event_id IN ({placeholders})
          AND situation_id IN (SELECT id FROM situations WHERE merged_into_id IS NULL)
        GROUP BY situation_id ORDER BY overlap DESC LIMIT 1
        """,
        tuple(member_set),
    ).fetchone()
    if row and row["overlap"] >= 2:
        return row["situation_id"]
    return None


def _situation_snapshot(conn, situation_id: int) -> dict:
    member_ids = {
        r["event_id"]
        for r in conn.execute(
            "SELECT event_id FROM situation_events WHERE situation_id = ?",
            (situation_id,),
        ).fetchall()
    }
    countries = {
        r["country_code"]
        for r in conn.execute(
            "SELECT DISTINCT e.country_code FROM events e "
            "JOIN situation_events se ON se.event_id = e.id "
            "WHERE se.situation_id = ? AND e.country_code IS NOT NULL",
            (situation_id,),
        ).fetchall()
    }
    entity_ids = {
        r["entity_id"]
        for r in conn.execute(
            "SELECT DISTINCT m.entity_id FROM event_entity_mentions m "
            "JOIN situation_events se ON se.event_id = m.event_id "
            "WHERE se.situation_id = ?",
            (situation_id,),
        ).fetchall()
    }
    return {"events": member_ids, "countries": countries, "actors": entity_ids}


def _record_discovery_changes(conn, situation_id, before, after, user_id) -> None:
    new_events = sorted(after["events"] - before["events"])
    if new_events:
        _history(conn, situation_id, user_id, "new_events", {"event_ids": new_events})
    new_countries = sorted(after["countries"] - before["countries"])
    if new_countries:
        _history(conn, situation_id, user_id, "geographic_expansion",
                 {"country_codes": new_countries})
    new_actors = sorted(after["actors"] - before["actors"])
    if new_actors:
        _history(conn, situation_id, user_id, "new_actors", {"entity_ids": new_actors})


def _insert_situation(conn, *, title: str, user_id: int | None) -> int:
    cursor = conn.execute(
        "INSERT INTO situations (title, created_by) VALUES (?, ?)",
        (title, user_id),
    )
    return cursor.lastrowid


def _attach_events(conn, situation_id, event_ids, link_evidence, user_id) -> None:
    for event_id in event_ids:
        evidence = None
        for (a, b), item in link_evidence.items():
            if event_id in (a, b):
                evidence = item
                break
        conn.execute(
            """
            INSERT OR IGNORE INTO situation_events
                (situation_id, event_id, relationship, confidence, reason, signals, added_by)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                situation_id,
                event_id,
                (evidence or {}).get("relationship", RELATED_EVENT),
                (evidence or {}).get("confidence"),
                (evidence or {}).get("reason", "Grouped by situation discovery"),
                json.dumps((evidence or {}).get("signals", [])),
                user_id,
            ),
        )


def _situation_title(members: list[dict]) -> str:
    ranked = sorted(
        members,
        key=lambda r: (r["severity"] or 0, r["importance"] or 0),
        reverse=True,
    )
    top = ranked[0]
    country = top["country"] or top["country_code"]
    category = (top["category"] or "events").replace("_", " ")
    if country:
        return f"{country}: developing {category} situation"
    return (top["title"] or "Developing situation")[:120]


def _auto_summary(members: list[dict], countries: list[str]) -> str:
    times = [t for t in (_event_time(r) for r in members) if t]
    span = ""
    if times:
        span = f" between {min(times).date().isoformat()} and {max(times).date().isoformat()}"
    place = f" across {', '.join(countries)}" if countries else ""
    top = sorted(members, key=lambda r: (r["severity"] or 0), reverse=True)[0]
    return (
        f"{len(members)} related events{place}{span}. "
        f"Most severe report: “{top['title']}”. "
        "Summary generated from member events; open an event for its sources and evidence."
    )


def suggest_status(members: list[dict], now: datetime | None = None) -> tuple[str, str]:
    """Explainable lifecycle suggestion from member-event timing and
    severity trend. Never 'resolved' — resolution needs evidence an
    analyst confirms, and a drop in coverage is not resolution."""
    now = now or _now()
    if not members:
        return "emerging", "No member events yet"
    times = sorted(t for t in (_event_time(r) for r in members) if t)
    if not times:
        return "developing", "Member events have no usable timestamps"
    last = times[-1]
    age_hours = (now - last).total_seconds() / 3600
    if age_hours > 72:
        return "monitoring", f"No member events for {int(age_hours)}h; monitoring, not resolved — silence is not resolution"
    first = times[0]
    if (last - first) < timedelta(hours=48) and len(members) >= 2:
        recent = [r for r in members if (_event_time(r) or last) >= last - timedelta(hours=24)]
        earlier = [r for r in members if (_event_time(r) or last) < last - timedelta(hours=24)]
        recent_sev = max((r["severity"] or 0) for r in recent) if recent else 0
        earlier_sev = max((r["severity"] or 0) for r in earlier) if earlier else 0
        if earlier and recent_sev >= earlier_sev + 1:
            return "escalating", f"Severity rose from {earlier_sev} to {recent_sev} in the last 24h"
        return "emerging", f"{len(members)} related events within {int((last - first).total_seconds() // 3600)}h"
    mid = first + (last - first) / 2
    early_count = sum(1 for t in times if t <= mid)
    late_count = len(times) - early_count
    if late_count <= max(1, early_count // 2):
        return "stabilizing", f"Event rate declining ({early_count} early vs {late_count} recent)"
    return "developing", f"{len(members)} events over {int((last - first).total_seconds() // 3600)}h and still active"


def recompute_situation(conn, situation_id: int) -> dict:
    members = [
        dict(r)
        for r in conn.execute(
            "SELECT e.* FROM events e JOIN situation_events se ON se.event_id = e.id "
            "WHERE se.situation_id = ?",
            (situation_id,),
        ).fetchall()
    ]
    row = conn.execute(
        "SELECT * FROM situations WHERE id = ?", (situation_id,)
    ).fetchone()
    if row is None:
        raise ValueError(f"situation {situation_id} not found")
    countries = sorted({r["country_code"] for r in members if r["country_code"]})
    categories = sorted({r["category"] for r in members if r["category"]})
    severities = [r["severity"] for r in members if r["severity"] is not None]
    confidences = [r["confidence"] for r in members if r["confidence"] is not None]
    times = [t for t in (_event_time(r) for r in members) if t]
    sources = sum(
        (r["unique_source_count"] or r["source_count"] or 0) for r in members
    )
    primary = None
    if countries:
        primary = Counter(r["country_code"] for r in members if r["country_code"]).most_common(1)[0][0]

    status, reason = row["status"], row["status_reason"]
    if status not in MANUAL_STATUSES:
        status, reason = suggest_status(members)

    conn.execute(
        """
        UPDATE situations SET severity = ?, confidence = ?,
            primary_country_code = ?, country_codes = ?, categories = ?,
            event_count = ?, source_count = ?, first_event_at = ?,
            last_event_at = ?, status = ?, status_reason = ?,
            summary = CASE WHEN summary_auto = 1 THEN ? ELSE summary END,
            updated_at = datetime('now')
        WHERE id = ?
        """,
        (
            max(severities) if severities else None,
            round(sum(confidences) / len(confidences), 3) if confidences else None,
            primary,
            json.dumps(countries),
            json.dumps(categories),
            len(members),
            sources,
            min(times).isoformat() if times else None,
            max(times).isoformat() if times else None,
            status,
            reason,
            _auto_summary(members, countries) if members else row["summary"],
            situation_id,
        ),
    )
    return get_situation(conn, situation_id)


def _history(conn, situation_id, user_id, action, details) -> None:
    conn.execute(
        "INSERT INTO situation_history (situation_id, user_id, action, details) VALUES (?, ?, ?, ?)",
        (situation_id, user_id, action, json.dumps(details)),
    )


def get_situation(conn, situation_id: int) -> dict | None:
    row = conn.execute(
        "SELECT * FROM situations WHERE id = ?", (situation_id,)
    ).fetchone()
    return _situation_dict(row) if row else None


def _situation_dict(row) -> dict:
    item = dict(row)
    item["country_codes"] = json.loads(item.get("country_codes") or "[]")
    item["categories"] = json.loads(item.get("categories") or "[]")
    return item


def list_situations(conn, *, status=None, country=None, q=None, limit=50, offset=0):
    clauses = ["merged_into_id IS NULL"]
    params: list = []
    if status:
        clauses.append("status = ?")
        params.append(status)
    if country:
        clauses.append("primary_country_code = ?")
        params.append(country.upper())
    if q:
        clauses.append("(title LIKE ? OR summary LIKE ?)")
        params.extend([f"%{q}%", f"%{q}%"])
    where = " AND ".join(clauses)
    total = conn.execute(
        f"SELECT COUNT(*) AS c FROM situations WHERE {where}", params
    ).fetchone()["c"]
    rows = conn.execute(
        f"SELECT * FROM situations WHERE {where} "
        "ORDER BY COALESCE(severity, 0) DESC, updated_at DESC LIMIT ? OFFSET ?",
        [*params, limit, offset],
    ).fetchall()
    return {"count": total, "items": [_situation_dict(r) for r in rows]}


def situation_detail(conn, situation_id: int) -> dict | None:
    situation = get_situation(conn, situation_id)
    if not situation:
        return None
    events = [
        {
            "id": r["id"], "title": r["title"], "category": r["category"],
            "country": r["country"], "country_code": r["country_code"],
            "severity": r["severity"], "importance": r["importance"],
            "confidence": r["confidence"],
            "occurred_at": r["occurred_at"] or r["event_time"] or r["first_seen_at"],
            "latitude": r["latitude"], "longitude": r["longitude"],
            "location_precision": r["location_precision"],
            "source_count": r["source_count"],
            "relationship": r["relationship"], "link_confidence": r["confidence_link"],
            "link_reason": r["reason"],
        }
        for r in conn.execute(
            """
            SELECT e.*, se.relationship, se.confidence AS confidence_link, se.reason
            FROM events e JOIN situation_events se ON se.event_id = e.id
            WHERE se.situation_id = ?
            ORDER BY COALESCE(e.occurred_at, e.event_time, e.first_seen_at)
            """,
            (situation_id,),
        ).fetchall()
    ]
    actors = [
        dict(r)
        for r in conn.execute(
            """
            SELECT en.id, en.name, en.entity_type, COUNT(*) AS event_mentions
            FROM event_entity_mentions m JOIN entities en ON en.id = m.entity_id
            JOIN situation_events se ON se.event_id = m.event_id
            WHERE se.situation_id = ?
            GROUP BY en.id ORDER BY event_mentions DESC LIMIT 25
            """,
            (situation_id,),
        ).fetchall()
    ]
    domains: set[str] = set()
    for r in conn.execute(
        "SELECT e.source_domains FROM events e JOIN situation_events se "
        "ON se.event_id = e.id WHERE se.situation_id = ?",
        (situation_id,),
    ).fetchall():
        try:
            domains.update(json.loads(r["source_domains"] or "[]"))
        except (TypeError, ValueError):
            continue
    coords = [
        (e["latitude"], e["longitude"]) for e in events
        if e["latitude"] is not None and e["longitude"] is not None
    ]
    extent = {
        "country_codes": situation["country_codes"],
        "bbox": {
            "min_lat": min(c[0] for c in coords), "max_lat": max(c[0] for c in coords),
            "min_lng": min(c[1] for c in coords), "max_lng": max(c[1] for c in coords),
        } if coords else None,
        "located_events": len(coords),
    }
    notes = [dict(r) for r in conn.execute(
        "SELECT * FROM situation_notes WHERE situation_id = ? ORDER BY created_at, id",
        (situation_id,),
    ).fetchall()]
    history = [dict(r) for r in conn.execute(
        "SELECT * FROM situation_history WHERE situation_id = ? ORDER BY created_at, id",
        (situation_id,),
    ).fetchall()]
    for entry in history:
        try:
            entry["details"] = json.loads(entry["details"] or "{}")
        except (TypeError, ValueError):
            entry["details"] = {}
    timeline = [
        {"type": "event", "at": e["occurred_at"], "event_id": e["id"], "title": e["title"]}
        for e in events
    ] + [
        {"type": "history", "at": h["created_at"], "action": h["action"], "details": h["details"]}
        for h in history
    ]
    timeline.sort(key=lambda item: item["at"] or "")
    return {
        **situation,
        "events": events,
        "actors": actors,
        "source_coverage": {
            "source_count": situation["source_count"],
            "domains": sorted(domains),
            "domain_count": len(domains),
        },
        "geographic_extent": extent,
        "timeline": timeline,
        "notes": notes,
        "history": history,
    }


def create_situation(conn, *, title, event_ids, user_id) -> dict:
    situation_id = _insert_situation(conn, title=title, user_id=user_id)
    _attach_events(conn, situation_id, list(event_ids), {}, user_id)
    _history(conn, situation_id, user_id, "created", {"event_ids": sorted(event_ids)})
    result = recompute_situation(conn, situation_id)
    conn.commit()
    return result


def attach_event(conn, situation_id, event_id, user_id) -> dict:
    _attach_events(conn, situation_id, [event_id], {}, user_id)
    _history(conn, situation_id, user_id, "event_attached", {"event_id": event_id})
    result = recompute_situation(conn, situation_id)
    conn.commit()
    return result


def detach_event(conn, situation_id, event_id, user_id) -> dict:
    conn.execute(
        "DELETE FROM situation_events WHERE situation_id = ? AND event_id = ?",
        (situation_id, event_id),
    )
    _history(conn, situation_id, user_id, "event_detached", {"event_id": event_id})
    result = recompute_situation(conn, situation_id)
    conn.commit()
    return result


def merge_situations(conn, target_id, source_id, user_id) -> dict:
    if target_id == source_id:
        raise ValueError("cannot merge a situation into itself")
    source = get_situation(conn, source_id)
    if not source or source.get("merged_into_id"):
        raise ValueError("source situation not found")
    conn.execute(
        "INSERT OR IGNORE INTO situation_events (situation_id, event_id, relationship, reason, added_by) "
        "SELECT ?, event_id, relationship, reason, ? FROM situation_events WHERE situation_id = ?",
        (target_id, user_id, source_id),
    )
    conn.execute("DELETE FROM situation_events WHERE situation_id = ?", (source_id,))
    conn.execute(
        "UPDATE situations SET merged_into_id = ?, updated_at = datetime('now') WHERE id = ?",
        (target_id, source_id),
    )
    _history(conn, target_id, user_id, "merged", {"from_situation_id": source_id})
    _history(conn, source_id, user_id, "merged_into", {"into_situation_id": target_id})
    result = recompute_situation(conn, target_id)
    conn.commit()
    return result


def split_situation(conn, situation_id, event_ids, title, user_id) -> dict:
    member_ids = {
        r["event_id"]
        for r in conn.execute(
            "SELECT event_id FROM situation_events WHERE situation_id = ?",
            (situation_id,),
        ).fetchall()
    }
    chosen = [e for e in event_ids if e in member_ids]
    if not chosen or len(chosen) >= len(member_ids):
        raise ValueError("split needs a non-empty proper subset of member events")
    new_id = _insert_situation(
        conn, title=title or "Split situation", user_id=user_id
    )
    for event_id in chosen:
        conn.execute(
            "INSERT OR IGNORE INTO situation_events (situation_id, event_id, relationship, reason, added_by) "
            "SELECT ?, event_id, relationship, reason, ? FROM situation_events "
            "WHERE situation_id = ? AND event_id = ?",
            (new_id, user_id, situation_id, event_id),
        )
        conn.execute(
            "DELETE FROM situation_events WHERE situation_id = ? AND event_id = ?",
            (situation_id, event_id),
        )
    _history(conn, situation_id, user_id, "split", {"new_situation_id": new_id, "event_ids": chosen})
    _history(conn, new_id, user_id, "created_by_split", {"from_situation_id": situation_id, "event_ids": chosen})
    recompute_situation(conn, situation_id)
    result = recompute_situation(conn, new_id)
    conn.commit()
    return result


def add_note(conn, situation_id, user_id, body) -> dict:
    cursor = conn.execute(
        "INSERT INTO situation_notes (situation_id, user_id, body) VALUES (?, ?, ?)",
        (situation_id, user_id, body),
    )
    conn.commit()
    row = conn.execute(
        "SELECT * FROM situation_notes WHERE id = ?", (cursor.lastrowid,)
    ).fetchone()
    return dict(row)
