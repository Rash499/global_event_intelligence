"""Regression tests for alert freshness and event activity timestamps."""

from datetime import datetime, timedelta, timezone

from app.alerts.evaluator import alert_gate_decision, evaluate_all_rules
from tests.factories import insert_event


def test_alert_recency_uses_latest_reporting_activity_not_incident_time():
    now = datetime(2026, 12, 9, 12, 0, tzinfo=timezone.utc)
    event = {
        "severity": 9.0,
        "importance_score": 90,
        "occurred_at": (now - timedelta(days=10)).isoformat(),
        "event_time": (now - timedelta(days=10)).isoformat(),
        "last_seen_at": (now - timedelta(minutes=2)).isoformat(),
    }

    assert alert_gate_decision(event, now=now) == (True, "allowed")


def test_alert_recency_rejects_stale_reporting_activity_even_for_recent_incident():
    now = datetime(2026, 12, 9, 12, 0, tzinfo=timezone.utc)
    event = {
        "severity": 9.0,
        "importance_score": 90,
        "occurred_at": (now - timedelta(minutes=2)).isoformat(),
        "last_seen_at": (now - timedelta(minutes=16)).isoformat(),
    }

    assert alert_gate_decision(event, now=now) == (False, "recency_gate")


def test_evaluator_alerts_on_recent_report_about_old_event(client, conn):
    """The candidate query must not discard events by their old occurrence time."""
    now = datetime.now(timezone.utc)
    event_id = insert_event(
        conn,
        0,
        hours_ago=24 * 10,
        severity=9.0,
    )
    conn.execute(
        "UPDATE events SET last_seen_at = ?, importance_score = 90 WHERE id = ?",
        (now.isoformat(), event_id),
    )
    conn.execute(
        "INSERT INTO alert_rules (name, enabled) VALUES (?, 1)",
        ("Fresh reporting watch",),
    )

    assert evaluate_all_rules(now=now) == 1
    alert = conn.execute(
        "SELECT event_id, status FROM alerts WHERE event_id = ?",
        (event_id,),
    ).fetchone()
    assert alert is not None
    assert alert["status"] == "new"


def test_evaluator_does_not_alert_when_last_report_is_stale(client, conn):
    now = datetime.now(timezone.utc)
    event_id = insert_event(
        conn,
        0,
        hours_ago=1,
        severity=9.0,
    )
    conn.execute(
        "UPDATE events SET last_seen_at = ?, importance_score = 90 WHERE id = ?",
        ((now - timedelta(minutes=16)).isoformat(), event_id),
    )
    conn.execute(
        "INSERT INTO alert_rules (name, enabled) VALUES (?, 1)",
        ("Stale reporting watch",),
    )

    assert evaluate_all_rules(now=now) == 0
    assert conn.execute(
        "SELECT COUNT(*) FROM alerts WHERE event_id = ?",
        (event_id,),
    ).fetchone()[0] == 0
