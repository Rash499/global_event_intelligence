# Alert system audit and implementation plan

## Scope and repository state

Audited the existing alert implementation before changing alert behavior. Current checkout is `arena/f6f7324b-global-event-intelligence`. The working tree already contains user changes across frontend navigation, map, docs, and evaluation components; those changes are out of scope and must be preserved. No new feature branch was created because the session is constrained to the current Arena branch.

## Existing architecture and lifecycle

1. Provider collection runs through `backend/app/ingestion/service.py::ingest_provider` (manual or scheduled).
2. Ingestion normalizes/merges reports into `events`, attaches articles and entity mentions, then commits the event transaction.
3. After commit, ingestion synchronously calls `evaluate_all_rules(limit=400)`; exceptions are logged and do not undo ingestion.
4. `backend/app/alerts/evaluator.py` loads enabled rules and a bounded event sample, builds entity names and situation membership, applies rule matchers and deterministic noise gates, then persists records to `alerts` plus `alert_event_suppressions`.
5. Scheduler is in-process (`backend/app/scheduler/runner.py`); scheduled providers use the same ingestion service, so alerts are indirectly periodic when scheduler and collection are enabled. There is no separate alert daemon.
6. `GET /api/alerts` in `backend/app/api/intelligence.py` returns a limited joined list and status counts. `POST /api/alerts/{id}/status` mutates lifecycle status. Rules are list/create/delete; preferences require sign-in. Ownership is inherited from the rule; shared and rule-less alerts are visible under current documented single-operator semantics.
7. `frontend/src/components/workspace/AlertsView.jsx` loads alerts/preferences/rules/anomalies, offers status filters, rule creation/deletion, acknowledge/resolve/dismiss and event navigation. `frontend/src/services/api.jsx` supplies corresponding API calls. `AlertToast.jsx` is a transient toast for new event notifications, not a persistent alert notification system.

## Data model and rule semantics

- `alert_rules` stores owner, enabled flag, country/category/subcategory, severity/confidence/magnitude, event state, entity, keywords, quiet-hours and situation scope.
- `alerts` links nullable `rule_id` to required `event_id`, with status, severity/confidence snapshot, title/reason/evidence and acknowledged/resolved timestamps. `UNIQUE(rule_id,event_id)` prevents a duplicate for a given rule/event; SQLite permits multiple NULL rule IDs, so it does not deduplicate system-generated spatial signals.
- `alert_event_suppressions` is keyed by event ID and stores a 30-minute suppression expiry. Other indexes include alert status/time and event ID.
- `_matches` treats rule predicates as AND; optional unset fields do not restrict matches. It evaluates country, category, subcategory, state, severity, confidence, source magnitude, title/summary keywords and entity mention names.
- Noise controls documented in `docs/alert-gates.md`: 15-minute recency, importance >=30, high/critical severity, account sensitivity, source-tier gate for news-backed events, sustained/fading suppression, 30-minute per-event suppression and 60-second global cooldown (critical can bypass only a preceding high alert).

## Initial findings (root causes / risks)

1. **Freshness uses event occurrence rather than latest activity.** Evaluator SQL and `alert_gate_decision` prioritize `occurred_at`, then `event_time`, then `created_at`; `last_seen_at` is not selected. An old incident receiving fresh articles can therefore be excluded by both the SQL window and the in-memory 15-minute gate. This is the confirmed defect most directly aligned with the reported symptoms.
2. **Candidate query and gate have separate timestamp definitions.** SQL uses `COALESCE(occurred_at,event_time,created_at)` for a seven-day sample while the in-memory gate uses the same order and 15-minute cutoff. Neither includes latest report activity. SQL fallback excludes null timestamps, while the gate tolerates missing time, so the semantics diverge.
3. **Candidate event retrieval is capped and ordering may starve valid events.** The fixed 400-row newest sample is selected before rule filtering. A high-volume database may have eligible events beyond that cap; there is no per-rule/database-side scope filtering.
4. **Per-event suppression is approximated from `suppressed_until - 30m`.** This infers a trigger timestamp rather than directly comparing suppression expiry with `now`; active suppressions can be tested directly. The underlying unique rule/event constraint blocks repeat rule-event rows permanently, while event suppression applies across rules for 30 minutes.
5. **System convergence alerts use `INSERT` rather than `INSERT OR IGNORE`.** `rule_id=NULL` bypasses the unique constraint, leaving their duplicate prevention dependent entirely on suppression/gates and not robust against other writers/retries.
6. **Rule parsing and malformed stored data.** Numeric conversion in `_matches` and gate logic may raise on malformed values; most rule validation occurs at the API schema boundary, but historical/direct DB data should not abort the whole evaluation batch.
7. **Diagnostics are sparse.** Evaluation returns only a created count. It does not report considered/rejected counts or distinct reasons; ingestion logs only overall exceptions. An expected alert is hard to diagnose operationally.
8. **Alert API is a list endpoint with `limit` (1–300), status filter and status counts, but no individual detail/history/stat endpoint; no server-side offset/page controls, severity/category/country/search/sorting filters. Rule enable/disable has no dedicated update endpoint, although create accepts `enabled` and delete exists.
9. **Lifecycle is status-based but permissive.** Any valid status can be set from any other valid state; timestamps are set on action but not cleared or transition-validated. Repeated actions can overwrite acknowledged/resolved timestamps. Existing tests cover basic acknowledgement and invalid status only.
10. **Notification scope is in-app polling/view load and transient realtime event toast.** No evidence of browser or external notifications; document as future work, not present functionality.
11. **Persistence/atomicity is SQLite transaction-based.** Evaluator holds `BEGIN IMMEDIATE` via `write_connection`, serializing writes and helping concurrency. Per-rule/event uniqueness is present. No alert-specific event/rule FK is declared in the original schema; event suppression has event FK. Avoid destructive schema changes absent clear need.

