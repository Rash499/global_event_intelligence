# Alerts

Status: **in progress** — existing in-app rules and inbox remain supported; evaluation correctness improvements are being delivered incrementally.

## Existing user-facing functionality

- Alert rules: country, category/subcategory, severity, confidence, magnitude, event state, entity, keywords; create/list/delete.
- Alerts inbox with status transitions and per-user alert preferences.
- Saved searches alongside rules. Signed-out rules have `user_id = NULL` and are shared; signed-in rules are owner-scoped.

## Evaluation behavior

Evaluation runs synchronously at the end of an ingestion cycle. Candidate activity is selected over a seven-day upper bound and uses the latest of `last_seen_at` and `updated_at` (with occurrence/event/creation fallback). Per-rule `last_evaluated_at` is used as a watermark with a short overlap; default maximum activity age is six hours. This removes the previous 15-minute publication-age rejection for valid recently ingested events.

An evaluation-wide cooldown has been removed because it starved candidates after the first alert. Current event suppression continues to avoid duplicate alerts across rules. A configurable maximum of 20 alert rows per run is applied. Candidate events are ordered by severity, importance, then activity recency. Explicit rule severity and importance thresholds override the corresponding global floors; omitted thresholds use configured defaults. More details: [alert gates](../alert-gates.md).

## Database / settings

Migration 19 adds optional `alert_rules.min_importance`; it is additive. Alert evaluator settings are `ALERT_MAX_AGE_HOURS` (6), `ALERT_MAX_PER_EVALUATION` (20), `ALERT_DEFAULT_MIN_SEVERITY` (6.5), `ALERT_DEFAULT_MIN_IMPORTANCE` (30), `ALERT_CRITICAL_SEVERITY` (8.5), and `ALERT_SAFETY_OVERLAP_MINUTES` (5). No paid service or dependency was added.

## API

Current API remains `GET/POST/DELETE /api/alert-rules`, `GET /api/alerts`, status updates, and alert preferences. Rule PATCH, preview/backtest, diagnostics, notification channels, and alert-list filters/pagination are not yet implemented.

## Remaining planned work

The current increment does not yet aggregate matched rules into one alert per recipient, implement escalation/re-alert timelines or auto-resolution, improve term matching, deduplicate convergence alerts, or add notification channels. UI completion, evaluation diagnostics, rule statistics, pagination, and end-to-end alert lifecycle coverage also remain planned. No delivery beyond the existing in-app inbox is implemented.
