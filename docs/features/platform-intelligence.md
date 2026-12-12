# Platform Intelligence Increments (Phases 5–8, 10–12, 14, 15)

These increments extend existing surfaces. Each is deliberately
conservative: computed from stored records, labelled with its method,
and silent rather than speculative when evidence is absent.

## Phase 5 — GEOINT GeoJSON export
`GET /api/geoint/events.geojson` and `/api/geoint/situations.geojson`
export stored events and situations as GeoJSON FeatureCollections.
Every feature carries `location_precision`; country-precision and
unknown events are excluded rather than plotted at invented
coordinates. A situation feature is the bounding polygon of its
member events and is labelled as such — never presented as an
affected-area boundary.

## Phase 6 — Impact indicators
`GET /api/impact/countries/{code}` (Countries view → "Impact
indicators") reports stored event counts and max severity for a
fixed set of impact categories, active situation count, plus
quantified claims (Phase 4) attributed to the country as
`reported_claims` (value + analyst verification state + count).
These are *reported* figures: no exposure, infrastructure or
casualty modelling is performed, and the payload states this
explicitly (`method`).

## Phase 7 — Early warning
`GET /api/early-warning` (Overview → "Early warning") compares each
country's current window against the mean of the three preceding
equal windows. A finding needs ≥3 current events: **elevated** at
≥2× baseline, **high** when elevated with max severity ≥8, **watch**
when there is no baseline history (a new reporting area). Each
finding carries reason strings and its top evidence events, sorted
high → elevated → watch, then by ratio. It is a reporting-trend
indicator, **not a forecast** of real-world escalation, and the
payload says so.

## Phase 8 — Multilingual classification
Deterministic Spanish, French and German keyword sets
(`KEYWORDS_I18N` in `taxonomy.py`) are scored by the same classifier
as English, and `intelligence/language.py` detects en/es/fr/de from
stopword profiles (distinctive words weighted double; ties resolve
to `unknown`). Measured on the development set at introduction:
classification accuracy 0.7381 → 0.7857, macro-F1 0.4948 → 0.582,
multilingual tag 0/2 → 2/2; the dev baseline was re-issued
accordingly. This remains keyword-level support — no translation or
multilingual embeddings are claimed.

## Phase 10 — Alert watchlists: quiet periods, situation rules, assignment
Migration 17 adds `alert_rules.quiet_hours` (0–720h),
`alert_rules.situation_id` and `alerts.assigned_to`. The evaluator
skips a rule inside its own quiet period (measured from the rule's
last alert) and restricts situation rules to current situation
members. Existing duplicate suppression (`alert_event_suppressions`,
gate decisions) is unchanged. `POST /api/alerts/{id}/assign`
(sign-in required) assigns/unassigns the caller's own alerts;
another user's alert returns 404.

## Phase 11 — Graph exploration
`GET /api/graph/explore?item_type=event|situation|entity|claim&id=…&depth=1|2`
walks existing tables (entity mentions, situation membership,
claims, entity relationships) and returns nodes/edges for the
explorer and case building. Depth is capped at 2; unknown items
return 404, unknown types 422. No graph database is introduced —
SQLite joins over the existing schema.

## AI Assistant restoration — existing RAG workspace
The product decision of 2026-11-29 was explicitly reversed. The signed-in
AI Assistant workspace now calls the existing RAG pipeline through
`POST /api/ai/query`, with authenticated `/status` and `/suggestions`
endpoints. Hybrid lexical/vector retrieval, SQLite evidence hydration,
optional local Ollama generation, and database-backed citation validation
remain in `backend/app/rag/`; no second retrieval engine is added.

`POST /api/ai/evidence` remains a separate signed-in keyword-only evidence
lookup. It returns matched stored events and their linked articles without
generation, and abstains when nothing matches. `POST /api/ai/index` remains
administrator-only. See [AI Assistant](ai-assistant.md) for configuration,
security boundaries, statuses, and known limitations.

## Phase 14 — Pipeline stage metrics
`GET /api/system/pipeline-stages` aggregates the per-stage timings
already recorded in `collection_runs.details.stages_ms`
(`ingestion/service.py`) into median and max per stage, plus
per-provider run counts. No new instrumentation is added; stages a
run did not record simply do not appear.

## Phase 15 — Request IDs
Middleware honours an inbound `X-Request-ID` (truncated to 64
characters) or mints one, and echoes it on every response, so a
client-visible failure can be traced to server logs.

## Phase 13 — Workspace surfaces
The increments above are reachable in the UI without new rail
destinations: Overview carries the Early warning, Evidence search and GeoJSON export panels —
including inside the map dock's Summary tab; the Countries view
carries Impact indicators; Event Investigation carries the
Connected graph panel next to Claims. Test mocks for these panels
mirror the backend payload shapes exactly
(`insights.py` / `api/ai.py`); an invented mock shape once let a
render crash reach the dock on live data while unit tests stayed
green, and the mocks now record that.

## Tests

`backend/tests/test_platform_phases.py`: GeoJSON precision,
early-warning bands with evidence, impact labelling, graph
traversal, ES/FR classification and language detection, pipeline
stage aggregation, evidence abstention, request-ID echo, alert quiet
period + assignment. Assistant API and RAG behavior is covered by
`backend/tests/test_ai_assistant_api.py` and `backend/tests/test_rag.py`.
Frontend gates cover the Overview early-warning panel and Countries
impact panel via the existing view test suites.
