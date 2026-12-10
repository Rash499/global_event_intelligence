from datetime import datetime, timedelta, timezone


def test_alert_full_lifecycle_preview_snooze_diagnostics_and_mocked_test_notification(client, conn, monkeypatch):
    from app.alerts import delivery
    from app.alerts.evaluator import evaluate_all_rules

    registered = client.post("/api/auth/register", json={
        "email": "lifecycle-alert@example.com", "password": "long-demo-password", "display_name": "Alert Lifecycle",
    })
    headers = {"Authorization": f"Bearer {registered.json()['access_token']}"}
    now = datetime.now(timezone.utc)
    stamp = now.isoformat()
    conn.execute("INSERT INTO events(title,category,country_code,severity,confidence,importance_score,occurred_at,last_seen_at,updated_at,created_at) VALUES('Lifecycle conflict','lifecycle_e2e','LK',9,.95,90,?,?,?,?)", (stamp, stamp, stamp, stamp))
    rule_body = {"name": "Lifecycle watch", "category": "lifecycle_e2e", "min_severity": 8}
    rule = client.post("/api/alert-rules", headers=headers, json=rule_body)
    assert rule.status_code == 201
    preview = client.post("/api/alert-rules/preview", headers=headers, json=rule_body)
    assert preview.status_code == 200 and preview.json()["would_match"] == 1

    assert evaluate_all_rules(now=now) == 1
    alerts = client.get("/api/alerts?limit=10", headers=headers).json()["items"]
    alert = next(item for item in alerts if item["event_title"] == "Lifecycle conflict")
    snoozed = client.post(f"/api/alerts/{alert['id']}/snooze", headers=headers,
                          json={"until": (now + timedelta(hours=1)).isoformat()})
    assert snoozed.status_code == 200
    assert client.get("/api/alerts/diagnostics", headers=headers).json()["items"]

    channel = client.post("/api/alerts/channels", headers=headers,
                          json={"channel": "webhook", "enabled": True,
                                "config": {"url": "https://hooks.example/test", "secret": "secret"}})
    assert channel.status_code == 200
    sent = []

    async def mock_transport(alert_data, channel_data):
        sent.append((alert_data["title"], channel_data["channel"]))
        return "sent", None, None

    monkeypatch.setattr(delivery, "send_alert", mock_transport)
    test_result = client.post(f"/api/alerts/channels/{channel.json()['id']}/test", headers=headers)
    assert test_result.status_code == 200 and test_result.json()["sent"] is True
    assert sent == [("Test notification", "webhook")]
