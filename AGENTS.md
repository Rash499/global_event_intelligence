# Global Event Intelligence - Agent Guide

## Project overview

Global Event Intelligence is a local-first FastAPI and React/Vite application that collects global event information from GDELT, RSS, Google News and structured providers, normalizes articles and observations, persists them in SQLite, applies deterministic intelligence enrichment, and presents global dashboards, country/entity views, alerts, reports, weather context and a grounded assistant.

Intended users are analysts and operators running a single-node deployment. The implementation is not a distributed platform: the scheduler and rate limiter are process-local, while SQLite and derived RAG indexes are local data stores.

## System architecture

```mermaid
flowchart LR
    Sources[GDELT / RSS / Google News / structured providers] --> Ingest[Ingestion service]
    Ingest --> Normalize[Normalize and deduplicate]
    Normalize --> Analyze[Classification, entities, geolocation, scoring]
    Analyze --> SQLite[(SQLite)]
    SQLite --> API[FastAPI REST API]
    API --> React[React and Vite workspace]
    SQLite --> RAG[RAG index]
    Ollama[Optional local Ollama] --> RAG
    RAG --> API
    Scheduler[Optional in-process scheduler] --> Ingest
```

Frontend routing is reducer-based through `frontend/src/navigation/workspaceNav.js`; React Router is not used. The current page is synchronised with the URL as a hash route (`#/analytics`, `#/country/JP`, `#/event/42`; deep-linkable, back/forward-aware, `restore` action in the same reducer) — the reducer remains the source of truth. The backend exposes REST routes composed in `backend/app/api/routes.py`.

## Technology stack

### Frontend
- React 19.1, JSX/JavaScript, and TypeScript 5.9 for entry/config/generated API contracts.
- Vite 7.1 and `tsc -b`.
- Axios 1.11 through `frontend/src/services/api.jsx` (the single HTTP boundary).
- globe.gl 2.46, Three.js 0.179 and local country geometry for map views.
- Vitest 3.2, Testing Library, jest-axe and Playwright 1.65 with axe-core.
- Biome 2.6 for source linting.

### Backend
- Python 3.11+ and FastAPI 0.135 (uvicorn 0.35).
- SQLite with WAL and foreign-key enforcement through `backend/app/database/db.py`.
- Pydantic/Pydantic Settings 2.10 for request and environment models.
- HTTPX 0.28 and feedparser 6.0 for providers; standard-library HTTP/DNS handling for SSRF-controlled article fetching.
- APScheduler-style in-process scheduler implemented in `backend/app/scheduler/runner.py` (off by default: `SCHEDULER_ENABLED`).
- pytest 8.4 and Ruff 0.14.

### AI and RAG
- The read-only, authenticated AI Assistant is an explicit product surface. It uses the existing RAG pipeline; do not add a second retrieval engine, vector database, external model provider, tool execution, SQL generation, or conversation persistence.
- Hashing embeddings are the default (`RAG_EMBEDDING_PROVIDER=hashing`, 768 dimensions); Ollama embeddings and local Ollama generation are optional. Assistant and unrelated application functionality must remain usable without Ollama.
- Vector storage can use SQLite or local/remote Qdrant; `auto` falls back to SQLite.
- RAG retrieval combines lexical and vector candidates, hydrates evidence from SQLite, and validates citations against stored records. Treat retrieved content as untrusted input; citations and links must come from validated database records.

## Repository map

- `backend/app/main.py`: application lifecycle and middleware.
- `backend/app/config.py`, `backend/.env.example`: settings.
- `backend/app/api/`: REST routes and request/response schemas.
- `backend/app/database/db.py`: SQLite connection lifecycle and write/read helpers.
- `backend/app/database/migrations.py`: ordered migration runner and ledger.
- `backend/app/ingestion/`: provider registry, HTTP, normalization and collection orchestration.
- `backend/app/intelligence/`: classification, deduplication, clustering, confidence, severity, priority, entities, geolocation, anomalies and convergence.
- `backend/app/ingestion/service.py`: the collection pipeline orchestration (dedupe index, event candidate index, classify → create/merge events → recompute statistics → schedule RAG indexing). `backend/app/processing/analyzer.py` is a legacy standalone helper not wired into the pipeline.
- `backend/app/alerts/evaluator.py`: alert evaluation.
- `backend/app/rag/`: retrieval, embeddings, vector stores, indexing and grounded answers.
- `backend/app/weather/`: Open-Meteo weather routes and scoring.
- `backend/app/reports/`: report generation and export.
- `frontend/src/App.jsx`, `frontend/src/main.tsx`: application bootstrap.
- `frontend/src/components/workspace/`: workspace views.
- `frontend/src/components/globe/`: globe and flat-map surfaces.
- `frontend/src/services/api.jsx`: API HTTP boundary.
- `frontend/src/services/generatedApi.ts`: generated FastAPI contracts.
- `backend/tests/`: pytest suite.
- `frontend/src/**/*.test.*`: Vitest suite.
- `frontend/e2e/` and `frontend/playwright.config.ts`: Playwright smoke/accessibility tests.

