/**
 * The nine GEOINT workspace states.
 *
 * All nine share one shell (workspace.js). They differ by content and by the
 * parameters passed in — so a change to the shell applies to every state, and
 * no state is a hand-drawn copy of another.
 *
 * Every frame carries a "Sample data" label. Nothing here represents real
 * intelligence.
 */
import { TOKENS as T } from "../theme.js";
import { g, rect, text, eyebrow, rule, icon, circle, line, section, hotspot } from "../svgkit.js";
import { workspace, wsHotspots, WS_W, WS_H, intelPanel, wrapText, PANEL_W, DRAWER_H, TIMELINE_H } from "../workspace.js";
import { HEADER } from "../chrome.js";
import { SAMPLE_EVENTS, CLUSTERS } from "../data/sampleEvents.js";
import { SEV_COLOUR } from "../mapkit.js";

const EV = SAMPLE_EVENTS;
const byId = (id) => EV.find((e) => e.id === id);
const GAZA = byId("ev-1041");
const KYIV = byId("ev-1201");
const RAFAH = byId("ev-1052");

/** Country-level severity, derived from the sample events (not invented). */
const countryScore = (iso) => {
  const rows = EV.filter((e) => e.iso === iso);
  if (!rows.length) return 5.0;
  return Math.max(...rows.map((r) => r.sev));
};

const DEFAULT_FILTERS = [
  { label: "Scope", value: "All countries" },
  { label: "Precision", value: "Located + country" },
  { label: "Category", value: "All 16" },
  { label: "Severity", value: "2.5+" },
  { label: "Window", value: "24h" },
];

const CHIPS_MANY = [
  { label: "Severity", value: "8.5+", active: true },
  { label: "Window", value: "6h", active: true },
  { label: "Category", value: "Maritime", active: true },
  { label: "Evidence", value: "Corroborated", active: true },
  { label: "Scope", value: "Europe + Med", active: true },
];

/** A caption frame under each state: what it is, what to notice. */
function captionFrame(x, y, w, { index, name, summary, notes = [] }) {
  const h = 118;
  const parts = [
    rect(x, y, w, h, { rx: 10, fill: "#0A1421", stroke: T.colour.line, "stroke-width": 1 }),
    rect(x, y, 3, h, { rx: 1.5, fill: T.colour.accent }),
    text(`${index}`, x + 18, y + 26, { family: "IBM Plex Mono", size: 10, weight: 600, fill: T.colour.accent }),
    text(name, x + 40, y + 26, { size: 13.5, weight: 600, fill: T.colour.textPrimary }),
    text(summary, x + 40, y + 46, { size: 10.5, fill: T.colour.textSecondary }),
  ];
  notes.forEach((note, i) => {
    parts.push(circle(x + 44, y + 68 + i * 16, 2.6, { fill: T.colour.textTertiary }));
    parts.push(text(note, x + 54, y + 71 + i * 16, { size: 9.5, fill: T.colour.textTertiary }));
  });
  parts.push(text("Sample data", x + w - 18, y + h - 14, { size: 9, weight: 500, fill: "#5A7186", anchor: "end" }));
  return g({}, parts);
}

