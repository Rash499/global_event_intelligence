<!-- docs-check: historical — earlier 9-page build. Figures below are that record's, not current. -->
# GEOINT Workspace — delivery report

Date: 2026-11-30
File: `global_event_intelligence` — `tmnFkmakdm4lkVvbLguWpb`
https://www.figma.com/file/tmnFkmakdm4lkVvbLguWpb/global_event_intelligence

---

## 0. Read this first: what is and is not verified

**Nothing has been imported into Figma by me.** I re-checked the connected Figma
app again this session — it exposes 24 tools: `get_file`, `get_file_nodes`,
`get_file_meta`, `get_comments`, `post_comment`, `post_comment_reaction`,
`delete_comment`, `delete_comment_reactions`, `get_file_components`,
`get_file_styles`, `get_component`, `get_style`, `get_images`,
`get_dev_resources`, `delete_dev_resource`, `get_image_fills`,
`get_file_versions`, `get_team_*`, webhooks, `validate_credential`.

**There is no create-node tool, and Figma's REST API has no endpoint that
creates nodes.** Phase 1 step 1 — "run the plugin in the actual Figma file" —
cannot be performed from this session. Every claim below about the Figma *file*
would be false, so none is made.

What I did instead: built the artwork, built the importer that creates it, and
verified both mechanically. The verification is real and reproducible; the
Figma file is still empty until you run the plugin.

State of the file, read this session (version `2428053206972719546`):

```
Document
└── "Page 1" (CANVAS)          ← no children
components: {}   styles: {}   componentSets: {}
```

### What "verified" means below

| Check | How | Result |
| --- | --- | --- |
| Plugin runs to completion without throwing | `scripts/simulate-figma-plugin.mjs` executes `code.js` against a mock Figma API and fails on bad resizes, NaN coordinates, arcs in `vectorPaths`, unknown fonts, or missing styles/components | **PASS** — 9 pages, 9,287 layers, 0 errors |
| Every prototype link resolves | `scripts/check-prototype-graph.mjs` resolves all 52 hotspots against real frame names | **PASS** — 0 unresolved, 0 duplicate frame names |
| No clipped or overflowing text | `scripts/check-layout.mjs` measures 944 text nodes with real font metrics against their clipping frame | **PASS** — 0 problems |
| The artwork looks right | rendered to PNG with resvg and inspected at 1× | visible in `preview/` |

Run all three with `npm test` in `docs/design`.

**Not verified: how it looks inside Figma.** Font fallback, style binding and
prototype transitions can only be confirmed after import. Treat the first run
as a review pass, not a final state.

---

## 1. Pages and frames created

Nine pages, in the brief's order. `docs/design/figma-plugin/code.js` builds them
in one run.

| # | Page | Size | Layers | What it holds |
| --- | --- | --- | --- | --- |
| 1 | Design System | 1512×2400 | 149 | colour/type reference boards + component library |
| 2 | GEOINT Workspace | 4776×3616 | 7,242 | **nine states of the workspace**, captioned |
| 3 | Workspace (reference) | 1512×982 | 624 | the original single-screen mock, kept for comparison |
| 4 | Operations Overview | 1512×982 | 373 | existing screen, re-imported |
| 5 | Event Investigation | 1512×982 | 369 | cross-page prototype destination |
| 6 | Login | 1280×860 | 141 | existing screen |
| 7 | Responsive Designs | 2076×1500 | 1,473 | tablet 1024, mobile 390 ×2, breakpoint table |
| 8 | Interactive Prototypes | 1528×1560 | 207 | 11 flow cards + wire inventory |
| 9 | Implementation Specs | 1576×1880 | 295 | grid, spacing, radius, semantics, states, type |

Pages 4–6 are imported so the file is complete, but they are **not** part of
this engagement's design work: Monitoring (Alerts / Live Events),
Investigation (Entity / Evidence), Intelligence Analysis and Operations &
Administration **do not exist yet**. See §6.

### The nine workspace states (page 2)

Each is a named, clipped frame — `2.1 Default` … `2.9 Timeline focused` — with
a caption card stating what to look at. All nine are produced by **one**
function (`src/workspace.js`), parameterised. They are not nine copies.

