# GEOINT_DESIGN_SPECIFICATION.md

**The Global Map workspace — layout, interaction, states, space allocation**
Route: `map` · View: `MapView` · Default page · Full-bleed, no `PageFrame`

Cross-references: `DESIGN_AUDIT.md` F-03/F-07, `SCREEN_DESIGN_SPECIFICATIONS.md` §1,
`DESIGN_SYSTEM.md` §2.3 for the severity scale.

---

## 1. The layout decision, and what it replaced

The brief's first concern is that the map occupies insufficient space. **On the current
build it does not**, and this section records the measurements so the claim is checkable
rather than asserted.

```
At 1440 × 900, rail collapsed:
  workspace width        1440 − 68 rail − 16 gutters = 1356
  map column             1356 − 332 dock − 8 gap    = 1016   → 75% of workspace
  dock column            332                                → 24%
  canvas height          clamp(560, 100dvh − 132, 1040) = 768 → 85% of viewport
```

The map is the page. The dock is a column *beside* it, not a grid of cards *around* it. This
is the map-first requirement satisfied by construction: `.ws-map-grid` is a two-column grid
whose first column is `minmax(0, 1fr)`.

**Rule:** nothing may be added between the canvas and the viewport edge. Any future control
that needs persistent space must take it from the dock or overlay the canvas — never shrink
the map's column.

---

## 2. Structure

```
<main class="ws-view ws-map ws-map-view">
  <header class="ws-view-head">           view title, mode switch, actions
  <div class="ws-filter-bar">             filters + active-filter chips
  <div class="ws-map-grid">               ← is-panel-collapsed when dock closed
    <div class="ws-map-main">
      <div class="ws-map-canvas">
        <div class="globe-stage" role="status">   globe / flat map
        map controls (zoom, home, projection, fullscreen)
        legend
      <div class="ws-events-drawer">      (was under the canvas; now in the dock)
    </div>
    <MapDock>                             ← tab strip + panels, collapsible
      Events · Intel · Summary
    </MapDock>
  </div>
</main>
```

`MapDock` owns only the tab strip, the collapse affordance and keyboard behaviour; each panel
keeps its own markup. Tabs are passed as data, so which panels exist is a caller decision.

The events list was **moved from under the canvas into the dock** so the list and the map
cannot show different slices of the same filter set. That is the single most important
structural correction in the workspace and it should be preserved.

---

## 3. Map interactions

Only interactions that exist are specified.

| Interaction | Behaviour | Evidence |
| --- | --- | --- |
| Rotate / pan / zoom globe | pointer drag + wheel; zoom controls also present | `Globe.jsx` |
| Toggle flat map / globe | projection control | `FlatMap.jsx` |
| Select event marker | opens Event Investigation (`event/:id`) | `App.jsx:372` |
| Select country | opens Country (`country/:code`) | `App.jsx:351` |
| Cluster expand | markers cluster until zoom threshold | `useEventRings.jsx` |
| Heat layer | toggled from the layer control | `MAP_LAYERS` |
| Weather mode | mode switch → weather points + briefs | `MapView` mode |
| Timeline scrub | narrows the visible window | `timeline()` |
| Filter by category / severity / scope / precision | filter bar + chips | `ws-filter-bar` |
| Collapse dock | `aria-expanded` button; grid becomes `is-panel-collapsed` | `MapDock` |
| Keyboard | dock tablist roving arrows, Home/End | `MapDock` |

**Not present, therefore not designed:** layer reordering, per-layer opacity, drawing tools,
custom geographic selection, marker declutter settings, saved map views.

---

## 4. Markers and severity

Markers must be legible at a glance and distinguishable without colour:

- **Size** encodes severity band (two steps) in addition to hue.
- **Ring** marks the selected event; the ring is a second visual channel.
- **Cluster** shows a count, not a colour.
- **Unassessed** uses the neutral `--sev-unassessed` and must be visually distinct from
  Minimal (`--sev-minimal`), which it currently is not at small sizes.

**Finding F-07 applies here most sharply:** `#54697C` on the overlay surface (2.69:1) is where
an unassessed chip in a marker tooltip will sit. Use `#6A8199`.

The legend lists all six bands with their **names**, never swatches alone.

---

## 5. Supporting panels

The dock has three tabs in events mode (`Events`, `Intel`, `Summary`) and the weather tab in
weather mode.

