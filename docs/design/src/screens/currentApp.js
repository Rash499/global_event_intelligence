/**
 * Faithful recreation of the CURRENT application screens.
 *
 * One builder per audited screen. Layouts follow the component tree in
 * `frontend/src/components/workspace/*`; content uses representative sample
 * data that is labelled as such on the page, never presented as live
 * intelligence.
 *
 * Section order inside each screen mirrors DOM order in the React source,
 * because that order is what the audit verified.
 */
import { countryPaths, project } from "../world.js";
import {
  C, APP, SEV, SECTIONS, MONO,
  appHeader, appRail, viewHead, appPanel, statRow, sevBadge, stateBadge,
  dataTable, skeleton, emptyState, errorState, loadingState, filterChip,
  segmented, field, appButton, fact, barRow,
  g, rect, text, rule, circle, path, icon, textWidth,
} from "../appShell.js";

/* ------------------------------------------------------------------ */
/* Shared: the app body frame for a section screen                     */
/* ------------------------------------------------------------------ */

/**
 * Header + rail + page body. Returns the chrome and the body origin so each
 * screen only has to lay out its own content.
 */
function shell(w, h, { active = "map", expanded = false, alertCount = 2, health = "ok", compactHeader = false }) {
  const railW = expanded ? APP.railExpanded : APP.rail;
  const parts = [
    rect(0, 0, w, h, { fill: C.canvas }),
    appHeader(0, 0, w, { active, compactHeader, alertCount, health }),
    appRail(0, APP.header, h - APP.header, { active, expanded, alertCount }),
  ];
  return { parts, x: railW + 20, y: APP.header + 20, w: w - railW - 40 };
}

/** Footer — the app renders one on every screen except the map. */
function footer(x, y, w) {
  return g({ name: "Footer" }, [
    rule(x, y, w, C.line),
    text("Global Event Intelligence · Operations Workspace", x, y + 18, { size: 10, fill: C.textTertiary }),
    text("Sample data for design review", x + w, y + 18, { size: 10, fill: C.textTertiary, anchor: "end" }),
  ]);
}

/* ------------------------------------------------------------------ */
/* 1. Global Map                                                        */
/* ------------------------------------------------------------------ */

/** A miniature world canvas: graticule + continents + markers. */
export function mapCanvas(x, y, w, h, {
  label = "Global Map canvas",
  markers = true,
  shading = true,
  selected = null,
  dense = false,
} = {}) {
  const parts = [
    rect(x, y, w, h, { fill: "#071120" }),
  ];
  // Graticule
  for (let i = 1; i < 8; i += 1) {
    parts.push(rect(x + (w / 8) * i, y, 1, h, { fill: "rgba(36,64,90,0.35)" }));
  }
  for (let i = 1; i < 5; i += 1) {
    parts.push(rect(x, y + (h / 5) * i, w, 1, { fill: "rgba(36,64,90,0.35)" }));
  }
  parts.push(rect(x, y + h / 2, w, 1, { fill: "rgba(66,201,255,0.14)" }));

  // Real vector geography from the repo's own world dataset, projected into
  // the canvas box — the app draws the same coastlines.
  const box = { x, y, w, h };
  const countries = countryPaths(box, { minArea: 6 });
  parts.push(g({ name: "Land" }, countries.map((c) => ({
    tag: "path", d: c.d, fill: "#12222F", stroke: "#1E3A4F", "stroke-width": 0.6,
  }))));

  if (shading) {
    const shaded = [["UA", 0.20], ["SD", 0.16], ["PS", 0.22], ["YE", 0.12], ["HT", 0.12], ["MM", 0.10]];
    shaded.forEach(([code, alpha]) => {
      const match = countryPaths(box, { minArea: 1 }).find((c) => c.code === code);
      if (match) parts.push({ tag: "path", d: match.d, fill: SEV.high, opacity: alpha });
    });
  }

  if (markers) {
    const pins = dense
      ? [[34.25, 31.30, "critical"], [36.23, 49.99, "high"], [32.56, 15.50, "high"], [-72.34, 18.54, "moderate"],
         [44.20, 15.35, "low"], [12.50, 32.90, "moderate"], [96.10, 21.90, "high"], [85.30, 27.70, "moderate"],
         [39.20, 21.50, "low"], [-58.40, 6.80, "minimal"], [-77.00, 4.00, "unassessed"], [105.80, 20.90, "low"]]
      : [[34.25, 31.30, "critical"], [36.23, 49.99, "high"], [44.20, 15.35, "moderate"],
         [12.50, 32.90, "moderate"], [96.10, 21.90, "high"], [85.30, 27.70, "low"],
         [-77.00, 4.00, "unassessed"]];
    pins.forEach(([lon, lat, sev], i) => {
      const [cx, cy] = project(lon, lat, box);
      const colour = SEV[sev];
      const isUnassessed = sev === "unassessed";
      const isSel = selected === i;
      const big = i === 0 || i === 1;
      if (isSel) {
        parts.push(circle(cx, cy, big ? 26 : 20, { fill: "none", stroke: C.accent, "stroke-width": 1, opacity: 0.4 }));
        parts.push(circle(cx, cy, big ? 19 : 14, { fill: "none", stroke: C.accent, "stroke-width": 1.5 }));
      }
      parts.push(circle(cx, cy, big ? 11 : 8, { fill: colour, opacity: 0.16 }));
      // Hollow ring = single source. Filled = corroborated.
      if (i % 3 === 2 || isUnassessed) {
        parts.push(circle(cx, cy, big ? 6 : 4.5, { fill: "#071120", stroke: colour, "stroke-width": 2 }));
      } else {
        parts.push(circle(cx, cy, big ? 6 : 4.5, { fill: colour }));
      }
      if (big) parts.push(circle(cx, cy, 11, { fill: "none", stroke: colour, "stroke-width": 1, opacity: 0.55 }));
      if (isSel) {
        const cw = 190;
        const ch = 62;
        let bx2 = cx + 16;
        if (bx2 + cw > x + w - 12) bx2 = cx - cw - 16;
        parts.push(rect(bx2, cy - 14, cw, ch, {
          rx: 9, fill: "rgba(10,20,33,0.97)", stroke: C.lineStrong, "stroke-width": 1,
        }));
        parts.push(rect(bx2, cy - 14, 2, ch, { rx: 1, fill: colour }));
        parts.push(text("SELECTED EVENT", bx2 + 12, cy - 1, {
          size: 8, weight: 600, ls: 1.2, fill: C.textTertiary,
        }));
        parts.push(text("Border crossing closure, Rafah", bx2 + 12, cy + 15, {
          size: 11, weight: 600, fill: C.textPrimary,
        }));
        parts.push(text("Critical · 8.7 · 3 indep. sources", bx2 + 12, cy + 31, {
          size: 9.5, fill: C.textSecondary,
        }));
        parts.push(text("Open investigation →", bx2 + 12, cy + 45, {
          size: 9.5, weight: 600, fill: C.accent,
        }));
      }
    });
  }

  parts.push(text(label, x + 12, y + h - 10, { size: 9, fill: "rgba(122,146,165,0.75)" }));
  return g({ name: label }, parts);
}

/** The floating map toolbar: surface, zoom, reset, fullscreen | layers. */
export function mapToolbar(x, y, { viewMode = "globe", heatmap = false, cluster = true, legend = true, compact = false } = {}) {
  const parts = [];
  const btn = (bx, by, label, { on = false, width = null, glyph = null } = {}) => {
    const w = width || textWidth(label, { size: 10 }) + (glyph ? 34 : 18);
    parts.push(rect(bx, by, w, 28, {
      rx: 7,
      fill: on ? "rgba(66,201,255,0.16)" : "rgba(10,20,33,0.94)",
      stroke: on ? "rgba(66,201,255,0.5)" : C.line,
      "stroke-width": 1,
    }));
    if (glyph) parts.push(icon(glyph, bx + 8, by + 7, { size: 14, colour: on ? C.accent : C.textSecondary }));
    parts.push(text(label, glyph ? bx + 27 : bx + w / 2, by + 18, {
      size: 10, weight: on ? 600 : 400,
      fill: on ? C.accent : C.textSecondary,
      anchor: glyph ? "start" : "middle",
    }));
    return w;
  };

  let cx = x;
  if (compact) {
    // <=860px: toolbar max-width 94%, labels drop, groups merge (workspace.css:1280)
    cx += btn(cx, y, "", { width: 30, glyph: "globe", on: viewMode === "globe" }) + 3;
    cx += btn(cx, y, "", { width: 30, glyph: "layers", on: viewMode === "flat" }) + 3;
    cx += btn(cx, y, "", { width: 30, glyph: "plus" }) + 3;
    cx += btn(cx, y, "", { width: 30, glyph: "minus" }) + 3;
    cx += btn(cx, y, "", { width: 30, glyph: "reset" }) + 3;
    cx += btn(cx, y, "", { width: 30, glyph: "expand" }) + 3;
    cx += btn(cx, y, "", { width: 30, glyph: "search" }) + 3;
    cx += btn(cx, y, "", { width: 30, glyph: "layers" });
    return g({ name: "Map toolbar (compact)" }, parts);
  }
  parts.push(rect(x - 6, y - 6, 0, 0, { fill: "none" }));
  cx += btn(cx, y, "Globe", { on: viewMode === "globe", glyph: "globe" }) + 4;
  cx += btn(cx, y, "Flat map", { on: viewMode === "flat", glyph: "layers" }) + 10;
  cx += btn(cx, y, "", { width: 28, glyph: "plus" }) + 4;
  cx += btn(cx, y, "", { width: 28, glyph: "minus" }) + 4;
  cx += btn(cx, y, "", { width: 28, glyph: "reset" }) + 4;
  cx += btn(cx, y, "", { width: 28, glyph: "expand" }) + 14;
  cx += btn(cx, y, "Heatmap", { on: heatmap }) + 4;
  cx += btn(cx, y, "Cluster", { on: cluster }) + 4;
  cx += btn(cx, y, "Legend", { on: legend }) + 4;
  cx += btn(cx, y, "", { width: 28, glyph: "search" }) + 4;
  cx += btn(cx, y, "More") + 4;
  return g({ name: "Map toolbar" }, parts);
}

/** Marker legend, verbatim semantics from MapView.jsx:974. */
export function mapLegend(x, y, w) {
  const parts = [
    rect(x, y, w, 54, { rx: 9, fill: "rgba(10,20,33,0.94)", stroke: C.line, "stroke-width": 1 }),
    text("COLOUR = SEVERITY", x + 12, y + 17, { size: 8, weight: 600, ls: 1.2, fill: C.textTertiary }),
  ];
  const bands = [["Critical", SEV.critical], ["High", SEV.high], ["Moderate", SEV.moderate], ["Low", SEV.low], ["Minimal", SEV.minimal], ["Unassessed", SEV.unassessed]];
  let cx = x + 12;
  bands.forEach(([label, colour]) => {
    const lw = textWidth(label, { size: 9 }) + 14;
    if (cx + lw > x + w - 12) { cx = x + 12; }
    parts.push(circle(cx + 3, y + 29, 3, { fill: label === "Unassessed" ? "none" : colour, stroke: colour, "stroke-width": 1.4 }));
    parts.push(text(label, cx + 10, y + 32, { size: 9, fill: C.textSecondary }));
    cx += lw + 8;
  });
  parts.push(text("hollow ring = single source · ring size = importance ≥ 7 · no severity is not low severity", x + 12, y + 46, {
    size: 8.5, fill: C.textTertiary,
  }));
  // This legend is the ONE place the app hardcodes its own severity hexes
  // (MapView.jsx:974) instead of calling severityColour().
  parts.push(rect(x + w - 4, y - 1, 4, 56, { fill: "transparent" }));
  return g({ name: "Map legend" }, parts);
}

/** Right-hand intelligence dock (3 tabs) — MapDock + MapIntelPanel. */
export function intelDock(x, y, w, h, { tab = "Intel", tabCounts = { Summary: null, Events: 24, Intel: null } } = {}) {
  const parts = [
    rect(x, y, w, h, { fill: C.panel, stroke: C.line, "stroke-width": 1 }),
  ];
  parts.push(text("Intelligence", x + 14, y + 24, { size: 12.5, weight: 600, fill: C.textPrimary }));
  parts.push(rect(x + w - 38, y + 10, 24, 22, { rx: 6, fill: C.raised, stroke: C.line, "stroke-width": 1 }));
  parts.push(icon("layers", x + w - 32, y + 15, { size: 13, colour: C.textTertiary }));

  let cx = x + 10;
  ["Summary", "Events", "Intel"].forEach((label) => {
    const isActive = label === tab;
    const count = tabCounts[label];
    const tw = textWidth(label, { size: 10.5, weight: isActive ? 600 : 400 }) + 22 + (count ? 20 : 0);
    if (isActive) {
      parts.push(rect(cx, y + 36, tw, 26, { rx: 7, fill: C.overlay }));
      parts.push(rect(cx, y + 60, tw, 2, { fill: C.accent }));
    }
    parts.push(text(label, cx + 11, y + 53, {
      size: 10.5, weight: isActive ? 600 : 400,
      fill: isActive ? C.textPrimary : C.textTertiary,
    }));
    if (count) {
      parts.push(rect(cx + tw - 22, y + 44, 16, 14, { rx: 7, fill: C.raised }));
      parts.push(text(String(count), cx + tw - 14, y + 54.5, {
        size: 8.5, weight: 700, fill: C.textSecondary, anchor: "middle",
      }));
    }
    cx += tw + 2;
  });
  parts.push(rule(x, y + 62, w, C.line));
  return { node: g({ name: "Intelligence dock" }, parts), bodyY: y + 74, bodyX: x + 14, bodyW: w - 28 };
}

