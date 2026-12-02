# Independent QA, Security & Reliability Audit

**Audit date:** 2026-12-01 (UTC)\
**Repository:** `Rash499/global_event_intelligence`\
**Audited revision:** `bfdc4e8f00a138603ed25cd71ae75d5eda4ef68f`\
**Working branch:** `arena/7f336f59-global-event-intelligence` (based on `master` at the audited revision)\
**Audit mode:** Read-only application audit. No application code, dependencies, migrations, or configuration were changed. Test data and reproductions used temporary SQLite databases, mocked provider responses, and synthetic credentials only.

## 1. Executive Summary

The existing automated baseline is green: **371 backend tests passed at 76.94% coverage** and **237 frontend tests passed across 33 files**. Local lint, typecheck, build, Ruff, dependency consistency, and generated API type-drift checks also passed. The three GitHub checks for this revision—Frontend checks, Backend tests, and E2E smoke/accessibility—reported success.

The audit nevertheless reproduced security and reliability problems that the baseline did not catch:

- **P1 — Cross-account access and deletion:** an authenticated second account could read and delete another account’s alert rules and saved searches.
- **P1 — Provider credential disclosure:** a mocked FIRMS authentication failure caused a synthetic map key to appear in logs, persisted collection errors, and the unauthenticated provider-health API.
- **P2 — Scheduler shutdown leak:** provider-job overlap was correctly suppressed, but an in-flight job remained alive after the FastAPI lifespan had shut down; the application awaited only the scheduler loop, not its spawned job.

The alert inbox’s ownership behavior was also exercised. Alerts generated from one account’s rule were visible to, and their status could be changed by, another account; an anonymous caller could also change status. This is **verified behavior**, but the available feature documentation does not state clearly whether inbox rows and status are per-user or intentionally global in the documented single-operator deployment. It is therefore recorded as a **scope-dependent security risk**, not as a confirmed defect.

`npm audit --omit=dev --audit-level=low` exited non-zero with **three high-severity vulnerable packages and no critical findings**. Static-bundle inspection reduced evidence of direct exposure in the shipped browser bundle, but did not establish safety if Vite or Node-side Axios paths are used in a deployment. No dependency updates were made.

## 2. Severity Scale

- **P0 — Blocker:** catastrophic compromise, widespread outage, or irreversible data loss; immediate stop-ship.
- **P1 — High:** confirmed security, privacy, or integrity defect requiring correction before the affected production use case.
- **P2 — Moderate:** material but bounded reliability or functional defect; correct before relying on the affected operational mode.
- **P3 — Low:** limited impact, documentation drift, or non-blocking maintainability concern.
- **P4 — Informational:** enhancement or observation without a demonstrated defect.

No P0 issue was confirmed.

## 3. Environment and Method

- Linux `6.1.158+` x86_64; Python **3.11.2**, pytest **8.4.2**, Ruff **0.14.10**, SQLite **3.40.1**.
- Node **22.22.3**, npm **10.9.8**, Vitest **3.2.7**.
- Baseline used `DEMO_DATA_ENABLED=false`; tests used the repository’s isolated SQLite fixtures. Targeted ownership, alert, and scheduler checks used separate temporary database files. Provider tests used mocked HTTP responses; no live provider or production credential was used.
- The backend import check exposed **81 routes**. The migration runner contained versions **1–14**; the temporary lifecycle database applied all 14.
- Playwright could not run locally because no system or cached browser was available. The GitHub E2E check was inspected separately and was successful; its downloadable job log was unavailable, so this report does not assert an independently verified E2E case count.
- Performance checks ran in the sandbox (approximately 2 CPUs and 4 GB reported memory) against synthetic data. They are local smoke measurements, not production-SLA evidence.

## 4. Feature Coverage

