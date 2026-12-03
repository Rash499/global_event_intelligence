/**
 * Page 04 — Current Application: Components.
 *
 * The 34 reusable components the audit found, each with the states that
 * actually exist in code. Where a "variant axis" is a Figma modelling choice
 * rather than an app prop, it says so.
 */
import {
  C, MONO,
  appHeader, appRail, appPanel, sevBadge, stateBadge, filterChip, segmented,
  field, appButton, dataTable, emptyState, errorState, loadingState, statTile,
  skeleton, barRow, fact,
  g, rect, text, rule, circle, path, icon, textWidth,
} from "../appShell.js";
import { mapToolbar, notificationPopover, commandPaletteOverlay } from "./currentApp.js";

const COL = 3;
const CELL = 440;
const ROW_H = 210;
const CAP = 46;

/** One component card: name, source, then a specimen area. */
function card(x, y, w, h, { name, source, note = null }, body) {
  const parts = [
    rect(x, y, w, h, { rx: 12, fill: C.panel, stroke: C.line, "stroke-width": 1 }),
    text(name, x + 16, y + 24, { size: 12, weight: 600, fill: C.textPrimary }),
    text(source, x + w - 16, y + 24, { family: MONO, size: 8.5, fill: C.textTertiary, anchor: "end" }),
  ];
  if (note) parts.push(text(note, x + 16, y + 40, { size: 9, fill: C.textTertiary }));
  parts.push(rule(x + 16, y + CAP + 4, w - 32, C.line));
  parts.push(g({ name: `${name} · specimen`, transform: `translate(${x + 16} ${y + CAP + 16})` }, [body]));
  return g({ name: `Card · ${name}` }, parts);
}