/** The Intel tab body for a selected event. */
export function intelPanelBody(x, y, w, { mode = "event" } = {}) {
  const parts = [];
  if (mode === "event") {
    parts.push(text("SELECTED EVENT", x, y, { size: 8.5, weight: 600, ls: 1.4, fill: C.textTertiary }));
    parts.push(text("Border crossing closure at Rafah", x, y + 20, { size: 13, weight: 600, fill: C.textPrimary }));
    parts.push(text("Rafah, Gaza Strip", x, y + 36, { size: 10.5, fill: C.textSecondary }));

    const b1 = sevBadge(x, y + 46, "critical", { label: "Critical 8.7" });
    parts.push(b1);
    parts.push(stateBadge(x + (b1.children ? textWidth("Critical 8.7", { size: 10, weight: 600 }) + 24 : 96), y + 46, "ESCALATING", "danger"));

    parts.push(rule(x, y + 76, w, C.line));
    let cy = y + 92;
    const score = (label, value, sub, colour) => {
      parts.push(text(label, x, cy, { size: 9, weight: 600, ls: 1, fill: C.textTertiary }));
      parts.push(text(value, x, cy + 18, { family: MONO, size: 18, weight: 600, fill: colour, ls: -0.4 }));
      parts.push(text(sub, x, cy + 31, { size: 9, fill: C.textTertiary }));
      cy += 0;
    };
    score("SEVERITY", "8.7", "Critical", SEV.critical);
    score("CONFIDENCE", "82%", "3 indep. sources", C.stateOk);
    // three columns
    parts.pop(); parts.pop(); parts.pop(); parts.pop(); parts.pop(); parts.pop();
    parts.pop(); parts.pop(); parts.pop(); parts.pop(); parts.pop(); parts.pop();
    const colW = w / 3;
    [["SEVERITY", "8.7", "Critical", SEV.critical], ["CONFIDENCE", "82%", "3 indep.", C.stateOk], ["PRIORITY", "P1", "urgent", C.stateAi]]
      .forEach(([label, value, sub, colour], i) => {
        parts.push(text(label, x + i * colW, cy, { size: 8.5, weight: 600, ls: 1, fill: C.textTertiary }));
        parts.push(text(value, x + i * colW, cy + 19, { family: MONO, size: 17, weight: 600, fill: colour, ls: -0.4 }));
        parts.push(text(sub, x + i * colW, cy + 32, { size: 9, fill: C.textTertiary }));
      });
    parts.push(rect(x, cy + 40, w, 4, { rx: 2, fill: C.line }));
    parts.push(rect(x, cy + 40, w * 0.78, 4, { rx: 2, fill: C.stateAi }));
    cy += 54;

    parts.push(rule(x, cy, w, C.line));
    cy += 14;
    parts.push(text("ASSESSMENT", x, cy, { size: 8.5, weight: 600, ls: 1.4, fill: C.textTertiary }));
    cy += 18;
    ["Movement reported by two agencies;", "one official statement confirms the", "closure but not its duration."].forEach((line) => {
      parts.push(text(line, x, cy, { size: 10.5, fill: C.textSecondary }));
      cy += 15;
    });
    cy += 6;
    parts.push(rect(x, cy, w, 26, { rx: 6, fill: "rgba(139,124,255,0.10)", stroke: "rgba(139,124,255,0.35)", "stroke-width": 1 }));
    parts.push(text("Model assessment · not verified evidence", x + 8, cy + 17, { size: 9, fill: C.stateAi }));
    cy += 38;

    parts.push(rule(x, cy, w, C.line));
    cy += 14;
    parts.push(text("TIMELINE", x, cy, { size: 8.5, weight: 600, ls: 1.4, fill: C.textTertiary }));
    cy += 16;
    [["Occurred", "29 Nov 04:10Z"], ["First published", "29 Nov 05:02Z"], ["Ingested", "29 Nov 05:06Z"], ["Last update", "30 Nov 02:40Z"]]
      .forEach(([label, value]) => {
        parts.push(fact(x, cy, w, label, value));
        cy += 16;
      });
    cy += 10;
    parts.push(appButton(x, cy, "Open investigation", { variant: "primary", w: w }).node);
    cy += 40;
    parts.push(text("Sources: 4 articles · 3 publishers", x, cy, { size: 9.5, fill: C.textTertiary }));
    parts.push(text("Show relationship to country", x, cy + 16, { size: 9.5, weight: 600, fill: C.accent }));
  }
  return { node: g({ name: "Intel panel body" }, parts), bottom: y + 400 };
}

/** The Global Map screen, desktop. */
export function mapScreenFaithful({ w = APP.desktopW, h = APP.desktopH, panelOpen = true, selected = null, fullscreen = false } = {}) {
  const chrome = shell(w, h, { active: "map", alertCount: 2 });
  const parts = [...chrome.parts];
  const x = chrome.x;
  const y = chrome.y;
  const bodyW = chrome.w;

  if (fullscreen) {
    // Fullscreen: chrome dropped, toolbar + legend + panel kept.
    return g({ name: "Global Map · fullscreen" }, [
      rect(0, 0, w, h, { fill: C.canvas }),
      mapCanvas(0, 0, w, h, { dense: true, selected }),
      mapToolbar(20, 20, { viewMode: "flat" }),
      mapLegend(20, h - 74, 520),
      rect(w - 380, 0, 380, h, { fill: "rgba(10,20,33,0.97)" }),
      rect(w - 380, 0, 1, h, { fill: C.lineStrong }),
      intelPanelBody(w - 366, 24, 338).node,
      text("ESC to exit fullscreen", 20, h - 20, { size: 9.5, fill: C.textTertiary }),
    ]);
  }

  parts.push(viewHead(x, y, bodyW, {
    eyebrow: "GEOINT WORKSPACE",
    title: "Global event map",
    meta: [{ label: "EVENTS" }, { label: "updated 02:41:07" }],
  }));

  // Filter bar
  let fy = y + 56;
  parts.push(rect(x, fy, bodyW, 44, { rx: 10, fill: C.panel, stroke: C.line, "stroke-width": 1 }));
  let cx = x + 10;
  const seg1 = segmented(cx, fy + 8, ["Major events", "All events"], { active: 1 });
  parts.push(seg1.node); cx += seg1.w + 10;
  const seg2 = segmented(cx, fy + 8, ["Mapped only", "Country only", "Everything"], { active: 2 });
  parts.push(seg2.node); cx += seg2.w + 10;
  const seg3 = segmented(cx, fy + 8, ["24h", "7d", "30d"], { active: 1 });
  parts.push(seg3.node); cx += seg3.w + 10;
  parts.push(field(cx, fy + 8, 168, "e.g. flood, election, ceasefire").node); cx += 178;
  parts.push(field(cx, fy + 8, 104, "Min severity").node); cx += 114;
  parts.push(appButton(cx, fy + 8, "Advanced", { variant: "ghost" }).node); cx += 90;
  parts.push(appButton(cx, fy + 8, "Clear all", { variant: "ghost" }).node);

  // Active filter chips row
  fy += 50;
  parts.push(text("ACTIVE FILTERS", x, fy + 15, { size: 8.5, weight: 600, ls: 1.3, fill: C.textTertiary }));
  let chx = x + 92;
  ["All events", "7 days", "Severity ≥ 6", "Layer: conflict"].forEach((label, i) => {
    parts.push(filterChip(chx, fy + 2, label, { active: true, removable: true }));
    chx += textWidth(label, { size: 10.5 }) + 34 + 8;
  });

  // Timeline strip
  fy += 36;
  parts.push(rect(x, fy, bodyW, 40, { rx: 10, fill: C.panel, stroke: C.line, "stroke-width": 1 }));
  const tl = segmented(x + 10, fy + 6, ["Live", "Historical"], { active: 0 });
  parts.push(tl.node);
  parts.push(appButton(x + tl.w + 20, fy + 6, "−6h", { variant: "ghost", w: 46 }).node);
  parts.push(text("29 Nov 14:00", x + tl.w + 82, fy + 24, { family: MONO, size: 10.5, fill: C.textPrimary }));
  parts.push(text("→", x + tl.w + 160, fy + 24, { size: 10.5, fill: C.textTertiary }));
  parts.push(text("30 Nov 14:00", x + tl.w + 178, fy + 24, { family: MONO, size: 10.5, fill: C.textPrimary }));
  parts.push(appButton(x + tl.w + 268, fy + 6, "+6h", { variant: "ghost", w: 46 }).node);
  parts.push(text("Window 24h · by occurrence time", x + tl.w + 330, fy + 24, { size: 10, fill: C.textTertiary }));

  // Canvas + dock
  const canvasY = fy + 52;
  const dockW = panelOpen ? 360 : 0;
  const canvasW = bodyW - dockW - (panelOpen ? 0 : 0);
  const canvasH = h - canvasY - 20;

  parts.push(mapCanvas(x, canvasY, canvasW, canvasH, { dense: true, selected, label: "World map · 3D globe" }));
  parts.push(mapToolbar(x + 12, canvasY + 12, { viewMode: "globe" }));
  parts.push(mapLegend(x + 12, canvasY + canvasH - 66, 470));

  if (panelOpen) {
    const dock = intelDock(x + canvasW, canvasY, dockW, canvasH, { tab: "Intel" });
    parts.push(dock.node);
    if (selected !== null) {
      parts.push(intelPanelBody(dock.bodyX, dock.bodyY, dock.bodyW, { mode: "event" }).node);
    } else {
      parts.push(g({ name: "Intel panel · no selection" }, [
        text("NO EVENT SELECTED", x + canvasW + 14, dock.bodyY, { size: 8.5, weight: 600, ls: 1.4, fill: C.textTertiary }),
        text("The panel teaches the map", x + canvasW + 14, dock.bodyY + 20, { size: 13, weight: 600, fill: C.textPrimary }),
        text("Select a marker, a cluster or a row in", x + canvasW + 14, dock.bodyY + 40, { size: 10.5, fill: C.textSecondary }),
        text("the Events tab to open its intelligence.", x + canvasW + 14, dock.bodyY + 55, { size: 10.5, fill: C.textSecondary }),
        sevBadge(x + canvasW + 14, dock.bodyY + 72, "critical", { label: "Critical ≥ 8.5" }),
        sevBadge(x + canvasW + 14, dock.bodyY + 96, "high", { label: "High 6.5–8.5" }),
        sevBadge(x + canvasW + 14, dock.bodyY + 120, "moderate", { label: "Moderate 4.5–6.5" }),
        sevBadge(x + canvasW + 14, dock.bodyY + 144, "unassessed", { label: "Unassessed" }),
        text("Marker size = importance. Hollow = one", x + canvasW + 14, dock.bodyY + 176, { size: 9.5, fill: C.textTertiary }),
        text("source. Ring = importance ≥ 7.", x + canvasW + 14, dock.bodyY + 190, { size: 9.5, fill: C.textTertiary }),
      ]));
    }
  } else {
    parts.push(rect(bodyW - 24, canvasY, 24, 120, { rx: 6, fill: C.panel, stroke: C.line, "stroke-width": 1 }));
    parts.push(text("Intelligence", bodyW - 12, canvasY + 62, {
      size: 10, fill: C.textSecondary, anchor: "middle", transform: `rotate(90 ${bodyW - 12} ${canvasY + 62})`,
    }));
  }

  return g({ name: "Global Map · desktop" }, parts);
}

/* ------------------------------------------------------------------ */
/* 2. Overview (map dock Summary tab + orphan page)                     */
/* ------------------------------------------------------------------ */

export function overviewScreenFaithful({ w = APP.desktopW, h = APP.desktopH, showHeader = true } = {}) {
  const chrome = showHeader ? shell(w, h, { active: "overview" }) : { parts: [rect(0, 0, w, h, { fill: C.canvas })], x: 20, y: 20, w: w - 40 };
  const parts = [...chrome.parts];
  const { x, y, w: bodyW } = chrome;

  parts.push(viewHead(x, y, bodyW, {
    eyebrow: "OPERATIONS OVERVIEW",
    title: "Global situation",
    subtitle: "Active events, severity mix and where reporting is converging.",
    meta: [{ label: "Refresh" }, { label: "updated 02:38" }],
  }));

  parts.push(statRow(x, y + 76, bodyW, [
    { label: "Active events", value: 218, hint: "not resolved or archived" },
    { label: "Events last 24h", value: 47, hint: "by occurrence time" },
    { label: "Critical severity", value: 6, hint: "8.5+", tone: "danger" },
    { label: "High confidence", value: 63, hint: "0.75+ evidence", tone: "ok" },
    { label: "Developing / escalating", value: 12, tone: "warn" },
    { label: "Countries affected", value: 34 },
    { label: "Open alerts", value: 9, tone: "warn" },
    { label: "New alerts", value: 2, hint: "anomalies detected", tone: "warn" },
  ], { perRow: 8, h: 70 }));

  let cy = y + 168;
  const colW = (bodyW - 16) / 2;

  // Severity mix
  const sevPanel = appPanel(x, cy, colW, 200, { title: "Severity mix", eyebrowLabel: "ALL STORED EVENTS" });
  parts.push(sevPanel.node);
  const mix = [["Critical", 6, 0.03, SEV.critical], ["High", 41, 0.19, SEV.high], ["Moderate", 87, 0.40, SEV.moderate], ["Low", 62, 0.28, SEV.low], ["Minimal", 17, 0.08, SEV.minimal], ["Unassessed", 5, 0.02, SEV.unassessed]];
  mix.forEach(([label, count, pct, colour], i) => {
    parts.push(barRow(x + 16, sevPanel.bodyY + i * 22, colW - 32, { label, value: count, pct, colour }));
  });

  // Top countries
  const topPanel = appPanel(x + colW + 16, cy, colW, 200, { title: "Top countries", eyebrowLabel: "BY EVENT COUNT" });
  parts.push(topPanel.node);
  [["Ukraine", 41], ["Sudan", 33], ["Gaza Strip", 29], ["Myanmar", 21], ["Yemen", 18], ["Haiti", 14], ["Nigeria", 12]]
    .forEach(([name, count], i) => {
      parts.push(text(name, x + colW + 32, topPanel.bodyY + i * 20 + 10, { size: 11, fill: C.textSecondary }));
      parts.push(text(String(count), x + colW * 2 - 16, topPanel.bodyY + i * 20 + 10, {
        family: MONO, size: 10, fill: C.textTertiary, anchor: "end",
      }));
    });

  cy += 216;

  // Convergence
  const conv = appPanel(x, cy, bodyW, 190, { title: "Convergence", eyebrowLabel: "MULTI-CATEGORY ESCALATION BY COUNTRY" });
  parts.push(conv.node);
  [["Ukraine", "conflict · energy · displacement"], ["Sudan", "conflict · food_security"], ["Gaza Strip", "conflict · health · displacement"]]
    .forEach(([country, categories], i) => {
      const ry = conv.bodyY + i * 40;
      parts.push(text(country, x + 16, ry + 12, { size: 11.5, weight: 600, fill: C.textPrimary }));
      parts.push(text(categories, x + 16, ry + 28, { size: 9.5, fill: C.textTertiary }));
      parts.push(rect(x + 240, ry + 4, 1, 26, { fill: C.line }));
      parts.push(text("12 events · 4 categories", x + 256, ry + 20, { size: 10, fill: C.textSecondary }));
      parts.push(sevBadge(x + bodyW - 160, ry + 4, i === 0 ? "high" : "moderate", { label: i === 0 ? "High" : "Moderate" }));
    });

  cy += 206;
  const cov = appPanel(x, cy, bodyW, 116, { title: "Coverage", eyebrowLabel: "HOW COMPLETE IS THIS PICTURE" });
  parts.push(cov.node);
  [["Providers reporting", "7 of 9"], ["Events with mapped coordinates", "62%"], ["Events with ≥2 independent sources", "48%"], ["Country-level only", "38%"]]
    .forEach(([label, value], i) => parts.push(fact(x + 16, cov.bodyY + i * 17, bodyW - 32, label, value)));

  return g({ name: "Overview · Global situation" }, parts);
}

