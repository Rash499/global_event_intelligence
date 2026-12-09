# GEI Design Import — Figma plugin

Rebuilds the design as **native, editable Figma objects** — not pictures:

- **25 pages**: Project Overview · Design System · Foundations · Focus & Motion · Current Application · GEOINT Severity · Viewports
  Desktop (15 frames) · Current Application States · Current Application
  Responsive · Current Application Components · Future Design Desktop /
  Responsive / Components (deliberately empty) · GEOINT Workspace (9 legacy
  states) · Responsive Designs · Interactive Prototypes · Implementation
  Specs · four Archive pages
- **24 paint styles** (`Surface/*`, `Line/*`, `Text/*`, `Accent/*`,
  `Severity/*`, `State/*`)
- **11 text styles** (`Display/*`, `Heading/*`, `Body/*`, `Metric/*`)
- **10 component sets / 49 variants** (Button, Badge, Chip, Field, Tab, Nav,
  Stat, State) — real `COMPONENT_SET`s you can instance and switch variants on
- **62 prototype hotspots** with real `ON_CLICK → NAVIGATE` reactions,
  including cross-page links into Event Investigation. Ten of them sit on the
  faithful recreation, so the flows target the recreated screens.
- **22,410 layers** — all editable, no raster

`code.js` is **self-contained**: the generated screen data is compiled into it,
so there is nothing to paste and no build step before importing.

## Why a plugin instead of the Figma API

Figma's REST API has no endpoint that creates nodes. It can read a file, post
comments, manage webhooks — but drawing into a file is only possible from a
plugin, a widget, or a human. So this is the shortest real path from "design in
the repo" to "editable layers in the file".

## Verifying before you import

```
cd docs/design
node build.js                       # regenerates code.js from the screens
node scripts/simulate-figma-plugin.mjs
```

`npm test` runs three checks:

1. **`simulate-figma-plugin.mjs`** — executes `code.js` against a mock Figma API
   and fails on a bad resize, an arc reaching `vectorPaths`, a NaN coordinate, a
   non-string text node, unknown fonts, or fewer styles/components than expected.
2. **`check-prototype-graph.mjs`** — resolves every hotspot against real frame
   names; fails on a dead link or a duplicate frame name.
3. **`check-layout.mjs`** — measures every text node with real font metrics
   against the frame that clips it; fails on overflowing or clipped text.

3. **page coverage** — asserts all 19 expected pages exist and that no two
   pages share a title (a duplicate title makes one page unreachable).

Last run: 25 pages, 24 paint styles, 11 text styles, 49 variants in 10 component sets,
22,410 layers, 62 hotspots, 0 unresolved links, 2,185 text nodes checked,
0 layout problems, 0 errors.

## Setup — once, about one minute

1. Clone/copy this repo locally (or just the `docs/design/figma-plugin/` folder).
2. Figma **desktop** → **Plugins → Development → Import plugin from manifest…**
3. Choose `docs/design/figma-plugin/manifest.json`.

It now appears as **GEI Design Import** under *Plugins → Development*.

## Run

1. Open https://www.figma.com/design/tmnFkmakdm4lkVvbLguWpb
2. **Plugins → Development → GEI Design Import**
3. It creates three pages and builds each screen, reporting progress.

You get:

| Page | Frame | Layers |
| --- | --- | --- |
| `01-map GEOINT Workspace` | 1512 × 982 | 624 |
| `02-overview Operations Overview` | 1512 × 982 | 373 |
| `03-investigation Event Investigation` | 1512 × 982 | 369 |

The first build (superseded, kept for history) produced 1,133 editable layers — 474 text nodes, 81 vectors, the rest rectangles
and ellipses.

## Editing the design

Do **not** edit `code.js` — it is generated. Change the source, then rebuild:

```bash
cd docs/design
npm install            # once
npm run build          # rewrites svg/, json/, preview/, figma-plugin/code.js
npm test               # headless smoke test of the plugin
```

Then re-run the plugin in Figma. Re-running adds new pages; delete the old ones
first if you want a clean replacement.

## After import — what to do in Figma

- **Publish the colour styles.** The plugin draws with literal fills so it can
  be exact. Select a swatch and create styles from the values in
  [`../DESIGN-SYSTEM.md`](../DESIGN-SYSTEM.md) §2 (`--c-canvas`, `--sev-critical`,
  …) to get variables instead of hardcoded paints.
- **Frames are fixed 1512×982.** Restyle freely; if you rebuild the app from
  these, the layout invariants in DESIGN-SYSTEM.md §4 are what matter, not the
  exact pixel widths.

## What the plugin handles for you

- **Baselines.** SVG anchors text on the baseline; Figma anchors the text box at
  the top. Every text layer is shifted by `y − fontSize × 0.78`.
- **Anchors.** `middle` / `end` are resolved to x offsets.
- **Opacity.** Parent group opacity is multiplied down onto each leaf.
- **Paths.** Arcs are flattened to Béziers at build time (`flattenArcs` in
  `src/svgkit.js`) because Figma's `vectorPaths` parser rejects `A`/`a`; every
  emitted path is absolute `M`/`L`/`C`/`Z` with no duplicate vertices.
- **Fonts.** All seven faces are preloaded, with an Inter Regular fallback.

## Known limitations

- Text widths in Figma come from the real font; the mockups used the same Inter
  advance widths, so a few labels may sit 1–2 px off.
- Layer names are truncated to 42 characters.
- Vector paths use `EVENODD` winding; holes render correctly, but overlapping
  sub-paths in one icon are merged into a single vector node rather than kept
  separate.
