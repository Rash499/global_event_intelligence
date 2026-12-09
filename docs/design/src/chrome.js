/**
 * Shared application chrome: window frame, 56px workspace header and the
 * 64px navigation rail. These are reused by every screen so the mockups stay
 * pixel-identical to each other.
 */
import { TOKENS as T } from "./theme.js";
import { g, rect, text, eyebrow, rule, icon, circle, dot } from "./svgkit.js";

export const RAIL = 64;
export const HEADER = 56;

const NAV_GROUPS = [
  {
    group: "Monitor",
    items: [
      { id: "map", label: "Global Map", icon: "globe", active: true },
      { id: "overview", label: "Overview", icon: "grid" },
      { id: "events", label: "Events", icon: "list" },
      { id: "alerts", label: "Alerts", icon: "bell", badge: "7" },
    ],
  },
  {
    group: "Analyse",
    items: [
      { id: "countries", label: "Countries", icon: "flag" },
      { id: "entities", label: "Entities", icon: "nodes" },
      { id: "historical", label: "Historical", icon: "clock" },
    ],
  },
  {
    group: "Intelligence",
    items: [
      { id: "reports", label: "Reports", icon: "doc" },
      { id: "evaluation", label: "Evaluation", icon: "check" },
    ],
  },
  {
    group: "Operate",
    items: [
      { id: "providers", label: "Providers", icon: "plug" },
      { id: "system", label: "System", icon: "gear" },
    ],
  },
];

/** Application background: canvas plus the two brand radial glows. */
export function canvasBackground(w, h) {
  return g({}, [
    rect(0, 0, w, h, { fill: T.colour.canvas }),
    { tag: "ellipse", cx: w * 0.22, cy: -h * 0.12, rx: w * 0.45, ry: h * 0.42, fill: "#2EADFF", opacity: 0.07 },
    { tag: "ellipse", cx: w * 0.92, cy: h * 0.1, rx: w * 0.32, ry: h * 0.3, fill: "#7E5BFF", opacity: 0.055 },
  ]);
}

/** Product mark: a crosshair globe. */
export function brandMark(x, y, size = 26, colour = T.colour.accent) {
  const c = size / 2;
  return g({}, [
    circle(x + c, y + c, c - 1, { fill: "none", stroke: colour, "stroke-width": 1.5, opacity: 0.95 }),
    { tag: "ellipse", cx: x + c, cy: y + c, rx: (c - 1) * 0.42, ry: c - 1, fill: "none", stroke: colour, "stroke-width": 1.2, opacity: 0.6 },
    { tag: "line", x1: x + 1, y1: y + c, x2: x + size - 1, y2: y + c, stroke: colour, "stroke-width": 1.2, opacity: 0.6 },
    circle(x + c, y + c, 2.2, { fill: colour }),
  ]);
}

/**
 * Workspace header — 56px. Brand, command search, live status, alerts,
 * Collect action and account. Matches components/shell/WorkspaceHeader.jsx.
 */
