# Ingestion Pipeline

Status: `IMPLEMENTED`. Orchestrator: `backend/app/ingestion/service.py`;
registry: `backend/app/ingestion/registry.py`; providers:
`backend/app/ingestion/providers/` (`news.py`, `structured.py`,
`context.py`).

## Stages

```mermaid
flowchart TD
    Trig["Trigger: signed-in POST /ingestion/run · scheduler · seed"]
    Trig --> Cycle["Collection cycle (service.ingest)"]
    Cycle --> Fetch["Per-provider fetch (isolation: one failing provider never stops the others)"]
    Fetch --> Norm["Normalize title / URL / timestamps / metadata"]
    Norm --> Canon["Canonical URL + syndication resolution"]
    Canon --> Dedup["Article dedupe index (URL, then title similarity)"]
    Dedup --> Match["Event candidate index: match existing event or create"]
    Match --> Persist["Persist articles · events · mentions · timeline"]
    Persist --> Stats["Recompute event statistics · invalidate digests"]
    Stats --> Alerts["evaluate_all_rules()"]
    Stats --> Idx["Schedule incremental RAG indexing"]
    Fetch -.-> Health["Record run + health (circuit, freshness, silent-zero)"]
```

Details that matter:

- **Triggers**: manual (`POST /api/ingestion/run`, any signed-in user,
  serialized by an in-process lock), the optional scheduler
  (`SCHEDULER_ENABLED`), or seeding. A cycle is synchronous. Both
  triggers run the **same canonical path** (`ingestion.service.ingest`);
  the scheduler calls `ingest_provider(key, trigger="scheduled")` and
  never processes records itself.
- **Retries & circuit breaker**: `PROVIDER_MAX_RETRIES` (3) with
  exponential backoff and jitter from
  `PROVIDER_RETRY_BACKOFF_SECONDS` (2); permanent auth/config errors
  (401/403) fail fast without retries; after
  `PROVIDER_CIRCUIT_FAILURE_THRESHOLD` (4) consecutive failures the
  circuit opens for `PROVIDER_CIRCUIT_COOLDOWN_SECONDS` (900).
- **Health/freshness**: every run is recorded (`collection_runs`);
  providers report freshness; **silent-zero detection** flags 3+
  consecutive empty-but-"successful" runs (see
  [../provider-freshness-and-gaps.md](../provider-freshness-and-gaps.md)).
- **Deduplication**: articles dedupe by canonical URL then title
  similarity (`_ArticleDedupeIndex`); articles then match to events
  via `_EventCandidateIndex` (time/location/category aware) —
  create or merge (`_create_event_from_article` / `_merge_article`).
- Structured providers (earthquakes, alerts, fires) produce
  **observations** that update/create events through the same path.

## Providers (verified in `registry.build_providers()`)

Registration ≠ enablement: read live state from `GET /api/providers`.

| Provider | Data type | Integration method | Implementation | Failure handling |
| --- | --- | --- | --- | --- |
| GDELT | news articles | HTTP API (JSON) | `IMPLEMENTED` | self-pacing ≥5s, 429 honoured w/ Retry-After + backoff; per-profile isolation |
| RSS | news articles | configured feed list (feedparser) | `IMPLEMENTED` | per-feed failure isolation; state-affiliated excluded unless `RSS_INCLUDE_STATE_AFFILIATED` |
| Google News | news articles | Google News RSS queries | `IMPLEMENTED` | per-query isolation |
| USGS | earthquake observations | GeoJSON feed (no key) | `IMPLEMENTED` | retries + circuit breaker; magnitude/feature caps |
| NASA EONET | natural-event observations | REST API v3 (no key) | `IMPLEMENTED` | retries + circuit breaker |
| GDACS | disaster alert observations | REST API (no auth) | `IMPLEMENTED` | alert level → severity hint; retries |
| WHO | outbreak news | OData JSON API (no key; RSS retired upstream) | `IMPLEMENTED` | retries + circuit breaker |
| ReliefWeb | humanitarian reports | API v2 (`appname` approval-gated) | `IMPLEMENTED`, disabled by default | 403 when appname unapproved; health reports it |
| NASA FIRMS | fire detections | area CSV API (free MAP_KEY) | `IMPLEMENTED`, credential-gated, disabled by default | detections labelled as detections, not incidents |
| CAP | emergency alerts | configured CAP XML feeds | `IMPLEMENTED` (feeds via `CAP_FEED_URLS`) | per-feed isolation; geometry kept |
| ACLED | conflict events | API (token, licence-controlled) | `IMPLEMENTED`, disabled by default, `UNVERIFIED` live | not-configured state without token |
| UCDP | conflict events | GED API (free token) | `IMPLEMENTED`, disabled by default, `UNVERIFIED` live | not-configured state without token |
| UNHCR | displacement statistics | public API | `IMPLEMENTED`, `UNVERIFIED` live | context observations only |
| OFAC | sanctions lists | public XML download | `IMPLEMENTED`, `UNVERIFIED` live | per-country counts only |
| State Dept | travel advisories | public RSS | `IMPLEMENTED`, `UNVERIFIED` live | labelled as a US-government assessment |
| Polymarket | market context | public read API | `IMPLEMENTED`, opt-in, disabled by default | context signal only — never presented as the platform's prediction |

Per-provider enablement flags (`<KEY>_ENABLED`), credentials, cost and
licence posture: [../data-sources.md](../data-sources.md) and the
provider table in `AGENTS.md`.

## Scheduling

