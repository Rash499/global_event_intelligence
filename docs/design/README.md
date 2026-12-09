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

**Status update (2026-11-30, second):** this folder now also contains a faithful
recreation of the *current application*, built from a source audit rather than
from the design system. See [`FIGMA-SCREEN-INVENTORY.md`](FIGMA-SCREEN-INVENTORY.md)
(audit) and [`FIGMA-QA-REVIEW.md`](FIGMA-QA-REVIEW.md) (independent review).
Nothing here has been imported into Figma; the file is still empty.

| Path | What it is |
| --- | --- |
| [`UX-AUDIT.md`](UX-AUDIT.md) | Measured audit of the shipped UI: colour/type/breakpoint/a11y counts per workspace, findings, and the phased roadmap |
| [`DESIGN-SYSTEM.md`](DESIGN-SYSTEM.md) | The written system: colour roles, type scale, layout invariants, component rules, contrast tables, migration plan |
| `src/theme.js` | **Source of truth.** Every token, in one file |
| `src/svgkit.js` | Dependency-free SVG builder + real font-metric text measurement |
| `src/chrome.js` | Header, navigation rail, brand mark — shared by all screens |
| `src/components.js` | Buttons, chips, panels, stat tiles, score rows |
| `src/world.js` | Reads `frontend/public/world.geojson` and reproduces the app's equirectangular projection, so the mockups show the real continents |
| `src/appShell.js` | The **application's** chrome (52px header, 68/218px rail, app components) — distinct from `src/chrome.js`, which is the design system's |
| `src/screens/currentApp.js` | Faithful recreation of every audited application screen |
| `src/screens/appPages.js` | Page composition for pages 00 / 02 / 02b / 03 / 08 |
| `src/screens/components.js` | Page 04 component specimens, and the empty 05–07 future pages |
| `src/screens/focusMotion.js` | Page 01c — focus rings, map focus, reduced motion |
| `src/screens/viewports.js` | Page 07b — the eight-viewport matrix |
| `src/screens/geointSeverity.js` | Page 02b — severity bands and app drift |
| `src/screens/shellNav.js` | Page 00b — shell anatomy, route inventory, IA |
| `src/screens/operate.js` | Page 06 — Operate and Alerts state coverage |
| `src/screens/analyseScreens.js` | Page 08b — Analytics, Situations, Cases |
| `src/screens/` | One file per screen |
| `svg/` | Generated vector screens (committed — editable, diffable) |
| `preview/` | Generated PNGs for docs and review |
| `json/` | Generated layer trees consumed by the Figma plugin |
| `tokens.css` | Generated CSS custom properties, ready to drop into `frontend/src/styles/` |
| `figma-plugin/` | Self-contained plugin that rebuilds the screens as native Figma layers (`code.js` is generated and committed — nothing to paste) |

## Pages

| Page id | Title | Frames | What it holds |
| --- | --- | --- | --- |
| `00b-shell-navigation` | Application Shell & Navigation | 1 | Shell anatomy, 4 widths, 5 nav states, complete route inventory from App.jsx, IA tree |
| `00-project-overview` | Project Overview | 1 | Index, coverage counts, and what this file is not |
| `01-design-system` | Design System | 1 | 24 paint styles, 11 text styles, 10 component sets (49 variants) |
| `01b-foundations` | Foundations — Variables, Spacing, Themes | 1 | 21 primitives, 26 semantic tokens, 4pt scale, radii, elevation, dark + light themes, 5 grids |
| `01c-focus-motion` | Focus & Motion — Accessibility States | 1 | Focus rings on 4 surfaces, focus over the map with tab order, 6 interaction states in context, reduced-motion equivalents |
| `02b-geoint-severity` | GEOINT Severity System | 1 | 6 bands from the backend's own cut-offs, one token traced across 5 surfaces, greyscale proof, measured app drift |
| `08b-analyse-screens` | Analyse — Overview, Situations, Cases | 3 | Analytics Overview, Situations and Cases at full fidelity, plus the 12-section rail constraint and open decision D-1 |
| `06-operate-states` | Operate & Alerts — States | 10 | Five Operate workspaces + Alerts: default at scale, then loading/empty/error as 1:1 crops |
| `07b-viewports` | Viewport Matrix — Eight Sizes | 8 | 1920/1440/1366/1024/768/430/390/375, each reflowed, plus a spec table |
| `02-current-desktop` | Current Application Desktop | 15 | Every audited screen at 1512×982 |
| `02-states` | Current Application States | 4 | Loading / empty / error **in situ**, not just as specimens |
| `03-current-responsive` | Current Application Responsive | 5 | Tablet, two phone maps, phone events, phone investigation |
| `04-current-components` | Current Application Components | 19 | 34 components with their real states |
| `05-future-modules` | Future Design — Proposed Modules | 3 | **Proposed**: Situations, Cases, Analysis Assistant. Badged, never mixed with the recreation |
| `05/06/07-future-*` | Future Design (placeholders) | 0 | **Deliberately empty** until pages 02–04 are approved |
| `02-geoint-states` | Current Application — GEOINT States | 9 | Earlier design-system exploration, kept as reference |
| `07-responsive` | Responsive Designs | 5 | Earlier responsive exploration |
| `08-prototypes` | Interactive Prototypes | 11 | Flow index with launch hotspots |
| `09-specs` | Implementation Specs | 1 | Grid, spacing, semantics, states, type scale |
| `09-archive-*` | Archive | 4 | The original three mockups + login, superseded |

## Screens (original three mockups — now archived)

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

That produces 25 pages and 22,410 editable layers. Details:
[`figma-plugin/README.md`](figma-plugin/README.md).
