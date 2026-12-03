/**
 * Page composition for the faithful-application pages.
 *
 * Page IDs follow the brief's numbering. Every frame here is a recreation of
 * something the audit found in the running application — nothing on these
 * pages is a proposal.
 */
import {
  C, APP, SEV, MONO,
  appHeader, appRail, viewHead, appPanel, statRow, sevBadge, stateBadge,
  dataTable, emptyState, errorState, loadingState, filterChip, segmented,
  field, appButton, fact, barRow, skeleton,
  g, rect, text, rule, circle, path, icon, textWidth,
} from "../appShell.js";
import {
  mapScreenFaithful, mapCanvas, mapToolbar, mapLegend, intelDock, intelPanelBody,
  overviewScreenFaithful, eventsScreenFaithful, investigationScreenFaithful,
  countriesScreenFaithful, entitiesScreenFaithful, historicalScreenFaithful,
  alertsScreenFaithful, providersScreenFaithful, reportsScreenFaithful,
  systemScreenFaithful, evaluationScreenFaithful, authScreenFaithful,
  commandPaletteOverlay, notificationPopover,
} from "./currentApp.js";
import { section } from "../svgkit.js";

/* ------------------------------------------------------------------ */
/* Frame wrapper with a caption above it                               */
/* ------------------------------------------------------------------ */

const CAP_H = 54;

function frame(x, y, w, h, { name, caption, status = "IMPLEMENTED", source, node }) {
  return section(name, x, y + CAP_H, w, h, [
    text(name, 0, 18, { size: 13, weight: 600, fill: C.textPrimary }),
    text(caption, 0, 34, { size: 10.5, fill: C.textSecondary }),
    text(`${status} · ${source}`, 0, 47, {
      size: 8.5, weight: 600, ls: 0.9,
      fill: status === "IMPLEMENTED" ? C.stateOk : status === "PARTIALLY IMPLEMENTED" ? C.stateWarn : C.textTertiary,
    }),
    node,
  ], { captionHeight: CAP_H });
}

/** Because `section()` clips to its frame, the caption must sit inside it. */
function pinnedFrame(x, y, w, h, opts) {
  const node = section(opts.name, x, y, w, h + CAP_H, [
    text(opts.name, 0, 16, { size: 13, weight: 600, fill: C.textPrimary }),
    text(opts.caption, 0, 32, { size: 10.5, fill: C.textSecondary }),
    text(`${opts.status || "IMPLEMENTED"} · ${opts.source}`, 0, 46, {
      size: 8.5, weight: 600, ls: 0.9,
      fill: opts.status === "PARTIALLY IMPLEMENTED" ? C.stateWarn : C.stateOk,
    }),
    g({ name: `${opts.name} · screen`, transform: `translate(0 ${CAP_H})` }, [opts.node]),
  ]);
  return node;
}

/* ------------------------------------------------------------------ */
/* 00 — Project overview                                               */
/* ------------------------------------------------------------------ */

export function projectOverviewPage() {
  const W = 1560;
  let parts = [];
  parts.push(text("Global Event Intelligence", 64, 78, {
    size: 30, weight: 600, ls: -0.4, fill: C.textPrimary,
  }));
  parts.push(text("Figma representation of the current application — audit-backed, page by page.", 64, 106, {
    size: 13, fill: C.textSecondary,
  }));
  parts.push(rect(64, 126, 96, 3, { rx: 1.5, fill: C.accent }));

  // Status legend
  const legendY = 158;
  [["IMPLEMENTED", C.stateOk, "exists in the running app, recreated here"],
   ["PARTIALLY IMPLEMENTED", C.stateWarn, "exists, but with a route, state or coverage gap"],
   ["NOT IMPLEMENTED", C.textTertiary, "listed as absent — never drawn as a screen"]]
    .forEach(([label, colour, note], i) => {
      const lx = 64 + i * 470;
      parts.push(circle(lx + 4, legendY + 6, 3.5, { fill: colour }));
      parts.push(text(label, lx + 14, legendY + 10, { size: 9.5, weight: 600, ls: 0.9, fill: colour }));
      parts.push(text(note, lx + 14, legendY + 24, { size: 10, fill: C.textTertiary }));
    });

  // Page index
  const pages = [
    ["00", "Project Overview", "This page — what exists and where to find it", 1],
    ["01", "Design System", "Tokens, type scale, colour roles, component boards", 1],
    ["02", "Current Application: Desktop", "15 frames — every audited screen and its key states", 15],
    ["03", "Current Application: Responsive", "Tablet 1024 and mobile 390, from the real breakpoints", 6],
    ["04", "Current Application: Components", "The 34 reusable components and their real states", 34],
    ["05", "Future Design: Desktop", "Empty until the faithful recreation is approved", 0],
    ["06", "Future Design: Responsive", "Empty until approved", 0],
    ["07", "Future Design: Components", "Empty until approved", 0],
    ["08", "Interactive Prototypes", "Flows wired to the recreated frames", 11],
    ["09", "Archive & References", "Superseded design explorations, kept for provenance", 4],
  ];
  let py = 208;
  parts.push(rect(64, py, W - 128, 30, { fill: C.raised }));
  parts.push(text("PAGE", 80, py + 19, { size: 8.5, weight: 600, ls: 1.1, fill: C.textTertiary }));
  parts.push(text("CONTENT", 140, py + 19, { size: 8.5, weight: 600, ls: 1.1, fill: C.textTertiary }));
  parts.push(text("FRAMES", W - 96, py + 19, { size: 8.5, weight: 600, ls: 1.1, fill: C.textTertiary, anchor: "end" }));
  py += 30;
  pages.forEach(([id, name, desc, count], i) => {
    if (i % 2 === 1) parts.push(rect(64, py, W - 128, 34, { fill: "rgba(16,28,44,0.45)" }));
    parts.push(text(id, 80, py + 21, { family: MONO, size: 11, fill: C.accent }));
    parts.push(text(name, 140, py + 21, { size: 11.5, weight: 600, fill: C.textPrimary }));
    parts.push(text(desc, 480, py + 21, { size: 10.5, fill: C.textTertiary }));
    parts.push(text(count ? String(count) : "—", W - 96, py + 21, {
      family: MONO, size: 11, fill: count ? C.textSecondary : C.textTertiary, anchor: "end",
    }));
    parts.push(rule(64, py + 33, W - 128, C.line));
    py += 34;
  });

  // Coverage summary
  py += 28;
  const cards = [
    ["15", "screens audited", "12 implemented · 3 partial · 0 broken"],
    ["34", "reusable components", "18 primitives · 8 shell · 8 map"],
    ["11", "workflows", "all functional in the current build"],
    ["87", "routes & handlers", "66 API endpoints · no URL routing"],
  ];
  cards.forEach(([value, label, note], i) => {
    const cx = 64 + i * ((W - 128) / 4);
    parts.push(rect(cx, py, (W - 128) / 4 - 16, 76, { rx: 10, fill: C.panel, stroke: C.line, "stroke-width": 1 }));
    parts.push(text(value, cx + 16, py + 38, { family: MONO, size: 26, weight: 600, ls: -0.6, fill: C.textPrimary }));
    parts.push(text(label, cx + 16, py + 56, { size: 11, weight: 600, fill: C.textSecondary }));
    parts.push(text(note, cx + 16, py + 69, { size: 9, fill: C.textTertiary }));
  });

  // Honesty block
  py += 96;
  parts.push(rect(64, py, W - 128, 92, {
    rx: 10, fill: "rgba(245,208,107,0.06)", stroke: "rgba(245,208,107,0.30)", "stroke-width": 1,
  }));
  parts.push(text("What this file is — and is not", 80, py + 24, { size: 12, weight: 600, fill: C.stateWarn }));
  parts.push(text("It is a recreation of the current application, built from source inspection: component trees, CSS values and route tables.", 80, py + 44, {
    size: 10.5, fill: C.textSecondary,
  }));
  parts.push(text("It is not a capture of the running app. The dev server was not started for the audit, so pixel parity is unproven.", 80, py + 60, {
    size: 10.5, fill: C.textSecondary,
  }));
  parts.push(text("Sample data in every frame is illustrative. Planned features live only on pages 05–07, and are not drawn as if they existed.", 80, py + 76, {
    size: 10.5, fill: C.textTertiary,
  }));

  return g({ name: "Project overview" }, parts);
}

