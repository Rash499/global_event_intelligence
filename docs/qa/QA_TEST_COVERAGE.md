# QA Test Coverage and Validation Matrix

**Target:** `origin/master` SHA `3eecf80b5eb598f77195616a82a658cfbae6218b`. Test results below come from the isolated source archive, not from the dirty active worktree. Branch coverage and untested/live integrations are explicitly separated from measured coverage.

## 1. Automated test results

| Layer | Executed result | Coverage result | Configured gate | Status |
|---|---|---|---|---|
| Backend pytest | **432 passed**, 0 failed, 1 warning; 56.46 s; 23 test modules. | **79.15% line coverage**: 8,430 / 10,651 lines. Branch opportunities: **not collected** (XML reports 0/0). | CI runs `--cov-fail-under=70`; no branch threshold. | Pass |
| Frontend Vitest | **338 passed in 48 files**; 70.11 s. | Lines/statements **90.17%** (6,066 / 6,727); branches **76.19%** (1,690 / 2,218); functions **75.89%** (277 / 365). | 55% lines, 55% statements, 75% branches, 60% functions. | Pass; branch margin is 1.19 points |
| Browser E2E / axe | CI at the exact SHA: **15 passed / 1 failed** in Chromium. Local runner collected 16 tests, but had no browser binary. | Browser coverage is scenario-based, not code coverage. | CI requires the full Playwright job to pass. | **Fail / local run blocked** |
| Static / build checks | Backend Ruff/import/`pip check`; frontend Biome, `tsc -b`, generated API type comparison, Vite production build and bundle budget passed. | Not a coverage metric. | CI workflow gates these steps. | Pass |

The backend pytest warning was `StarletteDeprecationWarning` from `starlette.testclient` using `httpx`; tests passed, but the test-client integration should be revisited before that deprecation becomes a breaking change.

## 2. Frontend coverage scope

The Vitest coverage include set in `frontend/vite.config.ts` contains:

- `src/hooks/**`, `src/navigation/**`, `src/components/ui/**`;
- selected standalone components (`Navbar`, `StatsBar`, `EventList`, `CategoryFilter`, `AlertToast`);
- `src/components/workspace/**`;
- `src/services/format.jsx`.

Thus 90.17% is the measured configured source set, not an assertion that every file in the frontend repository is 90.17% covered. In that set, `AlertsView.jsx` lines were 60.94%, `EventInvestigation.jsx` 73.33%, `ReportsView.jsx` 79.75%, and `PageFrame.jsx` 0% (a small page-frame module). `MapView.jsx` lines were 85.94%; this does not replace browser interaction checks. The configured branch gate is 75% and was passed by only 1.19 percentage points.

The backend coverage command did not enable `--cov-branch`; its 79.15% must not be described as branch-aware coverage. The current workflow’s enforced backend gate is 70% total line coverage.

## 3. Feature-to-evidence matrix

