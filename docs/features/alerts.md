# Alerts

Status: **implemented with documented limits**. Alert evaluation, the in-app inbox, lifecycle actions, rule preview/editing, operational diagnostics, and optional external notification channels are available. The evaluator and scheduler are single-process; no distributed scheduler is used.

## Rules and evaluation

Rules support legacy single-country plus country-list, category/subcategory, radius, entity/canonical-name/alias, keyword and exclusion terms, severity/confidence/importance/magnitude, corroboration, source-tier, event-state, enabled, quiet-hours, and situation criteria. Region-specific matching is not exposed because ingestion does not reliably populate event region values. Keyword/entity matching uses Unicode-aware token boundaries and checks each entity name separately. Rule CRUD is `GET/POST/PATCH/DELETE /api/alert-rules`; `POST /api/alert-rules/preview` samples the preceding seven days and returns matching/gate counts, rejection reasons, and examples.

Evaluation runs synchronously after ingestion. Candidate selection uses the seven-day bound, per-rule activity watermark with overlap, latest reporting activity and configured maximum age. Candidates are severity/importance/activity ranked. When the configured new-alert cap is reached, the rule watermark is held so unprocessed candidates remain eligible in subsequent evaluations. Multiple rule matches are retained on a single event alert. Existing severity/state/corroboration/casualty/magnitude escalation writes timeline rows; stale fading/withdrawn events can auto-resolve. Spatial convergence is keyed by cell and isolated from normal-rule escalation history.

## Inbox, lifecycle and diagnostics

`GET /api/alerts` retains `{items, by_status}` and adds cursor/filter metadata, matched rule names, alert update rows, and safe HTTP(S) source links. The UI supports status/search/country/category filters, cursor loading, acknowledge/resolve/dismiss, one-hour snooze, matched-rule/timeline/occurrence/peak display, and diagnostics. `GET /api/alerts/diagnostics` shows recent evaluation runs; `GET /api/alerts/explain` explains a rule/event decision.

The rules list adds fired, acknowledged, dismissed, resolved and precision statistics using a grouped aggregate query (fixed query count rather than one query per rule). Precision is `(acknowledged + resolved) / fired` (null when there are no firings). A rule is flagged noisy when at least 10 alerts have fired and more than 70% were dismissed. The alert editor exposes the supported rule criteria; region is intentionally omitted. `GET /api/alerts/web-push/public-key` returns only the persisted public VAPID key.

## Notifications and data

Optional per-user channels are ntfy, Telegram, HTTPS webhook, Web Push, and SMTP. See [notification setup](alert-notifications.md) for configuration, secrets and operating semantics. Delivery runs after the evaluator transaction commits; provider failures are isolated and retried by the process-local scheduler. Critical alerts bypass quiet hours. Non-critical alerts in quiet hours are recorded as deferred and sent in one grouped message per channel after the quiet period ends. Low-severity alerts use a grouped daily digest. System convergence alerts (no rule owner) go to every enabled channel; rule alerts go to channels for all matched rule owners plus shared channels. This is shared, single-operator system-alert behavior.

Migrations 19–23 cover alert thresholds/matching, lifecycle and operations tables/columns, removal of the unused `alert_recipient_suppressions` table, and server-managed VAPID key storage. Migration 024 adds the recent event-feed ordering index; migration 025 adds cascading foreign keys to the situation-event membership junction. Channel configurations and delivery attempts are stored in SQLite. Secret-like fields are masked in channel list responses and are preserved if the client posts back the mask placeholder. Protect the SQLite database and backups; channel secrets are not encrypted at rest.

## Limits

The application remains single-node/process-local; scheduler retries/digests require the scheduler to be enabled. Web Push requires a secure browser context and permission. Automated E2E currently covers the workspace smoke/accessibility paths; the lifecycle workflow is also covered by backend API integration tests. Accessibility still requires human review; passing automated checks is not a WCAG certification.
