# Alert noise controls

Alert candidate selection is bounded to the preceding seven days, without the former default 400-event truncation. Per-rule `last_evaluated_at` is used as an activity watermark with a configurable five-minute overlap. A new/changed event is evaluated based on its latest of `last_seen_at` and `updated_at` (then occurrence/event/creation timestamps as fallback), not a fixed 15-minute publication window. The default maximum activity age is six hours.

For user rules, explicit `min_severity` and `min_importance` values override their respective global floors. If omitted, global defaults remain severity 6.5 and importance 30. Critical severity defaults to 8.5. Signed-in sensitivity preferences and the source-tier restriction for tier-3/4 news remain in effect. System-generated alert handling retains the global defaults. A rule may configure `min_confidence`; confidence is checked as a rule condition.

An evaluation-wide 60-second cooldown is not used: it caused the first event processed to suppress all following events. Current event-level duplicate suppression still prevents another rule from generating a second alert during the suppression interval. At most 20 alert rows are created per evaluation by default; the cap is configurable. Candidate iteration ranks by severity, importance, and activity recency.

Tier 3, tier 4 and undeclared news sources require a non-keyword ML/LLM classification. Structured provider observations without news articles are evaluated through their provider evidence. Sustained/fading story metadata suppresses repeat alerts. These are deterministic noise controls, not a prediction of future events.

Settings: `ALERT_MAX_AGE_HOURS=6`, `ALERT_MAX_PER_EVALUATION=20`, `ALERT_DEFAULT_MIN_SEVERITY=6.5`, `ALERT_DEFAULT_MIN_IMPORTANCE=30`, `ALERT_CRITICAL_SEVERITY=8.5`, and `ALERT_SAFETY_OVERLAP_MINUTES=5`.

## Current limitation

A single alert row per event/recipient with an aggregate list of every matching rule is not yet implemented. Existing `(rule_id,event_id)` uniqueness and event suppression mean the first matching rule can still determine the rule association. Escalation lifecycle and convergence deduplication are also not included in this initial correctness increment.