## API and frontend contract observed

- Endpoints: `GET/POST /api/alert-rules`, `DELETE /api/alert-rules/{id}`, `GET /api/alerts?status=&limit=`, `POST /api/alerts/{id}/status`, `GET/PUT /api/alerts/preferences`, plus saved-search and assignment routes in `api/intelligence.py`.
- Frontend expects `{items, by_status}` for alerts, `{items}` for rules, and posts `{status}` for lifecycle updates. It filters status client-side by requesting status from backend. Alert list rendering includes title, status, severity, rule, country and triggered time, plus evidence and event navigation. It does not show source details or separate latest activity.
- Auth is optional for shared alerts/rules; user-owned rule data is scoped in API queries. Preference and assignment APIs require authentication. Rate limits exist for alert paths.

## Recommended implementation plan

1. Change freshness SQL and gate to use one shared timestamp fallback: `last_seen_at`, `occurred_at`, `event_time`, `created_at`; parse timezone-aware/naive/invalid values consistently in UTC. Include missing timestamps safely and exclude invalid/stale rows deterministically.
2. Preserve all established gate thresholds/cooldowns and rule meaning. Add hermetic timestamp/gate tests and evaluator integration regressions for refreshed old incidents, stale activity, missing/invalid timestamps, inactive rules and matching/nonmatching rules.
3. Make suppression checks explicit and ensure system-generated convergence alerts cannot duplicate on repeat/concurrent evaluations, without weakening global cooldown. Verify transaction/unique constraints and do not reset data.
4. Add bounded structured evaluation diagnostics/logging and contain malformed event/rule data so one item does not stop later evaluations.
5. Audit lifecycle behavior against existing product semantics and make repeated actions stable without inventing incompatible states. Test API persistence and ownership.
6. Audit actual frontend filters/status action feedback and test them. Add only API/UX support warranted by the current model; document absent features.
7. Update alert documentation with verified architecture, limitations, and tests. Run focused plus full backend/frontend checks and inspect CI after pushing.

## Initial tests and evidence to collect

Existing backend coverage is in `backend/tests/test_api.py`, `test_api_validation.py`, `test_platform_phases.py`, and `test_qa_fixes.py`; frontend coverage is `AlertsView.test.jsx` and service tests. The current alert tests cover a seeded match, evaluator idempotence under the global cooldown, status acknowledgement, invalid status, owner scope and basic rule validation. Full test/check results are pending implementation.

## Implemented in this audit

- Confirmed and fixed the stale-incident root cause: both the SQL candidate window and in-memory 15-minute freshness gate now prefer `last_seen_at` before occurrence/event/creation timestamps. SQL checks timestamp validity as it falls back; in-memory parsing normalizes naive values to UTC and ignores invalid preferred values.
- Made active per-event suppressions an explicit check against `suppressed_until > now` before the inferred last-trigger calculation. The existing 30-minute suppression and unique `(rule_id,event_id)` constraint remain intact.
- Added evaluation summary logs with event/rule counts and rejection/suppression counts. Malformed matching/gate values are logged and isolated to the affected candidate rather than aborting other rule/event checks.
- Kept acknowledgement/resolution history timestamps stable when an action is repeated (`COALESCE(existing_timestamp, action_time)`). No lifecycle states or API routes were added.
- Added regression coverage for old occurrence + recent last-seen activity, stale last-seen activity, naive/invalid fallback, and existing rule/evaluator/status behavior.
- No schema migration or index change was needed. Existing `events(last_seen_at DESC)`, alert status/time and event indexes remain; `write_connection` continues to use SQLite `BEGIN IMMEDIATE` for serialized writes.

