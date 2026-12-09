# RESPONSIVE_DESIGN_GUIDELINES.md

**Desktop, tablet and phone behaviour for the whole application.**

> **Verification status: unverified in a browser.** No browser was available in this
> environment (Playwright CDN unreachable, no system Chromium). Everything below is derived
> from the shipped CSS media queries and the layout rules in `frontend/src/styles/`. Treat it
> as a specification to test, not as a report of observed behaviour.

Cross-references: `RESPONSIVE_DESIGN_MATRIX.md` (earlier matrix, per-frame detail),
`GEOINT_DESIGN_SPECIFICATION.md` §8.

---

## 1. Target viewports

The brief's eight, grouped into the five breakpoints the system should consolidate on:

| Family | Viewports | Breakpoint |
| --- | --- | --- |
| Desktop | 1920×1080 · 1600×900 · 1440×900 · 1366×768 | ≥1400 / 1180–1399 |
| Tablet | 1024×768 · 768×1024 | 900–1179 / 600–899 |
| Phone | 390×844 · 375×812 | <600 |

Priority is desktop. This is an analytical platform; the phone layout is a monitoring and
triage surface, not a replacement.

---

## 2. Shell behaviour

| Width | Header | Rail | Content |
| --- | --- | --- | --- |
| ≥1400 | 52px | 218px labelled | `PageFrame` gutter |
| 1180–1399 | 52 | 232px labelled | gutter narrows |
| 900–1179 | 52 | 68px icons only | full width |
| 600–899 | 52 | 68px icons | single column |
| <600 | 52 | bottom bar, 5 items max | single column, edge-to-edge |

Below 600 the rail becomes a bottom bar because a 68px icon strip on a 390px screen costs 17%
of the width for no capacity gain.

---

## 3. Module matrix

Current state per module, honestly:

| Module | ≥1180 | 900–1179 | 600–899 | <600 | Status |
| --- | --- | --- | --- | --- | --- |
| Map | 2-col, docked panel | 2-col, narrower dock | bottom sheet | full-screen map + sheet | **Covered**, breakpoints in `geoint-layout.css` |
| Events | filter grid 3-col | 2-col | 1-col | stacked rows | **Covered** (`events-dashboard.css`) |
| Overview | 2–3 panel cols | 2 | 1 | 1 | **Partial** — generic rules |
| Analytics | KPI row 4 | 2 | 1 | 1 | **Partial** |
| Countries | table + panel | stacked panel | 1-col | cards | **Partial** |
| Entities | table + graph | stacked | 1-col | cards | **Partial** |
| Historical | facets + list | drawer facets | drawer | drawer | **Partial** |
| Alerts | list + rules | stacked | 1-col | cards | **Partial** |
| Reports / Providers / System / Evaluation | 2-col grids | 2-col | 1-col | 1-col | **Partial** |
| Situations / Cases | list + detail | stacked | 1-col | cards | **Partial** |
| Auth | centred card | card | card | full-width card | **Covered**, tested |

"Partial" means the layout collapses through generic `max-width` rules rather than designed
behaviour. That is finding **F-10**.

---

## 4. Per-concern rules

### 4.1 Panels
- ≥1180: side-by-side where the second panel is a detail of the first selection.
- <1180: the detail panel moves below the list and scrolls into view on selection.
- <600: the detail panel becomes a full-height sheet.

### 4.2 Tables
- ≥900: full table.
- 600–899: drop non-essential columns (metadata, secondary counts) before shrinking type.
- <600: each row becomes a stacked card; the row's primary identifier stays first.

**Type is never reduced below 10.5px to fit a table.** If it does not fit, drop a column.

### 4.3 Maps
- Never below 380px tall.
- At 600–899 the canvas takes `clamp(420px, 62dvh, 640px)` and the dock is a sheet beneath it.
- The legend collapses to an expandable chip below 900.

### 4.4 Filters
- ≥1180: one row, wraps to two.
- <1180: chips row plus a "Filters" disclosure.
- <600: a filter sheet with a count badge on the trigger (`filterSheet` exists in the source).

### 4.5 Typography
- No size changes except the H1 stepping 23 → 20px below 600.
- Line-height is never reduced to save space.

### 4.6 Scrolling
- One scroll container per region. The page scrolls; a panel with fixed height scrolls internally.
- The map workspace is the exception: the page does not scroll, the dock does.

### 4.7 Hit targets
- ≥900: 32×32 minimum.
- <900: 44×44 minimum for every interactive control.

---

## 5. What cannot be represented on a phone

Stated because the brief asks for it explicitly, and because pretending otherwise produces
designs that ship broken:

1. **The map workspace's docked panel.** A 332px column beside a map is not possible at 390px. It becomes a sheet; the map and the panel are never visible together.
2. **Side-by-side country comparison.** Two indicator breakdowns at once need ≥900px. On phone, comparison is sequential.
3. **Wide event tables.** Five columns do not fit; the phone shows a card per event with the essential four fields.
4. **The entity graph.** Touching nodes at 390px is not reliable; the phone offers the list and the claims, not the graph.
5. **Timeline scrubbing.** A 64px scrubber with date granularity is not operable by touch at 390px; the phone uses preset windows.

For each of these the phone design should say so in the interface rather than silently omit
the capability.

---

## 6. Testing checklist

Each viewport, each module: no horizontal scroll · no clipped text · no overlapping
components · primary action visible without scrolling · map ≥ 380px · every tap target ≥ 44px
(≤899) · focus order follows visual order.

**This checklist has not been executed.** It is the procedure that closes F-10.
