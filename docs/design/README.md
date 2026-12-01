# Design

Design sources for Global Event Intelligence, and the specs behind the Figma
file.

**Status update (2026-11-30):** this folder is no longer proposal-only. The
generated `tokens.css` is now installed at `frontend/src/styles/tokens.css` and
imported first by the app, so the tokens below are live. `src/theme.js` remains
the single source of truth: edit it, run `npm run tokens`, and copy the result
into `frontend/src/styles/`. `frontend/src/services/palette.jsx` mirrors the
same values for Three.js and canvas code, and
`frontend/src/services/palette.test.jsx` fails the build if the two drift.

| Path | What it is |
| --- | --- |
| [`UX-AUDIT.md`](UX-AUDIT.md) | Measured audit of the shipped UI: colour/type/breakpoint/a11y counts per workspace, findings, and the phased roadmap |
| [`DESIGN-SYSTEM.md`](DESIGN-SYSTEM.md) | The written system: colour roles, type scale, layout invariants, component rules, contrast tables, migration plan |
| `src/theme.js` | **Source of truth.** Every token, in one file |
| `src/svgkit.js` | Dependency-free SVG builder + real font-metric text measurement |
| `src/chrome.js` | Header, navigation rail, brand mark — shared by all screens |
| `src/components.js` | Buttons, chips, panels, stat tiles, score rows |
| `src/world.js` | Reads `frontend/public/world.geojson` and reproduces the app's equirectangular projection, so the mockups show the real continents |
| `src/screens/` | One file per screen |
| `svg/` | Generated vector screens (committed — editable, diffable) |
| `preview/` | Generated PNGs for docs and review |
| `json/` | Generated layer trees consumed by the Figma plugin |
| `tokens.css` | Generated CSS custom properties, ready to drop into `frontend/src/styles/` |
| `figma-plugin/` | Self-contained plugin that rebuilds the screens as native Figma layers (`code.js` is generated and committed — nothing to paste) |

## Screens

| # | Screen | Frame | Layers | Mirrors |
| --- | --- | --- | --- | --- |
| 01 | GEOINT Workspace | 1512 × 982 | 624 | `components/workspace/MapView.jsx` |
| 02 | Operations Overview | 1512 × 982 | 373 | `components/workspace/OverviewView.jsx` |
| 03 | Event Investigation | 1512 × 982 | 369 | `components/workspace/EventInvestigation.jsx` |

## Build

```bash
npm install          # @resvg/resvg-js (PNG rendering only)
npm run fonts        # convert @fontsource woff2 → ttf (PNG rendering only)
npm run build        # svg/ + json/ + preview/ + figma-plugin/code.js
npm test             # headless smoke test of the Figma plugin
npm run tokens       # tokens.css
```

SVG and JSON output need no dependencies — they are pure string generation.

## Content is real, not lorem ipsum

Every figure, label and vocabulary item is drawn from the repository:

- Severity bands, colours and thresholds come from
  `frontend/src/services/format.jsx` (`SEVERITY_BANDS`).
- The 16 categories and their subcategories come from
  `backend/app/intelligence/taxonomy.py` (`TAXONOMY`, version 1.0).
- Navigation groups and section names come from
  `frontend/src/navigation/workspaceNav.js`.
- Layout, panel states and copy tone follow
  [`../map-first-workspace.md`](../map-first-workspace.md) and
  [`../architecture/frontend-architecture.md`](../architecture/frontend-architecture.md).
- Sample events, countries and counts are **illustrative placeholders**; the
  shapes and fields match the API contracts, the numbers do not describe real
  incidents.

## Figma

Target file: `Untitled` — https://www.figma.com/design/tmnFkmakdm4lkVvbLguWpb

The file is empty, so there is nothing to reconcile against.

**Figma's REST API cannot create nodes** — reading, commenting and webhooks are
all it offers — so the import runs as a plugin:

1. Figma desktop → *Plugins → Development → Import plugin from manifest…* →
   `docs/design/figma-plugin/manifest.json` (one time).
2. Open the file → *Plugins → Development → GEI Design Import*.

That produces 3 pages and 1,133 editable layers. Details:
[`figma-plugin/README.md`](figma-plugin/README.md).