export function componentsPage() {
  const parts = [
    text("04 · Current Application — Components", 64, 78, { size: 30, weight: 600, ls: -0.4, fill: C.textPrimary }),
    text("34 reusable components. States shown are the ones the code actually implements, not invented axes.", 64, 106, {
      size: 13, fill: C.textSecondary,
    }),
    rect(64, 126, 96, 3, { rx: 1.5, fill: C.accent }),
    text("Fields marked ◆ take a Figma variant axis the React component does not have (a class or aria-pressed flag). That is a modelling decision, disclosed rather than hidden.",
      64, 152, { size: 9.5, fill: C.stateWarn }),
  ];

  const cards = [];
  const add = (spec, body, h = ROW_H) => cards.push({ spec, body, h });

  /* -- primitives -- */
  add({ name: "Button", source: "appButton · .ws-button", note: "4 styles ◆ (CSS classes, not a prop)" }, g({}, [
    appButton(0, 0, "Primary", { variant: "primary" }).node,
    appButton(92, 0, "Secondary").node,
    appButton(196, 0, "Ghost", { variant: "ghost" }).node,
    appButton(276, 0, "Danger", { variant: "danger" }).node,
    text("hover / active / disabled are CSS states, not drawn separately", 0, 44, { size: 8.5, fill: C.textTertiary }),
    appButton(0, 62, "Disabled", { variant: "secondary", w: 92 }).node,
    rect(0, 62, 92, 28, { rx: 7, fill: "rgba(16,28,44,0.4)", stroke: C.line, "stroke-width": 1 }),
    text("44px min under 1024px (pointer: coarse)", 0, 112, { size: 8.5, fill: C.textTertiary }),
    rect(0, 122, 130, 44, { rx: 7, fill: C.raised, stroke: C.lineStrong, "stroke-width": 1 }),
    text("Touch target", 65, 149, { size: 11, fill: C.textSecondary, anchor: "middle" }),
  ]));

  add({ name: "Badge / Severity", source: "sevBadge · EventRow", note: "6 bands · colour always with its name" }, g({}, [
    ...["critical", "high", "moderate", "low", "minimal", "unassessed"].map((k, i) =>
      sevBadge(0, i * 26, k, { label: ["Critical 8.7", "High 7.1", "Moderate 5.4", "Low 3.2", "Minimal 1.4", "Unassessed"][i] })),
    text("Unassessed is a null score, not a low one — the band name says so.", 150, 24, { size: 8.5, fill: C.textTertiary }),
  ]));

  add({ name: "Badge / State", source: "stateBadge · eventState", note: "process state, different hue space to severity" }, g({}, [
    stateBadge(0, 0, "DEVELOPING", "warn"),
    stateBadge(0, 26, "ESCALATING", "danger"),
    stateBadge(0, 52, "RESOLVED", "ok"),
    stateBadge(0, 78, "MONITORING", "muted"),
    text("Never the same palette as severity: green/amber/red here means process health.", 0, 112, { size: 8.5, fill: C.textTertiary }),
  ]));

  add({ name: "Chip / Filter", source: "filterChip · .ws-chip", note: "default ◆ active ◆ removable" }, g({}, [
    filterChip(0, 0, "Category: conflict"),
    filterChip(150, 0, "7 days", { active: true }),
    filterChip(0, 34, "Severity ≥ 6", { active: true, removable: true }),
    filterChip(150, 34, "Layer: energy", { removable: true }),
    text("Every active chip carries a × — filters are always removable individually.", 0, 78, { size: 8.5, fill: C.textTertiary }),
  ]));

  add({ name: "Segmented control", source: "segmented · .ws-segmented", note: "aria-pressed single-select" }, g({}, [
    segmented(0, 0, ["Major events", "All events"], { active: 1 }).node,
    segmented(0, 38, ["24h", "7d", "30d"], { active: 1 }).node,
    segmented(0, 76, ["Live", "Historical"], { active: 0 }).node,
    text("Rendered as a <fieldset> with a legend in the app.", 0, 118, { size: 8.5, fill: C.textTertiary }),
  ]));

  add({ name: "Field / Input", source: "field · .ws-field", note: "default ◆ focus ◆ invalid" }, g({}, [
    field(0, 0, 220, "e.g. flood, election, ceasefire", { label: "Query" }).node,
    field(0, 54, 220, "", { label: "Focused", value: "flood" }).node,
    field(0, 108, 220, "JP", { label: "Invalid (2 characters max)", invalid: true }).node,
  ]), 244);

  add({ name: "Panel", source: "appPanel · primitives Panel", note: "title ◆ eyebrow ◆ actions ◆ footer" }, g({}, [
    appPanel(0, 0, 400, 104, { title: "Results", eyebrowLabel: "SORTED BY NEWEST FIRST", actions: ["Load more"] }).node,
    text("Footers carry provenance notes, actions sit in the head.", 0, 120, { size: 8.5, fill: C.textTertiary }),
  ]));

  add({ name: "Stat / Metric", source: "statTile · primitives Stat", note: "tones: default ◆ ok ◆ warn ◆ danger" }, g({}, [
    statTile(0, 0, 128, { label: "Active events", value: 218, hint: "not resolved", h: 70 }),
    statTile(136, 0, 128, { label: "Critical", value: 6, tone: "danger", h: 70 }),
    statTile(272, 0, 128, { label: "High confidence", value: 63, tone: "ok", h: 70 }),
    text("A null value renders as an em dash, never as 0.", 0, 88, { size: 8.5, fill: C.textTertiary }),
  ]));

  add({ name: "Meter / Bar list", source: "Meter · Breakdown · barRow", note: "priority is violet, severity uses the severity scale" }, g({}, [
    barRow(0, 0, 400, { label: "Critical", value: 6, pct: 0.03, colour: C.sevCritical }),
    barRow(0, 24, 400, { label: "High", value: 41, pct: 0.19, colour: C.sevHigh }),
    barRow(0, 48, 400, { label: "Moderate", value: 87, pct: 0.40, colour: C.sevModerate }),
    barRow(0, 72, 400, { label: "Low", value: 62, pct: 0.28, colour: C.sevLow }),
    text("Counts are real quantities; the bar is proportional to them, with no smoothing.", 0, 104, { size: 8.5, fill: C.textTertiary }),
  ]));

  add({ name: "Table", source: "dataTable · .ws-table", note: "sortable columns, clickable rows, numeric alignment" }, g({}, [
    dataTable(0, 0, 400, {
      columns: [{ key: "n", label: "Country", w: 170 }, { key: "e", label: "Events", w: 110, align: "right", mono: true }, { key: "s", label: "Severity", w: 120 }],
      rows: [{ n: "Ukraine", e: "41", s: "Critical", __selected: true }, { n: "Sudan", e: "33", s: "High" }, { n: "Yemen", e: "18", s: "Moderate" }],
      rowH: 30,
    }),
  ]));

  add({ name: "Empty state", source: "emptyState · primitives Empty", note: "per-screen copy, never a generic string" }, g({}, [
    emptyState(0, 0, 400, { title: "No events match the current filters", body: "Adjust or clear a filter to widen the query." }),
    text("The contrast case: an empty map is not a quiet world.", 0, 100, { size: 8.5, fill: C.textTertiary }),
  ]));

  add({ name: "Error state", source: "errorState · primitives ErrorState", note: "message + HTTP status + retry" }, g({}, [
    errorState(0, 0, 400, { title: "Overview unavailable", message: "The request failed. The backend may not be running.", status: "HTTP 503" }),
    text("Retry is always offered; the failure is never silent.", 0, 104, { size: 8.5, fill: C.textTertiary }),
  ]));

  add({ name: "Loading state", source: "loadingState · primitives Loading", note: "spinner + named label" }, g({}, [
    loadingState(0, 0, 400, "Loading country indicators"),
    skeleton(0, 40, 400, 10, { rx: 5 }),
    skeleton(0, 56, 260, 10, { rx: 5 }),
    skeleton(0, 72, 320, 10, { rx: 5 }),
    text("Lazy routes use a skeleton; in-panel loads use the spinner.", 0, 98, { size: 8.5, fill: C.textTertiary }),
  ]));

  add({ name: "Fact / definition row", source: "fact · .ws-facts <dl>", note: "label left, value right, mono for times" }, g({}, [
    fact(0, 0, 400, "Engine", "SQLite (WAL)"),
    fact(0, 22, 400, "Current version", "14"),
    fact(0, 44, 400, "Last run", "30 Nov 02:30"),
    fact(0, 66, 400, "Last result", "ok · 12 new events"),
    text("Used wherever a value needs a name beside it.", 0, 98, { size: 8.5, fill: C.textTertiary }),
  ]));

  add({ name: "Explain (disclosure)", source: "Explain · <details>", note: "collapsed ◆ expanded" }, g({}, [
    text("▸ Why this severity", 0, 12, { size: 11, weight: 600, fill: C.textSecondary }),
    rule(0, 20, 400, C.line),
    text("▾ Why this confidence", 0, 42, { size: 11, weight: 600, fill: C.textSecondary }),
    rect(0, 52, 400, 44, { rx: 8, fill: C.raised, stroke: C.line, "stroke-width": 1 }),
    barRow(12, 62, 376, { label: "independent_publishers", value: 0.62, pct: 0.62, colour: C.accent }),
    text("This is the product's honesty device: every score can be opened.", 0, 108, { size: 8.5, fill: C.textTertiary }),
  ]));

  /* -- shell -- */
  add({ name: "Navigation rail", source: "appRail · NavigationRail", note: "collapsed 68 ◆ expanded 218 ◆ drawer 232" }, g({}), 286);

  add({ name: "Live status / notifications", source: "LiveStatus", note: "closed ◆ unread ◆ panel open" }, g({}, [
    rect(0, 0, 120, 26, { rx: 999, fill: C.raised, stroke: C.line, "stroke-width": 1 }),
    circle(14, 13, 3.4, { fill: C.stateOk }),
    text("Live", 24, 17, { size: 10.5, weight: 600, fill: C.textSecondary }),
    text("12", 106, 17, { size: 10.5, weight: 700, fill: C.accent, anchor: "end" }),
    g({ transform: "translate(0 40)" }, [notificationPopover(0, 0, 340, 150)]),
  ], 236));

  add({ name: "Command palette", source: "CommandPalette", note: "modal, ⌘K, arrow-key listbox" }, g({}, [
    g({ transform: "scale(0.62)" }, [commandPaletteOverlay(0, 0, 620, 270)]),
  ], 236));

  add({ name: "Map toolbar", source: "mapToolbar · MapToolbar", note: "6 toggles ◆ More popover ◆ compact ≤860" }, g({}, [
    g({ transform: "scale(0.68)" }, [mapToolbar(0, 0, { viewMode: "globe" })]),
    g({ transform: "translate(0 46)" }, [mapToolbar(0, 0, { compact: true })]),
    text("Every button carries a real handler; none are decorative.", 0, 84, { size: 8.5, fill: C.textTertiary }),
  ]));

  add({ name: "Event row", source: "EventRow", note: "severity rail + three separate scores" }, g({}, [
    rect(0, 0, 3, 60, { fill: C.sevCritical }),
    text("Border crossing closure at Rafah", 12, 16, { size: 11.5, weight: 500, fill: C.textPrimary }),
    text("conflict · Gaza Strip · 6h ago · 3 independent sources", 12, 32, { size: 9, fill: C.textTertiary }),
    text("SEVERITY", 12, 48, { size: 7, weight: 600, ls: 0.8, fill: C.textTertiary }),
    text("8.7", 82, 48, { family: MONO, size: 10, weight: 600, fill: C.sevCritical }),
    text("CONF", 130, 48, { size: 7, weight: 600, ls: 0.8, fill: C.textTertiary }),
    text("82%", 178, 48, { family: MONO, size: 10, weight: 600, fill: C.stateOk }),
    text("Never merged into one score.", 0, 76, { size: 8.5, fill: C.textTertiary }),
  ]));

  add({ name: "Marker / cluster", source: "marker · clusterMarker", note: "colour = severity · size = importance · hollow = single source" }, g({}, [
    ...[["critical", 0], ["high", 60], ["moderate", 120], ["low", 180], ["minimal", 240], ["unassessed", 300]].map(([k, i]) => {
      const colour = { critical: C.sevCritical, high: C.sevHigh, moderate: C.sevModerate, low: C.sevLow, minimal: C.sevMinimal, unassessed: C.sevUnassessed }[k];
      return g({ transform: `translate(${i + 12} 20)` }, [
        circle(0, 0, 9, { fill: colour, opacity: 0.18 }),
        circle(0, 0, 5, { fill: k === "unassessed" ? "none" : colour, stroke: k === "unassessed" ? colour : "none", "stroke-width": 2 }),
      ]);
    }),
    text("hollow = one source", 0, 48, { size: 8.5, fill: C.textTertiary }),
    g({ transform: "translate(12 78)" }, [
      circle(0, 0, 13, { fill: "rgba(255,159,67,0.18)" }),
      circle(0, 0, 10, { fill: C.panel, stroke: C.sevHigh, "stroke-width": 2 }),
      text("7", 0, 3.5, { size: 9, weight: 700, fill: C.sevHigh, anchor: "middle" }),
    ]),
    text("cluster with count", 34, 82, { size: 8.5, fill: C.textTertiary }),
    g({ transform: "translate(190 78)" }, [
      circle(0, 0, 7, { fill: C.sevHigh }),
      circle(0, 0, 12, { fill: "none", stroke: C.sevHigh, "stroke-width": 1, opacity: 0.6 }),
    ]),
    text("ring = importance ≥ 7", 210, 82, { size: 8.5, fill: C.textTertiary }),
  ]));

  /* -- header band, full width at readable scale -- */
  const bandY = 186;
  // The band has to contain the scaled header: 1512 * 0.88 = 1331 wide.
  const BAND_W = 1368;
  const HEADER_SCALE = 0.88;
  parts.push(rect(64, bandY, BAND_W, 128, { rx: 12, fill: C.panel, stroke: C.line, "stroke-width": 1 }));
  parts.push(text("Header", 80, bandY + 24, { size: 12, weight: 600, fill: C.textPrimary }));
  parts.push(text("appHeader · WorkspaceHeader", 64 + BAND_W - 16, bandY + 24, {
    family: MONO, size: 8.5, fill: C.textTertiary, anchor: "end",
  }));
  parts.push(text("default ◆ collecting (Collect disabled + spinning) ◆ account menu open ◆ burger replaces the rail ≤1180px", 80, bandY + 40, {
    size: 9, fill: C.textTertiary,
  }));
  parts.push(g({ name: "Header · full width specimen", transform: `translate(80 ${bandY + 52}) scale(${HEADER_SCALE})` }, [
    appHeader(0, 0, 1512, { alertCount: 2 }),
  ]));

  /* -- layout -- */
  const left = 64;
  const top = 186 + 128 + 32;
  const W = left + COL * CELL + (COL - 1) * 24 + 64;

  // Pack into the shortest column rather than a fixed grid: cards have
  // different heights, and a uniform row grid made them overlap.
  const colY = new Array(COL).fill(top);
  const placed = [];
  cards.forEach((c) => {
    let col = 0;
    for (let i = 1; i < COL; i += 1) if (colY[i] < colY[col]) col = i;
    const x = left + col * (CELL + 24);
    const y = colY[col];
    placed.push({ ...c, x, y, col });
    parts.push(card(x, y, CELL, c.h, c.spec, c.body));
    colY[col] = y + c.h + 24;
  });

  // Fix the header + rail specimens, which need the real component at scale.
  const pos = (name) => placed.find((c) => c.spec.name === name);
  const rp = pos("Navigation rail");
  parts.push(g({ name: "Rail specimen · collapsed", transform: `translate(${rp.x + 16} ${rp.y + CAP + 4}) scale(0.33)` }, [
    appRail(0, 0, 400, { active: "map", alertCount: 2 }),
  ]));
  parts.push(g({ name: "Rail specimen · expanded", transform: `translate(${rp.x + 36} ${rp.y + CAP + 4}) scale(0.33)` }, [
    appRail(0, 0, 400, { active: "map", expanded: true, alertCount: 2 }),
  ]));
  parts.push(text("68px / 218px, both live; expanded state stored in sessionStorage", rp.x + 16, rp.y + 152, {
    size: 8.5, fill: C.textTertiary,
  }));

  const H = Math.max(...colY) + 40;
  return { node: g({ name: "Components page" }, parts), bounds: { w: W, h: H } };
}

