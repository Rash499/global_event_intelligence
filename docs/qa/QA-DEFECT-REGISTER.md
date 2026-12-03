# QA Defect and Risk Register

**Scope:** active branch `arena/7f336f59-global-event-intelligence`, HEAD `c7af159b092f31694ce5f84ba7ca1c6205433dd5`. Entries distinguish confirmed product findings from dependency advisories, quality risks, maintainability observations, and environment blockers. A scanner alert is not automatically a confirmed exploit. No fixes were applied during this initial audit.

## Summary

| ID | Severity / type | Status | Finding |
|---|---|---|---|
| SEC-001 | High release risk; npm audit | Open | Three high advisories in the `--omit=dev` dependency tree; three additional critical findings in development/test dependencies. |
| SEC-002 | Unclassified runtime dependency risk | Open | Starlette 0.47.3 has six distinct pip-audit advisory IDs; pytest 8.4.2 has one test-dependency advisory. |
| SEC-003 | Medium, confirmed security disclosure | Open | Unauthenticated production `/api/system/status` exposes DB path and operational/security configuration; OpenAPI also responds publicly. |
| INT-001 | High for unattended intelligence use | Open quality risk | Dev evaluation 16/24 and holdout 4/8 cases passed; absolute quality gaps are material. |
| REL-001 | High production-release blocker if Compose is production target | Open configuration gap | Compose starts Vite's dev server; backend image runs as default root and lacks an explicit healthcheck. |
| COV-001 | Medium QA gap | Open | Backend/frontend requested coverage goals were not met; several screens and backend paths are at or near zero. |
| E2E-001 | Validation blocker, not product defect | Environment-blocked | Local Playwright could not launch Chromium due missing `libnspr4.so`; no UI assertion ran. Exact-HEAD CI E2E job passed. |
| MAINT-001 | Low/medium maintainability | Open observation | Two deferred import cycles and high-complexity/low-MI modules merit follow-up. |
| SEC-004 | Medium design observation | Open review | Frontend stores bearer token in localStorage; no XSS was demonstrated. |
| SCAN-001 | Informational / triage | Partly triaged | Bandit 59 findings include a likely false-positive MD5 and 46 B608 SQL-construction warnings not all manually reviewed. |

## SEC-001 — npm dependency advisories

- **Severity:** High release risk for the production-classified tree. Full-tree audit also marks three critical findings in test/development dependencies; this does not mean three critical deployed-runtime flaws.
- **Status:** Open; no dependency versions changed.
- **Reproduction:** In `frontend`, run `npm audit --omit=dev --audit-level=low --json` (exit 1, 3 high, 0 critical) and `npm audit --json` (exit 1, 3 critical, 3 high, 5 moderate).
- **Actual:** Production-classified affected versions are `vite@7.3.6`, `follow-redirects@1.16.0`, `source-map-js@1.2.1`; npm reports fixes available. Full-tree critical entries include `vitest@3.2.7`, `tinypool@1.1.1`, and `cross-spawn@7.0.6`, all marked development dependencies in the lockfile.
- **Expected:** Release dependency tree has no untriaged high/critical advisories, or has documented risk acceptance and reachability analysis.
- **Root cause:** Current manifest/lockfile resolves to versions inside npm advisory ranges. Vite is declared in `dependencies`; other affected packages are transitive. Exact exploit reachability for a future deployment was not established.
- **Recommendation:** Review patched compatible versions and dependency classification; update only with authorization, then run full audit, Vitest, typecheck, and production build. Record any accepted risk and deployed package inventory.
- **Regression test:** CI dependency audit for production tree and policy for test dependencies; verify deployed image/package contents.

## SEC-002 — Python Starlette/pytest advisories

- **Severity:** No severity was emitted by pip-audit; **high triage priority for runtime Starlette**, lower for test-only pytest until impact is reviewed.
- **Status:** Open; applicability and compatible remediation not established.
- **Reproduction:** From `backend`, `/tmp/gei-qa-tools/bin/pip-audit -r requirements.txt --vulnerability-service pypi -f json` exits 1 with 14 rows across `starlette==0.47.3` and `pytest==8.4.2`. There are seven distinct IDs: `PYSEC-2026-1942`, `PYSEC-2026-161`, `PYSEC-2026-2281`, `PYSEC-2026-2280`, `PYSEC-2026-249`, `PYSEC-2026-248`, and `PYSEC-2026-1845` (pytest).
- **Actual:** Installed FastAPI is 0.116.1 and Starlette 0.47.3; pytest is 8.4.2. Advisory metadata reports fixes from Starlette 0.49.1 onward/other later versions and pytest 9.0.3, but framework compatibility must be resolved.
- **Expected:** Runtime and test dependency pairs are patched or formally risk-accepted after feature-specific impact analysis.
- **Root cause:** Pinned direct requirements and transitive framework resolution leave vulnerable versions in the active environment; transitive dependencies are not separately locked in `requirements.txt`.
- **Recommendation:** Assess each advisory against actual route/middleware feature use, then plan a compatible FastAPI/Starlette upgrade and test. Do not force an incompatible transitive pin.
- **Regression test:** Run pip-audit in CI and backend tests against the chosen compatible set.

