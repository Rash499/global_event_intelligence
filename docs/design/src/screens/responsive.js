/**
 * Phase 5 — responsive layouts.
 *
 * These are re-layouts, not shrunk desktop art:
 *
 *   desktop  1512 — rail + map + right panel + timeline + list
 *   tablet   1024 — rail collapses to a 56px icon bar; the intel panel becomes
 *                   a bottom sheet over the map; the list becomes 3 columns
 *   mobile    390 — rail becomes a tab bar at the bottom; filters become a
 *                   full-screen sheet; the event list becomes cards; the map
 *                   keeps the top 55% of the screen
 *
 * Touch targets are 44px minimum on tablet and mobile. Nothing is hidden that
 * a user needs; things move rather than disappear.
 */
import { TOKENS as T } from "../theme.js";
import { g, rect, text, eyebrow, rule, icon, circle, path, line, textWidth, section, hotspot } from "../svgkit.js";
import { brandMark } from "../chrome.js";
import { worldCanvas, marker, clusterMarker, mapToolbar, legend, SEV_COLOUR } from "../mapkit.js";
import { SAMPLE_EVENTS, CLUSTERS, SEVERITY_LABEL } from "../data/sampleEvents.js";
import { eventColumns } from "../workspace.js";

const EV = SAMPLE_EVENTS;
const GAZA = EV[0];

/* ------------------------------------------------------------------ */
/* Shared pieces                                                       */
/* ------------------------------------------------------------------ */

function statusBar(w, { dark = true } = {}) {
  // A device status bar is chrome, not product UI, but omitting it makes a
  // mobile frame read as a crop rather than a screen.
  const parts = [rect(0, 0, w, 24, { fill: dark ? "#04090F" : "#04090F" })];
  parts.push(text("04:12", 20, 16, { family: "IBM Plex Mono", size: 10, weight: 600, fill: T.colour.textSecondary }));
  parts.push(text("LTE", w - 74, 16, { family: "IBM Plex Mono", size: 9, fill: T.colour.textTertiary }));
  [0, 1, 2, 3].forEach((i) => parts.push(rect(w - 52 + i * 5, 16 - i * 1.6 - 2, 3, 3 + i * 1.6, { rx: 1, fill: T.colour.textTertiary })));
  parts.push(rect(w - 30, 9, 18, 9, { rx: 2, stroke: T.colour.textTertiary, "stroke-width": 1 }));
  parts.push(rect(w - 28, 11, 11, 5, { rx: 1, fill: T.colour.stateOk }));
  return g({}, parts);
}

function topBar(w, { compact = false, title = "Global map", count = "2,418" } = {}) {
  const parts = [rect(0, 24, w, compact ? 56 : 60, { fill: "#070F1A" }), rule(0, 24 + (compact ? 56 : 60) - 1, w)];
  parts.push(brandMark(16, compact ? 36 : 38, 24));
  if (compact) {
    parts.push(text(title, 48, 50, { size: 14, weight: 600, ls: -0.1, fill: T.colour.textPrimary }));
    parts.push(text(`${count} events · 24h`, 48, 64, { family: "IBM Plex Mono", size: 9, fill: T.colour.textTertiary }));
  } else {
    parts.push(text("GLOBAL EVENT INTELLIGENCE", 48, 46, { size: 10.5, weight: 600, ls: 0.9, fill: T.colour.textPrimary }));
    parts.push(text(title, 48, 68, { size: 17, weight: 600, ls: -0.2, fill: T.colour.textPrimary }));
    parts.push(text(`${count} events · 96 countries · 24h`, 48, 86, { size: 10, fill: T.colour.textTertiary }));
  }
  // Live pill + account
  const pillW = 66;
  const px = w - pillW - (compact ? 52 : 60);
  parts.push(rect(px, compact ? 40 : 44, pillW, 22, { rx: 6, fill: "rgba(87,224,174,0.08)", stroke: "rgba(87,224,174,0.28)", "stroke-width": 1 }));
  parts.push(circle(px + 12, compact ? 51 : 55, 3, { fill: T.colour.stateOk }));
  parts.push(text("LIVE", px + 21, compact ? 54 : 58, { size: 8.5, weight: 700, ls: 0.8, fill: T.colour.stateOk }));
  if (!compact) {
    parts.push(rect(w - 46, 44, 30, 22, { rx: 6, fill: T.colour.panel, stroke: T.colour.line, "stroke-width": 1 }));
    parts.push(text("RD", w - 31, 59, { size: 8.5, weight: 600, fill: T.colour.accent, anchor: "middle" }));
  }
  return g({}, parts);
}