export const OVERVIEW_BOUNDS = { w: 1560, h: 800 };

/* ------------------------------------------------------------------ */
/* 02 — Current application: desktop                                   */
/* ------------------------------------------------------------------ */

const DESK_SCREENS = [
  ["GEOINT / Global Map", "Map-first workspace. Header, rail, filter bar, timeline, canvas, intelligence dock.", "app/MapView.jsx", () => mapScreenFaithful({})],
  ["GEOINT / Event Selected", "A marker is selected: the dock shows the event's intelligence, and the investigation is one click away.", "MapView.jsx + MapIntelPanel.jsx", () => mapScreenFaithful({ selected: 0 })],
  ["Events / Queue", "Filterable event queue. Severity, confidence and priority are three separate scores.", "app/EventsView.jsx", () => eventsScreenFaithful({})],
  ["Event Investigation", "Stored assessment, evidence trail, three time domains, relationships and entities.", "app/EventInvestigation.jsx", () => investigationScreenFaithful({})],
  ["Countries / Indicators", "Master–detail on one screen: country table, instability score, dimensions.", "app/CountriesView.jsx", () => countriesScreenFaithful({})],
  ["Entities", "Actors extracted from reporting, with a co-mention list — not a graph.", "app/EntitiesView.jsx", () => entitiesScreenFaithful({})],
  ["Historical Intelligence", "Period comparison. Uses its own historical-* styles, not the ws-panel system.", "app/HistoricalIntelligenceDashboard.jsx", () => historicalScreenFaithful({})],
  ["Alerts & Anomalies", "Rules you set, alerts raised, and deviations found without a rule.", "app/AlertsView.jsx", () => alertsScreenFaithful({})],
  ["Provider Health", "What is collecting, what is failing, and where the gaps are.", "app/ProvidersView.jsx", () => providersScreenFaithful({})],
  ["Reports", "Generate from stored evidence, preview, then export.", "app/ReportsView.jsx", () => reportsScreenFaithful({})],
  ["System Status", "Storage, scheduler, AI capability and exposure flags.", "app/SystemView.jsx", () => systemScreenFaithful({})],
  ["Evaluation", "Pipeline accuracy against golden datasets; failed cases are never discarded.", "app/EvaluationView.jsx", () => evaluationScreenFaithful({})],
  ["Overview (orphan page)", "Reachable only from Historical's back button; no rail item is active here.", "app/OverviewView.jsx", () => overviewScreenFaithful({})],
  ["GEOINT / Fullscreen", "Map control drops the chrome; toolbar, legend and panel remain.", "MapToolbar.jsx", () => mapScreenFaithful({ fullscreen: true, selected: 0 })],
  ["Auth / Sign in", "Unauthenticated entry. One screen, two modes; the globe is a live backdrop.", "app/AuthLanding.jsx", () => authScreenFaithful({})],
];

