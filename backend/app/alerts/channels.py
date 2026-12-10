"""Free-tier outbound alert transports. Secrets are supplied from DB config at send time."""
from __future__ import annotations

import asyncio
import smtplib
from abc import ABC, abstractmethod
from email.header import Header
from email.message import EmailMessage
from urllib.parse import urlparse
from typing import Any

import httpx

from ..security.ssrf import validate_url


class ChannelError(Exception):
    def __init__(self, message: str, retry_after: float | None = None, status_code: int | None = None):
        super().__init__(message)
        self.retry_after = retry_after
        self.status_code = status_code


class NotificationChannel(ABC):
    """Transport interface; channel implementations never persist credentials."""

    def __init__(self, config: dict[str, Any]):
        self.config = config

    @abstractmethod
    async def send(self, alert: dict) -> dict:
        raise NotImplementedError


def _safe_header(value: Any, limit: int = 180) -> str:
    cleaned = "".join(char for char in str(value) if char not in "\r\n" and ord(char) >= 32 and ord(char) != 127).strip()[:limit]
    return Header(cleaned, "utf-8").encode()


def _message(alert: dict) -> str:
    title = alert.get("title") or alert.get("event_title") or "Global event alert"
    return f"{title}\nSeverity: {alert.get('severity', 'unknown')}\n{alert.get('reason') or ''}".strip()


async def _post(url: str, *, headers: dict | None = None, json_body: dict | None = None,
                content: str | None = None, user_agent: str = "GlobalEventIntelligence/1.0") -> dict:
    if urlparse(url).scheme.lower() != "https":
        raise ChannelError("Notification endpoints must use HTTPS")
    await asyncio.to_thread(validate_url, url)
    request_headers = {"User-Agent": user_agent, **(headers or {})}
    async with httpx.AsyncClient(timeout=15, follow_redirects=False) as client:
        response = await client.post(url, headers=request_headers, json=json_body, content=content)
    if response.status_code == 429:
        retry = response.headers.get("Retry-After")
        try:
            delay = float(retry) if retry else 60.0
        except ValueError:
            delay = 60.0
        raise ChannelError("Remote service rate limited delivery", delay)
    if response.status_code >= 400:
        raise ChannelError(f"Remote service returned HTTP {response.status_code}")
    return {"status_code": response.status_code}


class NtfyChannel(NotificationChannel):
    async def send(self, alert: dict) -> dict:
        topic_url = str(self.config.get("topic_url") or "")
        if not topic_url:
            raise ChannelError("ntfy topic URL is not configured")
        headers = {"Title": _safe_header(alert.get("title") or alert.get("event_title") or "Event alert", 120)}
        token = self.config.get("token")
        if token:
            headers["Authorization"] = f"Bearer {token}"
        return await _post(topic_url, headers=headers, content=_message(alert))


class TelegramChannel(NotificationChannel):
    async def send(self, alert: dict) -> dict:
        token, chat_id = self.config.get("bot_token"), self.config.get("chat_id")
        if not token or not chat_id:
            raise ChannelError("Telegram bot token and chat ID are required")
        url = f"https://api.telegram.org/bot{token}/sendMessage"
        return await _post(url, json_body={"chat_id": chat_id, "text": _message(alert)})


class WebhookChannel(NotificationChannel):
    async def send(self, alert: dict) -> dict:
        url = self.config.get("url")
        if not url:
            raise ChannelError("Webhook URL is not configured")
        headers = {}
        if self.config.get("secret"):
            headers["Authorization"] = f"Bearer {self.config['secret']}"
        return await _post(str(url), headers=headers, json_body={"alert": alert})


class WebPushChannel(NotificationChannel):
    async def send(self, alert: dict) -> dict:
        try:
            from pywebpush import WebPushException, webpush
        except ImportError as exc:
            raise ChannelError("Web Push support is not installed") from exc
        subscription = self.config.get("subscription")
        vapid_key = self.config.get("vapid_private_key")
        if not subscription or not vapid_key:
            raise ChannelError("Web Push subscription and VAPID key are required")
        payload = {"title": alert.get("title") or alert.get("event_title"), "body": _message(alert),
                   "topic": str(alert.get("event_id", "alert")), "severity": alert.get("severity"),
                   "url": f"/#/event/{alert['event_id']}" if str(alert.get("event_id", "")).isdigit() else "/#/alerts"}
        urgency = "high" if float(alert.get("severity") or 0) >= 8.5 else "normal"
        try:
            await asyncio.to_thread(webpush, subscription_info=subscription, data=__import__("json").dumps(payload),
                                    vapid_private_key=vapid_key,
                                    vapid_claims={"sub": self.config.get("vapid_subject", "mailto:admin@localhost")},
                                    ttl=86400, headers={"Urgency": urgency, "Topic": payload["topic"][:32]})
        except WebPushException as exc:
            response = getattr(exc, "response", None)
            status_code = getattr(response, "status_code", None)
            raise ChannelError("Web Push delivery failed", status_code=status_code) from exc
        return {"status_code": 201}


class SmtpChannel(NotificationChannel):
    async def send(self, alert: dict) -> dict:
        cfg = self.config
        required = ("host", "from", "to")
        if any(not cfg.get(key) for key in required):
            raise ChannelError("SMTP host, from, and to are required")
        message = EmailMessage()
        message["Subject"] = _safe_header(alert.get("title") or alert.get("event_title") or "Event alert", 180)
        message["From"], message["To"] = cfg["from"], cfg["to"]
        message.set_content(_message(alert))

        def deliver():
            port = int(cfg.get("port") or 587)
            with smtplib.SMTP(cfg["host"], port, timeout=15) as smtp:
                if cfg.get("starttls", True):
                    smtp.starttls()
                if cfg.get("username"):
                    smtp.login(cfg["username"], cfg.get("password") or "")
                smtp.send_message(message)
        await asyncio.to_thread(deliver)
        return {"status_code": 250}


CHANNELS = {"ntfy": NtfyChannel, "telegram": TelegramChannel, "webhook": WebhookChannel,
            "web_push": WebPushChannel, "smtp": SmtpChannel}


def channel_from_config(name: str, config: dict[str, Any]) -> NotificationChannel:
    implementation = CHANNELS.get(name)
    if implementation is None:
        raise ChannelError(f"Unknown notification channel: {name}")
    return implementation(config)