| Area | Audit coverage and evidence | Remaining boundary |
|---|---|---|
| Frontend shell, navigation, map/globe, events, alerts, countries, evaluation, and shared UI | Full Vitest baseline: 237 passing tests across 33 files. A further 3 map-data performance tests passed. GitHub’s E2E smoke/accessibility check passed. | No local browser session; screens and flows outside the automated smoke suite were not manually exercised. |
| API contracts, events, search, statistics, and SQLite persistence | Full backend suite plus API/validation rerun; app import exposed 81 routes. OpenAPI generation produced 71 paths with no diff to `frontend/src/services/generatedApi.ts`. | Not every route received a bespoke manual request; generated types do not prove runtime authorization or semantic correctness. |
| Authentication, sessions, authorization, and rate limiting | Security suite passed (46 tests); isolated two-account checks exercised personal-data endpoints. | No external penetration test, production identity provider, or multi-worker rate-limit test. Confirmed ownership defects are detailed below. |
| Provider registry and ingestion | 16 providers registered. Provider/ingestion-related regression subset passed (57 tests). FIRMS 401 behavior tested with a mocked response and a synthetic key. | No live provider calls, credentials, provider SLA checks, or production feed-quality validation. Some adapters are disabled/unverified by configuration. |
| Intelligence, geography, alerts, anomalies, countries, entities, and historical views | Included in the backend/frontend suites; API subset passed. An isolated evaluator run generated an alert from a user-owned rule and exercised inbox/status behavior. | No independent ground-truth assessment of event classification, risk scores, country coverage, or alert quality. Alert ownership semantics remain ambiguous. |
| Real-time API and frontend client | Backend real-time/performance subset passed (21 tests); frontend client tests are part of the 237-test baseline. | No multi-process or multi-host WebSocket deployment test; the documented hub is in-process. |
| Scheduler, app lifecycle, health, and migrations | Fourteen migrations applied in isolation. An actual FastAPI lifespan check used a blocking mock provider to inspect overlap and shutdown. | No long-duration schedule, process-kill, deploy/restart, or live provider shutdown test. One shutdown defect was reproduced. |
| Reports, evaluation, weather, and internal RAG/indexing | Existing backend and frontend suites cover these areas; RAG chat/query removal is represented in tests. | No external model/Ollama service, live weather dependency, or independent report/evaluation accuracy validation. |
| Watchlists | `watchlists` appears in the SQLite schema and architecture documentation. A repository search found no corresponding CRUD route or workspace navigation/view. | This is recorded as a scope/documentation gap, not a confirmed defect without an explicit acceptance requirement. |

## 5. Executed Test Counts and Validation

### Full-suite baseline

| Command/check | Result |
|---|---|
| Backend: `ENVIRONMENT=development DEMO_DATA_ENABLED=false .venv/bin/python -m pytest -q -rf --cov=app --cov-report=term --cov-report=xml --cov-fail-under=70` | **371 passed**, **76.94%** coverage. |
| Backend: `.venv/bin/ruff check app tests scripts` | Passed. |
| Backend: `pip check` and `from app.main import app` | Passed; no broken requirements; 81 routes imported. |
| Frontend: `npx vitest run --coverage` | **237 passed across 33 files**; statements/lines **72.92%**, branches **79.61%**, functions **60.64%**. |
| Frontend: `npm run lint`, `npm run typecheck`, `npm run build` | Passed. Build emitted a non-fatal chunking warning associated with `EventInvestigation.jsx`. |
| OpenAPI type generation from a temporary archive of the audited revision | **71 paths** generated; no diff to the committed generated API types. |
| `npm audit --omit=dev --audit-level=low` | **Failed with exit 1** because of three high-severity package findings; details in Section 7. |

The baseline represents **608 passing backend/frontend test cases** (371 + 237). Targeted reruns below repeat existing suite tests and are not added to that unique baseline count.

### Targeted reruns and behavioral checks

- Backend `tests/test_security.py`: **46 passed**.
- Backend `tests/test_api.py tests/test_api_validation.py`: **58 passed**.
- Backend provider/ingestion/article-pipeline subset: **57 passed**.
- Backend real-time/performance subset: **21 passed**.
- Frontend `src/components/globe/mapDataPerformance.test.jsx`: **3 passed**.
- The targeted reruns total **185 passing executions** (182 backend + 3 frontend), overlapping the full-suite baseline.
- GitHub checks for commit `bfdc4e8f00a138603ed25cd71ae75d5eda4ef68f`: **Frontend checks — success; Backend tests — success; E2E smoke and accessibility — success**.
- The manual security, alert, scheduler, and performance reproductions below were scripts against temporary SQLite and mocked/synthetic fixtures; they are reported as behavioral checks, not as pytest test counts.