export function desktopPage() {
  const COLS = 3;
  const GAP_X = 72;
  const GAP_Y = 96;
  const cellW = 1512;
  const cellH = 982;
  const left = 64;
  const top = 232;

  const parts = [
    text("02 · Current Application — Desktop", 64, 78, {
      size: 30, weight: 600, ls: -0.4, fill: C.textPrimary,
    }),
    text("Every audited screen at 1512 × 982, recreated from the component tree. Sample data throughout.", 64, 106, {
      size: 13, fill: C.textSecondary,
    }),
    rect(64, 126, 96, 3, { rx: 1.5, fill: C.accent }),
  ];

  DESK_SCREENS.forEach(([name, caption, source, build], i) => {
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    const x = left + col * (cellW + GAP_X);
    const y = top + row * (cellH + GAP_Y + CAP_H);
    parts.push(pinnedFrame(x, y, cellW, cellH, {
      name, caption, source,
      status: name.includes("orphan") ? "PARTIALLY IMPLEMENTED" : "IMPLEMENTED",
      node: build(),
    }));
  });

  /* ---- prototype hotspots (QA P-03/P-04) -------------------------------
     Each hotspot sits over the region of the frame that performs the action
     in the real application, and targets the frame it navigates to. */
  const pos = (i) => {
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    return {
      x: left + col * (cellW + GAP_X),
      y: top + row * (cellH + GAP_Y + CAP_H) + CAP_H,
    };
  };
  const hots = [];
  const target = (name) => DESK_SCREENS.findIndex(([n]) => n === name);
  const link = (from, x, y, w, h, to, label) => {
    if (from < 0 || to < 0) return;
    hots.push({ kind: "hotspot", name: `Flow · ${label}`, x, y, w, h, link: DESK_SCREENS[to][0] });
  };
  const mapPos = pos(target("GEOINT / Global Map"));
  const selPos = pos(target("GEOINT / Event Selected"));
  const evPos = pos(target("Events / Queue"));
  const invPos = pos(target("Event Investigation"));
  const ctryPos = pos(target("Countries / Indicators"));
  const entPos = pos(target("Entities"));
  const fscrPos = pos(target("GEOINT / Fullscreen"));
  const authPos = pos(target("Auth / Sign in"));
  const alertPos = pos(target("Alerts & Anomalies"));
  const repPos = pos(target("Reports"));

  // 01 auth → map
  link(target("Auth / Sign in"), authPos.x + 996, authPos.y + 440, 420, 38, target("GEOINT / Global Map"), "Sign in → workspace");
  // 02/03 map → event selected (a marker on the canvas, and a dock list row)
  link(target("GEOINT / Global Map"), mapPos.x + 620, mapPos.y + 420, 56, 56, target("GEOINT / Event Selected"), "Select marker");
  // 04 selected → investigation (dock primary button)
  link(target("GEOINT / Event Selected"), selPos.x + 1118, selPos.y + 700, 332, 40, target("Event Investigation"), "Open investigation");
  // 07/08 map toolbar → fullscreen
  link(target("GEOINT / Global Map"), mapPos.x + 300, mapPos.y + 262, 28, 28, target("GEOINT / Fullscreen"), "Fullscreen");
  link(target("GEOINT / Fullscreen"), fscrPos.x + 20, fscrPos.y + 740, 300, 40, target("GEOINT / Global Map"), "Exit fullscreen");
  // 09 map → countries (rail)
  link(target("GEOINT / Global Map"), mapPos.x - 68, mapPos.y + 196, 68, 36, target("Countries / Indicators"), "Rail → Countries");
  // 10 investigation → entities
  link(target("Event Investigation"), invPos.x + 528, invPos.y + 560, 340, 34, target("Entities"), "Open entity");
  // 11 alerts → reports (rail)
  link(target("Alerts & Anomalies"), alertPos.x, alertPos.y, 12, 12, target("Reports"), "Alerts → Reports");
  // events list → investigation
  link(target("Events / Queue"), evPos.x + 88, evPos.y + 200, 700, 50, target("Event Investigation"), "Open event row");
  // countries → investigation via recent events
  link(target("Countries / Indicators"), ctryPos.x + 600, ctryPos.y + 640, 800, 30, target("Event Investigation"), "Country → event");

  parts.push(...hots);

  const rows = Math.ceil(DESK_SCREENS.length / COLS);
  const W = left * 2 + COLS * cellW + (COLS - 1) * GAP_X;
  const H = top + rows * (cellH + GAP_Y + CAP_H) + 72;
  return { node: g({ name: "Desktop page" }, parts), bounds: { w: W, h: H } };
}

/* ------------------------------------------------------------------ */
/* 03 — Current application: responsive                                */
/* ------------------------------------------------------------------ */

/** Tablet 1024: desktop shell, rail 68, intel panel overlaying the map. */
export function tabletMap() {
  const w = APP.tabletW;
  const h = APP.tabletH;
  const parts = [
    rect(0, 0, w, h, { fill: C.canvas }),
    appHeader(0, 0, w, { compactHeader: true, alertCount: 2 }),
    appRail(0, APP.header, h - APP.header, { active: "map", alertCount: 2 }),
  ];
  const x = APP.rail + 16;
  const bodyW = w - APP.rail - 32;

  parts.push(viewHead(x, 68, bodyW, {
    eyebrow: "GEOINT WORKSPACE",
    title: "Global event map",
    meta: [{ label: "updated 02:41" }],
  }));
  // filter row is narrower: fewer controls visible
  parts.push(rect(x, 124, bodyW, 38, { rx: 9, fill: C.panel, stroke: C.line, "stroke-width": 1 }));
  parts.push(segmented(x + 8, 129, ["Major", "All"], { active: 1, h: 26 }).node);
  parts.push(segmented(x + 150, 129, ["24h", "7d", "30d"], { active: 1, h: 26 }).node);
  parts.push(appButton(x + 300, 129, "Filters", { variant: "ghost", h: 26 }).node);
  parts.push(appButton(x + bodyW - 74, 129, "Clear", { variant: "ghost", h: 26 }).node);

  parts.push(rect(x, 168, bodyW, 34, { rx: 9, fill: C.panel, stroke: C.line, "stroke-width": 1 }));
  parts.push(appButton(x + 8, 172, "−6h", { variant: "ghost", h: 26, w: 44 }).node);
  parts.push(text("29 Nov 14:00 → 30 Nov 14:00", x + 62, 190, { family: MONO, size: 10, fill: C.textPrimary }));
  parts.push(appButton(x + 240, 172, "+6h", { variant: "ghost", h: 26, w: 44 }).node);

  const cy = 210;
  const canvasH = h - cy - 16;
  parts.push(mapCanvas(x, cy, bodyW, canvasH, { dense: true, label: "World map · 3D globe" }));
  parts.push(mapToolbar(x + 10, cy + 10, { viewMode: "globe", compact: true }));

  // At <=1180px the intel panel overlays the map; at <=860px it becomes a sheet.
  const pw = 320;
  const px = x + bodyW - pw - 10;
  const dock = intelDock(px, cy + 10, pw, canvasH - 20, { tab: "Intel" });
  parts.push(rect(px, cy + 10, pw, canvasH - 20, { fill: "rgba(10,20,33,0.97)" }));
  parts.push(dock.node);
  parts.push(intelPanelBody(dock.bodyX, dock.bodyY, dock.bodyW, {}).node);
  return g({ name: "Tablet · map" }, parts);
}

