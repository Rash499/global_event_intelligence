"""Explainable alert rules with deterministic noise-control gates."""
from __future__ import annotations

import json
import logging
from datetime import datetime, timedelta, timezone

from ..config import get_settings
from ..database.db import write_connection

logger = logging.getLogger(__name__)


def _parse_time(value):
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        return parsed.replace(tzinfo=timezone.utc) if parsed.tzinfo is None else parsed.astimezone(timezone.utc)
    except (TypeError, ValueError):
        return None


def _event_activity_time(event: dict) -> datetime | None:
    """Choose the newest available activity field by contract priority.

    Invalid timestamps are ignored so a malformed preferred field does not
    hide a valid fallback timestamp.
    """
    # `last_seen_at` can be provider publication time, while `updated_at`
    # records ingestion-side changes. Use the newest activity evidence rather
    # than allowing an old publication timestamp to hide a recent update.
    activity = [_parse_time(event.get(field)) for field in ("last_seen_at", "updated_at")]
    valid = [value for value in activity if value is not None]
    if valid:
        return max(valid)
    for field in ("occurred_at", "event_time", "created_at"):
        parsed = _parse_time(event.get(field))
        if parsed is not None:
            return parsed
    return None


def alert_gate_decision(event: dict, *, now: datetime, last_event_alert_at: datetime | None = None,
                        last_global_alert_at: datetime | None = None, last_global_severity: float | None = None,
                        sensitivity: str = "critical_and_high", source_tier="undeclared",
                        has_news_source: bool = False, story_phase: str | None = None,
                        max_age_hours: float = 6.0, min_severity: float | None = None,
                        min_importance: float | None = None) -> tuple[bool, str]:
    """Return (allowed, reason); injectable times make each gate hermetic."""
    now = now.replace(tzinfo=timezone.utc) if now.tzinfo is None else now.astimezone(timezone.utc)
    activity = _event_activity_time(event)
    if activity is not None and now - activity > timedelta(hours=max_age_hours):
        return False, "recency_gate"
    importance = event.get("importance_score")
    if importance is None:
        importance = float(event.get("importance") or event.get("severity") or 0) * 10
    settings = get_settings()
    importance_floor = settings.alert_default_min_importance if min_importance is None else min_importance
    severity_floor = settings.alert_default_min_severity if min_severity is None else min_severity
    if float(importance) < importance_floor:
        return False, "importance_floor"
    severity = float(event.get("severity") or 0)
    critical = severity >= settings.alert_critical_severity
    high = severity >= severity_floor
    if sensitivity == "critical_only" and not critical:
        return False, "user_sensitivity"
    if not high:
        return False, "severity_floor"
    if has_news_source and (not str(source_tier).isdigit() or int(source_tier) >= 3):
        method = str(event.get("classification_method") or "").lower()
        non_keyword_classifier = method in {"ai_assisted", "ml", "llm", "ollama"} and not event.get("classification_is_keyword")
        if not non_keyword_classifier:
            return False, "source_tier_gate"
    phase = (story_phase or event.get("story_phase") or event.get("event_state") or "").lower()
    if phase in {"sustained", "fading"}:
        return False, "story_phase_gate"
    if last_event_alert_at and now - last_event_alert_at < timedelta(minutes=30):
        return False, "event_dedup"
    # No evaluation-wide cooldown: it made result ordering dependent on the
    # first candidate and starved every other eligible event in this batch.
    # Per-event suppression below remains the duplicate guard.
    return True, "allowed"


def _matches(rule: dict, event: dict) -> tuple[bool, list[str]]:
    reasons: list[str] = []
    if rule.get("country_code") and (event.get("country_code") or "").upper() != rule["country_code"].upper():
        return False, []
    if rule.get("category") and event.get("category") != rule["category"]:
        return False, []
    if rule.get("subcategory") and event.get("subcategory") != rule["subcategory"]:
        return False, []
    if rule.get("event_state") and event.get("event_state") != rule["event_state"]:
        return False, []
    if rule.get("min_severity") is not None:
        severity = event.get("severity")
        if severity is None or float(severity) < float(rule["min_severity"]):
            return False, []
        reasons.append(f"Severity {round(float(severity), 1)} ≥ {rule['min_severity']}")
    if rule.get("min_confidence") is not None:
        confidence = event.get("confidence")
        if confidence is None or float(confidence) < float(rule["min_confidence"]):
            return False, []
        reasons.append(f"Confidence {round(float(confidence) * 100)}% ≥ {round(float(rule['min_confidence']) * 100)}%")
    if rule.get("min_magnitude") is not None:
        raw = event.get("data_sources")
        try:
            magnitude = json.loads(raw).get("magnitude") if raw else None
        except (TypeError, ValueError, AttributeError):
            magnitude = None
        if magnitude is None or float(magnitude) < float(rule["min_magnitude"]):
            return False, []
        reasons.append(f"Magnitude {magnitude} ≥ {rule['min_magnitude']}")
    if rule.get("keywords"):
        text = f"{event.get('title') or ''} {event.get('summary') or ''}".lower()
        keywords = [k.strip().lower() for k in str(rule["keywords"]).split(",") if k.strip()]
        hits = [k for k in keywords if k in text]
        if not hits:
            return False, []
        reasons.append("Matched keywords: " + ", ".join(hits))
    if rule.get("entity"):
        entity = str(rule["entity"]).lower()
        if entity not in str(event.get("_entity_names") or "").lower():
            return False, []
        reasons.append(f"Mentions entity “{rule['entity']}”")
    if not reasons:
        reasons.append("Rule matched the event's geographic and category scope.")
    return True, reasons


