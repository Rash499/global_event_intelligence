# Post-merge QA report

**Overall status: NOT FULLY GREEN — do not treat this as a complete release sign-off.**

The merged source passes the full backend and frontend unit/build gates, and the API/auth/security checks run here passed. The corrected browser E2E run was **6/11**, with five timeouts; one is reproducible as an Intel-tab pointer-target problem, while the causes of the other four remain unconfirmed. The production-dependency audit also reports **three high-severity advisories**. The GitHub workflow triggered on the merge SHA was cancelled, and Docker deployment could not be exercised in this environment.

## Target and method

- **Source tested:** fetched `master` at `769c70f00df8f6bd183c7943c3393b69f9143d3c` (PR #71 merge commit).
- **Local session branch:** `arena/7f336f59-global-event-intelligence`, HEAD `37d6b393d019dc26e9522f583edc422fd42dd180` at the start of QA. Tests ran from a temporary archive of the merged source, not the older local checkout.
- Dependencies were installed from the committed frontend lockfile. Backend integration smoke checks used a throwaway SQLite database and synthetic credentials. No production data or real provider credentials were used.
- No application code or dependency fixes were made as part of this QA work.

## Results

| Area | Result | Notes |
|---|---|---|
| Backend | **PASS** | 392 tests passed; 77.87% total coverage, above the 70% gate. Ruff passed; `pip check` found no broken requirements. |
| Frontend | **PASS** | 251 tests passed across 33 files; lint, TypeScript, generated API types, and production build passed. |
| API/auth/security | **PASS** | 108 focused API/security/config/auth/CORS tests passed, plus isolated HTTP smoke checks and the 8-test QA-remediation file. |
| Browser E2E | **INCOMPLETE** | 6 passed, 5 timed out. One likely UI interaction defect was reproduced; remaining causes are not established. |
| Dependency audit | **REVIEW REQUIRED** | `npm audit --omit=dev --audit-level=low` exited 1 with 3 high-severity findings and fixes reported available. |
| Deployment | **PARTIAL** | Compose YAML parsed and Dockerfile properties were statically checked; Docker/Compose CLI was unavailable, so no schema validation, image build, or container startup was possible. |
| GitHub CI | **MIXED** | PR-head workflows passed; the push workflow on the exact merge SHA was cancelled. |

### Backend and API

- Full suite: `pytest -q -rf --cov=app --cov-report=term --cov-report=xml --cov-fail-under=70` → **392 passed**, **77.87% coverage**.
- `ruff check app tests scripts` passed; `pip check` passed.
- Import/OpenAPI inventory succeeded: **81 application routes**, **71 OpenAPI paths**. Frontend API type generation from those 71 paths produced no committed-file drift.
- Focused regression/security selection (`test_qa_fixes.py`, `test_security.py`, `test_foundation.py`, `test_api_validation.py`, `test_intelligence.py`) → **108 passed**. The standalone remediation regression file also passed **8/8**.
- Isolated API smoke: `/api/health`, `/api/providers`, `/api/events`, `/api/system/status`, and development `/openapi.json` returned 200; health reported `ok`; the CORS preflight returned 200 with the configured origin. Registration returned 201, login and `/api/auth/me` succeeded, unauthenticated `/me` returned 401, logout returned 204 and revoked the session, and invalid credentials returned 401. Startup applied migrations 1–14 to the disposable database.
- The focused tests cover owner isolation, credential redaction, security headers, SSRF protections, rate limiting, auth/admin boundaries, expired sessions, scheduler child-task draining, error sanitization, and related regressions. These are automated tests, not a penetration test.

### Frontend

- `npm ci --no-audit --no-fund` installed 320 packages.
- Biome lint, `tsc -b`, API type generation/no-drift check, and `npm run build` passed.
- Vitest coverage run: **251 passed / 33 files**; 72.53% statements/lines, 79.44% branches, 60.45% functions.
- The build completed with a non-fatal warning that `EventInvestigation.jsx` is dynamically imported by `App.jsx` but also statically imported by `MapIntelPanel.jsx`. The generated globe chunk was approximately 1,197 KB uncompressed; consider splitting/reviewing it for load performance.

### Browser E2E and accessibility

The corrected Playwright run used an isolated backend/frontend target on port 8001 after the initial port-mismatch run was discarded. Result: **6 passed, 5 failed by timeout** out of 11.

Timed-out scenarios:

1. `login, map loads, alerts view is accessible` — Alerts navigation timed out. A separate focused physical-mouse click reached the Alerts page, so this timeout is **not** a confirmed product defect.
2. `geoint workspace: mouse wheel over the map scrolls the page` — exceeded the test timeout; the error then reported that the page/browser had closed. Cause undetermined.
3. `geoint workspace: clicking an event shows full details with sources` — event-selection click timed out. A separate physical-mouse diagnostic selected an event, but did not verify the full source/details flow.
4. `dock: tabs are reachable and switch panels at desktop and tablet widths` — Intel tab click timed out. In a focused 1366×768 run with an event selected, the event row and Summary tab responded to physical clicks, but a click at the Intel tab's center hit the enclosing dock `<aside>` rather than the tab; `aria-selected` remained false. This is a **reproducible pointer-target interaction issue requiring investigation**, not a generalized failure of all dock tabs.
5. `realtime: live status, notifications, historical hold and return to live` — Return to live click timed out. Root cause was not established.

An axe-core scan of the default map and selected-event states found **zero automated violations** for the configured WCAG 2.0/2.1/2.2 A/AA tags. Axe returned incomplete/manual-review items for `aria-prohibited-attr` and `color-contrast`; this is a focused two-state scan, not a full accessibility sign-off.

### Dependency audit

`npm audit --omit=dev --audit-level=low --json` exited **1** and reported **3 high, 0 critical** package findings. Resolved packages and advisory ranges:

- `follow-redirects@1.16.0` (transitive via Axios), affected through `1.16.1`.
- `source-map-js@1.2.1` (via PostCSS/Vite), affected below `1.2.2`.
- `vite@7.3.6` (directly declared under `dependencies`), affected through `7.3.6`.

npm reported a fix available for each. The audit's `--omit=dev` classification includes Vite because of how it is declared in this package; whether these findings are reachable in a deployed, built frontend was **not** assessed. No dependency changes were made. Review applicability, update the lockfile, and rerun the audit/tests or document an explicit risk acceptance before release.

### Deployment and GitHub CI evidence

- `docker-compose.yml` parsed as YAML with `backend` and `frontend` services. Static Dockerfile checks confirmed the Python slim base, non-root `app` user, `/app/data` volume, healthcheck, and `0.0.0.0` bind.
- `docker` and `docker compose` were not installed. Compose schema validation, image build, and container startup therefore remain **untested**. The checked Compose frontend command runs Vite's development server (`npm run dev`), so it is not evidence of a production frontend deployment.
- PR #69, #70, and #71 head workflows reported successful backend, frontend, and E2E jobs. See [#69 run 46871679627](https://github.com/Rash499/global_event_intelligence/actions/runs/46871679627), [#70 run 46871596842](https://github.com/Rash499/global_event_intelligence/actions/runs/46871596842), and [#71 run 46869954202](https://github.com/Rash499/global_event_intelligence/actions/runs/46869954202). These are PR-head checks, not proof of a successful run on the final merge SHA.
- The push workflow for merge SHA `769c70f00df8f6bd183c7943c3393b69f9143d3c` (run [46934263119](https://github.com/Rash499/global_event_intelligence/actions/runs/46934263119)) was **cancelled**; all three jobs (backend, frontend, E2E) were cancelled before steps ran.

## Release-readiness recommendation

Do not record a blanket QA sign-off yet. Before release, I recommend:

1. Investigate and correct the Intel-tab hit target, then rerun the five timed-out browser scenarios and the full E2E suite.
2. Review/remediate or formally accept the three high npm audit findings, then rerun `npm audit`, frontend tests, and the production build.
3. Obtain a successful CI run against the final merged source (the merge-SHA run currently shows cancelled).
4. If Docker is a deployment path, validate Compose with Docker and build/start the services; separately smoke-test the actual production serving configuration.

## Limitations

This run did not exercise live third-party provider APIs, real credentials, Ollama/LLM services, production database data, Docker containers, or Safari/Firefox/physical mobile devices. E2E coverage was Chromium in the sandbox, and axe checks covered only the map and selected-event states. The older pre-merge QA results are historical and are not counted as post-merge passes here.
