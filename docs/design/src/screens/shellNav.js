/**
 * Application shell and information architecture.
 *
 * Covers brief §3.1 (shared shell), §7 (IA and navigation) and §9 (responsive
 * shell) on one page. The shells are drawn by `viewport()` from
 * ./viewports.js — the same function behind the eight-size matrix — so a change
 * to the shell lands everywhere at once instead of being re-drawn here.
 *
 * The route tree is transcribed from frontend/src/App.jsx's render switch and
 * frontend/src/navigation/workspaceNav.js, not from documentation. Both were
 * read for this page; where they disagree, this page records the disagreement
 * (see the note under the tree).
 */
import { C, APP, MONO } from "../appShell.js";
import { g, rect, text, circle, line, path, icon, textWidth } from "../svgkit.js";
import { TOKENS as T } from "../theme.js";
import { viewport } from "./viewports.js";

const W = 1780;
const PAD = 64;

/* ------------------------------------------------------------------ */
/* Route inventory — transcribed from App.jsx case labels              */
/* ------------------------------------------------------------------ */

/**
 * Every destination the render switch in App.jsx actually handles.
 * `screen` is the literal case label; `nav` is how workspaceNav reaches it.
 */
export const ROUTES = [
  { screen: "map", view: "MapView", group: "Monitor", rail: "Global Map", kind: "workspace" },
  { screen: "overview", view: "OverviewView", group: "Monitor", rail: "Overview", kind: "workspace" },
  { screen: "analytics", view: "AnalyticsOverviewView", group: "Analyse", rail: "Analytics Overview", kind: "workspace" },
  { screen: "events", view: "EventsView", group: "Monitor", rail: "Events", kind: "workspace" },
  { screen: "alerts", view: "AlertsView", group: "Monitor", rail: "Alerts", kind: "workspace" },
  { screen: "countries", view: "CountriesView", group: "Analyse", rail: "Countries", kind: "workspace" },
  { screen: "entities", view: "EntitiesView", group: "Analyse", rail: "Entities", kind: "workspace" },
  { screen: "historical", view: "HistoricalIntelligenceDashboard", group: "Analyse", rail: "Historical Intelligence", kind: "workspace" },
  { screen: "reports", view: "ReportsView", group: "Operate", rail: "Reports", kind: "workspace" },
  { screen: "providers", view: "ProvidersView", group: "Operate", rail: "Providers", kind: "workspace" },
  { screen: "system", view: "SystemView", group: "Operate", rail: "System", kind: "workspace" },
  { screen: "evaluation", view: "EvaluationView", group: "Operate", rail: "Evaluation", kind: "workspace" },
  { screen: "situations", view: "SituationsView", group: "—", rail: null, kind: "routable, link-only" },
  { screen: "cases", view: "CasesView", group: "—", rail: null, kind: "routable, link-only" },
  { screen: "event", view: "EventInvestigation", group: "—", rail: null, kind: "detail" },
  { screen: "country", view: "CountriesView (initialSelection)", group: "—", rail: null, kind: "detail" },
  { screen: "weather-detail", view: "WeatherDashboard", group: "—", rail: null, kind: "detail" },
];

/** The Analyse tab strip. The rail is guard-capped at 12, so Analyse navigates by tabs. */
export const ANALYSE_TABS = [
  ["Overview", "analytics", "Period snapshot"],
  ["Countries", "countries", "Compare risk"],
  ["Entities", "entities", "Who is involved"],
  ["Historical Intelligence", "historical", "Search records"],
];

/* ------------------------------------------------------------------ */
/* Navigation states                                                   */
/* ------------------------------------------------------------------ */

const NAV_STATES = [
  ["Default", "Resting. Icon in text-tertiary, label secondary.", { icon: C.textTertiary, label: C.textSecondary }],
  ["Hover", "Raised fill behind the row.", { bg: C.raised, icon: C.textSecondary, label: C.textPrimary }],
  ["Active", "Accent bar plus accent icon. The section is on screen.", { bg: C.accentSoft, bar: C.accent, icon: C.accent, label: C.textPrimary, active: true }],
  ["Focus", "Double ring. Keyboard arrival, not selection.", { icon: C.textSecondary, label: C.textPrimary, ring: true }],
  ["Disabled", "Section unavailable. 45% opacity, no hover.", { icon: C.textTertiary, label: C.textTertiary, disabled: true }],
];

