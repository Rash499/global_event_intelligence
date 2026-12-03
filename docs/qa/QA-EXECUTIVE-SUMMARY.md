# QA Executive Summary

**Verdict: CONDITIONAL — suitable for local development and a controlled, human-reviewed demo; not ready for staging or production sign-off.**

## Target and provenance

- **Audited checkout:** `arena/7f336f59-global-event-intelligence`, HEAD `c7af159b092f31694ce5f84ba7ca1c6205433dd5` (branch note base: `bfdc4e8f00a138603ed25cd71ae75d5eda4ef68f`).
- **Scope:** current checkout source and lockfiles. Application files were not modified. The pre-existing working-tree change to `docs/qa/POST_MERGE_QA_REPORT.md` was preserved; this audit did not update it.
- **Session date from Arena:** 2026-12-01 UTC. The runner/container printed timestamps on 2026-12-03 and GitHub reported the exact-HEAD CI run created 2026-12-02. This clock/date discrepancy is retained rather than normalized; see [Test Strategy](QA-TEST-STRATEGY.md).
- All database tests, manual API smokes, and benchmarks used disposable SQLite files and synthetic fixtures. No production DB, secrets, live provider APIs, or Ollama service were used.

## Results at a glance

| Area | Active-branch result | Decision |
|---|---|---|
| Backend | **371 passed** in 43.93 s; Ruff and `pip check` passed. | Automated suite green. |
| Frontend | **237 passed / 33 files**; Biome lint and production build passed; API type generation had no drift on a successful rerun. | Automated suite/build green. |
| CI | GitHub Actions run **46940774965** on this exact HEAD succeeded for backend, frontend, and E2E smoke/accessibility jobs. | Positive exact-SHA evidence. |
| Local browser E2E | **10 tests collected; all stopped at browser launch** because `libnspr4.so` is missing. No product assertion ran. | Blocked locally, not a product failure; CI E2E passed. |
| Coverage | Backend: **73.69% branch-aware total**, 76.77% lines, 63.40% branches. Frontend configured coverage set: **72.92% lines/statements**, 79.59% branches, 60.64% functions. | Below the requested 80% backend / 75% frontend overall goals. |
| Performance | With 1,500 synthetic events: map endpoint p95 **152.92 ms**; event page p95 **28.05 ms** sequential / **252.87 ms** at 10 concurrent clients. | Informative local microbenchmark, not an SLA/load test. |
| Intelligence quality | Dev set **16/24 passed**, holdout **4/8 passed**, no processing errors. Dev baseline comparison had zero regressions. | Absolute quality gaps remain; do not rely on unreviewed autonomous decisions. |
| Security | npm audit: **3 high / 0 critical** in `--omit=dev` tree; full tree: 3 critical, 3 high, 5 moderate. pip-audit found advisory rows in Starlette and pytest. One confirmed medium information-disclosure issue was reproduced in production mode. | Open release risks; no dependency or application changes were authorized. |
| Deployment | Docker/Compose unavailable. Current Compose source starts Vite's development server; backend image has no explicit non-root user or healthcheck. | No container or production-deployment validation; production no-go. |

## Highest-priority open findings

1. **High — vulnerable npm dependency tree.** `npm audit --omit=dev` exits 1 with high findings in `vite@7.3.6`, `follow-redirects@1.16.0`, and `source-map-js@1.2.1`. The full tree also reports three critical findings in development/test dependencies. Applicability and reachability are not identical to exploitability, but they must be triaged before a release.
2. **Runtime dependency advisories — Starlette.** The active environment contains `starlette==0.47.3`; pip-audit reports six distinct Starlette advisory IDs, plus a pytest advisory. The scanner does not assign severity in this output; app-specific exploitability has not been established.
3. **Medium confirmed information disclosure.** Unauthenticated `GET /api/system/status` returned 200 in an `ENVIRONMENT=production` smoke and exposed the absolute database path, configured CORS origin, and operational/security settings. `/openapi.json` also returned 200. See [Security Report](QA-SECURITY-REPORT.md) and [Defect Register](QA-DEFECT-REGISTER.md).
4. **High product-quality risk for automated intelligence use.** The deterministic evaluator missed 8 of 24 dev cases and 4 of 8 holdout cases. The dev baseline gate passed because this is the stored baseline, not because the predictions are all correct.
5. **Deployment and test gaps.** Local browser E2E was blocked by a missing shared library; the production/container path could not be built or started. CI passed the E2E smoke/accessibility job on the exact HEAD.

## Readiness by environment

| Target | Readiness | Basis |
|---|---|---|
| Local development | **Conditional pass** | Unit tests, lint, type generation, and frontend build passed. Keep dependency findings visible and use isolated data. |
| Controlled demo | **Conditional** | API smoke and CI E2E pass; use synthetic/demo data and human review. Local browser behavior was not independently verified in this runner. |
| Staging | **Not ready** | Resolve/accept dependency advisories, address or explicitly accept the public status disclosure, validate a production-like deployment, and repeat browser E2E in a complete environment. |
| Production | **Not ready** | Same blockers, plus weak absolute evaluation results for unsupervised intelligence use and no validated production container/serving/operations configuration. |

## Evidence boundaries

This report separates automated tests, scripted manual smoke checks, source/configuration inspection, and blocked checks. Passing unit tests and CI do not prove live provider correctness, production security, model quality, or deployment reliability. See the linked topic reports for exact commands, measured outputs, limitations, and evidence paths.

### Historical archive results — excluded from this verdict

An earlier audit used `/tmp/gei-full-qa-current.ApRNjK`, an archive of older `master` SHA `a4beae65ddb5bcda84fba4d031594541a04c6635`. That archive had 393 backend tests passed, 74.81% branch-aware total coverage (77.92% line / 64.51% branch), and a separate 1,500-event benchmark with map p50 91.65 ms / p95 124.63 ms. These values are **not** active-branch results and are not included in the decision above. The active checkout results are 371 passed and the measurements shown in this report.
