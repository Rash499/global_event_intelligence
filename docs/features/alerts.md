# Alerts

Status: `IMPLEMENTED` (in-app delivery; no external notification
channel exists).

## Purpose

Tell the user when newly collected reporting matches what they care
about — without alert fatigue from duplicates, syndication echoes,
or stale stories.

## User-facing functionality

- Alert rules (country, category/subcategory, min severity,
  confidence, magnitude, event state, entity, keywords) — create,
  list, delete.
- Alerts inbox with status transitions, per-user alert preferences
  and sensitivity.
- Saved searches alongside rules.
- Signed-out use is allowed: rules store `user_id = NULL` (shared);
  signed-in users' rules are theirs. (Known semantics — see
  Limitations.)

## Implementation

- Evaluation is **synchronous at the end of each ingestion cycle**
  (`alerts/evaluator.py: evaluate_all_rules(limit=400)`), not a
  separate daemon.
- Gates, in order: recency window, importance floor, severity vs
  per-user sensitivity, source tier, story phase, per-event
  deduplication (`alert_event_suppressions`), global cooldown.
- Freshness uses the event's latest known activity timestamp, falling
  back in order through `last_seen_at`, `occurred_at`, `event_time`,
  and `created_at`. Invalid preferred timestamps fall through to the
  next valid value; naive values are interpreted as UTC. The SQL
  candidate window uses the same field priority and ignores invalid
  timestamp strings rather than allowing them to mask valid fallbacks.
- Evaluator emits structured summary logs for start/completion and
  counts for candidate events, enabled rules, freshness/rule rejects,
  event deduplication and global cooldown exclusions. Rule/event values
  that fail numeric/data parsing are skipped and logged without ending
  the whole batch.
  Full spec: [../alert-gates.md](../alert-gates.md).
- API: `GET/POST /api/alert-rules`, `DELETE /api/alert-rules/{id}`,
  `GET /api/alerts`, `POST /api/alerts/{id}/status`,
  `GET/PUT /api/alerts/preferences`,
  `GET/POST/DELETE /api/saved-searches` (`api/intelligence.py`).
- Frontend: `AlertsView.jsx`, `AlertToast.jsx`.

## Database and external dependencies

`alert_rules`, `alerts`, `alert_event_suppressions`,
`user_alert_preferences`, `saved_searches`. No external delivery
dependency (no email/webhook/push exists).

## Tests

Backend alert-gate tests and `AlertsView`-adjacent suites; E2E
covers the alerts surface render and accessibility.

## Known limitations

- Delivery is in-app only; nothing is pushed when the app is closed.
- Anonymous rules are shared (`user_id = NULL`) — acceptable for the
  single-operator deployment; must be revisited before any
  multi-tenant use.
- Evaluation happens on ingestion cycles, so with the scheduler off,
  alerts only appear after manual collection runs.