/* ------------------------------------------------------------------ */
/* 3. Events                                                            */
/* ------------------------------------------------------------------ */

const SAMPLE_EVENTS = [
  { title: "Border crossing closure at Rafah", sev: "critical", score: "8.7", conf: "82%", indep: 3, country: "Gaza Strip", time: "6h ago", cat: "conflict" },
  { title: "Grid substation damaged in Kharkiv", sev: "high", score: "7.9", conf: "74%", indep: 2, country: "Ukraine", time: "9h ago", cat: "infrastructure" },
  { title: "Cholera cases rise in Port-au-Prince", sev: "high", score: "7.2", conf: "68%", indep: 2, country: "Haiti", time: "12h ago", cat: "health" },
  { title: "Ceasefire talks resume in Jeddah", sev: "moderate", score: "5.8", conf: "88%", indep: 4, country: "Sudan", time: "14h ago", cat: "diplomacy" },
  { title: "Fuel shortage reported in Sanaa", sev: "moderate", score: "5.1", conf: "61%", indep: 1, country: "Yemen", time: "1d ago", cat: "energy" },
  { title: "Protest march in Nairobi", sev: "low", score: "3.4", conf: "72%", indep: 2, country: "Kenya", time: "1d ago", cat: "civil_unrest" },
  { title: "Port congestion, Lagos", sev: "minimal", score: "2.2", conf: "55%", indep: 1, country: "Nigeria", time: "2d ago", cat: "economy" },
  { title: "Unverified reports of shelling near Aden", sev: "unassessed", score: "—", conf: "—", indep: 1, country: "Yemen", time: "2d ago", cat: "conflict" },
];

export function eventsScreenFaithful({ w = APP.desktopW, h = APP.desktopH } = {}) {
  const chrome = shell(w, h, { active: "events" });
  const parts = [...chrome.parts];
  const { x, y, w: bodyW } = chrome;

  parts.push(viewHead(x, y, bodyW, {
    eyebrow: "EVENT QUEUE",
    title: "Events",
    subtitle: "Every stored event, filtered and sorted. Severity, confidence and priority are separate scores.",
    meta: [{ label: "8 rows loaded" }, { label: "3 new since 02:00", tone: C.accent }],
  }));

  // Filter panel
  let fy = y + 80;
  const fp = appPanel(x, fy, bodyW, 92);
  parts.push(fp.node);
  parts.push(field(x + 16, fy + 14, 300, "e.g. flood, election, ceasefire").node);
  parts.push(field(x + 328, fy + 14, 150, "Category").node);
  parts.push(field(x + 490, fy + 14, 130, "Severity").node);
  parts.push(field(x + 632, fy + 14, 76, "JP").node);
  parts.push(segmented(x + 720, fy + 14, ["Newest", "Severity", "Priority"], { active: 0 }).node);
  parts.push(appButton(x + 930, fy + 14, "Reset").node);
  let chx = x + 16;
  ["7 days", "Severity ≥ 6", "Category: conflict"].forEach((label) => {
    parts.push(filterChip(chx, fy + 54, label, { active: true, removable: true }));
    chx += textWidth(label, { size: 10.5 }) + 34 + 8;
  });

  // Results + aside
  const resY = fy + 104;
  const asideW = 340;
  const resW = bodyW - asideW - 16;
  const resH = h - resY - 44;

  const res = appPanel(x, resY, resW, resH, {
    title: "Results",
    eyebrowLabel: "SORTED BY NEWEST FIRST",
    actions: ["Load more"],
  });
  parts.push(res.node);

  let ry = res.bodyY;
  SAMPLE_EVENTS.forEach((ev, i) => {
    const rowH = 52;
    parts.push(rect(x + 8, ry, 3, rowH - 6, { fill: SEV[ev.sev] }));
    parts.push(text(ev.title, x + 20, ry + 16, { size: 11.5, weight: 500, fill: C.textPrimary }));
    if (i === 0) parts.push(stateBadge(x + 20 + textWidth(ev.title, { size: 11.5, weight: 500 }) + 8, ry + 4, "ESCALATING", "danger"));
    parts.push(text([
      ev.cat.replace(/_/g, " "),
      ev.country,
      ev.time,
      `${ev.indep} independent source${ev.indep === 1 ? "" : "s"}`,
    ].join(" · "), x + 20, ry + 32, { size: 9.5, fill: C.textTertiary }));

    const sx = x + resW - 300;
    parts.push(text("SEVERITY", sx, ry + 14, { size: 7.5, weight: 600, ls: 0.8, fill: C.textTertiary }));
    parts.push(text(ev.score, sx, ry + 32, { family: MONO, size: 13, weight: 600, fill: SEV[ev.sev] }));
    parts.push(text(ev.sev === "unassessed" ? "not assessed" : ev.sev, sx, ry + 44, { size: 8.5, fill: C.textTertiary }));
    parts.push(text("CONFIDENCE", sx + 80, ry + 14, { size: 7.5, weight: 600, ls: 0.8, fill: C.textTertiary }));
    parts.push(text(ev.conf, sx + 80, ry + 32, { family: MONO, size: 13, weight: 600, fill: C.stateOk }));
    parts.push(text(`${ev.indep} indep.`, sx + 80, ry + 44, { size: 8.5, fill: C.textTertiary }));
    parts.push(text("PRIORITY", sx + 160, ry + 14, { size: 7.5, weight: 600, ls: 0.8, fill: C.textTertiary }));
    parts.push(text(i < 2 ? "P1" : i < 4 ? "P2" : "P3", sx + 160, ry + 32, { family: MONO, size: 13, weight: 600, fill: C.textPrimary }));
    parts.push(rect(sx + 160, ry + 38, 70, 4, { rx: 2, fill: C.line }));
    parts.push(rect(sx + 160, ry + 38, 70 * (i < 2 ? 0.9 : i < 4 ? 0.6 : 0.25), 4, { rx: 2, fill: C.stateAi }));
    parts.push(rule(x + 8, ry + rowH - 2, resW - 16, C.line));
    ry += rowH;
  });

  // Saved views + taxonomy
  const sv = appPanel(x + resW + 16, resY, asideW, 250, { title: "Saved views", eyebrowLabel: "REUSABLE FILTER SETS" });
  parts.push(sv.node);
  ["Conflict · 7 days", "High severity, mapped only", "My countries"].forEach((view, i) => {
    parts.push(text(view, x + resW + 32, sv.bodyY + i * 22 + 10, { size: 10.5, weight: 500, fill: C.accent }));
    parts.push(text("×", x + resW + asideW, sv.bodyY + i * 22 + 10, { size: 12, fill: C.textTertiary, anchor: "end" }));
  });
  parts.push(field(x + resW + 32, sv.bodyY + 78, 200, "Name this view").node);
  parts.push(appButton(x + resW + 240, sv.bodyY + 78, "Save").node);

  const tax = appPanel(x + resW + 16, resY + 266, asideW, 160, { title: "Taxonomy", eyebrowLabel: "VERSION 3" });
  parts.push(tax.node);
  let tx = x + resW + 32;
  let ty = tax.bodyY;
  ["conflict", "health", "energy", "civil_unrest", "diplomacy", "infrastructure", "economy", "food_security"]
    .forEach((cat) => {
      const cw = textWidth(cat, { size: 9.5 }) + 18;
      if (tx + cw > x + bodyW - 16) { tx = x + resW + 32; ty += 26; }
      parts.push(filterChip(tx, ty, cat, {}));
      tx += cw + 6;
    });

  parts.push(footer(x, h - 26, bodyW));
  return g({ name: "Events · queue" }, parts);
}

/* ------------------------------------------------------------------ */
/* 4. Event investigation                                               */
/* ------------------------------------------------------------------ */

export function investigationScreenFaithful({ w = APP.desktopW, h = APP.desktopH } = {}) {
  const chrome = shell(w, h, { active: "events" });
  const parts = [...chrome.parts];
  const { x, y, w: bodyW } = chrome;

  parts.push(appButton(x, y, "← Back to events", { variant: "ghost" }).node);
  parts.push(sevBadge(x, y + 42, "critical", { label: "Critical 8.7" }));
  parts.push(stateBadge(x + 108, y + 42, "ESCALATING", "danger"));
  parts.push(text("Border crossing closure at Rafah", x, y + 88, { size: 23, weight: 600, ls: -0.3, fill: C.textPrimary }));
  parts.push(text("Rafah, Gaza Strip · conflict · occurred 29 Nov 04:10Z · 4 articles, 3 publishers", x, y + 110, {
    size: 11.5, fill: C.textSecondary,
  }));

  let cy = y + 132;
  const asideW = 400;

  // Assessment
  const assess = appPanel(x, cy, asideW, 292, { title: "Assessment", eyebrowLabel: "STORED INTELLIGENCE" });
  parts.push(assess.node);
  const blocks = [
    ["SEVERITY", "8.7", "Critical", SEV.critical, 0.87],
    ["CONFIDENCE", "82%", "3 independent sources", C.stateOk, 0.82],
    ["PRIORITY", "P1", "urgent", C.stateAi, 0.90],
  ];
  blocks.forEach(([label, value, sub, colour, pct], i) => {
    const by = assess.bodyY + i * 52;
    parts.push(text(label, x + 16, by + 10, { size: 8.5, weight: 600, ls: 1.2, fill: C.textTertiary }));
    parts.push(text(value, x + 16, by + 32, { family: MONO, size: 19, weight: 600, fill: colour, ls: -0.4 }));
    parts.push(text(sub, x + 96, by + 30, { size: 10, fill: C.textSecondary }));
    parts.push(rect(x + 96, by + 36, asideW - 128, 4, { rx: 2, fill: C.line }));
    parts.push(rect(x + 96, by + 36, (asideW - 128) * pct, 4, { rx: 2, fill: colour }));
  });
  parts.push(rule(x + 16, assess.bodyY + 164, asideW - 32, C.line));
  parts.push(text("▾ Why this severity", x + 16, assess.bodyY + 186, { size: 10.5, weight: 600, fill: C.textSecondary }));
  [["impact", 0.9], ["scope", 0.8], ["intensity", 0.85]].forEach(([key, pct], i) => {
    parts.push(text(key, x + 28, assess.bodyY + 208 + i * 18, { size: 9.5, fill: C.textTertiary }));
    parts.push(rect(x + 100, assess.bodyY + 202 + i * 18, 160, 5, { rx: 2.5, fill: C.line }));
    parts.push(rect(x + 100, assess.bodyY + 202 + i * 18, 160 * pct, 5, { rx: 2.5, fill: SEV.critical }));
    parts.push(text(pct.toFixed(2), x + asideW - 16, assess.bodyY + 208 + i * 18, {
      family: MONO, size: 9, fill: C.textTertiary, anchor: "end",
    }));
  });
  parts.push(text("▸ Why this confidence", x + 16, assess.bodyY + 270, { size: 10.5, weight: 600, fill: C.textSecondary }));

  // Location + Timeline stack
  const loc = appPanel(x, cy + 304, asideW, 132, { title: "Location", eyebrowLabel: "WHERE" });
  parts.push(loc.node);
  [["Country", "Gaza Strip (PS)"], ["Precision", "Mapped coordinates"], ["Coordinates", "31.30° N, 34.24° E"], ["Location text", "Rafah crossing, south Gaza"]]
    .forEach(([label, value], i) => parts.push(fact(x + 16, loc.bodyY + i * 18, asideW - 32, label, value)));

  const tl = appPanel(x, cy + 448, asideW, 148, { title: "Timeline", eyebrowLabel: "EVENT TIME VS PUBLICATION VS INGESTION" });
  parts.push(tl.node);
  [["Occurred", "29 Nov 04:10Z"], ["First published", "29 Nov 05:02Z"], ["Ingested", "29 Nov 05:06Z"], ["Last update", "30 Nov 02:40Z"]]
    .forEach(([label, value], i) => parts.push(fact(x + 16, tl.bodyY + i * 18, asideW - 32, label, value)));

  // Main column: sources, relationships, entities
  const mx = x + asideW + 16;
  const mw = bodyW - asideW - 16;

  const src = appPanel(mx, cy, mw, 236, {
    title: "Reporting",
    eyebrowLabel: "4 ARTICLES · 3 INDEPENDENT SOURCES · 82% CONFIDENCE",
    actions: ["Open all sources"],
  });
  parts.push(src.node);
  [["Reuters", "Official statement confirms crossing closure", "29 Nov 05:02Z", "corroborated"],
   ["Al Jazeera", "Agency reports movement halted at the terminal", "29 Nov 05:44Z", "reported"],
   ["AP", "Aid convoy turned back, no duration given", "29 Nov 06:10Z", "corroborated"],
   ["Local stringer", "Unconfirmed account of overnight closure", "29 Nov 07:20Z", "single"]]
    .forEach(([publisher, headline, time, status], i) => {
      const ry = src.bodyY + i * 40;
      const tone = status === "corroborated" ? C.stateOk : status === "reported" ? C.textSecondary : C.stateWarn;
      parts.push(text(status.toUpperCase(), mx + 16, ry + 12, { size: 7.5, weight: 600, ls: 1, fill: tone }));
      parts.push(text(headline, mx + 108, ry + 12, { size: 10.5, fill: C.textPrimary }));
      parts.push(text(`${publisher} · ${time}`, mx + 108, ry + 27, { size: 9, fill: C.textTertiary }));
      parts.push(rule(mx + 16, ry + 36, mw - 32, C.line));
    });

  const rel = appPanel(mx, cy + 248, mw, 150, { title: "Relationships", eyebrowLabel: "RELATED EVENTS" });
  parts.push(rel.node);
  [["Aid convoy delayed at Kerem Shalom", "moderate", "5.4"],
   ["Fuel deliveries suspended into Gaza", "high", "7.1"],
   ["UN statement on crossing access", "low", "3.2"]]
    .forEach(([title, sev, score], i) => {
      const ry = rel.bodyY + i * 30;
      parts.push(text(title, mx + 16, ry + 12, { size: 10.5, fill: C.accent }));
      parts.push(sevBadge(mx + mw - 150, ry + 2, sev, { label: `${sev} ${score}` }));
    });

  const ents = appPanel(mx, cy + 410, mw, 186, { title: "Entities", eyebrowLabel: "ACTORS MENTIONED" });
  parts.push(ents.node);
  [["UNRWA", "organisation", 6], ["Israel Defense Forces", "armed_force", 4], ["Hamas", "armed_group", 3], ["Egyptian Red Crescent", "organisation", 2]]
    .forEach(([name, type, count], i) => {
      const ry = ents.bodyY + i * 32;
      parts.push(rect(mx + 16, ry + 2, 26, 26, { rx: 13, fill: C.raised, stroke: C.line, "stroke-width": 1 }));
      parts.push(text(name.slice(0, 1), mx + 29, ry + 20, { size: 10, weight: 700, fill: C.textSecondary, anchor: "middle" }));
      parts.push(text(name, mx + 52, ry + 13, { size: 11, fill: C.textPrimary }));
      parts.push(text(`${type} · ${count} mentions`, mx + 52, ry + 26, { size: 9, fill: C.textTertiary }));
    });

  parts.push(footer(x, h - 26, bodyW));
  return g({ name: "Event investigation" }, parts);
}