| Feature / layer | Evidence in this run | Coverage / limitation |
|---|---|---|
| API validation and error responses | Backend request validation, malformed bodies, invalid ranges/types, generic error tests; generated OpenAPI has 96 paths / 106 HTTP operations. | TestClient, isolated database; not a penetration test. |
| SQLite / schema | 18 versioned migrations; creation, idempotency, legacy adoption, rollback, foreign-key cascade and retention tests. | Disposable test DB only; no production database or restore drill. |
| Authentication / authorization | Password/session lifecycle, expired session, role guard, admin-only AI index, per-account ownership and auth-required mutations tested. | Does not assess external identity provider, session revocation at scale, or deployment proxy. |
| SSRF / outbound article fetching | Tests cover schemes, internal/private IPs, mixed DNS, IPv4-mapped IPv6, redirect-by-redirect validation, content type/size limits, timeout and redirect ceiling. | DNS/network behavior is mocked; no live third-party target was contacted. |
| Providers / ingestion | Provider adapters and normalization; retry/circuit breaker; no-network provider fixtures; structured observations; run locks, concurrent providers, statistics attribution and failure isolation. | **No live provider integration or freshness result.** Registration and mock tests do not prove upstream reachability. |
| Intelligence / scoring | Classification, deduplication/clustering, geography, confidence/severity/importance, source checks and golden evaluation. | Absolute evaluation misses remain: dev 28/42 whole-case pass; holdout 4/8. See [master report](QA_MASTER_REPORT.md). |
| History / analytics / map | Occurrence-time boundaries, combined filters, search, sorting, stable pagination, synchronized statistics/facets, antimeridian/map-bound tests. | Browser E2E includes historical filtering; responsive map has one failing height assertion. |
| Alerts / situations / analyst workflows | Rule matching, gates/quiet periods, status/assignment, ownership, situation merge/split/history, claims and analyst features. | Unit/API fixtures; no external delivery channel. Realtime notifications are in-app/WebSocket. |
| AI/RAG | RAG/evidence behavior, citations/abstention and index controls in backend tests; `POST /api/ai/evidence` is evidence retrieval and `/api/ai/index` is admin-only. | No Ollama model, Qdrant service, or generative assistant/chat route was run; those are not claimed product surfaces. |
| Frontend routes / maps | 338 component/navigation tests; 16 Chromium E2E cases cover login, map, overview, routes, alerts, zoom, history, realtime, keyboard and responsive sizes. | Latest CI passes 15/16. Only Chromium; no local browser binary or multi-browser device lab. |
| Accessibility | E2E axe scans two views (map/alerts and historical explorer); axe tags include WCAG 2.x rule sets, but the assertion filters to critical/serious violations. Keyboard scenario checks skip link, command-palette focus and Escape behavior. | No full WCAG claim. No manual screen reader/AT review, zoom/reflow audit, or comprehensive route-by-route manual assessment. |
| Performance / load | Two 1,500-event endpoint performance tests passed; a separate 1,500-event Uvicorn microbenchmark measured endpoint latencies. | No sustained load/soak, realistic provider delay, production database, browser Core Web Vitals or mobile hardware. |
| Security / supply chain | SSRF suite, auth tests, production-mode status probe, Uvicorn forwarded-IP reproduction, pip-audit, npm audit, Bandit. | No DAST, penetration test, dedicated secret scanner, or real production proxy/container. |

## 4. Intelligence evaluation (quality, not code coverage)

`python scripts/run_evaluation.py --dataset dev --compare-baseline` completed with zero processing errors and zero metric deltas from the stored baseline, but 14 of 42 cases failed exact expected-output checks. The dataset is v1.1.0, 41/42 reviewed; the deliberately unreviewed dev-021 also fails. Metrics: classification accuracy 0.7857 / macro-F1 0.582; dedup F1 0.3333; clustering pairwise F1 0.3636; country accuracy 0.8529; unresolved accuracy 0.875; importance MAE 1.5714; ECE 0.1373.

The held-out v1.0.0 dataset has 8 reviewed cases, 4 whole-case failures, classification accuracy 0.625 / macro-F1 0.4545, geography accuracy 0.8333, importance MAE 2.25, and ECE 0.3357. Its single labelled pair is a true negative; zero dedup/clustering F1 on this tiny holdout is not a useful estimate of broad pairwise performance. Do not tune against or relabel the holdout to improve the score.

## 5. CI and browser gate

The GitHub Actions workflow gates backend tests/Ruff/import, production-only npm audit, API type generation and drift check, Biome, TypeScript, Vitest thresholds, production build, and Chromium Playwright smoke/accessibility. On the exact master SHA, the latest returned CI run passed backend and frontend but failed the E2E job at `frontend/e2e/smoke.spec.ts:230`: map height was 288.921875 px versus a required 295.4 px at 390×844. The same assertion failed in the three preceding master runs. See [UI-01](QA_BUG_REGISTER.md#ui-01--responsive-map-height-fails-the-current-browser-gate).

## 6. Gaps and measurement recommendations

1. Add backend branch-aware coverage reporting without replacing or weakening the existing 70% line gate; first establish and publish the measured branch baseline.
2. Keep frontend thresholds intact. Expand coverage only with behavior tests for critical flows and files currently outside the include set; do not omit source to inflate totals.
3. Make the responsive map meet its existing height assertion; rerun the entire Playwright job, not just the one viewport.
4. Test critical journeys with more than one browser engine and perform manual keyboard/screen-reader/zoom review. Treat axe results as sampled automation, not conformance evidence.
5. Run opt-in live provider checks only in a controlled, non-production environment with explicit credentials/terms; preserve separate mock and live result labels.
6. Add a production-like deployment, reverse-proxy identity, backup/restore, and sustained-load test using disposable data before release sign-off.

No test source, thresholds, CI, fixture, dataset, or application code was changed by this QA run.
