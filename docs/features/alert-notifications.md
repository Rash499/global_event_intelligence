# Alert notification channels

Channels are configured per signed-in user at `GET/POST /api/alerts/channels`. Secret-like fields are redacted from reads; posting the returned mask placeholder or omitting an existing secret preserves its stored value. Configurations live in the SQLite database and backups, which must be protected as secrets. Channel values are not encrypted at rest.

Supported transports are ntfy, Telegram, HTTPS webhook, Web Push, and SMTP. They use free/self-hostable or provider free-tier offerings; provider terms and limits still apply. Outbound HTTP endpoints are checked by the SSRF validator and redirects are not followed.

## Configure channels

The Alerts page has fields for channel-specific credentials, quiet-hours start/end, and timezone. The timezone defaults to the browser's IANA timezone. Use **Send test** after saving.

- **ntfy:** enter a topic URL such as `https://ntfy.sh/your-private-topic` and optionally an access token. Use a hard-to-guess topic or a self-hosted ntfy server; treat the topic URL as private.
- **Telegram:** enter the bot token and chat ID. Create the bot with Telegram's official bot tooling and start a conversation before testing.
- **Webhook:** enter an HTTPS public URL and optionally a bearer secret. Local/private destinations are rejected by SSRF protection.
- **SMTP:** enter host, port, from/to addresses, optional username/password, and choose STARTTLS. SMTP is sent using Python's standard library.
- **Web Push:** sign in, open Alerts → Notification channels → Web Push → **Enable Web Push on this browser**, then grant browser notification permission. `GET /api/alerts/web-push/public-key` generates and returns only the public VAPID key on first use. The browser's service worker creates the subscription and saves it to the signed-in user's channel. The private VAPID key is persisted server-side and never returned from the public-key or channel-list endpoint. Use **Unsubscribe** to remove the browser subscription. Web Push requires a secure browser context. Push clicks open the related event when the alert has an event ID and otherwise open the alerts view.

## Delivery behavior

Rule-generated alerts are routed to channels owned by all users whose rules matched the alert, plus shared `user_id = NULL` channels. Each channel receives at most one delivery attempt per alert. System convergence alerts have no rule owner and are delivered to every enabled channel. This is shared single-operator behavior; operators should understand that enabling a channel also opts it into system alerts.

Critical alerts (severity at or above the configured critical threshold) bypass quiet hours. Non-critical alerts occurring during quiet hours are stored as `deferred`; once quiet hours end, pending deferred alerts for each channel are sent in one grouped message. Lower-severity alerts are grouped in a daily digest by the process-local scheduler. The scheduler also retries failed deliveries with bounded exponential backoff and honors HTTP 429 `Retry-After` where supplied. Failed transports are isolated from ingestion/evaluation; delivery starts after the evaluator's SQLite transaction commits.

The scheduler is process-local. Without it, immediate delivery still occurs, but retries and daily digests do not. Expired Web Push endpoints returning HTTP 404 or 410 disable the channel. ntfy title headers are newline-sanitized and RFC 2047 encoded for non-ASCII text.
