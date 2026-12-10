# Alert notification channels

Notification channels are configured per signed-in user at `POST /api/alerts/channels`; `GET /api/alerts/channels` redacts values whose field names indicate a token, secret, password, or private key. Use the channel's Send test action to verify setup. Configuration values are stored in the local SQLite database; protect the database file and backups as secrets. This implementation does not encrypt channel configuration at rest.

Supported transport names are `ntfy`, `telegram`, `webhook`, `web_push`, and `smtp`. They use free/self-hosted or free-tier endpoints; using a provider may still be subject to that provider's terms and limits. Outbound HTTP destinations are checked with the app's SSRF validator and redirects are not followed. ntfy requests include a User-Agent and retry metadata honors HTTP 429 Retry-After.

## Configuration examples

- **ntfy:** `{"topic_url":"https://ntfy.sh/your-private-topic","token":"optional-token"}`. Prefer a hard-to-guess topic or self-hosted instance; topic URLs and tokens are private.
- **Telegram:** `{"bot_token":"BOT_TOKEN","chat_id":"CHAT_ID"}`. Create a bot with Telegram's official bot tooling and start a conversation with it before sending.
- **Generic webhook:** `{"url":"https://your-public-webhook.example/alerts","secret":"optional-bearer-secret"}`. Only HTTPS public destinations are expected; private/local addresses are rejected by the SSRF guard.
- **Web Push:** `{"subscription":{"endpoint":"...","keys":{"p256dh":"...","auth":"..."}},"vapid_private_key":"...","vapid_subject":"mailto:operator@example.org"}`. The frontend registers `/service-worker.js`; provision a VAPID key pair and a browser subscription before enabling delivery. Severity maps to Push urgency and Topic collapses repeated event notifications.
- **SMTP:** `{"host":"smtp.example.org","port":587,"starttls":true,"username":"...","password":"...","from":"alerts@example.org","to":"operator@example.org"}`. SMTP uses Python's standard library and sends in a worker thread.

Each channel also accepts `quiet_start`, `quiet_end` in 24-hour `HH:MM` form and an IANA `timezone` (for example `Asia/Colombo`). Critical alerts bypass quiet hours; other immediate alerts are deferred/skipped during a quiet window. Lower severity alerts are grouped into a daily digest by the process-local scheduler.

## Delivery behavior and current limitations

Critical/high alerts are dispatched only after the evaluator's SQLite transaction commits. Channel exceptions are isolated from ingestion and recorded in `alert_deliveries`; retry attempts use bounded exponential backoff and provider Retry-After where available. Daily digests group low/medium alerts by channel. The application scheduler must be enabled for retries and daily digests. Without the scheduler, immediate notifications still run after evaluation, but failed attempts are not retried and digests are not sent. The scheduler remains process-local; no Redis/Celery or paid service is used.
