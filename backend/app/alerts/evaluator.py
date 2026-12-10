"""Explainable alert rules with deterministic noise-control gates."""
from __future__ import annotations

import json
import logging
import math
import re
import time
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
                        min_importance: float | None = None, allow_low_tier_source: bool = False) -> tuple[bool, str]:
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
    if has_news_source and not allow_low_tier_source and (not str(source_tier).isdigit() or int(source_tier) >= 3):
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


def _contains_token(text: str, term: str) -> bool:
    return bool(re.search(r"(?<!\w)" + re.escape(term.strip()) + r"(?!\w)", text, flags=re.IGNORECASE | re.UNICODE))


def _matches(rule: dict, event: dict) -> tuple[bool, list[str]]:
    reasons: list[str] = []
    countries = rule.get("country_codes")
    if isinstance(countries, str):
        try:
            countries = json.loads(countries)
        except ValueError:
            countries = [value.strip() for value in countries.split(",") if value.strip()]
    allowed_countries = {str(value).upper() for value in (countries or [])}
    if rule.get("country_code"):
        allowed_countries.add(rule["country_code"].upper())
    if allowed_countries and (event.get("country_code") or "").upper() not in allowed_countries:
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
    if rule.get("min_corroboration") is not None and int(event.get("independent_source_count") or event.get("source_count") or 0) < int(rule["min_corroboration"]):
        return False, []
    if rule.get("min_source_tier") is not None:
        tier = event.get("lowest_source_tier")
        if not str(tier).isdigit() or int(tier) > int(rule["min_source_tier"]):
            return False, []
    text = f"{event.get('title') or ''} {event.get('summary') or ''}"
    exclusions = [value.strip() for value in str(rule.get("exclude_keywords") or "").split(",") if value.strip()]
    if any(_contains_token(text, keyword) for keyword in exclusions):
        return False, []
    if rule.get("keywords"):
        keywords = [value.strip() for value in str(rule["keywords"]).split(",") if value.strip()]
        hits = [keyword for keyword in keywords if _contains_token(text, keyword)]
        if not hits:
            return False, []
        reasons.append("Matched keywords: " + ", ".join(hits))
    if rule.get("entity"):
        entity_names = event.get("_entity_names") or []
        if isinstance(entity_names, str):
            entity_names = [entity_names]
        if not any(_contains_token(name, str(rule["entity"])) for name in entity_names):
            return False, []
        reasons.append(f"Mentions entity “{rule['entity']}”")
    if rule.get("radius_km") is not None:
        if rule.get("latitude") is None or rule.get("longitude") is None or event.get("latitude") is None or event.get("longitude") is None:
            return False, []
        lat1, lon1, lat2, lon2 = map(math.radians, (float(rule["latitude"]), float(rule["longitude"]), float(event["latitude"]), float(event["longitude"])))
        delta_lat, delta_lon = lat2 - lat1, lon2 - lon1
        haversine = 2 * 6371 * math.asin(math.sqrt(math.sin(delta_lat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(delta_lon / 2) ** 2))
        if haversine > float(rule["radius_km"]):
            return False, []
    if not reasons:
        reasons.append("Rule matched the event's geographic and category scope.")
    return True, reasons


def _event_snapshot(event: dict) -> dict:
    raw = event.get("data_sources")
    try:
        data = json.loads(raw) if isinstance(raw, str) else raw or {}
    except (TypeError, ValueError):
        data = {}
    if not isinstance(data, dict):
        data = {}
    return {
        "severity": float(event.get("severity") or 0),
        "state": event.get("event_state"),
        "country_code": event.get("country_code"),
        "source_tier": int(event["lowest_source_tier"]) if str(event.get("lowest_source_tier", "")).isdigit() else None,
        "casualties": float(data.get("casualties") or data.get("deaths") or 0),
        "magnitude": float(data.get("magnitude") or 0),
    }


def _escalation_reasons(previous: dict, current: dict) -> list[str]:
    reasons = []
    old_severity, new_severity = previous.get("severity") or 0, current.get("severity") or 0
    if new_severity - old_severity >= 1.5:
        reasons.append("severity_increased")
    if old_severity < 8.5 <= new_severity:
        reasons.append("crossed_critical")
    old_tier, new_tier = previous.get("source_tier"), current.get("source_tier")
    if new_tier in (1, 2) and (old_tier is None or old_tier > 2):
        reasons.append("tier_1_2_corroboration")
    if current.get("casualties", 0) >= max(previous.get("casualties", 0) * 1.5, previous.get("casualties", 0) + 10):
        if current.get("casualties", 0) > previous.get("casualties", 0):
            reasons.append("casualties_increased")
    if current.get("magnitude", 0) - previous.get("magnitude", 0) >= 1:
        reasons.append("magnitude_increased")
    state_risk = {"newly_detected": 1, "developing": 2, "ongoing": 3, "de_escalating": 2, "escalating": 4, "uncertain": 1, "resolved": 0, "archived": 0}
    old_state, new_state = previous.get("state"), current.get("state")
    if new_state and state_risk.get(new_state, 0) > state_risk.get(old_state, 0):
        reasons.append("event_state_worsened")
    if previous.get("country_code") and current.get("country_code") and previous["country_code"] != current["country_code"]:
        reasons.append("spread_to_new_country")
    return reasons


def evaluate_all_rules(limit: int | None = None, *, now: datetime | None = None) -> int:
    """Evaluate enabled rules against recent, eligible events."""
    now_dt = now or datetime.now(timezone.utc)
    now_dt = now_dt.replace(tzinfo=timezone.utc) if now_dt.tzinfo is None else now_dt.astimezone(timezone.utc)
    now_iso = now_dt.isoformat()
    settings = get_settings()
    if limit is not None:
        limit = max(int(limit), 1)
    max_per_run = settings.alert_max_per_evaluation
    started_at = now_iso
    started_clock = time.perf_counter()
    created = 0
    delivery_ids: set[int] = set()
    metrics = {"events_considered": 0, "rules_evaluated": 0, "candidates": 0, "updated": 0, "freshness_rejected": 0,
               "rule_rejected": 0, "dedup_suppressed": 0, "cooldown_suppressed": 0}
    logger.info("[ALERTS] evaluation started limit=%s", limit)
    with write_connection() as conn:
        rules = [dict(r) for r in conn.execute("SELECT * FROM alert_rules WHERE enabled = 1").fetchall()]
        stale_cutoff = (now_dt - timedelta(hours=settings.alert_auto_resolve_after_hours)).isoformat()
        stale_alerts = conn.execute(
            """SELECT a.id,e.event_state,e.escalation_trend FROM alerts a JOIN events e ON e.id=a.event_id
               WHERE a.status IN ('new','acknowledged') AND
               (lower(COALESCE(e.event_state,'')) IN ('resolved','withdrawn') OR
                (lower(COALESCE(e.escalation_trend,''))='fading' AND
                 COALESCE(e.last_seen_at,e.updated_at,e.occurred_at,e.event_time) < ? AND e.updated_at < ?))""",
            (stale_cutoff, stale_cutoff),
        ).fetchall()
        for stale_alert in stale_alerts:
            conn.execute("UPDATE alerts SET status='resolved',resolved_at=COALESCE(resolved_at,?),last_updated_at=? WHERE id=?", (now_iso, now_iso, stale_alert["id"]))
            conn.execute("INSERT INTO alert_updates(alert_id,occurred_at,event_state,trigger,evidence) VALUES(?,?,?,?,?)", (stale_alert["id"], now_iso, stale_alert["event_state"], "auto_resolved_stale", json.dumps({"reason": "withdrawn_or_fading_without_recent_reports"})))
        limit_sql = " LIMIT ?" if limit is not None else ""
        event_query = f"""
            SELECT id, title, summary, category, subcategory, country_code, severity,
                   confidence, event_state, escalation_trend, classification_method,
                   classification_confidence, priority_score, importance_score, importance,
                   data_sources, last_seen_at, updated_at, occurred_at, event_time, created_at,
                   latitude, longitude, region, independent_source_count, source_count,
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
        existing_alerts: dict[int, dict] = {}
        event_ids = [int(event["id"]) for event in events]
        for offset in range(0, len(event_ids), 900):
            batch = event_ids[offset:offset + 900]
            placeholders = ",".join("?" for _ in batch)
            for row in conn.execute(
                f"SELECT m.event_id,e.name FROM event_entity_mentions m JOIN entities e ON e.id=m.entity_id WHERE m.event_id IN ({placeholders}) UNION ALL SELECT m.event_id,ea.alias AS name FROM event_entity_mentions m JOIN entity_aliases ea ON ea.entity_id=m.entity_id WHERE m.event_id IN ({placeholders})",
                batch + batch,
            ).fetchall():
                entity_map.setdefault(row["event_id"], []).append(row["name"])
            for row in conn.execute(
                f"SELECT event_id,suppressed_until FROM alert_event_suppressions WHERE event_id IN ({placeholders})",
                batch,
            ).fetchall():
                suppressions[int(row["event_id"])] = row["suppressed_until"]
            for row in conn.execute(
                f"SELECT * FROM alerts WHERE event_id IN ({placeholders}) AND rule_id IS NOT NULL ORDER BY id DESC",
                batch,
            ).fetchall():
                existing_alerts.setdefault(int(row["event_id"]), dict(row))
        # In-run event alerts accumulate all matching rules before evidence is
        # persisted, so rule iteration order cannot discard a valid match.
        created_alerts: dict[int, dict] = {}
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
        events_by_id = {int(event["id"]): event for event in events}
        metrics["events_considered"] = len(events)
        for rule in rules:
            if created >= max_per_run:
                break
            metrics["rules_evaluated"] += 1
            muted_until = _parse_time(rule.get("muted_until"))
            if muted_until and muted_until > now_dt:
                continue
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
            cap_reached_for_rule = False
            for event in events:
                activity_at = _event_activity_time(event)
                if watermark and activity_at and activity_at < watermark:
                    continue
                if activity_at and now_dt - activity_at > timedelta(hours=settings.alert_max_age_hours):
                    metrics["freshness_rejected"] += 1
                    continue
                if rule.get("situation_id") and event["id"] not in situation_members.get(rule["situation_id"], set()):
                    continue
                event["_entity_names"] = entity_map.get(event["id"], [])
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
                metrics["candidates"] += 1
                event_id = int(event["id"])
                in_run_alert = created_alerts.get(event_id)
                previous_alert = existing_alerts.get(event_id)
                current_snapshot = _event_snapshot(event)
                previous_evidence = {}
                if previous_alert:
                    try:
                        previous_evidence = json.loads(previous_alert.get("evidence") or "{}")
                    except (TypeError, ValueError):
                        previous_evidence = {}
                previous_snapshot = previous_evidence.get("snapshot") or ({
                    "severity": previous_alert.get("peak_severity") or previous_alert.get("severity") or 0,
                    "state": previous_evidence.get("event_state"),
                    "country_code": previous_evidence.get("country_code"),
                    "source_tier": previous_evidence.get("source_tier"),
                    "casualties": 0, "magnitude": 0,
                } if previous_alert else {})
                escalation_reasons = _escalation_reasons(previous_snapshot, current_snapshot) if previous_alert and not in_run_alert else []
                suppressed_until_value = suppressions.get(event_id)
                suppressed_until = _parse_time(suppressed_until_value)
                if suppressed_until and suppressed_until > now_dt and not in_run_alert and not escalation_reasons:
                    metrics["dedup_suppressed"] += 1
                    continue
                event_alert_at = (suppressed_until - timedelta(minutes=30)) if suppressed_until and not in_run_alert and not escalation_reasons else None
                try:
                    allowed, gate = alert_gate_decision(
                        event, now=now_dt, last_event_alert_at=event_alert_at,
                        sensitivity=sensitivity, source_tier=event.get("lowest_source_tier", "undeclared"),
                        has_news_source=bool(event.get("news_source_count")),
                        story_phase=None if escalation_reasons else event.get("escalation_trend"),
                        max_age_hours=settings.alert_max_age_hours,
                        min_severity=rule.get("min_severity"),
                        min_importance=rule.get("min_importance"),
                        allow_low_tier_source=bool(rule.get("allow_low_tier_source")),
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
                rule_evidence = {"id": rule["id"], "name": rule.get("name"), "reasons": reasons}
                if in_run_alert:
                    in_run_alert["evidence"]["matched_rules"].append(rule_evidence)
                elif previous_alert and escalation_reasons:
                    evidence = previous_evidence
                    evidence.setdefault("matched_rules", []).append(rule_evidence)
                    evidence.setdefault("timeline", []).append({"at": now_iso, "triggers": escalation_reasons, "snapshot": current_snapshot})
                    evidence["snapshot"] = current_snapshot
                    created_alerts[event_id] = {"id": previous_alert["id"], "event_id": event_id, "evidence": evidence,
                                                "updated": True, "snapshot": current_snapshot,
                                                "triggers": escalation_reasons,
                                                "occurrence_count": int(previous_alert.get("occurrence_count") or 1) + 1,
                                                "peak": max(float(previous_alert.get("peak_severity") or 0), current_snapshot["severity"])}
                    metrics["updated"] = metrics.get("updated", 0) + 1
                    delivery_ids.add(int(previous_alert["id"]))
                else:
                    evidence = {"reasons": reasons, "rule": rule.get("name"), "matched_rules": [rule_evidence],
                                "snapshot": current_snapshot, "timeline": [{"at": now_iso, "triggers": ["initial_alert"], "snapshot": current_snapshot}]}
                    cursor = conn.execute("""
                        INSERT OR IGNORE INTO alerts (rule_id, event_id, triggered_at, status, severity, confidence, title, reason, evidence, last_updated_at, occurrence_count, peak_severity, last_notified_severity)
                        VALUES (?, ?, ?, 'new', ?, ?, ?, ?, ?, ?, 1, ?, ?)
                        """, (rule["id"], event["id"], now_iso, event.get("severity"), event.get("confidence"), event.get("title"), rule.get("name"), json.dumps(evidence), now_iso, current_snapshot["severity"], current_snapshot["severity"]))
                    if cursor.rowcount:
                        created += 1
                        created_alerts[event_id] = {"id": cursor.lastrowid, "event_id": event_id, "evidence": evidence}
                        delivery_ids.add(int(cursor.lastrowid))
                        suppressions[event_id] = (now_dt + timedelta(minutes=30)).isoformat()
                        conn.execute("INSERT INTO alert_event_suppressions(event_id,suppressed_until,severity,created_at) VALUES(?,?,?,?) ON CONFLICT(event_id) DO UPDATE SET suppressed_until=excluded.suppressed_until,severity=excluded.severity,created_at=excluded.created_at", (event_id, suppressions[event_id], "critical" if float(event.get("severity") or 0) >= settings.alert_critical_severity else "high", now_iso))
                    if created >= max_per_run:
                        cap_reached_for_rule = True
                        break
            if not cap_reached_for_rule:
                conn.execute("UPDATE alert_rules SET last_evaluated_at=? WHERE id=?", (now_iso, rule["id"]))

        for alert in created_alerts.values():
            evidence_json = json.dumps(alert["evidence"])
            if alert.get("updated"):
                snapshot = alert["snapshot"]
                current_event = events_by_id[alert["event_id"]]
                conn.execute(
                    """UPDATE alerts SET evidence=?, status='new', severity=?, confidence=?, title=?,
                       last_updated_at=?, occurrence_count=?, peak_severity=?, last_notified_severity=?
                       WHERE id=?""",
                    (evidence_json, snapshot["severity"], current_event.get("confidence"), current_event.get("title"),
                     now_iso, alert["occurrence_count"], alert["peak"], snapshot["severity"], alert["id"]),
                )
                for trigger in alert["triggers"]:
                    conn.execute(
                        "INSERT INTO alert_updates(alert_id,occurred_at,severity,event_state,country_code,trigger,evidence) VALUES(?,?,?,?,?,?,?)",
                        (alert["id"], now_iso, snapshot["severity"], snapshot.get("state"), snapshot.get("country_code"), trigger, json.dumps(snapshot)),
                    )
            else:
                conn.execute("UPDATE alerts SET evidence=? WHERE id=?", (evidence_json, alert["id"]))
                timeline_entry = (alert["evidence"].get("timeline") or [{}])[0]
                snapshot = timeline_entry.get("snapshot", {})
                conn.execute(
                    "INSERT INTO alert_updates(alert_id,occurred_at,severity,event_state,country_code,trigger,evidence) VALUES(?,?,?,?,?,?,?)",
                    (alert["id"], timeline_entry.get("at", now_iso), snapshot.get("severity"), snapshot.get("state"), snapshot.get("country_code"), "initial_alert", json.dumps(snapshot)),
                )
            for matched_rule in alert["evidence"].get("matched_rules", []):
                conn.execute(
                    "INSERT OR IGNORE INTO alert_rule_matches(alert_id,rule_id,matched_at) VALUES(?,?,?)",
                    (alert["id"], matched_rule["id"], now_iso),
                )

        # Spatial convergence is a system signal, linked to its newest sample
        # event so it can use the same recency, severity and cooldown gates.
        from ..intelligence.convergence import spatial_convergence_cells
        for cell in spatial_convergence_cells(conn, now=now_dt, window_hours=24):
            representative = cell["representative_event"]
            event_id = representative["id"]
            event_alert_at = None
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
            cell_key = str(cell["cell"])
            existing_cell = conn.execute("SELECT * FROM alert_convergence_cells WHERE cell_key=?", (cell_key,)).fetchone()
            evidence = {"reasons": ["Three or more distinct event categories in one 1-degree cell during the last 24 hours", f"Noise gate result: {gate}"], "cell": cell["cell"], "score": cell["score"], "severity": cell["severity"], "event_types": cell["event_types"], "sample_event_ids": cell["sample_event_ids"], "nearest_country": cell.get("nearest_country")}
            if existing_cell:
                previous_sent = _parse_time(existing_cell["last_sent_at"])
                severity_rank = {"low": 1, "medium": 2, "high": 3, "critical": 4}
                increased = float(cell["score"]) > float(existing_cell["score"]) or severity_rank.get(cell["severity"], 0) > severity_rank.get(existing_cell["severity"], 0)
                if previous_sent and now_dt - previous_sent < timedelta(hours=24) and not increased:
                    continue
                prior_alert = conn.execute("SELECT occurrence_count FROM alerts WHERE id=?", (existing_cell["alert_id"],)).fetchone()
                conn.execute("UPDATE alerts SET evidence=?,severity=?,status='new',last_updated_at=?,occurrence_count=?,peak_severity=MAX(COALESCE(peak_severity,0),?),last_notified_severity=? WHERE id=?", (json.dumps(evidence), gate_event["severity"], now_iso, (prior_alert["occurrence_count"] if prior_alert else 1) + 1, gate_event["severity"], gate_event["severity"], existing_cell["alert_id"]))
                conn.execute("INSERT INTO alert_updates(alert_id,occurred_at,severity,trigger,evidence) VALUES(?,?,?,?,?)", (existing_cell["alert_id"], now_iso, gate_event["severity"], "convergence_score_increased", json.dumps(evidence)))
                conn.execute("UPDATE alert_convergence_cells SET last_sent_at=?,score=?,severity=? WHERE cell_key=?", (now_iso, cell["score"], cell["severity"], cell_key))
                metrics["updated"] += 1
                delivery_ids.add(int(existing_cell["alert_id"]))
            else:
                cursor = conn.execute("""
                    INSERT INTO alerts(rule_id,event_id,triggered_at,status,severity,confidence,title,reason,evidence,last_updated_at,occurrence_count,peak_severity,last_notified_severity)
                    VALUES(NULL,?,?, 'new', ?, ?, ?, 'Spatial convergence', ?, ?, 1, ?, ?)
                """, (event_id, now_iso, gate_event["severity"], representative.get("confidence"), title, json.dumps(evidence), now_iso, gate_event["severity"], gate_event["severity"]))
                conn.execute("INSERT INTO alert_convergence_cells(cell_key,alert_id,last_sent_at,score,severity) VALUES(?,?,?,?,?)", (cell_key, cursor.lastrowid, now_iso, cell["score"], cell["severity"]))
                created += 1
                delivery_ids.add(int(cursor.lastrowid))

        conn.execute(
            """INSERT INTO alert_evaluations(started_at,duration_ms,events_considered,candidates,created,updated,rejection_counts)
               VALUES(?,?,?,?,?,?,?)""",
            (started_at, (time.perf_counter() - started_clock) * 1000,
             metrics["events_considered"], metrics["candidates"], created, metrics["updated"],
             json.dumps({key: value for key, value in metrics.items() if key.endswith("_rejected") or key.endswith("_suppressed")})),
        )
    if delivery_ids:
        from .delivery import send_alert_background
        for alert_id in delivery_ids:
            send_alert_background(alert_id)
    logger.info(
        "[ALERTS] evaluation completed created=%s events_considered=%s rules_evaluated=%s "
        "freshness_rejected=%s rule_rejected=%s dedup_suppressed=%s cooldown_suppressed=%s",
        created, metrics["events_considered"], metrics["rules_evaluated"],
        metrics["freshness_rejected"], metrics["rule_rejected"],
        metrics["dedup_suppressed"], metrics["cooldown_suppressed"],
    )
    return created