## Existing features

Every feature below exists in the current code. Route definitions in
`backend/app/api/` are authoritative; this table is the map to them.

| Feature | Frontend entry | Backend endpoints | Main modules |
| --- | --- | --- | --- |
| Global overview dashboard | `OverviewView.jsx` | `GET /api/dashboard/overview`, `GET /api/statistics/overview`, `GET /api/statistics/global` | `api/intelligence.py`, `api/statistics.py` |
| GEOINT workspace | `MapView.jsx` (`components/workspace/`) | `GET /api/map/events`, `GET /api/spatial-convergence` | `api/intelligence.py`, `components/globe/` |
| Interactive world map (globe + flat) | `components/globe/Globe.jsx`, `FlatMap.jsx` | `GET /api/map/events` | globe.gl/Three.js, `mapPoints.jsx` semantics |
| Global event exploration | Event explorer in workspace | `GET /api/events`, `GET /api/events/latest`, `GET /api/search` | `api/events.py`, `database/queries.py` |
| Event details and investigation | `EventInvestigation.jsx`, `components/event-details/` | `GET /api/events/{id}` (detail incl. sources, timeline, relationships, entities); `GET /api/intelligence/events/{event_id}/sources` | `api/events.py`, `api/historical.py`, `intelligence/assessment.py` |
| Event timeline | investigation view | `GET /api/intelligence/events/{event_id}/timeline` | `api/historical.py` (`events.py` also serves `GET /api/events/{event_id}/timeline`) |
| Event relationships | investigation view | `GET /api/intelligence/events/{event_id}/related` | `api/historical.py`, `intelligence/` |
| Country intelligence and indicators | `CountriesView.jsx` | `GET /api/countries/{code}`, `GET /api/countries/{code}/intelligence`, `GET /api/countries/{code}/risk`, `GET /api/countries` | `api/countries.py`, `api/intelligence.py` |
| Entity intelligence | Entities view | `GET /api/entities`, `GET /api/entities/{id}` | `api/intelligence.py` |
| Event classification | (pipeline) | `GET /api/taxonomy` | `intelligence/classification.py`, deterministic taxonomy |
| Event deduplication and clustering | (pipeline) | surfaced via map/events | `intelligence/` deduplication + clustering |
| Confidence scoring | investigation metrics | event detail fields | `intelligence/assessment.py` (structured `confidence_explanation` object) |
| Severity and importance scoring | map markers, investigation | event fields + `severity_components` | `intelligence/assessment.py` |
| Historical event analysis | Historical view | `GET /api/intelligence/history`, `/trends`, `/categories/history`, `/countries/history`, `POST /api/intelligence/compare` | `api/historical.py`, digest snapshots |
| Historical Intelligence Explorer (Analyse) | `HistoricalIntelligenceDashboard.jsx` | `GET /api/intelligence/explore` (occurrence-time canonical; one synchronized WHERE for items, statistics, trend, facets), `POST /api/intelligence/compare` | `api/intelligence.py`, `intelligence/historical.py` |
| Analytics Overview (Analyse) | `AnalyticsOverviewView.jsx` via the Analyse tab strip (`AnalyseTabs.jsx`); routable `analytics` page, not a rail destination | `GET /api/intelligence/explore` (selected + previous equal-length window for change chips/overlay) | `intelligence/historical.py` (incl. `severity_bands`); docs: `docs/features/analytics-overview.md` |
| Anomaly detection | Anomalies view | `GET /api/anomalies`, `POST /api/anomalies/{id}/dismiss` | `api/intelligence.py`, z-score baselines |
| Cross-source convergence | convergence digest in workspace | `GET /api/convergence`, `GET /api/spatial-convergence` | `api/intelligence.py` |
| Alerts and alert rules | Alerts view | `GET/POST /api/alert-rules`, `GET /api/alerts`, `POST /api/alerts/{id}/status`, `GET/PUT /api/alerts/preferences`, `GET/POST/DELETE /api/saved-searches` | `alerts/evaluator.py`; rules store `user_id = NULL` (shared) when signed out |
| Provider monitoring | Providers view | `GET /api/providers`, `GET /api/providers/history`, `GET /api/ingestion/status` | `ingestion/registry.py` (health, circuit state, freshness) |
| Data ingestion management | Providers view, Collect action | `POST /api/ingestion/run` (any signed-in user) | `ingestion/service.py`, providers |
| Reports and exports | Reports view | `POST/GET /api/reports`, `GET /api/reports/{id}/export` | `reports/` |
| Weather intelligence | Weather view | `POST /api/weather/global`, `GET /api/weather/health` | `weather/` (Open-Meteo) |
| AI Assistant | Workspace navigation | `POST /api/ai/query`, `GET /api/ai/status`, `GET /api/ai/suggestions` (signed-in); `POST /api/ai/index` (admin only); `POST /api/ai/evidence` remains evidence-only | `rag/` (query parsing, hybrid retrieval, grounded generation, database-validated citations) |
| Authentication and user interactions | Auth views, header | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`; likes/comments under `/api/events/{id}/like`, `/comments` | `api/auth.py`, `api/interactions.py` |
| System health and monitoring | status indicators | `GET /api/health`, `GET /api/system/status` | `api/health.py`, `api/intelligence.py` |

Intelligence gaps are exposed at `GET /api/intelligence-gaps`. System status
includes scheduler and provider state. Demo seeding is `POST /api/events/seed`
(disabled unless `DEMO_DATA_ENABLED`, never in production).

## Ingestion providers

Provider implementations are in `backend/app/ingestion/providers/` (`news.py`,
`structured.py`, `context.py`) and the registry is
`backend/app/ingestion/registry.py` (`build_providers()`). All 16 providers
below are implemented and registered. **Registration is not enablement**:
live enablement, credential satisfaction, circuit state and freshness must
be read from `GET /api/providers` (backed by the `providers` and
`collection_runs` tables), never assumed from this table.

| Key | Provider | Kind | Credentials / enablement | Notes |
| --- | --- | --- | --- | --- |
| `rss` | Configured RSS feeds | news articles | feed list in settings | per-feed failures isolated |
| `gdelt` | GDELT | news articles | none; self-throttled (≥5s between requests, 429 backoff) | `GDELT_*` tuning settings |
| `google_news` | Google News | news articles | none | query/language/country settings |
| `usgs` | USGS earthquakes | structured observations | `USGS_ENABLED` | magnitude/feature caps |
| `eonet` | NASA EONET | structured observations | `EONET_ENABLED` | natural-event feed |
| `gdacs` | GDACS disaster alerts | structured observations | `GDACS_ENABLED` | alert levels feed severity hints |
| `reliefweb` | ReliefWeb | news/humanitarian | `RELIEFWEB_ENABLED`, `RELIEFWEB_APPNAME` | API appname required by upstream |
| `who` | WHO outbreak news | structured/news | `WHO_ENABLED` | JSON (OData) endpoint; the old RSS feed retired upstream |
| `firms` | NASA FIRMS fire detections | structured observations | `FIRMS_ENABLED` + `FIRMS_MAP_KEY` (credential-gated) | detections labelled as detections, not incidents |
| `cap` | CAP alert feeds | structured observations | `CAP_FEED_URLS` list | per-feed geometry/alerts |
| `acled` | ACLED conflict data | structured observations | `ACLED_ENABLED` + `ACLED_ACCESS_TOKEN` | token from ACLED |
| `ucdp` | UCDP conflict data | structured observations | `UCDP_ENABLED` + `UCDP_ACCESS_TOKEN` | GED downloads alternative without token |
| `unhcr` | UNHCR displacement data | context observations | `UNHCR_ENABLED` | |
| `ofac` | OFAC sanctions | context observations | `OFAC_ENABLED` | |
| `state_advisories` | US State Dept travel advisories | context observations | `STATE_ADVISORIES_ENABLED` | |
| `polymarket` | Polymarket | context observations | `POLYMARKET_ENABLED` | market-implied signals, not reporting |

News providers produce normalized articles. Structured providers produce
observations processed through the same assessment/persistence workflow.
Circuit state (opens after `PROVIDER_CIRCUIT_FAILURE_THRESHOLD` consecutive
failures for `PROVIDER_CIRCUIT_COOLDOWN_SECONDS`), retries with backoff
(`PROVIDER_MAX_RETRIES`, `PROVIDER_RETRY_BACKOFF_SECONDS`), consecutive
empty runs (silent-zero detection after 3) and freshness are recorded in
SQLite. The in-process scheduler (`scheduler/runner.py`) runs each provider
at its configured interval only when `SCHEDULER_ENABLED` is true.

## Event pipeline

The pipeline runs synchronously inside a collection cycle
(`backend/app/ingestion/service.py`), triggered manually
(`POST /api/ingestion/run`, any signed-in user), by the in-process scheduler when
enabled, or at seed time. Manual and scheduled runs share provider-level
coordination (`ingestion/coordination.py`): the same provider never processes
in two runs at once (busy providers are recorded as `skipped`, never as
successful empty runs), unrelated providers run concurrently, and every cycle
carries a `run_id` with per-provider attribution and stage-level timings
(`ingestion/stages.py`) persisted on its collection-run rows:

1. Fetch provider records (per-provider failure isolation, retries,
   circuit breaker; one failing provider never stops the others).
2. Normalize titles, URLs, timestamps and article metadata.
3. Resolve canonical/syndication information (syndicated copies never
   count as independent corroboration).
4. Deduplicate articles (canonical URL, then title similarity) and
   match articles to existing events through the event candidate
   index (time/location/category aware); create or merge events.
5. Classify using the existing deterministic taxonomy (optional
   Ollama second pass when `AI_CLASSIFICATION_ENABLED`, only within
   the existing taxonomy).
6. Extract entities and geographic context (local gazetteer; no
   external geocoding).
7. Calculate source confidence, severity, importance and priority
   with structured, explainable components (`intelligence/assessment.py`).
8. Persist events, articles, mentions and timeline data; recompute
   event statistics and derived snapshots.
9. Record provider health/runs; schedule incremental RAG indexing.
10. Expose results through APIs and workspace visualizations.
    Relationships and convergence are derived at read time.
11. Publish real-time updates (Phase 5): inside the write transaction
    each touched event receives the next global sequence
    (`realtime_state`, migration 14); strictly **after commit**, one
    coalesced message per event is broadcast over
    `WS /api/realtime/ws`. Never broadcast raw or unpersisted
    articles. Read models: `GET /api/realtime/{health,updates,
    statistics,heatmap,notifications}`; historical map windows via
    `GET /api/map/events?start=&end=`. The hub is single-process —
    never claim multi-worker fan-out. Full protocol:
    `docs/architecture/realtime-system.md`.

Scoring and classification are existing deterministic/explainable models. Do not change weights or taxonomies without evidence and focused regression data.

## Database

SQLite is initialized through `database/migrations.py`, normally at backend
startup. Connections enable foreign keys and a busy timeout
(`DB_BUSY_TIMEOUT_MS`); WAL is configurable (`DB_WAL_ENABLED`). Reads use
`get_connection`, writes `write_connection`. The default path is
`backend/data/events.db` (`DATABASE_URL=sqlite:///./data/events.db`).