/** All nine workspace states on one page, captioned, with a page title. */
export function geointStatesPage() {
  const parts = [];
  const COLS = 3;
  const GAP = 56;
  const CELL_W = WS_W;
  const CELL_H = WS_H + 140;

  // Page heading
  parts.push(text("2 · GEOINT Workspace", 64, 78, { size: 30, weight: 600, ls: -0.4, fill: T.colour.textPrimary }));
  parts.push(text("Nine states of one workspace. Same shell, different content and parameters — not nine hand-drawn screens.", 64, 106, { size: 13, fill: T.colour.textSecondary }));
  parts.push(rect(64, 126, 96, 3, { rx: 1.5, fill: T.colour.accent }));
  parts.push(text("All events, sources, scores and confidence values on this page are SAMPLE DATA. They are not real intelligence.", 64, 152, {
    size: 10.5,
    weight: 500,
    fill: T.colour.stateWarn,
  }));
  parts.push(rect(64, 162, 900, 1, { fill: T.colour.line }));

  const states = withHotspots(buildStates());
  states.forEach((st, i) => {
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    const x = 64 + col * (CELL_W + GAP);
    const y = 210 + row * CELL_H;
    parts.push(text(`${st.index} ${st.name}`, x, y - 16, { size: 11, weight: 600, ls: 0.4, fill: T.colour.textSecondary }));

    // The workspace frame itself. Its NAME is the prototype target key, which
    // is how the importer resolves dozens of reactions without guessing ids.
    const frame = workspace(st.state);
    const kids = frame.children.slice();
    const inner = kids.length === 1 && kids[0].tag === "g" ? kids[0].children || [] : kids;
    parts.push(section(st.frameName, x, y, WS_W, WS_H, inner));
    parts.push(rect(x, y, WS_W, WS_H, { fill: "none", stroke: T.colour.lineStrong, "stroke-width": 1 }));

    parts.push(captionFrame(x, y + WS_H + 12, WS_W, {
      index: st.index,
      name: st.name,
      summary: st.summary,
      notes: st.notes,
    }));
  });

  return g({}, parts);
}

export function geointStatesBounds() {
  const n = 9;
  const rows = Math.ceil(n / 3);
  return { w: 64 + 3 * WS_W + 2 * 56 + 64, h: 210 + rows * (WS_H + 140) + 40 };
}

/* ==================================================================== */
/* The nine states                                                      */
/* ==================================================================== */

