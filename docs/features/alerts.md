# Alerts

Status: **partially implemented**. Rule evaluation, an in-app inbox, lifecycle updates, diagnostics, and rule preview are present. External delivery and the complete planned UI remain outstanding.

## Rules and evaluation

Rules support legacy single-country plus country-list, category/subcategory, radius, entity/alias, keyword and exclusion terms, severity/confidence/importance/magnitude, corroboration, source-tier, event-state, enabled, quiet-hours, and situation criteria. Region matching is intentionally not exposed because event region values are not reliably populated by ingestion. Keyword matching uses Unicode-aware token boundaries. Rule CRUD includes GET/POST/PATCH/DELETE; POST preview samples the preceding seven days and returns matched counts, gate counts, rejection reasons, and up to five events.

Evaluation runs synchronously after ingestion. Candidate selection uses a seven-day bound, a per-rule activity watermark with overlap, latest reporting activity (`last_seen_at`/`updated_at`), and configurable maximum age. The old evaluation-wide cooldown is removed. Candidate rows are severity/importance/activity ranked, capped at a configurable 20 new alerts per evaluation, and matching rule IDs/reasons are retained in alert evidence. Suppression and entity mentions are preloaded for candidate event IDs.

Configured global thresholds apply when a rule omits its threshold. Explicit rule severity and importance are honored. Tier 3/4 news is still gated unless a rule explicitly allows lower-tier sources. See [alert gates](../alert-gates.md).

## Lifecycle and diagnostics

Severity/state/corroboration/casualty/magnitude escalation can update an existing alert and write timeline rows; withdrawn or stale fading events can auto-resolve. Alert snooze and temporary rule mute endpoints are present. Spatial convergence cells are keyed and deduped, with a 24-hour cooldown unless score/severity increases.

Endpoints include `GET/POST/PATCH/DELETE /api/alert-rules`, `POST /api/alert-rules/preview`, `GET /api/alerts` (cursor and filters), status/snooze actions, `GET /api/alerts/diagnostics`, and `GET /api/alerts/explain`. The existing `{items, by_status}` response is preserved with additive pagination metadata. Evaluation-run and lifecycle evidence are persisted.

## Database and limitations

Migrations 19–21 are additive. New tables/columns cover rule thresholds/matching, matched rules, alert update history, convergence cells, recipient suppression keys, evaluation runs, notification channel configuration/delivery attempts, snooze, and lifecycle counters. The backend includes ntfy, Telegram, generic webhook, Web Push, and SMTP transports; post-commit delivery, per-channel quiet hours, retry metadata, grouped daily digests, and test-notification APIs. Channel configuration is owner-scoped and secret-like fields are redacted from GET responses. See [notification setup](alert-notifications.md). The implementation is still under verification; Web Push subscription enrollment and lifecycle/delivery E2E coverage remain outstanding.

The frontend now has alert search filters, cursor loading, a live rule preview, enable/disable/mute actions, one-hour snooze, diagnostics, channel configuration/test controls, update timeline snippets, and a separate critical alert toast. The editor does not yet expose every matching field or support loading an existing rule into edit mode; richer unread-state handling, comprehensive grouped repeats, and the full alert lifecycle E2E remain outstanding. Manual accessibility review is also required. Do not treat axe or automated tests as proof of WCAG conformance.