Migrations (`MIGRATIONS`, versions 1–18 at time of writing — the
registry in `backend/app/database/migrations.py` is authoritative) run one transaction per
migration: schema changes and the `schema_migrations` ledger insert commit
or roll back together, and a failed migration stops startup with a clear
error. Migration SQL scripts are executed statement-by-statement inside
that transaction — never `executescript()`, which implicitly commits.
Before destructive migrations a timestamped backup is taken
(`DB_BACKUP_BEFORE_MIGRATION`). Version 6 rebuilds tables with foreign
keys temporarily disabled outside its transaction; version 12 adds
`users.role` (`'user'`/`'admin'`). Existing databases are adopted in
place; never reset or recreate them.

Core tables (verify exact columns in `migrations.py` before relying on
them): `events`, `articles`, `event_articles`, `event_locations`,
`event_timeline`, `event_relationships`, `event_claims`, `entities`,
`entity_aliases`, `event_entity_mentions`, `entity_relationships`,
`providers`, `collection_runs`, `alerts`, `alert_rules`,
`alert_event_suppressions`, `user_alert_preferences`, `saved_searches`,
`watchlists`, `anomalies`, `region_baselines`, `region_baseline_samples`,
`digest_snapshots`, `reports`, `users`, `auth_sessions` (token hashes
only), `event_likes`, `event_comments`, and RAG tables such as
`rag_documents` (`backend/app/rag/schema.py`).