/* ------------------------------------------------------------------ */
/* 5. Countries (master–detail on one screen)                           */
/* ------------------------------------------------------------------ */

export function countriesScreenFaithful({ w = APP.desktopW, h = APP.desktopH, selected = "Ukraine" } = {}) {
  const chrome = shell(w, h, { active: "countries" });
  const parts = [...chrome.parts];
  const { x, y, w: bodyW } = chrome;

  parts.push(viewHead(x, y, bodyW, {
    eyebrow: "COUNTRIES",
    title: "Country indicators",
    subtitle: "Every stored event by country, with the indicators that produced the score.",
    meta: [{ label: "34 countries with stored events" }],
  }));

  const listW = 480;
  let cy = y + 80;
  const list = appPanel(x, cy, listW, h - cy - 44, {
    title: "Countries",
    eyebrowLabel: "34 COUNTRIES WITH STORED EVENTS",
  });
  parts.push(list.node);
  parts.push(dataTable(x + 1, list.bodyY, listW - 2, {
    columns: [
      { key: "name", label: "Country", w: 190 },
      { key: "events", label: "Events", w: 80, align: "right", mono: true },
      { key: "sev", label: "Top severity", w: 110 },
      { key: "change", label: "7d", w: 80, align: "right", mono: true },
    ],
    rows: [
      { name: "Ukraine", events: "41", sev: "Critical", change: "+6", __selected: selected === "Ukraine" },
      { name: "Sudan", events: "33", sev: "High", change: "+3" },
      { name: "Gaza Strip", events: "29", sev: "Critical", change: "+2" },
      { name: "Myanmar", events: "21", sev: "High", change: "-1" },
      { name: "Yemen", events: "18", sev: "Moderate", change: "0" },
      { name: "Haiti", events: "14", sev: "High", change: "+4" },
      { name: "Nigeria", events: "12", sev: "Moderate", change: "+1" },
      { name: "Somalia", events: "11", sev: "Moderate", change: "-2" },
      { name: "Mali", events: "9", sev: "Low", change: "0" },
      { name: "Kenya", events: "8", sev: "Low", change: "+1" },
    ],
    rowH: 34,
  }));

  const dx = x + listW + 16;
  const dw = bodyW - listW - 16;

  const head = appPanel(dx, cy, dw, 96, { title: selected, eyebrowLabel: "UKRAINE · LAST 30 DAYS" });
  parts.push(head.node);
  parts.push(statRow(dx + 12, head.bodyY + 2, dw - 24, [
    { label: "Events", value: 41 }, { label: "Articles", value: 218 },
    { label: "Publishers", value: 37 }, { label: "Events · 24h", value: 6 },
    { label: "Events · 7d", value: 23 },
  ], { perRow: 5, h: 22, gap: 8 }));

  const risk = appPanel(dx, cy + 108, dw, 146, { title: "Instability score", eyebrowLabel: "ELEVATED" });
  parts.push(risk.node);
  parts.push(text("68.4", dx + 16, risk.bodyY + 34, { family: MONO, size: 34, weight: 600, fill: SEV.high, ls: -1 }));
  parts.push(text("/100 combined", dx + 100, risk.bodyY + 34, { size: 11, fill: C.textTertiary }));
  parts.push(text("Static baseline 42.0 · event score 71.2", dx + 16, risk.bodyY + 52, { size: 10, fill: C.textSecondary }));
  parts.push(rect(dx + 16, risk.bodyY + 64, dw - 32, 8, { rx: 4, fill: C.line }));
  parts.push(rect(dx + 16, risk.bodyY + 64, (dw - 32) * 0.684, 8, { rx: 4, fill: SEV.high }));
  parts.push(text("▸ Formula and limitations", dx + 16, risk.bodyY + 92, { size: 10, weight: 600, fill: C.accent }));
  parts.push(text("Score is a comparison aid, not a prediction.", dx + 16, risk.bodyY + 108, { size: 9.5, fill: C.textTertiary }));

  const ind = appPanel(dx, cy + 266, dw, 168, { title: "Indicators", eyebrowLabel: "BY DIMENSION" });
  parts.push(ind.node);
  [["Conflict intensity", 0.82, "8.2"], ["Civil unrest", 0.54, "5.4"], ["Economic stress", 0.31, "3.1"], ["Governance", 0.62, "6.2"]]
    .forEach(([label, pct, value], i) => {
      const ry = ind.bodyY + i * 32;
      parts.push(text(label, dx + 16, ry + 10, { size: 10.5, fill: C.textSecondary }));
      parts.push(rect(dx + 160, ry + 4, dw - 240, 6, { rx: 3, fill: C.line }));
      parts.push(rect(dx + 160, ry + 4, (dw - 240) * pct, 6, { rx: 3, fill: SEV.high }));
      parts.push(text(value, dx + dw - 16, ry + 10, { family: MONO, size: 10, fill: C.textSecondary, anchor: "end" }));
    });

  const act = appPanel(dx, cy + 446, dw, 148, { title: "7-day activity", eyebrowLabel: "STORED EVENTS BY LAYER AND DAY" });
  parts.push(act.node);
  const days = ["M", "T", "W", "T", "F", "S", "S"];
  days.forEach((day, i) => {
    const bh = [22, 34, 18, 44, 38, 26, 30][i];
    const bx = dx + 24 + i * ((dw - 60) / 7);
    parts.push(rect(bx, act.bodyY + 86 - bh, 22, bh, { rx: 3, fill: C.accent, opacity: 0.65 }));
    parts.push(text(day, bx + 11, act.bodyY + 100, { size: 9, fill: C.textTertiary, anchor: "middle" }));
  });

  parts.push(footer(x, h - 26, bodyW));
  return g({ name: "Countries · indicators" }, parts);
}

/* ------------------------------------------------------------------ */
/* 6. Entities                                                          */
/* ------------------------------------------------------------------ */

export function entitiesScreenFaithful({ w = APP.desktopW, h = APP.desktopH } = {}) {
  const chrome = shell(w, h, { active: "entities" });
  const parts = [...chrome.parts];
  const { x, y, w: bodyW } = chrome;

  parts.push(viewHead(x, y, bodyW, {
    eyebrow: "ENTITIES",
    title: "Actors & entities",
    subtitle: "Organisations, armed groups and people extracted from reporting.",
    meta: [{ label: "1,284 entities" }],
  }));

  const listW = 480;
  const cy = y + 80;
  const list = appPanel(x, cy, listW, h - cy - 44, { title: "Entities", eyebrowLabel: "1,284 ENTITIES" });
  parts.push(list.node);
  parts.push(dataTable(x + 1, list.bodyY, listW - 2, {
    columns: [
      { key: "name", label: "Entity", w: 220 },
      { key: "type", label: "Type", w: 150 },
      { key: "events", label: "Events", w: 90, align: "right", mono: true },
    ],
    rows: [
      { name: "UNRWA", type: "organisation", events: "48", __selected: true },
      { name: "Israel Defense Forces", type: "armed_force", events: "41" },
      { name: "Hamas", type: "armed_group", events: "37" },
      { name: "WFP", type: "organisation", events: "29" },
      { name: "Egyptian Red Crescent", type: "organisation", events: "22" },
      { name: "Sudanese Armed Forces", type: "armed_force", events: "19" },
      { name: "MSF", type: "organisation", events: "17" },
      { name: "Rapid Support Forces", type: "armed_group", events: "15" },
    ],
    rowH: 34,
  }));

  const dx = x + listW + 16;
  const dw = bodyW - listW - 16;

  const head = appPanel(dx, cy, dw, 130, { title: "UNRWA", eyebrowLabel: "ORGANISATION" });
  parts.push(head.node);
  [["Aliases", "UN Relief and Works Agency"], ["First seen", "02 Sep 2026"], ["Last seen", "30 Nov 2026"],
   ["Mentioned in", "48 events · 5 countries"]]
    .forEach(([label, value], i) => parts.push(fact(dx + 16, head.bodyY + i * 20, dw - 32, label, value)));

  const rel = appPanel(dx, cy + 142, dw, 200, { title: "Related entities", eyebrowLabel: "CO-MENTION / RELATIONSHIP" });
  parts.push(rel.node);
  [["WFP", "co-mention · 18"], ["Egyptian Red Crescent", "co-mention · 14"], ["Israel Defense Forces", "co-mention · 9"]]
    .forEach(([name, meta], i) => {
      const ry = rel.bodyY + i * 34;
      parts.push(rect(dx + 16, ry, 2, 26, { fill: C.accent, opacity: 0.6 }));
      parts.push(text(name, dx + 28, ry + 12, { size: 11, fill: C.textPrimary }));
      parts.push(text(meta, dx + 28, ry + 25, { size: 9, fill: C.textTertiary }));
    });
  parts.push(text("Related entities are a co-mention list, not a relationship graph.", dx + 16, rel.bodyY + 124, {
    size: 9, fill: C.textTertiary,
  }));

  const ev = appPanel(dx, cy + 354, dw, h - cy - 354 - 44, { title: "Events mentioning this entity", eyebrowLabel: "EVIDENCE" });
  parts.push(ev.node);
  ["Aid convoy delayed at Kerem Shalom", "UN statement on crossing access", "Fuel deliveries suspended into Gaza"]
    .forEach((title, i) => {
      const ry = ev.bodyY + i * 28;
      parts.push(text(title, dx + 16, ry + 12, { size: 10.5, fill: C.accent }));
      parts.push(rule(dx + 16, ry + 20, dw - 32, C.line));
    });

  parts.push(footer(x, h - 26, bodyW));
  return g({ name: "Entities" }, parts);
}

/* ------------------------------------------------------------------ */
/* 7. Historical intelligence                                           */
/* ------------------------------------------------------------------ */