## SEC-003 — unauthenticated system-status information disclosure

- **Severity:** Medium.
- **Status:** Confirmed and open.
- **Reproduction:** With a temporary SQLite DB, `ENVIRONMENT=production`, and no Authorization header, `GET /api/system/status` returned 200. The response contained `database.path`, integrity/migration/size state, `security.cors_origins`, demo/SSRF settings, scheduler/AI state, and retention configuration. `/openapi.json` also returned 200. No credential/token was observed in the response.
- **Expected:** Public health exposes only minimal liveness, or detailed operational/configuration information requires an authorized operator role and sensitive paths/settings are redacted.
- **Actual:** `system_status()` has no auth dependency and serializes operational configuration, including the absolute DB path, even in production mode.
- **Root cause:** The route directly constructs and returns these fields without authorization/redaction; production config does not disable the route or OpenAPI.
- **Recommendation:** Restrict detailed status to admin/operator, redact paths/configuration, retain a minimal health endpoint, and decide production docs policy.
- **Regression-test need:** Yes. Assert anonymous users cannot obtain details (401/403 or a safe redacted response); assert intended admin behavior and production OpenAPI policy.

## INT-001 — absolute intelligence evaluation quality

- **Severity:** High if product decisions are automated or consequential; quality-risk classification, not a confirmed code security issue.
- **Status:** Open; root cause not established.
- **Reproduction:** `ENVIRONMENT=test ... python scripts/run_evaluation.py --dataset dev --json /tmp/gei-active-eval-dev.json --compare-baseline` and the corresponding `--dataset holdout` command.
- **Actual:** Dev 16/24 passed, 8 failed, 0 processing errors; holdout 4/8 passed, 4 failed, 0 errors. Dev accuracy 0.8333 / macro-F1 0.6718; holdout accuracy 0.625 / macro-F1 0.4545. Dev baseline delta was zero. Dev includes one unreviewed case.
- **Expected:** Product owner defines acceptable absolute error for categories, location, deduplication, importance, and confidence before relying on outputs. Baseline non-regression alone is insufficient.
- **Root cause:** Not established. Observed misses span classification, geography, deduplication/clustering, and importance; the small dataset and one unreviewed label limit diagnosis. These are observations, not root-cause claims.
- **Recommendation:** Adjudicate labels, preserve holdout integrity, inspect errors, set use-case-specific acceptance thresholds, and require human review until quality is acceptable.
- **Regression-test need:** Yes—expand reviewed cases and track per-tag/overall metrics without changing labels to force a pass.

## REL-001 — current container configuration is development-oriented

- **Severity:** High release blocker only if this Compose stack is intended for staging/production; acceptable as a local-development setup.
- **Status:** Open, deployment intent not confirmed.
- **Reproduction:** Inspect `docker-compose.yml` and `backend/Dockerfile`; `docker` and `docker compose` are unavailable, so there is no runtime reproduction.
- **Actual:** Frontend command runs `npm install && npm run dev -- --host 0.0.0.0`; backend image has no explicit `USER` or `HEALTHCHECK` and defaults to the base image user. Compose has no backend healthcheck. No production static-serving/reverse-proxy path was validated.
- **Expected:** Production artifact should be immutable/reproducible, run with least privilege, expose health/readiness checks, and serve built frontend assets via a production server.
- **Root cause:** Compose and Dockerfile are configured for development and omit production hardening.
- **Recommendation:** If production deployment uses containers, create/validate a production profile/image, use non-root, healthcheck, production frontend serving, TLS/reverse proxy, secrets, and backup/monitoring policy.
- **Regression-test need:** Yes for the intended deployment: Compose/schema validation, image build, startup/health, and smoke against the release artifact.

## COV-001 — coverage goals not met

