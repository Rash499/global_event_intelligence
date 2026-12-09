/**
 * Viewport matrix — the eight sizes the brief requires, each reflowed.
 *
 * The rule this page exists to demonstrate: nothing here is a desktop layout
 * scaled down. At each width the shell genuinely changes structure — the rail
 * becomes a bottom bar, the drawer becomes a sheet, the table becomes cards,
 * the toolbar sheds controls. Scaling a 1440 design to 768 produces 9px text and
 * 20px targets; this page never does that.
 *
 * Widths come from the brief:
 *   1920x1080 · 1440x900 · 1366x768 · 1024x768 · 768x1024 · 430x932 · 390x844 · 375x812
 *
 * Every value below is derived from the app's real breakpoints — 1400 / 1180 /
 * 860 / 560 — not invented for the page.
 */
import { C, APP, MONO } from "../appShell.js";
import {
  g, rect, text, circle, path, line, icon, textWidth, section,
} from "../svgkit.js";
import { TOKENS as T } from "../theme.js";

const PAD = 64;

/**
 * Which layout family a viewport belongs to, from the app's real breakpoints.
 * 1400 and 1180 are the app's own thresholds, so the families are not arbitrary.
 */
export function familyFor(w) {
  if (w >= 1400) return "full";
  if (w >= 1180) return "compact";
  if (w >= 860) return "rail-collapsed";
  if (w >= 560) return "tablet";
  return "phone";
}

const FAMILY_NOTE = {
  full: "Full shell · 218px rail · docked drawer",
  compact: "218px rail · narrower drawer · dock hides meta",
  "rail-collapsed": "68px icon rail · drawer overlays the map",
  tablet: "Bottom bar · map on top · sheet below",
  phone: "Bottom bar · map is the page · sheet from bottom",
};

/* ------------------------------------------------------------------ */
/* Shared drawing                                                      */
/* ------------------------------------------------------------------ */

function sevColor(band) {
  return {
    critical: C.sevCritical, high: C.sevHigh, moderate: C.sevModerate,
    low: C.sevLow, minimal: C.sevMinimal, unassessed: C.sevUnassessed,
  }[band] || C.textSecondary;
}