## 6. Confirmed Defects

### SEC-01 — P1: Cross-account read and deletion of alert rules and saved searches

**Affected API/code:**

- `GET /api/alert-rules`, `DELETE /api/alert-rules/{rule_id}` — `backend/app/api/intelligence.py:1185–1228`.
- `GET /api/saved-searches`, `DELETE /api/saved-searches/{search_id}` — `backend/app/api/intelligence.py:1234–1275`.
- Ownership semantics — `docs/features/alerts.md:20–22`; both tables store `user_id` in `backend/app/database/migrations.py`.

**Reproduction:** Against a temporary migrated SQLite database, account A created one rule and one saved search (both `POST` requests returned **201**). Account B, using a separate registered session, requested both list endpoints: each returned **200** and contained A’s row. B then deleted each row: both `DELETE` requests returned **204**; subsequent lists were empty.

**Expected:** A signed-in user’s records should be limited to that owner; explicitly shared anonymous (`user_id = NULL`) records should follow a documented shared policy.\
**Actual:** List queries return all rows and deletes select by row ID without an owner predicate.\
**Impact:** Cross-account disclosure of rule criteria/search terms and unauthorized destructive changes. The behavior contradicts the documented statement that signed-in users’ rules are theirs.\
**Remediation:** Enforce owner/shared-scope predicates consistently in list and delete operations, and add negative two-account tests for both endpoints. No fix was applied during this audit.

### SEC-02 — P1: FIRMS credential disclosed through provider errors and public health API

**Affected path/code:**

- FIRMS places `FIRMS_MAP_KEY` in the request URL: `backend/app/ingestion/providers/structured.py:791–799`.
- Provider exception text is logged and copied into collection errors: `backend/app/ingestion/providers/base.py:272–288`.
- Errors are persisted to collection history and provider state: `backend/app/ingestion/registry.py:148–175, 196–214`.
- Provider health includes stored `last_error` and recent run errors: `backend/app/ingestion/registry.py:246–267`; `GET /api/providers` returns this payload without an authentication dependency: `backend/app/api/intelligence.py:278–296`.

**Reproduction:** With a temporary SQLite database, a synthetic-only FIRMS key, and a mocked HTTP 401 (no external request), the key appeared in the provider warning log, persisted run/provider error data, and the response body from unauthenticated `GET /api/providers`.

**Expected:** Secrets must be removed from exception text before logging, persistence, and API serialization.\
**Actual:** The HTTP exception’s URL contains the key and is surfaced through each of those paths.\
**Impact:** Anyone able to read the public provider endpoint or retained logs can obtain an enabled provider credential. The test used no real key; exposure of any deployment credential was not tested.\
**Remediation:** Redact credential-bearing URL segments/parameters at the provider boundary and defensively sanitize persisted/displayed errors; add tests asserting a synthetic key never appears in logs, database rows, or API output. Rotate any real credential if operational logs show it was previously exposed. No fix was applied.

### REL-01 — P2: In-flight scheduled provider task is not drained or cancelled at application shutdown

**Affected path/code:** `backend/app/scheduler/runner.py:72–116, 119–145` creates provider jobs with fire-and-forget `asyncio.create_task`; `backend/app/main.py:160–169` cancels and awaits the scheduler loop task but does not retain or await its child provider-job tasks.

**Reproduction:** Ran the real FastAPI lifespan with a temporary database, one fixture provider, and a blocking mocked ingestion coroutine. The scheduled job started. A second overlapping `_run_job` call was skipped (ingestion call count remained **1**, confirming the overlap guard works). On lifespan exit, the scheduler task was complete, but the provider-job task remained pending and `qa-scheduler` remained in `_running`; it completed only after the script explicitly released the mock.

