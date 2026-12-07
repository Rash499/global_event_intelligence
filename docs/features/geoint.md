# GEOINT Workspace

Status: `IMPLEMENTED`. The geographic heart of the product.
Design/refinement history: [../map-first-workspace.md](../map-first-workspace.md).

## Purpose

Present the current global situation on a map: what is happening,
where, how severe, and how well corroborated — with honest
geography (nothing plotted where it was not reported).

## User-facing functionality

- 3D globe and flat 2D map (same data, same click routing).
- Focused filters: scope (all/major), location precision, category,
  and window presets (24h/7d/30d). Historical view uses an as-of date
  and the selected window; live updates pause until returning to Live.
  Additional provider layers remain available in the map toolbar.
- Colour = severity, size = importance, pulsing ring = importance ≥ 7.
  Cluster markers group nearby low-importance pins; the heatmap
  layer shows reporting density (labelled as counts, not severity).
- Country shading by worst severity per country; country-level
  events shown as disclosed per-event dots at display anchors.
- A sticky intelligence panel beside the map with four context
  states (global situation, selected event, selected country,
  selected cluster) — metric cards, fact rows, and for events the
  full detail with sources and images.
- Events drawer below the map on the same filtered set; the whole
  workspace is an ordinary scrolling page (plain wheel scrolls,
  Ctrl/Cmd+wheel zooms the globe; hint on the canvas).

## Implementation

- Frontend: `frontend/src/components/workspace/MapView.jsx` (state
  owner) + `map/MapToolbar.jsx`, `map/MapIntelPanel.jsx`,
  `components/Globe.jsx`, `components/globe/FlatMap.jsx`,
  `components/globe/mapPoints.jsx` (canonical score accessors).
- Backend: `GET /api/map/events` (markers + `country_shading` +
  coverage counters), `GET /api/spatial-convergence`.

## Database and external dependencies

`events`, `event_locations`, `articles` (map selects carry
`image_url`, engagement counts). No external map tiles: globe.gl
renders local geometry; no third-party map service is called.

## Tests

`MapView.test.jsx`, `map/MapIntelPanel.test.jsx`,
`globeColors.test.jsx`, clustering/points suites, and Playwright
(scroll, event-click→details, responsive sweep, mobile sheet).

## Known limitations

- The canvas is viewport-sized by design, so total page scroll is
  modest at any window size (by design — the map owns the first
  screen).
- Country shading reflects stored reporting density, not real-world
  prevalence; unlocated events exist only in lists and coverage
  counters.