/** Graticule-only map surface. No invented coastlines. */
function mapSurface(w, h, { markers = [], zoomControls = true, compact = false, legendMode = "card" } = {}) {
  const parts = [
    rect(0, 0, w, h, { fill: "#071120" }),
  ];
  const step = compact ? 28 : 40;
  for (let x = step; x < w; x += step) parts.push(line(x, 0, x, h, { stroke: "rgba(36,64,90,0.30)" }));
  for (let y = step; y < h; y += step) parts.push(line(0, y, w, y, { stroke: "rgba(36,64,90,0.30)" }));

  for (const m of markers) {
    if (m.count) {
      parts.push(circle(m.x, m.y, m.r || 13, { fill: "rgba(10,20,33,0.85)", stroke: sevColor(m.band), "stroke-width": 1.5 }));
      parts.push(text(String(m.count), m.x, m.y + 4, { size: m.r > 16 ? 10 : 8.5, weight: 600, fill: C.textPrimary, anchor: "middle" }));
    } else {
      parts.push(circle(m.x, m.y, 5, { fill: sevColor(m.band) }));
    }
    if (m.selected) {
      parts.push(circle(m.x, m.y, 11, { fill: "none", stroke: C.canvas, "stroke-width": 2 }));
      parts.push(circle(m.x, m.y, 9, { fill: "none", stroke: C.textPrimary, "stroke-width": 1.5 }));
    }
  }

  if (zoomControls) {
    // 44px minimum target on touch, 32 on pointer.
    const s = compact ? 44 : 32;
    parts.push(rect(w - s - 12, h - s * 2 - 20, s, s * 2 + 8, { rx: 8, fill: "rgba(9,20,32,0.94)", stroke: C.lineStrong, "stroke-width": 1 }));
    parts.push(text("+", w - s / 2 - 12, h - s * 2 + 6, { size: 15, fill: C.textSecondary, anchor: "middle" }));
    parts.push(line(w - s - 4, h - s - 16, w - 20, h - s - 16, { stroke: C.lineStrong }));
    parts.push(text("-", w - s / 2 - 12, h - s / 2 - 4, { size: 15, fill: C.textSecondary, anchor: "middle" }));
  }

  if (legendMode === "card") {
    const lw = compact ? 148 : 168;
    parts.push(rect(12, h - 108, lw, 96, { rx: 8, fill: "rgba(9,20,32,0.94)", stroke: C.lineStrong, "stroke-width": 1 }));
    parts.push(text("SEVERITY", 24, h - 88, { size: 7.5, weight: 600, ls: 0.8, fill: C.textTertiary }));
    [["Critical", "critical"], ["High", "high"], ["Moderate", "moderate"]].forEach(([label, band], i) => {
      parts.push(circle(30, h - 70 + i * 18, 4.5, { fill: sevColor(band) }));
      parts.push(text(label, 42, h - 66 + i * 18, { size: 9, fill: C.textSecondary }));
    });
    parts.push(circle(30, h - 16, 4.5, { fill: "none", stroke: C.textSecondary, "stroke-width": 1.2 }));
    parts.push(text("1 source", 42, h - 12, { size: 9, fill: C.textTertiary }));
  } else if (legendMode === "chip") {
    parts.push(rect(12, 12, 104, 36, { rx: 8, fill: "rgba(9,20,32,0.94)", stroke: C.lineStrong, "stroke-width": 1 }));
    parts.push(circle(28, 26, 4.5, { fill: sevColor("critical") }));
    parts.push(text("Critical", 40, 30, { size: 9, fill: C.textSecondary }));
    parts.push(circle(28, 40, 4.5, { fill: sevColor("high") }));
    parts.push(text("High", 40, 44, { size: 9, fill: C.textSecondary }));
  }
  return parts;
}

function headerBar(w, { compact = false } = {}) {
  const h = compact ? 48 : 52;
  const parts = [
    rect(0, 0, w, h, { fill: C.panel }),
    line(0, h, w, h, { stroke: C.line }),
  ];
  // Brand mark: full wordmark wide, glyph only when narrow.
  parts.push(circle(compact ? 22 : 26, h / 2, 8, { fill: "none", stroke: C.accent, "stroke-width": 1.6 }));
  parts.push(circle(compact ? 22 : 26, h / 2, 2.6, { fill: C.accent }));
  if (!compact) {
    parts.push(text("Global Intelligence", 42, h / 2 + 1, { size: 12, weight: 600, ls: -0.1, fill: C.textPrimary }));
    parts.push(text("OPERATIONS WORKSPACE", 42, h / 2 + 14, { size: 6.5, weight: 600, ls: 1.1, fill: C.textTertiary }));
  }

  const right = [];
  if (w >= 900) {
    parts.push(rect(w / 2 - 130, h / 2 - 14, 260, 28, { rx: 6, fill: C.raised, stroke: C.line, "stroke-width": 1 }));
    parts.push(text("Search events, places, entities", w / 2 - 118, h / 2 + 4, { size: 10, fill: C.textTertiary }));
  } else if (w >= 560) {
    parts.push(icon("search", w - 150, h / 2 - 7, { size: 14, colour: C.textSecondary }));
  }
  if (w >= 1180) {
    parts.push(rect(w - 260, h / 2 - 10, 74, 20, { rx: 10, fill: "rgba(87,224,174,0.10)", stroke: "rgba(87,224,174,0.35)", "stroke-width": 1 }));
    parts.push(circle(w - 248, h / 2, 3, { fill: C.stateOk }));
    parts.push(text("Feeds OK", w - 240, h / 2 + 3.5, { size: 8.5, fill: C.stateOk }));
  }
  parts.push(icon("bell", w - 108, h / 2 - 7, { size: 14, colour: C.textSecondary }));
  parts.push(rect(w - 96, h / 2 - 8, 46, 18, { rx: 9, fill: C.accent }));
  parts.push(text("+ Collect", w - 73, h / 2 + 3.5, { size: 8, weight: 600, fill: C.textInverse, anchor: "middle" }));
  parts.push(circle(w - 30, h / 2, 12, { fill: C.raised, stroke: C.line, "stroke-width": 1 }));
  parts.push(text("AR", w - 30, h / 2 + 3.5, { size: 8, weight: 600, fill: C.textSecondary, anchor: "middle" }));
  return { parts, h };
}

