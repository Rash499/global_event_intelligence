# Accessibility Baseline (Phase 0)

Audit date: 2026-12-04. Method: full source inspection of
`frontend/src` + CSS tokens, computed contrast ratios from the token
values, and cross-check against the historical register
(`docs/qa/UI_UX_DEFECTS.md`, `QA_REMEDIATION_TRACKER.md`). Risk
class: MEDIUM. No application code was modified in this phase.

Honesty boundary: no browser, NVDA, VoiceOver, or ZoomText is
available in this environment. Findings marked **code-verified** are
confirmed in source; anything requiring a live screen reader is
listed as unverified with a manual-test protocol, never as passed.
Automated axe results are evidence, not proof of accessibility.

## Verified not-regressed (old findings that no longer reproduce)

UIX-01..09 from the historical register were re-checked in source and
their fixes are present: header health honesty, mobile brand/search
names, command-palette focus containment + Escape + focus return
(`CommandPalette.jsx:24-67`), country timeline focusable region
(`CountriesView.jsx:18`), registration name trim guard, migrations
rendering, scheduler labelling, 24px password toggle
(`auth.css:328-336`), and the `ConfidenceExplanation` import. Also
verified healthy: global `:focus-visible` floor
(`globals.css:316-336`), global reduced-motion switch
(`globals.css:341+`), MapDock roving-tabindex tablist, NavigationRail
`nav` + `aria-current`, Historical trend screen-reader data table,
Alerts/Reports/Cases forms using wrapping `<label>` elements, and
the map's keyboard-operable event lists (`MapView.jsx:657,1085`).

## Findings

### A11Y-01 — High — Command palette: mixed combobox pattern, results not announced
- **Where:** `frontend/src/components/workspace/CommandPalette.jsx:202-241`
- **Impact:** Result `<button role="option">` elements are all in the
  Tab order (one stop per result) while the input simultaneously uses
  `aria-activedescendant`; the input lacks combobox semantics
  (`aria-expanded`/`aria-haspopup`); loading, error and empty states
  render as plain `<p>` with no live region, so screen-reader users
  hear nothing when results arrive or fail.
- **WCAG:** 4.1.2 Name Role Value (A), 4.1.3 Status Messages (AA),
  2.1.1 Keyboard (A).
- **Repro:** Ctrl+K → type two letters → Tab repeatedly: focus walks
  every result button instead of staying in the combobox.
- **Fix:** input `role="combobox"` + `aria-expanded` + `aria-haspopup="listbox"`;
  options `tabIndex={-1}` (still clickable); an `aria-live="polite"`
  status region announcing result counts/states.
- **Verification:** Vitest interaction tests + Playwright keyboard test.

### A11Y-02 — High — Realtime toasts assertively interrupt and vanish under focus
- **Where:** `frontend/src/components/shell/LiveEventToasts.jsx:38-41,56`
- **Impact:** Every live arrival mounts `role="alert"` (assertive),
  interrupting screen-reader speech per event; auto-dismiss after 8s
  removes interactive buttons — a keyboard user tabbing toward a
  toast can have the focused element deleted (focus drops to body).
- **WCAG:** 4.1.3 (AA), 2.2.1 Timing Adjustable (A).
- **Fix:** polite announcements; pause auto-dismiss while hovered or
  containing focus, resume on leave; keep manual dismiss.
- **Verification:** Vitest fake-timer/component tests.

### A11Y-03 — Medium — No skip link (app shell and auth)
- **Where:** `frontend/src/App.jsx` (shell render), `AuthLanding.jsx`
- **Impact:** Keyboard users must tab through header + navigation
  rail on every view; WCAG 2.4.1 Bypass Blocks (A).
- **Fix:** visually-hidden-until-focused "Skip to main content" link
  targeting the `<main>` landmark (id + `tabIndex={-1}`).
- **Verification:** Vitest/Playwright: first Tab stop is the link and
  activating it moves focus into main.

### A11Y-04 — Medium — Auth mode switch misuses the tabs pattern
- **Where:** `frontend/src/components/auth/AuthLanding.jsx:201-221`
- **Impact:** `role="tablist"/"tab"` with no tabpanels, no
  `aria-controls`, no arrow-key behaviour; assistive tech announces
  "tab, selected" for what is a simple two-state toggle.
