# UI/UX Defect Register

**Audit date:** 2026-12-01 UTC\
**Audited checkout:** `arena/7f336f59-global-event-intelligence` at `bfdc4e8f00a138603ed25cd71ae75d5eda4ef68f` (before merged PR #66)\
**Scope:** rendered UI/UX and accessibility. No fix was applied during this audit.

## Severity guide

- **P1 — High:** material accessibility, operational-trust, or core-navigation risk; resolve before release sign-off.
- **P2 — Medium:** clear user-facing defect with a workaround; schedule before broad release or prioritize immediately after P1s.
- **Risk / unverified:** evidence warrants follow-up, but the audit did not establish a reproducible product defect or acceptance threshold.

All entries below are **confirmed on the audited checkout** unless marked otherwise. PR #66 has been merged remotely, but this checkout does not contain that merge; these findings are not assertions about the merged build. Full task-by-task results are in [`UI_UX_TEST_MATRIX.md`](UI_UX_TEST_MATRIX.md).

---

## Confirmed defects

### UIX-01 — P1 — Header reports “Feeds OK” with zero healthy providers

**Status:** Confirmed on the local test-data configuration. This is a UI-summary mismatch; it is not a statement about real live providers.

**Reproduction**
1. Open the authenticated workspace using the local QA API/test database.
2. Read the green header badge, then open **Providers**.
3. Compare the provider endpoint/header tooltip with the provider page statuses.

**Expected behavior**\
The shell should report an unknown, idle, disabled, or otherwise non-healthy state when it has no healthy providers; its label should expose the same status categories as the provider page.

**Actual behavior**\
The shell displays green **“Feeds OK”** and a title of `0 healthy, 0 degraded, 0 unavailable, 0 not configured`. The same local API returns 16 providers with `idle: 10`, `disabled: 6`, and no healthy providers. The Providers workspace shows `IDLE · 10`, `DISABLED · 6`, and “Provider has no recent data.”

**Root cause**\
`WorkspaceHeader.jsx` falls through to `tone-ok` whenever the summary object is truthy and neither `unavailable` nor `degraded` is positive. `App.jsx` passes the provider endpoint's `by_status` object, which can contain only `idle` and `disabled`. The header omits those statuses and interprets the object as OK.

**Evidence**\
[`18-providers.png`](evidence/18-providers.png) shows the green “Feeds OK” header alongside 10 idle / 6 disabled. Direct `GET /api/providers` in the QA environment returned `by_status: {"idle":10,"disabled":6}`; no external provider was run.

**Source location**\
`frontend/src/components/shell/WorkspaceHeader.jsx:47–60`; `frontend/src/App.jsx:116–121`; summary source `backend/app/api/intelligence.py` provider route and `backend/app/ingestion/registry.py:333–350`.

**Recommendation**\
Handle `healthy`, `idle`, `disabled`, `not_configured`, `degraded`, `unavailable`, and unknown distinctly. Do not show “Feeds OK” unless a defined health rule is satisfied; label “idle/no recent runs” explicitly. Preserve a clear uncertainty state when the summary is missing.

**Regression-test suggestion**\
Render the header with `{idle:10, disabled:6}` and assert it is not green/“Feeds OK”; verify `{healthy: n}` and degraded/unavailable combinations map to the approved text and tone. Add a browser assertion comparing the header summary to `GET /api/providers` for all current status categories.

---

### UIX-02 — P1 — Mobile brand and search buttons have no accessible name

**Status:** Confirmed by Axe on the rendered mobile map and selected-event sheet.

**Reproduction**
1. Sign in and set the viewport to `390×844` (or another width below 860px).
2. Run Axe with WCAG 2.2 AA tags on the map or selected-event sheet.
3. Inspect the `.navbar-brand` and `.navbar-search` targets.

**Expected behavior**\
Every button retains a stable accessible name when responsive styling hides visible text.

**Actual behavior**\
Axe 4.14.1 reports two critical `button-name` violations on both mobile states. The brand's text span is `display:none` below 860px; the search label and keyboard hint are hidden below 1180px. Neither button has an `aria-label` or another surviving name source.

**Root cause**\
The component relies on visible inner text for names, while the responsive stylesheet removes that text from the accessibility tree along with its visual presentation.

**Evidence**\
Axe: `.navbar-brand` and `.navbar-search`, two nodes on mobile map and two on selected sheet. Screenshots: [`map-390x844.png`](evidence/map-390x844.png), [`23-mobile-navigation-open-390x844.png`](evidence/23-mobile-navigation-open-390x844.png), [`24-mobile-selected-event-sheet-390x844.png`](evidence/24-mobile-selected-event-sheet-390x844.png).

**Source location**\
`frontend/src/components/shell/WorkspaceHeader.jsx:79–89, 93–97`; `frontend/src/styles/shell.css:215–223`.

**Recommendation**\
Provide persistent, concise accessible names for both controls (for example, a visually-hidden label or an `aria-label` whose wording contains the visible desktop label). Keep the brand button's visible text and accessible name aligned for voice control.

**Regression-test suggestion**\
Run Axe at 1366px and 390px, assert `getByRole('button', {name: /Global Intelligence/})` and `getByRole('button', {name: /Search/})` resolve in both layouts, and verify label-in-name behavior at desktop.

**Accessibility mapping**\
Confirmed button-name failure; WCAG 2.2 SC 4.1.2 Name, Role, Value (A).

---

### UIX-03 — P1 — Command palette lets focus leave an `aria-modal` dialog

**Status:** Confirmed with keyboard on the rendered workspace.

**Reproduction**
1. On the map, press **Ctrl+K**. Confirm the dialog opens and focuses **Search query**.
2. Press Tab through the query field and the eleven command buttons.
3. On the next Tab, inspect `document.activeElement`; it is `BODY` and outside `.ws-palette`.
4. Press Escape. The dialog remains mounted. Click the backdrop to close it.
5. Reopen, keep focus in the query input, and press Escape; it closes, but focus is left on `BODY` rather than returned to the opener.

**Expected behavior**\
A modal dialog keeps sequential focus within itself, handles Escape consistently, and restores focus to the invoking control on close.

**Actual behavior**\
Tab leaves the modal; background content remains reachable behind the `aria-modal="true"` overlay. Once focus has escaped, Escape is not handled and the palette remains open. Closing while focus is inside also does not restore focus.

**Root cause**\
The component sets `aria-modal="true"` but has no focus trap or inert background, and its Escape handler is attached only to the dialog subtree. There is no focus-return ref/logic in the open/close lifecycle.

**Evidence**\
Observed sequence: initial focus `INPUT[aria-label="Search query"]`; Tab visits the 11 commands; next Tab reaches `BODY`; Escape leaves palette count at 1. Escape from the input closes it, palette count 0, active element BODY. Screenshot: [`29-command-palette-focus-escaped-1366x768.png`](evidence/29-command-palette-focus-escaped-1366x768.png); initial palette: [`22-command-palette-keyboard.png`](evidence/22-command-palette-keyboard.png).

**Source location**\
`frontend/src/components/workspace/CommandPalette.jsx:21–31, 128–153`.

**Recommendation**\
Implement modal focus containment and background inertness (or use the app's approved dialog primitive), listen for Escape at the dialog boundary consistently, and restore focus to the search trigger/shortcut context when closing.

**Regression-test suggestion**\
Browser tests should assert initial focus, Tab wrap, Shift+Tab wrap, that background controls cannot receive focus while open, Escape from input and result closes, and focus returns to the opener. Assert dialog no longer exists and background becomes keyboard-operable after close.

**Accessibility mapping**\
Confirmed modal keyboard/focus-management defect. Review against WCAG 2.2 focus order and focus-not-obscured expectations; this finding is not an Axe violation count or a complete formal WCAG determination.

---

### UIX-04 — P2 — Country activity timeline is not in sequential keyboard navigation

**Status:** Confirmed by rendered geometry and Axe.

**Reproduction**
1. Open **Countries**, select **Japan**, and locate the activity-lane timeline.
2. Use Tab navigation and inspect the scrollable region; run Axe's `scrollable-region-focusable` rule.

**Expected behavior**\
A horizontal overflow region that contains meaningful timeline content can receive keyboard focus and be scrolled without a pointer.

**Actual behavior**\
The rendered region is 361px wide with 480px of content. It has no `tabindex` attribute and `tabIndex === -1`, so it is not in sequential Tab order. Axe reports a serious `scrollable-region-focusable` violation. Programmatic focus in Chromium does not make it sequentially keyboard reachable and does not negate the Axe finding.

**Root cause**\
The container uses `overflow-x:auto` but is a generic `div` without keyboard-focus support or an accessible label.

**Evidence**\
Axe target `.ws-lane-timeline`; measured `clientWidth=361`, `scrollWidth=480`. Screenshot: [`11-country-intelligence-japan.png`](evidence/11-country-intelligence-japan.png).

**Source location**\
`frontend/src/components/workspace/CountriesView.jsx:13–18`; `frontend/src/styles/workspace.css:687–690`.

**Recommendation**\
Make the region keyboard-focusable with an appropriate `tabIndex`, give it a concise accessible label/description, and provide a visible focus treatment. Ensure horizontal scrolling works with supported keyboard inputs.

**Regression-test suggestion**\
A browser test should Tab to the region, assert `document.activeElement` is the timeline, use supported arrow/shift-wheel keyboard behavior to change `scrollLeft`, and verify an Axe scan no longer reports `scrollable-region-focusable`.

**Accessibility mapping**\
Axe serious, tagged for keyboard access (including WCAG 2.1.1 Keyboard).

---

### UIX-05 — P2 — Whitespace-only registration name reaches server validation

**Status:** Confirmed in the rendered registration form.

**Reproduction**
1. Open Register at `390×844`.
2. Enter a valid email and password, but enter three spaces for Name.
3. Submit.

**Expected behavior**\
The client rejects a name that becomes empty after trimming, associates the message with the Name field, and does not send a registration request.

**Actual behavior**\
The browser's `required` check considers three spaces non-empty. The submit handler trims the value and sends an empty display name; the server rejects it with `String should have at least 1 character`, rendered as a general alert.

**Root cause**\
The client trims the value before sending but does not validate `displayName.trim()` before setting `submitting` and calling the API. HTML `required` does not reject whitespace-only text.

**Evidence**\
[`28-auth-whitespace-error-mobile-390x844.png`](evidence/28-auth-whitespace-error-mobile-390x844.png); browser `checkValidity()` was true for the spaces-only input, followed by the server error.

**Source location**\
`frontend/src/components/auth/AuthLanding.jsx:91–109, 207–228`.

**Recommendation**\
Validate the trimmed display name before the request and show a field-specific message; retain server validation as defense in depth.

**Regression-test suggestion**\
Cover empty, whitespace-only, valid padded, and valid ordinary names. Assert whitespace-only never calls `register()` and receives an associated field error; valid padded names submit the trimmed value.

---

### UIX-06 — P2 — Applied migrations render as `v[object Object]`

**Status:** Confirmed on the System page. The API migration state itself was current.

**Reproduction**
1. Open **System** with the local QA API.
2. Inspect **Database & migrations → Applied**.
3. Compare it with `GET /api/system/status`.

**Expected behavior**\
Each migration row displays its version and useful name/date, e.g. `v14 realtime_sequence`.

**Actual behavior**\
The UI repeats `v[object Object]`. The API returns migration objects containing `version`, `name`, and `applied_at`; it also reports `current_version=14`, `latest_version=14`, and `up_to_date=true`.

**Root cause**\
`SystemView` interpolates each migration object as if it were a primitive version number.

**Evidence**\
[`19-system.png`](evidence/19-system.png); local API response showed object-valued applied migrations and current schema version 14.

**Source location**\
`frontend/src/components/workspace/SystemView.jsx:52–60`.

**Recommendation**\
Render named object fields such as `migration.version` and `migration.name`; keep timestamps optional and formatted. Do not change migration behavior or API contract to address this presentation bug.

**Regression-test suggestion**\
Render a realistic `applied` array of objects and assert each version/name appears and `[object Object]` never appears. Include an empty array and a missing `name` case.

---

### UIX-07 — P2 — Eligible provider jobs are called “scheduled” while scheduler is disabled

**Status:** Confirmed for the local QA configuration; wording is misleading, not proof of live scheduling.

**Reproduction**
1. Open **System**.
2. Observe the message “Background scheduling is disabled in configuration.”
3. Inspect the provider-job list and compare `GET /api/system/status`.

**Expected behavior**\
The UI distinguishes global runner state from per-provider eligibility/configuration. When the runner is disabled, no provider should be described as actively scheduled.

**Actual behavior**\
`GET /api/system/status` reports `scheduler.enabled=false`; all 16 `next_run_at` values are null. Ten per-provider `job.enabled` flags are true because those providers are configured/eligible, and the UI labels those jobs “scheduled”.

**Root cause**\
The backend's per-job `enabled` means provider configured/valid, independent of global scheduler state. The UI renders that property directly as “scheduled” even when `scheduler.enabled` is false.

**Evidence**\
[`19-system.png`](evidence/19-system.png); local API had global `enabled=false`, 10 job flags true and all next-run times null. Scheduler was intentionally disabled for test isolation.

**Source location**\
`frontend/src/components/workspace/SystemView.jsx:67–89`; `backend/app/scheduler/runner.py:54–70` defines the distinct global and per-provider fields.

**Recommendation**\
Show “configured/eligible” for provider-level state, and show “scheduled” only when the global runner is enabled and the job has an active schedule. Otherwise display “not running” or “eligible when scheduling is enabled.”

**Regression-test suggestion**\
Render `scheduler.enabled=false` with one configured provider job and assert no “scheduled” label appears. Render `enabled=true` with a next-run time and assert active scheduling is reported. Keep provider health separate from scheduler state.

---

### UIX-08 — P2 — Password visibility control misses WCAG 2.2 minimum target size

**Status:** Confirmed by Axe on both rendered auth states.

**Reproduction**
1. Open Login or Register at `390×844`.
2. Run Axe's WCAG 2.2 target-size rule on the password field.

**Expected behavior**\
The Show/Hide target meets the 24×24 CSS-pixel minimum or a valid spacing exception.

**Actual behavior**\
Axe measured the button at **52.5×22px** and reported insufficient size and safe clickable space (22px diameter). The same finding appears on login and registration.

**Root cause**\
The control's compact 9px text and 6px vertical padding produce a 22px-high target; no larger touch hitbox is provided.

**Evidence**\
Axe target `.auth-password-toggle` on both auth screens. Screenshots: [`26-auth-login-mobile-390x844.png`](evidence/26-auth-login-mobile-390x844.png), [`27-auth-register-mobile-390x844.png`](evidence/27-auth-register-mobile-390x844.png).

**Source location**\
`frontend/src/components/auth/AuthLanding.jsx:273–280`; `frontend/src/styles/auth.css:328–342`.

**Recommendation**\
Provide a 24×24px minimum hit area (preferably larger for touch) while maintaining the visual alignment with the input.

**Regression-test suggestion**\
At `390×844`, assert the target's client rect is at least 24×24px or that its spacing qualifies for the rule; rerun Axe on both Login and Register, including a coarse-pointer emulation.

**Accessibility mapping**\
Axe serious, WCAG 2.2 SC 2.5.8 Target Size (Minimum) (AA).

---

## Risks and non-defects (kept separate)

### PERF-RISK-01 — Initial 3D bundle / main-thread work (unverified risk; not a confirmed defect)

The production-preview browser transferred **664,173 bytes** of initial JS/CSS and decoded **2,319,475 bytes**. Long-task observations reached 539ms desktop and 470ms mobile under software SwiftShader. The first mobile canvas-ready sample took 3.43s, while the other two took 704–737ms. The initial HTML preloads `globe` and `three` assets. No production budget, real device, CPU/network throttling, CDN, or user-timing baseline was available, so this is a follow-up performance risk—not a verified SLA failure.

**Recommendation:** collect a repeatable low-end physical-device baseline (FCP/LCP/INP and map interactivity), set budgets, and then assess whether route-aware preloading/code splitting can reduce initial work without replacing the required interactive globe.

### GEOINT vertical map extent — intentional internal scroll, not a confirmed defect

The canvas extends below the first viewport at most tested sizes, but `.app-root` is intentionally fixed to `100dvh` and `.app-main` scrolls internally. Source comments explicitly describe this interaction. The sweep measured no horizontal body overflow; forcing global page scrolling would violate the shell design. Product/design owners should clarify whether “dominant first-screen map” means the entire canvas must fit above the fold.

### Mobile navigation transition — not a defect after stable-state recheck

An early geometry sample was taken during the CSS transform transition and showed an off-screen rail while its state was changing. After waiting for the transition to settle, the drawer was at x=0 when open, and a real navigation selection closed it. The final screenshot [`23-mobile-navigation-open-390x844.png`](evidence/23-mobile-navigation-open-390x844.png) shows the stable open drawer.

### E2E timeouts — environment/test-run limitation, not automatically a product defect

Three repository E2E tests timed out in Chromium 158 with software WebGL while Playwright expected Chromium 159. Direct responsive measurement and a pointer-coordinate event selection worked separately. Keep the suite marked **7 passed / 3 timed out** until it is rerun in its intended browser environment; do not relabel these timeouts as passes or as proven application failures.

### PR #66 boundary

PR #66 merged remotely after this branch's base, and its remote checks passed. These defects describe only the audited pre-merge checkout. Re-test the merged commit before carrying a finding forward or marking it fixed.
