# Post-merge test results — exact master snapshot

**Target:** `Rash499/global_event_intelligence` at `dc11ca43ae71dfcf13aee8d9f291759ec974b9ce` (merge PR #84). All local commands below ran in `/tmp/gei-qa-master-dc11ca4`, extracted from that exact SHA. The active branch is `arena/7f336f59-global-event-intelligence`; its HEAD was `2297a71ae872876b2872a74a6f570a48cf8c3af6` before this documentation update and was not the tested source.

## Environment and isolation

Linux x86_64; Python 3.11.2; Node 22.22.3; npm 10.9.8; Git 2.39.5; SQLite 3.40.1; 2 CPUs and approximately 3.8 GiB RAM reported. Dependencies were installed into a disposable `.venv-qa` and `frontend/node_modules` in the extracted snapshot. Tests used isolated SQLite fixtures or temporary database files, synthetic events/accounts, and mocked providers. No production DB/data, real credentials, or live provider requests were used.

## Test/build results

| Layer | Command / scope | Result |
|---|---|---|
| Backend full suite | `ENVIRONMENT=development DEMO_DATA_ENABLED=false python -m pytest -q -rf --cov=app --cov-report=term --cov-report=xml --cov-fail-under=70` | **416 passed**, 78.89% total statement coverage; required 70% met. One `StarletteDeprecationWarning` from `httpx` + `starlette.testclient`. |
| Backend security/foundation regression | `pytest -q tests/test_security.py tests/test_qa_fixes.py tests/test_foundation.py` | **87 passed** (recorded focused run). Covers security, account ownership, credential redaction, session/admin, SSRF, DB foundations and QA regressions. |
| Backend API/ingestion focused set | `pytest -q tests/test_pipeline_phase2.py tests/test_providers_and_ingestion.py tests/test_api.py tests/test_api_validation.py tests/test_article_pipeline.py tests/test_phase8_providers.py` | **128 passed**, one deprecation warning. |
| Frontend tests | `npx vitest run --coverage` | **287 passed across 41 files**; 85.31% statements/lines, 76.00% branches, 71.47% functions. Configured thresholds (55% statements/lines, 75% branches, 60% functions) met. The configured include set does not represent every frontend file or all UI workflows. |
| Frontend lint | `npm run lint` | **PASS**; Biome checked 161 files, no fixes. |
| TypeScript | `npx tsc -b` | **PASS**. |
| API types | `npm run types:api` and `cmp` against the committed generated file | **PASS**; 95 OpenAPI paths, no drift. |
| Frontend production build | `npm run build` | **PASS**; Vite 7.3.8 built 572 modules. Largest globe chunk: 1,197.39 kB uncompressed / 359.65 kB gzip. This is build-size evidence, not browser startup or network latency. |
| Python static/import | `ruff check app tests scripts`; `compileall`; import `app.main`; `pip check` | **PASS**; 110 app routes, 95 OpenAPI paths; no broken installed requirements. |

Full backend/frontend logs and concise static outputs are in [`evidence/`](evidence/), named with `dc11ca43`.

## API and authentication smoke

A corrected isolated `TestClient` smoke produced **60/60 passing checks** across **48 read routes**, authentication/session lifecycle, and synthetic secret-redaction probes. Synthetic registration/login/current-user succeeded; logout returned 204 and the revoked token returned 401. The retired `/api/ai/query` route returned the expected 404. The synthetic provider-error marker was absent from provider status/history, system status, ingestion status, and health responses. See [`evidence/api-smoke-summary-dc11ca43.json`](evidence/api-smoke-summary-dc11ca43.json).

This was in-process ASGI route coverage, not a browser, reverse proxy, TLS, public-network, or container test. A separate production-configured smoke found the open system-status disclosure described in the security report.

## Database, migrations, scheduler and ingestion

Fresh disposable SQLite database: migrations 1–17 applied, migration re-run was a no-op, `verify_migrations` reported current=latest=17, and `PRAGMA foreign_key_check` returned no violations. A backup/restore probe recovered a synthetic row and passed `integrity_check`; a small WAL concurrency probe completed one 500-row transaction plus 250 reader queries without errors. Two application startup/shutdown cycles returned healthy status and current migrations. These findings are limited to disposable SQLite files; no real historical schema was upgraded.

The API/ingestion focused set passed 128 tests when collected in the order shown above. One deliberately reordered selection had **127 passed / 1 failed** because `test_manual_and_scheduled_cannot_overlap_either_direction` assumes `runner._last_run` is initially empty, while an earlier scheduler test in `test_providers_and_ingestion.py` leaves `runner._last_run["rss"]` in module-global state. The failing test passes alone (1/1), its file passes alone (13/13), the selected tests pass in the order above (128/128), and the complete suite passes (416/416). This is a P3 test isolation/order dependency, not a reproduced ingestion failure; no tests were changed. The reproduction is documented in [`evidence/test-order-reproduction-dc11ca43.md`](evidence/test-order-reproduction-dc11ca43.md).

Scheduler and provider behavior was tested with deterministic fakes, including lock coordination, scheduled collection through the canonical processing path, persisted results, redaction and shutdown task draining. Real provider endpoints, live credentials, clock-based unattended operation and production scheduling were not exercised.

## CI on the exact SHA

GitHub Actions run [47133046314](https://github.com/Rash499/global_event_intelligence/actions/runs/47133046314) used the audited SHA. Backend and frontend jobs passed. The initial E2E attempt failed with 14 serious Axe `color-contrast` nodes (10 passed, 1 failed); the requested failed-job rerun (attempt 2) succeeded with **11/11 E2E tests** and no failure annotations. Since source SHA and application code were unchanged, this is an intermittent/inconsistent accessibility result, not evidence that a fix landed. See [`evidence/ci-rerun-dc11ca43.json`](evidence/ci-rerun-dc11ca43.json), the attempt-1 and attempt-2 annotation files, and [Accessibility audit](ACCESSIBILITY_AUDIT.md).

The GitHub job-log download endpoint returned EOF for both attempts; the check-run annotations and run/job status were retrievable. Branch protection could not be read (API HTTP 403).

## Warnings, thresholds and what these tests do not prove

- The backend coverage aggregate is statement/line coverage; no branch-coverage report/gate was run for Python. Module coverage is uneven: for example, the coverage output shows low or zero coverage in several provider/weather/interaction modules even though the global gate passes.
- Frontend aggregate coverage is over the configured include set. `EventInvestigation.jsx` and `PageFrame.jsx` are among low/zero line-coverage entries in the full V8 report; this does not imply their behavior is broken, but it limits the aggregate's claim.
- The `StarletteDeprecationWarning` is non-fatal, but `httpx` with Starlette's `TestClient` is deprecated and should be addressed in ordinary dependency planning; no package change was made.
- Unit tests do not establish browser accessibility across all pages, visual design fidelity, real screen-reader behavior, production database safety, external-source availability, multi-process scheduling/rate-limit coordination, or production capacity.
- Local Playwright/visual runs were blocked: no browser binary was installed and the Chromium download failed with `ECONNRESET` to `cdn.playwright.dev`. GitHub Actions was the browser evidence for this target; Safari and Firefox were not tested.

## Supporting evidence

[`evidence/baseline-manifest-dc11ca43.json`](evidence/baseline-manifest-dc11ca43.json), [`evidence/backend-pytest-dc11ca43.log`](evidence/backend-pytest-dc11ca43.txt), [`evidence/frontend-vitest-dc11ca43.log`](evidence/frontend-vitest-dc11ca43.txt), [`evidence/frontend-build-dc11ca43.log`](evidence/frontend-build-dc11ca43.txt), [`evidence/database-checks-dc11ca43.txt`](evidence/database-checks-dc11ca43.txt), [`evidence/api-ingestion-tests-dc11ca43.log`](evidence/api-ingestion-tests-dc11ca43.txt), and [`evidence/api-ingestion-order-repro-dc11ca43.log`](evidence/api-ingestion-order-repro-dc11ca43.txt).