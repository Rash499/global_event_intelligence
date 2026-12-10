# QA Test Execution Record

**Audited source:** clean archive of fetched `origin/master` at `3eecf80b5eb598f77195616a82a658cfbae6218b` (`/tmp/gei-master-qa-3eecf80`). The user selected master scope. No tests were run against the dirty active worktree. All backend fixtures, manual status/rate-limit probes and performance records used disposable SQLite data; no live providers, Ollama/Qdrant, production data, or destructive operations were used.

## 1. Environment and provenance

- Python **3.11.2**, FastAPI **0.135.4**, Starlette **1.3.1**, HTTPX **0.28.1**, pytest **8.4.2**, coverage **7.18.0**.
- Node **22.22.3**, npm **10.9.8**, Vite **7.3.8**, Vitest **3.2.7**, Playwright **1.65.1**, Biome **2.6.9**, React resolved **19.3.0**.
- Linux x86_64, kernel 6.1.158+, 2 logical CPUs.
- Arena date is 2026-12-01 UTC, while sandbox logs stamped local runs on 2026-12-09 and GitHub API metadata places the exact-SHA run on 2026-12-07. The time discrepancy is preserved; do not treat those dates as normalized.
- Python dependencies were installed in `/tmp/gei-master-qa-venv-3eecf80`; `npm ci` was run only in the extracted scratch archive. No dependency or lockfile was changed in the active worktree.

## 2. Backend commands

| Command / action | Result |
|---|---|
| `python -m pytest -q -rf --cov=app --cov-report=term --cov-report=xml:/tmp/gei-master-qa-backend-coverage.xml --cov-fail-under=70` | **Exit 0**; 432 passed, 0 failed, 1 warning, 56.46 s. Total 79.15% line coverage (8,430/10,651). Branch coverage not collected. |
| `python -m pytest -q -s tests/test_performance.py` | **Exit 0**; 2 passed in 1.30 s, 1 TestClient deprecation warning. Tests use 1,500 synthetic events and a 10 s tripwire. |
| `python -m ruff check app tests scripts` | **Exit 0**; all checks passed. |
| `python -c 'from app.main import app; ... app.openapi() ...'` | **Exit 0**; app imported, 111 runtime routes; development OpenAPI contained 96 paths and 106 HTTP operations. |
| `python -m pip check` | **Exit 0**; no broken requirements. |
| `python -m pytest --collect-only -q` | **Exit 0**; 432 tests collected across 23 backend test modules. |
| `python scripts/run_evaluation.py --dataset dev --compare-baseline --json /tmp/gei-master-qa-eval-dev.json` | **Exit 0**; 42 cases, 28 passed, 14 failed, 0 errors; zero metric delta to stored baseline. Exit 0 means evaluation ran, not that all cases passed. |
| `python scripts/run_evaluation.py --dataset holdout --json /tmp/gei-master-qa-eval-holdout.json` | **Exit 0**; 8 cases, 4 passed, 4 failed, 0 errors. Held-out data was not modified. |
| `pip-audit -r requirements.txt --vulnerability-service pypi --format=json` | **Exit 1**; two duplicate rows for one unique pytest advisory, `PYSEC-2026-1845` / GHSA-6w46-j5rx-g56g / CVE-2025-71176; fixed version reported 9.0.3. |
| `bandit -q -r app -f json -o /tmp/gei-master-qa-bandit.json` | **Exit 1** because findings were emitted: 79 total (1 high, 69 medium, 9 low). Scanner leads are not treated as confirmed exploits. |
| `radon cc -s -j app`; `radon mi -s -j app` | **Completed**; 876 complexity blocks, mean CC 5.47, maximum 87, 131 blocks CC≥10, 72 CC≥15; 111 modules, 4 MI<20. Maintainability observations only. |

The full suite uses the project’s isolated test fixtures. It did not call live provider APIs or modify a user/production DB.

## 3. Frontend commands

