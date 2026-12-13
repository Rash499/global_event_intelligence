from datetime import datetime, timezone

from tests.factories import create_shared_alert_rule


def test_rule_list_includes_precision_and_noisy_rule_hint(client, conn):
    rule_id = create_shared_alert_rule(client, {"name": "Noisy follow-up"}).json()["id"]
    stamp = datetime.now(timezone.utc).isoformat()
    for index in range(10):
        status = "dismissed" if index < 8 else ("acknowledged" if index == 8 else "resolved")
        event_id = conn.execute("INSERT INTO events(title,category) VALUES(?,?)", (f"Stats {index}", "stats")).lastrowid
        conn.execute("INSERT INTO alerts(rule_id,event_id,triggered_at,status,severity,title) VALUES(?,?,?,?,?,?)",
                     (rule_id, event_id, stamp, status, 7, f"Alert {index}"))
    rule = next(item for item in client.get("/api/alert-rules").json()["items"] if item["id"] == rule_id)
    assert rule["stats"] == {"fired": 10, "acknowledged": 1, "dismissed": 8, "resolved": 1, "precision": 0.2, "dismissed_share": 0.8, "noisy": True}


def test_alert_list_includes_matched_rules_and_update_rows(client, conn):
    rule = create_shared_alert_rule(client, {"name": "Timeline rule"}).json()
    stamp = datetime.now(timezone.utc).isoformat()
    event_id = conn.execute("INSERT INTO events(title,category) VALUES('Timeline event','timeline')").lastrowid
    alert_id = conn.execute("INSERT INTO alerts(rule_id,event_id,triggered_at,status,severity,title,evidence) VALUES(?,?,?,'new',8,'Timeline','{}')", (rule["id"], event_id, stamp)).lastrowid
    conn.execute("INSERT INTO alert_rule_matches(alert_id,rule_id,matched_at) VALUES(?,?,?)", (alert_id, rule["id"], stamp))
    conn.execute("INSERT INTO alert_updates(alert_id,occurred_at,severity,trigger,evidence) VALUES(?,?,8,'crossed_critical','{}')", (alert_id, stamp))
    alert = next(item for item in client.get("/api/alerts?limit=10").json()["items"] if item["id"] == alert_id)
    assert alert["matched_rules"] == [{"id": rule["id"], "name": "Timeline rule"}]
    assert alert["updates"][0]["trigger"] == "crossed_critical"
