from __future__ import annotations

import asyncio

import pytest

from app.alerts import channels
from app.alerts.delivery import _quiet_now, send_alert


class FakeResponse:
    status_code = 200
    headers = {}


class FakeClient:
    requests = []
    response = FakeResponse()

    def __init__(self, **kwargs):
        pass

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_args):
        return None

    async def post(self, url, **kwargs):
        self.requests.append((url, kwargs))
        return self.response


@pytest.mark.parametrize("name,config", [
    ("ntfy", {"topic_url": "https://ntfy.example/topic", "token": "secret"}),
    ("telegram", {"bot_token": "bot-token", "chat_id": "123"}),
    ("webhook", {"url": "https://hooks.example/alert", "secret": "secret"}),
])
def test_http_channels_send_with_user_agent(monkeypatch, name, config):
    FakeClient.requests = []
    monkeypatch.setattr(channels, "validate_url", lambda _url: None)
    monkeypatch.setattr(channels.httpx, "AsyncClient", FakeClient)
    result = asyncio.run(channels.channel_from_config(name, config).send({"title": "Test", "severity": 9}))
    assert result["status_code"] == 200
    assert FakeClient.requests
    assert FakeClient.requests[0][1]["headers"]["User-Agent"] == "GlobalEventIntelligence/1.0"


def test_http_rate_limit_is_returned_for_backoff(monkeypatch):
    class RateLimited(FakeResponse):
        status_code = 429
        headers = {"Retry-After": "23"}

    monkeypatch.setattr(channels, "validate_url", lambda _url: None)
    monkeypatch.setattr(channels.httpx, "AsyncClient", FakeClient)
    FakeClient.response = RateLimited()
    status, _error, delay = asyncio.run(send_alert({"title": "Test"}, {"channel": "ntfy", "config": '{"topic_url":"https://ntfy.example/topic"}'}))
    assert status == "failed" and delay == 23
    FakeClient.response = FakeResponse()


def test_webpush_uses_mocked_pywebpush(monkeypatch):
    import pywebpush
    calls = []
    monkeypatch.setattr(pywebpush, "webpush", lambda **kwargs: calls.append(kwargs))
    config = {"subscription": {"endpoint": "https://push.example/sub", "keys": {}},
              "vapid_private_key": "private", "vapid_subject": "mailto:test@example.org"}
    result = asyncio.run(channels.WebPushChannel(config).send({"title": "Critical", "severity": 9, "event_id": 42}))
    assert result["status_code"] == 201
    assert calls[0]["headers"]["Urgency"] == "high"
    assert calls[0]["headers"]["Topic"] == "42"


def test_smtp_uses_mocked_transport(monkeypatch):
    sent = []
    class FakeSmtp:
        def __init__(self, *_args, **_kwargs): pass
        def __enter__(self): return self
        def __exit__(self, *_args): return None
        def starttls(self): pass
        def login(self, *_args): pass
        def send_message(self, message): sent.append(message)
    monkeypatch.setattr(channels.smtplib, "SMTP", FakeSmtp)
    config = {"host": "mail.example", "from": "from@example.org", "to": "to@example.org"}
    assert asyncio.run(channels.SmtpChannel(config).send({"title": "Test"}))["status_code"] == 250
    assert sent[0]["Subject"] == "Test"


def test_quiet_hours_respect_timezone_and_overnight_window():
    from datetime import datetime, timezone
    channel = {"quiet_start": "22:00", "quiet_end": "06:00", "timezone": "UTC"}
    assert _quiet_now(channel, datetime(2026, 1, 1, 23, 0, tzinfo=timezone.utc))
    assert not _quiet_now(channel, datetime(2026, 1, 1, 12, 0, tzinfo=timezone.utc))


def test_digest_batches_low_alerts_once_per_channel(client, conn, monkeypatch):
    from datetime import datetime, timezone
    from app.alerts import delivery

    stamp = datetime.now(timezone.utc).isoformat()
    conn.execute("INSERT INTO notification_channels(channel,enabled,config,timezone,created_at,updated_at) VALUES('webhook',1,'{}','UTC',?,?)", (stamp, stamp))
    for index in range(2):
        event_id = conn.execute("INSERT INTO events(title,category) VALUES(?,?)", (f"Digest event {index}", "test")).lastrowid
        conn.execute("INSERT INTO alerts(event_id,triggered_at,status,severity,title) VALUES(?,?,'new',4,?)", (event_id, stamp, f"Digest event {index}"))
    sent = []
    async def fake_send(alert, _channel):
        sent.append(alert)
        return "sent", None, None
    monkeypatch.setattr(delivery, "send_alert", fake_send)

    assert delivery.send_daily_digests() == 1
    assert len(sent) == 1
    assert "2 alerts" in sent[0]["title"]
    assert "Digest event 0" in sent[0]["reason"] and "Digest event 1" in sent[0]["reason"]
    assert conn.execute("SELECT COUNT(*) FROM alert_deliveries WHERE status='sent'").fetchone()[0] == 2


def test_delivery_error_is_contained_and_reported_as_failure(monkeypatch):
    class BrokenChannel(channels.NotificationChannel):
        async def send(self, _alert):
            raise RuntimeError("provider down")
    monkeypatch.setitem(channels.CHANNELS, "broken", BrokenChannel)
    status, error, retry = asyncio.run(send_alert({"title": "Test"}, {"channel": "broken", "config": "{}"}))
    assert status == "failed" and error == "Delivery failed" and retry is None
    monkeypatch.delitem(channels.CHANNELS, "broken")


def test_ntfy_title_header_is_ascii_and_strips_newlines(monkeypatch):
    FakeClient.requests = []
    monkeypatch.setattr(channels, "validate_url", lambda _url: None)
    monkeypatch.setattr(channels.httpx, "AsyncClient", FakeClient)
    for title in ("Türkiye earthquake", "Київ", "Safe title\r\nX-Injected: yes"):
        asyncio.run(channels.NtfyChannel({"topic_url": "https://ntfy.example/topic"}).send({"title": title}))
    headers = [item[1]["headers"] for item in FakeClient.requests]
    assert all(value["Title"].isascii() for value in headers)
    assert all("\r" not in value["Title"] and "\n" not in value["Title"] for value in headers)


def test_webpush_payload_has_event_deep_link(monkeypatch):
    import pywebpush
    import json
    calls = []
    monkeypatch.setattr(pywebpush, "webpush", lambda **kwargs: calls.append(kwargs))
    config = {"subscription": {"endpoint": "https://push.example/sub", "keys": {}},
              "vapid_private_key": "private", "vapid_subject": "mailto:test@example.org"}
    asyncio.run(channels.WebPushChannel(config).send({"title": "Event", "severity": 9, "event_id": 42}))
    assert json.loads(calls[0]["data"])["url"] == "/#/event/42"


def test_webpush_expiry_status_is_preserved(monkeypatch):
    import pywebpush
    from app.alerts.channels import ChannelError

    class ExpiredResponse:
        status_code = 410

    def expired(**_kwargs):
        raise pywebpush.WebPushException("expired", response=ExpiredResponse())

    monkeypatch.setattr(pywebpush, "webpush", expired)
    channel = channels.WebPushChannel({"subscription": {"endpoint": "https://push.example/sub", "keys": {}},
                                       "vapid_private_key": "private"})
    with pytest.raises(ChannelError) as caught:
        asyncio.run(channel.send({"title": "Event", "event_id": 42}))
    assert caught.value.status_code == 410
