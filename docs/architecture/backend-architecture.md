# Backend Architecture

Status: `IMPLEMENTED`. Entry point: `backend/app/main.py`
(`uvicorn app.main:app --port 8000`). Python 3.11+, FastAPI 0.135,
Pydantic Settings 2.10.

## Application initialization (`main.py` lifespan)

1. `configure_logging(settings.log_level, settings.log_json)`
   (`app/logging_config.py`).
2. Database init + migrations (`app/database/`; see
   [database-design.md](database-design.md)).
3. Background tasks started with the app:
   - **retention purge** loop (`RETENTION_PURGE_INTERVAL_SECONDS`),
   - **startup RAG indexing** (`RAG_INDEX_ON_STARTUP`, bounded batches),
   - **scheduler loop** only when `SCHEDULER_ENABLED=true`
     (`app/scheduler/runner.py`): each provider runs independently at
     its configured interval (failures back off via a multiplier).
4. Middleware order: `ErrorResponseMiddleware`, CORS
   (`CORSMiddleware`, origins from `CORS_ORIGINS`), security-headers
   middleware (`X-Content-Type-Options`, `X-Frame-Options: DENY`,
   `Referrer-Policy`), rate-limit middleware.

Routers: `app/api/routes.py` composes the API routers; the weather
router is included separately in `main.py`.

## API route organization

| Module | Prefix | Contents |
| --- | --- | --- |
| `api/auth.py` | `/api/auth` | register, login, me, logout (scrypt, session rows) |
| `api/events.py` | `/api` | event list/latest/history/detail/timeline/image/seed |
| `api/countries.py` | `/api` | country profile + intelligence |
| `api/intelligence.py` | `/api` | dashboard, map events, search, countries/risk, convergence, spatial-convergence, anomalies, entities, alerts, alert rules, saved searches, reports, providers, taxonomy, system status, intelligence gaps |
| `api/historical.py` | `/api/intelligence` | history, trends, category/country history, compare, event timeline/related/sources |
| `api/statistics.py` | `/api` | global + overview statistics |
| `api/ingestion.py` | `/api` | `POST /ingestion/run` (any signed-in user), `GET /ingestion/status` |
| `api/interactions.py` | `/api` | interaction summary, event likes/comments (auth required) |
| `api/ai.py` | `/api/ai` | authenticated grounded assistant (`POST /query`, `GET /status`, `GET /suggestions`), deterministic evidence lookup (`POST /evidence`), admin-only indexing (`POST /index`) |
| `api/evaluation.py` | `/api/evaluation` | admin-only offline evaluation runs, comparisons, failures, exports, dataset inventory |
| `api/realtime.py` | `/api/realtime` | event updates, statistics, heatmap, notifications, health, authenticated WebSocket feed and sequence replay |
| `api/situations.py` | `/api/situations` | situation discovery, listing, details, analyst notes, merge/split and lifecycle actions |
| `api/cases.py` | `/api/cases` | analyst case records and polymorphic evidence items |
| `api/claims.py` | `/api` | event claim listing/extraction and claim review updates |
| `api/platform.py` | `/api` | GEOINT GeoJSON, early warning, country impact, graph exploration and pipeline stages |
| `api/health.py` | `/api` | `GET /health` |
| `weather/routes.py` | `/api/weather` | global weather brief, health |

Conventions:

- Read endpoints are public unless they touch personal data.
  Personal endpoints use `get_optional_user` (anonymous allowed,
  `user_id = NULL` shared rows when signed out) or `require_user`
  (401 when signed out — likes and comments).
- `/api/ai/index` requires `require_admin` (`users.role = 'admin'`,
  database-provisioned): 401 signed out/expired, 403 signed-in
  non-admin. `/api/ingestion/run` (Collect) requires only a signed-in
  user (`require_user`) — product decision; anonymous callers get 401.
- Input is validated with Pydantic models/Query constraints at the
  boundary; SQL is parameterized throughout (`database/queries.py`).

## Service organization

- `ingestion/` — provider registry + providers (`news.py`,
  `structured.py`, `context.py`), the pipeline orchestrator
  `service.py`, HTTP helpers.
- `intelligence/` — classification, deduplication, clustering support,
  geolocation, entities, `assessment.py` (severity/confidence/priority),
  anomalies/convergence, digest cache (`digest_cache.py` —
  precomputed snapshots invalidated by ingestion).
- `processing/analyzer.py` — legacy standalone helper, **not** wired
  into the pipeline (kept for reference; do not build on it).
- `alerts/evaluator.py` — `evaluate_all_rules()`, invoked at the end
  of each ingestion cycle (`ingestion/service.py`).
- `rag/` — indexing, embeddings, vector stores, hybrid retrieval,
  grounded answers, citation validation.
- `weather/`, `reports/` — Open-Meteo brief; report builder/exporter.
- `security/` — `ssrf.py` (only path for article-supplied URLs),
  `ratelimit.py` (process-local buckets).
- `scheduler/runner.py` — per-provider independent scheduling,
  digest refresh, `schedule_state()`.

## Request flow

```mermaid
sequenceDiagram
    participant UI as React workspace
    participant MW as Middleware (CORS · headers · rate limit)
    participant R as API route (api/*.py)
    participant S as Domain service (ingestion/ intelligence/ rag/ …)
    participant DB as SQLite (database/)
    UI->>MW: HTTP /api/*
    MW->>R: validated request
    R->>S: domain call (Pydantic-checked inputs)
    S->>DB: parameterized queries / write_connection
    DB-->>S: rows
    S-->>R: domain result (dicts/models)
    R-->>UI: JSON (errors as generic {detail})
```

## Data validation, errors, logging

- Errors surface as `{detail: ...}` with appropriate status codes;
  internal errors are caught by `ErrorResponseMiddleware` and never
  leak stack traces or internal addresses (covered by tests in
  `backend/tests/test_security.py`).
- Logging is stdlib `logging` via `logging_config.py`
  (`LOG_LEVEL`, `LOG_JSON`); secrets and raw bearer tokens are never
  logged (the rate limiter keys on `session:<sha256>` at most).
- Configuration lives in `app/config.py` (`Settings`); see
  `AGENTS.md` for the environment-variable reference and the startup
  guards (invalid values fail fast at import/startup).

## Background tasks summary

| Task | Trigger | Module |
| --- | --- | --- |
| Provider collection cycles | scheduler (opt-in) or signed-in `POST /api/ingestion/run` | `scheduler/runner.py`, `ingestion/service.py` |
| Alert evaluation | end of each ingestion cycle | `alerts/evaluator.py` |
| Digest snapshot refresh | scheduler + invalidation on ingest | `intelligence/digest_cache.py` |
| Retention purge | periodic lifespan task | `database/db.py: purge_expired_events` |
| RAG indexing | startup batches + admin `POST /api/ai/index` | `rag/` |

## Testing organization

`backend/tests/` (pytest): `test_api.py`, `test_security.py`
(SSRF/auth/rate limits), `test_foundation.py` (config/DB/migrations),
`test_intelligence.py`, `test_assessment.py` (scoring),
`test_providers_and_ingestion.py`, `test_phase8_providers.py`,
`test_historical.py`, `test_rag.py` (+ `eval_dataset.json`),
`test_worldmonitor_upgrades.py`, `test_free_tier_remediation.py`,
`test_article_pipeline.py`. Fixtures use temporary migrated SQLite
databases (`conftest.py`); provider HTTP/DNS is monkeypatched.
See [../engineering/testing-strategy.md](../engineering/testing-strategy.md).