/** Mobile 390 × 844. No rail: the drawer takes over. Panel becomes a sheet. */
export function mobileMap({ withSheet = true } = {}) {
  const w = APP.mobileW;
  const h = APP.mobileH;
  const parts = [
    rect(0, 0, w, h, { fill: C.canvas }),
    appHeader(0, 0, w, { compactHeader: true, burger: true, alertCount: 2 }),
  ];
  const x = 12;
  const bodyW = w - 24;

  parts.push(text("GEOINT WORKSPACE", x, 74, { size: 8.5, weight: 600, ls: 1.3, fill: C.textTertiary }));
  parts.push(text("Global event map", x, 96, { size: 18, weight: 600, ls: -0.2, fill: C.textPrimary }));
  parts.push(text("updated 02:41", x + bodyW, 96, { size: 9.5, fill: C.textTertiary, anchor: "end" }));

  // Filter chips row: two chips + a 44px button, per the ≤860 rules
  parts.push(filterChip(x, 108, "All events", { active: true }));
  parts.push(filterChip(x + 92, 108, "7 days", { active: true }));
  parts.push(rect(x + 172, 108, 76, 26, { rx: 999, fill: C.raised, stroke: C.line, "stroke-width": 1 }));
  parts.push(text("Filters (3)", x + 210, 125, { size: 10, fill: C.textSecondary, anchor: "middle" }));

  // map: 58dvh of 844 = 489, min 380
  const mapH = withSheet ? 400 : 560;
  parts.push(mapCanvas(x, 144, bodyW, mapH, { dense: true, selected: withSheet ? 0 : null }));

  if (withSheet) {
    // Bottom sheet: full width, top radius 16, max-height 72dvh
    const sheetY = h - 300;
    parts.push(rect(0, 144 + mapH - 60, w, sheetY - (144 + mapH - 60), { fill: "rgba(3,8,15,0.55)" }));
    parts.push(rect(0, sheetY, w, h - sheetY, { fill: "rgba(4,14,25,0.99)" }));
    parts.push(rect(0, sheetY, w, 1, { fill: C.lineStrong }));
    parts.push(rect(w / 2 - 18, sheetY + 8, 36, 4, { rx: 2, fill: C.lineStrong }));

    parts.push(text("SELECTED EVENT", 16, sheetY + 30, { size: 8, weight: 600, ls: 1.3, fill: C.textTertiary }));
    parts.push(text("Border crossing closure at Rafah", 16, sheetY + 50, { size: 13, weight: 600, fill: C.textPrimary }));
    parts.push(text("Rafah, Gaza Strip", 16, sheetY + 66, { size: 10, fill: C.textSecondary }));
    parts.push(sevBadge(16, sheetY + 76, "critical", { label: "Critical 8.7" }));
    parts.push(stateBadge(120, sheetY + 76, "ESCALATING", "danger"));

    const colW = (w - 32) / 3;
    [["SEVERITY", "8.7", SEV.critical], ["CONF", "82%", C.stateOk], ["PRIORITY", "P1", C.stateAi]]
      .forEach(([label, value, colour], i) => {
        parts.push(text(label, 16 + i * colW, sheetY + 112, { size: 7.5, weight: 600, ls: 1, fill: C.textTertiary }));
        parts.push(text(value, 16 + i * colW, sheetY + 134, { family: MONO, size: 17, weight: 600, fill: colour }));
      });

    parts.push(rect(16, sheetY + 148, w - 32, 1, { fill: C.line }));
    parts.push(text("ASSESSMENT", 16, sheetY + 166, { size: 8, weight: 600, ls: 1.3, fill: C.textTertiary }));
    parts.push(text("Two agencies report movement halted; one", 16, sheetY + 182, { size: 9.5, fill: C.textSecondary }));
    parts.push(text("official statement confirms the closure but", 16, sheetY + 195, { size: 9.5, fill: C.textSecondary }));
    parts.push(text("not its duration.", 16, sheetY + 208, { size: 9.5, fill: C.textSecondary }));
    parts.push(fact(16, sheetY + 222, w - 32, "Ingested", "29 Nov 05:06Z"));

    // Sticky action bar, 44px targets
    const barY = h - 56;
    parts.push(rect(0, barY, w, 56, { fill: C.panel }));
    parts.push(rect(0, barY, w, 1, { fill: C.lineStrong }));
    parts.push(appButton(12, barY + 7, "Investigate", { variant: "primary", h: 42, w: 180 }).node);
    parts.push(appButton(200, barY + 7, "Country", { variant: "secondary", h: 42, w: 82 }).node);
    parts.push(appButton(290, barY + 7, "", { variant: "secondary", h: 42, w: 44 }).node);
  } else {
    parts.push(mapToolbar(x, 154, { viewMode: "flat", compact: true }));
  }

  return g({ name: `Mobile · map${withSheet ? " + sheet" : ""}` }, parts);
}

