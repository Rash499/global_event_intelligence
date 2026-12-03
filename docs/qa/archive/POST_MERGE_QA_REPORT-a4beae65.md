> Historical archive: this report covers master SHA `a4beae65ddb5bcda84fba4d031594541a04c6635` (PR #76), not the current `dc11ca43ae71dfcf13aee8d9f291759ec974b9ce` audit. Retained for historical context; use `POST_MERGE_QA_REPORT.md` for the current baseline.

# Post-merge QA report

**Verdict: conditional pass for automated code gates; not an unconditional release sign-off.** The latest merged source passes the full backend and frontend test/build gates, and GitHub CI passes all three jobs on the exact merge SHA. The local Chromium E2E rerun is inconclusive: 5 of 11 tests passed and 6 timed out, while the sandbox browser is Chromium 158 although this Playwright install expects Chromium 159. One dock-tab pointer-target symptom remains a candidate UI issue; the individual timeout causes are not established. The production dependency audit still reports three high-severity advisories, and Docker runtime validation was not available.

## Target and scope

- **Source tested:** fetched `master` at `a4beae65ddb5bcda84fba4d031594541a04c6635` (merge of PR #76).
- The source includes the changes from PR #72 (EntitiesView selection crash fix), PRs #74–#75 (smaller/capped event and weather rings), and PR #76 (evaluation Phase 1, expanded golden dataset, tag metrics, and Papua New Guinea geolocation). PR #73's earlier QA report is also in this master history.
- **Session branch:** `arena/7f336f59-global-event-intelligence`, HEAD `c7af159b092f31694ce5f84ba7ca1c6205433dd5` before this QA report update. Tests ran from a temporary archive of the fetched merge commit, not from the older branch checkout. Only the report in this branch is being updated; no application or dependency fixes were made.
- Test data and auth used an isolated SQLite database and synthetic accounts. No real provider credentials, production data, or live provider services were used.

## Results at a glance

| Area | Result | Evidence |
|---|---|---|
| Backend | **PASS** | 393 tests passed; 77.92% total coverage (70% minimum). Ruff and `pip check` passed. |
| Frontend | **PASS** | 256 tests across 35 files; lint, TypeScript, generated API type check, and production build passed. |
| API/auth/evaluation smoke | **PASS** | Health, providers, events, system status, OpenAPI, CORS, auth/session revocation, and an admin evaluation API flow passed against a disposable database. |
| Evaluation quality | **BASELINE PASS; GAPS VISIBLE** | 42-case dev evaluation completed without processing errors and did not regress against the stored baseline; 16 cases were scored as quality misses. |
| Local browser E2E | **INCONCLUSIVE** | 5 passed, 6 timed out. Chromium version mismatch and several timeouts despite visible DOM state limit conclusions; see details below. |
| GitHub CI | **PASS** | Backend, frontend, and E2E smoke/accessibility jobs all succeeded on the exact merge SHA. |
| Dependency audit | **REVIEW REQUIRED** | 3 high, 0 critical findings in the production dependency audit; fixes are reported available. |
| Deployment | **PARTIAL** | Compose YAML and Dockerfile were statically checked; Docker/Compose runtime, image build, and container startup could not be tested. |

## Backend and current changes

- Full run: `pytest -q -rf --cov=app --cov-report=term --cov-report=xml --cov-fail-under=70` → **393 passed**, **77.92% total coverage**.
- `ruff check app tests scripts` passed. `pip check` reported no broken requirements.
- The focused evaluation file, `pytest -q -rf tests/test_evaluation.py`, passed **14/14**. It exercises dev/holdout dataset loading, deterministic evaluation, per-tag outcomes, the baseline regression gate, evaluation API persistence/export, and related cases.
- A fresh in-process API smoke on the merged source returned 200 from `/api/health`, `/api/providers`, `/api/events`, `/api/system/status`, and development `/openapi.json`; health returned `ok`; the configured CORS preflight passed. Synthetic registration and `/api/auth/me` passed, unauthenticated and non-admin evaluation attempts were rejected (401/403), logout revoked the session, and the admin evaluation run/list/detail/failures/CSV-export flow passed.
- The evaluation dataset endpoint returned `golden_dev` **1.1.0**: **42 cases, 41 reviewed, 1 unreviewed, 10 duplicate pairs, 5 source scenarios**. The admin run processed all 42 cases with **0 processing errors** and returned per-tag metrics. It scored **26 cases passed / 16 quality misses**; the stored-baseline comparison reported **no regression**. These 16 are model/pipeline-vs-golden-label quality misses, not failing pytest tests. Current notable quality gaps include deduplication recall **0.20** (precision 1.00) and multilingual performance **0/2**; geography country accuracy was **0.8529**. Review the one unreviewed case before treating this dataset as fully human-approved.
- The merged changes' targeted frontend regression tests also passed in the full Vitest run: `EntitiesView.test.jsx` (2 tests) and `useEventRings.test.jsx` (3 tests). The 42-case evaluation and existing baseline test cover the geolocation and evaluation changes.

## Frontend

- `npm ci --no-audit --no-fund` installed 320 packages. It emitted a non-blocking deprecation warning for `glob@10.5.0`.
- API type generation used **71 OpenAPI paths**; comparing the generated file before and after found no drift.
- Biome lint and `tsc -b` passed.
- `npx vitest run --coverage` → **256 passed across 35 files**; 74.58% statements/lines, 79.14% branches, and 61.73% functions. All configured coverage thresholds passed.
- `npm run build` passed. Vite repeated the non-fatal warning that `EventInvestigation.jsx` is dynamically imported by `App.jsx` and statically imported by `MapIntelPanel.jsx`. The generated globe chunk was approximately **1,197 KB uncompressed / 359.65 KB gzip**; consider a performance follow-up.

## Browser E2E and accessibility

The full local Playwright run used the merged source with isolated temporary ports (backend 8001, frontend 5174) because 8000/5173 were already occupied. Result: **5 passed, 6 timed out** out of 11.

Local browser/runtime evidence:

- Playwright 1.65.1's install metadata expects **Chrome for Testing 159.0.8154.6**; the sandbox's installed Chromium and headless shell both report **158.0.8127.0**. The browser launches only with the sandbox's extra library path. This is a test-environment mismatch, not proof that all failures are product defects.
- Alerts navigation timed out even though the DOM snapshot contained the Alerts button. A prior focused physical-mouse diagnostic on this code path reached the Alerts page; the navigation timeout is therefore not a confirmed product defect.
- The map-wheel test ran to its 150-second limit and then reported that the page/browser had closed. Root cause was not established.
- The full event-details test timed out locating a `.ws-view-list` button even though its final DOM snapshot contained seeded event rows. The mobile bottom-sheet flow also timed out; its snapshot showed event rows and a selected-event state. Neither is classified as a confirmed product defect from this run.
- The dock-tab test resolved the Intel tab as visible, enabled, and stable, but its click timed out. A focused pointer hit-test on the prior post-merge source found the Intel tab's center point resolving to the enclosing dock `<aside>` rather than the tab. This remains a **candidate pointer-target interaction issue** to verify on the supported Chromium build; it is not a generalized failure of all dock keyboard navigation.
- In the realtime test, the Historical button was resolved as visible/stable but its click timed out. Cause remains unconfirmed.

The exact merge SHA's GitHub **E2E smoke and accessibility** job passed. The local first smoke scenario timed out before reaching its Axe scan, so this run does not claim a new local full-page Axe pass. Treat the successful CI job as CI evidence, not as a substitute for the incomplete local browser rerun.

## Evaluation quality, audit, and deployment review

### Dependency audit

`npm audit --omit=dev --audit-level=low --json` exited **1** with **3 high, 0 critical** findings:

- `follow-redirects@1.16.0` (transitive via Axios; affected through 1.16.1).
- `source-map-js@1.2.1` (transitive via PostCSS/Vite; affected below 1.2.2).
- `vite@7.3.6` (directly declared; affected through 7.3.6).

npm reported fixes available. No lockfile/dependency changes were made. The audit's `--omit=dev` result includes Vite because of its current package classification; runtime reachability in a production deployment was not assessed. Review/remediate or formally accept these findings before release. The Compose frontend starts Vite's **development server**, not a production static-serving configuration.

### Deployment configuration

- `docker-compose.yml` parsed as YAML and defines `backend` and `frontend` services. Static Dockerfile checks passed for the Python slim base, non-root `app` user, `/app/data` volume, healthcheck, and `0.0.0.0` bind.
- Docker and Docker Compose were not installed, so Compose schema validation, image build, and container startup remain untested. Do not count static YAML parsing as deployment validation.

### GitHub checks

The push workflow on the exact merge SHA [run 47058506019](https://github.com/Rash499/global_event_intelligence/actions/runs/47058506019) succeeded for **Backend tests**, **Frontend checks**, and **E2E smoke and accessibility**. The merged PR head workflows also passed all three checks: [PR #72 run 46937747015](https://github.com/Rash499/global_event_intelligence/actions/runs/46937747015), [PR #74 run 46948365758](https://github.com/Rash499/global_event_intelligence/actions/runs/46948365758), [PR #75 run 47049170689](https://github.com/Rash499/global_event_intelligence/actions/runs/47049170689), and [PR #76 run 47056995203](https://github.com/Rash499/global_event_intelligence/actions/runs/47056995203). These are distinguished from the independent tests rerun in this sandbox.

## Release-readiness recommendation

The code-level unit, lint, typecheck, build, and exact-merge CI gates are green. Keep release approval **conditional** until the following are resolved or explicitly accepted:

1. Review/remediate or formally accept the three high npm audit findings; rerun the audit and frontend build/tests after any dependency changes.
2. Rerun the complete E2E suite on the supported Chromium 159 build. Investigate the Intel-tab pointer hit target if it reproduces there; do not treat the sandbox's other timeouts as confirmed product defects without reproduction.
3. If Docker Compose is a deployment path, validate the Compose schema, build/start the containers, and smoke-test the actual production serving setup in an environment with Docker.
4. Review the unreviewed golden case and keep the known evaluation gaps (notably multilingual and deduplication recall) visible in product-quality decisions.

## Limitations

No live third-party provider calls, real credentials, Ollama/LLM service, production database, Docker container, Safari/Firefox, or physical mobile device was exercised. Browser interaction coverage was local Chromium 158 in the sandbox plus successful GitHub CI; the full local E2E rerun remains inconclusive. The temporary Playwright port adjustment affected only the QA archive, not project source/configuration.
