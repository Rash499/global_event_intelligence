# Alerts

Status: **partially implemented**. Rule evaluation, an in-app inbox, lifecycle updates, diagnostics, and rule preview are present. External delivery and the complete planned UI remain outstanding.

## Rules and evaluation

Rules support legacy single-country plus country-list, category/subcategory, region, radius, entity/alias, keyword and exclusion terms, severity/confidence/importance/magnitude, corroboration, source-tier, event-state, enabled, quiet-hours, and situation criteria. Keyword matching uses Unicode-aware token boundaries. Rule CRUD includes GET/POST/PATCH/DELETE; POST preview samples the preceding seven days and returns matched counts, gate counts, rejection reasons, and up to five events.

Evaluation runs synchronously after ingestion. Candidate selection uses a seven-day bound, a per-rule activity watermark with overlap, latest reporting activity (`last_seen_at`/`updated_at`), and configurable maximum age. The old evaluation-wide cooldown is removed. Candidate rows are severity/importance/activity ranked, capped at a configurable 20 new alerts per evaluation, and matching rule IDs/reasons are retained in alert evidence. Suppression and entity mentions are preloaded for candidate event IDs.

Configured global thresholds apply when a rule omits its threshold. Explicit rule severity and importance are honored. Tier 3/4 news is still gated unless a rule explicitly allows lower-tier sources. See [alert gates](../alert-gates.md).

## Lifecycle and diagnostics

Severity/state/corroboration/casualty/magnitude escalation can update an existing alert and write timeline rows; withdrawn or stale fading events can auto-resolve. Alert snooze and temporary rule mute endpoints are present. Spatial convergence cells are keyed and deduped, with a 24-hour cooldown unless score/severity increases.

Endpoints include `GET/POST/PATCH/DELETE /api/alert-rules`, `POST /api/alert-rules/preview`, `GET /api/alerts` (cursor and filters), status/snooze actions, `GET /api/alerts/diagnostics`, and `GET /api/alerts/explain`. The existing `{items, by_status}` response is preserved with additive pagination metadata. Evaluation-run and lifecycle evidence are persisted.

## Database and limitations

Migrations 19–21 are additive. New tables/columns cover rule thresholds/matching, matched rules, alert update history, convergence cells, recipient suppression keys, evaluation runs, notification channel configuration/delivery attempts, snooze, and lifecycle counters. Delivery channel persistence exists, but channel sending, retries, digests, quiet-hour delivery routing, test notifications, and Web Push service-worker integration are not implemented. No alert-channel secrets are configured in the repository.

The frontend has not yet been upgraded to the full requested rule editor, live preview, advanced filters/pagination, grouped updates, snooze/mute controls, unread count, or critical-alert toast. The alert lifecycle E2E workflow and manual accessibility review are outstanding. Do not treat axe or automated tests as proof of WCAG conformance.