1. **Default** — nothing selected; the panel teaches how to read the map.
2. **Event selected** — viewport zooms to the Levant; callout pinned to the marker.
3. **Multiple filters** — five active chips, layer panel open, 6h window.
4. **Empty results** — query echoed back, one exit action, count reads 0.
5. **Initial loading** — skeletons, named step, "2 of 4 · events".
6. **Load error** — 503 named with time, filters preserved, retry + system health.
7. **Fullscreen map** — chrome dropped, toolbar/legend/selection kept, 400px overlay panel.
8. **Expanded panel** — 460px panel with the inline evidence trail.
9. **Timeline focused** — 12h window selected, playback state, country panel.

---

## 2. Components and variants

Created as real Figma objects on page 1: **24 paint styles, 11 text styles,
10 component sets containing 38 variants.**

| Component set | Variants | Variant axis |
| --- | --- | --- |
| Button/Primary | 5 | Default, Hover, Focus, Disabled, Loading |
| Button/Secondary | 3 | Default, Hover, Disabled |
| Badge/Severity | 6 | the five bands + **Unassessed** |
| Badge/Status | 5 | Healthy, Degraded, Failed, Idle, Disabled |
| Chip/Filter | 3 | Default, Active, Hover |
| Field/Input | 3 | Default, Focus, Error |
| Tab/Panel | 3 | Default, Selected, Hover |
| Nav/Item | 3 | Default, Active, Hover |
| Stat/Tile | 4 | tone variants |
| State/Empty | 3 | Empty, Loading, Error |

Screens **bind to these styles**, not to copied hex values: `el.textStyleId` and
`el.fillStyleId` are assigned by name after page 1 is built, so editing
`Severity/Critical` updates every screen that uses it.

Colour semantics (unchanged, now enforced by the spec page):

- **Accent** (`#42C9FF`) — interactive chrome only, never data.
- **Severity** — the only scale that means "how bad". Five bands, plus
  `Severity/Unassessed` for a null score (which is **not** "minimal").
- **State** — process health, deliberately a different hue space.
- A band is always spelled out next to its colour; single-source events use a
  **hollow ring** so a lone unconfirmed report never reads as corroborated.

---

## 3. Prototype interactions

**52 hotspots** on page 2, imported as invisible frames with real
`ON_CLICK → NAVIGATE` reactions and a 250ms dissolve.

| # | Flow | State path |
| --- | --- | --- |
| 01 | Open the workspace | → 2.1 |
| 02 | Select an event on the map | 2.1 → 2.2 |
| 03 | Select an event from the list | 2.1 → 2.2 (per-row hit areas) |
| 04 | Open / expand the intelligence panel | 2.2 → 2.8 → collapsed back |
| 05 | Apply map filters | 2.1 → 2.3 |
| 06 | Reach an empty result | 2.3 → 2.4 |
| 07 | Change the timeline window | 2.1 → 2.9 |
| 08 | Switch map layers | 2.1 → 2.3 (layers open) |
| 09 | Enter / exit fullscreen | 2.1 → 2.7 → 2.1 |
| 10 | Event → investigation | 2.2 → **3.1 Event Investigation** (cross-page) |
| 11 | Loading and error | 2.1 → 2.5 / 2.6 → 2.1 |

Pages 4–5 (`Loading`, `Error`) are full-frame hotspots, so clicking anywhere
advances them — a loading state that cannot be dismissed is a trap.

Page 8 provides 11 launch cards; each is a hotspot to its target frame, so a
reviewer can start any flow from one page.

---

## 4. Responsive layouts

Page 7. These are re-layouts, not shrunk desktop art.

| | Desktop 1512 | Tablet 1024 | Mobile 390 |
| --- | --- | --- | --- |
| Navigation | 64px icon rail | 56px icon rail | 5-tab bottom bar |
| Map | 62% of width, docked | full width, 39% height | full width, 39% height |
| Intel panel | docked right, 360/460 | bottom sheet, 176px | sheet from 150px, scrim |
| Filters | inline chip row | chip row + sheet | 2 chips + 44px button |
| Event list | 8 columns, 5 rows | 3 columns in sheet | cards, 4 visible |
| Timeline | docked strip | strip above sheet | hidden, window in header |
| Touch targets | 32px | **44px min** | **44px min** |
| Legend | open card | open card | collapsed chip |

