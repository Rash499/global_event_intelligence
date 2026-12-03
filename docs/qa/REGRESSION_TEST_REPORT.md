# Regression test report

**Target:** `dc11ca43ae71dfcf13aee8d9f291759ec974b9ce` (exact master snapshot). **Result: PASS for checked-in unit/API regression suites; CONDITIONAL for browser regression because the same-SHA CI accessibility result was intermittent and no local browser was available.** No application or test code was changed.

## Suite results

- Backend full suite: **416/416 passed**, coverage 78.89% (70% gate met).
- Frontend Vitest suite: **287/287 passed**, 41 files; aggregate coverage 85.31% statements/lines, 76% branches, 71.47% functions.
- Focused backend security/foundation/QA regression set: **87/87 passed**.
- API/validation/ingestion/provider-focused set: **128/128 passed** when collected in the order recorded in the command below.
- Exact-SHA GitHub E2E run: attempt 1 **10 passed / 1 failed** on Axe contrast; same-SHA failed-job rerun **11/11 passed**. The no-code-change discrepancy is retained as an open regression signal; it is not converted into a stable pass by the retry.

Evidence: [`evidence/backend-pytest-dc11ca43.log`](evidence/backend-pytest-dc11ca43.txt), [`evidence/frontend-vitest-dc11ca43.log`](evidence/frontend-vitest-dc11ca43.txt), [`evidence/api-ingestion-tests-dc11ca43.log`](evidence/api-ingestion-tests-dc11ca43.txt), and [`evidence/ci-rerun-dc11ca43.json`](evidence/ci-rerun-dc11ca43.json).

## Prior QA findings rechecked on this baseline

| Earlier regression area | Current evidence | Assessment |
|---|---|---|
| Alert rules/saved searches/alerts cross-account ownership | `tests/test_qa_fixes.py` two-account synthetic tests cover visibility, delete and status mutation boundaries; focused suite passes. | Regression covered. |
| Provider credential redaction | `test_qa_fixes.py` synthetic configured/patterned credential cases and API redaction checks; the independent 60-check smoke also found the marker absent. | Regression covered; not a comprehensive secret scan. |
| Scheduler job drain on shutdown | A blocking fake provider is tracked, canceled/drained, and provider lock released by `test_scheduler_jobs_are_tracked_and_drained`; focused suite passes. | Regression covered. |
| False “Feeds OK” and header/search accessible names | `WorkspaceShell.test.jsx` contains `UIX-01`/`UIX-02` regression assertions; test suite passes. | Component-level coverage. |
| Command palette focus containment/Escape | `workspace.test.jsx` exercises Tab containment and Escape from outside focus. | Component-level coverage; no screen-reader or full keyboard audit. |
| Migration object rendering and scheduler-off wording | `SystemView.test.jsx` covers `UIX-06`/`UIX-07`. | Component-level coverage. |
| Whitespace-only registration name | Implementation trims and validates before POST in `AuthLanding.jsx`; no direct whitespace-only regression assertion was found in the current `AuthLanding.test.jsx`. | Source behavior is present; regression coverage is incomplete. |
| Country timeline keyboard access | Source has `tabIndex={0}`, `role="region"` and an accessible label. No direct keyboard assertion was found for this element. | Source-level change only; browser/keyboard verification remains incomplete. |
| Password visibility target size | CSS sets `min-width`/`min-height` to 24px; no target-size assertion was found in current component tests, and CI Axe tags do not include WCAG 2.2 target-size. | Source-level change only; physical/computed target-size verification remains incomplete. |

The historical reports for older commits are retained; these rows describe current source/tests, not a claim that the older audited commit itself passed.

## API workflow and endpoint coverage

The isolated smoke exercised 48 read routes and 60 total checks with synthetic login/session revocation and provider-error secret redaction. Backend tests also cover route validation, paging/filter behavior, CORS preflight, owner-scoped workflows, alerts, saved searches, cases, system status and provider status. This is API/component coverage—not a production browser-to-container end-to-end exercise.

## Test-order defect — QA-ISO-01 (P3)

A combined selection with `tests/test_providers_and_ingestion.py` collected before `tests/test_pipeline_phase2.py` produced **127 passed / 1 failed**. `test_manual_and_scheduled_cannot_overlap_either_direction` assumes module-global `runner._last_run` has no `rss` key; a prior scheduler test leaves one behind. The provider is correctly skipped while already running; the assertion fails on stale unrelated module state.

Controls: the failing test alone **1/1 passed**, `test_pipeline_phase2.py` alone **13/13 passed**, the same six files with `test_pipeline_phase2.py` before provider tests **128/128 passed**, and the full backend suite **416/416 passed**. This is recorded as test isolation/order sensitivity, not a confirmed runtime defect. Reproduction and both logs are in [`evidence/test-order-reproduction-dc11ca43.md`](evidence/test-order-reproduction-dc11ca43.md), [`evidence/api-ingestion-order-repro-dc11ca43.log`](evidence/api-ingestion-order-repro-dc11ca43.txt), and [`evidence/api-ingestion-tests-dc11ca43.log`](evidence/api-ingestion-tests-dc11ca43.txt). No assertion was weakened or changed.

## E2E and responsive regression results

The GitHub Actions run `47133046314` passed backend and frontend jobs. The first Playwright attempt failed only the initial login/map/Alerts smoke at the Axe contrast assertion (14 nodes); the rerun passed all 11 E2E tests, including the responsive/mobile viewport sweeps and desktop/tablet interactions. The E2E run did not validate production deployment, Safari/Firefox, manual screen-reader use, or every workspace route. Local Playwright was blocked because Chromium was absent and download failed with `ECONNRESET`.

## Coverage interpretation and gaps

Aggregate coverage gates passed; they do not imply full route or workflow depth. Python branch coverage was not reported. Frontend coverage is over the configured include set and includes low/zero-coverage modules (including `EventInvestigation.jsx` and `PageFrame.jsx`). Direct browser tests do not exercise every route, empty/error/loading/permission state at multiple sizes, browser storage threat cases, or visual regressions. No test suite was changed or disabled.

## Conclusion

The exact-SHA automated regression suites are green except for a single order-dependent selection and the first intermittent CI accessibility failure. The later same-SHA pass and focused unit tests are positive evidence, but the flake and untested browser/accessibility areas remain explicit conditions. See [`ACCESSIBILITY_AUDIT.md`](ACCESSIBILITY_AUDIT.md) and [`QA_DEFECT_REGISTER.md`](QA_DEFECT_REGISTER.md).