export function historicalScreenFaithful({ w = APP.desktopW, h = APP.desktopH } = {}) {
  const chrome = shell(w, h, { active: "historical" });
  const parts = [...chrome.parts];
  const { x, y, w: bodyW } = chrome;

  parts.push(appButton(x, y, "← Back to world map", { variant: "ghost" }).node);
  parts.push(text("PHASE 4 · HISTORICAL INTELLIGENCE", x, y + 44, { size: 10, weight: 600, ls: 1.4, fill: C.textTertiary }));
  parts.push(text("Event Evolution & History", x, y + 74, { size: 23, weight: 600, ls: -0.3, fill: C.textPrimary }));
  parts.push(text("Evidence-based historical activity, reporting changes and period comparisons.", x, y + 96, {
    size: 11.5, fill: C.textSecondary,
  }));
  const range = segmented(x + bodyW - 160, y + 20, ["24H", "7D", "30D"], { active: 1, h: 30 });
  parts.push(range.node);

  let cy = y + 118;
  // historical-stats: six plain tiles, deliberately NOT the ws-stat tiles
  parts.push(rect(x, cy, bodyW, 72, { rx: 10, fill: C.panel, stroke: C.line, "stroke-width": 1 }));
  [["Events", "218"], ["Articles", "1,046"], ["Major", "41"], ["Countries", "34"], ["Avg importance", "5.82"], ["Avg confidence", "0.64"]]
    .forEach(([label, value], i) => {
      const cx = x + 20 + i * ((bodyW - 40) / 6);
      parts.push(text(label, cx, cy + 28, { size: 10, fill: C.textTertiary }));
      parts.push(text(value, cx, cy + 54, { size: 19, weight: 600, fill: C.textPrimary }));
    });

  cy += 88;
  const half = (bodyW - 16) / 2;

  // Observed Event Activity
  const act = rect(x, cy, half, 200, { rx: 10, fill: C.panel, stroke: C.line, "stroke-width": 1 });
  parts.push(act);
  parts.push(text("Observed Event Activity", x + 16, cy + 24, { size: 12, weight: 600, fill: C.textPrimary }));
  parts.push(text("12 records", x + half - 16, cy + 24, { size: 10, fill: C.textTertiary, anchor: "end" }));
  ["Grid substation damaged in Kharkiv", "Border crossing closure at Rafah", "Cholera cases rise in Port-au-Prince",
   "Ceasefire talks resume in Jeddah", "Fuel shortage reported in Sanaa", "Protest march in Nairobi"]
    .forEach((title, i) => {
      const ry = cy + 44 + i * 24;
      const imp = [0.79, 0.87, 0.72, 0.58, 0.51, 0.34][i];
      parts.push(text(title.slice(0, 30), x + 16, ry + 9, { size: 9.5, fill: C.textSecondary }));
      parts.push(rect(x + 200, ry + 2, half - 280, 6, { rx: 3, fill: C.line }));
      parts.push(rect(x + 200, ry + 2, (half - 280) * imp, 6, { rx: 3, fill: C.accent, opacity: 0.8 }));
      parts.push(text(`${(imp * 10).toFixed(1)}/10`, x + half - 16, ry + 9, {
        family: MONO, size: 9, fill: C.textTertiary, anchor: "end",
      }));
    });

  // What changed
  const chg = rect(x + half + 16, cy, half, 200, { rx: 10, fill: C.panel, stroke: C.line, "stroke-width": 1 });
  parts.push(chg);
  parts.push(text("What Changed?", x + half + 32, cy + 24, { size: 12, weight: 600, fill: C.textPrimary }));
  parts.push(text("Period B vs Period A", x + half * 2, cy + 24, { size: 10, fill: C.textTertiary, anchor: "end" }));
  parts.push(text("+34", x + half + 32, cy + 60, { size: 24, weight: 600, fill: C.stateWarn }));
  parts.push(text("events", x + half + 84, cy + 60, { size: 10, fill: C.textTertiary }));
  parts.push(text("+182", x + half + 140, cy + 60, { size: 24, weight: 600, fill: C.stateWarn }));
  parts.push(text("articles", x + half + 200, cy + 60, { size: 10, fill: C.textTertiary }));
  [["conflict", "148 → 171"], ["health", "22 → 34"], ["energy", "19 → 21"], ["diplomacy", "16 → 14"], ["economy", "11 → 12"]]
    .forEach(([key, delta], i) => {
      const ry = cy + 84 + i * 22;
      parts.push(text(key, x + half + 32, ry + 9, { size: 10, fill: C.textSecondary }));
      parts.push(text(delta, x + half * 2, ry + 9, { size: 10, fill: C.textTertiary, anchor: "end" }));
    });

  cy += 216;
  const cat = rect(x, cy, bodyW, 150, { rx: 10, fill: C.panel, stroke: C.line, "stroke-width": 1 });
  parts.push(cat);
  parts.push(text("Category Activity", x + 16, cy + 24, { size: 12, weight: 600, fill: C.textPrimary }));
  parts.push(text("Observed counts", x + bodyW - 16, cy + 24, { size: 10, fill: C.textTertiary, anchor: "end" }));
  ["conflict", "health", "energy", "diplomacy", "economy", "civil_unrest", "infrastructure"].forEach((key, i) => {
    const bh = [78, 32, 24, 20, 14, 26, 18][i];
    const bx = x + 24 + i * ((bodyW - 60) / 7);
    parts.push(rect(bx, cy + 122 - bh, 44, bh, { rx: 3, fill: C.accent, opacity: 0.6 }));
    parts.push(text(key.slice(0, 8), bx + 22, cy + 138, { size: 8.5, fill: C.textTertiary, anchor: "middle" }));
  });

  parts.push(rect(x, cy + 166, bodyW, 34, { rx: 8, fill: "rgba(245,208,107,0.08)", stroke: "rgba(245,208,107,0.3)", "stroke-width": 1 }));
  parts.push(text("This screen uses its own historical-* styles rather than the ws-panel system — a known inconsistency, preserved here.", x + 14, cy + 188, {
    size: 10, fill: C.stateWarn,
  }));

  parts.push(footer(x, h - 26, bodyW));
  return g({ name: "Historical intelligence" }, parts);
}

/* ------------------------------------------------------------------ */
/* 8. Alerts                                                            */
/* ------------------------------------------------------------------ */

export function alertsScreenFaithful({ w = APP.desktopW, h = APP.desktopH } = {}) {
  const chrome = shell(w, h, { active: "alerts" });
  const parts = [...chrome.parts];
  const { x, y, w: bodyW } = chrome;

  parts.push(viewHead(x, y, bodyW, {
    eyebrow: "ALERTS",
    title: "Alerts & anomalies",
    subtitle: "Rules you set, alerts they raised, and deviations found without a rule.",
    meta: [{ label: "9 open · 2 new" }],
  }));

  let cy = y + 76;
  const sens = appPanel(x, cy, bodyW, 66, { title: "Alert sensitivity", eyebrowLabel: "ACCOUNT SETTING" });
  parts.push(sens.node);
  parts.push(segmented(x + 16, sens.bodyY - 4, ["Quiet", "Balanced", "Sensitive"], { active: 1 }).node);
  parts.push(text("Balanced: severity ≥ 6.5 or a 2σ deviation from the 14-day baseline.", x + 300, sens.bodyY + 12, {
    size: 10, fill: C.textTertiary,
  }));

  cy += 80;
  const listW = bodyW * 0.58;
  const list = appPanel(x, cy, listW, h - cy - 44, {
    title: "Alerts",
    eyebrowLabel: "4 OPEN · 3 ACKNOWLEDGED · 2 RESOLVED",
    actions: ["Mark all read"],
  });
  parts.push(list.node);
  parts.push(segmented(x + 16, list.bodyY, ["New", "Acknowledged", "Resolved"], { active: 0 }).node);
  [["Critical severity detected", "Ukraine · conflict", "2 min ago", "critical"],
   ["Sustained 2σ deviation", "Sudan · health", "18 min ago", "high"],
   ["New provider gap", "Yemen · energy", "1 h ago", "moderate"],
   ["Escalation pattern", "Gaza Strip · conflict", "3 h ago", "high"]]
    .forEach(([title, meta, time, sev], i) => {
      const ry = list.bodyY + 40 + i * 46;
      parts.push(rect(x + 16, ry, listW - 32, 40, { rx: 8, fill: C.raised, stroke: C.line, "stroke-width": 1 }));
      parts.push(rect(x + 16, ry, 3, 40, { rx: 1.5, fill: SEV[sev] }));
      parts.push(text(title, x + 30, ry + 16, { size: 10.5, weight: 600, fill: C.textPrimary }));
      parts.push(text(`${meta} · ${time}`, x + 30, ry + 31, { size: 9, fill: C.textTertiary }));
      parts.push(text("Acknowledge", x + listW - 30, ry + 24, { size: 9.5, fill: C.accent, anchor: "end" }));
    });

  const dx = x + listW + 16;
  const dw = bodyW - listW - 16;

  const rules = appPanel(dx, cy, dw, 250, { title: "Detection rules", eyebrowLabel: "WHAT RAISES AN ALERT" });
  parts.push(rules.node);
  ["Severe events in Ukraine", "Sudan health deviation", "Gaza conflict escalation"]
    .forEach((rule, i) => {
      const ry = rules.bodyY + i * 28;
      parts.push(circle(dx + 22, ry + 8, 3, { fill: C.accent }));
      parts.push(text(rule, dx + 34, ry + 12, { size: 10.5, fill: C.textSecondary }));
    });
  parts.push(rule(dx + 16, rules.bodyY + 92, dw - 32, C.line));
  parts.push(text("CREATE RULE", dx + 16, rules.bodyY + 110, { size: 8.5, weight: 600, ls: 1.2, fill: C.textTertiary }));
  parts.push(field(dx + 16, rules.bodyY + 118, dw - 32, "Severe events in Japan").node);
  parts.push(field(dx + 16, rules.bodyY + 154, 60, "JP").node);
  parts.push(field(dx + 84, rules.bodyY + 154, dw - 100, "natural_disaster").node);
  parts.push(appButton(dx + 16, rules.bodyY + 190, "Create rule", { variant: "primary" }).node);

  const anom = appPanel(dx, cy + 262, dw, h - cy - 262 - 44, { title: "Anomalies", eyebrowLabel: "DEVIATIONS FROM BASELINE" });
  parts.push(anom.node);
  [["Sudan", "health", "+2.4σ"], ["Haiti", "health", "+2.1σ"], ["Yemen", "energy", "+1.8σ"]]
    .forEach(([country, cat, sigma], i) => {
      const ry = anom.bodyY + i * 30;
      parts.push(text(country, dx + 16, ry + 12, { size: 10.5, fill: C.textPrimary }));
      parts.push(text(cat, dx + 110, ry + 12, { size: 10, fill: C.textTertiary }));
      parts.push(text(sigma, dx + dw - 16, ry + 12, { family: MONO, size: 10, fill: C.stateWarn, anchor: "end" }));
    });

  parts.push(footer(x, h - 26, bodyW));
  return g({ name: "Alerts & anomalies" }, parts);
}

/* ------------------------------------------------------------------ */
/* 9. Providers                                                         */
/* ------------------------------------------------------------------ */

export function providersScreenFaithful({ w = APP.desktopW, h = APP.desktopH } = {}) {
  const chrome = shell(w, h, { active: "providers" });
  const parts = [...chrome.parts];
  const { x, y, w: bodyW } = chrome;

  parts.push(viewHead(x, y, bodyW, {
    eyebrow: "OPERATE",
    title: "Provider health",
    subtitle: "What is collecting, what is failing, and where the picture has gaps.",
    meta: [{ label: "7 healthy · 1 degraded · 1 unavailable" }],
  }));

  let cy = y + 76;
  const gaps = appPanel(x, cy, bodyW, 64, { title: "Intelligence gaps", eyebrowLabel: "3 GAPS · LAST 7 DAYS" });
  parts.push(gaps.node);
  ["Yemen · energy: no successful collection in 38h", "Mali · civil_unrest: coverage below 40%", "Haiti · economy: provider disabled"].forEach((g, i) => {
    parts.push(circle(x + 22, gaps.bodyY + i * 16 + 2, 3, { fill: C.stateWarn }));
    parts.push(text(g, x + 34, gaps.bodyY + i * 16 + 6, { size: 9.5, fill: C.textSecondary }));
  });

  cy += 78;
  const rows = [
    ["Reuters", "rss", "healthy", "02:38", "412", "0"],
    ["AP", "rss", "healthy", "02:36", "388", "0"],
    ["Al Jazeera", "rss", "healthy", "02:37", "291", "0"],
    ["GDELT", "http", "degraded", "01:12", "1,204", "3"],
    ["ACLED", "http", "healthy", "02:20", "86", "0"],
    ["ReliefWeb", "rss", "healthy", "02:31", "154", "0"],
    ["Local stringers", "manual", "healthy", "02:04", "22", "0"],
    ["Weather API", "http", "unavailable", "28 Nov", "0", "6"],
    ["OpenSanctions", "http", "not configured", "—", "0", "0"],
  ];
  const tbl = appPanel(x, cy, bodyW, 9 * 32 + 62, { title: "Providers", eyebrowLabel: "9 REGISTERED" });
  parts.push(tbl.node);
  parts.push(dataTable(x + 1, tbl.bodyY, bodyW - 2, {
    columns: [
      { key: "name", label: "Provider", w: 220 },
      { key: "kind", label: "Kind", w: 110, mono: true },
      { key: "status", label: "Status", w: 160 },
      { key: "last", label: "Last run", w: 130, mono: true },
      { key: "events", label: "Events", w: 110, align: "right", mono: true },
      { key: "fails", label: "Fails", w: 90, align: "right", mono: true },
    ],
    rows,
    rowH: 32,
  }));
  // Status colouring
  rows.forEach((row, i) => {
    const tone = row[2] === "healthy" ? C.stateOk : row[2] === "degraded" ? C.stateWarn : row[2] === "unavailable" ? C.stateDanger : C.textTertiary;
    parts.push(circle(x + 340, tbl.bodyY + 26 + i * 32 + 6, 3, { fill: tone }));
  });

  cy += 9 * 32 + 76;
  const add = appPanel(x, cy, bodyW, 92, { title: "How to add a source", eyebrowLabel: "OPERATIONS" });
  parts.push(add.node);
  parts.push(text("1 · Register the provider in backend configuration.   2 · Set its kind and polling interval.   3 · Run a collection and check the run history.", x + 16, add.bodyY + 16, {
    size: 10, fill: C.textSecondary,
  }));
  parts.push(text("Providers are configured server-side; this screen reports, it does not create.", x + 16, add.bodyY + 36, {
    size: 9.5, fill: C.textTertiary,
  }));

  parts.push(footer(x, h - 26, bodyW));
  return g({ name: "Provider health" }, parts);
}