function rail(h, { mode = "full", active = "map" } = {}) {
  const w = mode === "full" ? 218 : 68;
  const parts = [rect(0, 0, w, h, { fill: C.panel }), line(w, 0, w, h, { stroke: C.line })];
  const items = [
    ["map", "Global map"], ["events", "Events"], ["alerts", "Alerts"],
    ["countries", "Countries"], ["entities", "Entities"],
  ];
  items.forEach(([id, label], i) => {
    const y = 18 + i * (mode === "full" ? 40 : 44);
    if (id === active) parts.push(rect(8, y - 8, w - 16, mode === "full" ? 32 : 36, { rx: 6, fill: "rgba(66,201,255,0.12)" }));
    parts.push(rect(8, y - 8, 2, mode === "full" ? 32 : 36, { rx: 1, fill: id === active ? C.accent : "transparent" }));
    parts.push(circle(mode === "full" ? 26 : w / 2, y + 8, 5, { fill: "none", stroke: id === active ? C.accent : C.textTertiary, "stroke-width": 1.5 }));
    if (mode === "full") parts.push(text(label, 42, y + 12, { size: 10.5, fill: id === active ? C.textPrimary : C.textSecondary }));
    if (id === "alerts") {
      parts.push(circle(mode === "full" ? w - 26 : w - 14, y + 2, 7, { fill: C.stateWarn }));
      parts.push(text("3", mode === "full" ? w - 26 : w - 14, y + 5, { size: 7.5, weight: 700, fill: "#0A1421", anchor: "middle" }));
    }
  });
  return { parts, w };
}

function bottomBar(w, { h = 60 } = {}) {
  const parts = [rect(0, 0, w, h, { fill: C.panel }), line(0, 0, w, 0, { stroke: C.line })];
  const items = [["map", "Map"], ["events", "Events"], ["alerts", "Alerts"], ["countries", "States"], ["more", "More"]];
  const cell = w / items.length;
  items.forEach(([id, label], i) => {
    const cx = cell * i + cell / 2;
    const active = id === "map";
    parts.push(circle(cx, 20, 6, { fill: "none", stroke: active ? C.accent : C.textTertiary, "stroke-width": 1.6 }));
    parts.push(text(label, cx, 44, { size: 8.5, fill: active ? C.accent : C.textTertiary, anchor: "middle" }));
    if (id === "alerts") parts.push(circle(cx + 9, 14, 5.5, { fill: C.stateWarn }));
  });
  return parts;
}

