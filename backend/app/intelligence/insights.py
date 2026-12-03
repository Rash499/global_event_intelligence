"""Platform insight services: early warning (Phase 7), impact
summaries (Phase 6) and unified graph exploration (Phase 11).

Everything here is computed from stored project data with the
method stated in the payload. Nothing is a forecast presented as
fact: early-warning bands describe *observed reporting changes*
with their evidence attached, and impact figures distinguish
reported values from modelled anything (there is no modelling
here yet, and the payload says so).
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

_TIME = "COALESCE(occurred_at, event_time, first_seen_at, created_at)"


def early_warning(conn, *, days: int = 7, now: datetime | None = None) -> dict:
    """Countries whose reporting volume/severity rose vs baseline.

    Baseline = the three preceding windows of the same length.
    A band is only assigned with at least 3 current events, so one
    dramatic story cannot impersonate a trend."""
    now = now or datetime.now(timezone.utc)
    current_start = (now - timedelta(days=days)).isoformat()
    baseline_start = (now - timedelta(days=days * 4)).isoformat()
    current = conn.execute(
        f"""
        SELECT country_code, COUNT(*) AS events, MAX(severity) AS max_severity,
               AVG(severity) AS avg_severity
        FROM events WHERE country_code IS NOT NULL AND {_TIME} >= ?
        GROUP BY country_code
        """,
        (current_start,),
    ).fetchall()
    baseline = {
        row["country_code"]: row
        for row in conn.execute(
            f"""
            SELECT country_code, COUNT(*) AS events, AVG(severity) AS avg_severity
            FROM events WHERE country_code IS NOT NULL
              AND {_TIME} >= ? AND {_TIME} < ?
            GROUP BY country_code
            """,
            (baseline_start, current_start),
        ).fetchall()
    }
    findings = []
    for row in current:
        code = row["country_code"]
        base = baseline.get(code)
        baseline_per_window = (base["events"] / 3) if base else 0.0
        ratio = (row["events"] / baseline_per_window) if baseline_per_window else None
        band, reasons = "stable", []
        if row["events"] >= 3 and ratio is not None and ratio >= 2:
            band = "elevated"
            reasons.append(
                f"{row['events']} events in {days}d vs {baseline_per_window:.1f}/window baseline ({ratio:.1f}x)"
            )
        if band == "elevated" and (row["max_severity"] or 0) >= 8:
            band = "high"
            reasons.append(f"Maximum severity {row['max_severity']} in window")
        if row["events"] >= 3 and ratio is None:
            band = "watch"
            reasons.append(f"{row['events']} events with no baseline history (new reporting area)")
        if band == "stable":
            continue
        evidence = [
            {"id": e["id"], "title": e["title"], "severity": e["severity"],
             "occurred_at": e["occurred_at"]}
            for e in conn.execute(
                f"SELECT id, title, severity, {_TIME} AS occurred_at FROM events "
                f"WHERE country_code = ? AND {_TIME} >= ? ORDER BY severity DESC LIMIT 3",
                (code, current_start),
            ).fetchall()
        ]
        findings.append({
            "country_code": code,
            "risk_band": band,
            "events": row["events"],
            "max_severity": row["max_severity"],
            "baseline_events_per_window": round(baseline_per_window, 2),
            "ratio": round(ratio, 2) if ratio is not None else None,
            "reasons": reasons,
            "evidence_events": evidence,
        })
    findings.sort(key=lambda f: ({"high": 0, "elevated": 1, "watch": 2}[f["risk_band"]], -(f["ratio"] or 0)))
    return {
        "window_days": days,
        "generated_at": now.isoformat(),
        "method": (
            "Observed reporting change only: current window vs the mean of the "
            "three preceding windows; minimum 3 events; severity is the stored "
            "platform assessment. This is not a forecast and says nothing about "
            "places with no reporting coverage."
        ),
        "findings": findings,
    }


_IMPACT_CATEGORIES = (
    "humanitarian", "public_health", "natural_disaster", "severe_weather",
    "armed_conflict", "economic_financial", "energy_infrastructure",
)


def country_impact(conn, country_code: str, *, days: int = 30) -> dict:
    """Event-based impact indicators for one country (Phase 6).

    Values are *reported* through stored events and claims. No
    exposure modelling is performed, and casualty-style figures are
    surfaced only as attributed claims with their verification
    states — never as confirmed totals.
    """
    code = country_code.upper()
    since = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
    by_category = {
        row["category"]: {"events": row["events"], "max_severity": row["max_severity"]}
        for row in conn.execute(
            f"""
            SELECT category, COUNT(*) AS events, MAX(severity) AS max_severity
            FROM events WHERE country_code = ? AND {_TIME} >= ?
            GROUP BY category
            """,
            (code, since),
        ).fetchall()
    }
    claims = [
        dict(row)
        for row in conn.execute(
            """
            SELECT c.claim_type, c.value, c.verification_status, COUNT(*) AS claims
            FROM event_claims c JOIN events e ON e.id = c.event_id
            WHERE e.country_code = ?
            GROUP BY c.claim_type, c.value, c.verification_status
            ORDER BY c.claim_type
            """,
            (code,),
        ).fetchall()
    ]
    situations = conn.execute(
        "SELECT COUNT(*) AS n FROM situations WHERE primary_country_code = ? AND merged_into_id IS NULL",
        (code,),
    ).fetchone()["n"]
    return {
        "country_code": code,
        "window_days": days,
        "indicators": [
            {
                "category": category,
                "events": by_category.get(category, {}).get("events", 0),
                "max_severity": by_category.get(category, {}).get("max_severity"),
                "source": "stored platform events",
                "kind": "reported",
                "uncertainty": "Depends on provider coverage for this country and window; absence is not calm.",
            }
            for category in _IMPACT_CATEGORIES
        ],
        "active_situations": situations,
        "reported_claims": claims,
        "method": (
            "Event counts and severities are reported values from ingested sources. "
            "Claim figures are attributed, unverified-unless-marked claims extracted "
            "from articles (Phase 4); they are not confirmed casualties or damage. "
            "No population-exposure modelling is included in this phase."
        ),
    }


_NODE_TABLES = {
    "event": ("events", "title"),
    "situation": ("situations", "title"),
    "entity": ("entities", "name"),
    "claim": ("event_claims", "value"),
}


def explore_graph(conn, item_type: str, item_id: int, *, depth: int = 1) -> dict:
    """Unified graph exploration over existing tables (Phase 11).

    Edges: event–entity (mentions), event–situation (membership),
    event–claim (extraction), entity–entity (relationships),
    claim–article is implicit in the claim row. No graph database:
    SQLite joins over the same tables every other feature uses.
    """
    if item_type not in _NODE_TABLES:
        raise ValueError(f"item_type must be one of {sorted(_NODE_TABLES)}")
    depth = max(1, min(depth, 2))

    def label(node_type: str, node_id: int) -> dict | None:
        table, column = _NODE_TABLES[node_type]
        row = conn.execute(
            f"SELECT id, {column} AS label FROM {table} WHERE id = ?", (node_id,)
        ).fetchone()
        return {"type": node_type, "id": node_id, "label": row["label"]} if row else None

    def neighbours(node_type: str, node_id: int):
        edges = []
        if node_type == "event":
            edges += [("entity", r["entity_id"], "mentions") for r in conn.execute(
                "SELECT entity_id FROM event_entity_mentions WHERE event_id = ?", (node_id,))]
            edges += [("situation", r["situation_id"], "part_of_situation") for r in conn.execute(
                "SELECT situation_id FROM situation_events WHERE event_id = ?", (node_id,))]
            edges += [("claim", r["id"], "has_claim") for r in conn.execute(
                "SELECT id FROM event_claims WHERE event_id = ?", (node_id,))]
        elif node_type == "entity":
            edges += [("event", r["event_id"], "mentioned_in") for r in conn.execute(
                "SELECT event_id FROM event_entity_mentions WHERE entity_id = ?", (node_id,))]
            edges += [("entity", r["other"], "relationship") for r in conn.execute(
                """
                SELECT CASE WHEN source_entity_id = ? THEN target_entity_id ELSE source_entity_id END AS other
                FROM entity_relationships WHERE source_entity_id = ? OR target_entity_id = ?
                """, (node_id, node_id, node_id))]
        elif node_type == "situation":
            edges += [("event", r["event_id"], "includes_event") for r in conn.execute(
                "SELECT event_id FROM situation_events WHERE situation_id = ?", (node_id,))]
        elif node_type == "claim":
            row = conn.execute(
                "SELECT event_id FROM event_claims WHERE id = ?", (node_id,)
            ).fetchone()
            if row:
                edges.append(("event", row["event_id"], "claim_of"))
        return edges

    center = label(item_type, item_id)
    if center is None:
        raise LookupError(f"{item_type} {item_id} not found")
    nodes = {f"{item_type}:{item_id}": center}
    edges_out = []
    frontier = [(item_type, item_id)]
    for _ in range(depth):
        next_frontier = []
        for node_type, node_id in frontier:
            for other_type, other_id, relation in neighbours(node_type, node_id):
                key = f"{other_type}:{other_id}"
                if key not in nodes:
                    found = label(other_type, other_id)
                    if found is None:
                        continue
                    nodes[key] = found
                    next_frontier.append((other_type, other_id))
                edges_out.append({
                    "source": f"{node_type}:{node_id}",
                    "target": key,
                    "relationship": relation,
                })
        frontier = next_frontier
    # De-duplicate edges.
    seen = set()
    unique_edges = []
    for edge in edges_out:
        key = (edge["source"], edge["target"], edge["relationship"])
        if key not in seen:
            seen.add(key)
            unique_edges.append(edge)
    return {"center": center, "nodes": list(nodes.values()), "edges": unique_edges}
