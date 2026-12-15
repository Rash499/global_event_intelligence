# Runbook: Local Development

Verified against `README.md`, `frontend/package.json`,
`.github/workflows/ci.yml` and `backend/app/main.py`.

## Prerequisites

- Python 3.11+ (venv recommended), Node.js 22.22.2+ with npm
  (matching the `engines` range in `frontend/package.json`).
- Optional, for AI features: local Ollama (`http://localhost:11434`),
  Qdrant (`http://localhost:6333`).
- Docker is optional: `backend/Dockerfile` builds the API image and
  the root `docker-compose.yml` runs the backend plus a Vite
  development frontend (development only — do not expose the Vite
  dev server to untrusted networks). For the separately reviewed production
  container template, see [production-deployment.md](production-deployment.md);
  it still requires staging validation and operator-specific TLS/host setup.

## First run

```bash
# Backend
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env        # adjust as needed; defaults work locally
uvicorn app.main:app --host 127.0.0.1 --port 8000

# Frontend (second terminal)
cd frontend
npm ci
npm run dev                 # Vite; proxies /api → 127.0.0.1:8000
```

On first start the backend creates/migrates `DATABASE_URL`
(default `./data/events.db` under `backend/`). With
`DEMO_DATA_ENABLED=true` (development only) it seeds demonstrable
data — never enable it in production (startup rejects it there).

## Verified commands

| Task | Command |
| --- | --- |
| Run collection cycle (admin) | `POST /api/ingestion/run` (UI: System view) or `curl -X POST -H "Authorization: Bearer <admin token>" http://127.0.0.1:8000/api/ingestion/run` |
| Backup the database | Use the SQLite Online Backup API procedure in [database-recovery.md](database-recovery.md); never copy a live WAL-mode database file directly. |
| Backend tests | `cd backend && .venv/bin/python -m pytest -q` |
| Backend lint | `.venv/bin/ruff check app tests scripts` (from `backend/`) |
| Frontend tests | `cd frontend && npm run test` |
| Frontend lint / types | `npm run lint` / `npm run typecheck` |
| Regenerate API types | `npm run types:api` (runs the backend OpenAPI exporter script; the backend server does not need to be running) |
| Frontend build | `npm run build` |
| E2E smoke + a11y | `npm run test:e2e` (needs Chromium installed + seeded backend on :8000; CI runs this) |

## Configuration notes

- `backend/requirements.txt` is the runtime-only dependency set used by the
  container. `backend/requirements-dev.txt` includes that set plus test and
  lint tools; install it for local development and CI.
- Copy `backend/.env.example` to `backend/.env`. Key switches:
  `SCHEDULER_ENABLED` (off by default — collection is manual unless
  enabled), `OLLAMA_ENABLED` (off by default),
  `RAG_VECTOR_STORE=auto`.
- The frontend reads `VITE_API_BASE_URL` (default proxy in dev).
- Do not run the backend test suite against `backend/data/events.db`;
  tests build their own temporary databases.

## Logs and health

- Backend logs to stdout (verbosity via `LOG_LEVEL` in `.env` —
  see `.env.example`); health endpoints:
  `GET /api/health`, `GET /api/system/status`, `GET /api/providers`.