/** Mobile list: the event row collapses to two columns and the scores wrap. */
export function mobileEvents() {
  const w = APP.mobileW;
  const h = APP.mobileH;
  const parts = [
    rect(0, 0, w, h, { fill: C.canvas }),
    appHeader(0, 0, w, { compactHeader: true, burger: true, alertCount: 2 }),
    text("EVENT QUEUE", 12, 74, { size: 8.5, weight: 600, ls: 1.3, fill: C.textTertiary }),
    text("Events", 12, 96, { size: 18, weight: 600, ls: -0.2, fill: C.textPrimary }),
  ];
  parts.push(field(12, 108, w - 24, "e.g. flood, election, ceasefire").node);
  parts.push(filterChip(12, 148, "Newest", { active: true }));
  parts.push(filterChip(96, 148, "Severity ≥ 6", { active: true, removable: true }));

  // Two-column row: rail + main, scores wrap underneath (workspace.css:1061)
  const rows = [["Border crossing closure at Rafah", "critical", "8.7", "82%"],
                ["Grid substation damaged in Kharkiv", "high", "7.9", "74%"],
                ["Cholera cases rise in Port-au-Prince", "high", "7.2", "68%"],
                ["Ceasefire talks resume in Jeddah", "moderate", "5.8", "88%"],
                ["Fuel shortage reported in Sanaa", "moderate", "5.1", "61%"]];
  let ry = 186;
  rows.forEach(([title, sev, score, conf]) => {
    parts.push(rect(12, ry, 3, 96, { fill: SEV[sev] }));
    parts.push(text(title, 24, ry + 18, { size: 11.5, weight: 500, fill: C.textPrimary }));
    parts.push(text("conflict · " + (sev === "low" ? "Kenya" : "mapped"), 24, ry + 34, { size: 9, fill: C.textTertiary }));
    const colW = (w - 36) / 3;
    [["SEV", score, SEV[sev]], ["CONF", conf, C.stateOk], ["PRI", "P1", C.textPrimary]].forEach(([label, value, colour], i) => {
      parts.push(text(label, 24 + i * colW, ry + 56, { size: 7.5, weight: 600, ls: 0.9, fill: C.textTertiary }));
      parts.push(text(value, 24 + i * colW, ry + 76, { family: MONO, size: 14, weight: 600, fill: colour }));
    });
    parts.push(rule(12, ry + 92, w - 24, C.line));
    ry += 100;
  });
  return g({ name: "Mobile · events" }, parts);
}

/** Mobile investigation: single column, evidence first. */
export function mobileInvestigation() {
  const w = APP.mobileW;
  const h = APP.mobileH;
  const parts = [
    rect(0, 0, w, h, { fill: C.canvas }),
    appHeader(0, 0, w, { compactHeader: true, burger: true, alertCount: 2 }),
    text("← Back", 12, 76, { size: 10.5, weight: 600, fill: C.accent }),
    sevBadge(12, 88, "critical", { label: "Critical 8.7" }),
    text("Border crossing closure at Rafah", 12, 130, { size: 17, weight: 600, ls: -0.2, fill: C.textPrimary }),
    text("Rafah · occurred 29 Nov 04:10Z", 12, 148, { size: 9.5, fill: C.textSecondary }),
  ];
  const colW = (w - 24) / 3;
  [["SEVERITY", "8.7", SEV.critical], ["CONFIDENCE", "82%", C.stateOk], ["PRIORITY", "P1", C.stateAi]]
    .forEach(([label, value, colour], i) => {
      parts.push(rect(12 + i * colW, 162, colW - 8, 62, { rx: 8, fill: C.raised, stroke: C.line, "stroke-width": 1 }));
      parts.push(text(label, 22 + i * colW, 180, { size: 7, weight: 600, ls: 0.9, fill: C.textTertiary }));
      parts.push(text(value, 22 + i * colW, 206, { family: MONO, size: 17, weight: 600, fill: colour }));
    });

  parts.push(rect(12, 238, w - 24, 108, { rx: 10, fill: C.panel, stroke: C.line, "stroke-width": 1 }));
  parts.push(text("ASSESSMENT", 24, 258, { size: 8, weight: 600, ls: 1.2, fill: C.textTertiary }));
  parts.push(text("Movement reported by two agencies; one", 24, 276, { size: 10, fill: C.textSecondary }));
  parts.push(text("official statement confirms the closure", 24, 290, { size: 10, fill: C.textSecondary }));
  parts.push(text("but not its duration.", 24, 304, { size: 10, fill: C.textSecondary }));
  parts.push(rect(24, 314, w - 48, 24, { rx: 5, fill: "rgba(139,124,255,0.10)", stroke: "rgba(139,124,255,0.35)", "stroke-width": 1 }));
  parts.push(text("Model assessment · not verified evidence", 32, 330, { size: 8.5, fill: C.stateAi }));

  parts.push(rect(12, 358, w - 24, 150, { rx: 10, fill: C.panel, stroke: C.line, "stroke-width": 1 }));
  parts.push(text("REPORTING · 4 ARTICLES", 24, 378, { size: 8, weight: 600, ls: 1.2, fill: C.textTertiary }));
  [["corroborated", "Reuters", C.stateOk], ["reported", "Al Jazeera", C.textSecondary],
   ["corroborated", "AP", C.stateOk], ["single", "Local stringer", C.stateWarn]].forEach(([status, pub, tone], i) => {
    parts.push(text(status.toUpperCase(), 24, 400 + i * 26, { size: 7, weight: 600, ls: 0.9, fill: tone }));
    parts.push(text(pub, 108, 400 + i * 26, { size: 10, fill: C.textPrimary }));
  });

  parts.push(text("TIMELINE", 24, 532, { size: 8, weight: 600, ls: 1.2, fill: C.textTertiary }));
  [["Occurred", "29 Nov 04:10Z"], ["Ingested", "29 Nov 05:06Z"]].forEach(([l, v], i) => {
    parts.push(fact(24, 544 + i * 16, w - 48, l, v));
  });

  const barY = h - 56;
  parts.push(rect(0, barY, w, 56, { fill: C.panel }));
  parts.push(rect(0, barY, w, 1, { fill: C.lineStrong }));
  parts.push(appButton(12, barY + 7, "Open on map", { variant: "primary", h: 42, w: 170 }).node);
  parts.push(appButton(190, barY + 7, "Country", { variant: "secondary", h: 42, w: 90 }).node);
  return g({ name: "Mobile · investigation" }, parts);
}