/* ------------------------------------------------------------------ */
/* 10. Reports                                                          */
/* ------------------------------------------------------------------ */

export function reportsScreenFaithful({ w = APP.desktopW, h = APP.desktopH } = {}) {
  const chrome = shell(w, h, { active: "reports" });
  const parts = [...chrome.parts];
  const { x, y, w: bodyW } = chrome;

  parts.push(viewHead(x, y, bodyW, {
    eyebrow: "OPERATE",
    title: "Reports",
    subtitle: "Generate an intelligence report from stored evidence, then export it.",
    meta: [{ label: "12 stored reports" }],
  }));

  const genW = 380;
  let cy = y + 76;
  const gen = appPanel(x, cy, genW, 288, { title: "Generate", eyebrowLabel: "SCOPE & PERIOD" });
  parts.push(gen.node);
  const scope = field(x + 16, gen.bodyY, genW - 32, "Country", { label: "Scope" });
  parts.push(scope.node);
  parts.push(field(x + 16, gen.bodyY + 56, genW - 32, "JP", { label: "Value" }).node);
  parts.push(field(x + 16, gen.bodyY + 112, genW - 32, "Last 30 days", { label: "Period" }).node);
  parts.push(appButton(x + 16, gen.bodyY + 170, "Generate report", { variant: "primary", w: genW - 32 }).node);
  parts.push(text("Reports are assembled from stored events only.", x + 16, gen.bodyY + 218, { size: 9, fill: C.textTertiary }));

  const prev = appPanel(x + genW + 16, cy, bodyW - genW - 16, 288, {
    title: "Ukraine · country report",
    eyebrowLabel: "COUNTRY · 30 NOV 2026 02:12",
    actions: ["Export"],
  });
  parts.push(prev.node);
  parts.push(text("Ukraine — 30-day intelligence summary", x + genW + 32, prev.bodyY + 12, { size: 14, weight: 600, fill: C.textPrimary }));
  ["41 events across 6 categories, 218 articles from 37 publishers.",
   "Conflict intensity is the dominant dimension (8.2/10).",
   "Coverage: 62% of events carry mapped coordinates.",
   "Confidence median 0.64 · 48% of events corroborated by two or more",
   "independent publishers."].forEach((line, i) => {
    parts.push(text(line, x + genW + 32, prev.bodyY + 36 + i * 17, { size: 10, fill: C.textSecondary }));
  });
  parts.push(rect(x + genW + 32, prev.bodyY + 132, 200, 62, { rx: 6, fill: C.raised, stroke: C.line, "stroke-width": 1 }));
  parts.push(text("Severity mix", x + genW + 44, prev.bodyY + 150, { size: 9.5, fill: C.textTertiary }));
  [["Critical", 0.15, SEV.critical], ["High", 0.34, SEV.high], ["Moderate", 0.36, SEV.moderate], ["Low", 0.15, SEV.low]]
    .forEach(([label, pct, colour], i) => {
      parts.push(rect(x + genW + 44 + i * 44, prev.bodyY + 160, 40 * pct + 6, 22, { rx: 3, fill: colour, opacity: 0.75 }));
      parts.push(text(String(i + 1) === "1" ? "" : "", x + genW + 44 + i * 44, prev.bodyY + 176, { size: 8, fill: C.textInverse }));
      parts.push(text(label, x + genW + 44 + i * 44, prev.bodyY + 190, { size: 7, fill: C.textTertiary }));
    });

  cy += 304;
  const stored = appPanel(x, cy, bodyW, h - cy - 44, { title: "Stored reports", eyebrowLabel: "HISTORY" });
  parts.push(stored.node);
  parts.push(dataTable(x + 1, stored.bodyY, bodyW - 2, {
    columns: [
      { key: "title", label: "Report", w: 420 },
      { key: "scope", label: "Scope", w: 160 },
      { key: "at", label: "Generated", w: 220, mono: true },
      { key: "events", label: "Events", w: 120, align: "right", mono: true },
      { key: "act", label: "", w: 120 },
    ],
    rows: [
      { title: "Ukraine — 30-day summary", scope: "country", at: "30 Nov 2026 02:12", events: "41", act: "Export" },
      { title: "Sudan — 30-day summary", scope: "country", at: "29 Nov 2026 18:40", events: "33", act: "Export" },
      { title: "Conflict — 7-day digest", scope: "category", at: "29 Nov 2026 09:02", events: "148", act: "Export" },
    ],
    rowH: 34,
  }));

  parts.push(footer(x, h - 26, bodyW));
  return g({ name: "Reports" }, parts);
}

/* ------------------------------------------------------------------ */
/* 11. System                                                           */
/* ------------------------------------------------------------------ */

export function systemScreenFaithful({ w = APP.desktopW, h = APP.desktopH } = {}) {
  const chrome = shell(w, h, { active: "system" });
  const parts = [...chrome.parts];
  const { x, y, w: bodyW } = chrome;

  parts.push(viewHead(x, y, bodyW, {
    eyebrow: "OPERATE",
    title: "System status",
    subtitle: "Storage, scheduling, AI capability and exposure — the platform under the workspace.",
    meta: [{ label: "checked 02:41" }],
  }));

  parts.push(statRow(x, y + 76, bodyW, [
    { label: "Database", value: "available", hint: "integrity ok", tone: "ok" },
    { label: "Schema version", value: "14", hint: "latest 14 · up to date" },
    { label: "Database size", value: "18,420 KB" },
    { label: "Retention", value: "90 days", hint: "historical data window" },
  ], { perRow: 4, h: 70 }));

  let cy = y + 162;
  const half = (bodyW - 16) / 2;

  const db = appPanel(x, cy, half, 168, { title: "Database & migrations", eyebrowLabel: "STORAGE" });
  parts.push(db.node);
  [["Engine", "SQLite (WAL)"], ["Integrity check", "ok"], ["Current version", "14"], ["Latest version", "14"], ["Pending migrations", "0"]]
    .forEach(([label, value], i) => parts.push(fact(x + 16, db.bodyY + i * 18, half - 32, label, value)));

  const sched = appPanel(x + half + 16, cy, half, 168, { title: "Scheduler", eyebrowLabel: "BACKGROUND COLLECTION" });
  parts.push(sched.node);
  [["Enabled", "yes"], ["Interval", "every 15 min"], ["Last run", "30 Nov 02:30"], ["Next run", "30 Nov 02:45"], ["Last result", "ok · 12 new events"]]
    .forEach(([label, value], i) => parts.push(fact(x + half + 32, sched.bodyY + i * 18, half - 32, label, value)));

  cy += 184;
  const ai = appPanel(x, cy, half, 150, { title: "AI capabilities", eyebrowLabel: "OLLAMA / RAG" });
  parts.push(ai.node);
  [["Ollama reachable", "yes"], ["Model", "llama3.1:8b"], ["Embeddings", "available"], ["Assessment mode", "model + rules"]]
    .forEach(([label, value], i) => parts.push(fact(x + 16, ai.bodyY + i * 18, half - 32, label, value)));
  parts.push(text("Model output is labelled as assessment, never as evidence.", x + 16, ai.bodyY + 96, {
    size: 9, fill: C.stateAi,
  }));

  const sec = appPanel(x + half + 16, cy, half, 150, { title: "Security posture", eyebrowLabel: "EXPOSURE FLAGS" });
  parts.push(sec.node);
  [["Auth required", "yes"], ["CORS origins", "2 configured"], ["Rate limiting", "enabled"], ["Debug mode", "off"]]
    .forEach(([label, value], i) => parts.push(fact(x + half + 32, sec.bodyY + i * 18, half - 32, label, value)));

  cy += 166;
  const runs = appPanel(x, cy, bodyW, h - cy - 44, { title: "Recent collection runs", eyebrowLabel: "ALL PROVIDERS" });
  parts.push(runs.node);
  parts.push(dataTable(x + 1, runs.bodyY, bodyW - 2, {
    columns: [
      { key: "at", label: "Started", w: 200, mono: true },
      { key: "provider", label: "Provider", w: 220 },
      { key: "status", label: "Result", w: 160 },
      { key: "n", label: "Events", w: 110, align: "right", mono: true },
      { key: "dur", label: "Duration", w: 140, align: "right", mono: true },
    ],
    rows: [
      { at: "30 Nov 02:30", provider: "all enabled", status: "ok", n: "12", dur: "8.4s" },
      { at: "30 Nov 02:15", provider: "all enabled", status: "ok", n: "9", dur: "7.1s" },
      { at: "30 Nov 02:00", provider: "all enabled", status: "degraded", n: "4", dur: "12.2s" },
    ],
    rowH: 32,
  }));

  parts.push(footer(x, h - 26, bodyW));
  return g({ name: "System status" }, parts);
}

/* ------------------------------------------------------------------ */
/* 12. Evaluation                                                       */
/* ------------------------------------------------------------------ */

export function evaluationScreenFaithful({ w = APP.desktopW, h = APP.desktopH } = {}) {
  const chrome = shell(w, h, { active: "evaluation" });
  const parts = [...chrome.parts];
  const { x, y, w: bodyW } = chrome;

  parts.push(viewHead(x, y, bodyW, {
    eyebrow: "OPERATE",
    title: "Evaluation",
    subtitle: "How accurate is the pipeline, measured against golden datasets.",
    meta: [{ label: "golden datasets · deterministic" }],
  }));

  let cy = y + 76;
  const ds = appPanel(x, cy, bodyW * 0.5 - 8, 132, { title: "Golden datasets", eyebrowLabel: "GROUND TRUTH" });
  parts.push(ds.node);
  parts.push(dataTable(x + 1, ds.bodyY, bodyW * 0.5 - 10, {
    columns: [{ key: "name", label: "Dataset", w: 210 }, { key: "n", label: "Cases", w: 90, align: "right", mono: true }],
    rows: [["core-events-v3", "240"], ["geography-v2", "180"], ["dedup-v1", "320"]],
    rowH: 26,
  }));

  const run = appPanel(x + bodyW * 0.5 + 8, cy, bodyW * 0.5 - 8, 132, { title: "Run evaluation", eyebrowLabel: "DETERMINISTIC" });
  parts.push(run.node);
  parts.push(text("Runs are deterministic: the same dataset and code produce the same metrics.", x + bodyW * 0.5 + 24, run.bodyY + 10, {
    size: 9.5, fill: C.textTertiary,
  }));
  parts.push(appButton(x + bodyW * 0.5 + 24, run.bodyY + 30, "Run now", { variant: "primary" }).node);

  cy += 148;
  const half = (bodyW - 16) / 2;
  const res = appPanel(x, cy, half, 300, { title: "Latest results", eyebrowLabel: "RUN 2026-11-30T02:14Z" });
  parts.push(res.node);
  [["Classification accuracy", "0.87"], ["Classification macro F1", "0.84"], ["Deduplication F1", "0.92"],
   ["Clustering pairwise F1", "0.78"], ["Country accuracy", "0.91"], ["Unresolved-location accuracy", "0.79"],
   ["Importance MAE", "1.24"], ["Confidence ECE", "0.061"], ["Source verification", "0.83"], ["Median coordinate error", "18.4 km"]]
    .forEach(([label, value], i) => parts.push(fact(x + 16, res.bodyY + i * 21, half - 32, label, value)));

  const cls = appPanel(x + half + 16, cy, half, 300, { title: "Classification by category", eyebrowLabel: "PRECISION / RECALL / F1" });
  parts.push(cls.node);
  parts.push(dataTable(x + half + 17, cls.bodyY, half - 18, {
    columns: [
      { key: "cat", label: "Category", w: 160 },
      { key: "p", label: "P", w: 80, align: "right", mono: true },
      { key: "r", label: "R", w: 80, align: "right", mono: true },
      { key: "f", label: "F1", w: 80, align: "right", mono: true },
    ],
    rows: [
      { cat: "conflict", p: "0.91", r: "0.88", f: "0.89" },
      { cat: "health", p: "0.86", r: "0.82", f: "0.84" },
      { cat: "energy", p: "0.79", r: "0.74", f: "0.76" },
      { cat: "diplomacy", p: "0.88", r: "0.85", f: "0.86" },
      { cat: "economy", p: "0.72", r: "0.68", f: "0.70" },
      { cat: "civil_unrest", p: "0.81", r: "0.77", f: "0.79" },
    ],
    rowH: 30,
  }));

  cy += 316;
  const fails = appPanel(x, cy, half, h - cy - 44, { title: "Failed cases", eyebrowLabel: "NEVER DISCARDED" });
  parts.push(fails.node);
  ["Unresolved location misassigned to a capital", "Duplicate not merged (syndicated wire copy)", "Category boundary: protest vs armed clash"]
    .forEach((c, i) => {
      parts.push(text(`· ${c}`, x + 16, fails.bodyY + i * 22 + 10, { size: 9.5, fill: C.textSecondary }));
    });

  const cmp = appPanel(x + half + 16, cy, half, h - cy - 44, { title: "Compare runs", eyebrowLabel: "REGRESSION CHECK" });
  parts.push(cmp.node);
  [["Accuracy", "+0.02"], ["Dedup F1", "0.00"], ["Importance MAE", "+0.06 worse"], ["ECE", "-0.004"]]
    .forEach(([label, delta], i) => parts.push(fact(x + half + 32, cmp.bodyY + i * 21, half - 32, label, delta)));

  parts.push(footer(x, h - 26, bodyW));
  return g({ name: "Evaluation" }, parts);
}