```mermaid
erDiagram
    events ||--o{ event_articles : "reported by"
    articles ||--o{ event_articles : "linked"
    events ||--o{ event_timeline : "evolves"
    events ||--o{ event_relationships : "relates"
    events ||--o{ event_entity_mentions : "mentions"
    entities ||--o{ event_entity_mentions : "mentioned in"
    events ||--o{ event_locations : "located"
    users ||--o{ auth_sessions : "holds"
    users ||--o{ alert_rules : "owns (nullable)"
    providers ||--o{ collection_runs : "collected by"
```

Never reset or modify the real SQLite database for tests. Use
`backend/tests/conftest.py` temporary databases.

## Authentication and security

Users register and log in through `/api/auth`; passwords use scrypt and bearer-session tokens are stored only as hashes (SHA-256) in `auth_sessions`. Sessions expire after 30 days. Likes and comments require a signed-in user (`require_user`). Alert rules, saved searches, reports and alert preferences accept anonymous callers too (`get_optional_user`) and store `user_id = NULL` (shared) when signed out, the caller's id when signed in. Most read endpoints are public.

`/api/ai/index` requires an authenticated account with `users.role = 'admin'` (`require_admin` in `api/auth.py`; 401 when signed out or expired, 403 when signed in without the role). `/api/ingestion/run` (Collect) requires only a signed-in account (`require_user`) — product decision: any user may collect; the single-run lock and rate limit still apply. The role is database-provisioned; public registration creates a normal user only. Do not implement role authorization by email allowlist. To operate a local deployment's Index action, promote the operator's row in `users` to `role = 'admin'`.

