"""Alert-rule summaries must aggregate in fixed query count, not per rule."""

from __future__ import annotations

from datetime import datetime, timezone
import importlib


def test_alert_rule_listing_batches_statistics_and_preserves_counts(conn, monkeypatch):
    rule_ids = [
        conn.execute("INSERT INTO alert_rules (name, enabled) VALUES (?, 1)", (f"Rule {i}",)).lastrowid
        for i in range(15)
    ]
    stamp = datetime.now(timezone.utc).isoformat()
    alert_one = conn.execute(
        "INSERT INTO alerts (rule_id, event_id, triggered_at, status) VALUES (?, 101, ?, 'acknowledged')",
        (rule_ids[0], stamp),
    ).lastrowid
    conn.execute(
        "INSERT INTO alert_rule_matches (alert_id, rule_id, matched_at) VALUES (?, ?, ?)",
        (alert_one, rule_ids[0], stamp),
    )
    alert_two = conn.execute(
        "INSERT INTO alerts (rule_id, event_id, triggered_at, status) VALUES (?, 102, ?, 'dismissed')",
        (rule_ids[0], stamp),
    ).lastrowid
    conn.execute(
        "INSERT INTO alert_rule_matches (alert_id, rule_id, matched_at) VALUES (?, ?, ?)",
        (alert_two, rule_ids[1], stamp),
    )
    conn.commit()

    rules_api = importlib.import_module("app.api.intelligence.alerts.rules")
    original_get_connection = rules_api.get_connection
    select_statements = []

    def traced_connection():
        database = original_get_connection()
        database.set_trace_callback(
            lambda statement: select_statements.append(statement)
            if statement.lstrip().upper().startswith(("SELECT", "WITH"))
            else None
        )
        return database

    monkeypatch.setattr(rules_api, "get_connection", traced_connection)
    result = rules_api.alert_rules(user=None)

    assert len(select_statements) == 2
    items = result["items"]
    assert len(items) == 15
    by_id = {item["id"]: item["stats"] for item in items}
    assert by_id[rule_ids[0]] == {
        "fired": 2,
        "acknowledged": 1,
        "dismissed": 1,
        "resolved": 0,
        "precision": 0.5,
        "dismissed_share": 0.5,
        "noisy": False,
    }
    assert by_id[rule_ids[1]]["fired"] == 1
    assert by_id[rule_ids[1]]["dismissed"] == 1
    assert by_id[rule_ids[2]] == {
        "fired": 0,
        "acknowledged": 0,
        "dismissed": 0,
        "resolved": 0,
        "precision": None,
        "dismissed_share": 0.0,
        "noisy": False,
    }