- **WCAG:** 4.1.2 (A), 1.3.1 Info and Relationships (A).
- **Fix:** plain toggle buttons with `aria-pressed` (visible text
  unchanged: "Sign in" / "Register").
- **Verification:** component tests for names/state; axe.

### A11Y-05 — Medium — Auth validation is not programmatically tied to fields
- **Where:** `frontend/src/components/auth/AuthLanding.jsx:94-127`
- **Impact:** errors appear only as a form-level `role="alert"`; the
  offending field gets no `aria-invalid`/`aria-describedby`, and
  focus stays on the submit button, so SR users are not taken to the
  problem. WCAG 3.3.1 (A, text identification exists), 4.1.3 (AA).
- **Fix:** field error state: `aria-invalid`, error id wired via
  `aria-describedby`, focus the first invalid field on failed submit.
- **Verification:** component tests submitting empty/invalid forms.

### A11Y-06 — Medium — Entity relationship graph nodes are mouse-only
- **Where:** `frontend/src/components/workspace/EntitiesView.jsx:239`
- **Impact:** `<g onClick>` SVG groups are not focusable or named; the
  same neighbours ARE available as buttons in the Relationships list
  (line 133), so access exists, but the graph itself silently excludes
  keyboard users (2.1.1 A, 4.1.2 A).
- **Fix:** nodes `tabIndex={0}`, `role="button"`, `aria-label`, and
  Enter/Space activation.
- **Verification:** component test keyboard-selecting a neighbour.

### A11Y-07 — Low — Account menu loses focus on Escape-close
- **Where:** `frontend/src/components/shell/WorkspaceHeader.jsx:30-46`
- **Impact:** Escape (or outside click) while focus is on the "Sign
  out" menuitem unmounts it → focus drops to `<body>`; 2.4.3 Focus
  Order (A) / 3.2.2-adjacent focus management.
- **Fix:** return focus to the trigger when the menu closes with
  focus inside it.
- **Verification:** WorkspaceShell test extension.

### A11Y-08 — Low — Computed contrast exceptions (token-level math)
Computed from `styles/tokens.css` (relative-luminance ratios):
body tiers pass (primary 16.5:1, secondary 9.6:1, tertiary 4.7–6.1:1
on panel/canvas/raised/overlay). Exceptions:
- `--c-sev-unassessed #54697C` on panel = **3.25:1** — passes 1.4.11
  non-text (3:1) for dots; would fail 1.4.3 (4.5:1) if ever set as
  text. Verified usage is colour dots/swatches alongside primary-
  coloured label text. **Informational-low**: add a guard comment and
  never use it for text.
- Control borders `--c-line #16283A` on canvas = **1.31:1**,
  `--c-line-strong` = 1.84:1: inputs are also identified by fill
  contrast, but border-only boundaries at 320px/mobile are weak
  (1.4.11 AA, Low, visual-density trade-off — no change proposed
  without design review).
- Focus ring `--c-focus #42C9FF` = 8.0–10.4:1 on surfaces: passes
  1.4.11 comfortably. 

### A11Y-09 — Medium — Automation gaps hide 2.2 issues
- **Where:** `frontend/e2e/smoke.spec.ts:45,410` (axe tags stop at
  `wcag21aa` — `wcag22aa` rules such as target-size are not run), two
  scan points only; jest-axe used in only 2 component test files;
  overflow loop min width 375px (320px untested).
- **Fix:** add `wcag22aa` tag, axe scan on the map surface and at a
  mobile viewport, 320px in the viewport matrix, keyboard-only E2E
  for palette + skip link.

## Remediation plan (in priority order)

1. A11Y-01 palette pattern + announcements; A11Y-02 toast politeness.
2. A11Y-03 skip links; A11Y-04 tabs misuse; A11Y-05 auth field errors;
   A11Y-06 graph nodes; A11Y-07 menu focus return.
3. A11Y-09 automation (wcag22aa, mobile axe, keyboard E2E, 320px).
4. A11Y-08 recorded, no visual change (density preserved).

Out of scope by evidence: further contrast token redesign (passes),
virtualization (lists are paged), new libraries (none needed).