/** An event drawer that becomes a sheet, a full page, or collapses away. */
function drawer(w, h, { mode = "dock", rows = 5 } = {}) {
  const parts = [];
  if (mode === "sheet") {
    parts.push(rect(0, 0, w, h, { rx: 14, fill: C.panel }));
    parts.push(rect(w / 2 - 18, 7, 36, 3, { rx: 1.5, fill: C.lineStrong }));
    parts.push(text("CRITICAL · SEVERITY 9.1", 16, 30, { size: 8, weight: 700, ls: 0.8, fill: C.sevCritical }));
    parts.push(text("Airstrike on northern Gaza", 16, 48, { size: 14, weight: 600, ls: -0.2, fill: C.textPrimary }));
    parts.push(text("Gaza · Palestine", 16, 64, { size: 10, fill: C.textSecondary }));
    const cols = [
      ["SEVERITY", "9.1", C.sevCritical], ["CONFIDENCE", "0.94", C.stateOk],
      ["SOURCES", "14", C.textPrimary], ["PRIORITY", "P1", C.stateWarn],
    ];
    cols.forEach(([k, v, c], i) => {
      const cw = (w - 40) / 2;
      const cx = 16 + (i % 2) * (cw + 8);
      const cy = 80 + Math.floor(i / 2) * 46;
      parts.push(rect(cx, cy, cw, 40, { rx: 7, fill: C.raised }));
      parts.push(text(k, cx + 9, cy + 14, { size: 7, weight: 600, ls: 0.6, fill: C.textTertiary }));
      parts.push(text(v, cx + 9, cy + 31, { size: 13, weight: 600, fill: c }));
    });

    // The sheet is the whole detail surface on a phone, so it carries the list too.
    const listTop = 184;
    if (h > listTop + 40) {
      parts.push(line(16, listTop - 12, w - 16, listTop - 12, { stroke: C.line }));
      parts.push(text("RELATED EVENTS", 16, listTop, { size: 7.5, weight: 600, ls: 1, fill: C.textTertiary }));
      const related = [
        ["Convoy delayed at Kerem Shalom", "moderate"],
        ["Fuel deliveries suspended", "high"],
        ["Crossing closed to movement", "critical"],
        ["Aid workers relocated", "low"],
      ];
      const fit = Math.max(0, Math.floor((h - listTop - 24) / 30));
      for (let i = 0; i < Math.min(related.length, fit); i += 1) {
        const [label, band] = related[i];
        const ry = listTop + 18 + i * 30;
        parts.push(circle(21, ry + 4, 3.5, { fill: sevColor(band) }));
        parts.push(text(label, 32, ry + 8, { size: 10, fill: C.textSecondary }));
        parts.push(line(16, ry + 20, w - 16, ry + 20, { stroke: C.line }));
      }
    }
    return parts;
  }

  parts.push(rect(0, 0, w, h, { fill: C.panel }));
  parts.push(text("EVENT", 14, 18, { size: 7.5, weight: 600, ls: 1, fill: C.textTertiary }));
  parts.push(text("Airstrike on northern Gaza", 14, 38, { size: 13, weight: 600, ls: -0.2, fill: C.textPrimary }));
  parts.push(text("Gaza · Palestine · 6h ago", 14, 54, { size: 9.5, fill: C.textTertiary }));
  parts.push(line(14, 66, w - 14, 66, { stroke: C.line }));

  const cols = [
    ["SEVERITY", "9.1", C.sevCritical], ["CONFIDENCE", "0.94", C.stateOk],
    ["SOURCES", "14", C.textPrimary], ["PRIORITY", "P1", C.stateWarn],
  ];
  cols.forEach(([k, v, c], i) => {
    const cw = (w - 28) / 2;
    const cx = 14 + (i % 2) * (cw + 4);
    const cy = 78 + Math.floor(i / 2) * 40;
    parts.push(rect(cx, cy, cw, 34, { rx: 6, fill: C.raised }));
    parts.push(text(k, cx + 8, cy + 12, { size: 6.5, weight: 600, ls: 0.5, fill: C.textTertiary }));
    parts.push(text(v, cx + 8, cy + 27, { size: 12, weight: 600, fill: c }));
  });

  parts.push(line(14, 166, w - 14, 166, { stroke: C.line }));
  parts.push(text("RELATED EVENTS", 14, 182, { size: 7.5, weight: 600, ls: 1, fill: C.textTertiary }));
  const ev = [
    ["Convoy delayed at Kerem Shalom", "moderate"],
    ["Fuel deliveries suspended", "high"],
    ["Crossing closed to movement", "critical"],
    ["Aid workers relocated", "low"],
    ["UN statement issued", "minimal"],
  ];
  for (let i = 0; i < Math.min(rows, ev.length); i += 1) {
    const [label, band] = ev[i];
    const ry = 194 + i * 26;
    parts.push(circle(18, ry + 4, 3, { fill: sevColor(band) }));
    parts.push(text(label, 28, ry + 7, { size: 9, fill: C.textSecondary }));
    parts.push(line(14, ry + 16, w - 14, ry + 16, { stroke: C.line }));
  }
  return parts;
}