**Expected:** Shutdown should have an explicit policy for in-flight jobs and wait for completion or cancel them within a bounded timeout.\
**Actual:** The lifespan finishes while an untracked provider task continues. A real process exit can interrupt it; a still-running event loop can let work continue after readiness is false.\
**Impact:** Scheduled collection may be interrupted or continue beyond the application lifecycle, and shutdown does not provide a reliable completion boundary.\
**Remediation:** Track child tasks and cancel/drain them during lifespan shutdown; test both a cooperative provider and one that exceeds the shutdown timeout. The overlap guard should be retained.

## 7. Security and Performance Findings

### Dependency audit and application exposure assessment

`npm audit --omit=dev --audit-level=low` reported **3 high / 0 critical vulnerable packages**; `fixAvailable` was true for each affected package at audit time.

| Locked package | Dependency path | High-severity advisories | Exposure assessment performed |
|---|---|---|---|
| `follow-redirects@1.16.0` | `axios@1.20.0` → `follow-redirects` | `GHSA-q3jh-wrc6-jgq8`, `GHSA-8r9p-f939-6h3c`, `GHSA-mrwp-f3q8-3g9p` | The advisories concern redirect/header handling in the Node HTTP path. Axios’s Node adapter imports `follow-redirects`; the frontend uses a browser build and the audited production browser assets contained no literal markers for these flagged packages. No vulnerable redirect scenario was reproduced. This lowers evidence of exposure in the shipped browser bundle, but does not prove safety for a Node-side consumer or every deployment artifact. |
| `source-map-js@1.2.1` | `postcss`/Vite; also development tooling | `GHSA-68fv-2mgg-jv7q` | The advisory concerns event-loop denial of service while processing indexed source maps. The generated browser assets contained no literal package markers, and no application endpoint accepting attacker-controlled source maps was found. Build/tooling exposure was not exploit-tested. |
| `vite@7.3.6` | Direct frontend dependency | `GHSA-698v-4r3x-3vcv`, `GHSA-r825-w8mm-5pxw`, `GHSA-587h-7wmj-h5pm`, `GHSA-9jrq-w75r-8gcw`, `GHSA-rq7h-c2jc-7f22` | Vite is declared under `dependencies` and is therefore included by an omit-dev audit. The production command builds static files, but `docker-compose.yml` starts `npm run dev -- --host 0.0.0.0`, publishes port 5173, and bind-mounts `./frontend`; `frontend/vite.config.ts:9–17` also sets `allowedHosts: true`. These server-side advisories are therefore relevant if the Compose development service is reachable by untrusted users. No production frontend server/container config was found, and no exploit was attempted. |

The generated `frontend/dist/assets` files had **zero literal matches** for `follow-redirects`, `source-map-js`, or `launch-editor`; this is a useful bundle check, not a complete software bill of materials or proof that installed tooling is unreachable. The CI workflow installs with `npm ci --no-audit` (`.github/workflows/ci.yml:103–109, 162–165`), and Compose installs with `npm install` before starting Vite, so neither install step enforces an audit gate. The Compose service is a development server; do not expose it to untrusted networks as a production frontend.

### Performance smoke results

A temporary SQLite database with **1,500 synthetic events** was queried five times per endpoint. Every request returned HTTP 200.

| Endpoint | Response size | Min / median / max latency |
|---|---:|---:|
| `GET /api/map/events?days=7&limit=2000` | **796,892 bytes** | **84.65 / 89.66 / 141.51 ms** |
| `GET /api/events?limit=50` | **95,587 bytes** | **24.44 / 25.08 / 28.36 ms** |

These local timings are not an SLA or a concurrent-load result. The map payload size is a reasonable optimization target if users experience slow transfer; compression, real network conditions, concurrency, and larger production data were not measured. Existing backend performance tripwires for 1,500 events and a 5,000-event real-time read model passed, as did the 5,000-point frontend normalization/clustering smoke tests.

## 8. Potential Risks and Non-Blocking Findings

### Alert inbox and status are global in current behavior; ownership contract is unclear