export function workspaceHeader(w, { title = null } = {}) {
  const h = HEADER;
  const y = 0;
  const parts = [
    rect(0, y, w, h, { fill: "#070F1A" }),
    rule(0, h - 1, w),
    brandMark(22, 15, 26),
    text("GLOBAL EVENT", 58, 26, { size: 11.5, weight: 600, ls: 0.9, fill: T.colour.textPrimary }),
    text("INTELLIGENCE", 58, 40, { size: 11.5, weight: 600, ls: 0.9, fill: T.colour.accent }),
  ];

  // Command search field
  const sx = 232;
  const sw = 300;
  parts.push(rect(sx, 14, sw, 28, { rx: 7, fill: T.colour.panel, stroke: T.colour.line, "stroke-width": 1 }));
  parts.push(icon("search", sx + 10, 20, { size: 16, colour: T.colour.textTertiary }));
  parts.push(text("Search events, countries, entities…", sx + 34, 32, { size: 12, fill: T.colour.textTertiary }));
  parts.push(rect(sx + sw - 52, 20, 42, 16, { rx: 4, fill: T.colour.raised, stroke: T.colour.line, "stroke-width": 1 }));
  parts.push(text("Ctrl K", sx + sw - 31, 31.5, { family: "IBM Plex Mono", size: 9, fill: T.colour.textTertiary, anchor: "middle" }));

  // Right cluster — anchored to the right edge
  let rx = w - 20;
  // Account chip
  rx -= 118;
  parts.push(rect(rx, 13, 118, 30, { rx: 8, fill: T.colour.panel, stroke: T.colour.line, "stroke-width": 1 }));
  parts.push(circle(rx + 17, 28, 10, { fill: T.colour.overlay, stroke: T.colour.lineStrong, "stroke-width": 1 }));
  parts.push(text("RD", rx + 17, 31.5, { size: 9, weight: 600, fill: T.colour.accent, anchor: "middle" }));
  parts.push(text("R. Dilmin", rx + 32, 25, { size: 11, weight: 500, fill: T.colour.textPrimary }));
  parts.push(text("analyst", rx + 32, 36.5, { size: 9, fill: T.colour.textTertiary }));

  // Collect (primary action)
  rx -= 96;
  parts.push(rect(rx, 13, 88, 30, { rx: 7, fill: T.colour.accent }));
  parts.push(icon("plus", rx + 13, 20, { size: 16, colour: T.colour.textInverse, strokeWidth: 2 }));
  parts.push(text("Collect", rx + 33, 32, { size: 11.5, weight: 600, fill: T.colour.textInverse }));

  // Alerts bell with count
  rx -= 34;
  parts.push(icon("bell", rx, 20, { size: 16, colour: T.colour.textSecondary }));
  parts.push(circle(rx + 15, 19, 6.4, { fill: T.colour.sevCritical }));
  parts.push(text("7", rx + 15, 21.6, { size: 8, weight: 700, fill: T.colour.textInverse, anchor: "middle" }));

  // Live status
  rx -= 132;
  parts.push(rect(rx, 16, 122, 24, { rx: 6, fill: "rgba(87,224,174,0.08)", stroke: "rgba(87,224,174,0.28)", "stroke-width": 1 }));
  parts.push(dot(rx + 12, 28, 3.2, T.colour.stateOk, { glow: true }));
  parts.push(text("LIVE", rx + 22, 25.5, { size: 9, weight: 700, ls: 0.9, fill: T.colour.stateOk }));
  parts.push(text("16/16 providers", rx + 22, 36, { size: 9, fill: T.colour.textTertiary }));

  return g({}, parts);
}

/**
 * Navigation rail — 64px collapsed icon strip with grouped sections.
 * The Global Map entry is visually anchored as the primary workspace.
 */
export function navigationRail(h, { activeId = "map", offsetY = 0 } = {}) {
  const w = RAIL;
  const parts = [
    rect(0, offsetY, w, h, { fill: "#070F1A" }),
    rect(w - 1, offsetY, 1, h, { fill: T.colour.line }),
  ];

  let y = offsetY + 20;
  for (const group of NAV_GROUPS) {
    if (group !== NAV_GROUPS[0]) {
      parts.push(rect(20, y - 8, 24, 1, { fill: "#14243424" }));
    }
    y += 6;
    for (const item of group.items) {
      const active = item.id === activeId;
      if (active) {
        parts.push(rect(8, y, 48, 44, { rx: 9, fill: T.colour.accentSoft }));
        parts.push(rect(0, y + 10, 2.5, 24, { rx: 1.5, fill: T.colour.accent }));
      }
      parts.push(icon(item.icon, 24, y + 14, {
        size: 17,
        colour: active ? T.colour.accent : "#6C8296",
        strokeWidth: active ? 1.75 : 1.5,
      }));
      if (item.badge) {
        parts.push(circle(41, y + 12, 6.6, { fill: T.colour.sevCritical }));
        parts.push(text(item.badge, 41, y + 14.8, { size: 8, weight: 700, fill: "#04121C", anchor: "middle" }));
      }
      y += 44;
    }
    y += 10;
  }
  return g({}, parts);
}

/**
 * Frame chrome: window chrome is intentionally omitted (Figma presents the
 * frame); this draws the app shell background only.
 */
export function appShell(w, h, { activeId = "map" } = {}) {
  return g({}, [
    canvasBackground(w, h),
    workspaceHeader(w),
    navigationRail(h - HEADER, { activeId, offsetY: HEADER }),
  ]);
}

export { NAV_GROUPS };
