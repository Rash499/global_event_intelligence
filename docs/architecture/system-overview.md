# System Overview

Status: `IMPLEMENTED` (describes the current codebase).

Global Event Intelligence (GEI) is a **local-first, single-node**
application that collects public reporting about world events from
many providers, normalizes and deduplicates it into structured
events, enriches those events with deterministic intelligence
(classification, geolocation, entities, severity/confidence/priority
scoring, relationships, convergence), persists everything in SQLite,
and presents it through a React workspace: a geographic (GEOINT) map,
country and entity intelligence, alerts, reports, weather context,
and an optional grounded AI assistant.

## Purpose and users

- **Purpose**: turn noisy multi-source reporting into structured,
  geographically relevant, explainable intelligence — without
  fabricating anything. Unknown values are rendered as unassessed,
  never as invented numbers.
- **Users**: analysts and operators running a single-node deployment.
- **Non-goals**: the system is not a distributed platform. The
  scheduler and rate limiter are process-local; SQLite and the RAG
  indexes are local data stores. There is no multi-instance story.

## Capabilities (all verified in source)

- Multi-provider ingestion (16 registered providers: news + structured).
- Deterministic classification into a fixed taxonomy; optional Ollama
  second-pass within the same taxonomy.
- Article deduplication and event create/merge clustering.
- Severity / importance / priority / confidence scoring with
  structured explanations (`backend/app/intelligence/assessment.py`).
- Country risk + instability indicator, entity intelligence,
  anomalies, cross-source convergence (incl. 1° spatial cells),
  historical trends and digest snapshots.
- Alert rules evaluated at the end of each ingestion cycle.
- Reports and exports; Open-Meteo weather intelligence.
- Optional grounded AI assistant (RAG over the local store) with
  database-backed citation validation.
- Accounts (register/login, 30-day bearer sessions), likes/comments,
  saved searches, watchlists, alert preferences.

## Architecture

```mermaid
flowchart LR
    subgraph Providers["External providers"]
        P1[GDELT / RSS / Google News]
        P2[USGS / EONET / GDACS / WHO / CAP]
        P3[FIRMS / ACLED / UCDP / UNHCR / OFAC / State / Polymarket / ReliefWeb]
    end
    Providers -->|HTTP feeds/APIs| Ingest["Ingestion service\nretry · circuit breaker · health"]
    Ingest --> Pipe["Normalize → dedupe → classify →\ngeolocate → entities → score"]
    Pipe --> DB[("SQLite (WAL)\nevents · articles · entities · alerts · …")]
    Ingest --> Digest["Digest snapshots\n(country risk · convergence)"]
    DB --> API["FastAPI REST API\n/api/*"]
    Digest --> API
    DB --> RAG["RAG indexer\n(SQLite/Qdrant · hashing/Ollama embeddings)"]
    Ollama["Ollama (optional, local)"] --> RAG
    Ollama --> Pipe
    API --> UI["React workspace\nMonitor: map · events · alerts\nAnalyse: analytics · countries · entities · historical\nOperate: reports · providers · system · evaluation"]
    Sched["In-process scheduler\n(optional)"] --> Ingest
```

## System workflow (end to end)

1. **Collect** — a signed-in user clicks Collect, or the optional
   in-process scheduler fires: the ingestion service runs the
   registered providers with retries, circuit breaking and per-provider
   health recording ([ingestion-pipeline.md](ingestion-pipeline.md)).
2. **Process** — each cycle normalizes articles, deduplicates them,
   creates/merges events, then deterministically classifies,
   geolocates, extracts entities, scores severity/confidence/
   importance/priority, links relationships and evaluates alert rules
   and convergence; digest snapshots are invalidated/refreshed
   ([intelligence-pipeline.md](intelligence-pipeline.md)).
3. **Store** — everything lands in the single SQLite database
   (migrations 1–25); the RAG indexer refreshes local embeddings over
   the same store.
4. **Serve** — FastAPI exposes the stored data under `/api/*`; every
   figure the UI shows traces to one of these endpoints (no client-side
   invention; missing values stay unassessed).
5. **Work** — the analyst moves through the workspace by task:
   **Monitor** (map, events, alerts) for the live picture, **Analyse**
   (Analytics Overview → Countries / Entities / Historical
   Intelligence, linked by the Analyse tab strip) for period patterns
   and record-level exploration, **Operate** (reports, providers,
   system, evaluation) for outputs and platform health. Drill-downs
   cross-link the levels (analytics → country/entity/explorer →
   event investigation).
6. **Navigate** — the current page is always visible in the URL as a
   hash route (`#/analytics`, `#/country/JP`, `#/event/42`), so pages
   are deep-linkable, survive refresh, and follow browser
   back/forward; the tab title names the page too
   ([frontend-architecture.md](frontend-architecture.md)).

- **Frontend**: React 19 + Vite, reducer-based navigation (no React
  Router) synchronised with the URL via hash routes, Axios as the
  single API boundary
  ([frontend-architecture.md](frontend-architecture.md)).
- **Backend**: FastAPI + Pydantic Settings, layered as
  `api/` (routes) → domain packages (`ingestion/`, `intelligence/`,
  `alerts/`, `rag/`, `weather/`, `reports/`) → `database/`
  ([backend-architecture.md](backend-architecture.md)).
- **Persistence**: one SQLite file (`backend/data/events.db` by
  default), migrations 1–25, cross-process migration locking, WAL-aware
  pre-migration snapshots and retention safeguards
  ([database-design.md](database-design.md),
  [database recovery runbook](../runbooks/database-recovery.md)).
- **Health and operations**: `/api/health` is the minimal public
  liveness endpoint; detailed `/api/system/status` requires an admin
  session and includes database, scheduler, AI and configuration diagnostics.
- **Ingestion** is synchronous inside a collection cycle, triggered
  manually (`POST /api/ingestion/run`, any signed-in user), by the optional
  in-process scheduler, or at seed time
  ([ingestion-pipeline.md](ingestion-pipeline.md)).
- **Intelligence processing** is deterministic and explainable; the
  only probabilistic component is the optional Ollama classification
  assist and the RAG assistant
  ([intelligence-pipeline.md](intelligence-pipeline.md),
  [ai-rag-architecture.md](ai-rag-architecture.md)).

## Runtime shape

- Backend: `uvicorn app.main:app --port 8000` from `backend/`.
  Startup order: logging → DB init/migrations → retention purge task
  → startup RAG indexing task → scheduler task (only when
  `SCHEDULER_ENABLED=true`).
- Frontend: Vite dev server on 5173 (proxies `/api` to the backend)
  or the production build served statically.
- Demo data: `POST /api/events/seed` when `DEMO_DATA_ENABLED=true`
  (development only; rejected in production).

## Where to go next

- [backend-architecture.md](backend-architecture.md) ·
  [frontend-architecture.md](frontend-architecture.md) ·
  [database-design.md](database-design.md)
- [ingestion-pipeline.md](ingestion-pipeline.md) ·
  [intelligence-pipeline.md](intelligence-pipeline.md) ·
  [ai-rag-architecture.md](ai-rag-architecture.md)
- Runbooks: [../runbooks/local-development.md](../runbooks/local-development.md)
