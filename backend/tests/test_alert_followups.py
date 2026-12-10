from datetime import datetime, timedelta, timezone


def test_evaluator_cap_eventually_alerts_all_candidates_in_severity_order(client, conn, monkeypatch):
    from app.config import get_settings
    from app.alerts.evaluator import evaluate_all_rules

    settings = get_settings()
    monkeypatch.setattr(settings, "alert_max_per_evaluation", 3)
    base = datetime.now(timezone.utc)
    stamp = (base - timedelta(minutes=20)).isoformat()
    for index in range(8):
        severity = 9.0 - index * 0.1
        conn.execute(
            """INSERT INTO events(title,category,severity,importance_score,occurred_at,last_seen_at,updated_at,created_at)
               VALUES(?,?,?,?,?,?,?,?)""",
            (f"Capped candidate {severity}", "cap_followup", float(severity), 80, stamp, stamp, stamp, stamp),
        )
    client.post("/api/alert-rules", json={"name": "Cap followup", "category": "cap_followup"})

    counts = [evaluate_all_rules(now=base + timedelta(minutes=10 * step)) for step in range(4)]
    alerts = [dict(row) for row in conn.execute("SELECT id,event_id,severity FROM alerts ORDER BY id")]
    assert counts == [3, 3, 2, 0]
    assert len(alerts) == 8
    assert [item["severity"] for item in alerts] == sorted(
        [item["severity"] for item in alerts], reverse=True
    )
    assert len({item["event_id"] for item in alerts}) == 8
