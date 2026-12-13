from datetime import datetime, timedelta, timezone

from tests.factories import create_shared_alert_rule


def test_evaluator_cap_eventually_alerts_all_candidates_in_severity_order(client, conn, monkeypatch):
    from app.config import get_settings
    from app.alerts.evaluator import evaluate_all_rules

    monkeypatch.setattr(get_settings(), "alert_max_per_evaluation", 3)
    base = datetime.now(timezone.utc)
    stamp = (base - timedelta(minutes=20)).isoformat()
    for index in range(8):
        severity = 9.0 - index * 0.1
        conn.execute("INSERT INTO events(title,category,severity,importance_score,occurred_at,last_seen_at,updated_at,created_at) VALUES(?,?,?,?,?,?,?,?)",
                     (f"Capped candidate {severity}", "cap_followup", severity, 80, stamp, stamp, stamp, stamp))
    create_shared_alert_rule(client, {"name": "Cap followup", "category": "cap_followup"})
    counts = [evaluate_all_rules(now=base + timedelta(minutes=10 * step)) for step in range(4)]
    alerts = [dict(row) for row in conn.execute("SELECT id,event_id,severity FROM alerts ORDER BY id")]
    assert counts == [3, 3, 2, 0]
    assert len(alerts) == 8
    assert [item["severity"] for item in alerts] == sorted([item["severity"] for item in alerts], reverse=True)
    assert len({item["event_id"] for item in alerts}) == 8


def test_dispatch_routes_rule_matches_and_system_alerts_to_correct_channels(client, conn, monkeypatch):
    from app.alerts import delivery

    now = datetime.now(timezone.utc).isoformat()
    users = ["owner-a", "owner-b", "owner-unmatched"]
    rules = [conn.execute("INSERT INTO alert_rules(name,user_id,enabled) VALUES(?,?,1)", (f"r-{i}", user)).lastrowid for i, user in enumerate(users)]
    event_id = conn.execute("INSERT INTO events(title,category) VALUES('Routing event','test')").lastrowid
    alert_id = conn.execute("INSERT INTO alerts(rule_id,event_id,triggered_at,status,severity,title) VALUES(?,?,?,'new',9,'Rule')", (rules[0], event_id, now)).lastrowid
    conn.execute("INSERT INTO alert_rule_matches(alert_id,rule_id,matched_at) VALUES(?,?,?)", (alert_id, rules[0], now))
    conn.execute("INSERT INTO alert_rule_matches(alert_id,rule_id,matched_at) VALUES(?,?,?)", (alert_id, rules[1], now))
    system_id = conn.execute("INSERT INTO alerts(rule_id,event_id,triggered_at,status,severity,title) VALUES(NULL,?,?, 'new',9,'System')", (event_id, now)).lastrowid
    for user in users:
        conn.execute("INSERT INTO notification_channels(user_id,channel,enabled,config,timezone,created_at,updated_at) VALUES(?,'webhook',1,'{}','UTC',?,?)", (user, now, now))
    conn.execute("INSERT INTO notification_channels(channel,enabled,config,timezone,created_at,updated_at) VALUES('webhook',1,'{}','UTC',?,?)", (now, now))
    sent = []

    async def fake_send(alert, channel):
        sent.append((alert["id"], channel["id"]))
        return "sent", None, None

    monkeypatch.setattr(delivery, "send_alert", fake_send)
    delivery.dispatch_alert(alert_id)
    assert len([row for row in sent if row[0] == alert_id]) == 3
    assert conn.execute("SELECT COUNT(*) FROM alert_deliveries WHERE alert_id=?", (alert_id,)).fetchone()[0] == 3
    delivery.dispatch_alert(alert_id)
    assert conn.execute("SELECT COUNT(*) FROM alert_deliveries WHERE alert_id=?", (alert_id,)).fetchone()[0] == 3
    sent.clear()
    delivery.dispatch_alert(system_id)
    assert len([row for row in sent if row[0] == system_id]) == 4
    assert conn.execute("SELECT COUNT(*) FROM alert_deliveries WHERE alert_id=?", (system_id,)).fetchone()[0] == 4


def test_quiet_hour_deferred_alerts_are_grouped_when_window_ends(client, conn, monkeypatch):
    from app.alerts import delivery

    now = datetime.now(timezone.utc).isoformat()
    channel_id = conn.execute("INSERT INTO notification_channels(channel,enabled,config,quiet_start,quiet_end,timezone,created_at,updated_at) VALUES('webhook',1,'{}','00:00','00:00','UTC',?,?)", (now, now)).lastrowid
    ids = []
    for title, severity in (("First deferred", 7.5), ("Second deferred", 6.8)):
        event_id = conn.execute("INSERT INTO events(title,category) VALUES(?, 'test')", (title,)).lastrowid
        ids.append(conn.execute("INSERT INTO alerts(event_id,triggered_at,status,severity,title) VALUES(?,?,'new',?,?)", (event_id, now, severity, title)).lastrowid)
    sent = []

    async def fake_send(alert, _channel):
        sent.append(alert)
        return "sent", None, None

    monkeypatch.setattr(delivery, "send_alert", fake_send)
    for alert_id in ids:
        delivery.dispatch_alert(alert_id)
    conn.execute("UPDATE notification_channels SET quiet_start=NULL,quiet_end=NULL WHERE id=?", (channel_id,))
    conn.execute("UPDATE alert_deliveries SET next_attempt_at=? WHERE channel_id=?", (datetime.now(timezone.utc).isoformat(), channel_id))
    assert delivery.retry_due_deliveries() == 2
    assert len(sent) == 1
    assert "2 deferred alerts" in sent[0]["title"]
    assert "First deferred" in sent[0]["reason"] and "Second deferred" in sent[0]["reason"]


def test_quiet_hour_high_alert_is_deferred_then_sent_and_critical_bypasses(client, conn, monkeypatch):
    from app.alerts import delivery

    now = datetime.now(timezone.utc).isoformat()
    channel_id = conn.execute("INSERT INTO notification_channels(channel,enabled,config,quiet_start,quiet_end,timezone,created_at,updated_at) VALUES('webhook',1,'{}','00:00','00:00','UTC',?,?)", (now, now)).lastrowid
    event_id = conn.execute("INSERT INTO events(title,category) VALUES('Quiet test','test')").lastrowid
    alert_ids = []
    for severity in (7.5, 9.0):
        alert_ids.append(conn.execute("INSERT INTO alerts(event_id,triggered_at,status,severity,title) VALUES(?,?,'new',?,?)", (event_id, now, severity, f"Severity {severity}")).lastrowid)
    sent = []

    async def fake_send(alert, _channel):
        sent.append(alert["severity"])
        return "sent", None, None

    monkeypatch.setattr(delivery, "send_alert", fake_send)
    delivery.dispatch_alert(alert_ids[0])
    delivery.dispatch_alert(alert_ids[1])
    rows = conn.execute("SELECT alert_id,status FROM alert_deliveries WHERE channel_id=? ORDER BY alert_id", (channel_id,)).fetchall()
    assert [(row["alert_id"], row["status"]) for row in rows] == [(alert_ids[0], "deferred"), (alert_ids[1], "sent")]
    assert sent == [9.0]
    conn.execute("UPDATE notification_channels SET quiet_start=NULL,quiet_end=NULL WHERE id=?", (channel_id,))
    conn.execute("UPDATE alert_deliveries SET next_attempt_at=? WHERE alert_id=?", (datetime.now(timezone.utc).isoformat(), alert_ids[0]))
    assert delivery.retry_due_deliveries() == 1
    assert sent == [9.0, 7.5]
