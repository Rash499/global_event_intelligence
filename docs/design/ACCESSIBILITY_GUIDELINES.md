# ACCESSIBILITY_GUIDELINES.md

**Contrast, typography, keyboard access, focus, labels and interaction accessibility.**

Target: **WCAG 2.2 AA**.

> **Verification boundary.** Contrast figures below were computed from the shipped hex values by
> explicit luminance calculation and are reproducible. Everything else — keyboard order, screen
> reader behaviour, axe results — is **unverified**: no browser was available in this
> environment. Items marked *unverified* are not failures; they are untested.

---

## 1. Measured contrast

Computed with the WCAG relative-luminance formula over the shipped tokens.

### Text on surfaces

| Foreground | On canvas `#050B14` | On panel `#0A1421` | Verdict |
| --- | --- | --- | --- |
| `--c-text-primary` `#E9F3FC` | 17.56 | 16.4 | AA all sizes |
| `--c-text-secondary` `#A9BECE` | 10.28 | 9.60 | AA all sizes |
| `--c-text-tertiary` `#7A92A5` | 6.09 | 5.71 | AA all sizes |

Even the lowest text token clears 4.5:1 on both surfaces, so the type floor is not being
subsidised by low-contrast greys.

### Data colours on canvas

| Token | Ratio | Verdict |
| --- | --- | --- |
| `--sev-critical` `#FF5D73` | 6.64 | AA |
| `--sev-high` `#FF9F45` | 9.67 | AA |
| `--sev-moderate` `#F5D06B` | 13.26 | AA |
| `--sev-low` `#4CC9F0` | 10.26 | AA |
| `--sev-minimal` `#7C8FA3` | 5.93 | AA |
| `--state-ok` `#57E0AE` | 11.91 | AA |
| `--state-ai` `#8B7CFF` | 6.04 | AA |
| `--c-accent` `#42C9FF` | 10.36 | AA |

All eight clear 4.5:1 as text. As **non-text** indicators the bar is 3:1 and all clear it
comfortably.

### The one failure

| Pair | Ratio | Verdict |
| --- | --- | --- |
| `--sev-unassessed` `#54697C` on `--c-overlay` `#16263A` | **2.69** | **fails 3:1** |
| same on canvas / panel / raised | 3.47 / 3.25 / 3.01 | pass |
| proposed `#6A8199` on overlay | 3.83 | passes |

This is finding **F-07**. The fix is a token value, already present in the design source
(`theme.js → #6A8199`) and drifted in `tokens.css`. It matters most on the map, where an
unassessed chip sits in a marker tooltip — an overlay surface.

---

## 2. Typography

- Body 13px / 20px, small 12/18, labels 11/15. **Floor 10.5px.**
- One violation ships: Events filter labels at 9px (`F-05`).
- Line-height never below 1.4 for body copy.
- Text is never set in all-caps below 11px with letter-spacing — the eyebrow style is 10.5–11px
  with `letter-spacing: 0.7–1px`, which is legible.
- Numeric data uses tabular figures so columns align and values do not jitter.

---

## 3. Focus

- Ring: 2px `--c-focus` (`#42C9FF`) with 2px offset — **10.36:1** against canvas, far above the
  3:1 non-text requirement.
- Applied on `:focus-visible`; the design file also draws focus on pointer arrival for
  components where the click is ambiguous (nav rows).
- `#main-content` carries `tabIndex="-1"` so the skip link lands somewhere focusable.
- **Never** `outline: none` without a replacement.
- *Unverified:* that no component suppresses the ring. A CSS audit is required to close this.

---

## 4. Keyboard

Documented from code:

| Surface | Contract |
| --- | --- |
| `MapDock` tablist | Left/Right arrows, Home/End, roving tabindex |
| `AnalyseTabs` | `<nav>` of buttons — native tab order, no roving needed |
| Rail | native tab order; every item a button |
| Command palette | opens on shortcut, Esc closes, arrows move, Enter activates |
| Skip link | first focusable element |

*Unverified:* full tab-order walkthrough per screen. This is the largest untested area.

---

## 5. Status without colour

The rule: **colour is never the only channel.**

Satisfied:
- Severity badge prints its band name.
- Alert status has a text badge.
- Map legend lists band names.
- Error states carry an icon **and** a message.

Violated:
- Alerts rows apply `tone-${status}` to the whole row, so scanning by colour is possible while
  scanning by text is not (`F-06`). Fix: ensure the status badge is in every row.

---

## 6. Labels and names

- Every icon-only control needs an accessible name. The rail uses labels in expanded mode; in
  collapsed (68px) mode the icon is the only visible affordance, so `aria-label` is mandatory —
  *unverified* that all 12 carry one.
- Form fields: visible `<label>` linked by `for`/`id`. Placeholder is never the only label.
- Charts: each needs a text summary or table equivalent; `HBars` labels values as text.

---

## 7. Errors

- Error text states **what happened** and **what to do**, and offers a retry where the failure
  is a fetch (`ErrorState`).
- Errors are announced: container has `role="alert"` or is inserted adjacent to a live region.
  *Unverified* per screen.
- Validation errors appear beside the field and move focus to the first invalid field (Auth is
  tested for this).

---

## 8. Motion

- All animation ≤ 200ms except two deliberate exceptions: marker pulse (2.4s) and the
  indeterminate loading bar.
- `prefers-reduced-motion: reduce` blocks exist in `geoint-layout.css` and are drawn on
  `01c-focus-motion` for six elements.
- No parallax, no auto-playing motion that cannot be paused.

---

## 9. Hit targets

- ≥ 900px: 32×32 minimum.
- < 900px: 44×44 minimum.
- Map controls are the risk area — they are compact by design. *Unverified* whether all meet
  44px at 390.

---

## 10. Test procedure (not yet run)

1. axe-core on all 18 screens, both themes → zero critical/serious.
2. Keyboard-only walkthrough of each screen: reach everything, no traps, visible focus
   throughout.
3. Screen reader pass on the map (markers, selection announcements) and on Alerts.
4. 200% zoom at 1440: no content lost, no horizontal scroll.
5. Forced-colours mode: severity still distinguishable.

Each of these is blocked on browser availability. Recording them as "passed" would be false.