/* ------------------------------------------------------------------ */
/* Pages 05–07 — explicit empty future spaces                          */
/* ------------------------------------------------------------------ */

export function futurePlaceholderPage({ id, title }) {
  const parts = [
    text(`${id} · ${title}`, 64, 78, { size: 30, weight: 600, ls: -0.4, fill: C.textPrimary }),
    rect(64, 100, 96, 3, { rx: 1.5, fill: C.textTertiary }),

    rect(64, 140, 1392, 200, { rx: 14, fill: "rgba(122,146,165,0.05)", stroke: C.lineStrong, "stroke-width": 1, "stroke-dasharray": "6 6" }),
    text("Intentionally empty", 640, 216, { size: 18, weight: 600, fill: C.textTertiary, anchor: "middle" }),
    text("This page is reserved for future product design. It stays empty until the faithful recreation of the", 640, 242, {
      size: 11.5, fill: C.textTertiary, anchor: "middle",
    }),
    text("current application (pages 02–04) has been reviewed and approved.", 640, 260, {
      size: 11.5, fill: C.textTertiary, anchor: "middle",
    }),

    text("Why it is empty rather than half-designed", 64, 388, { size: 14, weight: 600, fill: C.textPrimary }),
    text("Proposals drawn before the current product is agreed tend to drift from it. Keeping the two apart means a", 64, 412, {
      size: 11, fill: C.textSecondary,
    }),
    text("reviewer can always tell what exists from what is proposed — the failure mode this project has to avoid.", 64, 428, {
      size: 11, fill: C.textSecondary,
    }),

    text("What will go here, when approved", 64, 476, { size: 14, weight: 600, fill: C.textPrimary }),
  ];

  const rows = id === "05"
    ? ["Navigation and information architecture changes", "Map-first workspace refinements", "Intelligence screen hierarchy", "Data visualisation for trends and comparisons"]
    : id === "06"
      ? ["Desktop, tablet and phone layouts", "Touch-first interaction patterns", "Drawer and sheet behaviour at each breakpoint"]
      : ["New component variants", "Chart and timeline primitives", "Consistent state components"];

  rows.forEach((row, i) => {
    parts.push(circle(72, 506 + i * 24, 2.5, { fill: C.textTertiary }));
    parts.push(text(row, 84, 510 + i * 24, { size: 11, fill: C.textSecondary }));
  });

  return { node: g({ name: `${id} placeholder` }, parts), bounds: { w: 1520, h: 640 } };
}
