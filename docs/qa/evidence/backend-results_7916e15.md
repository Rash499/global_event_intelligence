# Backend verification — exact target `7916e15`

- **Full commit:** `7916e15c0463ce434dc4e02c34782e7964596c10`
- **Source under test:** isolated `git archive` extraction at `/tmp/gei-fullqa-7916e15/backend`; the active checkout's application source was not imported.
- **Environment recorded by the runner:** Python 3.11.2, SQLite 3.40.1; isolated Python environment `/tmp/gei-fullqa-7916e15-venv`.

## Results

| Check | Result | Notes |
|---|---|---|
| Full backend pytest suite | **472 passed**, 0 failed, 1 warning; 89.47 s | Normal collection order. Warning is Starlette's deprecation notice for `TestClient` using `httpx`. |
| Coverage | **79.28% lines**, **66.05% branches**, **76.22% combined coverage.py total** | The combined total includes branch opportunities and must not be mislabeled as line coverage. The repository's 70% gate passed. |
| Ruff | **Pass** | `app`, `tests`, and `scripts` linted. |
| Python dependency consistency | **Pass** | `pip check` reported no broken requirements. |
| Python compile check | **Pass** | `compileall` completed. |
| OpenAPI import/contract | **104 paths / 116 HTTP operations** | Generated from the archived target; full method/path inventory is in `api-db-contracts_7916e15.json`. |
| Generated TypeScript API types | **Pass; no drift** | Generation completed for 104 paths and left committed target API types unchanged. |
| Focused alert/security/report/status selection | **62 passed, 82 deselected**, 1 TestClient deprecation warning | Supplemental focused run; overlaps the full suite and is not additive. |
| Alert-channel/follow-up/situations selection | **41 passed**, 1 TestClient deprecation warning | Supplemental selection; overlaps the full suite. |
| QA regression-fix tests | **10 passed**, 1 TestClient deprecation warning | Re-run during prior-finding validation. Includes owner scoping, provider-secret redaction, and scheduler task drain regressions. |
| Performance-focused selection | **3 passed**, 1 TestClient deprecation warning; 12.45 s | See `performance-benchmarks_7916e15.json`. |

## Test-order sensitivity

A provider/pipeline test selection deliberately collected in the problematic order produced **40 passed / 1 failed**. The failure was `test_manual_and_scheduled_cannot_overlap_either_direction`: an earlier scheduler test leaves `runner._last_run['rss']` set, and the assertion expects the module-global key to be absent. The failing test passes alone (**1/1**); the full suite passes in its normal order. This is a reproducible test-isolation/order issue, not evidence that an in-flight provider was incorrectly run in production. It remains a QA reliability defect until the test resets or isolates that shared state.

## Interpretation and limits

- Full-suite green status demonstrates the checked-in automated suite passes in its normal order; it does not prove every route, authorization boundary, or provider integration is covered.
- All local API/database tests used isolated synthetic SQLite data. No production database, external provider collection, production secret, or live AI service was used.
- No database backup/restore or production recovery drill was run. A unit test exercises migration transaction rollback, but that is not an operational restore test.
- Exact-target Actions run `48522834241` also passed the Backend tests job; see `ci-accessibility_7916e15.json` for the three-job result.

## Raw evidence retained in the sandbox

- `/tmp/gei-fullqa-7916e15-backend-pytest.log`
- `/tmp/gei-fullqa-7916e15-backend-coverage.xml`
- `/tmp/gei-fullqa-7916e15-backend-coverage.json`
- `/tmp/gei-fullqa-7916e15-order-reordered.log`
- `/tmp/gei-fullqa-7916e15-order-isolated.log`
- `/tmp/gei-fullqa-7916e15-prior-security.log`
- `/tmp/gei-fullqa-7916e15-benchmarks-isolated.log`
