# Map-first workspace

The interactive global map is the primary workspace of the platform.
After login the app opens directly on the map (`initialNavState.page =
"map"` in `frontend/src/navigation/workspaceNav.js`); every other
section exists to support exploration from there.

## Layout

- **Left rail** (≥1181px): the existing workspace navigation rendered
  as a vertical rail — brand, grouped sections (Monitor / Analyse /
  Deliver / Operate), global search, provider health, collection and
  the account menu. Below 1180px it collapses back to the top bar, and
  below 860px to the burger-driven drawer.
- **Map canvas** (centre): globe (globe.gl) or flat map, 70–85% of the
  workspace, with floating controls (heatmap, clustering, legend,
  global view, centre-on-selected, fullscreen) and a toggleable
  legend.
- **Right intelligence panel** (~300–360px): unselected it shows the
  *global situation* for the current filters — counts, most active
  countries (click to open that country), latest significant events,
  spatial convergence, map layers, severity legend, honest coverage.
  Selecting any marker or list row turns it into that event's
  intelligence panel (below).
- **Bottom timeline bar**: 24h / 7d / 30d presets, play/pause
  playback, and a replay scrubber over the selected window.
- **Events in this view**: a synchronized list under the map driven by
  the exact same filtered event set as the markers.

On mobile (≤640px) the navigation becomes a drawer, filters collapse
into the filter panel toggle, and a selected event's intelligence
panel becomes a bottom sheet over the map instead of a side column.

## One shared filter state

`MapView` owns a single filter state (scope, precision, category,
minimum severity, map layers, time window, replay position). The
markers, country shading, clusters, heatmap, coverage counts, context
panel and the events-in-view list are all derived from the same
fetched set, so they can never disagree. "Open in Event Explorer"
forwards the active category/severity filters to the explorer through
the existing `pendingFilters` navigation context; the explorer and
command palette can send filters back the same way.

## Markers, clustering, heatmap

- **Shape/colour** encode category-agnostic severity (critical red,
  high amber, elevated yellow, moderate sky); **size** encodes
  importance; a **pulsing ring** marks importance ≥ 7. Country-level
  events are drawn as smaller sky dots at backend country display
  anchors and are always disclosed as such — never as incident pins.
  Events without a usable location are never plotted; they appear in
  lists and in the honest-coverage counts only.
- **Clustering** (toggleable) groups nearby low-importance pins;
  clusters never swallow high-importance events. Clicking a cluster
  lists its member events in the panel.
- **Heatmap** (toggleable) replaces the pin layer with globe.gl's
  density layer fed the same filtered events, every event weighted 1:
  brightness is *reporting density*, never severity. The legend says
  so explicitly whenever the heatmap is on.

## Selection and investigation

Clicking a marker, a cluster member, or a list row selects the event:
the camera centres on it (country dots fly to the country anchor at a
wider altitude, disclosed as a country view) and the right panel loads
the full event from the existing `GET /events/{id}` endpoint —
summary, location, coordinates, severity, importance, confidence and
its explanation, first/last report times, article / independent-source
/ syndicated-copy counts (duplicates never count as verification),
timeline, top sources, and the AI assessment when present. "Open full
investigation" is the only path that leaves the map, into the existing
investigation workspace.

## Honesty boundaries (unchanged)

No coordinates are ever fabricated: pins only for validated
coordinates at plottable precision, country dots only at registry
display anchors and disclosed, unlocated events never plotted. The
heatmap shows counts of reporting, not severity. Occurrence,
publication, ingestion and update timestamps remain distinct fields
throughout; the timeline replays occurrence time only.