function navRow(x, y, w, { icon: iconColour, label: labelColour, bg = null, bar = null, ring = false, active = false, disabled = false, label = "Countries" }) {
  const parts = [];
  if (bg) parts.push(rect(x, y, w, 34, { rx: 6, fill: bg }));
  if (bar) parts.push(rect(x, y + 6, 2, 22, { rx: 1, fill: bar }));
  parts.push(circle(x + 22, y + 17, 5, { fill: "none", stroke: iconColour, "stroke-width": 1.6 }));
  parts.push(text(label, x + 38, y + 21, { size: 10.5, weight: active ? 600 : 400, fill: labelColour }));
  if (ring) {
    parts.push(rect(x - 2, y - 2, w + 4, 38, { rx: 8, fill: "none", stroke: C.canvas, "stroke-width": 2 }));
    parts.push(rect(x - 2, y - 2, w + 4, 38, { rx: 8, fill: "none", stroke: C.focus, "stroke-width": 2 }));
  }
  return g({ name: label }, parts);
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export function shellNavigationPage() {
  const parts = [];
  let y = 96;

  parts.push(text("00b · Application Shell & Navigation", PAD, y, { size: 30, weight: 600, ls: -0.4, fill: C.textPrimary }));
  parts.push(text("One shell, four widths, five navigation states, and the complete route inventory read from App.jsx. Every workspace uses this shell — none re-implements it.",
    PAD, y + 28, { size: 12.5, fill: C.textSecondary }));
  parts.push(rect(PAD, y + 46, 96, 3, { rx: 1.5, fill: C.accent }));
  y += 96;

  /* ---------------- 1. Shell anatomy ---------------- */
  parts.push(text("1 · SHELL ANATOMY", PAD, y, { size: 9, weight: 600, ls: 1.4, fill: C.textSecondary }));
  parts.push(text("Four bands, fixed order, in every workspace. Content scrolls between the header and the footer; the rail and header do not.",
    PAD, y + 16, { size: 10.5, fill: C.textTertiary }));
  y += 48;

  const bands = [
    ["Header", "52px", "Brand, global search, feed status, alerts, Collect, account", C.accent],
    ["Rail", "218 / 68px", "Ten sections in three groups; collapses to icons below 1180", C.stateAi],
    ["Content", "flex", "The workspace. Owns its own primary action and its own empty states", C.stateOk],
    ["Footer", "32px", "Data freshness and sample-data notice. Hidden on the map workspace", C.textTertiary],
  ];
  bands.forEach(([name, size, note, colour], i) => {
    const ry = y + i * 46;
    parts.push(rect(PAD, ry, 3, 34, { rx: 1.5, fill: colour }));
    parts.push(text(name, PAD + 16, ry + 14, { size: 11, weight: 600, fill: C.textPrimary }));
    parts.push(text(size, PAD + 16, ry + 30, { family: MONO, size: 8.5, fill: C.textTertiary }));
    parts.push(text(note, PAD + 130, ry + 20, { size: 10, fill: C.textSecondary }));
  });
  y += bands.length * 46 + 20;

  parts.push(rect(PAD, y, W - PAD * 2, 44, { rx: 8, fill: "rgba(66,201,255,0.06)", stroke: "rgba(66,201,255,0.30)", "stroke-width": 1 }));
  parts.push(text("The rail plus a #/… hash router: the address bar is the current page and back/forward restore it. No breadcrumb trail exists — PROPOSED: a trail in the view head.",
    PAD + 16, y + 27, { size: 10.5, fill: C.textSecondary }));
  y += 72;

  /* ---------------- 2. Four widths ---------------- */
  parts.push(text("2 · THE SHELL AT EACH WIDTH", PAD, y, { size: 9, weight: 600, ls: 1.4, fill: C.textSecondary }));
  parts.push(text("The brief's four targets. Each is a real reflow of the same shell, not a scaled copy.",
    PAD, y + 16, { size: 10.5, fill: C.textTertiary }));
  y += 48;

  const shells = [
    [1440, 900, 0.42, "Desktop", "218px labelled rail · 340px docked drawer"],
    [1280, 800, 0.46, "Laptop", "218px rail · 300px drawer · dock meta hidden"],
    [768, 1024, 0.52, "Tablet", "Bottom bar · map above a sheet"],
    [390, 844, 0.62, "Mobile", "Map is the page · sheet from the bottom"],
  ];
  // Two rows of two. Four across put the 390 board past the page edge.
  const shellTop = y;
  const colX = [PAD, PAD + 900];
  const rowY = [shellTop, 0];
  let widest = 0;
  shells.forEach(([w, h, s, name, note], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const dw = Math.round(w * s);
    const dh = Math.round(h * s);
    if (row === 1 && rowY[1] === 0) rowY[1] = rowY[0] + 480;
    const ox = colX[col];
    const oy = rowY[row];
    parts.push(text(name, ox, oy, { size: 11, weight: 600, fill: C.textPrimary }));
    parts.push(text(`${w} × ${h}`, ox + 100, oy, { family: MONO, size: 9, fill: C.textTertiary }));
    parts.push(text(note, ox, oy + 16, { size: 9, fill: C.textTertiary }));
    parts.push(rect(ox - 1, oy + 28, dw + 2, dh + 2, { rx: 3, fill: "none", stroke: C.lineStrong, "stroke-width": 1 }));
    parts.push(g({ name: `${name} ${w}x${h}`, transform: `translate(${ox} ${oy + 28}) scale(${s})` }, [
      viewport(w, h),
    ]));
    widest = Math.max(widest, dw);
  });
  y = rowY[1] + 480 + 130;

  /* ---------------- 3. Navigation states ---------------- */
  parts.push(text("3 · NAVIGATION STATES", PAD, y, { size: 9, weight: 600, ls: 1.4, fill: C.textSecondary }));
  parts.push(text("Five states, drawn on the rail row itself. Active and Focus are different things and must not look alike.",
    PAD, y + 16, { size: 10.5, fill: C.textTertiary }));
  y += 48;

  // A backdrop that matches the rail so the states read in context.
  const navW = 232;
  const navH = NAV_STATES.length * 42 + 24;
  parts.push(rect(PAD, y, navW, navH, { rx: 10, fill: C.panel, stroke: C.line, "stroke-width": 1 }));
  NAV_STATES.forEach(([name, note, opts], i) => {
    const ry = y + 14 + i * 42;
    parts.push(navRow(PAD + 8, ry, navW - 16, { ...opts, disabled: opts.disabled }));
  });

  const nx = PAD + navW + 32;
  NAV_STATES.forEach(([name, note, opts], i) => {
    const ry = y + 14 + i * 42;
    parts.push(text(name, nx, ry + 13, { size: 10.5, weight: 600, fill: C.textPrimary }));
    parts.push(text(note, nx, ry + 27, { size: 9.5, fill: C.textTertiary }));
  });
  y += navH + 40;

  parts.push(rect(PAD, y, W - PAD * 2, 44, { rx: 8, fill: "rgba(245,208,107,0.05)", stroke: "rgba(245,208,107,0.28)", "stroke-width": 1 }));
  parts.push(text("The rail's expanded/collapsed state lives in sessionStorage, so a reload silently changes the layout width with no visible cue. PROPOSED: persist the choice and show the toggle.",
    PAD + 16, y + 27, { size: 10, fill: C.textSecondary }));
  y += 72;

  /* ---------------- 4. Route inventory ---------------- */
  parts.push(text("4 · ROUTE INVENTORY", PAD, y, { size: 9, weight: 600, ls: 1.4, fill: C.textSecondary }));
  parts.push(text("Every destination the render switch in App.jsx handles. Transcribed from the case labels, not from documentation.",
    PAD, y + 16, { size: 10.5, fill: C.textTertiary }));
  y += 46;

  const cols = [PAD, PAD + 190, PAD + 330, PAD + 700, PAD + 1010, PAD + 1270];
  ["SCREEN", "REACT VIEW", "GROUP", "RAIL LABEL", "KIND", "DESIGNED ON"].forEach((h, i) => {
    parts.push(text(h, cols[i], y, { size: 8, weight: 600, ls: 0.8, fill: C.textTertiary }));
  });
  y += 16;

  const kindColour = {
    workspace: C.textSecondary,
    detail: C.accent,
    "not-a-rail-item": C.stateAi,
  };
  ROUTES.forEach((r, i) => {
    const ry = y + i * 24;
    if (i % 2 === 0) parts.push(rect(PAD - 8, ry - 10, W - PAD * 2 + 16, 24, { rx: 4, fill: "rgba(255,255,255,0.02)" }));
    parts.push(text(r.screen, cols[0], ry, { family: MONO, size: 9, fill: C.textPrimary }));
    parts.push(text(r.view, cols[1], ry, { family: MONO, size: 8.5, fill: C.textSecondary }));
    parts.push(text(r.group, cols[2], ry, { size: 9, fill: C.textTertiary }));
    parts.push(text(r.rail || "— (not a rail item)", cols[3], ry, { size: 9, fill: r.rail ? C.textSecondary : C.stateAi }));
    parts.push(text(r.kind, cols[4], ry, { family: MONO, size: 8.5, fill: kindColour[r.kind] }));
    parts.push(text("02-current-desktop", cols[5], ry, { family: MONO, size: 8.5, fill: C.textTertiary }));
  });
  y += ROUTES.length * 24 + 24;

  /* ---------------- 5. Discrepancies ---------------- */
  parts.push(text("5 · WHERE THE CODE AND THE COMMENTS DISAGREE", PAD, y, { size: 9, weight: 600, ls: 1.4, fill: C.stateWarn }));
  parts.push(text("Found by reading workspaceNav.js against App.jsx. Recorded, not resolved — the resolution belongs to the application.",
    PAD, y + 16, { size: 10.5, fill: C.textTertiary }));
  y += 44;

  const drift = [
    ["workspaceNav.js:21", "Lists `dashboard` as \"analytics dashboard (existing feature, kept as-is)\""],
    ["workspaceNav.js:32", "Adds `analytics` — \"Analytics Overview\" — as a real rail section"],
    ["Sections cap", "workspaceNav.test.js:32 asserts <= 12 sections; there are exactly 12."],
    ["situations / cases", "Routable and in the hash router, but in no rail group: reached only from Overview links."],
    ["weather-detail", "Serialises to `#/map?mode=weather` — it has no hash of its own."],
  ];
  drift.forEach(([where, what], i) => {
    const ry = y + i * 30;
    parts.push(text(where, PAD, ry, { family: MONO, size: 9, fill: C.stateWarn }));
    parts.push(text(what, PAD + 200, ry, { size: 9.5, fill: C.textTertiary }));
  });
  y += drift.length * 30 + 18;

  parts.push(rect(PAD, y, W - PAD * 2, 62, { rx: 8, fill: "rgba(139,124,255,0.06)", stroke: "rgba(139,124,255,0.30)", "stroke-width": 1 }));
  parts.push(text("WHY THIS MATTERS FOR THE DESIGN", PAD + 16, y + 24, { size: 8.5, weight: 700, ls: 1, fill: C.stateAi }));
  parts.push(text("Analytics Overview IS a real page (AnalyticsOverviewView, period-scoped). It is drawn on 02-current-desktop. The stale `dashboard` comment is residue",
    PAD + 16, y + 42, { size: 10, fill: C.textSecondary }));
  parts.push(text("from an earlier structure and should be removed from workspaceNav.js — a code handoff item, not a design one.",
    PAD + 16, y + 56, { size: 10, fill: C.textSecondary }));
  y += 62 + 40;

  /* ---------------- 6. IA tree ---------------- */
  parts.push(text("6 · INFORMATION ARCHITECTURE", PAD, y, { size: 9, weight: 600, ls: 1.4, fill: C.textSecondary }));
  y += 28;

  const treeX = PAD + 30;
  const groups = [
    ["Monitor", ["Global Map (map)", "Events", "Alerts"]],
    ["Analyse", ["Countries", "Entities", "Historical Intelligence"]],
    ["Operate", ["Reports", "Providers", "System", "Evaluation"]],
  ];
  let ty = y;
  const trunkH = groups.reduce((sum, [, items]) => sum + items.length * 26 + 58, 0) - 30;
  parts.push(rect(PAD + 6, ty + 14, 1, trunkH, { fill: C.lineStrong }));
  groups.forEach(([group, items]) => {
    parts.push(circle(PAD + 6, ty + 14, 4, { fill: C.accent }));
    parts.push(text(group, treeX, ty + 18, { size: 11, weight: 600, fill: C.textPrimary }));
    items.forEach((item, j) => {
      const iy = ty + 44 + j * 26;
      parts.push(path(`M ${PAD + 7} ${iy - 6} L ${PAD + 26} ${iy - 6}`, { stroke: C.lineStrong, "stroke-width": 1, fill: "none" }));
      parts.push(text(item, treeX + 24, iy, { size: 9.5, fill: C.textSecondary }));
    });
    ty += items.length * 26 + 58;
  });

  // Non-rail destinations, drawn separately because that is the point.
  const dx = PAD + 420;
  parts.push(text("REACHED, NOT LISTED", dx, y + 8, { size: 8, weight: 600, ls: 1, fill: C.stateAi }));
  [
    ["situations", "Overview: \"Open situations\" button"],
    ["cases", "Overview: \"Open cases\" button"],
    ["analytics", "also a rail item, and an Analyse tab"],
    ["event", "map / events / countries: select an event"],
    ["country", "map: select a country"],
    ["weather-detail", "map: weather mode, then open a brief"],
  ].forEach(([screen, how], i) => {
    const iy = y + 34 + i * 38;
    parts.push(text(screen, dx, iy, { family: MONO, size: 9.5, fill: C.accent }));
    parts.push(text(how, dx, iy + 14, { size: 9, fill: C.textTertiary }));
  });

  const gx = PAD + 900;
  parts.push(text("SHELL RULES", gx, y + 8, { size: 8, weight: 600, ls: 1, fill: C.textTertiary }));
  [
    "Every workspace renders inside PageFrame — one container, one gutter.",
    "The map workspace hides the footer; it owns the full viewport.",
    "Detail screens (event, country, weather) keep the rail and header.",
    "No workspace draws its own header or rail.",
    "The rail never shows a count for a section with no queue.",
  ].forEach((rule, i) => {
    const iy = y + 34 + i * 30;
    parts.push(circle(gx + 3, iy - 3, 2.5, { fill: C.accent }));
    parts.push(text(rule, gx + 14, iy, { size: 9.5, fill: C.textSecondary }));
  });
  y = ty + 20;


  /* ---------------- 7. Analyse tab strip ---------------- */
  y += 28;
  parts.push(text("7 · THE ANALYSE TAB STRIP", PAD, y, { size: 9, weight: 600, ls: 1.4, fill: C.textSecondary }));
  parts.push(text("The rail is guard-capped at 12 sections (workspaceNav.test.js:32). Analyse therefore carries its own four-tab strip, repeated on every Analyse page.",
    PAD, y + 16, { size: 10.5, fill: C.textTertiary }));
  y += 42;

  const tabX = [PAD, PAD + 300, PAD + 600, PAD + 860];
  ANALYSE_TABS.forEach(([label, id, purpose], i) => {
    const x = tabX[i];
    const active = i === 0;
    parts.push(rect(x, y, 270, 46, { rx: 8, fill: active ? "rgba(66,201,255,0.10)" : C.panel, stroke: active ? C.accent : C.line, "stroke-width": 1 }));
    parts.push(text(label, x + 14, y + 20, { size: 11, weight: 600, fill: active ? C.textPrimary : C.textSecondary }));
    parts.push(text(purpose, x + 14, y + 34, { size: 9, fill: C.textTertiary }));
    parts.push(text(id, x + 254, y + 20, { family: MONO, size: 8.5, fill: active ? C.accent : C.textTertiary, anchor: "end" }));
    if (active) parts.push(rect(x, y + 44, 270, 2, { rx: 1, fill: C.accent }));
  });
  y += 46 + 18;
  parts.push(text("Page navigations, not tab panels: the markup is a <nav> of buttons with aria-current=\"page\" — no tablist contract is implied. Drawing them as a tablist would be a design that contradicts the code.",
    PAD, y, { size: 9.5, fill: C.textTertiary }));
  y += 30;

  return g({ name: "Shell and navigation page" }, parts);
}