function filterChips(w, y, { count = 3, scroll = false } = {}) {
  const parts = [];
  const chips = [
    ["Severity", "2.5+"],
    ["Window", "24h"],
    ["Category", "All"],
  ].slice(0, count);
  let x = 16;
  for (const [label, value] of chips) {
    const lw = textWidth(label, { size: 10.5, weight: 500 });
    const vw = textWidth(value, { size: 10.5, weight: 600 });
    const cw = 12 + lw + 6 + vw + 12;
    parts.push(rect(x, y, cw, 30, { rx: 7, fill: T.colour.panel, stroke: T.colour.line, "stroke-width": 1 }));
    parts.push(text(label, x + 12, y + 19, { size: 10.5, weight: 500, fill: T.colour.textTertiary }));
    parts.push(text(value, x + 12 + lw + 6, y + 19, { size: 10.5, weight: 600, fill: T.colour.textPrimary }));
    x += cw + 8;
  }
  // Filter button — always reachable, 44px tall on touch
  const bw = 44;
  const bx = w - bw - 16;
  parts.push(rect(bx, y - 4, bw, 38, { rx: 8, fill: T.colour.accentSoft, stroke: "rgba(66,201,255,0.42)", "stroke-width": 1 }));
  parts.push(path(`M${bx + 14} ${y + 9}h16M${bx + 16} ${y + 15}h12M${bx + 19} ${y + 21}h6`, {
    stroke: T.colour.accent,
    "stroke-width": 1.6,
    fill: "none",
    "stroke-linecap": "round",
  }));
  return g({}, parts);
}

function bottomTabBar(w, h, { active = "map" } = {}) {
  const tabs = [
    { id: "map", label: "Map", icon: "globe" },
    { id: "events", label: "Events", icon: "list" },
    { id: "alerts", label: "Alerts", icon: "bell", badge: "7" },
    { id: "reports", label: "Reports", icon: "doc" },
    { id: "more", label: "More", icon: "grid" },
  ];
  const barH = 64;
  const y = h - barH;
  const parts = [rect(0, y, w, barH, { fill: "#070F1A" }), rect(0, y, w, 1, { fill: T.colour.line })];
  const cw = w / tabs.length;
  tabs.forEach((tab, i) => {
    const cx = cw * i + cw / 2;
    const on = tab.id === active;
    // 44px tall hit area per tab
    parts.push(rect(cw * i + 2, y + 6, cw - 4, 52, { rx: 8, fill: on ? T.colour.accentSoft : "none" }));
    parts.push(icon(tab.icon, cx - 9, y + 12, { size: 18, colour: on ? T.colour.accent : "#6C8296" }));
    parts.push(text(tab.label, cx, y + 48, { size: 9.5, weight: on ? 600 : 500, fill: on ? T.colour.accent : T.colour.textTertiary, anchor: "middle" }));
    if (tab.badge) {
      parts.push(circle(cx + 12, y + 15, 6.5, { fill: T.colour.sevCritical }));
      parts.push(text(tab.badge, cx + 12, y + 17.5, { size: 8, weight: 700, fill: T.colour.textInverse, anchor: "middle" }));
    }
  });
  return g({}, parts);
}

/* ------------------------------------------------------------------ */
/* Tablet — 1024 × 768                                                 */
/* ------------------------------------------------------------------ */