- **Severity:** Medium QA risk; not a demonstrated functional defect.
- **Status:** Open.
- **Reproduction:** Backend branch-aware pytest coverage and frontend V8 coverage commands in [Test Inventory](QA-TEST-INVENTORY.md).
- **Actual:** Backend 73.69% branch-aware total (76.77% lines/63.40% branches), below 80%; frontend configured include set 72.92% lines (79.59% branches/60.64% functions), below 75%. Entities, Providers, Reports, System UI have zero measured line coverage; several backend API/weather/provider paths are low.
- **Expected:** Meet the explicit 80%/90% backend core and 75%/85% critical frontend goals with security/data-integrity branch coverage.
- **Root cause:** Missing tests and a limited frontend coverage include set; core workflow aggregate is not configured.
- **Recommendation:** Add focused tests for low/zero areas and define measured critical workflows; increase gates only after actual improvements.
- **Regression-test need:** Yes; add behavior tests and retain coverage collection/threshold reporting. Do not reduce thresholds or omit code to mask gaps.

## E2E-001 — local browser environment blocker (not an app defect)

- **Severity:** Validation blocker; product severity unknown.
- **Status:** Environment-blocked; exact-HEAD CI E2E job passed.
- **Reproduction:** From temporary active-HEAD copy, `npm run test:e2e -- --workers=1 --reporter=list`; all ten cases failed at Chromium launch with `error while loading shared libraries: libnspr4.so: cannot open shared object file`.
- **Expected:** Browser starts and assertions execute.
- **Actual:** Zero UI assertions executed; CI job on exact SHA succeeded.
- **Root cause:** Missing system library in local sandbox/browser runtime.
- **Recommendation:** Rerun in a browser-capable environment; do not modify product code based on this result.
- **Regression-test need:** Rerun existing suite, preserve traces for real assertion failures. No new product regression test is established by this environment failure.

## MAINT-001 — deferred import cycles and complexity hotspots

- **Severity:** Low/medium maintainability observation.
- **Status:** Open follow-up; no import-time failure observed.
- **Reproduction/evidence:** Read-only AST scan of 100 backend modules found `database.db ↔ database.migrations` and `scheduler.runner ↔ api.intelligence`; source inspection confirms the relevant edges are function-local. Radon mean CC 5.48 with three F-grade blocks; `run_evaluation` CC55 and several intelligence/ingestion functions 38–48.
- **Expected:** Clear dependency direction and appropriately decomposed complex routines over time.
- **Actual:** Lazy imports avoid demonstrated startup failure but preserve coupling and make changes harder to reason about.
- **Root cause:** Cross-layer helpers and aggregation logic are placed in modules that call back into each other; Radon results indicate concentrated branch complexity.
- **Recommendation:** Review during planned refactors, not as an unapproved audit edit.
- **Regression-test need:** Preserve current route/migration/scheduler behavior if refactored; no immediate new test is required solely to remove a static cycle.

## SEC-004 — browser bearer token in localStorage

- **Severity:** Medium design risk, no exploit demonstrated.
- **Status:** Open threat-model review.
- **Reproduction/evidence:** Source inspection of `frontend/src/services/authSession.jsx` shows `gei.auth.access_token` stored/read in `window.localStorage`; backend sessions expire after 30 days.
- **Expected:** Credential storage/lifetime aligns with the production XSS and session threat model.
- **Actual:** Any same-origin script execution can read the persisted bearer token. No XSS or token theft was observed.
- **Root cause:** Current SPA session persistence design uses localStorage and Authorization bearer headers.
- **Recommendation:** Assess HttpOnly/Secure/SameSite cookie or short-lived-token options, CSP, and session expiry; avoid changing auth behavior without authorization.
- **Regression-test need:** Yes if storage/session design changes; add expiry, logout, refresh, and CSRF/XSS-related tests as appropriate.

## SCAN-001 — Bandit alerts requiring manual triage

- **Severity:** Informational after partial triage; remaining alerts are unconfirmed.
- **Status:** B324 manually assessed as likely false positive; 46 B608 sites and other low/medium warnings remain to be reviewed.
- **Reproduction:** `/tmp/gei-qa-tools/bin/bandit -q -r app -f json -o /tmp/gei-active-bandit.json` → 59 findings. B324 points to MD5 in signed feature hashing; B105 flags the literal bearer token type; representative B608 queries use parameters, but not all sinks were checked.
- **Expected:** Each warning is manually resolved, suppressed with rationale, or fixed only when it represents real risk.
- **Actual:** No confirmed SQL injection or cryptographic MD5 misuse was established by this audit; scanner results remain open triage work.
- **Root cause:** Generic static patterns do not understand non-cryptographic feature hashing, constant SQL fragments, or the full taint flow.
- **Recommendation:** Review all flagged input-to-query paths and XML parsing contexts. Consider explicit `usedforsecurity=False` for feature hashing only if the project chooses to document that intent.
- **Regression-test need:** Add targeted injection/parser tests if review identifies reachable untrusted input; otherwise document justified suppressions, never blanket-disable Bandit.
