# Deployment verification report

> Historical target-specific assessment. See the [2026-12-14 deployment-readiness update](DEPLOYMENT_READINESS_UPDATE_2026-12-14.md) for current-baseline checks and remaining production blockers.

**Target:** `dc11ca43ae71dfcf13aee8d9f291759ec974b9ce`. **Disposition: FAIL for production deployment sign-off; CONDITIONAL for local development/demo.** Static configuration and isolated DB exercises were reviewed, but Docker/Compose are unavailable in the audit environment, the Compose frontend is explicitly a Vite development server, and no production artifact was built or started.

## Static deployment configuration review

| Area | Observed on target | Verification status |
|---|---|---|
| Backend image | `python:3.11-slim`; installs `backend/requirements.txt`; copies `app`; creates/selects non-root `app`; declares `/app/data` volume; exposes 8000; Docker `HEALTHCHECK` calls `/api/health`; Uvicorn binds `0.0.0.0`. | Dockerfile read-only inspection only; image not built. |
| Compose backend | Builds `./backend`, maps `8000:8000`, bind-mounts `./backend/data:/app/data`, sets `OLLAMA_ENABLED=false`. | YAML parsed; Compose schema and runtime not checked. |
| Compose frontend | Uses `node:22.22.2`, mounts `./frontend:/app`, runs `npm install && npm run dev -- --host 0.0.0.0`, maps `5173:5173`, depends on backend. | Confirms development serving mode; not a production static artifact, immutable dependency install, TLS/reverse proxy or production frontend path. |
| Compose YAML | Parsed successfully with PyYAML; services `backend` and `frontend` present. | YAML parse is not equivalent to `docker compose config` or schema validation. |
| Runtime tools | `docker` and `docker compose` both returned `command not found`. | No build, start, healthcheck, cross-service request, restart, or stop/recovery run. |

Static evidence is in [`evidence/static-deployment-dc11ca43.txt`](evidence/static-deployment-dc11ca43.txt).

## Application/database lifecycle evidence

A temporary SQLite database successfully applied migrations 1–17, re-ran idempotently, passed integrity and foreign-key checks, and completed a synthetic backup/restore probe. A small WAL test completed one 500-row write and 250 read queries without errors. Two TestClient startup/shutdown cycles returned healthy status and migrations-current. The backup and restore used only temporary synthetic data; no real historical DB or production recovery was tested. Full output: [`evidence/database-checks-dc11ca43.txt`](evidence/database-checks-dc11ca43.txt).

## CI/CD and repository controls

- GitHub Actions run [47133046314](https://github.com/Rash499/global_event_intelligence/actions/runs/47133046314) used the exact audited SHA. Backend, frontend and E2E jobs were successful in run attempt 2; attempt 1 had the 14-node contrast failure described in the accessibility report.
- Workflow source has `contents: read` permission and backend test/lint/import, frontend production npm audit/type generation/lint/typecheck/Vitest/build, and Playwright jobs. No deployment/release job, full dev-tree npm audit, or `pip-audit` CI step was observed in this workflow.
- CI annotations warned that checkout/setup actions target Node.js 20 and were forced onto Node.js 24 on the runner. No workflow changes were made.
- The GitHub branch-protection API query returned HTTP 403. Required checks, branch rules, environments, and deployment protections are therefore **unverified**, not absent.

## Production readiness gaps

1. No production frontend build was served behind a production web server/reverse proxy; `npm run build` passing proves compilation only. Compose instead starts Vite dev mode.
2. No Docker image build, Compose validation, container start, non-root runtime check, Docker healthcheck execution, or deployment smoke was run.
3. TLS termination, allowed origins under a deployed host, trusted proxy/IP handling, secrets injection/rotation, logging/monitoring, readiness, restart policy, backup scheduling, persistent-volume behavior, and upgrade/rollback were not validated.
4. `GET /api/system/status` is unauthenticated in production and exposes the absolute DB path and operational/security configuration (P2 SEC-003); production docs endpoints are disabled and `/api/health` is minimal. See [`SECURITY_VERIFICATION_REPORT.md`](SECURITY_VERIFICATION_REPORT.md).
5. `backend/Dockerfile` installs the complete requirements file, which includes pytest and other testing tools. The container package inventory was not generated; pytest's advisory therefore needs a deployment-specific disposition.
6. A temporary-file restore exercise is not a production backup/restore drill. No RPO/RTO, retention, off-host backup, corruption recovery or real schema upgrade was assessed.

## Verdict

- **Local development/synthetic demo:** CONDITIONAL PASS, provided the Compose stack is kept in a trusted local environment, no real data/credentials are used, and intelligence outputs receive human review.
- **Public/staging/production deployment:** **FAIL / not verified**. Establish the intended deployment topology, build and test that artifact in a Docker-capable environment, exercise the health path and persistence/restore, resolve SEC-003, and verify branch/environment protections before release.