export function tabletWorkspace() {
  const W = 1024;
  const H = 768;
  const parts = [];
  parts.push(rect(0, 0, W, H, { fill: T.colour.canvas }));
  parts.push(topBar(W));
  parts.push(filterChips(W, 96, { count: 3 }));

  // Bands: header 88 · filters 52 · map 286 · sheet 176 · timeline 60 · list fills
  const mapY = 140;
  const mapH = 286;
  const box = { x: 0, y: 0, w: W, h: mapH };
  const mapKids = [worldCanvas(box, { graticuleStep: 20 })];
  for (const cl of CLUSTERS) {
    if (cl.name === "Gaza") continue;
    mapKids.push(clusterMarker(cl, box, {}));
  }
  const gm = marker(GAZA, box, { selected: true });
  mapKids.push(gm.node);
  mapKids.push(circle(gm.x, gm.y, gm.r + 2, { fill: "none", stroke: "#FFFFFF", "stroke-width": 1.4 }));
  mapKids.push(mapToolbar(12, 10, {}));
  mapKids.push(legend(W - 174, 10, { w: 162 }));
  parts.push(section("Tablet · map", 0, mapY, W, mapH, mapKids));

  // ---- Bottom sheet -------------------------------------------------
  const sheetY = mapY + mapH;
  const sheetH = 176;
  const sheet = [];
  sheet.push(rect(0, 0, W, sheetH, { fill: "#080F19" }));
  sheet.push(rect(0, 0, W, 1, { fill: T.colour.lineStrong }));
  sheet.push(rect(W / 2 - 20, 7, 40, 4, { rx: 2, fill: T.colour.lineStrong }));

  const half = W / 2;
  // Left: selected event, three bands with fixed offsets
  sheet.push(rect(24, 24, 3, 52, { rx: 1.5, fill: SEV_COLOUR(GAZA.sev) }));
  sheet.push(text("CRITICAL · SEVERITY 9.1", 38, 34, { size: 8.5, weight: 700, ls: 0.9, fill: SEV_COLOUR(GAZA.sev) }));
  sheet.push(text(GAZA.title, 38, 52, { size: 13.5, weight: 600, ls: -0.2, fill: T.colour.textPrimary }));
  sheet.push(text(`${GAZA.place} · ${GAZA.country}`, 38, 69, { size: 9.5, fill: T.colour.textTertiary }));

  [["SEVERITY", "9.1", 24], ["IMPORTANCE", "8.8", 104], ["CONFIDENCE", "0.94", 200], ["SOURCES", "14", 300]].forEach(
    ([k, v, x]) => {
      sheet.push(text(k, x, 92, { size: 7.5, weight: 600, ls: 0.6, fill: T.colour.textTertiary }));
      sheet.push(text(v, x, 112, { family: "IBM Plex Mono", size: 15, weight: 600, fill: k === "SEVERITY" ? SEV_COLOUR(9.1) : T.colour.textPrimary }));
    }
  );

  // Right: event list, three columns
  sheet.push(rect(half + 8, 20, 1, 118, { fill: T.colour.line }));
  sheet.push(eyebrow("EVENTS IN WINDOW", half + 24, 30, T.colour.textTertiary));
  EV.slice(0, 3).forEach((ev, i) => {
    const ry = 52 + i * 28;
    sheet.push(rect(half + 24, ry - 9, 2.5, 13, { rx: 1.25, fill: SEV_COLOUR(ev.sev) }));
    sheet.push(text(ev.sev.toFixed(1), half + 32, ry + 1, { family: "IBM Plex Mono", size: 10, weight: 500, fill: SEV_COLOUR(ev.sev) }));
    sheet.push(text(ev.title.length > 44 ? `${ev.title.slice(0, 43)}…` : ev.title, half + 74, ry - 3, { size: 10.5, weight: 500, fill: T.colour.textPrimary }));
    sheet.push(text(`${ev.country} · ${ev.src} src · ${ev.age}`, half + 74, ry + 9, { size: 8.5, fill: T.colour.textTertiary }));
  });

  // Action band, 44px targets, below the content
  const actY = sheetH - 54;
  sheet.push(rect(0, actY - 10, W, 1, { fill: T.colour.line }));
  sheet.push(rect(24, actY, 168, 44, { rx: 9, fill: T.colour.accent }));
  sheet.push(text("Open intelligence", 108, actY + 27, { size: 11.5, weight: 600, fill: T.colour.textInverse, anchor: "middle" }));
  sheet.push(rect(200, actY, 128, 44, { rx: 9, fill: "none", stroke: T.colour.lineStrong, "stroke-width": 1 }));
  sheet.push(text("Full map", 264, actY + 27, { size: 11.5, weight: 500, fill: T.colour.textSecondary, anchor: "middle" }));
  parts.push(section("Tablet · bottom sheet", 0, sheetY, W, sheetH, sheet));

  // ---- Timeline -----------------------------------------------------
  const tlY = sheetY + sheetH;
  const tlH = 60;
  const tl = [rect(0, 0, W, tlH, { fill: "#070F1A" }), rect(0, 0, W, 1, { fill: T.colour.line })];
  tl.push(icon("clock", 16, 20, { size: 18, colour: T.colour.textTertiary }));
  tl.push(text("24h window", 40, 26, { family: "IBM Plex Mono", size: 9.5, fill: T.colour.textTertiary }));
  const bars = [6, 9, 5, 7, 12, 18, 26, 22, 16, 19, 24, 30, 28, 21, 17, 23, 31, 37, 29, 24, 18, 21, 27, 33, 25, 19, 14, 11];
  const tw = W - 130;
  bars.forEach((b, i) => {
    const bh = Math.max(2, (b / 37) * 26);
    tl.push(rect(40 + (i * tw) / bars.length, 46 - bh, tw / bars.length - 1.5, bh, { rx: 1, fill: T.colour.accent, opacity: 0.75 }));
  });
  tl.push(circle(W - 34, 30, 16, { fill: T.colour.accent }));
  tl.push(path(`M${W - 38} 22l11 8-11 8Z`, { fill: T.colour.textInverse }));
  parts.push(section("Tablet · timeline", 0, tlY, W, tlH, tl));

  // ---- Remaining list, fills the rest of the screen ------------------
  const listY = tlY + tlH;
  const listH = H - listY;
  const list = [rect(0, 0, W, listH, { fill: T.colour.canvas }), rect(0, 0, W, 1, { fill: T.colour.line })];
  list.push(text("All events", 20, 26, { size: 11.5, weight: 600, fill: T.colour.textPrimary }));
  list.push(text("2,418", 92, 26, { family: "IBM Plex Mono", size: 10.5, fill: T.colour.accent }));
  const rowsFit = Math.max(1, Math.floor((listH - 44) / 30));
  EV.slice(0, rowsFit).forEach((ev, i) => {
    const ry = 46 + i * 30;
    list.push(rect(20, ry - 9, 2.5, 13, { rx: 1.25, fill: SEV_COLOUR(ev.sev) }));
    list.push(text(ev.sev.toFixed(1), 28, ry + 1, { family: "IBM Plex Mono", size: 10, weight: 500, fill: SEV_COLOUR(ev.sev) }));
    list.push(text(ev.title.length > 56 ? `${ev.title.slice(0, 55)}…` : ev.title, 74, ry - 3, { size: 11, weight: 500, fill: T.colour.textPrimary }));
    list.push(text(`${ev.country} · ${ev.cat}`, 74, ry + 9, { size: 8.5, fill: T.colour.textTertiary }));
    list.push(text(`${ev.src} src · ${Math.round(ev.conf * 100)}% · ${ev.age}`, W - 24, ry, { family: "IBM Plex Mono", size: 9, fill: T.colour.textTertiary, anchor: "end" }));
  });
  parts.push(section("Tablet · event list", 0, listY, W, listH, list));

  return { node: g({}, parts), hotspots: [hotspot("Tablet · open intel", 24, sheetY + sheetH - 54, 168, 44, "2.2 Event selected")] };
}