def evaluate_all_rules(limit: int | None = None, *, now: datetime | None = None) -> int:
    """Evaluate enabled rules against recent, eligible events."""
    now_dt = now or datetime.now(timezone.utc)
    now_dt = now_dt.replace(tzinfo=timezone.utc) if now_dt.tzinfo is None else now_dt.astimezone(timezone.utc)
    now_iso = now_dt.isoformat()
    settings = get_settings()
    if limit is not None:
        limit = max(int(limit), 1)
    max_per_run = settings.alert_max_per_evaluation
    created = 0
    metrics = {"events_considered": 0, "rules_evaluated": 0, "freshness_rejected": 0,
               "rule_rejected": 0, "dedup_suppressed": 0, "cooldown_suppressed": 0}
    logger.info("[ALERTS] evaluation started limit=%s", limit)
    with write_connection() as conn:
        rules = [dict(r) for r in conn.execute("SELECT * FROM alert_rules WHERE enabled = 1").fetchall()]
        limit_sql = " LIMIT ?" if limit is not None else ""
        event_query = f"""
            SELECT id, title, summary, category, subcategory, country_code, severity,
                   confidence, event_state, escalation_trend, classification_method,
                   classification_confidence, priority_score, importance_score, importance,
                   data_sources, last_seen_at, updated_at, occurred_at, event_time, created_at,
                   (SELECT COUNT(*) FROM event_articles ea WHERE ea.event_id=e.id) AS news_source_count,
                   (SELECT MIN(a.source_tier) FROM event_articles ea JOIN articles a ON a.id=ea.article_id WHERE ea.event_id=e.id) AS lowest_source_tier
            FROM events e
            WHERE COALESCE(
                    CASE WHEN julianday(last_seen_at) IS NOT NULL THEN last_seen_at END,
                    CASE WHEN julianday(occurred_at) IS NOT NULL THEN occurred_at END,
                    CASE WHEN julianday(event_time) IS NOT NULL THEN event_time END,
                    CASE WHEN julianday(created_at) IS NOT NULL THEN created_at END
                  ) IS NULL
               OR julianday(COALESCE(
                    CASE WHEN julianday(last_seen_at) IS NOT NULL THEN last_seen_at END,
                    CASE WHEN julianday(occurred_at) IS NOT NULL THEN occurred_at END,
                    CASE WHEN julianday(event_time) IS NOT NULL THEN event_time END,
                    CASE WHEN julianday(created_at) IS NOT NULL THEN created_at END
                  )) >= julianday(?)
               OR julianday(updated_at) >= julianday(?)
            ORDER BY julianday(COALESCE(updated_at, last_seen_at, occurred_at, event_time, created_at)) DESC{limit_sql}
            """
        event_params = [(now_dt - timedelta(days=7)).isoformat()] * 2
        if limit is not None:
            event_params.append(limit)
        events = [dict(row) for row in conn.execute(event_query, event_params).fetchall()]
        # Keep the 7-day occurrence/activity bound above; per-rule watermarks
        # are applied in-memory with a small overlap below.
        entity_map: dict[int, list[str]] = {}
        suppressions: dict[int, str] = {}
        event_ids = [int(event["id"]) for event in events]
        for offset in range(0, len(event_ids), 900):
            batch = event_ids[offset:offset + 900]
            placeholders = ",".join("?" for _ in batch)
            for row in conn.execute(
                f"SELECT m.event_id,e.name FROM event_entity_mentions m JOIN entities e ON e.id=m.entity_id WHERE m.event_id IN ({placeholders})",
                batch,
            ).fetchall():
                entity_map.setdefault(row["event_id"], []).append(row["name"])
            for row in conn.execute(
                f"SELECT event_id,suppressed_until FROM alert_event_suppressions WHERE event_id IN ({placeholders})",
                batch,
            ).fetchall():
                suppressions[int(row["event_id"])] = row["suppressed_until"]
        # Global alert history is intentionally not a gate: it caused batch starvation.
        # Situation watchlists (Phase 10): precompute membership once.
        situation_members: dict[int, set[int]] = {}
        for row in conn.execute("SELECT situation_id, event_id FROM situation_events").fetchall():
            situation_members.setdefault(row["situation_id"], set()).add(row["event_id"])

        def rank_event(event: dict) -> tuple[float, float, float]:
            try:
                severity = float(event.get("severity") or 0)
                importance = float(event.get("importance_score") or event.get("importance") or 0)
            except (TypeError, ValueError):
                severity, importance = 0.0, 0.0
            activity = _event_activity_time(event)
            return severity, importance, activity.timestamp() if activity else 0.0

        events.sort(key=rank_event, reverse=True)
        metrics["events_considered"] = len(events)
        for rule in rules:
            if created >= max_per_run:
                break
            metrics["rules_evaluated"] += 1
            # Quiet period: after this rule fires, it stays silent for
            # quiet_hours so a developing story produces one alert,
            # not a stream. The gate state is the rule's own history.
            quiet_hours = rule.get("quiet_hours") or 0
            if quiet_hours:
                last_for_rule = conn.execute(
                    "SELECT triggered_at FROM alerts WHERE rule_id = ? ORDER BY triggered_at DESC LIMIT 1",
                    (rule["id"],),
                ).fetchone()
                if last_for_rule:
                    last_at = _parse_time(last_for_rule["triggered_at"])
                    if last_at and (now_dt - last_at) < timedelta(hours=quiet_hours):
                        continue
            pref = conn.execute("SELECT sensitivity FROM user_alert_preferences WHERE user_id=?", (rule.get("user_id"),)).fetchone() if rule.get("user_id") else None
            sensitivity = pref["sensitivity"] if pref else "critical_and_high"
            last_evaluated = _parse_time(rule.get("last_evaluated_at"))
            watermark = last_evaluated - timedelta(minutes=settings.alert_safety_overlap_minutes) if last_evaluated else None
            for event in events:
                activity_at = _event_activity_time(event)
                if watermark and activity_at and activity_at < watermark:
                    continue
                if activity_at and now_dt - activity_at > timedelta(hours=settings.alert_max_age_hours):
                    metrics["freshness_rejected"] += 1
                    continue
                if rule.get("situation_id") and event["id"] not in situation_members.get(rule["situation_id"], set()):
                    continue
                event["_entity_names"] = " ".join(entity_map.get(event["id"], []))
                try:
                    matched, reasons = _matches(rule, event)
                except (TypeError, ValueError, json.JSONDecodeError):
                    logger.warning(
                        "[ALERTS] invalid rule/event data skipped rule_id=%s event_id=%s",
                        rule.get("id"), event.get("id"),
                    )
                    metrics["rule_rejected"] += 1
                    continue
                if not matched:
                    metrics["rule_rejected"] += 1
                    continue
                suppressed_until_value = suppressions.get(int(event["id"]))
                suppressed_until = _parse_time(suppressed_until_value)
                if suppressed_until and suppressed_until > now_dt:
                    metrics["dedup_suppressed"] += 1
                    continue
                event_alert_at = suppressed_until - timedelta(minutes=30) if suppressed_until else None
                try:
                    allowed, gate = alert_gate_decision(
                        event, now=now_dt, last_event_alert_at=event_alert_at,
                        sensitivity=sensitivity, source_tier=event.get("lowest_source_tier", "undeclared"),
                        has_news_source=bool(event.get("news_source_count")),
                        story_phase=event.get("escalation_trend"),
                        max_age_hours=settings.alert_max_age_hours,
                        min_severity=rule.get("min_severity"),
                        min_importance=rule.get("min_importance"),
                    )
                except (TypeError, ValueError):
                    logger.warning("[ALERTS] invalid gate data skipped event_id=%s", event.get("id"))
                    metrics["rule_rejected"] += 1
                    continue
                if not allowed:
                    if gate == "recency_gate":
                        metrics["freshness_rejected"] += 1
                    elif gate in {"event_dedup", "global_cooldown"}:
                        metrics["dedup_suppressed" if gate == "event_dedup" else "cooldown_suppressed"] += 1
                    else:
                        metrics["rule_rejected"] += 1
                    continue
                reasons.append(f"Noise gate result: {gate}")
                cursor = conn.execute("""
                    INSERT OR IGNORE INTO alerts (rule_id, event_id, triggered_at, status, severity, confidence, title, reason, evidence)
                    VALUES (?, ?, ?, 'new', ?, ?, ?, ?, ?)
                    """, (rule["id"], event["id"], now_iso, event.get("severity"), event.get("confidence"), event.get("title"), rule.get("name"), json.dumps({"reasons": reasons, "rule": rule.get("name")})))
                if cursor.rowcount:
                    created += 1
                    suppressions[int(event["id"])] = (now_dt + timedelta(minutes=30)).isoformat()
                    conn.execute("INSERT INTO alert_event_suppressions(event_id,suppressed_until,severity,created_at) VALUES(?,?,?,?) ON CONFLICT(event_id) DO UPDATE SET suppressed_until=excluded.suppressed_until,severity=excluded.severity,created_at=excluded.created_at", (event["id"], suppressions[int(event["id"])], "critical" if float(event.get("severity") or 0) >= settings.alert_critical_severity else "high", now_iso))
                    if created >= max_per_run:
                        break
            conn.execute("UPDATE alert_rules SET last_evaluated_at=? WHERE id=?", (now_iso, rule["id"]))

        # Spatial convergence is a system signal, linked to its newest sample
        # event so it can use the same recency, severity and cooldown gates.
        from ..intelligence.convergence import spatial_convergence_cells
        for cell in spatial_convergence_cells(conn, now=now_dt, window_hours=24):
            representative = cell["representative_event"]
            event_id = representative["id"]
            suppression = conn.execute("SELECT suppressed_until FROM alert_event_suppressions WHERE event_id=?", (event_id,)).fetchone()
            event_alert_at = _parse_time(suppression["suppressed_until"]) - timedelta(minutes=30) if suppression else None
            source = conn.execute("SELECT COUNT(*) AS n,MIN(a.source_tier) AS tier FROM event_articles ea JOIN articles a ON a.id=ea.article_id WHERE ea.event_id=?", (event_id,)).fetchone()
            gate_event = {**representative, "severity": 9 if cell["severity"] == "critical" else 7, "importance_score": max(float(representative.get("importance_score") or 0), float(cell["score"]))}
            allowed, gate = alert_gate_decision(gate_event, now=now_dt, last_event_alert_at=event_alert_at, source_tier=source["tier"] or "undeclared", has_news_source=bool(source["n"]))
            if not allowed:
                if gate == "recency_gate":
                    metrics["freshness_rejected"] += 1
                elif gate in {"event_dedup", "global_cooldown"}:
                    metrics["dedup_suppressed" if gate == "event_dedup" else "cooldown_suppressed"] += 1
                else:
                    metrics["rule_rejected"] += 1
                continue
            country_name = (cell.get("nearest_country") or {}).get("name") or "unknown region"
            title = f"Spatial convergence near {country_name}"
            conn.execute("""
                INSERT INTO alerts(rule_id,event_id,triggered_at,status,severity,confidence,title,reason,evidence)
                VALUES(NULL,?,?, 'new', ?, ?, ?, 'Spatial convergence', ?)
            """, (event_id, now_iso, gate_event["severity"], representative.get("confidence"), title, json.dumps({"reasons":["Three or more distinct event categories in one 1-degree cell during the last 24 hours", f"Noise gate result: {gate}"], "cell":cell["cell"], "score":cell["score"], "severity":cell["severity"], "event_types":cell["event_types"], "sample_event_ids":cell["sample_event_ids"], "nearest_country":cell.get("nearest_country")})))
            conn.execute("INSERT INTO alert_event_suppressions(event_id,suppressed_until,severity,created_at) VALUES(?,?,?,?) ON CONFLICT(event_id) DO UPDATE SET suppressed_until=excluded.suppressed_until,severity=excluded.severity,created_at=excluded.created_at", (event_id, (now_dt+timedelta(minutes=30)).isoformat(), cell["severity"], now_iso))
            created += 1
            last_global_at, last_global_severity = now_dt, gate_event["severity"]
    logger.info(
        "[ALERTS] evaluation completed created=%s events_considered=%s rules_evaluated=%s "
        "freshness_rejected=%s rule_rejected=%s dedup_suppressed=%s cooldown_suppressed=%s",
        created, metrics["events_considered"], metrics["rules_evaluated"],
        metrics["freshness_rejected"], metrics["rule_rejected"],
        metrics["dedup_suppressed"], metrics["cooldown_suppressed"],
    )
    return created