export function responsivePage() {
  const parts = [
    text("03 · Current Application — Responsive", 64, 78, {
      size: 30, weight: 600, ls: -0.4, fill: C.textPrimary,
    }),
    text("Recreated from the real CSS breakpoints. The app has no dedicated tablet layout — 860–1180px is desktop with an overlay panel.", 64, 106, {
      size: 13, fill: C.textSecondary,
    }),
    rect(64, 126, 96, 3, { rx: 1.5, fill: C.accent }),
  ];

  const y = 176;
  parts.push(pinnedFrame(64, y, 1024, 768, {
    name: "Tablet / Global Map",
    caption: "At 860–1180px: rail stays, filters thin out, the intelligence dock overlays the canvas.",
    source: "shell.css:215-241 · workspace.css:1267",
    node: tabletMap(),
  }));
  parts.push(pinnedFrame(1176, y, 390, 844, {
    name: "Mobile / Global Map",
    caption: "≤860px: rail becomes an off-canvas drawer, the panel becomes a bottom sheet.",
    source: "shell.css:220 · workspace.css:1286",
    node: mobileMap({ withSheet: true }),
  }));
  parts.push(pinnedFrame(1654, y, 390, 844, {
    name: "Mobile / Global Map · no selection",
    caption: "No selection: the map keeps the viewport; the sheet and scrim are absent.",
    source: "MapView.jsx:panelOpen",
    node: mobileMap({ withSheet: false }),
  }));
  parts.push(pinnedFrame(64, y + 982, 390, 844, {
    name: "Mobile / Events",
    caption: "Event rows collapse to two columns and the three scores wrap beneath the title.",
    source: "workspace.css:1061-1090",
    node: mobileEvents(),
  }));
  parts.push(pinnedFrame(542, y + 982, 390, 844, {
    name: "Mobile / Event Investigation",
    caption: "Single column; assessment, evidence and time domains stack; action bar is sticky.",
    source: "workspace.css:1093",
    node: mobileInvestigation(),
  }));

  // Breakpoint table
  const tx = 1020;
  const ty = y + 982;
  parts.push(rect(tx, ty, 1024, 430, { rx: 12, fill: C.panel, stroke: C.line, "stroke-width": 1 }));
  parts.push(text("Breakpoint behaviour, as implemented", tx + 24, ty + 34, {
    size: 15, weight: 600, fill: C.textPrimary,
  }));
  parts.push(text("Read from the stylesheets. Not verified in a browser during the audit.", tx + 24, ty + 54, {
    size: 10, fill: C.textTertiary,
  }));
  const rows = [
    ["≤1400", "workspace grid tightens", "workspace.css:1048"],
    ["≤1180", "brand subtitle hidden; search label + ⌘K hidden; panel overlays map", "shell.css:215 · workspace.css:1267"],
    ["≤860", "burger shown; brand text hidden; health pill hidden", "shell.css:220"],
    ["≤860", "rail → fixed 232px drawer, translateX(-105%)", "shell.css:227-241"],
    ["≤860", "intel panel → bottom sheet, 72dvh, radius 16 16 0 0", "workspace.css:1286"],
    ["≤860", "map canvas 58dvh / min 380; legend hidden", "workspace.css:1261"],
    ["≤860", "grids 1 col; stat grid 2 col; event row 2 col; timeline stacks", "workspace.css:1061"],
    ["≤560", "further tightening", "workspace.css:1093"],
    ["pointer: coarse", "touch target adjustment", "components/*.css"],
    ["reduced motion", "all transitions disabled", "throughout"],
  ];
  let ry = ty + 82;
  parts.push(rect(tx + 24, ry - 16, 976, 24, { fill: C.raised }));
  parts.push(text("QUERY", tx + 36, ry, { size: 8, weight: 600, ls: 1, fill: C.textTertiary }));
  parts.push(text("EFFECT", tx + 150, ry, { size: 8, weight: 600, ls: 1, fill: C.textTertiary }));
  parts.push(text("SOURCE", tx + 800, ry, { size: 8, weight: 600, ls: 1, fill: C.textTertiary }));
  ry += 8;
  rows.forEach(([q, effect, source]) => {
    ry += 26;
    parts.push(text(q, tx + 36, ry + 6, { family: MONO, size: 10, fill: C.accent }));
    parts.push(text(effect, tx + 150, ry + 6, { size: 10, fill: C.textSecondary }));
    parts.push(text(source, tx + 800, ry + 6, { family: MONO, size: 9, fill: C.textTertiary }));
    parts.push(rule(tx + 24, ry + 14, 976, C.line));
  });
  parts.push(text("Tablet is a synthesis: the app has no distinct 768px layout, so this frame shows the 860–1180 band and is labelled as such.",
    tx + 24, ty + 408, { size: 9.5, fill: C.stateWarn }));

  return { node: g({ name: "Responsive page" }, parts), bounds: { w: 2130, h: 1900 } };
}

/* ------------------------------------------------------------------ */
/* 08 — Interactive prototypes                                         */
/* ------------------------------------------------------------------ */

