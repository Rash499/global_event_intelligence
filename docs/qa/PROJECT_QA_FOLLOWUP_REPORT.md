# Global Event Intelligence — Project-wide QA Follow-up

**Audit date:** 2026-12-01 (UTC)\
**Local checkout:** `arena/7f336f59-global-event-intelligence` at `0061547f4025b6030fd706e06253ee6f27f986ca`\
**Application source under test:** `bfdc4e8f00a138603ed25cd71ae75d5eda4ef68f`; the local commit after it adds QA documentation/evidence only.\
**Scope:** cross-project automated regression, API contract generation, isolated startup/API/auth smoke, coverage review, documentation consistency, and deployment-config syntax.\
**Change policy:** no application source was changed. This follow-up report is workspace-only and was not committed or pushed.

## Executive outcome

**Automated test/build baseline: PASS. Project release readiness: NOT SIGNED OFF.** The full local backend and frontend test suites, lint/type checks, API contract generation, production build, and an isolated SQLite/FastAPI smoke all completed successfully. The exact results are below. GitHub's CI run for PR #68 also reported success for Backend tests, Frontend checks, and E2E smoke/accessibility.

This pass found no new runtime failure in the workflows exercised. It did confirm **documentation drift** (removed assistant endpoints are still described as current, and the migration inventory in the agent guide stops at version 12 although the code has 14) and a **unit-test coverage gap** in several visible workspaces. The Vite build also retains a mixed static/dynamic import warning and a large lazy globe chunk. These are follow-up items, not evidence that runtime behavior failed in this run.

This does **not** supersede or clear the previous gates: the UI/UX report remains **FAIL**, and the independent security/reliability report retains its **NO-GO** recommendation for public or multi-account release. See [`UI_UX_QA_REPORT.md`](UI_UX_QA_REPORT.md), [`UI_UX_TEST_MATRIX.md`](UI_UX_TEST_MATRIX.md), [`UI_UX_DEFECTS.md`](UI_UX_DEFECTS.md), and [`QA_AUDIT_REPORT.md`](QA_AUDIT_REPORT.md).

## Checkout and verification boundary

