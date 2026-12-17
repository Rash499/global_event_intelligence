# Release Readiness Assessment

## Current remediation status — 2026-12-07

This block supersedes the historical snapshot below for the current source. Audited application commit: `b76566c` (active branch); `origin/master` was `fc5aeca` at inspection. The test runner's displayed clock/run IDs were dated 2026-12-15, later than this session date; see the linked evaluation record for exact run IDs and dataset hashes.

**Disposition: no production sign-off.** The candidate makes measurable development-set improvements. Confidence calibration remains unvalidated: the evidence-strength index is not a forecast probability, so ECE/Brier are descriptive score-vs-outcome metrics, not calibration sign-off. The CI Brier gate is only a non-regression proxy. No labels or measured baseline metrics were changed. The independent-sample study requirements are in [CONFIDENCE_CALIBRATION_STUDY.md](CONFIDENCE_CALIBRATION_STUDY.md); current evaluation evidence is in [INTELLIGENCE_EVALUATION_REPORT.md](INTELLIGENCE_EVALUATION_REPORT.md).

| Validation | Result on candidate `b76566c` | Limitation |
|---|---|---|
| Backend suite | 554 passed on merged PR #160; follow-up calibration-tool tests run separately | The CI Brier metric is only a non-regression proxy, not calibration sign-off. Dev ECE remains 0.3367; see the calibration study for the unresolved construct/sample requirements. |
| Frontend suite | 375 passed across 53 files | Vitest reports the expected mocked `Error: down` from an existing error/retry test; suite exit code 0. |
| Frontend typecheck + production build | PASS; 578 modules transformed | Existing Vite raw chunk-size warning remains for the lazy Globe bundle. |
| Empty-state markup tests | PASS, including block children/action button and historical no-results state | No browser-based visual regression screenshot was run. |
| Dev intelligence evaluation | 40/42 overall; see detailed report | Confidence calibration gate fails; two case mismatches remain. |
| Holdout evaluation | 4/8 overall; aggregate metrics unchanged from pre-change run | Eight examples and one negative duplicate pair are too small for quality sign-off. |
| Deployment validation | CI/runbook evidence only | Host TLS, remote backup destination/restore, monitoring, rollback and actual staging remain environment-dependent and unverified. |

All sections below are a historical assessment from an earlier baseline. Their test counts, advisories, deployment statements, and gate statuses do not represent the current repository state; consult current security/deployment reports and the current remediation status above.

## Decision

**No production release sign-off. Staging is not ready until dependency, information-disclosure, evaluation, and deployment gates are addressed or explicitly risk-accepted.** The active branch's code-level tests and exact-HEAD CI are green, but green tests do not resolve security advisories, absolute intelligence-quality misses, local E2E limitations, or missing production deployment validation.

## Readiness by target

| Target | Decision | Conditions / evidence |
|---|---|---|
| Local development | **Conditional pass** | 371 backend tests, 237 frontend tests, lint, type generation, and build pass. Use isolated SQLite; current branch source has no changes from this audit. Keep audits/findings visible. |
| Controlled demo | **Conditional** | Suitable for synthetic/demo data with human review. Exact-HEAD CI E2E passed; local browser run was blocked. Do not represent data/intelligence as independently validated or rely on it for consequential decisions. |
| Staging | **Not ready** | Triage the 3 high production-classified npm findings and runtime Starlette advisories; address/redact public `/api/system/status`; validate production-like container/static serving, healthchecks, secrets, and browser flows. |
| Production | **No-go** | Dependency advisories remain; status/config disclosure is confirmed; no container build/runtime, backup-restore, production observability, scaling, or sustained-load validation; intelligence holdout is 4/8 and dev 16/24. |

## Release gates

### P0 — security and release exposure

1. Resolve or formally risk-accept npm audit findings. `npm audit --omit=dev` reports 3 high findings (`vite`, `follow-redirects`, `source-map-js`) and the full tree adds 3 critical development/test findings. Re-run audit, frontend tests, and build after any dependency decision.
2. Review the pinned FastAPI/Starlette compatibility pair: active Starlette 0.47.3 has six pip-audit advisory IDs. Determine applicability for the actual deployment and move to a compatible patched set when authorized; rerun backend tests/audit.
3. Restrict or redact `GET /api/system/status` and decide whether `/openapi.json`/docs should be exposed in production. Add authorization and response-content regression tests.

### P1 — product quality and deployment

4. Agree on acceptance criteria for event classification, deduplication, geography, importance, and confidence. Review the unreviewed dev label; investigate reviewed misses without tuning the baseline to hide them. Add a larger reviewed holdout and require human review for consequential decisions until criteria are met.
5. Define a production serving path. Current Compose starts Vite's development server with `npm install`; backend image has no explicit non-root user or healthcheck. Build/validate the actual deployment artifact, drop privileges, configure health/ready probes, TLS/reverse proxy, backups/restore, logs, and secrets management.
6. Run the complete Playwright suite in a browser-capable environment. The exact-HEAD CI E2E job passed, but the local attempt could not load Chromium due missing `libnspr4.so`.

### P2 — test depth and maintainability

7. Raise backend coverage from 73.69% branch-aware toward the 80% overall / 90% core targets; frontend configured line coverage from 72.92% toward 75%, with explicit critical workflow coverage >=85%. Target untested workspace screens and weather/provider/API branches.
8. Review high-CC functions, two deferred import cycles, and the `EventInvestigation.jsx` chunk warning as follow-up maintainability/performance work.
9. Validate scheduler/rate-limit assumptions before multi-worker deployment; current behavior is process-local and SQLite-only.

## Positive release evidence

- GitHub Actions run [46940774965](https://github.com/Rash499/global_event_intelligence/actions/runs/46940774965) succeeded on exact HEAD `c7af159b092f31694ce5f84ba7ca1c6205433dd5` for backend, frontend, and E2E smoke/accessibility.
- Local backend and frontend unit suites, Ruff/Biome, TypeScript production build, API type generation (successful rerun/no drift), and isolated API/database smoke passed.
- No production database was used, no live provider credential/service was called, and no application/dependency/release workflow was changed.

## Release artifact and audit limitations

Docker and Docker Compose were not installed, so no image, Compose schema, or container startup was tested. No production reverse proxy, TLS, stateful deployment, external monitoring, restore drill, or long-run provider ingest was verified. Exact-HEAD CI timestamps and runner timestamps appear later than the Arena session date; see [Test Strategy](QA-TEST-STRATEGY.md). Prior results on archived `master` SHA `a4beae65ddb5bcda84fba4d031594541a04c6635` are historical and not part of this readiness decision.