`scheduler/runner.py`: one independent loop entry per provider, each
at `SCHEDULER_<KEY>_INTERVAL_SECONDS` (600–86400s); failures reschedule
with a multiplier (backoff), successes at the base interval. Each job
runs the canonical ingestion service for that provider
(`ingest_provider(..., trigger="scheduled")`), so scheduled and manual
collection share collection, normalisation, deduplication,
classification, event matching/creation, structured observations,
assessments, alert evaluation, RAG indexing and post-commit realtime
publication. The service records the run itself — the scheduler keeps
no processing logic of its own. (Before this was unified, the
scheduler collected and recorded runs but silently discarded the
records; `test_scheduled_job_processes_and_persists_like_manual`
guards the fix.) A per-provider `_running` guard prevents overlapping
runs of the same provider without locking the whole scheduler.
Digest snapshots refresh on the same loop; ingestion invalidates
them. Scheduling is **off by default** — a deployment that never
enables it collects only on manual runs.

Collection reliability details (provider base class):

- retries use exponential backoff **with jitter**; failures that
  retrying cannot fix (HTTP 401/403, invalid credentials) fail fast
  and are flagged `permanent_error` in the run details instead of
  being retried every cycle;
- records rejected by normalisation are tallied **with reasons**
  (`details.rejections`, e.g. `missing_url`/`missing_title`) so a
  provider payload change is diagnosable from the run record;
- every run row's `details.stages_ms` records where the cycle spent
  its time (`collect_ms` per provider; cycle-shared `processing_ms`,
  `publication_ms`, `alerts_ms`).

## Shared provider coordination

Manual (`POST /api/ingestion/run`) and scheduled runs share one
coordination mechanism (`ingestion/coordination.py`): a process-local
`asyncio.Lock` per provider key, acquired non-blockingly by
`ingestion.service.ingest` and always released in a `finally` block
(cancellation included). Consequences:

- the same provider never collects/processes in two runs at once;
- unrelated providers still run concurrently — there is no global
  ingestion lock;
- a busy provider is reported as an explicit **skipped** run
  (`status="skipped"`, `skipped_reason="already_running"`), recorded
  in `collection_runs` without touching provider failure/freshness
  counters — a skip is never reported as a successful empty
  collection;
- the API preserves its historical contract: when *every* requested
  provider is skipped, `POST /api/ingestion/run` still returns 409;
  partial skips return 200 with `providers_skipped` populated;
- `GET /api/ingestion/status` reports `providers_running` alongside
  the legacy `running` flag.

## Per-provider processing statistics

Every record keeps its originating provider key through the pipeline,
and provider metrics are attributed from those records — never from
cycle totals (the pre-Phase-2 code assigned aggregate event counts to
every provider in the cycle). Attribution policy:

- an event is **created** by the provider whose record created it
  (exactly one provider, counted once);
- an event is **updated** for a provider once per distinct event the
  provider contributed evidence to, unless that provider created the
  event itself in the same cycle;
- a re-delivered structured observation updates its event
  (deduplicated — not a failure);
- overall cycle totals are the sums of the provider attributions.

Provider rows (API summary + `collection_runs`) carry records
received/accepted/rejected/skipped/failed, articles created /
duplicate, events created / updated, observations
received/created/updated/rejected/failed, `processing_status`
(`success` / `partial` / `failed` / `empty` / `collection_failed` /
`not_run` / `skipped`) and `processing_ms`. No schema change was
needed: existing `collection_runs` columns hold the headline counts
and the remainder lives in the `details` JSON.

## Structured observation failure handling

Each observation is validated before persistence
(`_validate_observation`): malformed records are *rejected* with a
category (`invalid_payload`, `missing_identifier`,
`invalid_coordinates`, `invalid_timestamp`) rather than raising.
Persistence exceptions are categorised (`database_failure` for
`sqlite3.Error`, otherwise `unexpected_failure`), recorded per
observation (provider, observation id, stage, category, sanitised
message, timestamp, run id — never full payloads, bounded to 10 per
run in `details.observation_failures`), and never terminate the
batch. A provider whose observations fail while its collection
succeeded is downgraded to `degraded` with
`processing_status=partial|failed`, so health never claims success
for work that did not persist.

## Stage-level observability

Every cycle has a `run_id` (uuid) returned in the summary and stored
on each run row. A reusable `StageTracker`
(`ingestion/stages.py`, monotonic `perf_counter` durations) records
the lifecycle stages — collection, normalization, validation
(measured with normalization), deduplication, classification,
geolocation, event matching, article persistence, structured
observation persistence, intelligence assessment, realtime
publication, alert evaluation, RAG indexing — each with duration,
received/processed/accepted/rejected/skipped counts, failure count
and error categories. A stage that raises records `status="failed"`
with its duration before the exception propagates; stages that did
not execute are absent rather than zero-filled. The snapshot is
returned as `stages` in the ingestion summary and persisted inside
each run's `details` JSON (no extra tables/writes; the legacy
`details.stages_ms` summary is kept for compatibility).

## Persistence & errors

Normalized records persist inside the cycle's transactions; provider
errors are recorded as run outcomes (`unavailable`, `not_configured`,
`disabled`...) and never abort the cycle. External fetch timeouts:
`INGESTION_TIMEOUT_SECONDS` (25s) per cycle bound,
`EXTERNAL_REQUEST_TIMEOUT_SECONDS` (20s) per request. Article-body
fetching (image discovery) goes through the SSRF-guarded fetcher
(`app/security/ssrf.py`) — the only path allowed to fetch
article-supplied URLs.
