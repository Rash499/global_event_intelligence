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

The root is a `100dvh` column (`styles/shell.css`). Standard workspaces
scroll inside the main column; the Global Map fills the available
viewport beneath the shared header and filters. Mouse-wheel input zooms
the map without a modifier key. Leaving an investigation returns to the
previous section because event selection never changes the underlying
nav page.

## Map workspace layout

`components/workspace/MapView.jsx` orchestrates the workspace;
presentational pieces live in `components/workspace/map/`:

- **`MapToolbar.jsx`** — floating grouped controls on the canvas:
  3D/2D surface switch, zoom in/out, reset, fullscreen; heatmap,
  clustering, legend, centre-on-selected; and a "More" popover with
  the country-boundaries toggle and the stored-event layer registry.
- **`MapIntelPanel.jsx`** — the contextual right panel with three
  states (below).

The slim header row, filter card and canvas stay in `MapView.jsx`.
The 24h/7d/30d window presets are part of the filter card.

Grid: `[map column | 352px intelligence panel]`; collapsing the
panel (or a selection reopening it) resizes the map via the globe's
existing `ResizeObserver` — the globe instance is never recreated.
On ≤1180px the panel overlays the map; on ≤640px a selected event's
panel becomes a bottom sheet. The events drawer (title, category,
location, severity, importance, time) collapses below the map.

## State ownership

One state owner per concern, all in `MapView` (navigation state
stays in the `workspaceNav` reducer):

- **Filters** — scope, location precision, category and time window
  query the backend. The map stays live and merges incoming updates.
  Markers, country dots, clusters, heatmap, shading, coverage counts,
  the events drawer and panel statistics derive from the same fetched
  rows. Active filters render as removable chips with a clear-all;
  "Open in Event Explorer" forwards the category via the existing
  `pendingFilters` navigation context.
- **Selection** — `selected` (event point), `selectedCountryLocal`
  (geographic context), `selectedCluster`; any selection opens the
  panel and centres the camera. List selection prefers the event's
  map point (pin or disclosed country dot); unlocated events open
  their details directly — never an invented location.
- **Time** — rolling window presets (24h/7d/30d) over occurrence
  timestamps.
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

## Refinement pass (post-PR #30)

- **Navigation correctness**: the rail's `countries` destination now
  has an explicit screen (it previously fell through to the overview
  default); Overview renders only its summary — the second MapView
  that made it a competing map dashboard is gone; weather mode
  toggling stays inside the map workspace (`setMode`/`weather` land
  on `map`). Regression tests cover every rail destination.
- **Marker semantics** (`components/globe/mapPoints.jsx`): severity
  (colour), importance (size), priority score (ranking) and
  confidence (numeric) are normalized in one place and never
  substituted for one another. Missing importance deliberately means
  the baseline marker size; missing severity renders neutral grey.
  Country shading now reflects worst severity, rings mark
  importance ≥ 7 with severity-coloured rings.
- **Map size**: intelligence panel is 288–316px, the events drawer
  starts collapsed, the filter card keeps its controls in a compact
  grouped row, and the workspace chrome (slim header row, timeline,
  gaps, page padding) is minimized so the canvas takes the remaining
  viewport.
- **Intelligence panel audit**: stale detail can no longer render
  under a new selection (detail is only trusted when its id matches);
  confidence reads the canonical `confidence` field; occurred /
  first-observed / last-update are separate rows; backend
  `relationships` render as related events; country and cluster
  states derive their statistics from the actual member/in-view
  events; the panel header names the current context (Global /
  Event / Country / Cluster) with a detail Refresh action.
- **Mobile sheet**: the bottom sheet explicitly overrides the tablet
  overlay's `top: 0` (`top: auto`, full width, 72dvh max, safe-area
  padding).

## Refinement pass 3 (scrolling, country repair, semantics)

- **GEOINT workspace scrolling**: the map screen's shell stays
  height-locked, but `.ws-map-view` is now the workspace scroll
  region (`overflow-y: auto`) and the map grid no longer shrinks
  below its content (`flex: 1 0 auto`, canvas minimum height). When
  the header, wrapped filter bar, timeline and events drawer exceed
  a short viewport, the page scrolls instead of clipping content
  behind `overflow: hidden` ancestors. The intelligence panel and
  the events drawer keep their own independent internal scroll.
