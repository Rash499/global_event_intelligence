# QA defect and verification-gap register

**Audited target:** `Rash499/global_event_intelligence` master SHA `dc11ca43ae71dfcf13aee8d9f291759ec974b9ce` (merge PR #84). Tests ran against an extracted exact-SHA snapshot. No application/dependency change was made. This register supersedes neither the older hyphenated [`QA-DEFECT-REGISTER.md`](QA-DEFECT-REGISTER.md) nor the historical reports; its statuses are specifically for this target.

## Priority definitions

- **P0 — Blocker:** catastrophic compromise, widespread outage, or irreversible data loss; immediate stop-ship.
- **P1 — High:** confirmed security, privacy, or integrity defect requiring correction before the affected production use case.
- **P2 — Moderate:** material but bounded reliability or functional defect; correct before relying on the affected operational mode.
- **P3 — Low:** limited impact, documentation drift, or non-blocking maintainability/test-isolation concern.

**No P0 or P1 finding was confirmed in this audit.** Open P2 items still block the affected public/production or automated-decision targets unless explicitly mitigated and risk-accepted. P2 here does not mean harmless. P3 items are test/repository-control gaps, not observed runtime security exploits.

## Summary

| ID | Priority / type | Status | Finding |
|---|---|---|---|
| SEC-003 | **P2**, security disclosure | **Open / reproduced** | Anonymous production `GET /api/system/status` returns database path and operational/security configuration. |
| A11Y-001 | **P2**, accessibility / flaky gate | **Open / intermittent** | First exact-SHA CI Axe run found 14 serious contrast nodes at 4.36:1; a no-code-change rerun passed 11/11. Root cause remains unverified. |
| SEC-004 | **P2**, auth design risk | **Open / not exploited** | SPA bearer token is stored in localStorage; XSS/token-theft exploit not demonstrated. |
| DEP-001 | **P2**, dependency/supply-chain risk | **Open / needs disposition** | Full npm tree has 2 critical + 5 moderate dev/test advisories; pip-audit flags pytest 8.4.2, and Dockerfile installs the entire requirements file. |
| INT-001 | **P2**, intelligence quality risk | **Open / acceptance criteria absent** | Dev case pass 28/42; reviewed holdout 4/8; absolute quality is not sufficient evidence for automation/consequential use. |
| REL-DEPLOY-01 | **P2**, deployment verification/configuration | **Open / target not validated** | Compose frontend runs Vite dev server; Docker/Compose runtime and production serving artifact were not tested. |
| QA-ISO-01 | **P3**, test-isolation defect | **Reproduced / open** | One backend test depends on prior module-global scheduler state; reordered selection gives one false failure while the isolated/full/correct-order suites pass. |
| CI-CTRL-01 | **P3**, verification gap | **Unverified** | Branch-protection/required-check settings could not be read (GitHub API HTTP 403). |

## SEC-003 — anonymous production system-status disclosure

- **Priority:** P2, moderate bounded operational-information disclosure.
- **Status:** Open; reproduced on this exact baseline.
- **Reproduction:** Run the backend with `ENVIRONMENT=production`, a fresh disposable SQLite DB, `DEMO_DATA_ENABLED=false`, `SCHEDULER_ENABLED=false`, `RAG_INDEX_ON_STARTUP=false`, `OLLAMA_ENABLED=false`, and a synthetic non-wildcard CORS origin. Send anonymous `GET /api/system/status`.
- **Actual:** HTTP 200; JSON contains absolute `database.path`, integrity/migration/size, scheduler/AI details, CORS origins, demo/SSRF flags, retention and version. No Authorization dependency exists on the route. `/docs` and `/openapi.json` both returned 404; `/api/health` returned 200.
- **Expected:** Minimal public liveness only; detailed status authenticated/authorized or safely redacted in production.
- **Impact boundary:** No credential/token was exposed and the test did not demonstrate filesystem access or data theft. Public release should still not disclose internal path/config details without an explicit policy.
- **Evidence:** [`evidence/security-production-status-dc11ca43.json`](evidence/security-production-status-dc11ca43.json).
- **Recommended follow-up (not applied):** Restrict/redact status details and add production anonymous/admin regression tests.

## A11Y-001 — intermittent Alerts contrast failure in CI

- **Priority:** P2, user-facing accessibility defect/gate instability.
- **Status:** Open; one failing and one passing CI attempt on the same source SHA.
- **Reproduction/evidence:** Run 1 of workflow `47133046314`, job `144347667291`: 1 E2E failed / 10 passed. Axe reported 14 `color-contrast` nodes with serious impact. Example 11px normal text `#687d8e` on `#09131f` measured 4.36:1 against 4.5:1. Failed-job rerun, job `144354592478`, passed all 11 E2E tests with no failure annotation; no application code changed between runs.
- **Expected:** Stable Axe results meeting WCAG 2 AA contrast without suppressing the rule.
- **Root cause:** Unknown. Source scan found neither reported literal. The 420ms `.app-page` entrance opacity animation is a plausible timing/compositing explanation because a roughly 0.83 opacity blend matches the reported foreground, but computed styles during the failed scan were not captured.
- **Impact boundary:** Confirmed one CI accessibility failure; not independently reproduced locally because Chromium was unavailable. A second same-SHA pass makes the result intermittent, not cleared.
- **Evidence:** [`evidence/ci-e2e-attempt1-annotations-dc11ca43.json`](evidence/ci-e2e-attempt1-annotations-dc11ca43.json), [`evidence/ci-rerun-dc11ca43.json`](evidence/ci-rerun-dc11ca43.json), [`ACCESSIBILITY_AUDIT.md`](ACCESSIBILITY_AUDIT.md).
- **Recommended follow-up (not applied):** Reproduce with runtime computed-style/animation capture and rerun the unchanged Axe rule at the failed timing and after transition completion. Fix real contrast if confirmed; do not lower threshold or disable tests.

## SEC-004 — localStorage bearer-token storage

- **Priority:** P2 design/threat-model risk.
- **Status:** Open; no XSS or token theft demonstrated.
- **Evidence:** `frontend/src/services/authSession.jsx` reads/writes `gei.auth.access_token` through `window.localStorage`; backend session expiry is 30 days.
- **Actual / expected:** Same-origin script execution can read the token. The chosen persistence/lifetime should match the deployed XSS and session threat model.
- **Recommended follow-up (not applied):** Review CSP, expiry and session storage choices for the intended public deployment; add regression coverage only if a design change is authorized.

## DEP-001 — dev/test dependency advisories and package inclusion

- **Priority:** P2 supply-chain risk; scanner package severities are recorded, not automatically equated with application impact.
- **Status:** Open pending owner review; QA made no dependency changes.
- **Actual:** `npm audit --omit=dev --audit-level=high` reported zero findings. Full `npm audit` reported 7: 2 critical (`vitest`, `tinypool`) and 5 moderate (`@vitest/coverage-v8`, `@vitest/mocker`, `glob`, `minimatch`, `test-exclude`) in the full test/development tree. `pip-audit` reported pytest 8.4.2 against CVE-2025-71176 / GHSA-6w46-j5rx-g56g, with fix 9.0.3 listed.
- **Packaging nuance:** `backend/Dockerfile` runs `pip install -r requirements.txt`, and `backend/requirements.txt` includes test tools. The pytest package is therefore installed in that image unless the packaging changes; image contents/reachability were not tested. No runtime FastAPI/Starlette issue was reported by the pip audit, and `pip check` passed.
- **Recommended follow-up (not applied):** Decide on patched compatible versions and production dependency separation with owner authorization; rerun audits/tests/build. Preserve the production and full-tree audit distinction.
- **Evidence:** raw npm/pip audit JSON under [`evidence/`](evidence/).

## INT-001 — low absolute intelligence quality on small evaluation sets

- **Priority:** P2, quality/use-case risk; release blocker for unattended or consequential decisions.
- **Status:** Open; acceptance thresholds not provided.
- **Actual:** deterministic dev `golden_dev` v1.1.0: 28/42 case outcomes pass, 14 fail, 0 processing errors; accuracy 0.7857, macro-F1 0.582, dedup F1 0.3333 (recall 0.20), clustering pairwise-F1 0.3636, importance MAE 1.5714, ECE 0.1373. Reviewed holdout v1.0: 4/8 case outcomes pass, 4 fail, 0 errors; accuracy 0.625, macro-F1 0.4545, importance MAE 2.25, Spearman −0.1494, ECE 0.3357.
- **Interpretation:** zero dev baseline deltas only show non-regression. Holdout has only eight cases and one negative duplicate pair; no generalization claim is warranted. Two dev cases tagged multilingual have null language metadata.
- **Recommended follow-up (not applied):** Adjudicate the one unreviewed dev label, preserve holdout separation, expand reviewed examples and define absolute acceptance thresholds; require human review until accepted.
- **Evidence:** [`INTELLIGENCE_EVALUATION_REPORT.md`](INTELLIGENCE_EVALUATION_REPORT.md) and [`evidence/intelligence-evaluation-summary-dc11ca43.json`](evidence/intelligence-evaluation-summary-dc11ca43.json).

## REL-DEPLOY-01 — production deployment path not verified

- **Priority:** P2 for a production release; local-development stack may be intended.
- **Status:** Open; actual deployment target not confirmed.
- **Actual:** Compose frontend bind-mounts source and starts Vite dev server with `npm install`; Docker/Compose not installed, so no Compose schema validation, image build or service start was performed. Backend image is statically configured non-root with healthcheck; those directives were not executed.
- **Expected:** Validate the intended production artifact, frontend serving path, health/readiness, secrets, TLS/proxy, persistence and recovery in the target topology.
- **Recommended follow-up (not applied):** Confirm production architecture and perform container/deployment smoke, backup/restore and rollback drill in a Docker-capable environment.
- **Evidence:** [`DEPLOYMENT_VERIFICATION_REPORT.md`](DEPLOYMENT_VERIFICATION_REPORT.md), [`evidence/static-deployment-dc11ca43.txt`](evidence/static-deployment-dc11ca43.txt), [`evidence/database-checks-dc11ca43.txt`](evidence/database-checks-dc11ca43.txt).

## QA-ISO-01 — order-dependent scheduler test

- **Priority:** P3, test reliability/isolation.
- **Status:** Reproduced on a reordered selection; no application behavior defect reproduced.
- **Actual:** `test_manual_and_scheduled_cannot_overlap_either_direction` expects `runner._last_run` to lack `rss`, but an earlier test in `test_providers_and_ingestion.py` can leave that module-global key set. Reordered run: 127 passed / 1 failed; isolated test: 1 passed; `test_pipeline_phase2.py`: 13 passed; correct collection order: 128 passed; full backend suite: 416 passed.
- **Recommended follow-up (not applied):** Reset/snapshot/restore the scheduler global in test setup/teardown without weakening the assertions. This QA audit did not edit tests.
- **Evidence:** [`evidence/test-order-reproduction-dc11ca43.md`](evidence/test-order-reproduction-dc11ca43.md) and associated logs.

## CI-CTRL-01 — branch protection not verified

- **Priority:** P3 verification gap; not a demonstrated branch-configuration defect.
- **Status:** Unverified because `GET /repos/Rash499/global_event_intelligence/branches/master/protection` returned HTTP 403 for the available GitHub integration. Run attempt 2 on the exact SHA passed backend, frontend and E2E jobs, but required-check enforcement cannot be inferred from a passing run.
- **Recommended follow-up:** Recheck with authorized repository settings access; do not report protection as enabled or absent until directly verified.

## Earlier audit findings — status on this SHA

The prior post-merge reports for earlier commits identified cross-account alert-rule/saved-search access, provider-secret disclosure and scheduler child-task shutdown. The current exact-SHA regression tests exercise those paths and passed in the focused suite; they are treated as **not reproduced/currently covered**, not left open as if the old code were still under test. Earlier UI issues have a mix of regression tests and source-only improvements; see [`REGRESSION_TEST_REPORT.md`](REGRESSION_TEST_REPORT.md) for which aspects are directly tested versus only inspected.