/* ------------------------------------------------------------------ */
/* 13. Auth landing (sign in / register)                                */
/* ------------------------------------------------------------------ */

export function authScreenFaithful({ w = 1512, h = 982, mode = "login" } = {}) {
  const parts = [rect(0, 0, w, h, { fill: C.canvas })];
  const isRegister = mode === "register";

  // Full-bleed globe backdrop
  parts.push(g({ name: "Globe backdrop", opacity: 0.55 }, [
    circle(w * 0.34, h * 0.58, 300, { fill: "none", stroke: C.lineStrong, "stroke-width": 1, opacity: 0.5 }),
    circle(w * 0.34, h * 0.58, 214, { fill: "none", stroke: C.lineStrong, "stroke-width": 1, opacity: 0.6 }),
    circle(w * 0.34, h * 0.58, 300, { fill: "rgba(66,201,255,0.03)" }),
    { tag: "ellipse", cx: w * 0.34, cy: h * 0.58, rx: 300, ry: 118, fill: "none", stroke: C.lineStrong, "stroke-width": 1, opacity: 0.5 },
    { tag: "ellipse", cx: w * 0.34, cy: h * 0.58, rx: 118, ry: 300, fill: "none", stroke: C.lineStrong, "stroke-width": 1, opacity: 0.5 },
    circle(w * 0.28, h * 0.48, 4, { fill: SEV.critical }),
    circle(w * 0.38, h * 0.44, 3, { fill: SEV.high }),
    circle(w * 0.31, h * 0.66, 3, { fill: SEV.moderate }),
    circle(w * 0.44, h * 0.60, 2.5, { fill: SEV.low }),
  ]));

  // Brand + provider status
  parts.push(circle(64, 52, 11, { fill: "none", stroke: C.accent, "stroke-width": 1.4 }));
  parts.push(circle(64, 52, 5, { fill: "none", stroke: C.accent, "stroke-width": 1, opacity: 0.6 }));
  parts.push(text("Global Intelligence", 86, 50, { size: 14, weight: 700, fill: C.textPrimary }));
  parts.push(text("OPERATIONS WORKSPACE", 86, 64, { size: 8.5, weight: 600, ls: 1.5, fill: C.textTertiary }));
  parts.push(circle(64, 96, 3.4, { fill: C.stateOk }));
  parts.push(text("7 / 9 providers enabled", 74, 100, { size: 10.5, fill: C.textTertiary }));

  // Hero
  parts.push(text("See the signals.", 64, 230, { size: 46, weight: 600, ls: -1.2, fill: C.textPrimary }));
  parts.push(text("Understand the story.", 64, 286, { size: 46, weight: 600, ls: -1.2, fill: C.accent }));
  parts.push(text("Live global events, emerging risks and the connections between them —", 64, 334, { size: 13, fill: C.textSecondary }));
  parts.push(text("one workspace for analysts.", 64, 354, { size: 13, fill: C.textSecondary }));

  // Stats
  [["Signals tracked", "1,284"], ["Critical now", "6"], ["Countries", "34"], ["Providers", "9"]].forEach(([label, value], i) => {
    const sx = 64 + i * 132;
    parts.push(text(value, sx, 424, { family: MONO, size: 22, weight: 600, fill: C.textPrimary, ls: -0.5 }));
    parts.push(text(label, sx, 442, { size: 9.5, fill: C.textTertiary }));
  });

  // Auth card
  const cw = 420;
  const ch = 470;
  const cx = w - cw - 96;
  const cy = (h - ch) / 2;
  parts.push(rect(cx, cy, cw, ch, { rx: 16, fill: "rgba(10,20,33,0.96)", stroke: C.lineStrong, "stroke-width": 1 }));
  parts.push(text("YOUR INTELLIGENCE DESK", cx + 32, cy + 40, { size: 9, weight: 600, ls: 1.4, fill: C.textTertiary }));
  parts.push(text(isRegister ? "Create your account" : "Sign in", cx + 32, cy + 72, { size: 21, weight: 600, fill: C.textPrimary, ls: -0.2 }));
  parts.push(text(isRegister ? "Register to like, comment and follow the global feed." : "Follow events and join the discussion.", cx + 32, cy + 94, {
    size: 11, fill: C.textSecondary,
  }));

  // Mode tabs
  parts.push(rect(cx + 32, cy + 112, cw - 64, 34, { rx: 8, fill: C.canvas, stroke: C.line, "stroke-width": 1 }));
  [["Sign in", !isRegister], ["Register", isRegister]].forEach(([label, on], i) => {
    const tw = (cw - 68) / 2;
    if (on) parts.push(rect(cx + 34 + i * tw, cy + 114, tw, 30, { rx: 7, fill: C.overlay, stroke: C.lineStrong, "stroke-width": 1 }));
    parts.push(text(label, cx + 34 + i * tw + tw / 2, cy + 134, {
      size: 11, weight: on ? 600 : 400, fill: on ? C.textPrimary : C.textTertiary, anchor: "middle",
    }));
  });

  let fy = cy + 166;
  if (isRegister) {
    parts.push(field(cx + 32, fy, cw - 64, "Your name", { label: "Name" }).node);
    fy += 56;
  }
  parts.push(field(cx + 32, fy, cw - 64, "you@example.com", { label: "Email" }).node);
  fy += 56;
  parts.push(field(cx + 32, fy, cw - 64, "Your password", { label: "Password" }).node);
  parts.push(text("Show", cx + cw - 44, fy + 35, { size: 9.5, fill: C.accent, anchor: "end" }));
  fy += 62;

  parts.push(rect(cx + 32, fy, cw - 64, 38, { rx: 8, fill: C.accent }));
  parts.push(text(isRegister ? "Create account" : "Sign in", cx + cw / 2, fy + 25, {
    size: 12, weight: 700, fill: C.textInverse, anchor: "middle",
  }));

  parts.push(text("Authentication is required to open the workspace.", cx + 32, cy + ch - 24, {
    size: 9, fill: C.textTertiary,
  }));

  return g({ name: `Auth · ${mode}` }, parts);
}

/* ------------------------------------------------------------------ */
/* 14. Command palette overlay                                          */
/* ------------------------------------------------------------------ */

export function commandPaletteOverlay(x, y, w = 620, h = 430) {
  const parts = [
    rect(x, y, w, h, { rx: 14, fill: "rgba(10,20,33,0.99)", stroke: C.lineStrong, "stroke-width": 1 }),
  ];
  parts.push(rect(x, y, w, 54, { rx: 14, fill: C.raised }));
  parts.push(rect(x, y + 44, w, 10, { fill: C.raised }));
  parts.push(icon("search", x + 18, y + 19, { size: 16, colour: C.textTertiary }));
  parts.push(text("Search events, countries, entities, sources — or jump to a section", x + 44, y + 33, {
    size: 11.5, fill: C.textTertiary,
  }));
  parts.push(text("Esc", x + w - 40, y + 33, { size: 9.5, fill: C.textTertiary, anchor: "end" }));
  parts.push(rule(x, y + 54, w, C.line));

  const groups = [
    ["SECTIONS", [["Go to Global Map", null], ["Go to Events", null], ["Go to Countries", null]]],
    ["EVENTS", [["Border crossing closure at Rafah", "critical"], ["Grid substation damaged in Kharkiv", "high"]]],
    ["COUNTRIES", [["Ukraine", null], ["Sudan", null]]],
  ];
  let cy = y + 72;
  groups.forEach(([label, items]) => {
    parts.push(text(label, x + 18, cy, { size: 8, weight: 600, ls: 1.3, fill: C.textTertiary }));
    cy += 12;
    items.forEach(([item, sev], i) => {
      const isFirst = label === "SECTIONS" && i === 0;
      if (isFirst) parts.push(rect(x + 8, cy - 1, w - 16, 28, { rx: 7, fill: "rgba(66,201,255,0.10)" }));
      parts.push(text(item, x + 20, cy + 18, { size: 11, fill: isFirst ? C.textPrimary : C.textSecondary }));
      if (sev) parts.push(circle(x + w - 26, cy + 13, 3.5, { fill: SEV[sev] }));
      cy += 28;
    });
    cy += 8;
  });
  parts.push(rule(x, y + h - 36, w, C.line));
  parts.push(text("↑ ↓ navigate      ↵ open      Esc close", x + 18, y + h - 15, { size: 9.5, fill: C.textTertiary }));
  return g({ name: "Command palette" }, parts);
}

/* ------------------------------------------------------------------ */
/* 15. Notifications popover                                            */
/* ------------------------------------------------------------------ */

export function notificationPopover(x, y, w = 360, h = 250) {
  const parts = [
    rect(x, y, w, h, { rx: 10, fill: "rgba(10,20,33,0.99)", stroke: C.lineStrong, "stroke-width": 1 }),
    text("Notifications", x + 14, y + 24, { size: 11.5, weight: 600, fill: C.textPrimary }),
    text("Mark all read", x + w - 14, y + 24, { size: 9.5, fill: C.accent, anchor: "end" }),
    rule(x, y + 36, w, C.line),
  ];
  [["event", "New critical event in Gaza Strip", "2 min ago", "critical"],
   ["alert", "Alert raised: sustained deviation", "18 min ago", "warn"],
   ["event", "3 new events in Ukraine", "1 h ago", "high"]]
    .forEach(([kind, title, time, tone], i) => {
      const ry = y + 46 + i * 44;
      const colour = tone === "critical" ? SEV.critical : tone === "warn" ? C.stateWarn : SEV.high;
      parts.push(circle(x + 20, ry + 12, 3.5, { fill: colour }));
      parts.push(text(kind, x + 30, ry + 10, { size: 7.5, weight: 600, ls: 1, fill: colour }));
      parts.push(text(title, x + 30, ry + 24, { size: 10.5, fill: C.textPrimary }));
      parts.push(text(time, x + w - 14, ry + 24, { size: 9, fill: C.textTertiary, anchor: "end" }));
    });
  return g({ name: "Notifications popover" }, parts);
}

/* ------------------------------------------------------------------ */
/* 14. Analytics Overview (AnalyticsOverviewView)                       */
/* ------------------------------------------------------------------ */

/**
 * Period-scoped Analyse entry point. Faithful to AnalyticsOverviewView.jsx:
 * AnalyseTabs strip, a 24H/7D/30D segmented period group whose helper text
 * reads "One period drives every figure below", six Stat tiles with change
 * chips, a hero volume chart, then severity / category / country facets.
 */