### 5.1 Events
- The in-view event list, filtered by the same state as the map.
- Shows count in the tab label (`Events · 42`).
- Empty state: "No events match the current filters."
- Rows are the same `EventRow` used elsewhere — consistency by reuse, not by imitation.

### 5.2 Intel (`MapIntelPanel`)
- The existing intelligence panel: selected event or country summary, with source notes.
- Must not obscure the map — it lives in the dock column, so it cannot.

### 5.3 Summary
- Roll-up of the current view: counts by band, by category, by country.
- This is the only place a user sees "what am I actually looking at" in aggregate.

**Panel rules**
1. Never overlay the canvas except as a deliberate, dismissible sheet below 900px.
2. Every panel that can be empty has a written empty state, not a blank area.
3. Every panel that reads from the API shows `UpdatedAt` where the data supports it.

---

## 6. Map states

Nine are drawn in the Figma source (`02-geoint-states`) and are the required set:

| # | State | What the design must show |
| --- | --- | --- |
| 1 | Default | globe with markers, dock on Events, legend at rest |
| 2 | Event selected | selected ring + Intel tab populated |
| 3 | Multiple filters | chips visible, counts reduced, "clear" affordance |
| 4 | Empty results | map intact, dock shows the written empty state |
| 5 | Initial loading | `globe-stage role="status"` + skeleton in the dock |
| 6 | Load error | error panel with retry, map chrome intact |
| 7 | Fullscreen map | dock collapsed, legend repositioned, exit control |
| 8 | Expanded panel | dock at max width, map still ≥ 60% |
| 9 | Timeline focused | scrubber active, window stated in text |
| 10 | Palestinian Territories | the labelling edge case the product must handle |

State 4 is the design test that matters: **the map must remain the primary object even when
there is nothing to plot.** A full-page empty state would be wrong here.

---

## 7. Space allocation rules

| Element | Budget | Rationale |
| --- | --- | --- |
| Canvas column | ≥ 60% of workspace at every width | It is the product |
| Dock | 300–332px (272–296 at 1180) | Enough for a list row and a KPI pair |
| Legend | ≤ 168px wide, bottom-left | Fixed, never grows with band count |
| Filter bar | one row, wraps to two below 1180 | Never a tall panel above the map |
| Timeline | ≤ 64px tall | Present, not dominant |

Below 900px the dock becomes a bottom sheet with `max-height: 72dvh` and the canvas keeps
`clamp(420px, 62dvh, 640px)` — the map is never the smaller half.

---

## 8. Responsive behaviour

| Width | Rail | Dock | Canvas |
| --- | --- | --- | --- |
| ≥1400 | 218 | docked 300–332 | `100dvh − 132`, min 560 |
| 1180–1399 | 232 | docked 272–296 | same |
| 900–1179 | 68 | docked; grid stays 2-col | same |
| 600–899 | 68→bottom bar | bottom sheet | `62dvh`, min 420 |
| <600 (390) | bottom bar | sheet, `72dvh` cap | `100dvh − 210`, min 380 |

**Unverified:** none of these was rendered in a browser. They are read from
`geoint-layout.css` media queries at 1180 / 900 / 600 / 480.

---

## 9. Usability improvements

| # | Improvement | Kind | Priority |
| --- | --- | --- | --- |
| G-1 | Legend states that severity is an ordinal band, not a continuous scale | Improvement | P2 |
| G-2 | Selected marker gets an accessible name announced on change (`aria-live`) | Improvement | P2 |
| G-3 | `sevUnassessed` → `#6A8199` on overlay surfaces | Improvement | P2 |
| G-4 | Trail in the view head for event → country → event | Improvement | P1 |
| G-5 | Persist dock tab across visits (currently resets) | Improvement | P3 |
| G-6 | Cluster count expressed as text in the accessible name, not just visually | Improvement | P2 |
| G-7 | Saved map views (camera + filters) | **Proposal** | P3 |

G-7 is the only item here that needs new capability, and it is explicitly marked.

---

## 10. Performance-aware constraints

The workspace already renders Three.js, clusters, a heat layer, weather points and a timeline
simultaneously. Design rules that keep it viable:

- Controls are compact icon buttons, not labelled toolbars.
- The legend does not animate.
- Panels load independently; a slow Intel panel must not block the canvas.
- No shadows or blur on the canvas overlay layer.
- Animation is limited to marker pulse and the loading bar, both ≤2.4s, both with
  reduced-motion equivalents.