- **Country Intelligence blank page (root cause)**: clicking a
  country rendered the detail branch while `risk.data` was still
  `null` — the fetch effect flips `loading` only *after* that render
  — and dereferencing `risk.data.country` threw. With no error
  boundary anywhere, React unmounted the whole app. Fixes: the view
  shows Loading until data *for the selected country* exists (which
  also stops the previous country rendering under a new selection),
  selections are normalized to canonical uppercase ISO codes from
  any supported shape (`resolveCountryCode`), and a route-level
  `ViewErrorBoundary` guarantees no view failure can blank the app
  again. The risk API now also returns `severity_distribution`
  (all six bands including an explicit `unassessed` count, computed
  over every event in the window), rendered on the country page.
- **Importance/priority separation (completed)**: event-list rows,
  cluster sizing (severity no longer inflates cluster markers) and
  panel priority-ranked lists use the canonical accessors in
  `mapPoints.jsx` (`pointImportanceScore`, `pointPriorityScore`).
  Missing importance in investigation metrics is "—", not 0.
- **Unassessed severity**: country shading for events with no
  assessed severity is neutral grey rather than low-severity blue;
  cluster severity mixes, panel country/global counts and both
  legends carry an explicit unassessed category. Missing severity
  is never coerced to 0 or "low" anywhere.
- **Panel data states**: source counts no longer read "0 articles"
  while the detail is loading; a loaded-but-empty source list is
  distinguished from a record with no source list; the panel's
  country figures only render when they belong to the selected
  country.
- **Map presence**: default globe altitude 1.95 (larger disc, full
  world still framed); on tablet portrait and phones the
  intelligence panel starts collapsed and any contextual selection
  (event, cluster or country) opens as the bottom sheet (≤860px).

## Refinement pass 4 (previous webpage scrolling, bigger map, richer panel)

- **Ordinary webpage scrolling**: the GEOINT workspace is no longer
  a locked full-screen map. The shell's main column scrolls for every
  workspace; `.ws-map-view` is normal page flow with the events
  drawer below the map. A plain mouse wheel scrolls the page
  everywhere, including over the globe: `useGlobeInit` installs a
  capture-phase wheel policy that keeps plain wheel events from
  OrbitControls (never `preventDefault`) so browser scroll chaining,
  scrollbars and keyboards behave like any other page. Zooming the
  globe is **Ctrl/Cmd + wheel**, the toolbar buttons, or pinch; the
  canvas carries a hint pill ("Scroll = page · Ctrl + scroll = zoom ·
  drag = rotate"). E2E asserts real `mouse.wheel()` over the canvas
  scrolls `.app-main` both ways.
- **Bigger map + panel**: canvas height is viewport-derived (up to
  920px) and the intelligence panel column widens to 320–364px,
  sticky with independent internal scroll; collapsing it still gives
  the map full width. The print-width 375px segmented-wrap fix stands.
- **Timeline controls removed**: the separate Live/Historical mode
  and as-of date controls are gone. The 24h/7d/30d rolling window
  remains in the filter card; the map stays live.
- **Icon-led intelligence panel**: all four contexts (global,
  country, event, cluster) now open with icon-labelled metric cards
  (value + proportional meter; severity also colour-coded) and icon
  fact rows — geography, location, occurrence/first-observed/last-
  update and reporting are scannable rows instead of prose. The
  selected-event state shows the story image (hero, from the event
  or its first sourced article image) and rich source cards with
  publisher, tier, syndicated/independent and state-affiliation
  badges and `image_url` thumbnails. Every image uses a `SafeImage`
  that unmounts itself when the remote file cannot load, so a broken
  or absent image never shows a torn-image placeholder. Missing
  scores still render "not assessed" / "not scored" / "—", never 0.
  New stroke icons (`pin, gauge, flag, trending, shield, newspaper,
  external, calendar, eye, image`) join the single `icons.jsx` set.

## Refinement pass 5 (viewport fit and mouse-wheel zoom)

- The Global Map fills the remaining height beneath the shared header
  and filters; the map page itself does not scroll.
- The plain mouse wheel zooms the 3D globe and flat map, with no Ctrl
  modifier. Drag continues to rotate the globe or pan the flat map.
- The canvas flexes to the available viewport height at desktop and
  mobile sizes; toolbar zoom controls remain available.

## Honesty boundaries (unchanged)

No fabricated coordinates or statistics; country dots disclosed as
display anchors; unlocated events only in lists and coverage counts;
heatmap = counts of reporting; occurrence, publication, ingestion
and update timestamps stay distinct throughout.
