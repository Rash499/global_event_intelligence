# Accessibility and responsive audit

**Target:** `dc11ca43ae71dfcf13aee8d9f291759ec974b9ce`. **Disposition: CONDITIONAL PASS with an unresolved intermittent WCAG 2 AA contrast failure.** One GitHub Actions E2E attempt failed; the same-SHA rerun passed all tests. No application change occurred between attempts, so the successful rerun is not proof that the earlier accessibility finding was fixed.

## Browser evidence

The exact-SHA Playwright test `login, map loads, alerts view is accessible` navigates a synthetic logged-in user to Alerts and runs Axe with WCAG 2 A/AA and WCAG 2.1 A/AA tags.

| Run | Browser result | Accessibility result |
|---|---|---|
| CI run `47133046314`, attempt 1, job `144347667291` | **10 passed, 1 failed** | Axe reported **14 `color-contrast` nodes**, each impact `serious`; the Alerts smoke assertion failed. |
| Same run, failed-job rerun / attempt 2, job `144354592478` | **11 passed (6.6m)** | No failure annotation; the Axe assertion passed in this attempt. |

Links: [run](https://github.com/Rash499/global_event_intelligence/actions/runs/47133046314), [attempt-1 E2E job](https://github.com/Rash499/global_event_intelligence/actions/runs/47133046314/job/144347667291), [attempt-2 E2E job](https://github.com/Rash499/global_event_intelligence/actions/runs/47133046314/job/144354592478). The CI job-log endpoint returned EOF, but annotations were available. Captured outputs: [`evidence/ci-e2e-attempt1-annotations-dc11ca43.json`](evidence/ci-e2e-attempt1-annotations-dc11ca43.json) and [`evidence/ci-rerun-dc11ca43.json`](evidence/ci-rerun-dc11ca43.json).

## Confirmed contrast measurement and unresolved cause

The failed attempt includes an example 11px normal-weight text pair:

- Foreground: `#687d8e`
- Background: `#09131f`
- Measured contrast: **4.36:1**
- Required for normal text under the tested WCAG 2 AA criterion: **4.5:1**
- Example nodes: `.ws-muted.ws-small` paragraph in the Alert sensitivity panel and the “Critical and high” segmented button.

The exact source scan did not find either literal in `frontend/src`. The token `--c-text-tertiary: #7A92A5` over the reported background computes to approximately 5.76:1 when fully opaque, which does not explain the failed measurement. The `.app-page` wrapper has a 420ms `pageIn` opacity/transform entrance animation, and an approximately 0.83 opacity blend of the tertiary token over the same background produces a color close to Axe's `#687d8e`. The E2E test waits for visible heading/text and then invokes Axe without explicitly waiting for that animation to end. This is a **plausible timing/compositing explanation only**; no browser-side computed-style trace was captured, and the rerun did not reproduce the finding. The failure remains open until measured in a repeatable browser run.

Do not disable Axe, exclude `color-contrast`, or lower the WCAG threshold. To diagnose, capture the failing node's computed color, ancestor opacity/animation state and sampled screenshot at the instant Axe runs; repeat with the entrance transition naturally complete and compare. If the contrast remains low in a settled state, correct the source style in a separately authorized change and rerun all gates.

## Unit-level and source-level evidence

The 287-test Vitest suite passed. The Workspace header component has an Axe test and accessible-name assertions; tests also cover command-palette Tab containment/Escape, auth field labels, password visibility control, migration rendering, and scheduler-state text. The target source includes `tabIndex={0}`, `role="region"`, and an accessible label for the horizontally scrollable seven-day country timeline. These component/source checks do not constitute a full-page or screen-reader audit.

Reduced-motion rules are present in shared CSS; no visual run was available to verify every animated component's behavior with an operating-system reduced-motion setting. No manual keyboard-only audit across all views, screen reader, zoom/reflow, high-contrast mode, or assistive-technology session was performed.

## Responsive and keyboard E2E coverage

The Playwright suite includes a responsive sweep and mobile cases at 375×812 and 390×844, desktop/tablet layout/navigation and keyboard interactions. The second CI attempt passed **all 11** tests, including the responsive/mobile checks. The earlier attempt's remaining 10 tests also passed. This is limited evidence from CI Chromium; it does not prove complete responsive quality or full WCAG conformance.

Local browser verification was blocked: no browser binary was installed and the Playwright Chromium download failed with `ECONNRESET` to `cdn.playwright.dev`. No local visual screenshots or manual review were produced for this target. Safari, Firefox, mobile hardware, touch behavior, and screen-reader support remain untested. Existing PNGs in `evidence/` from older QA work are not evidence for this SHA and are not cited.

## Assessment

- **Axe in CI:** intermittent: one fail / one pass on the same code SHA.
- **Component test suite:** PASS.
- **Full WCAG conformance claim:** **not established**.
- **Responsive behavior:** conditional on a passing CI Chromium suite; not visually or cross-browser verified.
- **Release condition:** retain the full-contrast rule, explain/reproduce the 14-node failure, and obtain a stable same-SHA browser run before treating accessibility as green.