/* ------------------------------------------------------------------ */
/* Mobile — 390 × 844                                                  */
/* ------------------------------------------------------------------ */

export function mobileWorkspace({ withSheet = false } = {}) {
  const W = 390;
  const H = 844;
  const parts = [];
  parts.push(rect(0, 0, W, H, { fill: T.colour.canvas }));
  parts.push(statusBar(W));
  parts.push(topBar(W, { compact: true }));

  parts.push(filterChips(W, 92, { count: 2 }));

  // Bands: status 24 · header 56 · filters 52 · map fills · tab bar 64
  const mapY = 132;
  const mapH = withSheet ? 186 : 360;
  const box = { x: 0, y: 0, w: W, h: mapH };
  const mapKids = [worldCanvas(box, { graticuleStep: 30 })];
  for (const cl of CLUSTERS.slice(0, 4)) {
    if (cl.name === "Gaza") continue;
    mapKids.push(clusterMarker(cl, box, {}));
  }
  if (!withSheet) {
    const gm = marker(GAZA, box, { selected: true });
    mapKids.push(gm.node);
    mapKids.push(circle(gm.x, gm.y, gm.r + 2, { fill: "none", stroke: "#FFFFFF", "stroke-width": 1.4 }));
  }
  // Mobile toolbar: only what matters at this size, 44px targets
  mapKids.push(rect(12, 10, 168, 44, { rx: 10, fill: "rgba(9,20,32,0.96)", stroke: T.colour.lineStrong, "stroke-width": 1 }));
  ["layers", "plus", "minus", "expand"].forEach((ic, i) => {
    mapKids.push(icon(ic, 26 + i * 40, 23, { size: 18, colour: T.colour.textSecondary }));
  });
  // Legend collapses to a chip; the full legend lives in the layer sheet
  mapKids.push(rect(W - 124, 10, 112, 44, { rx: 10, fill: "rgba(9,20,32,0.96)", stroke: T.colour.lineStrong, "stroke-width": 1 }));
  mapKids.push(circle(W - 108, 26, 5, { fill: SEV_COLOUR(9.1) }));
  mapKids.push(text("Critical 8.5+", W - 96, 30, { size: 9.5, weight: 500, fill: T.colour.textSecondary }));
  mapKids.push(circle(W - 108, 42, 5, { fill: "none", stroke: T.colour.textSecondary, "stroke-width": 1.2 }));
  mapKids.push(text("1 source", W - 96, 46, { size: 9.5, fill: T.colour.textTertiary }));
  parts.push(section("Mobile · map", 0, mapY, W, mapH, mapKids));

  const TAB_H = 64;

  if (withSheet) {
    // Scrim over the map, sheet from just below it.
    const sheetY = mapY + mapH;
    parts.push(section("Mobile · scrim", 0, sheetY, W, H - sheetY - TAB_H, [
      rect(0, 0, W, H - sheetY - TAB_H, { fill: "#04101A", opacity: 0.55 }),
    ]));
    const sheetH = H - sheetY - TAB_H;
    const sh = [rect(0, 0, W, sheetH, { rx: 16, fill: "#0A1421" })];
    sh.push(rect(W / 2 - 20, 8, 40, 4, { rx: 2, fill: T.colour.lineStrong }));
    sh.push(rect(20, 32, 3, 34, { rx: 1.5, fill: SEV_COLOUR(GAZA.sev) }));
    sh.push(text("CRITICAL · SEVERITY 9.1", 34, 42, { size: 9, weight: 700, ls: 0.9, fill: SEV_COLOUR(GAZA.sev) }));
    sh.push(text("Airstrike on northern Gaza", 34, 60, { size: 15, weight: 600, ls: -0.2, fill: T.colour.textPrimary }));
    sh.push(text(`${GAZA.place} · ${GAZA.country}`, 34, 76, { size: 10.5, fill: T.colour.textSecondary }));

    sh.push(rect(20, 92, W - 40, 32, { rx: 8, fill: "rgba(87,224,174,0.05)", stroke: "rgba(87,224,174,0.35)", "stroke-width": 1 }));
    sh.push(icon("check", 30, 101, { size: 14, colour: T.colour.stateOk }));
    sh.push(text("Corroborated", 50, 106, { size: 10, weight: 600, fill: T.colour.stateOk }));
    sh.push(text("2+ independent sources, 1 official", 50, 118, { size: 8.5, fill: T.colour.textTertiary }));

    [
      ["SEVERITY", "9.1", SEV_COLOUR(9.1)],
      ["CONFIDENCE", "0.94", T.colour.stateOk],
      ["SOURCES", "14", T.colour.textPrimary],
      ["PRIORITY", "P1", T.colour.stateWarn],
    ].forEach(([k, v, c], i) => {
      const cx = 20 + (i % 2) * ((W - 48) / 2 + 8);
      const cy = 136 + Math.floor(i / 2) * 54;
      sh.push(rect(cx, cy, (W - 48) / 2, 46, { rx: 8, fill: T.colour.raised }));
      sh.push(text(k, cx + 10, cy + 16, { size: 7.5, weight: 600, ls: 0.6, fill: T.colour.textTertiary }));
      sh.push(text(v, cx + 10, cy + 36, { family: "IBM Plex Mono", size: 16, weight: 600, fill: c }));
    });

    sh.push(rect(20, 250, W - 40, 44, { rx: 8, fill: "rgba(139,124,255,0.08)", stroke: "rgba(139,124,255,0.26)", "stroke-width": 1 }));
    sh.push(icon("nodes", 30, 262, { size: 14, colour: T.colour.stateAi }));
    sh.push(text("Model assessment · not verified", 50, 268, { size: 9.5, weight: 600, fill: "#C6BFFF" }));
    sh.push(text("Escalating · 3 linked events in 48h", 50, 282, { size: 9, fill: "#9C93C9" }));

    // Linked events fill the remaining vertical space honestly
    sh.push(eyebrow("LINKED EVENTS", 20, 322, T.colour.textTertiary));
    [["Ground operation, Khan Younis", 8.9, "6h"], ["Aid convoy halted at Rafah", 8.4, "11h"], ["Displacement order, north Gaza", 7.8, "19h"]].forEach(
      ([t, sev, age], i) => {
        const ry = 344 + i * 24;
        sh.push(circle(23, ry - 3.5, 3.4, { fill: SEV_COLOUR(sev) }));
        sh.push(text(t, 36, ry, { size: 10, fill: T.colour.textSecondary }));
        sh.push(text(age, W - 20, ry, { family: "IBM Plex Mono", size: 9, fill: T.colour.textTertiary, anchor: "end" }));
      }
    );

    // Sticky action bar inside the sheet, above the tab bar
    const actY = sheetH - 64;
    sh.push(rect(0, actY, W, 64, { fill: "#070F1A" }));
    sh.push(rect(0, actY, W, 1, { fill: T.colour.line }));
    sh.push(rect(16, actY + 10, (W - 44) / 2, 44, { rx: 9, fill: T.colour.accent }));
    sh.push(text("Investigate", 16 + (W - 44) / 4, actY + 37, { size: 12, weight: 600, fill: T.colour.textInverse, anchor: "middle" }));
    sh.push(rect(W / 2 + 6, actY + 10, (W - 44) / 2, 44, { rx: 9, fill: "none", stroke: T.colour.lineStrong, "stroke-width": 1 }));
    sh.push(text("Close", W / 2 + 6 + (W - 44) / 4, actY + 37, { size: 12, weight: 500, fill: T.colour.textSecondary, anchor: "middle" }));
    parts.push(section("Mobile · intelligence sheet", 0, sheetY, W, sheetH, sh));
  } else {
    // Cards, not a table: 390px cannot show eight columns.
    const listY = mapY + mapH + 8;
    const listH = H - listY - TAB_H;
    const list = [rect(0, 0, W, listH, { fill: T.colour.canvas })];
    list.push(text("Events in window", 16, 26, { size: 13, weight: 600, fill: T.colour.textPrimary }));
    list.push(text("2,418", 140, 26, { family: "IBM Plex Mono", size: 12, fill: T.colour.accent }));
    list.push(text("by priority", W - 16, 26, { size: 9.5, fill: T.colour.textTertiary, anchor: "end" }));

    const CARD = 74;
    const GAP = 8;
    const fits = Math.max(1, Math.floor((listH - 40) / (CARD + GAP)));
    EV.slice(0, fits).forEach((ev, i) => {
      const cy = 36 + i * (CARD + GAP);
      list.push(rect(12, cy, W - 24, CARD, { rx: 10, fill: i === 0 ? "#0C1826" : "#0A1421", stroke: i === 0 ? "rgba(66,201,255,0.28)" : T.colour.line, "stroke-width": 1 }));
      list.push(rect(12, cy, 3, CARD, { rx: 1.5, fill: SEV_COLOUR(ev.sev) }));
      list.push(text(SEVERITY_LABEL(ev.sev).toUpperCase(), 26, cy + 18, { size: 7.5, weight: 700, ls: 0.8, fill: SEV_COLOUR(ev.sev) }));
      list.push(text(ev.sev.toFixed(1), W - 30, cy + 19, { family: "IBM Plex Mono", size: 12, weight: 600, fill: SEV_COLOUR(ev.sev), anchor: "end" }));
      const title = ev.title.length > 38 ? `${ev.title.slice(0, 37)}…` : ev.title;
      list.push(text(title, 26, cy + 36, { size: 11.5, weight: 500, fill: T.colour.textPrimary }));
      list.push(text(ev.country, 26, cy + 52, { size: 9.5, fill: T.colour.textSecondary }));
      list.push(text(`${ev.src} sources · ${Math.round(ev.conf * 100)}%`, W - 30, cy + 52, { family: "IBM Plex Mono", size: 9, fill: T.colour.textTertiary, anchor: "end" }));
      list.push(text(`${ev.cat} · ${ev.age}`, 26, cy + 66, { size: 9, fill: T.colour.textTertiary }));
      list.push(path(`M${W - 32} ${cy + 30}l5 5-5 5`, { stroke: T.colour.textTertiary, "stroke-width": 1.4, fill: "none" }));
    });
    parts.push(section("Mobile · event cards", 0, listY, W, listH, list));
  }

  parts.push(bottomTabBar(W, H, { active: "map" }));
  const node = g({}, parts);
  const kids = node.children || [];
  return {
    node: g({}, kids.length === 1 ? kids[0].children : kids),
    hotspots: [hotspot("Mobile · open intel", 12, (withSheet ? 0 : mapY + mapH + 8) + 36, W - 24, 74, "Mobile · intelligence sheet")],
  };
}

