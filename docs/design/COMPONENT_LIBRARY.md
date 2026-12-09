# COMPONENT_LIBRARY.md

**Reusable components, variants, states and usage rules.**

Two things are documented here and they must not be confused:

- **Shipped React components** — what the application actually renders. These are the
  contract; the design must match them.
- **Figma component sets** — 10 sets / 49 variants drawn on `04-current-components`. These
  describe the same components in the design file.

Counts of Figma variants are generated (`design-stats.json`); counts of React components are
read from the repository. Neither is estimated.

Detailed Figma inventory: `FIGMA_COMPONENT_INVENTORY.md`.

---

## 1. Shipped primitives — `components/workspace/primitives.jsx`

| Component | Props (as used) | States | Used by |
| --- | --- | --- | --- |
| `Panel` | `title`, `eyebrow`, `actions`, `children` | default, empty child | nearly every workspace |
| `Stat` | `label`, `value`, `detail` | default, no-detail | Overview, System, Analytics |
| `Badge` | `tone`, `children` | six severity, five status | rows, headers |
| `Empty` | `title`, `children` | default, with action | every list |
| `ErrorState` | `error`, `onRetry`, `title` | default, retrying | every fetch |
| `Loading` | `label` | default | every fetch |
| `SourceNote` | children | default | intelligence surfaces |
| `UpdatedAt` | timestamp | fresh, stale | intelligence surfaces |

**Rule:** a new workspace must compose these rather than re-implement a card, spinner or empty
message. The reason is visible in the product — all four Operate screens look like one product
because they share these.

---

## 2. Navigation components

### `NavigationRail`
- 12 sections in 3 groups; collapsed 68px / expanded 218px / 232px at ≤1180.
- Group labels are not interactive.
- Active item: accent left bar + accent icon + soft fill.
- **Cap:** section count is asserted ≤12 by test. A design with more items will not ship.

### `AnalyseTabs`
- Four page links: Overview / Countries / Entities / Historical.
- Semantics: `<nav aria-label="Analyse sections">` with `aria-current="page"` — **not** a
  tablist. Every variant must preserve this; a visual tab-strip look is fine, the ARIA is not.
- Each tab carries a label **and** a purpose line ("Period snapshot", "Compare risk", "Who is
  involved", "Search records"). That purpose line is the component's distinguishing feature.

### `MapDock`
- `role="tablist"`, roving arrow keys, Home/End.
- Collapse button with `aria-expanded`.
- Collapsed state renders a reopen control.
- Tabs are data (`tabs` prop); the component owns only strip + collapse + keyboard.

### `CommandPalette`
- Keyboard-reachable global search/navigation. This is the completeness mechanism for a
  capped rail: all 17 routes are reachable here even when only 12 are in the rail.

### `PageFrame`
- One `<main id="main-content" tabIndex="-1">` + optional footer.
- **Every non-map route must use it.** The map opts out deliberately.

---

## 3. Data-display components

| Component | File | Contract |
| --- | --- | --- |
| `EventRow` | `EventRow.jsx` | severity badge + title + country + time + category; row is focusable |
| `HBars` | `HBars.jsx` | horizontal bar series; each bar labelled with its value as text |
| `GraphExplorePanel` | `GraphExplorePanel.jsx` | entity relationship view; nodes selectable |
| `ClaimsPanel` | `ClaimsPanel.jsx` | attributed claims; separates reported from derived |
| `ConfidenceExplanation` | `ConfidenceExplanation.jsx` | why a score is what it is |
| `MapIntelPanel` | `map/MapIntelPanel.jsx` | selected event/country summary in the dock |
| `LiveEventToasts` | `shell/LiveEventToasts.jsx` | new-event notifications |

### Chart container contract (applies to every chart)

A chart must declare: **title**, **units**, **legend**, and the three non-happy states —
**loading**, **empty**, **error**. `HBars` currently satisfies this; any new chart must too.

No chart may encode meaning by colour alone: every series is labelled.

---

## 4. Figma component sets — 10 sets / 49 variants

| Set | Variants |
| --- | --- |
| Button/Primary | 6 (default, hover, focus, active, disabled, loading) |
| Button/Secondary | 6 |
| Badge/Severity | 6 (one per band, each with text) |
| Badge/Status | 5 (ok, warn, danger, info, ai) |
| Chip/Filter | 5 (default, hover, selected, focus, disabled) |
| Field/Input | 5 (default, focus, filled, error, disabled) |
| Tab/Panel | 5 |
| Nav/Item | 5 |
| Stat/Tile | 3 |
| State/Empty | 3 |

Gaps in the Figma library versus the shipped components above: **no set yet for** IconButton,
Select, Checkbox/Radio/Toggle, Table/Row, Pagination, Chart container, Map control, Drawer,
Modal, Tooltip, Toast, Skeleton. These exist in the product and are specified in
`DESIGN_SYSTEM.md` §7 but are **not yet drawn as component sets**. Extending the library is
the largest remaining Figma task.

---

## 5. Usage rules

1. **Severity badge always prints its band.** No swatch-only severity anywhere.
2. **`Empty` always explains why**, not just "no data".
3. **`ErrorState` always offers retry** when the failure is a fetch.
4. **A panel is the unit of loading.** Screens compose panels; a panel never shows another
   panel's skeleton.
5. **Focus ring is never removed.** 2px `--c-focus`, 2px offset.
6. **One primary action per view head.**
7. **Destructive actions (case delete, item remove, situation merge/split) require
   confirmation** — this is a proposal where the app currently has none (see
   `DESIGN_DECISIONS.md` D-5).

---

## 6. Anti-patterns observed in the product (do not propagate)

- 9px filter labels (F-05).
- Status conveyed by row tint alone in Alerts (F-06).
- Two simultaneous "current page" signals in Analyse (F-04).
- Ad-hoc breakpoint values per stylesheet (F-11).
