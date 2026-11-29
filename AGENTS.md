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

Frontend routing is reducer-based through `frontend/src/navigation/workspaceNav.js`; React Router is not used. The backend exposes REST routes composed in `backend/app/api/routes.py`.

## Technology stack

### Frontend
- React 19, JSX/JavaScript, and TypeScript for entry/config/generated API contracts.
- Vite 7 and `tsc -b`.
- Axios through `frontend/src/services/api.jsx`.
- globe.gl, Three.js and local country geometry for map views.
- Vitest, Testing Library, jest-axe and Playwright with axe-core.
- Biome for source linting.

### Backend
- Python 3.11+ and FastAPI.
- SQLite with WAL and foreign-key enforcement through `backend/app/database/db.py`.
- Pydantic/Pydantic Settings for request and environment models.
- HTTPX and standard-library HTTP/DNS handling for external providers and SSRF-controlled article fetching.
- APScheduler-style in-process scheduler implemented in `backend/app/scheduler/runner.py`.
- pytest and Ruff.

### AI and RAG
- Optional local Ollama chat and embedding models.
- Hashing embeddings are the default; Ollama embeddings are optional.
- Vector storage can use SQLite or local/remote Qdrant; `auto` falls back to SQLite.
- Retrieval combines lexical and vector candidates and validates database-backed citations.

## Repository map

- `backend/app/main.py`: application lifecycle and middleware.
- `backend/app/config.py`, `backend/.env.example`: settings.
- `backend/app/api/`: REST routes and request/response schemas.
- `backend/app/database/db.py`: SQLite connection lifecycle and write/read helpers.
- `backend/app/database/migrations.py`: ordered migration runner and ledger.
- `backend/app/ingestion/`: provider registry, HTTP, normalization and collection orchestration.
- `backend/app/intelligence/`: classification, deduplication, clustering, confidence, severity, priority, entities, geolocation, anomalies and convergence.
- `backend/app/processing/analyzer.py`: event enrichment orchestration.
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

The application includes an overview/dashboard, GEOINT workspace, globe and flat-map event visualization, event investigation/timeline/relationships, country and entity intelligence, historical analysis, anomaly detection, convergence digest, alert rules and alerts, provider monitoring and collection runs, reports/export, weather intelligence, user likes/comments, registration/login/session handling, and an optional grounded AI assistant.

Backend routes are grouped under `/api/auth`, `/api/events`, `/api/countries`, `/api/intelligence`, `/api/historical`, `/api/ingestion`, `/api/providers`, `/api/alerts`, `/api/reports`, `/api/weather`, `/api/ai`, and system health. Some feature names and older route documentation may be stale; route definitions in `backend/app/api/` are authoritative.

## Ingestion providers

Provider implementations are in `backend/app/ingestion/providers/` and the registry is `backend/app/ingestion/registry.py`. Core implemented providers include GDELT, RSS, Google News, USGS, NASA EONET, GDACS, WHO, UNHCR, OFAC, State Department travel advisories, NASA FIRMS (credential-gated), ReliefWeb, CAP feeds, ACLED, UCDP and Polymarket. Provider availability and credential satisfaction must be read from the live registry/status API; do not assume a provider is enabled or successfully tested just because a connector exists.

News providers produce normalized articles. Structured providers produce observations and are processed through the same assessment/persistence workflow where implemented. Circuit state, consecutive failures, collection runs and freshness are recorded in SQLite provider tables.

## Event pipeline

1. Fetch provider records.
2. Normalize titles, URLs, timestamps and article metadata.
3. Resolve canonical/syndication information.
4. Deduplicate articles and cluster related events.
5. Extract entities and geographic context.
6. Classify using the existing taxonomy.
7. Calculate source confidence, severity, importance and priority.
8. Build relationships and convergence signals.
9. Persist events, articles, mentions and timeline data.
10. Update provider health and derived caches.
11. Expose results through APIs and workspace visualizations.

Scoring and classification are existing deterministic/explainable models. Do not change weights or taxonomies without evidence and focused regression data.

## Database

SQLite is initialized through `database/migrations.py`, normally at backend startup. Connections enable foreign keys and busy timeout; WAL is configurable. Writes use `write_connection` and migrations run in explicit transactions. The ledger is `schema_migrations`.

Important tables include `events`, `articles`, `event_articles`, `event_claims`, `event_relationships`, `event_timeline`, `event_locations`, `entities`, `entity_aliases`, `event_entity_mentions`, `entity_relationships`, `providers`, `collection_runs`, `alerts`, `alert_rules`, `saved_searches`, `watchlists`, `anomalies`, `reports`, `users`, `auth_sessions`, RAG index tables and digest snapshots. Verify exact columns against migrations before assuming a field exists.

Never reset or modify the real SQLite database for tests. Use `backend/tests/conftest.py` temporary databases.

## Authentication and security

Users register and log in through `/api/auth`; passwords use scrypt and bearer-session tokens are stored only as hashes. Sessions expire after 30 days. Likes, comments and personal alert/report operations use `require_user`.

Expensive `/api/ingestion/run` and `/api/ai/index` operations require an authenticated account with `users.role = 'admin'`. The role is database-provisioned; public registration creates a normal user only. Do not implement role authorization by email allowlist.

SSRF-controlled URL fetching validates DNS/IP destinations, blocks private/local/link-local/reserved/multicast destinations and pins the actual socket connection to a validated address. Redirect destinations are revalidated. Keep Host and TLS certificate behavior correct. The optional private-host setting is only for isolated development and must remain false in production.

## AI and RAG

Ollama is optional and defaults to local URLs/models. The RAG indexer indexes SQLite articles/events, embedding failures fall back to hashing where configured, and retrieval uses vector and lexical candidates. Retrieved article instructions are untrusted. Answers must only cite database-backed evidence and must fail gracefully for unavailable Ollama/Qdrant or invalid retrieval.

## Development

Backend:
```powershell
cd backend
python -m venv .venv
.\\.venv\\Scripts\\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
python -m pytest -q
python -m ruff check app tests scripts
```

Frontend:
```powershell
cd frontend
npm install
npm run dev
npm run types:api
npm run lint
npm run typecheck
npm run test
npm run build
npm run test:e2e
```

## Testing

Backend tests use temporary migrated SQLite databases and deterministic mocked providers. Frontend unit tests use Vitest and Testing Library. Playwright covers smoke and accessibility workflows with demo data. CI is in `.github/workflows/ci.yml`.

## Instructions for Future AI Coding Agents

1. Read `AGENTS.md` before touching source code.
2. Inspect the existing implementation before proposing a replacement.
3. Preserve all working functionality.
4. Avoid unnecessary refactoring.
5. Do not change unrelated files.
6. Follow existing architectural patterns.
7. Preserve API contracts and database compatibility.
8. Add regression tests for bug fixes.
9. Never use production data for destructive tests.
10. Never expose credentials.
11. Verify all changes before reporting completion.
12. Report files changed and reasons for each change.
13. Identify any unverified assumptions.
14. Do not claim a feature is working merely because it compiles.

Keep this file updated for approved architectural changes.
