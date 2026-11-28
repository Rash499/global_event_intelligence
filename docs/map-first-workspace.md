# Map-first workspace

The interactive global map is the primary workspace of the platform.
After login the app opens directly on it (`initialNavState.page =
"map"` in `frontend/src/navigation/workspaceNav.js`); every other
section exists to support exploration from there.

## Application shell

`frontend/src/App.jsx` composes three shell pieces around the routed
content:

- **`components/shell/WorkspaceHeader.jsx`** — a compact 52px header:
  brand (returns to the Global Map), global search (⌘K command
  palette), provider/live status, unread-alert shortcut, Collect, and
  the account menu. On mobile it carries the Sections burger.
- **`components/shell/NavigationRail.jsx`** — the vertical navigation
  rail replacing the old horizontal navbar. 68px icon strip by
  default, expandable to 218px (choice remembered in
  `sessionStorage`), grouped Monitor / Analyse / Intelligence /
  Operate, with the Global Map visually anchored as the primary
  workspace, active indicators, alert counts and collapsed tooltips.
  Below 860px it becomes a slide-in drawer.
- **`components/shell/icons.jsx`** — the single stroke-SVG icon set
  used by the rail, header and map controls (no Unicode glyph icons).

The root is a `100dvh` column (`styles/shell.css`). Content pages
scroll inside the main column; the map workspace locks it
(`.app-root.is-map`): no footer, no page scroll — the map owns the
viewport. Leaving an investigation returns to the previous section
because event selection never changes the underlying nav page.

## Map workspace layout

`components/workspace/MapView.jsx` orchestrates the workspace;
presentational pieces live in `components/workspace/map/`:

- **`MapToolbar.jsx`** — floating grouped controls on the canvas:
  3D/2D surface switch, zoom in/out, reset, fullscreen; heatmap,
  clustering, legend, centre-on-selected; and a "More" popover with
  the country-boundaries toggle and the stored-event layer registry.
- **`MapIntelPanel.jsx`** — the contextual right panel with three
  states (below).
- The slim header row, compact filter bar, canvas, bottom timeline
  and collapsible events drawer stay in `MapView.jsx`.

Grid: `[map column | 352px intelligence panel]`; collapsing the
panel (or a selection reopening it) resizes the map via the globe's
existing `ResizeObserver` — the globe instance is never recreated.
On ≤1180px the panel overlays the map; on ≤640px a selected event's
panel becomes a bottom sheet. The events drawer (title, category,
location, severity, importance, time) collapses under the timeline.

## State ownership

One state owner per concern, all in `MapView` (navigation state
stays in the `workspaceNav` reducer):

- **Filters** — scope, precision, category, min severity (backend
  query) plus advanced min importance, min confidence and country
  (applied to the fetched rows). Markers, country dots, clusters,
  heatmap, shading, coverage counts, the events drawer and the panel
  statistics all derive from this single `visibleItems` set, so they
  cannot disagree. Active filters render as removable chips with a
  clear-all; "Open in Event Explorer" forwards category/severity via
  the existing `pendingFilters` navigation context.
- **Selection** — `selected` (event point), `selectedCountryLocal`
  (geographic context), `selectedCluster`; any selection opens the
  panel and centres the camera. List selection prefers the event's
  map point (pin or disclosed country dot); unlocated events open
  their details directly — never an invented location.
- **Time** — window presets (24h/7d/30d, custom 1–90d in Advanced),
  replay scrubber and play/pause over occurrence timestamps only.
- **Surface** — `viewMode` (globe/flat), heatmap, clustering,
  boundaries, legend, zoom/reset signals. Both surfaces receive the
  same data and selection; switching preserves filters and selection.

## Right intelligence panel

1. **Global situation** (nothing selected): counts for the filtered
   view, high-severity count, active countries, most active
   countries (click → geographic state), latest significant events,
   spatial convergence, severity legend, honest coverage, country
   shading, unpinned (country-precision) events.
2. **Selected event**: title, category, location + precision,
   coordinates, severity, importance, confidence and its
   explanation, occurrence/first-reported and last-update times,
   article / independent-source / syndicated-copy counts (duplicates
   never count as verification), summary, AI assessment, timeline,
   sources, and "Open full investigation".
3. **Selected country**: events in the current view, highest
   severity, stored events/articles/publishers and 24h/7d movement
   from `GET /countries/{code}/risk`, the country's in-view events,
   and "Open country intelligence".

## Markers, clustering, heatmap

- **Colour** = severity, **size** = importance, **pulsing ring** =
  importance ≥ 7, selected marker turns white and grows on both
  surfaces. Country-level events are smaller sky dots at backend
  display anchors, always disclosed; events without a usable
  location are never plotted.
- **Clustering** (toggleable) groups nearby low-importance pins;
  clusters never swallow high-importance events.
- **Heatmap** (toggleable) replaces pins with globe.gl's density
  layer fed the same filtered events at equal weight: brightness is
  reporting density, never severity — the legend says so.

## Honesty boundaries (unchanged)

No fabricated coordinates or statistics; country dots disclosed as
display anchors; unlocated events only in lists and coverage counts;
heatmap = counts of reporting; occurrence, publication, ingestion
and update timestamps stay distinct throughout.