export const APP_FLOWS = [
  ["01", "Open the workspace", "Auth → Global Map", "Auth / Sign in", "GEOINT / Global Map"],
  ["02", "Select an event on the map", "Map → Event Selected", "GEOINT / Global Map", "GEOINT / Event Selected"],
  ["03", "Select from the dock list", "Map → Event Selected", "GEOINT / Global Map (Events tab)", "GEOINT / Event Selected"],
  ["04", "Open the full investigation", "Selected → Investigation", "GEOINT / Event Selected", "Event Investigation"],
  ["05", "Filter the map", "Map → filtered", "GEOINT / Global Map", "GEOINT / Global Map"],
  ["06", "Change the time window", "Live → Historical", "GEOINT / Global Map", "GEOINT / Global Map"],
  ["07", "Switch map layers", "More → layers", "GEOINT / Global Map", "GEOINT / Global Map"],
  ["08", "Fullscreen the map", "Toolbar → fullscreen", "GEOINT / Global Map", "GEOINT / Fullscreen"],
  ["09", "Country analysis", "Map → Countries", "GEOINT / Global Map", "Countries / Indicators"],
  ["10", "Entity exploration", "Investigation → Entities", "Event Investigation", "Entities"],
  ["11", "Alert and report", "Operate section", "Alerts & Anomalies", "Reports"],
];

export function prototypesPage() {
  const parts = [
    text("08 · Interactive Prototypes", 64, 78, { size: 30, weight: 600, ls: -0.4, fill: C.textPrimary }),
    text("Eleven flows through the recreated screens. Each card is a launch hotspot on the frame it names.", 64, 106, {
      size: 13, fill: C.textSecondary,
    }),
    rect(64, 126, 96, 3, { rx: 1.5, fill: C.accent }),
  ];

  const COLS = 3;
  const cw = 460;
  const ch = 132;
  APP_FLOWS.forEach(([id, name, path, from, to], i) => {
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    const x = 64 + col * (cw + 24);
    const y = 176 + row * (ch + 20);
    parts.push(rect(x, y, cw, ch, { rx: 12, fill: C.panel, stroke: C.line, "stroke-width": 1 }));
    parts.push(text(id, x + 20, y + 32, { family: MONO, size: 18, weight: 600, fill: C.accent, ls: -0.4 }));
    parts.push(text(name, x + 62, y + 28, { size: 13, weight: 600, fill: C.textPrimary }));
    parts.push(text(path, x + 62, y + 46, { size: 10, fill: C.textTertiary }));
    parts.push(rule(x + 20, y + 62, cw - 40, C.line));
    parts.push(text("FROM", x + 20, y + 80, { size: 7.5, weight: 600, ls: 1, fill: C.textTertiary }));
    parts.push(text(from, x + 20, y + 96, { size: 10, fill: C.textSecondary }));
    parts.push(text("TO", x + 20, y + 114, { size: 7.5, weight: 600, ls: 1, fill: C.textTertiary }));
    parts.push(text(to, x + 56, y + 114, { size: 10, weight: 600, fill: C.accent }));
    parts.push(appButton(x + cw - 108, y + 96, "Launch", { variant: "secondary", w: 88 }).node);
  });

  const rows = Math.ceil(APP_FLOWS.length / COLS);
  const y2 = 176 + rows * (ch + 20) + 24;
  parts.push(rect(64, y2, 1436, 108, { rx: 12, fill: C.panel, stroke: C.line, "stroke-width": 1 }));
  parts.push(text("Wiring status", 88, y2 + 28, { size: 13, weight: 600, fill: C.textPrimary }));
  parts.push(text("Reactions are created by the importer as ON_CLICK → NAVIGATE with a 250ms dissolve, targeting frames by name across pages.", 88, y2 + 50, {
    size: 10.5, fill: C.textSecondary,
  }));
  parts.push(text("11 flows · 0 unresolved targets · verified offline by check-prototype-graph.mjs, not in Figma.", 88, y2 + 72, {
    size: 10.5, fill: C.textTertiary,
  }));
  parts.push(text("Flows 05–07 change state on the same frame in the app; here they are drawn as distinct frames so each step is inspectable.", 88, y2 + 90, {
    size: 9.5, fill: C.stateWarn,
  }));

  return { node: g({ name: "Prototypes page" }, parts), bounds: { w: 1564, h: y2 + 160 } };
}

/* ------------------------------------------------------------------ */
/* In-situ state frames (QA finding A-09)                              */
/* ------------------------------------------------------------------ */

/** A screen fragment showing one of the four states inside its real panel. */
function stateFrame({ name, caption, source, status = "IMPLEMENTED", w = 1512, h = 620 }, build) {
  return { name, caption, source, status, w, h, build };
}