| Command / action | Result |
|---|---|
| `npm ci --no-audit --no-fund` | **Exit 0**; 320 packages installed in the scratch archive. npm printed a deprecated `glob@10.5.0` warning. |
| `npm run types:api` + SHA comparison of `src/services/generatedApi.ts` before/after | **Exit 0**; generated from 96 OpenAPI paths; content SHA stayed identical (no API type drift). |
| `npm run lint` | **Exit 0**; Biome checked 185 files, no fixes. |
| `npx tsc -b` | **Exit 0**. |
| `npx vitest run --coverage` | **Exit 0**; 48 test files passed, 338 tests passed, 70.11 s. Coverage: 90.17% lines/statements, 76.19% branches, 75.89% functions within configured include set. |
| `npm run build` | **Exit 0**; 575 modules transformed; Vite build completed in 6.45 s. Vite warned that a chunk exceeds 1,300 kB (lazy Globe chunk). |
| `npm run perf:bundle` | **Exit 0**; eager JS 128.1 kB gzip vs 250 kB budget; bundle budget OK. |
| `npm audit --omit=dev --audit-level=high --json` | **Exit 0**; 0 production-classified findings. |
| `npm audit --json` | **Exit 1**; full tree reported 7 affected package nodes (2 critical, 5 moderate) in development/test tooling. |
| `npx playwright test --list` | **Exit 0**; 16 Chromium E2E tests collected. No local browser binary was installed, so this is collection evidence, not execution. |

## 4. Performance benchmark

A one-shot local Uvicorn process and disposable SQLite database were created/terminated within the command. Dataset: 1,500 deterministic synthetic events; one worker; readiness warmed by health request; no provider/model traffic.

| Workload | p50 | p95 | p99 | Mean | Results |
|---|---:|---:|---:|---:|---|
| 50 sequential map requests | 72.87 ms | 80.27 ms | 100.27 ms | 74.88 ms | 50/50 HTTP 200 |
| 50 sequential event-list requests | 11.35 ms | 13.44 ms | 13.93 ms | 11.71 ms | 50/50 HTTP 200 |
| 100 event-list requests, 10 workers | 103.20 ms | 126.70 ms | 129.47 ms | 100.77 ms | 100/100 HTTP 200; 1.042 s wall / 96 req/s |

These are small local samples, not a capacity or SLA measurement. Full method/limits are in [Performance Report](QA_PERFORMANCE_REPORT.md).

## 5. Manual local security probes

1. **Production status disclosure:** started a new temporary SQLite DB with `ENVIRONMENT=production`, demo data off, scheduler/RAG/Ollama off. An unauthenticated `GET /api/system/status` returned **200** and disclosed top-level operational fields plus an absolute DB path. `/docs` and `/openapi.json` returned **404**. The temp DB and pre-migration backup were removed after the probe.
2. **Forwarded-IP rate-limit identity:** started local Uvicorn with the Dockerfile’s `--proxy-headers --forwarded-allow-ips *` flags, temporary DB, and `API_RATE_LIMIT_PER_MINUTE=1`. Unauthenticated requests to the same path with XFF `.10` then `.11` both returned **200**; repeated requests for each same XFF identity returned **429**. This reproduces spoofable IP bucketing in the configured Uvicorn mode; it is not a test of a protected production reverse proxy.

See [Security Report](QA_SECURITY_REPORT.md) and [Bug Register](QA_BUG_REGISTER.md) for impact and acceptance tests.

## 6. GitHub CI evidence

GitHub run [47863585242](https://github.com/Rash499/global_event_intelligence/actions/runs/47863585242) is reported against exact head SHA `3eecf80b5eb598f77195616a82a658cfbae6218b`:

- Backend tests job: **success**.
- Frontend checks job: **success** (including production-only npm audit, type sync, lint, typecheck, Vitest, production build).
- E2E smoke/accessibility job: **failure**, 15 passed / 1 failed in 2.5 minutes.
- Failure: `frontend/e2e/smoke.spec.ts:230`, `responsive sweep: no horizontal overflow and the map stays usable`; at 390×844, map height 288.921875 px failed the `>295.4 px` requirement. The same assertion appears in three preceding master runs.

The local environment did not have Chromium/Firefox/Chrome binaries or Docker/Podman. No claim is made that the local E2E/browser or container path passed.

## 7. Overall disposition

Automated backend/frontend unit and static checks pass on the selected master snapshot. CI remains red because of one reproducible mobile-map browser assertion, and the local browser path is unverified. Production readiness is **not established** because of SEC-01/SEC-02, dependency triage, the absolute evaluation gaps, and absent container/ingress/restore/live-provider evidence.

No code, tests, configuration, package manifests, lockfiles, schemas, CI workflows, thresholds, or datasets were edited. The only repository changes from this audit are the seven new documents under `docs/qa/`; the pre-existing active-worktree changes were preserved.