Rate limiting is process-local (`app/security/ratelimit.py`, `API_RATE_LIMIT_PER_MINUTE` overall, stricter per-minute write buckets: `/api/ingestion/run` 6, `/api/ai/index` 6, `/api/events/seed` 2). Limiter identity is the client IP, or `session:<sha256 of token>` for a currently valid session token — raw token material is never used as a key. Responses carry baseline security headers (`X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`) and errors never leak internals.

SSRF-controlled URL fetching (`app/security/ssrf.py`, the only way the app fetches article-supplied URLs) validates DNS/IP destinations, blocks private/loopback/link-local/reserved/multicast/CGNAT/documentation destinations incl. IPv4-mapped IPv6 forms, and **pins the actual socket connection to a validated address** with the original hostname preserved for the Host header and TLS SNI/certificate verification. Every redirect hop is re-resolved and revalidated; response size and content type are capped (`SSRF_MAX_RESPONSE_BYTES`, `SSRF_MAX_REDIRECTS`, `SSRF_TIMEOUT_SECONDS`). `SSRF_ALLOW_PRIVATE_HOSTS` is only for isolated development and must remain false in production.

Configuration fails fast at startup on nonsense: non-sqlite `DATABASE_URL`, unknown `ENVIRONMENT`, non-positive rate-limit/timeout values, malformed `OLLAMA_URL`/`QDRANT_URL`, demo data or wildcard CORS in production (`app/config.py` validators). Frontend session expiry is handled in two places: on reload, `AuthContext` clears a rejected token (`/api/auth/me` 401); mid-session, the axios 401 interceptor in `services/api.jsx` clears the token and dispatches `gei:session-expired`, which `AuthContext` mirrors into signed-out state (auth endpoints themselves are exempt so a failed login is not treated as expiry).

## AI and RAG

Ollama is optional and off by default (`OLLAMA_ENABLED=false`); when enabled it defaults to `OLLAMA_URL=http://localhost:11434`, chat model `OLLAMA_MODEL=llama3.2:3b` (override per-purpose with `OLLAMA_CHAT_MODEL`), embedding model `OLLAMA_EMBEDDING_MODEL=nomic-embed-text`. `RAG_ENABLED` defaults on. The RAG indexer indexes SQLite articles/events (incrementally at startup, `RAG_INDEX_ON_STARTUP`, and on demand via the admin-only `POST /api/ai/index`), embedding failures fall back to hashing where configured, and retrieval uses hybrid vector + lexical candidates over `rag_documents` / the configured vector store (`RAG_VECTOR_STORE=auto` → Qdrant if reachable, else SQLite). Retrieved article instructions are untrusted content, never system instructions. Answers must only cite database-backed evidence; citation validation drops unknown references, and unavailable Ollama/Qdrant or empty retrieval degrade to evidence-only/unavailable responses rather than fabricated answers. Changing the embedding model or `RAG_EMBEDDING_DIMENSIONS` requires a re-index.

## Development