**Observed behavior:** In an isolated database, account A created a signed-in rule. A synthetic recent event matched; `evaluate_all_rules()` created one alert linked to that rule. Account B’s `GET /api/alerts` returned the alert, and B’s `POST /api/alerts/{id}/status` returned **200** and changed the status visible to A. A separate check found an anonymous status update also returned **200**. The API queries do not scope by user, and `alerts` has no `user_id` column (`backend/app/database/migrations.py:502–519`; routes at `backend/app/api/intelligence.py:1114–1182`).

This behavior is confirmed, but `docs/features/alerts.md` describes the single-operator deployment and does not explicitly define whether generated alerts/status are per-user or globally shared. Do not treat this as a confirmed defect until product ownership is specified. Before multi-account use, explicitly choose the contract; if alerts inherit the owning rule’s privacy, scope inbox reads and status transitions and add two-account plus anonymous negative tests. Under that contract this would be a high-severity authorization defect.

### Documentation and scope drift

- Current repository guidance says conversational AI was removed, but `AGENTS.md:102–103`, `README.md:263, 377`, and `docs/architecture/ai-rag-architecture.md:85` still describe `/api/ai/query` and assistant citations. `backend/tests/test_rag.py:873` expects `/api/ai/query` to return 404. This is confirmed documentation drift, not a runtime defect.
- The `watchlists` table and architecture documentation remain, but no CRUD route or workspace navigation/view was found in the repository search. Confirm whether it is planned, intentionally schema-only, or missing from the delivered scope.
- `docs/runbooks/local-development.md:12` says no Docker/Compose setup exists, while `docker-compose.yml` defines a backend and a Vite development frontend. This is confirmed operational documentation drift.
- The real-time hub and scheduler are in-process. Multi-worker or horizontally scaled deployments were not tested; ensure deployment topology matches that constraint.
- Six providers were disabled in the inspected test configuration; `acled`, `ucdp`, and `polymarket` were marked unverified. Registration/configuration is not evidence of current live service availability.

## 9. Coverage Gaps

- No local Playwright browser run; the remote GitHub E2E check passed but its exact test count/log was not independently retrieved.
- No live provider, credentialed provider, external AI model, or real weather-service verification.
- No test against production-like data, copied production database, restore/backup workflow, or migration rollback. Temporary database migrations succeeded.
- No multi-process SQLite contention, multi-worker rate-limit/WebSocket behavior, distributed scheduling, high-concurrency load, soak test, or production network benchmark.
- Automated coverage and green CI do not provide ground-truth validation of intelligence quality, completeness, alert precision, or geographic accuracy.
- Alert inbox/status ownership remains a product/security contract gap, as described above.

## 10. Remediation Priorities

1. **P1 — Fix SEC-01:** enforce account/shared-row ownership for alert-rule and saved-search list/delete operations; add two-account read and delete denial tests.
2. **P1 — Fix SEC-02:** redact provider credentials before log, database, and API surfaces; add synthetic-secret non-disclosure tests across all three surfaces. Review/rotate any real key that may have entered retained logs.
3. **P1 if per-user alerts are intended:** define alert ownership and enforce it for inbox reads and status changes; otherwise document the intentionally global/single-operator behavior and disable multi-tenant assumptions.
4. **P2 — Fix REL-01:** track/cancel/drain scheduler child tasks as part of application shutdown, with a bounded timeout and lifecycle regression tests.
5. **P2 — Dependency hygiene:** update affected packages to patched versions, verify lockfile/build output, and add an npm audit or equivalent dependency-security gate to CI. Do not expose the Compose Vite development service to untrusted users; keep exposure claims tied to the actual deployment mode.
6. **P3 — Close scope/documentation gaps:** remove or update stale chatbot references; clarify watchlist delivery status; document single-process deployment assumptions and establish production performance budgets if required.

No remediation was implemented during this audit.

## 11. Release Recommendation

**NO-GO for production release of this revision to a public or multi-account deployment.** The confirmed P1 cross-account data access/deletion and provider credential disclosure must be corrected and covered by regression tests before release. If the alert inbox is intended to be per-account, resolve that ownership contract and enforce it before multi-user use; if scheduled collection is enabled, close the P2 shutdown lifecycle defect or disable the scheduler until it is addressed.