function buildStates() {
  return [
    {
      index: "2.1",
      name: "Default",
      summary: "Nothing selected. The map is the workspace; the panel explains how to read it.",
      notes: ["Panel in empty mode — no fabricated 'no data' copy", "Clusters show counts; size ≠ severity", "Timeline window is the full 24h"],
      state: {
        title: "Global map",
        subtitle: "2,418 active events · 96 countries · window 24h",
        events: EV,
        clusters: CLUSTERS,
        selectedIds: [],
        panelMode: "empty",
        filters: DEFAULT_FILTERS,
        timelineRange: [0, 1],
        heat: heatFor(EV),
      },
    },
    {
      index: "2.2",
      name: "Event selected",
      summary: "Selecting a marker opens its intelligence: band, confidence, evidence provenance, linked events.",
      notes: ["Callout is pinned to the marker, not floating", "Evidence bar sits above the scores", "Model assessment is violet and labelled"],
      state: {
        title: "Global map · Gaza strike",
        subtitle: "2,418 active events · 96 countries · window 24h",
        events: EV,
        clusters: CLUSTERS.filter((c) => c.name !== "Gaza"),
        selectedIds: [GAZA.id],
        panelMode: "event",
        panelEvent: GAZA,
        calloutEvent: GAZA,
        filters: DEFAULT_FILTERS,
        viewport: { lon0: 35, lat0: 32, span: 46 },
        heat: heatFor(EV),
      },
    },
    {
      index: "2.3",
      name: "Multiple filters",
      summary: "Five active filters narrow the set to one corroborated maritime event. The count is visible, not implied.",
      notes: ["Filter chips show value AND state", "Muted markers remain visible for context", "Result count updates in the header and list"],
      state: {
        title: "Global map · filtered",
        subtitle: "38 events match · 5 filters · window 6h",
        events: EV,
        clusters: [],
        selectedIds: [],
        panelMode: "empty",
        filters: CHIPS_MANY,
        filtersActive: true,
        timelineRange: [0.38, 0.62],
        timelineLabel: "6h window",
        layersOpen: true,
        heat: {},
      },
    },
    {
      index: "2.4",
      name: "Empty results",
      summary: "A search that matches nothing says what was searched and how to widen it. Never a blank panel.",
      notes: ["The query is echoed back verbatim", "One action, not a dead end", "List and map both show the state"],
      state: {
        title: "Global map · no results",
        subtitle: "0 events match · 5 filters · window 6h",
        events: [],
        clusters: [],
        selectedIds: [],
        panelMode: "empty",
        filters: [
          { label: "Severity", value: "8.5+", active: true },
          { label: "Window", value: "6h", active: true },
          { label: "Category", value: "Maritime", active: true },
          { label: "Evidence", value: "Corroborated", active: true },
          { label: "Search", value: '"port attack"', active: true },
        ],
        timelineRange: [0.4, 0.55],
        timelineLabel: "6h window",
        listState: "empty",
        banner: {
          kind: "warn",
          title: "No events match “port attack” with these filters",
          body: "Widen the window to 24h or remove the category filter.",
          action: "Widen window",
        },
      },
    },
    {
      index: "2.5",
      name: "Initial loading",
      summary: "Skeleton structure, real progress copy. The shell renders immediately so the app never looks broken.",
      notes: ["Skeletons mirror the real row geometry", "Named step, not an endless spinner", "Filters and view state are preserved"],
      state: {
        title: "Global map",
        subtitle: "Loading events…",
        events: [],
        clusters: [],
        selectedIds: [],
        panelMode: "empty",
        filters: DEFAULT_FILTERS,
        listState: "loading",
        overlay: "loading",
        tableVisible: true,
      },
    },
    {
      index: "2.6",
      name: "Load error",
      summary: "A failure names the service, keeps the user's filters, and offers two concrete next steps.",
      notes: ["HTTP status and time are stated", "Map data is unaffected and stays visible", "Retry is the primary action"],
      state: {
        title: "Global map",
        subtitle: "Events unavailable · retrying in 30s",
        events: EV.slice(0, 14),
        clusters: [],
        selectedIds: [],
        panelMode: "empty",
        filters: DEFAULT_FILTERS,
        listState: "error",
        banner: {
          kind: "danger",
          title: "Events service returned 503 at 04:12Z",
          body: "Showing the last successful snapshot (14 events, 03:48Z).",
          action: "System health",
        },
      },
    },
    {
      index: "2.7",
      name: "Fullscreen map",
      summary: "Fullscreen drops chrome, not capability: the toolbar, legend and selection survive.",
      notes: ["Rail and header collapse; Esc restores", "Legend and toolbar stay for orientation", "Panel becomes an overlay, map stays primary"],
      state: {
        fullscreen: true,
        events: EV,
        clusters: CLUSTERS,
        selectedIds: [KYIV.id],
        panelMode: "event",
        panelEvent: KYIV,
        panelWidth: 400,
        calloutEvent: KYIV,
        viewport: { lon0: 30, lat0: 49, span: 40 },
        heat: heatFor(EV),
        tableVisible: false,
      },
    },
    {
      index: "2.8",
      name: "Expanded panel",
      summary: "The panel widens to 460px and earns it: the full evidence trail appears inline.",
      notes: ["Same component; width is a parameter", "Conflicting source is called out, not hidden", "Map keeps 60%+ of the width"],
      state: {
        title: "Global map · Gaza strike",
        subtitle: "2,418 active events · 96 countries · window 24h",
        events: EV,
        clusters: CLUSTERS.filter((c) => c.name !== "Gaza"),
        selectedIds: [GAZA.id],
        panelMode: "event",
        panelEvent: GAZA,
        panelWidth: 460,
        calloutEvent: GAZA,
        filters: DEFAULT_FILTERS,
        viewport: { lon0: 35, lat0: 32, span: 46 },
        heat: heatFor(EV),
      },
    },
    {
      index: "2.9",
      name: "Timeline focused",
      summary: "Dragging the window re-filters the map. Playback scrubs history with an explicit, dated window.",
      notes: ["Window handles are visible affordances", "Bars inside the window are emphasised", "List header states the exact window"],
      state: {
        title: "Historical playback · 05:00Z",
        subtitle: "Playing 12h history · 1,036 events in window",
        events: EV.filter((e) => e.age !== "2h"),
        clusters: CLUSTERS.slice(0, 5),
        selectedIds: [],
        panelMode: "country",
        panelCountry: { name: "Palestinian Territories", iso: "PSE", score: countryScore("PSE"), rank: 3, delta: 1.2 },
        filters: DEFAULT_FILTERS,
        timelineRange: [0.18, 0.55],
        timelineLabel: "12h window · 05:00Z → 17:00Z",
        timelineFocused: true,
        heat: {},
        drawerHeight: 200,
      },
    },
  ];
}

