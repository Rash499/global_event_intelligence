# Intelligence Pipeline

Status: `IMPLEMENTED` (deterministic; the only probabilistic parts
are the optional Ollama classification assist and the RAG assistant).
Code: `backend/app/intelligence/`, orchestrated from
`backend/app/ingestion/service.py`.

## Stages

```mermaid
flowchart TD
    A["Collected articles / observations"] --> B["Normalize + canonicalize"]
    B --> C["Article dedupe (URL → title similarity)"]
    C --> D["Event match via candidate index (time/location/category)"]
    D --> E["Classify (deterministic taxonomy; optional Ollama 2nd pass)"]
    E --> F["Geolocate (local gazetteer: exact → city → country)"]
    F --> G["Extract entities + mentions"]
    G --> H["Assess: severity · importance · confidence · priority"]
    H --> I["Persist event + articles + timeline; recompute statistics"]
    I --> J["Relationships + convergence (derived at read time)"]
    I --> K["Alert evaluation (end of cycle)"]
    I --> L["Digest snapshots (country risk · convergence)"]
```

### Deduplication and clustering (`intelligence/` + `service.py`)

- Articles: canonical URL first, then title similarity
  (`_ArticleDedupeIndex` buckets candidates so verdicts match a full
  scan — pinned by `test_dedupe_index_matches_full_scan_verdicts`).
- Events: an article joins an existing event through
  `_EventCandidateIndex` (1° geo cells + time window + category), or
  creates a new one. Same-country/same-category alone never merges —
  separate incidents become **related**, not merged
  (`test_two_separate_incidents_in_same_country_are_related_not_merged`).
- Syndicated copies are resolved to their canonical story and never
  count as independent corroboration anywhere downstream.

### Classification

Deterministic taxonomy (fixed category/subcategory set —
`GET /api/taxonomy`). Unclassifiable text falls back to `other`.
Optional two-stage hybrid: when `AI_CLASSIFICATION_ENABLED`, Ollama
may re-classify only low-confidence deterministic results, only
within the existing taxonomy (`AI_CLASSIFICATION_MIN_CONFIDENCE`
0.72, max `AI_CLASSIFICATION_MAX_PER_CYCLE` per cycle). Legacy
category labels map at read time; stored values are not rewritten.

### Geolocation

Local gazetteer (country/city registry + aliases + demonyms); no
external geocoding service is called. Precision is a first-class,
labelled property: `exact` / `approximate` / `city` / `country` /
`unknown`. Country-precision events are plotted at disclosed
**display anchors** (a per-event dot spread around the anchor),
never as incident locations; events without a usable location are
never plotted. Missing geography stays missing.

### Scoring (`intelligence/assessment.py`)

All scoring is deterministic and explainable; components are stored.

| Score | Meaning | Key inputs |
| --- | --- | --- |
| **Severity** (0–10) | how bad the incident is | evidence-based components (physical magnitude, reported casualties, scale, disruption…); missing evidence is declared, not defaulted |
| **Importance** (0–10) | how much the event matters for ranking surfaces | derived from severity; drives marker size (≥7 gets a pulse ring) |
| **Confidence** (0–1) | how well-corroborated the reporting is | independent publishers (syndicated = 0 credit), source tier, official confirmation, structured observation, recency half-life (`CONFIDENCE_RECENCY_HALF_LIFE_HOURS` 36h, max age 168h), penalties for syndication/single-source/ambiguity |
| **Priority** | triage ranking | severity × confidence with recency/escalation; ranking only — never displayed as importance |

`confidence_explanation` is a structured JSON object
(`{summary, corroboration_level, independent_publishers,
syndicated_publishers, publisher_families, duplicate_pairs,
limitations, state_reason}`). The API parses it to an object; the
frontend renders it through `ConfidenceExplanation`
(`EventInvestigation.jsx`) — never interpolate it into JSX directly
(that crashes React; fixed in PR #34).

Methodology deep dive: [../scoring-and-source-credibility.md](../scoring-and-source-credibility.md).
Regression fixtures: `backend/tests/eval_dataset.json`,
`test_assessment.py`, `test_intelligence.py`. Scoring weights are
not casually tunable — changes require evaluation evidence.

### Entities and relationships

Entities are extracted from event text and stored (`entities`,
`entity_aliases`, `event_entity_mentions`). Event relationships
(related/duplicate-of) are recorded in `event_relationships` and
derived views at read time (`GET /api/intelligence/events/{id}/related`).

### Convergence

- **Country convergence**: multiple categories accumulating in one
  country (digest) — [../geographic-convergence.md](../geographic-convergence.md).
- **Spatial convergence** (`GET /api/spatial-convergence`): 1° grid
  cells over 24h with ≥3 distinct event types; labels measure
  co-located reporting, not a single incident.

### Country and regional intelligence

- `GET /api/countries/{code}/risk`: stored events/articles/publishers,
  24h/7d movement, and `severity_distribution` (critical ≥ 8.5, high
  ≥ 6.5, moderate ≥ 4.5, low ≥ 2.5, minimal, **unassessed counted
  separately**; bands sum to `total_events`).
- Weighted instability indicator with component/coverage detail:
  [../country-instability-score.md](../country-instability-score.md).
- Anomaly detection over rolling baselines (z-scores):
  [../anomaly-baselines.md](../anomaly-baselines.md).
- Historical analysis: digest snapshots + `/api/intelligence/history|trends|compare`.

### Alerts

Alert rules are evaluated synchronously at the end of each ingestion
cycle (`alerts/evaluator.py: evaluate_all_rules`), applying recency,
importance, severity/sensitivity, source-tier, story-phase,
per-event dedup and cooldown gates — [../alert-gates.md](../alert-gates.md).
Detection is computed from collected reporting only; delivery is
in-app (alerts list/toasts), there is no external notification
channel.

## Source-provided vs system-derived vs AI-generated

| Kind | Examples | Trust rule |
| --- | --- | --- |
| Source-provided | titles, publish times, provider severity hints, structured observations | shown with provenance (publisher, tier, state affiliation) |
| System-derived | classification, dedupe/clustering, geolocation, scores, convergence, anomalies | deterministic, explainable from stored components |
| AI-generated | optional classification assist, assistant answers, `ai_assessment` text | labelled as AI/model output; assistant answers may only cite database-backed evidence |

Nothing in the system fabricates findings: unreported locations,
scores or sources render as unlocated/unassessed/absent.

## Measuring this pipeline

Every stage above is evaluated reproducibly against golden datasets
(classification, deduplication, clustering, geography, importance,
confidence calibration, source verification), with a stored baseline
and CI regression gates: see
[intelligence-evaluation.md](intelligence-evaluation.md).