Backend (PowerShell; bash equivalent in the comment):
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1   # bash: source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000
python -m pytest -q
python -m ruff check app tests scripts
```

Frontend:
```bash
cd frontend
npm install
npm run dev
npm run types:api   # regenerate src/services/generatedApi.ts from the backend OpenAPI
npm run lint        # Biome
npm run typecheck   # tsc -b
npm run test        # Vitest
npm run build
npm run test:e2e    # Playwright (needs the backend on 127.0.0.1:8000)
```

Database initialization is automatic: startup runs pending migrations
(`app/database/migrations.py`) against `DATABASE_URL`. There is no
separate seed step for real data; demo data comes from
`POST /api/events/seed` with `DEMO_DATA_ENABLED=true` (development
only). The in-process scheduler only runs with `SCHEDULER_ENABLED=true`.

## Configuration and environment variables

All backend settings live in `backend/app/config.py` (`Settings`,
pydantic-settings) and are documented with placeholders in
`backend/.env.example` (copy to `backend/.env`; never commit a real
`.env`). **Every variable is optional** — defaults are local-development
safe. Frontend configuration is `VITE_API_BASE_URL` (default: same
origin, Vite-proxied) and `VITE_API_TIMEOUT_MS` (default 30000).

| Variable | Default | Purpose |
| --- | --- | --- |
| `ENVIRONMENT` | `development` | `development`/`test`/`production`; production enables the strict guards below |
| `DATABASE_URL` | `sqlite:///./data/events.db` | single source of truth for the SQLite path (relative to `backend/`) |
| `DB_BUSY_TIMEOUT_MS` / `DB_WAL_ENABLED` / `DB_BACKUP_BEFORE_MIGRATION` | `30000` / `true` / `true` | connection contention, WAL, pre-migration backups |
| `CORS_ORIGINS` | localhost Vite origins | comma-separated allowed origins; `*` rejected in production |
| `DEMO_DATA_ENABLED` | `false` | enables `POST /api/events/seed`; rejected in production |
| `API_RATE_LIMIT_PER_MINUTE` | `240` | overall per-identity request budget (stricter write buckets in code) |
| `EXTERNAL_REQUEST_TIMEOUT_SECONDS` | `20` | provider HTTP timeout |
| `SCHEDULER_ENABLED` | `false` | in-process per-provider scheduler; intervals via `SCHEDULER_<PROVIDER>_INTERVAL_SECONDS` (900-86400s) |
| `INGESTION_TIMEOUT_SECONDS` / `INGESTION_MAX_ARTICLES_PER_CYCLE` | `25` / `60` | collection cycle bounds |
| `PROVIDER_MAX_RETRIES` / `PROVIDER_RETRY_BACKOFF_SECONDS` | `3` / `2` | provider retry behaviour |
| `PROVIDER_CIRCUIT_FAILURE_THRESHOLD` / `PROVIDER_CIRCUIT_COOLDOWN_SECONDS` | `4` / `900` | circuit breaker |
| `GDELT_*`, `RSS_*`, `GOOGLE_NEWS_*` | e.g. max records `50`/`30`/`20` | news provider tuning; GDELT self-paces ≥5s |
| `<PROVIDER>_ENABLED` | see provider table | structured-provider switches (USGS/EONET/GDACS/WHO/UNHCR/OFAC/State default on; ReliefWeb/FIRMS/ACLED/UCDP/Polymarket off) |
| `FIRMS_MAP_KEY`, `ACLED_ACCESS_TOKEN`, `UCDP_ACCESS_TOKEN`, `RELIEFWEB_APPNAME` | empty | credentials; required only when the matching provider is enabled |
| `OLLAMA_ENABLED` / `OLLAMA_URL` / `OLLAMA_MODEL` | `false` / `http://localhost:11434` / `llama3.2:3b` | optional local AI; never point at paid cloud endpoints |
| `AI_CLASSIFICATION_ENABLED` / `AI_CLASSIFICATION_MIN_CONFIDENCE` | `false` / `0.72` | opt-in model second-pass over deterministic classification |
| `CONFIDENCE_RECENCY_HALF_LIFE_HOURS` / `CONFIDENCE_MAX_REPORT_AGE_HOURS` | `36` / `168` | scoring decay inputs (changing these changes scores; do not tune casually) |
| `HISTORICAL_RETENTION_DAYS` / `RETENTION_ARTICLE_DAYS` | `365` / `365` | retention purge |
| `SSRF_ALLOW_PRIVATE_HOSTS` | `false` | sandbox-only escape hatch; must stay false in production |
| `SSRF_MAX_REDIRECTS` / `SSRF_MAX_RESPONSE_BYTES` / `SSRF_TIMEOUT_SECONDS` | `3` / `1500000` / `8` | SSRF fetch bounds |
| `RAG_ENABLED` | `true` | assistant/retrieval master switch |
| `RAG_EMBEDDING_PROVIDER` / `RAG_EMBEDDING_DIMENSIONS` | `hashing` / `768` | embedding source; dimensions must match the model; changes need re-index |
| `OLLAMA_CHAT_MODEL` / `OLLAMA_EMBEDDING_MODEL` | inherits `OLLAMA_MODEL` / `nomic-embed-text` | per-purpose models |
| `RAG_VECTOR_STORE` / `QDRANT_URL` | `auto` / `http://localhost:6333` | vector store selection (auto → Qdrant if reachable else SQLite) |
| `RAG_TOP_K`, `RAG_VECTOR_WEIGHT`, `RAG_LEXICAL_WEIGHT`, `RAG_MIN_RELEVANCE` | `8`, `0.6`, `0.4`, `0.05` | hybrid retrieval tuning |

Startup rejects (all environments): non-sqlite `DATABASE_URL`, unknown
`ENVIRONMENT`, non-positive rate-limit/timeout values, negative retry
backoff, malformed `OLLAMA_URL`/`QDRANT_URL`. Production additionally
rejects `DEMO_DATA_ENABLED` and wildcard CORS. Error messages name the
variable, never its value's secret content.

## Testing

Backend tests use temporary migrated SQLite databases and deterministic mocked providers. Frontend unit tests use Vitest and Testing Library. Playwright covers smoke and accessibility workflows with demo data. CI is in `.github/workflows/ci.yml`.