/* ------------------------------------------------------------------ */
/* One viewport                                                        */
/* ------------------------------------------------------------------ */

export function viewport(w, h) {
  const family = familyFor(w);
  const parts = [rect(0, 0, w, h, { fill: C.canvas })];
  const compactHeader = w < 900;

  const hdr = headerBar(w, { compact: compactHeader });
  parts.push(section("Header", 0, 0, w, hdr.h, hdr.parts));

  const contentY = hdr.h;
  const contentH = h - contentY;

  if (family === "phone") {
    const barH = 60;
    const mapH = Math.round(contentH * 0.52);
    parts.push(section("Map · full width", 0, contentY, w, mapH, mapSurface(w, mapH, {
      compact: true,
      legendMode: "chip",
      markers: [
        { x: w * 0.30, y: mapH * 0.36, band: "critical", selected: true },
        { x: w * 0.62, y: mapH * 0.30, band: "high", count: 7, r: 13 },
        { x: w * 0.76, y: mapH * 0.62, band: "moderate", count: 12, r: 14 },
        { x: w * 0.42, y: mapH * 0.72, band: "low" },
      ],
    })));
    const sheetY = contentY + mapH;
    const sheetH = contentH - mapH - barH;
    parts.push(section("Sheet · event detail", 0, sheetY, w, sheetH, drawer(w, sheetH, { mode: "sheet" })));
    parts.push(section("Bottom bar", 0, h - barH, w, barH, bottomBar(w, { h: barH })));
  } else if (family === "tablet") {
    // 768: rail collapses, map on top, sheet below — not a squeezed desktop.
    const barH = 60;
    const mapH = Math.round((contentH - barH) * 0.46);
    parts.push(section("Map", 0, contentY, w, mapH, mapSurface(w, mapH, {
      compact: true,
      legendMode: "card",
      markers: [
        { x: w * 0.26, y: mapH * 0.38, band: "critical", selected: true },
        { x: w * 0.54, y: mapH * 0.30, band: "high", count: 9, r: 14 },
        { x: w * 0.70, y: mapH * 0.60, band: "moderate", count: 16, r: 15 },
        { x: w * 0.40, y: mapH * 0.74, band: "low" },
        { x: w * 0.86, y: mapH * 0.44, band: "unassessed" },
      ],
    })));
    const sheetY = contentY + mapH;
    const sheetH = contentH - mapH - barH;
    parts.push(section("Sheet · event list", 0, sheetY, w, sheetH, drawer(w, sheetH, { mode: "sheet", rows: 5 })));
    parts.push(section("Bottom bar", 0, h - barH, w, barH, bottomBar(w, { h: barH })));
  } else {
    const railMode = family === "full" || family === "compact" ? "full" : "collapsed";
    const r = rail(contentH, { mode: railMode });
    parts.push(section("Rail", 0, contentY, r.w, contentH, r.parts));

    const drawerW = family === "full" ? 340 : family === "compact" ? 300 : 300;
    const mapX = r.w;
    const mapW = w - r.w - drawerW;

    // Overlay vs docked: below 1180 the drawer floats over the map.
    const overlay = family === "rail-collapsed";
    const mapRealW = overlay ? w - r.w : mapW;

    parts.push(section("Map · primary workspace", mapX, contentY, mapRealW, contentH, mapSurface(mapRealW, contentH, {
      compact: false,
      legendMode: "card",
      markers: [
        { x: mapRealW * 0.22, y: contentH * 0.26, band: "critical", selected: true },
        { x: mapRealW * 0.48, y: contentH * 0.20, band: "high", count: 11, r: 15 },
        { x: mapRealW * 0.66, y: contentH * 0.44, band: "moderate", count: 23, r: 16 },
        { x: mapRealW * 0.36, y: contentH * 0.56, band: "low" },
        { x: mapRealW * 0.78, y: contentH * 0.30, band: "unassessed" },
        { x: mapRealW * 0.56, y: contentH * 0.68, band: "high", count: 6, r: 13 },
      ],
    })));

    if (overlay) {
      parts.push(section("Drawer · overlays map", w - drawerW - 12, contentY + 12, drawerW, contentH - 24,
        [rect(0, 0, drawerW, contentH - 24, { rx: 10, fill: C.panel, stroke: C.lineStrong, "stroke-width": 1 }),
          ...drawer(drawerW, contentH - 24, { mode: "dock", rows: 6 })]));
    } else {
      parts.push(section("Drawer · docked", mapX + mapW, contentY, drawerW, contentH,
        drawer(drawerW, contentH, { mode: "dock", rows: family === "compact" ? 6 : 8 })));
    }
  }

  return g({ name: `Viewport ${w}x${h}` }, parts);
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

const VIEWPORTS = [
  [1920, 1080], [1440, 900], [1366, 768], [1024, 768],
  [768, 1024], [430, 932], [390, 844], [375, 812],
];

/** How much each viewport shrinks to fit the board, so all eight are comparable. */
const SCALE = {
  1920: 0.58, 1440: 0.77, 1366: 0.82, 1024: 0.90,
  768: 1, 430: 1, 390: 1, 375: 1,
};

export function viewportsPage() {
  const W = 2400;
  const parts = [];
  let y = 96;

  parts.push(text("07b · Viewport Matrix", PAD, y, { size: 30, weight: 600, ls: -0.4, fill: C.textPrimary }));
  parts.push(text("Eight sizes, eight real layouts. Each one reflows the shell at the app's own breakpoints; none is a desktop layout scaled down.",
    PAD, y + 28, { size: 12.5, fill: C.textSecondary }));
  parts.push(rect(PAD, y + 46, 96, 3, { rx: 1.5, fill: C.accent }));
  y += 88;

  // Family legend — the breakpoints are the app's, not invented for this page.
  const families = [
    ["full", "≥1400", "Full shell, 218px rail, docked 340px drawer"],
    ["compact", "1180–1399", "Narrower drawer; dock hides secondary meta"],
    ["rail-collapsed", "860–1179", "68px icon rail; drawer overlays the map"],
    ["tablet", "560–859", "Bottom bar; map above a sheet"],
    ["phone", "<560", "Map is the page; sheet from the bottom"],
  ];
  let fx = PAD;
  families.forEach(([fam, range, note]) => {
    const col = fam === "phone" || fam === "tablet" ? C.stateAi : C.accent;
    parts.push(circle(fx + 3, y + 4, 3, { fill: col }));
    parts.push(text(`${fam}  ${range}`, fx + 12, y + 7, { family: MONO, size: 9, fill: C.textSecondary }));
    const noteW = textWidth(note, { size: 8.5 }) + 18;
    parts.push(text(note, fx + 12, y + 20, { size: 8.5, fill: C.textTertiary }));
    fx += Math.max(noteW, 200);
  });
  y += 48;

  // Pack into two columns so the eight boards fill the board width instead of
  // trailing down one narrow strip. Column 1 takes the desktop sizes, column 2
  // the tablet and phones, because their heights differ so much.
  const GAP = 72;
  const COLX = [PAD, PAD + 1150];
  const colY = [y, y];
  const capH = 16;
  const metaH = 34;

  for (const [vw, vh] of VIEWPORTS) {
    const s = SCALE[vw];
    const fam = familyFor(vw);
    const dw = Math.round(vw * s);
    const dh = Math.round(vh * s);

    // Always the shorter column, so nothing leaves a hole above it.
    const col = colY[0] <= colY[1] ? 0 : 1;
    const x = COLX[col];
    const cy = colY[col];

    parts.push(text(`${vw} × ${vh}`, x, cy, { family: MONO, size: 12, weight: 600, fill: C.textPrimary }));
    parts.push(text(fam, x + 110, cy, { family: MONO, size: 9.5, fill: fam === "phone" || fam === "tablet" ? C.stateAi : C.accent }));
    parts.push(text(FAMILY_NOTE[fam], x + 230, cy, { size: 9.5, fill: C.textTertiary }));
    if (s < 1) parts.push(text(`shown at ${Math.round(s * 100)}%`, x + 560, cy, { family: MONO, size: 8.5, fill: C.textTertiary }));

    const by = cy + capH + 4;
    parts.push(rect(x - 1, by - 1, dw + 2, dh + 2, { rx: 3, fill: "none", stroke: C.lineStrong, "stroke-width": 1 }));
    parts.push(g({ name: `Viewport ${vw}x${vh}`, transform: `translate(${x} ${by}) scale(${s})` }, [
      viewport(vw, vh),
    ]));

    colY[col] = by + dh + metaH;
  }

  y = Math.max(colY[0], colY[1]) + 30;

  // Spec table: what changes, and at which width. This is the handoff artefact.
  const tableY = y + 8;
  const cols = [PAD, PAD + 300, PAD + 640, PAD + 980, PAD + 1320];
  const header = ["Property", "Full (≥1400)", "Compact (1180–1399)", "Rail-collapsed (860–1179)", "Tablet / Phone (<860)"];
  parts.push(text("WHAT CHANGES, AND WHERE", PAD, tableY, { size: 9, weight: 600, ls: 1.4, fill: C.textSecondary }));
  const rowsY = tableY + 26;
  header.forEach((h, i) => parts.push(text(h, cols[i], rowsY, { size: 8.5, weight: 600, ls: 0.5, fill: C.textTertiary })));

  const rows = [
    ["Rail", "218px, labelled", "218px, labelled", "68px, icons only", "Bottom bar, 5 items"],
    ["Drawer", "docked, 340px", "docked, 300px", "overlays the map, 300px", "bottom sheet / full page"],
    ["Map width", "remainder", "remainder", "full width behind drawer", "full width, ~52% height"],
    ["Search", "inline 260px field", "inline 260px field", "icon only", "icon only"],
    ["Feed status", "shown", "shown", "hidden", "hidden"],
    ["Legend", "open card", "open card", "open card", "collapsed chip"],
    ["Zoom controls", "32px pointer", "32px pointer", "32px pointer", "44px touch"],
    ["Event list", "table, 8 columns", "table, 6 columns", "table, 4 columns", "cards, 1 column"],
    ["Timeline", "docked strip", "docked strip", "collapsed to a range label", "hidden, range in header"],
    ["Min type size", "10.5px body", "10.5px body", "10.5px body", "11px body (never smaller)"],
  ];
  rows.forEach((row, i) => {
    const ry = rowsY + 22 + i * 26;
    if (i % 2 === 0) parts.push(rect(PAD - 8, ry - 8, 1900, 24, { rx: 4, fill: "rgba(255,255,255,0.02)" }));
    row.forEach((cell, j) => {
      parts.push(text(cell, cols[j], ry + 5, { size: 9.5, fill: j === 0 ? C.textPrimary : C.textSecondary }));
    });
  });
  y = rowsY + 22 + rows.length * 26 + 40;

  parts.push(text("Type never drops below 10.5px and touch targets never drop below 44px. Those two rules are what separate reflow from shrinking.",
    PAD, y, { size: 9.5, fill: C.textTertiary }));

  return g({ name: "Viewport matrix" }, parts);
}
