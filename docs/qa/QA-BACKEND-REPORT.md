# Backend QA Report

## Target

Active branch `arena/7f336f59-global-event-intelligence`, HEAD `c7af159b092f31694ce5f84ba7ca1c6205433dd5`. Python 3.11.2 on Linux x86_64; local backend virtualenv. No application code was changed.

## Automated checks

- `ENVIRONMENT=test DEMO_DATA_ENABLED=false SCHEDULER_ENABLED=false OLLAMA_ENABLED=false RAG_ENABLED=false PYTHONDONTWRITEBYTECODE=1 COVERAGE_FILE=/tmp/gei-active-backend.coverage .venv/bin/pytest -q -rf --cov=app --cov-branch --cov-report=term --cov-report=xml:/tmp/gei-active-backend-coverage.xml --cov-fail-under=70` → **371 passed in 43.93 s**, exit 0.
- `.venv/bin/ruff check app tests scripts` → pass (“All checks passed!”).
- `.venv/bin/python -m pip check` → pass (“No broken requirements found.”).
- Application import/OpenAPI introspection succeeded: 81 runtime route entries, 71 OpenAPI paths, 76 HTTP operations and WebSocket `/api/realtime/ws`.
- Exact-HEAD GitHub Actions run [46940774965](https://github.com/Rash499/global_event_intelligence/actions/runs/46940774965) passed Backend tests, including Ruff, import validation, and pytest.

## API and authentication smoke

A separate scripted FastAPI `TestClient` smoke ran against a temporary SQLite file with demo, scheduler, RAG, and Ollama disabled. Health, providers, events, system status, and development OpenAPI endpoints returned 200; CORS preflight returned 200 with the configured local origin. Synthetic registration/login/current-account/logout/revocation returned 201/200/200/204/401 as expected, and invalid password returned 401. No live provider endpoint was called.

A production-mode, unauthenticated request to `/api/system/status` also returned 200 and exposed database/configuration details. See finding `SEC-003`; this needs authorization/redaction rather than an application behavior change during this audit.

## Feature and route inventory

Current routers implement authentication, health, events/history, countries, statistics, ingestion, interactions, AI/RAG, intelligence, evaluation, realtime, and weather. The frontend's API type generator consumed 71 active OpenAPI paths without drift on a successful rerun. Route count is not equivalent to behavioral coverage; the full API was not manually traversed.

## Quality and coverage

Branch-aware backend coverage was **73.69%**; line coverage **76.77%** and branch coverage **63.40%**. The repository's 70% CI gate passed, but the requested 80% overall and 90% core-logic targets were not met. Low/zero areas include weather scoring/service, API interactions/countries, scheduled work, selected structured/news providers, parts of RAG, and optional AI/provider modules. See [Coverage Report](QA-COVERAGE-REPORT.md).

Radon identified high-complexity hotspots in evaluation, clustering, ingestion, and intelligence API routines; Ruff's configured rule set passes. See [Code Quality Report](QA-CODE-QUALITY-REPORT.md).

## Configuration and limitations

- The application supports SQLite only; a non-SQLite `DATABASE_URL` is rejected by configuration validation.
- CI/test fixtures and the manual smoke use disposable databases. No production database, user data, or destructive test was used.
- `SCHEDULER_ENABLED=false`, `RAG_ENABLED=false`, and `OLLAMA_ENABLED=false` were used in the local manual smoke and performance run. Provider and RAG behavior is covered by deterministic unit fixtures, not live services.
- No production Uvicorn worker scaling, reverse proxy, Docker image, PostgreSQL, or long-running service test was possible.
- Starlette is a runtime dependency with audit advisories; see [Security Report](QA-SECURITY-REPORT.md).

## Conclusion

Backend test/lint/import gates are green on this branch, but coverage, dependency triage, and the public operational-status exposure remain open. A passing suite is not production sign-off.