Every band is computed from the frame height, and the row/card counts are
derived from the space left, so nothing is clipped at any breakpoint.

---

## 5. Bugs found and fixed by the checks

Several of these were invisible in the PNG and only surfaced because the
checker measured real font metrics:

- **Relative SVG paths were read as absolute.** `l4 9h-8` became a vertex near
  the origin — a NaN path and 18 rejected shapes. `toVectorData` now resolves
  every command against the current point.
- **Cluster severity arcs used SVG `A` commands**, which `vectorPaths` rejects.
  Now emitted as cubic Béziers.
- **Event rows overflowed a 236px drawer** (content ran to 280px, so the last
  row was genuinely clipped). Row count is now derived from `drH`.
- **Panel content overflowed at 460px** — linked events ran 36px past the
  panel. Bands are now measured and optional blocks admitted only if they fit.
- **List columns were hard-coded** for a 1088px list and broke at 460px panel.
  Now proportional, with AGE right-aligned.
- **Sections were double-offset** — children carried absolute coordinates but
  sat inside a translating frame, so map chrome moved twice.
- **Graticule endpoints landed thousands of px outside the frame**, breaking
  the rasteriser's bounding box. Clipped in geometry, not just by the frame.
- **Concave countries clipped at a viewport edge produced bowtie rings.** Now
  culled or clipped with a self-intersection check.
- **Russia crossed the antimeridian** and filled as a vertical band. Rings are
  now unwrapped to the nearest 360° copy of their circular mean.
- **The `≥` glyph is not in the self-hosted Inter subset** and rendered as a
  tofu box. Comparisons are spelled `8.5+`.
- **The scale bar reported ~40,975 km** — it was multiplying the whole planet's
  span. Now derived from km-per-pixel of the viewport.

---

## 6. Outstanding work and known limitations

### Not built

| Deliverable | Status |
| --- | --- |
| Monitoring: Operations Overview, **Live Events, Alerts** | overview exists; the other two do not |
| Investigation: Event Investigation exists; **Entity Intelligence, Evidence/source detail** | not built |
| Intelligence Analysis: **Country Intelligence, Historical Intelligence, Reports** | not built |
| Operations & Admin: **Data Providers, Evaluation, System Health** | not built |
| Country-selected workspace variant | the panel mode exists (`2.9` shows a country), no dedicated frame |
| Multi-select workspace variant | panel mode exists, no dedicated frame |
| Prototypes outside the workspace (nav, reports) | flows 01–11 only |

That is roughly half the brief's screen list. I would rather name it than pad
the page count.

### Limitations of the approach

1. **It is a plugin, not a live connection.** Each iteration needs a rebuild and
   a re-run; the plugin is idempotent only for styles and components, not for
   frames — re-running creates a second set of pages. Delete the old pages first.
2. **No Auto Layout.** Positions are absolute, computed from real font metrics.
   That renders exactly as measured, but resizing a frame in Figma will not
   reflow it. Converting the toolbar, panel rows and chips to Auto Layout is the
   right next step and is not done.
3. **The mock data is illustrative.** `src/data/sampleEvents.js` is 45 events
   with plausible places and scores, labelled "Sample data" on every frame. It
   is not a real feed and does not claim to be.
4. **I cannot see the result in Figma.** Font fallback and prototype transitions
   are unverified until you run it.

### How to import (~1 minute)

1. `cd docs/design && node build.js` (already built; `code.js` is 3.3 MB)
2. Figma → **Plugins → Development → Import plugin from manifest…** →
   `docs/design/figma-plugin/manifest.json`
3. Run it. Nine pages appear as native, editable layers.
4. In Presentation mode, start from page 8 and click any flow card.

If anything looks wrong after that first run — fonts, a missing frame, a
transition — tell me what you see and I will fix the generator.
