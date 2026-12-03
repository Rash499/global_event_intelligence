# QA Test Inventory and Execution Log

**Target:** `arena/7f336f59-global-event-intelligence` at `c7af159b092f31694ce5f84ba7ca1c6205433dd5`. **Working-tree code:** unchanged; the pre-existing modified `docs/qa/POST_MERGE_QA_REPORT.md` was left intact. The exact-HEAD GitHub run was [46940774965](https://github.com/Rash499/global_event_intelligence/actions/runs/46940774965) and its Backend, Frontend, and E2E smoke/accessibility jobs all succeeded.

The session date provided by Arena is 2026-12-01 UTC. Container logs showed 2026-12-03T09:22–09:31Z, and GitHub reports a 2026-12-02 run creation time. Treat these as a runner/GitHub clock discrepancy; raw observed times are preserved.

## Executed commands and outcomes

| Area | Command / method | Result |
|---|---|---|
| Backend full suite + branch coverage | From `backend`: `ENVIRONMENT=test DEMO_DATA_ENABLED=false SCHEDULER_ENABLED=false OLLAMA_ENABLED=false RAG_ENABLED=false PYTHONDONTWRITEBYTECODE=1 COVERAGE_FILE=/tmp/gei-active-backend.coverage .venv/bin/pytest -q -rf --cov=app --cov-branch --cov-report=term --cov-report=xml:/tmp/gei-active-backend-coverage.xml --cov-fail-under=70` | Exit 0; **371 passed in 43.93 s**; branch-aware total 73.69%. XML scratch output `/tmp/gei-active-backend-coverage.xml`. |
| Backend lint | `backend/.venv/bin/ruff check app tests scripts` | Exit 0, “All checks passed!”. Ruff 0.14.10. |
| Python dependency consistency | `backend/.venv/bin/python -m pip check` | Exit 0, “No broken requirements found.” |
| Import/OpenAPI inspection | Import `app.main` with temporary SQLite `DATABASE_URL`, then count `app.routes` and OpenAPI operations | 81 runtime route entries, 71 OpenAPI paths, 76 HTTP operations (56 GET, 16 POST, 3 DELETE, 1 PUT), WebSocket `/api/realtime/ws`. |
| Frontend lint | From `frontend`: `npm run lint` | Exit 0; Biome checked 171 files; no fixes applied. |
| Frontend unit tests/coverage | `npx vitest run --coverage --coverage.reportsDirectory=/tmp/gei-active-frontend-coverage` | Exit 0; **237 passed / 33 files**, 72.92% line/statement, 79.59% branch, 60.64% function. |
| Frontend build/typecheck | `npm run build` | Exit 0; `tsc -b` and Vite production build passed. Vite emitted a dynamic/static import warning for `EventInvestigation.jsx`. |
| API type generation | `PATH=../backend/.venv/bin:$PATH npm run types:api` from `frontend`, with before/after byte comparison of `src/services/generatedApi.ts` | Successful rerun; 71 OpenAPI paths; **no generated-file drift**. One earlier invocation without the explicit PATH returned exit 1 despite printing a generation message; cause not established. The successful rerun was used as evidence. |
| Full npm audit | `npm audit --json` from `frontend` | Exit 1; 11 affected packages: **3 critical, 3 high, 5 moderate**. Scratch JSON `/tmp/gei-active-npm-audit.json`. |
| Production npm audit | `npm audit --omit=dev --audit-level=low --json` | Exit 1; **3 high, 0 critical**; affected production-classified packages are `follow-redirects`, `source-map-js`, and `vite`. Scratch JSON `/tmp/gei-active-npm-audit-prod.json`. |
| Python dependency audit | `/tmp/gei-qa-tools/bin/pip-audit -r requirements.txt --vulnerability-service pypi -f json` from `backend` | Exit 1; **14 advisory rows** across `starlette==0.47.3` and `pytest==8.4.2` (duplicate alias rows; 7 distinct advisory IDs). Scratch JSON `/tmp/gei-active-pip-audit.json`. |
| Bandit | `/tmp/gei-qa-tools/bin/bandit -q -r app -f json -o /tmp/gei-active-bandit.json` | Exit 1 due findings: **59** (1 high, 49 medium, 9 low). Scanner output is not proof of exploitability. |
| Radon | `/tmp/gei-qa-tools/bin/radon cc -s -j app`; `/tmp/gei-qa-tools/bin/radon mi -s -j app` | 765 complexity blocks, mean CC 5.48; 100 modules in MI scan. JSON scratch outputs `/tmp/gei-active-radon-cc.json` and `/tmp/gei-active-radon-mi.json`. |
| Intelligence dev evaluation | `ENVIRONMENT=test ... .venv/bin/python scripts/run_evaluation.py --dataset dev --json /tmp/gei-active-eval-dev.json --compare-baseline` | Exit 0; 24 cases, 16 passed/8 failed/0 errors; zero regression vs baseline. No persistence/baseline write. |
| Intelligence holdout evaluation | `ENVIRONMENT=test ... .venv/bin/python scripts/run_evaluation.py --dataset holdout --json /tmp/gei-active-eval-holdout.json` | Exit 0; 8 cases, 4 passed/4 failed/0 errors. This command does not gate absolute quality. |
| API/auth/database smoke | Scripted `TestClient` against temporary SQLite; GET health/providers/events/system status/OpenAPI; CORS preflight; register/login/me/wrong-password/logout/revoked-session; SQLite integrity/FK checks | Health/providers/events/system/OpenAPI 200; CORS preflight 200; register 201; login/me 200; unauthenticated me 401; wrong password 401; logout 204; revoked me 401. `integrity_check=ok`, zero FK violations, 14 migrations. |
| Security-specific production-mode reproduction | Temporary DB, `ENVIRONMENT=production`; unauthenticated `GET /api/system/status` and `/openapi.json` | Both returned 200; status body included database path and operational/security configuration. Reproduced finding `SEC-003`. |
| Performance microbenchmark | One-worker local Uvicorn + HTTPX; temp SQLite; `tests.factories.insert_events(conn, 1500)`; 50 sequential map requests, 50 sequential event-page requests, then 100 event-page requests across 10 threads | 0 HTTP errors; p50/p95/p99 and throughput in [Performance Report](QA-PERFORMANCE-REPORT.md). |
| Local browser E2E | `npm run test:e2e -- --workers=1 --reporter=list` from a temporary active-HEAD archive, with workspace `node_modules`/venv linked and database isolated | Exit 1; 10/10 cases stopped at Chromium launch because `libnspr4.so` was missing. No browser assertions ran. Log excerpt at `/tmp/gei-active-e2e.log`. |
| Container validation | `docker --version`, `docker compose version` | Both unavailable (`docker: command not found`); no image/Compose runtime validation. |

## Audit-tool corrections

One exploratory provider-registry probe initially imported a nonexistent `build_provider_registry` symbol and exited with `ImportError`; source inspection identified the actual `build_providers()` function, and the corrected read-only probe found 16 providers / 10 enabled. This was an audit-script error, not a product test failure. The initial API type-generation nonzero exit is recorded in the table; a rerun with the project venv explicitly available succeeded without file drift.

## Test-file inventory

- **Backend:** 16 pytest modules; 371 collected/executed tests passed. Main coverage areas: API and validation (`test_api.py`, `test_api_validation.py`), security/SSRF/auth/rate limits (`test_security.py`), database/migrations/config (`test_foundation.py`), provider/ingestion (`test_article_pipeline.py`, `test_providers_and_ingestion.py`, `test_phase8_providers.py`, `test_free_tier_remediation.py`), intelligence/evaluation (`test_assessment.py`, `test_intelligence.py`, `test_historical.py`, `test_evaluation.py`, `test_worldmonitor_upgrades.py`), RAG (`test_rag.py`), realtime (`test_realtime.py`), and synthetic performance (`test_performance.py`).
- **Frontend:** 33 Vitest files, 237 tests passed. Representative critical-area suites include `MapView.test.jsx`, `MapIntelPanel.test.jsx`, `EventsView.test.jsx`, `CountriesView.test.jsx`, `WorkspaceShell.test.jsx`, `EvaluationView.test.jsx`, auth context/landing, API service, and realtime client.
- **Browser E2E:** 10 Playwright cases are defined in `frontend/e2e/smoke.spec.ts`; local cases did not reach page/test assertions. The exact-SHA CI E2E smoke/accessibility job passed.

## Evidence artifacts

Coverage/audit/evaluation JSON/XML files are temporary runner artifacts under `/tmp` and are not committed. Reported figures and key output lines are transcribed above and in the topic reports. For exact branch identity, use `git rev-parse HEAD`; for CI, use the linked GitHub run.
