# Accessibility Implementation (Phases 1–7 remediation)

Every change below maps to a finding in
`docs/qa/accessibility-baseline.md`. No redesign, no new dependencies,
no visual-density changes; native semantics preferred over ARIA.

## A11Y-01 — Command palette combobox (High)
`components/workspace/CommandPalette.jsx`
- Input now carries the combobox contract: `role="combobox"`,
  `aria-haspopup="listbox"`, `aria-expanded` tracking actual results,
  retaining `aria-controls`/`aria-activedescendant` and the existing
  focus containment, Escape handling and focus restoration (UIX-03).
- Result options are `tabIndex={-1}`: still clickable, but the Tab
  key no longer walks every result — focus stays in the combobox and
  arrow keys drive `aria-activedescendant`; the focus-trap selector
  was updated to match (`button:not([tabindex='-1'])`).
- A visually hidden `role="status"` region announces "Searching…",
  result counts, empty results and search errors as they change.

## A11Y-02 — Realtime toasts (High)
`components/shell/LiveEventToasts.jsx`
- `role="alert"`/assertive replaced with `role="status"` polite: a
  high-frequency live feed must not interrupt speech per arrival.
- Auto-dismiss now pauses while a toast is hovered or holds focus
  (focusin/focusout with containment check) and resumes afterwards,
  so interactive content is never removed from under the user.
- Manual dismiss and click-to-open are unchanged. The separate
  user-triggered alert toast (`AlertToast`) remains assertive by
  design — it fires for the user's own configured alerts, not a feed.

## A11Y-03 — Skip links (Medium)
- `App.jsx`: "Skip to main content" is the first Tab stop in the
  authenticated shell; styled in `styles/globals.css` (hidden until
  `:focus-visible`, inverse-on-accent colours at 9.95:1).
- Targets: `PageFrame`'s `<main>`, the two direct `<main>` routes,
  and the map workspace — `MapView`'s root is now a real `<main>`
  landmark (it previously had none on the map screen) — all with
  `id="main-content"` and `tabIndex={-1}`. `AuthLanding` gets the
  same treatment for the signed-out page.

## A11Y-04 — Auth mode switch (Medium)
`components/auth/AuthLanding.jsx`: the fake `tablist`/`tab` pair is
now a `role="group"` of two `aria-pressed` toggle buttons. Visible
text ("Sign in"/"Register") and styling are unchanged.

## A11Y-05 — Auth field errors (Medium)
`components/auth/AuthLanding.jsx`: validation moved from a single
form-level string to field state — offending inputs get
`aria-invalid` and `aria-describedby` to a field error message
(`role="alert"`), errors clear as the user types, and focus moves to
the first invalid field. The form now uses `noValidate` so native
bubbles cannot suppress the submit handler that runs this validation;
server errors remain a form-level alert (they are not attributable
to one field).

## A11Y-06 — Entity graph nodes (Medium)
`components/workspace/EntitiesView.jsx`: neighbour nodes in
`EntityGraphSvg` are `role="button"`, `tabIndex={0}`, named
("Open related entity X"), and activate on Enter/Space as well as
click; the SVG root is `role="group"` with a label noting the
Relationships-list equivalent. Centre node stays non-interactive.

## A11Y-07 — Account menu focus return (Low)
`components/shell/WorkspaceHeader.jsx`: Escape while the account menu
is open now closes it and returns focus to the trigger button,
instead of dropping focus to `<body>` when the menu item unmounts.

## A11Y-09 — Automation (Medium)
`frontend/e2e/smoke.spec.ts`: both axe scans now include `wcag22aa`
tags (target-size etc.); two new CI tests — (1) skip-link Tab stop +
focus into `main`, Ctrl+K palette combobox focus, Tab containment,
Escape close; (2) a 320px viewport sweep asserting no horizontal
overflow and a named, state-exposing mobile nav toggle.

## A11Y-08 — recorded, intentionally unchanged
Token contrast computed in the baseline: primary/secondary/tertiary
text pass AA on all surfaces; the two low-ratio items are non-text
or fill-identified borders in an intentionally dense dark UI.
Changing them is a design decision, not an engineering fix, and is
left to the reviewer with the measured numbers attached.