## Verification result and remaining scope

- Focused alert/API suites: 88 passed; full backend suite: 436 passed. Ruff lint passed for backend app/tests. Frontend lint, TypeScript check, unit tests (338 passed), and production build passed. Production build still reports the existing large Globe chunk warning.
- `ruff format --check` reported formatting differences in all four touched Python files (including pre-existing formatting in the large API/test files); CI does not run Ruff formatter, and no whole-file formatting churn was applied.
- No E2E alert lifecycle workflow was executed in this environment. Full CI status is not yet available for this working tree.
- Remaining limitations: alert retrieval remains capped by `limit` with no offset/cursor or severity/category/location/date/search/sort API filters; no per-alert GET/history/statistics endpoint; rule enable/disable is create-time only (delete exists, no update route); frontend does not yet offer search, date/location/category/severity filtering, sorting, or alert-list pagination; status transitions are accepted among the existing enum rather than constrained by a transition graph; no persistent notification channel beyond in-app alerts/transient event toast. No browser/email/push notification behavior is claimed.
- Alert generation is coupled to ingestion completion. The in-process scheduler schedules providers independently and provider failures retry, but when scheduling/collection is disabled there is no independent periodic alert sweep.

## Prioritized follow-up

- **P0:** Before multi-user deployment, replace shared `user_id=NULL` rule visibility/mutation semantics with explicit tenant ownership. Consider independent alert sweep health if ingestion can be disabled operationally.
- **P1:** Add server-side cursor pagination and query filters for alert lists; expose rule update/enable operations and explicit alert history if required by product. Review the fixed 400-candidate cap for high-volume starvation. Add a database uniqueness strategy for rule-less convergence records only if event/signal identity is defined without collapsing distinct legitimate signals.
- **P2:** Add alert-list search/location/category/severity/date/sort controls, persistent success feedback (implemented for status changes in this audit), and show supporting source/report details when the API contract supports them. Add dedicated evaluation-health diagnostics endpoint only if existing operations dashboard requires it.
- **P3:** Consider browser notifications or external delivery only as a separately specified feature; none is implemented or claimed today.

## Alert follow-up regression evidence (2026-12-10)

| Scenario | Before / reproduced failure | After / regression test |
| --- | --- | --- |
| Four eligible events matched by two rules | The baseline behavior had risk of the cap stopping work before all event matches were recorded. | `test_alerts_do_not_starve_other_events_or_rules`: 4 alerts, 4 unique event IDs, and both rule matches present on every alert. |
| Evaluation cap with eight eligible events | With cap 3 and rule watermark advanced after the first run: `[3, 0, 0, 0]` across four 10-minute evaluations. | `test_evaluator_cap_eventually_alerts_all_candidates_in_severity_order`: `[3, 3, 2, 0]`, all 8 alerts created once in severity order. |
| Quiet-hour high alert | Severity 7.5 was discarded during quiet hours and had no later delivery path. | `test_quiet_hour_high_alert_is_deferred_then_sent_and_critical_bypasses`: 7.5 is stored as deferred then sent after quiet hours; 9.0 bypasses quiet hours. Deferred items currently retry individually, not as one grouped send. |
| Entity canonical/alias match and cross-entity false positive | `COALESCE(alias, canonical)` hid `Hamas`; concatenated mentions `Saudi` + `Arabia` could incorrectly match `Saudi Arabia`. | `test_entity_rule_matches_canonical_and_alias_names` and `test_entity_rule_does_not_join_names_from_distinct_entities`: both canonical and alias rule matches are retained, separate entities do not combine. |

The updated SQLite benchmark is `test_alert_evaluator_5000_events_by_50_matching_rules_sqlite_budget`. Measured in the repository backend test environment with Python 3.11.2 and SQLite, 5,000 current-time events (severity 8, importance 80) matched by 50 enabled category-identical rules, with the alert cap set to 5,001. It created 5,000 alerts and 250,000 rule-match rows in 9.613 seconds (test wall-clock evaluator measurement). This is a local test measurement, not a production capacity claim.

The HTTP lifecycle test `test_alert_full_lifecycle_preview_snooze_diagnostics_and_mocked_test_notification` creates a rule, checks its 7-day preview, runs evaluation against a seeded event, snoozes the resulting alert, reads diagnostics, and sends a test notification through a mocked channel transport. It complements the existing browser smoke/accessibility suite; it is a backend API integration lifecycle test rather than a separate Playwright test.