export function analyticsScreenFaithful({ w = APP.desktopW, h = APP.desktopH } = {}) {
  const chrome = shell(w, h, { active: "countries" });
  const parts = [...chrome.parts];
  const { x, y, w: bodyW } = chrome;

  parts.push(viewHead(x, y, bodyW, {
    eyebrow: "ANALYSE",
    title: "Analytics Overview",
    subtitle: "Period snapshot of collected reporting, with the previous equal-length window as baseline.",
    meta: [{ label: "Updated 4 min ago" }, { label: "Refresh" }],
  }));

  // Analyse tab strip — page navigations, aria-current, not a tablist.
  let cy = y + 66;
  const tabs = [["Overview", true], ["Countries", false], ["Entities", false], ["Historical Intelligence", false]];
  tabs.forEach(([label, active], i) => {
    const tx = x + i * 176;
    if (active) parts.push(rect(tx, cy, 170, 34, { rx: 7, fill: "rgba(66,201,255,0.10)", stroke: C.accent, "stroke-width": 1 }));
    parts.push(text(label, tx + 12, cy + 21, { size: 10.5, weight: active ? 600 : 400, fill: active ? C.textPrimary : C.textTertiary }));
  });
  cy += 46;

  parts.push(segmented(x, cy, ["24H", "7D", "30D"], { active: 1 }).node);
  parts.push(text("One period drives every figure below.", x + 190, cy + 14, { size: 10, fill: C.textTertiary }));
  cy += 40;

  // Six Stat tiles.
  const stats = [
    ["Reported events", "1,284", "+12%", true],
    ["Articles in reporting", "3,910", "+8%", true],
    ["Countries represented", "64", "—", false],
    ["Major events", "37", "+4%", true],
    ["Avg severity", "4.8", "−0.2", false],
    ["Unassessed share", "18%", "—", false],
  ];
  const tileW = (bodyW - 5 * 10) / 6;
  stats.forEach(([label, value, delta, up], i) => {
    const tx = x + i * (tileW + 10);
    parts.push(rect(tx, cy, tileW, 78, { rx: 8, fill: C.panel, stroke: C.line, "stroke-width": 1 }));
    parts.push(text(label, tx + 12, cy + 20, { size: 9, fill: C.textTertiary }));
    parts.push(text(value, tx + 12, cy + 46, { family: MONO, size: 19, weight: 600, fill: C.textPrimary }));
    parts.push(text(delta, tx + tileW - 12, cy + 46, {
      family: MONO, size: 9.5, anchor: "end",
      fill: delta === "—" ? C.textTertiary : (up ? C.stateOk : C.textSecondary),
    }));
  });
  cy += 94;

  // Hero volume chart + severity facet.
  const heroW = bodyW * 0.63;
  const hero = appPanel(x, cy, heroW, 250, { title: "Event volume over time", eyebrowLabel: "DAILY REPORTED EVENTS" });
  parts.push(hero.node);
  const days = 30;
  const plotW = heroW - 32;
  const baseY = hero.bodyY + 182;
  for (let i = 0; i < days; i += 1) {
    const bh = 46 + Math.sin(i / 3.1) * 34 + Math.cos(i / 1.7) * 22 + 58;
    parts.push(rect(x + 16 + i * (plotW / days), baseY - bh, (plotW / days) - 3, bh, {
      rx: 1.5, fill: i > 22 ? C.accent : "rgba(66,201,255,0.34)",
    }));
  }
  parts.push(rule(x + 16, baseY, plotW, C.line));
  // Previous-window baseline as a dashed overlay, not a second colour series.
  parts.push(path(`M ${x + 16} ${baseY - 118} Q ${x + plotW * 0.4} ${baseY - 140} ${x + 16 + plotW} ${baseY - 132}`,
    { fill: "none", stroke: C.textTertiary, "stroke-width": 1.2, "stroke-dasharray": "4 4" }));
  // Baseline key sits beside the eyebrow so it cannot overflow the panel foot.
  parts.push(rect(x + heroW - 148, hero.bodyY - 12, 14, 1, { fill: C.textTertiary }));
  parts.push(text("previous 7D window", x + heroW - 128, hero.bodyY - 8, { size: 9, fill: C.textTertiary }));

  const sevW = bodyW - heroW - 16;
  const sev = appPanel(x + heroW + 16, cy, sevW, 250, { title: "Severity distribution", eyebrowLabel: "CANONICAL BANDS + UNASSESSED" });
  parts.push(sev.node);
  [["Critical", 42, SEV.critical], ["High", 188, SEV.high], ["Moderate", 394, SEV.moderate],
   ["Low", 421, SEV.low], ["Minimal", 61, SEV.minimal], ["Unassessed", 178, SEV.unassessed]]
    .forEach(([label, n, colour], i) => {
      const ry = sev.bodyY + 8 + i * 28;
      parts.push(text(label, x + heroW + 32, ry + 12, { size: 10, fill: C.textSecondary }));
      parts.push(rect(x + heroW + 110, ry + 3, Math.round((sevW - 190) * (n / 421)), 12, { rx: 2, fill: colour }));
      parts.push(text(String(n), x + heroW + sevW - 14, ry + 12, { family: MONO, size: 9.5, fill: C.textTertiary, anchor: "end" }));
    });

  cy += 266;

  // Category + country facets.
  const catW = bodyW * 0.5 - 8;
  const cat = appPanel(x, cy, catW, h - cy - 44, { title: "Category comparison", eyebrowLabel: "EVENTS BY TAXONOMY CATEGORY" });
  parts.push(cat.node);
  [["Conflict", 412], ["Health", 288], ["Energy", 201], ["Politics", 186], ["Economy", 142], ["Environment", 55]]
    .forEach(([label, n], i) => {
      const ry = cat.bodyY + 6 + i * 26;
      parts.push(text(label, x + 16, ry + 11, { size: 10, fill: C.textSecondary }));
      parts.push(rect(x + 100, ry + 2, Math.round((catW - 190) * (n / 412)), 11, { rx: 2, fill: C.accentSoft }));
      parts.push(text(String(n), x + catW - 16, ry + 11, { family: MONO, size: 9.5, fill: C.textTertiary, anchor: "end" }));
    });

  const ctyW = bodyW - catW - 16;
  const cty = appPanel(x + catW + 16, cy, ctyW, h - cy - 44, { title: "Countries represented", eyebrowLabel: "TOP BY ATTRIBUTED EVENTS" });
  parts.push(cty.node);
  [["Ukraine", 186], ["Sudan", 143], ["Haiti", 97], ["Yemen", 88], ["Gaza Strip", 76]]
    .forEach(([label, n], i) => {
      const ry = cty.bodyY + 6 + i * 26;
      parts.push(text(label, x + catW + 32, ry + 11, { size: 10, fill: C.textSecondary }));
      parts.push(text(String(n), x + bodyW - 16, ry + 11, { family: MONO, size: 9.5, fill: C.textTertiary, anchor: "end" }));
    });

  parts.push(text("Reporting volume is coverage of what sources published, not a count of real-world incidents.",
    x, h - 34, { size: 9.5, fill: C.textTertiary }));

  parts.push(footer(x, h - 26, bodyW));
  return g({ name: "Analytics Overview" }, parts);
}

/* ------------------------------------------------------------------ */
/* 15. Situations (SituationsView)                                      */
/* ------------------------------------------------------------------ */

export const SITUATION_STATUSES = ["emerging", "developing", "escalating", "stabilizing", "monitoring", "resolved"];

/**
 * Situation Intelligence. Faithful to SituationsView.jsx: a status filter, a
 * list, and a detail panel whose actions (status, merge, split, note) are the
 * audited analyst corrections the backend implements.
 */
export function situationsScreenFaithful({ w = APP.desktopW, h = APP.desktopH } = {}) {
  const chrome = shell(w, h, { active: "overview" });
  const parts = [...chrome.parts];
  const { x, y, w: bodyW } = chrome;

  parts.push(viewHead(x, y, bodyW, {
    eyebrow: "OVERVIEW · SITUATION INTELLIGENCE",
    title: "Situations",
    subtitle: "Events developing together — linked, never merged. Every figure is recomputed from its members and carries its reason.",
    meta: [{ label: "Reached from Overview" }],
  }));

  let cy = y + 76;
  const listW = bodyW * 0.46;

  const list = appPanel(x, cy, listW, h - cy - 44, { title: "Situations", eyebrowLabel: "6 STATUSES" });
  parts.push(list.node);
  parts.push(segmented(x + 16, list.bodyY, ["All", "Escalating", "Developing"], { active: 0 }).node);

  const rows = [
    ["Demonstrations spread across three cities", "escalating", "4 members", "Ukraine"],
    ["Transport disruption persists into day four", "developing", "3 members", "Sudan"],
    ["Emergency announcement, single source", "emerging", "1 member", "Haiti"],
    ["Energy shortfall stabilising", "stabilizing", "5 members", "Yemen"],
    ["Monitoring: port congestion", "monitoring", "2 members", "Gaza Strip"],
  ];
  rows.forEach(([title, status, members, country], i) => {
    const ry = list.bodyY + 40 + i * 52;
    parts.push(rect(x + 16, ry, listW - 32, 46, { rx: 8, fill: i === 0 ? C.accentSoft : C.raised, stroke: i === 0 ? C.accent : C.line, "stroke-width": 1 }));
    parts.push(text(title, x + 28, ry + 17, { size: 10.5, weight: 600, fill: C.textPrimary }));
    parts.push(text(`${country} · ${members}`, x + 28, ry + 33, { size: 9, fill: C.textTertiary }));
    // Status as text, never hue alone.
    parts.push(text(status.toUpperCase(), x + listW - 28, ry + 17, { size: 8.5, weight: 600, ls: 0.8, fill: C.textSecondary, anchor: "end" }));
  });

  const dx = x + listW + 16;
  const dw = bodyW - listW - 16;
  const detail = appPanel(dx, cy, dw, h - cy - 44, {
    title: "Demonstrations spread across three cities",
    eyebrowLabel: "ESCALATING · 4 MEMBER EVENTS · UKRAINE",
    actions: ["Add note"],
  });
  parts.push(detail.node);

  let dy = detail.bodyY;
  parts.push(text("WHY THESE EVENTS ARE LINKED", dx + 16, dy + 10, { size: 8.5, weight: 600, ls: 1, fill: C.textTertiary }));
  dy += 22;
  ["Same taxonomy category (conflict) within 40 km", "First reports within a 36-hour window", "Two sources report more than one city"]
    .forEach((reason) => {
      parts.push(circle(dx + 20, dy + 5, 2.5, { fill: C.accent }));
      parts.push(text(reason, dx + 32, dy + 9, { size: 10, fill: C.textSecondary }));
      dy += 20;
    });

  dy += 12;
  parts.push(rule(dx + 16, dy, dw - 32, C.line));
  dy += 14;
  parts.push(text("MEMBER EVENTS", dx + 16, dy, { size: 8.5, weight: 600, ls: 1, fill: C.textTertiary }));
  dy += 14;
  [["Protests enter third day in Kharkiv", "critical", "8.9"], ["Rail halt announced in Kyiv", "high", "7.1"],
   ["Regional offices close", "moderate", "5.4"], ["Union statement issued", "low", "3.2"]]
    .forEach(([title, sev, score]) => {
      parts.push(text(title, dx + 16, dy + 12, { size: 10, fill: C.textPrimary }));
      parts.push(text(SEV_LABEL_FALLBACK(sev), dx + dw - 66, dy + 12, { size: 9, fill: C.textTertiary, anchor: "end" }));
      parts.push(text(score, dx + dw - 16, dy + 12, { family: MONO, size: 9.5, fill: SEV[sev], anchor: "end" }));
      dy += 24;
    });

  dy += 16;
  parts.push(text("ANALYST CORRECTIONS — AUDITED", dx + 16, dy, { size: 8.5, weight: 600, ls: 1, fill: C.textTertiary }));
  dy += 14;
  parts.push(appButton(dx + 16, dy, "Change status", { variant: "secondary" }).node);
  parts.push(appButton(dx + 132, dy, "Merge", { variant: "secondary" }).node);
  parts.push(appButton(dx + 204, dy, "Split", { variant: "secondary" }).node);

  parts.push(footer(x, h - 26, bodyW));
  return g({ name: "Situations" }, parts);
}

const SEV_LABEL_FALLBACK = (k) => ({ critical: "Critical", high: "High", moderate: "Moderate", low: "Low", minimal: "Minimal", unassessed: "Unassessed" }[k] || k);

/* ------------------------------------------------------------------ */
/* 16. Cases (CasesView)                                                */
/* ------------------------------------------------------------------ */

/**
 * Analyst-owned investigation workspaces. Faithful to CasesView.jsx: create a
 * case, then add items by type + id. A case references intelligence, never
 * copies it, and is private to its owner.
 */
export function casesScreenFaithful({ w = APP.desktopW, h = APP.desktopH } = {}) {
  const chrome = shell(w, h, { active: "overview" });
  const parts = [...chrome.parts];
  const { x, y, w: bodyW } = chrome;

  parts.push(viewHead(x, y, bodyW, {
    eyebrow: "OVERVIEW · CASES",
    title: "Investigation cases",
    subtitle: "Your own workspaces. Cases reference events, situations, entities and claims by id — so they always show current intelligence.",
    meta: [{ label: "Private to you" }],
  }));

  let cy = y + 76;
  const listW = bodyW * 0.42;

  const list = appPanel(x, cy, listW, h - cy - 44, { title: "Your cases", eyebrowLabel: "3 CASES", actions: ["New case"] });
  parts.push(list.node);
  parts.push(field(x + 16, list.bodyY, listW - 32, "Case title").node);
  parts.push(appButton(x + 16, list.bodyY + 40, "Create case", { variant: "primary" }).node);

  const rows = [
    ["Black Sea shipping disruption", "8 items", "Updated 2 h ago"],
    ["Sahel health system pressure", "5 items", "Updated yesterday"],
    ["Gaza infrastructure review", "12 items", "Updated 3 d ago"],
  ];
  rows.forEach(([title, items, when], i) => {
    const ry = list.bodyY + 84 + i * 52;
    parts.push(rect(x + 16, ry, listW - 32, 46, { rx: 8, fill: i === 0 ? C.accentSoft : C.raised, stroke: i === 0 ? C.accent : C.line, "stroke-width": 1 }));
    parts.push(text(title, x + 28, ry + 17, { size: 10.5, weight: 600, fill: C.textPrimary }));
    parts.push(text(`${items} · ${when}`, x + 28, ry + 33, { size: 9, fill: C.textTertiary }));
  });

  const dx = x + listW + 16;
  const dw = bodyW - listW - 16;
  const detail = appPanel(dx, cy, dw, h - cy - 44, {
    title: "Black Sea shipping disruption",
    eyebrowLabel: "8 ITEMS · EVENTS, SITUATIONS, ENTITIES, CLAIMS",
    actions: ["Rename", "Delete case"],
  });
  parts.push(detail.node);

  // Item composer — the four permitted item types.
  let dy = detail.bodyY;
  parts.push(text("ADD AN ITEM", dx + 16, dy + 14, { size: 8.5, weight: 600, ls: 1, fill: C.textTertiary }));
  dy += 26;
  parts.push(segmented(dx + 16, dy, ["event", "situation", "entity", "claim"], { active: 0, small: true }).node);
  dy += 38;
  parts.push(field(dx + 16, dy, 180, "Reference id").node);
  parts.push(appButton(dx + 208, dy, "Add to case", { variant: "primary" }).node);

  dy += 52;
  parts.push(rule(dx + 16, dy, dw - 32, C.line));
  dy += 16;
  parts.push(text("Items in this case", dx + 16, dy, { size: 11, weight: 600, fill: C.textPrimary }));
  dy += 10;
  [["event", "Port closure announced at Novorossiysk", "12 Nov · Critical 8.7"],
   ["situation", "Shipping diversion developing", "11 Nov · 3 members"],
   ["entity", "Black Sea Shipping Authority", "Organisation · 14 events"],
   ["claim", "Insurance premiums tripled", "Reported · 2 sources"]]
    .forEach(([type, label, meta]) => {
      parts.push(rect(dx + 16, dy, dw - 32, 40, { rx: 6, fill: C.raised, stroke: C.line, "stroke-width": 1 }));
      parts.push(text(type.toUpperCase(), dx + 28, dy + 16, { size: 8, weight: 600, ls: 0.8, fill: C.stateAi }));
      parts.push(text(label, dx + 92, dy + 16, { size: 10, fill: C.textPrimary }));
      parts.push(text(meta, dx + 92, dy + 30, { size: 9, fill: C.textTertiary }));
      parts.push(text("Remove", dx + dw - 28, dy + 23, { size: 9, fill: C.textTertiary, anchor: "end" }));
      dy += 46;
    });

  parts.push(footer(x, h - 26, bodyW));
  return g({ name: "Cases" }, parts);
}