/* ==================================================================== */
/* Prototype wiring between the nine states                             */
/* ==================================================================== */

const F = {
  default: "2.1 Default",
  selected: "2.2 Event selected",
  filtered: "2.3 Multiple filters",
  empty: "2.4 Empty results",
  loading: "2.5 Initial loading",
  error: "2.6 Load error",
  fullscreen: "2.7 Fullscreen map",
  expanded: "2.8 Expanded panel",
  timeline: "2.9 Timeline focused",
};

/**
 * Attach hotspots. Each state links to the states a user can actually reach
 * from it — no dead controls, and no link to a state that does not exist.
 */
function withHotspots(states) {
  const listTop = HEADER + 104 + 9 + 521; // map top + map height
  const map = {
    [F.default]: wsHotspots({
      toSelected: F.selected,
      toCountry: F.selected,
      toFullscreen: F.fullscreen,
      toTimeline: F.timeline,
      rows: 4,
      listTop,
    }),
    [F.selected]: wsHotspots({
      toDefault: F.default,
      toSelected: F.selected,
      toInvestigation: "3.1 Event Investigation",
      toFilters: F.filtered,
      toEmpty: F.empty,
      toLoading: F.loading,
      toError: F.error,
      toExpanded: F.expanded,
      toCollapsed: F.default,
      toFullscreen: F.fullscreen,
      rows: 4,
      listTop,
    }),
    [F.filtered]: wsHotspots({
      toDefault: F.default,
      toSelected: F.selected,
      toEmpty: F.empty,
      toFilters: F.filtered,
      rows: 4,
      listTop,
    }),
    [F.empty]: wsHotspots({
      toDefault: F.default,
      toLoading: F.loading,
      rows: 0,
      listTop,
    }),
    [F.loading]: [hotspot("Loading · resolves to default", 0, 0, 1512, 982, F.default)],
    [F.error]: wsHotspots({ toDefault: F.default, toLoading: F.loading, rows: 0, listTop }),
    [F.fullscreen]: wsHotspots({
      panelWidth: 400,
      toDefault: F.default,
      toSelected: F.selected,
      toInvestigation: "3.1 Event Investigation",
      rows: 0,
      listTop,
    }),
    [F.expanded]: wsHotspots({
      panelWidth: 460,
      toCollapsed: F.selected,
      toInvestigation: "3.1 Event Investigation",
      toSelected: F.selected,
      rows: 4,
      listTop,
    }),
    [F.timeline]: wsHotspots({
      toDefault: F.default,
      toSelected: F.selected,
      toTimeline: F.timeline,
      rows: 4,
      listTop,
    }),
  };

  return states.map((st) => {
    const key = `${st.index} ${st.name}`;
    const links = map[key] || [];
    const hs = [];
    // Filter sheet: every chrome hotspot that would open it becomes a dismiss
    // when the sheet is already open.
    for (const h of links) {
      if (st.state.overlay && /Filters · open/.test(h.name)) continue;
      hs.push(h);
    }
    if (st.state.overlay === "filters") {
      hs.push(hotspot("Sheet · close", 0, 0, 80, 80, F.filtered));
    }
    return { ...st, frameName: key, state: { ...st.state, hotspots: hs } };
  });
}

/** Heat values derived from the sample events, per country. */
function heatFor(events) {
  const out = {};
  for (const ev of events) {
    const v = ev.sev / 10;
    out[ev.iso] = Math.max(out[ev.iso] || 0, v);
  }
  return out;
}