const listY0 = (mapY, mapH) => mapY + mapH + 10;

/* ------------------------------------------------------------------ */
/* The page                                                            */
/* ------------------------------------------------------------------ */

export function responsivePage() {
  const parts = [];
  parts.push(text("7 · Responsive Designs", 64, 78, { size: 30, weight: 600, ls: -0.4, fill: T.colour.textPrimary }));
  parts.push(text("Three breakpoints, three layouts. Nothing is a shrunk desktop — panels move, columns drop, targets grow.", 64, 106, { size: 13, fill: T.colour.textSecondary }));
  parts.push(rect(64, 126, 96, 3, { rx: 1.5, fill: T.colour.accent }));
  parts.push(text("All events, sources and scores are SAMPLE DATA.", 64, 152, { size: 10.5, weight: 500, fill: T.colour.stateWarn }));

  const tablet = tabletWorkspace();
  const mobile = mobileWorkspace();
  const mobileSheet = mobileWorkspace({ withSheet: true });

  const TY = 196;
  const MY = 196;

  parts.push(text("7.1 Tablet · 1024 × 768", 64, TY - 14, { size: 11, weight: 600, ls: 0.4, fill: T.colour.textSecondary }));
  parts.push(section("7.1 Tablet · 1024", 64, TY, 1024, 768, tablet.node.children));
  parts.push(rect(64, TY, 1024, 768, { fill: "none", stroke: T.colour.lineStrong, "stroke-width": 1 }));

  const MX = 64 + 1024 + 72;
  parts.push(text("7.2 Mobile · 390 × 844", MX, MY - 14, { size: 11, weight: 600, ls: 0.4, fill: T.colour.textSecondary }));
  const mNode = mobile.node;
  const mKids = mNode.children || [];
  parts.push(section("7.2 Mobile · default", MX, MY, 390, 844, mKids.length === 1 ? mKids[0].children : mKids));
  parts.push(rect(MX, MY, 390, 844, { fill: "none", stroke: T.colour.lineStrong, "stroke-width": 1 }));

  const MX2 = MX + 390 + 72;
  parts.push(text("7.3 Mobile · intelligence", MX2, MY - 14, { size: 11, weight: 600, ls: 0.4, fill: T.colour.textSecondary }));
  const sNode = mobileSheet.node;
  const sKids = sNode.children || [];
  parts.push(section("7.3 Mobile · intelligence sheet", MX2, MY, 390, 844, sKids.length === 1 ? sKids[0].children : sKids));
  parts.push(rect(MX2, MY, 390, 844, { fill: "none", stroke: T.colour.lineStrong, "stroke-width": 1 }));

  // Breakpoint spec table
  const RY = TY + 768 + 56;
  const TABLE_W = 1024 + 72 + 390 + 72 + 390;
  parts.push(rect(64, RY, TABLE_W, 268, { rx: 12, fill: "#0A1421", stroke: T.colour.line, "stroke-width": 1 }));
  parts.push(text("Breakpoint behaviour", 88, RY + 30, { size: 14, weight: 600, fill: T.colour.textPrimary }));

  const rows = [
    ["Navigation", "64px icon rail", "56px icon rail", "5-tab bottom bar"],
    ["Map", "62% of width, docked", "full width, 39% of height", "full width, 39% of height"],
    ["Intelligence panel", "docked right, 360 / 460px", "bottom sheet, 150px, expandable", "sheet from 150px, scrim behind"],
    ["Filters", "inline chip row", "chip row + sheet", "2 chips + 44px filter button"],
    ["Event list", "8 columns, 5 rows", "3 columns, 3 rows in sheet", "cards, 4 visible"],
    ["Timeline", "full docked strip", "full strip above sheet", "hidden; window shown in header"],
    ["Touch targets", "32px (pointer)", "44px minimum", "44px minimum"],
    ["Legend", "open card", "open card", "collapsed chip"],
  ];
  const cols = [88, 400, 720, 1060];
  ["", "Desktop 1512", "Tablet 1024", "Mobile 390"].forEach((h, i) => {
    if (i === 0) return;
    parts.push(text(h, cols[i], RY + 58, { size: 9, weight: 700, ls: 0.9, fill: T.colour.accent }));
  });
  parts.push(rule(88, RY + 68, TABLE_W - 48));
  rows.forEach((r, i) => {
    const y = RY + 90 + i * 20;
    parts.push(text(r[0], cols[0], y, { size: 10, weight: 500, fill: T.colour.textTertiary }));
    parts.push(text(r[1], cols[1], y, { size: 10, fill: T.colour.textSecondary }));
    parts.push(text(r[2], cols[2], y, { size: 10, fill: T.colour.textSecondary }));
    parts.push(text(r[3], cols[3], y, { size: 10, fill: T.colour.textSecondary }));
  });

  return g({}, parts);
}

export const RESPONSIVE_BOUNDS = { w: 64 + 1024 + 72 + 390 + 72 + 390 + 64, h: 1500 };