export const STATE_FRAMES = [
  {
    name: "Events / Loading",
    caption: "Skeletons fill the results panel while the first page resolves; the filter bar stays usable.",
    source: "EventsView.jsx:303 · Skeleton.jsx",
    build: () => {
      const parts = [rect(0, 0, 1512, 620, { fill: C.canvas })];
      parts.push(appHeader(0, 0, 1512, { alertCount: 2 }));
      parts.push(appRail(0, APP.header, 620 - APP.header, { active: "events", alertCount: 2 }));
      const x = APP.rail + 20;
      const w = 1512 - APP.rail - 40;
      parts.push(viewHead(x, 68, w, { eyebrow: "EVENT QUEUE", title: "Events", meta: [{ label: "loading" }] }));
      const p = appPanel(x, 152, w, 440, { title: "Results", eyebrowLabel: "LOADING EVENTS" });
      parts.push(p.node);
      for (let i = 0; i < 6; i += 1) {
        parts.push(skeleton(x + 24, p.bodyY + 12 + i * 46, 300, 10, { rx: 4 }));
        parts.push(skeleton(x + 24, p.bodyY + 28 + i * 46, 180, 8, { rx: 4, opacity: 0.35 }));
        parts.push(skeleton(x + w - 300, p.bodyY + 16 + i * 46, 60, 14, { rx: 4, opacity: 0.35 }));
      }
      return g({ name: "Events · loading" }, parts);
    },
  },
  {
    name: "Events / Empty",
    caption: "The query is echoed back and one exit action is offered — never a bare 'no data'.",
    source: "EventsView.jsx:305 · primitives Empty",
    build: () => {
      const parts = [rect(0, 0, 1512, 620, { fill: C.canvas })];
      parts.push(appHeader(0, 0, 1512, { alertCount: 2 }));
      parts.push(appRail(0, APP.header, 620 - APP.header, { active: "events", alertCount: 2 }));
      const x = APP.rail + 20;
      const w = 1512 - APP.rail - 40;
      parts.push(viewHead(x, 68, w, { eyebrow: "EVENT QUEUE", title: "Events", meta: [{ label: "0 rows loaded" }] }));
      parts.push(filterChip(x, 140, "Category: earthquake", { active: true, removable: true }));
      parts.push(filterChip(x + 200, 140, "Country: JP", { active: true, removable: true }));
      parts.push(filterChip(x + 340, 140, "Severity ≥ 9", { active: true, removable: true }));
      parts.push(appButton(x + 480, 140, "Clear all filters", { variant: "ghost" }).node);
      const p = appPanel(x, 190, w, 380, { title: "Results", eyebrowLabel: "0 RESULTS FOR THESE FILTERS" });
      parts.push(p.node);
      parts.push(emptyState(x + 24, p.bodyY + 90, w - 48, {
        title: "No events match these filters",
        body: "3 filters are active. Removing any one of them widens the query.",
      }));
      parts.push(appButton(x + w / 2 - 70, p.bodyY + 220, "Clear all filters", { variant: "primary", w: 140 }).node);
      return g({ name: "Events · empty" }, parts);
    },
  },
  {
    name: "Events / Error",
    caption: "Failure is named with its HTTP status and a retry; the filters are preserved.",
    source: "EventsView.jsx:301 · primitives ErrorState",
    build: () => {
      const parts = [rect(0, 0, 1512, 620, { fill: C.canvas })];
      parts.push(appHeader(0, 0, 1512, { health: "danger", alertCount: 2 }));
      parts.push(appRail(0, APP.header, 620 - APP.header, { active: "events", alertCount: 2 }));
      const x = APP.rail + 20;
      const w = 1512 - APP.rail - 40;
      parts.push(viewHead(x, 68, w, { eyebrow: "EVENT QUEUE", title: "Events", meta: [{ label: "request failed" }] }));
      parts.push(filterChip(x, 140, "7 days", { active: true, removable: true }));
      const p = appPanel(x, 190, w, 340, { title: "Results", eyebrowLabel: "COULD NOT LOAD EVENTS" });
      parts.push(p.node);
      parts.push(errorState(x + 24, p.bodyY + 30, w - 48, {
        title: "Events could not be loaded",
        message: "The request failed. The backend may not be running.",
        status: "HTTP 503",
      }));
      parts.push(text("Filters are kept, so retrying does not lose the analyst's query.", x + 24, p.bodyY + 150, {
        size: 9.5, fill: C.textTertiary,
      }));
      return g({ name: "Events · error" }, parts);
    },
  },
  {
    name: "Global Map / Layer loading",
    caption: "A layer reload keeps the map interactive and names what is loading.",
    source: "MapView.jsx:1017 · .map-loading",
    build: () => {
      const parts = [rect(0, 0, 1512, 620, { fill: C.canvas })];
      parts.push(appHeader(0, 0, 1512, { alertCount: 2 }));
      parts.push(appRail(0, APP.header, 620 - APP.header, { active: "map", alertCount: 2 }));
      const x = APP.rail + 20;
      const w = 1512 - APP.rail - 40;
      parts.push(viewHead(x, 68, w, { eyebrow: "GEOINT WORKSPACE", title: "Global event map", meta: [{ label: "refreshing…" }] }));
      parts.push(mapCanvas(x, 132, w, 456, { label: "World map · 3D globe", markers: true }));
      parts.push(mapToolbar(x + 12, 144, { viewMode: "globe" }));
      parts.push(rect(x + w / 2 - 80, 152, 160, 30, { rx: 8, fill: "rgba(10,20,33,0.95)", stroke: C.line, "stroke-width": 1 }));
      parts.push(path(`M ${x + w / 2 - 62} 174 a 7 7 0 1 0 7 -7`, { fill: "none", stroke: C.accent, "stroke-width": 2, "stroke-linecap": "round" }));
      parts.push(text("Loading map layer…", x + w / 2 - 44, 172, { size: 10.5, fill: C.textSecondary }));
      return g({ name: "Map · layer loading" }, parts);
    },
  },
];

export function statesPage() {
  const parts = [
    text("02b · Current Application — States in situ", 64, 78, { size: 30, weight: 600, ls: -0.4, fill: C.textPrimary }),
    text("The four-state contract, shown inside the real screens rather than only as component specimens.", 64, 106, {
      size: 13, fill: C.textSecondary,
    }),
    rect(64, 126, 96, 3, { rx: 1.5, fill: C.accent }),
  ];
  const COLS = 2;
  STATE_FRAMES.forEach((f, i) => {
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    const x = 64 + col * (1512 + 64);
    const y = 176 + row * (620 + 46 + 88);
    parts.push(pinnedFrame(x, y, 1512, 620, { name: f.name, caption: f.caption, source: f.source, node: f.build() }));
  });
  const rows = Math.ceil(STATE_FRAMES.length / COLS);
  return { node: g({ name: "States page" }, parts), bounds: { w: 64 * 2 + 2 * 1512 + 64, h: 176 + rows * (620 + 46 + 88) + 40 } };
}