- Local commands ran against the branch checkout at `0061547`. Its parent is `bfdc4e8`; commits after that source baseline change `docs/qa/` files only, not `backend/` or `frontend/` application code.
- PR [#68](https://github.com/Rash499/global_event_intelligence/pull/68), which published the prior QA reports/evidence, is merged remotely at merge commit `ece4fa6ba670b1f7b770f99c5f5b9b878097b2b2`. This workspace was not advanced to that merge commit or to current `master`.
- GitHub Actions run [46862306639](https://github.com/Rash499/global_event_intelligence/actions/runs/46862306639), for PR #68 head `0061547`, completed successfully for all three CI jobs: **Backend tests**, **Frontend checks**, and **E2E smoke and accessibility**. These remote checks are recorded separately from the local runs below.
- The local browser audit previously recorded **7 E2E passes and 3 timeouts** under Chromium 158/SwiftShader (the configured browser expected Chromium 159). That suite was not rerun in this follow-up. The successful GitHub E2E check does not retroactively turn those local timeouts into passes.

## Test and validation matrix

| Area | Command / method | Result | Interpretation |
|---|---|---|---|
| Backend lint | `cd backend && .venv/bin/python -m ruff check app tests scripts` | **PASS** | Ruff: all checks passed. |
| Python dependency consistency | `cd backend && .venv/bin/python -m pip check` | **PASS** | No broken requirements found in the installed environment. |
| Backend app import / route table | `ENVIRONMENT=development DEMO_DATA_ENABLED=false .venv/bin/python -c 'from app.main import app; ...'` | **PASS** | Import succeeded; 81 FastAPI routes and 71 OpenAPI paths. |
| Backend full test suite | `cd backend && ENVIRONMENT=development DEMO_DATA_ENABLED=false .venv/bin/python -m pytest -q -rf --cov=app --cov-report=term --cov-report=xml --cov-fail-under=70` | **PASS: 371 passed** | 45.71s; 76.94% total statement coverage; repository gate is 70%. All test fixtures use temporary SQLite databases; no live provider or Ollama calls. |
| OpenAPI client type generation | `cd frontend && npm run types:api` followed by `git diff --exit-code -- src/services/generatedApi.ts` | **PASS** | Generated contracts from 71 OpenAPI paths; no committed type drift. |
| Frontend lint | `cd frontend && npm run lint` | **PASS** | Biome checked 171 files; no fixes. |
| Frontend typecheck | `cd frontend && npm run typecheck` | **PASS** | `tsc -b` completed without errors. |
| Frontend unit suite | `cd frontend && npx vitest run --coverage` | **PASS: 237 tests / 33 files** | Statements/lines 72.92%; branches 79.61%; functions 60.64%. |
| Frontend production build | `cd frontend && npm run build` | **PASS with warning** | 590 modules transformed. Vite warned that `EventInvestigation.jsx` is both statically and dynamically imported, so the dynamic import will not create a separate chunk. The lazy `globe` chunk measured 1,197.39 kB raw / 359.65 kB gzip; no production size budget was supplied. |
| Fresh-database API smoke | FastAPI `TestClient` with a `TemporaryDirectory` SQLite database and `DEMO_DATA_ENABLED=false` | **PASS** | `/api/health`, `/api/system/status`, `/api/providers`, `/api/events`, and `/openapi.json` returned 200. Fresh migrations were 14/14 and up-to-date; provider registry contained 16 entries. |
| Authentication lifecycle smoke | Same isolated API test; synthetic account only | **PASS** | Registration, `/api/auth/me`, logout, and post-logout 401 session invalidation behaved as expected. No email was sent and no persistent account/database was used. |
| Removed AI route contract | Same isolated API test and OpenAPI document | **PASS as current behavior** | OpenAPI exposes `/api/ai/index` only; `POST /api/ai/query` returns 404, consistent with the code's removal of the conversational endpoint. Documentation still describes the old endpoint; see QA-FU-01. |
| Docker Compose | `docker compose config` | **NOT RUN — tool unavailable** | No Docker CLI is installed in the sandbox. PyYAML parsed `docker-compose.yml` and found the `backend` and `frontend` services, but that is not Compose schema validation and no image build/container startup was tested. |

### Smoke-harness correction (not a product defect)

The first synthetic registration smoke used `qa-smoke@example.invalid`; Pydantic's email validator correctly rejected the reserved special-use domain with HTTP 422. I corrected the test input to `qa-smoke@example.com` and reran against a temporary SQLite database; the full registration/current-user/logout path passed. No product code or persistent data was changed by this correction.

## Follow-up findings

### QA-FU-01 — P3 — Documentation still advertises removed conversational AI routes

**Reconfirmed documentation inconsistency; not a new runtime defect.** The current application router exposes only `/api/ai/index` under `/api/ai`. OpenAPI contained exactly `['/api/ai/index']`, and the isolated API smoke confirmed `POST /api/ai/query` returns 404. However, `README.md` still documents `/api/ai/query`, `/api/ai/status`, `/api/ai/suggestions` and an assistant view; `AGENTS.md`, `docs/architecture/ai-rag-architecture.md`, and `docs/runbooks/ai-troubleshooting.md` also retain old endpoint/UI guidance. This conflicts with the current `backend/app/api/ai.py` router comment that conversational endpoints were removed.

**Impact:** operators and future contributors can follow nonexistent endpoints or believe an assistant UI remains available.\
**Recommendation:** reconcile these documents with the current internal indexing-only AI design, or explicitly restore/implement the documented surface in a separate product change.\
**Tracking:** the earlier [`QA_AUDIT_REPORT.md`](QA_AUDIT_REPORT.md) already records assistant documentation drift; this follow-up revalidated the runtime route contract.

### QA-FU-02 — P3 — Agent guide reports obsolete migration range

`AGENTS.md:197` says the migration registry is currently versions 1–12. The source reports `LATEST_VERSION == 14` and contains 14 registered migrations; the isolated startup smoke applied all 14 and `/api/system/status` returned 14/14 up-to-date.

**Impact:** stale implementation guidance can mislead schema review and migration planning.\
**Recommendation:** update the guide to describe the current migration ledger (or avoid a hard-coded latest version).

### QA-FU-03 — P2 follow-up — Visible workspaces have no component-level Vitest coverage

The passing frontend suite does not cover every visible workspace component. In this run's coverage report, `EntitiesView.jsx`, `ProvidersView.jsx`, `ReportsView.jsx`, and `SystemView.jsx` each had 0% statement coverage; `EventInvestigation.jsx` had 18.38%. Backend coverage also has low-coverage areas, including `weather/service.py` 18.0%, `weather/scoring.py` 19.4%, `api/interactions.py` 22.6%, `api/countries.py` 36.0%, and `scheduler/runner.py` 41.6%.

**Interpretation:** coverage gaps are testing risk, not proof of broken behavior. The prior UI audit manually rendered several of these surfaces and documented concrete defects separately.\
**Recommendation:** add focused component/API regression tests for empty/error states, authorization-sensitive paths, and the known defects before relying on the green aggregate test count as comprehensive workflow coverage.

### PERF-FU-01 — Informational — Bundle split warning and large lazy globe asset

The production build succeeds, but Vite reports that `EventInvestigation.jsx` is both statically and dynamically imported, preventing that dynamic import from creating its own chunk. The globe chunk is 1,197.39 kB raw / 359.65 kB gzip (the Three.js chunk is 553.97 kB raw / 140.63 kB gzip). These are build outputs, not field performance measurements; no size budget, throttled run, physical low-end device, or production CDN profile was available.

**Recommendation:** establish route-aware chunk budgets and test the user-perceived map-ready and investigation-navigation paths against them before treating this as a release failure.

## Out of scope / limitations

- No live data-provider collection, real provider credentials, production database, external AI/Ollama, or ground-truth incident verification was used.
- No Docker daemon/CLI was available; Compose parsing was syntax-only.
- No browser suite was rerun locally because the previous software-rendered local E2E run had three timeouts. The remote PR #68 E2E job succeeded, but does not provide a local reproduction or physical-device coverage.
- This report is a follow-up verification of automated engineering checks and selected integration paths; it is not a complete manual audit of every API operation or every workspace permutation.
- The earlier UI/UX defects and security/reliability findings remain open until independently fixed and retested against the intended current source revision.

## Overall recommendation

Treat the **local backend/frontend test and build gates as passing** for the audited source snapshot. Keep overall release sign-off **open**: reconcile the stale operational documentation, address the test-coverage gaps, review the Vite chunk warning against an explicit budget, and resolve the previously documented UI/UX and security/reliability release gates. Do not interpret this follow-up as evidence that those earlier findings are fixed.

## Branch / PR handling

PR #68 is already merged remotely. Per the selected separate-PR path, no new commit, push, branch, or PR was created in this session. The current branch name is fixed by the session; use a separate Arena session/branch if this follow-up needs its own standalone PR.
