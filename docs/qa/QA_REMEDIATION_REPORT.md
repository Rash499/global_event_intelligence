# QA Remediation Report — Final

**Date:** 2026-12-03 · **Audited baseline:** `master@8a87d28`
(PRs #76–#80 merged) · **Remediation branch:**
`arena/54ac7212-global-event-intelligence`
**Tracker:** `QA_REMEDIATION_TRACKER.md` (23 findings)

## Executive summary
Every historical finding was re-verified against current source —
not assumed. The audit-era P1s (SEC-01 cross-account access, SEC-02
credential disclosure) and the REL-01 scheduler lifecycle defect had
already been remediated in earlier PRs; this pass **proved** that by
executing the pinning suites and strengthened SEC-02 with an
exact-marker health-API test. All eight UIX defects likewise carry
in-code fixes, re-verified here; UIX-06/07 are now pinned by a new
SystemView suite. This remediation itself fixed the three high npm
advisories (production audit now zero, CI-gated), eliminated the
EventInvestigation chunking defect, closed the Providers/Reports/
System component-coverage gap, and corrected the remaining
documentation drift. No P1 remains open.

## Changes made in this remediation
- **Dependencies:** lockfile-only `npm audit fix` (vite 7.3.8,
  follow-redirects 1.16.3, source-map-js 1.3.0); CI audit gate
  (`npm audit --omit=dev --audit-level=high`).
- **Performance:** `ConfidenceExplanation` extracted to its own
  module — build warning gone, EventInvestigation is a lazy
  13.5 kB chunk.
- **Tests (+15):** SystemView (UIX-06/07 ×3), ProvidersView (idle vs
  healthy, failure surfacing, run history, 409 handling), ReportsView
  (generate/export, stored list, failure), ClaimsPanel (empty/refused),
  GraphExplorePanel (empty/retry), Overview (evidence-search error),
  SEC-02 synthetic-marker health-API test. Note: the new suites
  initially pulled branch coverage under the 75% gate; it was
  restored by covering real component states — thresholds unchanged.
- **Docs:** README stale AI rows corrected; AI troubleshooting
  runbook rewritten to the current internal-RAG surface; AGENTS.md
  migration range corrected to 1–17; the six reports in `docs/qa/`.

## Results (all executed, none asserted without running)
- Backend: **415 passed**, Ruff clean, coverage **79%** (gate 70).
- Frontend: **279 passed / 41 files**, coverage statements 83.9 /
  branches 75.1 (gate 75) / functions 66.2 (gate 60), tsc/Biome/build
  clean, API types drift-free.
- Evaluation: **28/42**, zero baseline regressions (was 26/42 at
  audit; multilingual 0/2 → 2/2 from Phase 8).
- `npm audit --omit=dev`: **0 vulnerabilities**.
- Fresh database: migrations 1–17 apply cleanly.
- CI on this branch: Backend ✓ Frontend ✓ E2E+accessibility ✓
  (see PR; E2E is the browser evidence — no local browser exists in
  the sandbox).

## Remaining risks / blocked (explicit)
1. **Starlette advisory** via FastAPI 0.116 pin — patched starlette
   needs a framework upgrade; scheduled separately (documented in
   SECURITY_REMEDIATION_REPORT). Dev-only vitest/tinypool criticals
   likewise await a toolchain major.
2. **Docker/Compose execution** untested (no Docker in sandbox);
   branch protection unverifiable via this token (API 403).
3. **Dedup recall 0.33** is a deliberate precision-first stance;
   semantic matching is future work (INTELLIGENCE_EVALUATION_REPORT).
4. **WCAG 2.2 AA is not claimed**: automated axe (CI) passes;
   contrast/manual assistive-technology review remains open.
5. Single-operator alert-sharing policy is documented; revisit
   before any multi-tenant deployment.

## Release-readiness decision
**CONDITIONAL PASS.** No confirmed P1/P2 product defect remains
open and every mandatory gate that can run in this environment is
green. Conditions: (a) schedule the FastAPI/starlette upgrade;
(b) validate Docker/production serving in a Docker-capable
environment before using that path; (c) confirm required-branch-
protection settings in repo admin; (d) do not expose the Compose
Vite dev service publicly. A plain PASS is not issued because the
Docker path and full WCAG conformance remain unverified.

---

# Follow-up: Current-master QA remediation

**QA report reviewed:** `docs/qa/full-qa-report-28d9165.md`
**QA target:** `28d91651ccf2e4c615be5ab95ae4ee55ec9b0f8d`
**Current origin/master at investigation:** `9ea5ba504695bb41ed7fe83ee178b1718b8668c2`
**Session branch:** `arena/f6f7324b-global-event-intelligence` (Arena-fixed; not switched)
**Status:** Partial remediation. Confirmed landmark defect fixed in source and regression checks added. Pinned-browser execution and runtime performance measurements remain blocked in this environment; old timeout workflows have materially changed since the QA target.

## Summary and evidence

`origin/master` was fetched before implementation. The target QA commit was separately fetched and compared with current master. The latest `origin/master` CI run observed during this work, [48262860783](https://github.com/Rash499/global_event_intelligence/actions/runs/48262860783), completed successfully on `9ea5ba504695bb41ed7fe83ee178b1718b8668c2`. That CI run does not include the local remediation changes in this report.

The current master source confirmed the map landmark bug: `App.jsx` wrapped `MapView` in `PageFrame` (which already renders `<main id="main-content">`), while `MapView` rendered another `<main>` with the same ID. The map view now uses a non-semantic layout `<div>` inside the existing page main. The error-boundary fallback was also changed from `<main>` to a styled `<div>` so a rendering failure inside a page main cannot create a nested main landmark.

The original QA report's three timeout cases are not all current-master interactions:

- The earlier map-wheel test expected page scrolling over the map. Current master is a map-only workspace and tests wheel-based map zoom instead.
- The original `Priority (ranking)` assertion on the map dock was removed with that dock workflow. Current Event Investigation renders an `Operational priority` score card; an assertion for that current user-visible content has been added to the E2E test.
- The historical/live map controls and `Return to live` E2E steps are absent from current master `MapView` and current smoke tests. This remediation does not silently reintroduce a removed workflow. Whether that historical/live map interaction remains a product requirement needs human confirmation; no current Return-to-live interaction was available to reproduce or time.

Local browser execution was unavailable: Playwright 1.65.1's pinned Chromium revision 1255 (`159.0.8154.6`) could not be downloaded from `cdn.playwright.dev` because the connection reset. The first PR CI run exposed a test setup race: the landmark test sent Tab before the authenticated workspace navigation was ready, so the skip link was not focused. The test now waits for the navigation to be visible before checking focus. Fresh PR CI run `48499712261` then passed all 17 E2E tests using the pinned browser. No timeout was changed, no test was skipped, and no assertion was weakened.

## Findings matrix

| Finding | Original QA evidence | Current-master status | Remediation / regression protection | Result and limitations |
|---|---|---|---|---|
| Duplicate/nested main landmark and duplicate `main-content` | QA browser DOM check: two `<main>`, two duplicate target IDs, nested main; skip link targeted the duplicate ID. | **Confirmed in current-master source** before changes. | `MapView` root changed to `<div>` inside `PageFrame` main; `PageFrame` contract comment updated. `ViewErrorBoundary` fallback now uses `<div>`. Added `PageFrame` and error-boundary unit checks, plus an E2E route sweep checking one main, one target, no nesting, valid skip target, keyboard focus, and serious/critical axe violations. | Unit checks pass. The new landmark/keyboard/axe route checks passed in PR CI run `48499712261` on pinned Chromium. Local browser execution remains unavailable. |
| Map wheel timeout | QA report: default-timeout failure while scrolling the page over the map; extended run passed under a browser-version mismatch. | **Superseded by current-master behavior.** Current map-only workspace expects wheel zoom; current tests exercise flat-map and globe zoom. | Existing current wheel assertions retained. No global timeout change. | Current flat-map/globe wheel behavior passed in PR CI run `48499712261`. No map interaction timing captured; root cause of the historical page-scroll timeout is not attributed to current code. |
| Event Investigation priority wait | QA report: waited for old map-dock text `Priority (ranking)` and timed out; diagnostic run passed with longer budget. | **Old assertion/workflow no longer exists.** Current Investigation uses a score card labelled `Operational priority`. | Added a user-visible E2E expectation for `Operational priority` after opening an event. | Current event-navigation and Operational priority assertion passed in PR CI run `48499712261`. |
| Realtime Return to live timeout | QA report: old map Return-to-live click timed out, diagnostic run passed. | **Old control and corresponding test are absent from current master.** The current map component has no historical/live timeline transition. | No behavior or test was silently removed by this remediation. | Not fixed or reproduced as a current interaction. Product owner must confirm whether the map workflow should be restored; restoration would be a distinct behavior change. |
| Map rendering / interaction performance | Original report: eager JS under budget; lazy Globe bundle large; browser timing samples noisy and inconclusive. | **No demonstrated current-master runtime bottleneck.** Existing reports did not provide stable map init/render measurements. | Captured current bundle budget after source changes. No speculative rendering changes made. | Eager payload and lazy chunk sizes recorded below. Map init, input-to-zoom latency, frame time and rerender counts not measured because the pinned browser could not be installed. No runtime improvement is claimed. |
| Accessibility route coverage / manual review | Original QA scan: zero axe violations in 17 sampled states; incomplete human screen-reader/keyboard/low-vision review. | Existing E2E axe scans cover Alerts and Historical; route-level landmark coverage was missing. | Expanded the new route-sweep E2E test to run axe WCAG 2.0 A/AA, 2.1 A/AA and 2.2 AA checks across workspace rail routes. Added the manual checklist below. | Test is discovered but not browser-executed. No full WCAG conformance claim. Manual checks remain for a human reviewer. |
| Date-sensitive map-bounds tests | Not part of the original QA findings; discovered during required full-suite run. | Three tests failed because fixture events were hard-coded to 2026-12-02 while the endpoint defaults to a rolling 7-day window and this run occurred on 2026-12-10. | Updated only the test fixture to timestamp generated rows at test execution time. | Full backend suite now passes; no API behavior changed. |

## Files changed for this remediation

- `frontend/src/components/workspace/MapView.jsx` — remove nested `<main>` semantics; retain map layout classes and full-bleed parent styling.
- `frontend/src/components/workspace/PageFrame.jsx` — document the single-main map composition.
- `frontend/src/components/ui/ViewErrorBoundary.jsx` — error fallback is a styled `<div>`, allowing the enclosing page landmark to remain the only `<main>`.
- `frontend/src/components/ui/ViewErrorBoundary.test.jsx` — verify an error fallback within a page main does not create another main or duplicate target.
- `frontend/src/components/workspace/PageFrame.test.jsx` — verify PageFrame provides a single focusable main target around route content.
- `frontend/e2e/smoke.spec.ts` — assert current Investigation priority content; add workspace-route landmark/skip-link/axe regression checks.
- `backend/tests/test_map_bounds.py` — replace a fixed-date test fixture with a current UTC timestamp to keep rows inside the endpoint's default window.

The checkout also contains pre-existing local changes across other areas. Those were not intentionally modified for this remediation; inspect the complete worktree diff before any commit or push.

## Performance results

Command: `cd frontend && npm run perf:bundle` (after `npm ci`; Vite build also run). This is a static bundle measurement, not a browser runtime benchmark.

| Measure | Current result | Notes |
|---|---:|---|
| Eager JavaScript, budget-script gzip | **128.0 kB** | Budget 250 kB; pass. |
| Lazy Globe chunk, budget-script gzip | **489.9 kB** | Approximately 1,717.2 kB raw; remains large. |
| Vite main JS | **417.66 kB raw / 131.12 kB gzip** | Vite and budget script account assets differently; do not compare their gzip figures as identical measurements. |
| Vite Globe JS | **1,758.37 kB raw / 501.67 kB gzip** | Vite emits the existing large-chunk warning. |
| Map initialization / interaction latency / frames / rerenders | **Not measured** | Pinned Chromium unavailable; no runtime performance claim. |

The report's historical eager budget was 128.4 kB; current static budget is 128.0 kB. This small difference is not treated as an optimization, and the landmark changes are not claimed to improve map runtime performance.

## Validation results

| Validation | Result |
|---|---|
| Backend tests: `.venv/bin/python -m pytest -q` | **436 passed**, 1 Starlette/httpx deprecation warning. |
| Backend coverage: `.venv/bin/python -m pytest -q --cov=app --cov-report=term --cov-fail-under=70` | **436 passed; 78.97%** coverage; 70% gate passed. |
| Backend Ruff: `.venv/bin/python -m ruff check app tests scripts` | **Pass**. |
| Frontend unit: `npm run test -- --reporter=dot` | **339 passed across 49 files**. Existing warning: invalid nested `<div>` inside `<p>` in Historical empty-state fixture/component; suite passes. |
| Frontend coverage: `npx vitest run --coverage` | **339 passed across 49 files; 90.27% statements/lines, 76.29% branches, 75.82% functions**. |
| Typecheck: `npm run typecheck` | **Pass**. |
| Lint: `npm run lint` | **Pass**. |
| Production build: `npm run build` | **Pass**, Vite large-chunk warning remains. |
| Bundle budget: `npm run perf:bundle` | **Pass**, 128.0 kB eager gzip against 250 kB budget. |
| Playwright inventory: `npx playwright test --list` | **17 tests discovered**; includes new landmark test. |
| Local Playwright default run: `PATH="../backend/.venv/bin:$PATH" npm run test:e2e` | **0 tests executed locally**; pinned Chromium executable was absent and browser download failed with `ECONNRESET`. |
| Initial PR CI run | Run `48499139891`: Backend and Frontend passed; E2E had **1 failure / 16 passes**. The new landmark test pressed Tab before navigation was ready; fixed by waiting for the workspace navigation. |
| Latest PR CI run | Run `48499712261` on `3e11ec2067951ca1f2dc669cd92e53d64be2e78f`: **Backend tests, Frontend checks, and E2E smoke/accessibility all passed**; E2E ran all **17 tests in 3m35s**. |

An initial backend run had **3 failing map-bounds tests / 433 passing** due the fixed-date fixture falling outside the test's rolling 7-day query window. After making fixture timestamps dynamic, the complete backend suite passed (436/436). No production backend code was changed.

## Manual accessibility validation checklist

These checks require a human reviewer and are **not completed** in this automated remediation:

- [ ] **Keyboard only:** start at page load; verify skip link is first Tab stop, activates and focuses the unique main target; traverse rail, map controls, tables, forms, command palette and notifications; confirm visible focus and logical order; verify Escape closes overlays and returns focus to the opener.
- [ ] **Screen reader (NVDA + Firefox/Chrome, or another available combination):** confirm one main landmark per route; headings and labels; map controls and non-map event-list alternative; table headers; event priority; toast/notification announcement politeness; form error association; command palette result announcements.
- [ ] **Low vision / zoom:** inspect at 200% and 400% zoom and narrow reflow; verify no clipped controls, hidden focused items, overlapping header/skip target, or loss of information; inspect contrast in normal, selected, hover, disabled and error states.
- [ ] **Mobile browser/touch:** test a real iOS/Android browser if available; verify mobile navigation focus and close behavior, touch-target size, map zoom/pan gestures, scroll behavior, orientation changes and reduced-motion preference. Check VoiceOver or TalkBack if available.
- [ ] **Map access without visual canvas:** verify filters, event list, country controls and investigation links remain discoverable and operable without relying on canvas pixels or color.

Axe results, once CI can execute the new sweep, are still a screening result and not proof of WCAG conformance.

## Remaining risks / not completed

1. The pinned-browser E2E suite and new DOM/skip-link/axe assertions passed in PR CI run `48499712261`; local browser execution remains unavailable.
2. No current browser performance measurements exist. The lazy Globe bundle remains approximately 490 kB gzip by the repository's budget script; no speculative mapping rewrite or dependency change was made.
3. The historical map `Return to live` interaction and the old dock-based priority workflow do not exist in current master. The current Investigation priority assertion was added, but the E2E behavior is unverified. Human confirmation is needed if historical/live map playback must be restored.
4. Human screen-reader, low-vision, mobile-device and touch review remains outstanding.
5. The Arena session is fixed to `arena/f6f7324b-global-event-intelligence`; the requested alternate branch `fix/qa-remediation-current-master` was not created. The active branch was safely fast-forwarded to current `origin/master`, the existing worktree was preserved in a stash, and only the focused QA remediation files were committed/pushed. Three unrelated local edits remain unstaged and are excluded from PR #116.

## Disposition

The source-level duplicate-main defect is corrected and protected by tests, and a calendar-dependent backend test fixture is stabilized. The project builds and unit/lint/type/backend checks pass. PR [#116](https://github.com/Rash499/global_event_intelligence/pull/116) is open and unmerged. The remediation is **not complete for acceptance**: browser execution, runtime performance measurement, and manual accessibility review remain outstanding.
