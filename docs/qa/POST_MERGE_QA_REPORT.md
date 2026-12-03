# Independent post-merge QA and release-readiness report

**Overall decision: FAIL for public/production release; CONDITIONAL PASS only for isolated local development or a synthetic-data demo with human review.** This is a commit-specific audit, not an application change. The exact-SHA unit/build gates pass, but there is an anonymously accessible production-configuration endpoint, one CI accessibility run failed before a same-SHA rerun passed, absolute intelligence quality is weak on the small held-out set, the Compose frontend is development-only, and production deployment controls were not validated. These conditions have not been risk-accepted by a release owner.

## Audited target and change boundary

- **Repository:** `Rash499/global_event_intelligence`.
- **Tested baseline:** fetched `origin/master` at `dc11ca43ae71dfcf13aee8d9f291759ec974b9ce` (merge PR #84). `origin/master` was re-fetched and matched this exact SHA.
- **Test checkout:** a temporary `git archive` of that exact commit at `/tmp/gei-qa-master-dc11ca4`. Results below do **not** describe the active worktree's older `2297a71ae872876b2872a74a6f570a48cf8c3af6` HEAD.
- **Work branch:** `arena/7f336f59-global-event-intelligence`. The audit did not change application behavior, dependencies, schemas, migrations, API contracts, performance thresholds, or CI checks. Only QA documentation/evidence is being added to this branch.
- All application tests used disposable SQLite databases and synthetic accounts/data. No production data, real credentials, live provider calls, or live SSRF targets were used.

## Verdict criteria

- **PASS:** required gates pass on the exact target; no unresolved P0/P1 or target-critical P2 findings; required deployment, security, accessibility, and operational checks are verified.
- **CONDITIONAL PASS:** the named, bounded target is acceptable with explicit mitigations/exclusions and accepted P2/P3 risks; untested areas are not represented as passed.
- **FAIL:** a required check fails or remains materially inconsistent, an open finding blocks the intended target, or a required release area is unverified. A green unit-test suite alone is insufficient.

The current tests justify a **conditional local/dev demo only**. They do not clear the production/public-release gates below.

## Results summary

| Audit domain | Result | Commit-specific evidence / qualification |
|---|---|---|
| Repository integrity | **PASS** | `origin/master` exactly matched the audited SHA; test source was an archive of that SHA. Worktree report changes are separate from tested application source. |
| Backend tests and coverage | **PASS** | 416 passed; 78.89% total statement coverage; 70% gate met. One Starlette/httpx TestClient deprecation warning. |
| Frontend tests and coverage | **PASS** | 287 passed across 41 files; 85.31% statements/lines, 76.00% branches, 71.47% functions; configured thresholds met. |
| Static analysis and builds | **PASS** | Ruff, Biome (161 source files), TypeScript, API type no-drift, Python compile/import, `pip check`, and production frontend build passed. |
| API and synthetic auth smoke | **PASS with security finding** | 60/60 checks passed, including 48 read routes, registration/login/logout/revocation, and synthetic secret redaction. This does not cancel the separate anonymous production-status disclosure. |
| Security/authz | **FAIL for public production** | Ownership, admin checks, session expiry/revocation, and redaction regressions pass; anonymous production `GET /api/system/status` returns DB path and operational/security settings (P2, open). Bearer token remains in localStorage (design risk). |
| Migrations/database | **PASS for disposable SQLite only** | Migrations 1–17 apply, re-run idempotently, verify clean; backup/restore, integrity/FK checks, startup/shutdown and small WAL concurrency probes pass. No real historical DB migration or production recovery drill. |
| Scheduler/ingestion | **CONDITIONAL PASS** | Fake-provider, pipeline, lock, scheduler, shutdown and lifecycle tests pass. Live providers/clock-based production scheduling were not run. A targeted test selection exposed a P3 order-dependent test-state leak; the full suite and corrected ordering pass. |
| UI regression tests | **PASS at component/unit level** | Frontend tests include the previous QA UI/ownership/redaction/scheduler regression cases. They do not replace browser and assistive-technology verification. |
| Browser E2E/accessibility | **CONDITIONAL PASS, unstable** | Same-SHA CI attempt 1: 10 passed, 1 failed with 14 serious contrast nodes (4.36:1 vs 4.5:1). Failed-job rerun: 11 passed, no failure annotations. No source change occurred between runs; root cause is unresolved. |
| Responsiveness | **CONDITIONAL PASS** | CI E2E rerun passed its 375×812/390×844 responsive and mobile scenarios plus desktop/tablet checks. No local browser, manual visual review, physical device, Safari, or Firefox. |
| Performance | **CONDITIONAL PASS (local indicative only)** | Synthetic SQLite/TestClient probes at 1.5k, 5k and 10k events plus alerts/situations/evaluation. No SLO, production load, concurrency/ramp, network, or sustained test was defined. |
| Intelligence quality | **FAIL for unattended/consequential use** | Dev: 28/42 cases pass; holdout: 4/8. The deterministic baseline has material classification, deduplication, geography, importance and calibration gaps; non-regression is not an absolute-quality pass. |
| Dependencies | **CONDITIONAL** | Production-classified npm audit: 0 findings. Full npm tree: 2 critical + 5 moderate dev/test findings. `pip-audit` flags pytest 8.4.2; the Dockerfile installs the full requirements file. No dependencies changed. |
| Deployment/CI controls | **FAIL for production sign-off** | Docker/Compose unavailable; no image/container/production serving validation. Compose runs Vite dev server. CI attempt 2 passes all jobs, but branch protection could not be inspected (HTTP 403). |

## Release blockers and required owner decisions

1. **Restrict or redact production `GET /api/system/status`** before a public deployment. Reproduction evidence is in [`evidence/security-production-status-dc11ca43.json`](evidence/security-production-status-dc11ca43.json). Production `/docs` and `/openapi.json` correctly returned 404; the detailed status route did not.
2. **Resolve the intermittent Axe contrast failure without disabling or weakening the rule.** The original same-SHA run measured `#687d8e` on `#09131f` at 4.36:1 for 11px normal text; a rerun passed all 11 E2E tests. Investigate the runtime cascade/animation and make the check deterministic, then repeat the exact browser gate.
3. **Define the intended serving/deployment target and validate it.** The backend image has non-root and healthcheck directives, but Compose's frontend is Vite dev mode. Build/start the actual release artifact and validate health, CORS/origin, TLS/reverse proxy, secrets, and service behavior in a Docker-capable environment.
4. **Get explicit package-risk disposition.** Keep the clean production npm audit separate from the full-tree critical/moderate findings; review pytest's advisory and its inclusion in the backend image. This QA pass made no dependency changes.
5. **Set absolute intelligence acceptance criteria.** Review the unreviewed dev case and adjudicate held-out misses; do not use baseline non-regression as proof of fitness. Keep human review for consequential decisions until a sufficiently large reviewed holdout meets agreed criteria.
6. **Close verification gaps.** Confirm GitHub branch protection/required checks with an authorized read, and run production-style browser/deployment/recovery checks before release.

## Defect priority scale

- **P0 — Blocker:** catastrophic compromise, widespread outage, or irreversible data loss; immediate stop-ship.
- **P1 — High:** confirmed security, privacy, or integrity defect requiring correction before the affected production use case.
- **P2 — Moderate:** material but bounded reliability or functional defect; correct before relying on the affected operational mode.
- **P3 — Low:** limited impact, documentation drift, or non-blocking maintainability/test-isolation concern.

No P0 finding was confirmed. Current open items and reproduction detail are in [`QA_DEFECT_REGISTER.md`](QA_DEFECT_REGISTER.md).

## Linked audit reports and evidence

- [Post-merge test results](POST_MERGE_TEST_RESULTS.md)
- [Security verification](SECURITY_VERIFICATION_REPORT.md)
- [Accessibility audit](ACCESSIBILITY_AUDIT.md)
- [Performance test report](PERFORMANCE_TEST_REPORT.md)
- [Intelligence evaluation](INTELLIGENCE_EVALUATION_REPORT.md)
- [Regression test report](REGRESSION_TEST_REPORT.md)
- [Deployment verification](DEPLOYMENT_VERIFICATION_REPORT.md)
- [Defect register](QA_DEFECT_REGISTER.md)
- [Evidence directory](evidence/): exact-SHA test logs, audit outputs, database probes, performance/evaluation summaries, CI annotations and reproduction records.

The earlier post-merge report for `a4beae65ddb5bcda84fba4d031594541a04c6635` is retained at [`archive/POST_MERGE_QA_REPORT-a4beae65.md`](archive/POST_MERGE_QA_REPORT-a4beae65.md). It is historical and must not be used as evidence for this baseline.