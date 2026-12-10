def test_vapid_public_key_is_generated_once_and_private_key_stays_server_side(client, conn):
    first = client.get("/api/alerts/web-push/public-key")
    assert first.status_code == 200
    body = first.json()
    assert len(body["public_key"]) > 60
    assert "private" not in str(body).lower()
    second = client.get("/api/alerts/web-push/public-key")
    assert second.json()["public_key"] == body["public_key"]
    row = conn.execute("SELECT private_key_pem,public_key FROM alert_vapid_keys WHERE id=1").fetchone()
    assert row and row["private_key_pem"].startswith("-----BEGIN PRIVATE KEY-----")
    assert row["public_key"] == body["public_key"]


def test_expired_web_push_subscription_disables_channel(client, conn, monkeypatch):
    import asyncio
    from app.alerts import delivery
    from app.alerts.channels import ChannelError
    now = "2026-12-10T09:00:00+00:00"
    channel_id = conn.execute("INSERT INTO notification_channels(channel,enabled,config,timezone,created_at,updated_at) VALUES('web_push',1,'{}','UTC',?,?)", (now, now)).lastrowid

    class Expired:
        async def send(self, _alert):
            raise ChannelError("subscription expired", status_code=410)

    monkeypatch.setattr(delivery, "channel_from_config", lambda *_args: Expired())
    result = asyncio.run(delivery.send_alert({"title": "Expired", "severity": 9}, {"id": channel_id, "channel": "web_push", "config": "{}"}))
    assert result[0] == "failed"
    assert conn.execute("SELECT enabled FROM notification_channels WHERE id=?", (channel_id,)).fetchone()[0] == 0


def test_channel_secrets_are_masked_and_preserved_when_client_posts_masks(client):
    registered = client.post("/api/auth/register", json={
        "email": "all-channels@example.com", "password": "long-demo-password", "display_name": "Channel Secrets",
    })
    headers = {"Authorization": f"Bearer {registered.json()['access_token']}"}
    configs = {
        "ntfy": {"topic_url": "https://ntfy.sh/private-topic", "token": "ntfy-token"},
        "telegram": {"bot_token": "telegram-token", "chat_id": "12345"},
        "webhook": {"url": "https://hooks.example/private", "secret": "hook-secret"},
        "smtp": {"host": "smtp.example", "from": "a@example.com", "to": "b@example.com", "password": "smtp-password"},
        "web_push": {"subscription": {"endpoint": "https://push.example/sub", "keys": {"auth": "auth"}}, "vapid_private_key": "vapid-private"},
    }
    for channel, config in configs.items():
        assert client.post("/api/alerts/channels", headers=headers, json={"channel": channel, "config": config}).status_code == 200
    listed_items = client.get("/api/alerts/channels", headers=headers).json()["items"]
    listed = {item["channel"]: item["config"] for item in listed_items}
    assert listed["ntfy"]["topic_url"] == "••••••"
    assert listed["telegram"]["bot_token"] == "••••••"
    assert listed["webhook"]["url"] == "••••••"
    assert listed["smtp"]["password"] == "••••••"
    assert listed["web_push"]["vapid_private_key"] == "••••••"

    for channel, masked in listed.items():
        assert client.post("/api/alerts/channels", headers=headers,
                           json={"channel": channel, "config": masked}).status_code == 200
    from app.database.db import get_connection
    db = get_connection()
    try:
        stored = {row["channel"]: __import__("json").loads(row["config"]) for row in
                  db.execute("SELECT channel,config FROM notification_channels WHERE user_id=?", (listed_items[0]["user_id"],))}
    finally:
        db.close()
    for channel, config in configs.items():
        for key, secret in config.items():
            if key in {"topic_url", "token", "bot_token", "url", "secret", "password", "vapid_private_key"}:
                assert stored[channel][key] == secret
