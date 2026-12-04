# Accessibility Validation (Phase 6)

Executed 2026-12-04 in the sandbox (Vitest + jsdom + jest-axe) and
in CI (Playwright + Chromium, `@axe-core/playwright`). Browser-based
results below are CI results; nothing here claims NVDA/VoiceOver
verification — see "Manual testing limitations".

## Automated evidence (sandbox, executed)

Full frontend suite: **314 tests / 44 files passed**; coverage
88.52% lines, **76.28% branches** (gate ≥75, unchanged); `tsc -b`
clean; Biome clean; production build clean.

New/changed tests by finding:

| Finding | Test | Where |
|---|---|---|
| A11Y-01 | combobox attrs, options `tabindex=-1`, live status text, Tab stays in combobox, arrows+Enter opens result | `workspace.test.jsx` "CommandPalette combobox semantics" |
| A11Y-01/UIX-03 | focus pulled back in, Escape anywhere (regression) | `workspace.test.jsx` existing suite |
| A11Y-02 | polite not assertive; auto-dismiss timing; pause while focused, resume on blur | `LiveEventToasts.test.jsx` (new) |
| A11Y-04 | toggle buttons `aria-pressed`, no `tab` roles | `AuthLanding.test.jsx` |
| A11Y-05 | empty email → `aria-invalid`, `aria-describedby`, focus on field; whitespace name → name field | `AuthLanding.test.jsx` |
| A11Y-06 | neighbour node is a focusable button; Enter and Space select | `EntitiesView.test.jsx` |
| A11Y-07 | Escape from menu item → focus returns to trigger | `WorkspaceShell.test.jsx` |
| All | jest-axe on shell components (existing) | `WorkspaceShell.test.jsx`, `ui.test.jsx` |

## CI browser evidence (Playwright)

14 smoke tests, including the two new ones (skip link + palette
keyboard flow at the browser level; 320px no-overflow + mobile nav
state) and axe scans (`wcag2a/aa`, `wcag21aa`, **`wcag22aa`**) on the
alerts and historical surfaces with zero critical/serious
violations. See the PR's CI run for the executed record.

## WCAG 2.2 AA mapping (fixed findings)

| Finding | Criteria |
|---|---|
| A11Y-01 | 2.1.1 Keyboard (A), 4.1.2 Name Role Value (A), 4.1.3 Status Messages (AA) |
| A11Y-02 | 2.2.1 Timing Adjustable (A), 4.1.3 Status Messages (AA) |
| A11Y-03 | 2.4.1 Bypass Blocks (A) |
| A11Y-04 | 1.3.1 Info and Relationships (A), 4.1.2 (A) |
| A11Y-05 | 3.3.1 Error Identification (A), 4.1.3 (AA) |
| A11Y-06 | 2.1.1 (A), 4.1.2 (A) |
| A11Y-07 | 2.4.3 Focus Order (A) |

Verified-good areas re-confirmed during the audit (no change):
2.4.7 focus-visible floor with ring replacement, 2.3/2.2 reduced
motion global switch, 1.4.3 text contrast (computed 4.7–17.6:1),
2.5.8 target sizes ≥24px on icon/flat-map controls, chart text
alternatives (historical SR table, severity labels not colour-only,
map event lists as the non-map alternative, disclosed country-level
precision).

## Manual testing limitations (explicit)

- **No screen reader was used.** NVDA/VoiceOver passes remain
  recommended before any public AA conformance claim: palette
  announcement order, toast politeness under real speech, skip-link
  behaviour, and graph-button labelling should be heard, not inferred.
- jsdom tests prove attributes, focus logic and timing behaviour;
  pixel-level focus rendering, zoom/reflow at 200–400%, and sticky
  header overlap were checked only via the CI viewport sweeps.
- A passing axe scan is treated as a floor throughout: the keyboard
  E2E and focus-management tests are the primary evidence.

## Remaining known issues

1. A11Y-08 border/`unassessed`-colour contrast (Low, measured,
   design decision left open).
2. Screen-reader verification (NVDA/VoiceOver) not performed —
   protocol in `accessibility-baseline.md`.
3. Axe scans cover alerts + historical surfaces; extending CI axe
   to every view (map, investigation, countries) is future work.
4. The globe itself remains a visual surface; its accessible route
   is the map's event lists, filters and investigation views, as
   before — no canvas ARIA labelling was added, per the brief.