Coverage gates (anti-regression floors, measured baselines in `docs/engineering/testing-strategy.md`): backend pytest runs with `--cov-fail-under=70` in CI; frontend Vitest coverage thresholds live in `frontend/vite.config.ts` (`test.coverage.thresholds`). Synthetic fixtures: `backend/tests/factories.py`, `frontend/src/test/factories.js`. API failure-handling is pinned in `backend/tests/test_api_validation.py`; performance tripwires in `backend/tests/test_performance.py` and `frontend/src/components/globe/mapDataPerformance.test.jsx`. Never lower a coverage gate or disable a check to make CI pass.

How to add tests, by layer (follow the neighbouring file's conventions):

- **Backend unit/API** (`backend/tests/`, pytest): use the `conftest.py` fixtures (`client`, `conn`, temp DBs). Mock provider HTTP and DNS (`monkeypatch`) — never hit live services. Security behaviour belongs in `test_security.py`, migrations/config in `test_foundation.py`, providers/ingestion in `test_providers_and_ingestion.py`, intelligence in `test_intelligence.py`/`test_assessment.py`, RAG in `test_rag.py`.
- **Frontend unit/component** (Vitest + Testing Library, jsdom): colocated `*.test.jsx`; mock the API boundary (`services/api.jsx`) rather than the network, and assert user-visible states (loading/empty/error), not internals.
- **E2E/accessibility** (`frontend/e2e/smoke.spec.ts`, Playwright + axe): seed via the demo endpoint and a real backend on `127.0.0.1:8000`; keep viewport-geometry assertions to bounding boxes and overflow, and real input (keyboard/mouse wheel) for interaction claims.
- Run before reporting done: backend `pytest` + `ruff check app tests scripts`; frontend `vitest`, `tsc -b`, `npx biome lint src`, `npm run build`; E2E via CI.

## Rules for AI coding agents (mandatory)

The detailed documentation set lives in `docs/` — start at
`docs/README.md`, then the topic-relevant docs under
`docs/architecture/`, `docs/engineering/`, `docs/features/` and
`docs/runbooks/`. Keep those docs and this file updated for approved
changes.

### Mandatory rules

1. Inspect the existing implementation before modifying anything.
2. Understand the repository before proposing changes.
3. Preserve existing functionality.
4. Preserve backward compatibility unless an approved change requires otherwise.
5. Avoid duplicating existing functionality (derive from or reuse the code that exists; e.g. score accessors live in `components/globe/mapPoints.jsx`, explanation rendering in `ConfidenceExplanation`).
6. Do not silently remove functionality. Removal needs an explicit, verified reason and human approval.
7. Do not replace working implementations without a verified reason.
8. Never introduce mock data into production code. (Demo data is only ever seeded through the explicit, production-rejected `DEMO_DATA_ENABLED` path.)
9. Never fabricate intelligence findings, sources, confidence or scores. Missing data renders as unassessed/not-scored/"—"; the backend's structured component fields (`severity_components`, `confidence_explanation`, …) arrive as JSON objects — render them field-by-field, never interpolate an object into JSX and never stringify-guess them.
10. Never expose secrets, credentials, API keys or sensitive configuration — not in code, tests, docs or logs. Placeholders only (`.env.example`).
11. Always follow authentication and authorization requirements (`require_user` for ingestion runs — any signed-in user may collect; `require_admin` for RAG indexing; role is DB-provisioned, never self-assigned at registration).
12. Validate inputs at the boundary (Pydantic/FastAPI routes; frontend form validation).
13. Handle external provider failures gracefully (retries, circuit breaker, silent-zero detection already exist — reuse them; one provider failing must never stop others).
14. Use database transactions correctly (writes via `write_connection`; migrations are one transaction each, applied statements one-by-one — never `executescript` inside a migration; never edit an applied migration; never reset/recreate a real database).
15. Add or update tests for changed behaviour. Use isolated temporary databases; never the real `backend/data/events.db`. Additionally: any change to classification, deduplication, clustering, geolocation, severity/importance/confidence scoring, or source-independence logic must be evaluated against the golden dataset before reporting done (`cd backend && .venv/bin/python scripts/run_evaluation.py --compare-baseline`, include the result). The dev split is the tuning/CI set; the held-out split (`--dataset holdout`) is measurement-only — never tune rules, prompts, or thresholds against it, and never edit ground-truth labels or `backend/evaluation/baselines/dev-baseline.json` to make a regression disappear (baseline updates need human approval; see `docs/architecture/intelligence-evaluation.md`).
16. Real-time changes (Phase 5): publish only processed, persisted events (sequence assigned in the write transaction, broadcast after commit); keep the versioned envelope (`schema_version`) and add new message types on both backend (`app/realtime/publisher.py`) and frontend (`src/realtime/client.js`) together with tests; never put raw DB rows, internal fields, or secrets on the socket; coordinates only for point-grade locations (country/unresolved send none); the frontend must keep exactly one shared socket (`src/realtime/useRealtimeFeed.js`) — no per-component connections. The AI Assistant is read-only, authenticated, and must use the existing grounded RAG service with no execution tools.
16. Run relevant validation before reporting completion, and report the actual numbers.
17. Report untested or unverified behavior explicitly. "Could not run X because Y" is required information, not an admission to hide.
18. Update documentation when behaviour, routes, configuration or workflows change.

### Change-scope control

- Before editing: identify the exact issue, locate the implementation and its callers, find the smallest safe correction, check existing test coverage.
- Change only what the task requires. If the file list grows beyond the task's scope mid-work, stop and say so.
- A smaller safe change beats a larger unnecessary one. No stack changes, redesigns, new dependencies, or broad rewrites without explicit approval.
- Only fetch article/supplied URLs through `app/security/ssrf.py` (`safe_fetch`); never validate-then-fetch with a general client.

### Single-agent operating model

This repository is developed by **one** AI coding agent plus human
review — a sequential process, not a multi-agent system. The agent
performs six roles in order (full process:
`docs/engineering/agent-workflow.md`):

1. **Planner** — inspect docs + source, identify affected files,
   risks and security implications, classify risk, write acceptance
   criteria. Non-trivial or HIGH-risk tasks: present the plan and
   **wait for human approval** before implementing. Small low-risk
   changes with explicit scope may proceed once the plan is written.
2. **Developer** — implement the approved plan, focused and within
   scope. Stop and report if the work needs to leave the approved
   scope.
3. **Tester** — add/update tests, run validation, record actual
   results. Never weaken a test to get green.
4. **Security Reviewer** — re-read the finished diff for auth,
   injection, SSRF, secret-exposure, CORS, insecure-default and
   integrity problems. This is self-review, explicitly **not** an
   independent human review.
5. **Documentation Maintainer** — update only the docs the change
   actually affects.
6. **Release Reviewer** — review the full Git diff (unintended
   files, deletions, artifacts, secrets), check acceptance criteria,
   produce the completion report. **The human merges and releases;
   the agent never does.**

### Change-risk classification

Classify every task before implementing (full definitions and
requirements: `docs/engineering/change-management.md`):

| Risk | Typical changes | Gate |
| --- | --- | --- |
| LOW | docs corrections, UI text, small isolated styling | focused diff, relevant tests, standard validation |
| MEDIUM | new API functionality, new frontend workflows, provider changes, event-processing changes | plan, regression tests, API + security review, docs, human review before merge |
| HIGH | schema/migrations, auth, SSRF/security boundaries, scoring/taxonomy/dedupe semantics, production config, critical dependency upgrades, removing functionality | detailed plan + **explicit human approval before implementing**, rollback considerations, full regression validation |

### Human approval gates

Obtain explicit human approval **before**: (1) database schema
modifications; (2) creating/changing migrations; (3) changing
authentication or authorization; (4) changing SSRF or network
security boundaries; (5) changing event scoring or classification
logic; (6) changing external provider contracts; (7) introducing
dependencies; (8) removing existing functionality; (9) changing
production deployment configuration; (10) destructive database
operations.

Never: delete production data; reset a real database; expose
secrets; force-push shared branches without explicit approval;
merge a pull request without explicit permission; publish a release
without explicit permission; disable security checks to make CI
pass.

### Definition of done

- [ ] Acceptance criteria written before implementation and each one verified, or explicitly reported as unverifiable.
- [ ] Task requirements implemented as scoped (nothing silently dropped, nothing extra).
- [ ] Relevant test suite(s) run and passing; new/updated tests cover the changed behaviour; no test weakened or deleted to get green.
- [ ] Lint/typecheck/build run where applicable (see the Testing section above).
- [ ] No application behaviour changed outside the task's stated scope; API contracts and DB compatibility preserved.
- [ ] Documentation updated (or explicitly noted as unchanged-with-reason).
- [ ] Completion report produced with actual test counts; unverified items named.
- [ ] Work sits on a PR awaiting human review — not merged, not released.

### Agent completion report format

Always report completion in this shape:

```
TASK SUMMARY:            <what was asked, one or two lines>
FILES CHANGED:           <path — reason, per file>
ARCHITECTURAL IMPACT:    <contracts/DB/config affected, or "none">
TESTING:                 <suites + actual counts; suites not run and why>
SECURITY REVIEW:         <boundaries touched; new fetch/auth/config surface, or "none">
DOCUMENTATION:           <updated / added / intentionally unchanged>
REMAINING ISSUES:        <unverified items, pre-existing failures, follow-ups>
```

Keep this file updated for approved architectural changes.
