/**
 * The GEOINT workspace shell.
 *
 * One layout function, nine states. Everything that changes between states is
 * a parameter — never a copy of the layout. That is what keeps the nine
 * Figma frames consistent with each other and makes a design change apply to
 * all of them at once.
 */
import { TOKENS as T } from "./theme.js";
import { g, rect, text, eyebrow, rule, icon, circle, dot, meter, path, line, textWidth, section, hotspot } from "./svgkit.js";
import { appShell, RAIL, HEADER } from "./chrome.js";
import { project } from "./world.js";
import { button, chip, divider, liveDot } from "./components.js";
import { worldCanvas, marker, clusterMarker, heatLayer, mapToolbar, legend, layerPanel, callout, scaleFurniture, SEV_COLOUR } from "./mapkit.js";
import { SEVERITY_LABEL, EVIDENCE } from "./data/sampleEvents.js";

export const WS_W = 1512;
export const WS_H = 982;

export const PANEL_W = 360;
export const TIMELINE_H = 64;
export const DRAWER_H = 236;
export const FILTER_H = 104;

/* ------------------------------------------------------------------ */
/* Intelligence panel                                                  */
/* ------------------------------------------------------------------ */

/**
 * The contextual panel. Width and content are parameters so the same builder
 * produces the narrow rail, the default panel and the expanded 460px panel.
 *
 * `mode`: "empty" | "event" | "country" | "multi"
 */
export function intelPanel(x, y, w, h, { mode = "event", ev = null, country = null, events = [], collapsed = false } = {}) {
  const parts = [];
  parts.push(rect(x, y, w, h, { fill: "#080F19" }));
  parts.push(rect(x, y, 1, h, { fill: T.colour.line }));

  if (collapsed) {
    // Collapsed rail: a 48px strip that says what is behind it.
    parts.push(rect(x + 1, y + 20, 46, 26, { rx: 6, fill: T.colour.raised, stroke: T.colour.line, "stroke-width": 1 }));
    parts.push(icon("chevron", x + 15, y + 25, { size: 16, colour: T.colour.textSecondary }));
    parts.push(text("INTEL", x + 24, y + 72, { size: 9, weight: 600, ls: 1.2, fill: T.colour.textTertiary, anchor: "middle" }));
    return g({}, parts);
  }

  const ix = x + 20;
  const iw = w - 40;
  const panelTitle = mode === "empty" ? "INTELLIGENCE PANEL" : mode === "country" ? "COUNTRY INTELLIGENCE" : mode === "multi" ? "SELECTION" : "INTELLIGENCE PANEL";

  parts.push(eyebrow(panelTitle, ix, y + 30));
  // Collapse control (points left: the panel is on the right)
  parts.push(icon("chevron", x + w - 34, y + 21, { size: 15, colour: T.colour.textTertiary }));
  parts.push(rect(x + w - 74, y + 12, 30, 22, { rx: 6, fill: "none" }));
  parts.push(icon("expand", x + w - 62, y + 16, { size: 13, colour: T.colour.textTertiary }));

  if (mode === "empty") {
    return g({}, parts.concat(emptyPanelBody(x, y, w, h, iw, ix)));
  }
  if (mode === "country") {
    return g({}, parts.concat(countryPanelBody(x, y, w, h, iw, ix, country, events)));
  }
  if (mode === "multi") {
    return g({}, parts.concat(multiPanelBody(x, y, w, h, iw, ix, events)));
  }
  return g({}, parts.concat(eventPanelBody(x, y, w, h, iw, ix, ev, { expanded: w > 400 })));
}

/* --- Empty ---------------------------------------------------------- */
function emptyPanelBody(x, y, w, h, iw, ix) {
  const parts = [];
  const cy = y + 120;
  // Crosshair glyph, drawn from primitives
  parts.push(circle(ix + iw / 2, cy, 26, { fill: "none", stroke: T.colour.lineStrong, "stroke-width": 1.2 }));
  parts.push(circle(ix + iw / 2, cy, 3.2, { fill: T.colour.textTertiary }));
  parts.push(line(ix + iw / 2 - 34, cy, ix + iw / 2 - 8, cy, { stroke: T.colour.lineStrong, "stroke-width": 1 }));
  parts.push(line(ix + iw / 2 + 8, cy, ix + iw / 2 + 34, cy, { stroke: T.colour.lineStrong, "stroke-width": 1 }));
  parts.push(line(ix + iw / 2, cy - 34, ix + iw / 2, cy - 8, { stroke: T.colour.lineStrong, "stroke-width": 1 }));
  parts.push(line(ix + iw / 2, cy + 8, ix + iw / 2, cy + 34, { stroke: T.colour.lineStrong, "stroke-width": 1 }));

  parts.push(text("Nothing selected", ix + iw / 2, cy + 62, { size: 14, weight: 600, fill: T.colour.textPrimary, anchor: "middle" }));
  const lines = ["Select an event on the map or in the", "event list to open its intelligence.", "", "Select a country to see its assessed", "situation and recent activity."];
  lines.forEach((ln, i) =>
    parts.push(text(ln, ix + iw / 2, cy + 84 + i * 16, { size: 10.5, fill: T.colour.textTertiary, anchor: "middle" }))
  );

  parts.push(rect(ix, cy + 170, iw, 1, { fill: T.colour.line }));
  parts.push(eyebrow("HOW TO READ THIS WORKSPACE", ix, cy + 194, T.colour.textTertiary));
  const help = [
    ["dot", "Marker size is importance, colour is severity", T.colour.sevCritical],
    ["ring", "A hollow ring means one source only", T.colour.textSecondary],
    ["nodes", "Violet blocks are model interpretation", T.colour.stateAi],
    ["clock", "Timeline filters the window; drag the handles", T.colour.textSecondary],
  ];
  help.forEach(([kind, label, colour], i) => {
    const ly = cy + 218 + i * 26;
    if (kind === "dot") parts.push(circle(ix + 4, ly - 3.5, 4, { fill: colour }));
    else if (kind === "ring") parts.push(circle(ix + 4, ly - 3.5, 4, { fill: "none", stroke: colour, "stroke-width": 1.4 }));
    else parts.push(icon(kind, ix - 4, ly - 12, { size: 16, colour }));
    parts.push(text(label, ix + 18, ly, { size: 10, fill: T.colour.textSecondary }));
  });
  return parts;
}

/* --- Single event --------------------------------------------------- */
function eventPanelBody(x, y, w, h, iw, ix, ev, { expanded = false } = {}) {
  const parts = [];
  if (!ev) return parts;
  const colour = SEV_COLOUR(ev.sev);

  // The panel is a fixed-height column. Bands are measured rather than
  // guessed, and the optional blocks are admitted only if they still fit —
  // a design that silently clips its last section is worse than one that
  // shows less.
  const LIMIT = h - 50; // footer occupies the last 40px
  const BOTTOM_PAD = 12;
  const HELPER = 22; // height of one linked-event row

  // ---- Fixed head ----------------------------------------------------
  let cy = y + 44;
  parts.push(rect(ix, cy, iw, 3, { rx: 1.5, fill: colour }));
  cy += 28;
  parts.push(text(`${SEVERITY_LABEL(ev.sev).toUpperCase()} · SEVERITY ${ev.sev.toFixed(1)}`, ix, cy, { size: 9.5, weight: 700, ls: 1, fill: colour }));
  cy += 20;
  const titleLines = wrapText(ev.title, iw, { size: 15, weight: 600, ls: -0.2 }).slice(0, 2);
  titleLines.forEach((ln, i) => parts.push(text(ln, ix, cy + i * 19, { size: 15, weight: 600, ls: -0.2, fill: T.colour.textPrimary })));
  cy += titleLines.length * 19 + 2;
  parts.push(text(`${ev.place} · ${ev.country}`, ix, cy, { size: 10.5, fill: T.colour.textSecondary }));
  cy += 15;
  parts.push(text(`${ev.lat.toFixed(2)}°${ev.lat >= 0 ? "N" : "S"} ${Math.abs(ev.lon).toFixed(2)}°${ev.lon >= 0 ? "E" : "W"} · precision: ${ev.precision}`, {
    family: "IBM Plex Mono",
    size: 9,
    fill: T.colour.textTertiary,
  }));

  // ---- Evidence provenance ------------------------------------------
  cy += 16;
  const evd = EVIDENCE[ev.evidence] || EVIDENCE.reported;
  const evColour = ev.evidence === "corroborated" ? T.colour.stateOk : ev.evidence === "single" ? T.colour.stateWarn : T.colour.textSecondary;
  parts.push(rect(ix, cy, iw, 30, { rx: 7, fill: "rgba(87,224,174,0.05)", stroke: `${evColour}55`, "stroke-width": 1 }));
  parts.push(icon(evd.glyph, ix + 9, cy + 8, { size: 13, colour: evColour }));
  parts.push(text(evd.label, ix + 28, cy + 13, { size: 10, weight: 600, fill: evColour }));
  parts.push(text(evd.note, ix + 28, cy + 24, { size: 8.5, fill: T.colour.textTertiary }));

  // ---- Score strip (always) -----------------------------------------
  cy += 42;
  parts.push(rect(ix, cy, iw, 62, { rx: 9, fill: T.colour.raised, stroke: T.colour.line, "stroke-width": 1 }));
  const scores = [
    ["SEVERITY", ev.sev.toFixed(1), colour],
    ["IMPORTANCE", ev.imp.toFixed(1), T.colour.accent],
    ["CONFIDENCE", ev.conf.toFixed(2), T.colour.stateOk],
    ["PRIORITY", ev.sev >= 8.5 ? "P1" : ev.sev >= 6.5 ? "P2" : "P3", T.colour.stateWarn],
  ];
  const cellW = (iw - 24) / 4;
  scores.forEach(([label, value, c], i) => {
    const sx = ix + 12 + i * cellW;
    parts.push(text(label, sx, cy + 20, { size: 7.5, weight: 600, ls: 0.7, fill: T.colour.textTertiary }));
    parts.push(text(value, sx, cy + 42, { family: "IBM Plex Mono", size: 15, weight: 600, fill: c }));
    if (i < 3) parts.push(rect(sx + cellW - 6, cy + 14, 1, 34, { fill: T.colour.line }));
  });
  cy += 74;

  // ---- Scoring method (always) --------------------------------------
  parts.push(text("How this was scored", ix, cy, { size: 11, weight: 600, fill: T.colour.textSecondary }));
  parts.push(icon("chevron", ix + iw - 16, cy - 10, { size: 14, colour: T.colour.textTertiary }));
  cy += 16;
  parts.push(eyebrow("SEVERITY COMPONENTS", ix, cy, T.colour.textTertiary));
  [
    ["Physical magnitude", 9.4],
    ["Casualties", 8.8],
    ["Disruption", 9.1],
    ["Category baseline", 7.5],
  ].forEach(([label, value]) => {
    cy += 25;
    parts.push(text(label, ix, cy, { size: 10, fill: T.colour.textSecondary }));
    parts.push(text(value.toFixed(1), ix + iw, cy, { family: "IBM Plex Mono", size: 10, fill: T.colour.textPrimary, anchor: "end" }));
    parts.push(meter(ix, cy + 6, iw, value, 10, T.colour.sevHigh, { h: 3 }));
  });

  cy += 30;
  parts.push(eyebrow("CONFIDENCE INPUTS", ix, cy, T.colour.textTertiary));
  cy += 16;
  [
    `${ev.src} independent sources, 6 languages`,
    "1 official statement, geotagged imagery",
    "2 sources disagree on casualty count",
  ].forEach((ln, i) => parts.push(text(ln, ix, cy + i * 13, { size: 9.5, fill: T.colour.textTertiary })));

  // ---- Model assessment (always; it is the honest caveat) ------------
  cy += 46;
  parts.push(rect(ix, cy, iw, 46, { rx: 8, fill: "rgba(139,124,255,0.08)", stroke: "rgba(139,124,255,0.26)", "stroke-width": 1 }));
  parts.push(icon("nodes", ix + 11, cy + 14, { size: 15, colour: T.colour.stateAi }));
  parts.push(text("Model assessment", ix + 34, cy + 18, { size: 10, weight: 600, fill: "#C6BFFF" }));
  parts.push(text("Escalating · 3 linked events in 48h", ix + 34, cy + 32, { size: 9.5, fill: "#9C93C9" }));
  parts.push(text("Not verified evidence", ix + 34, cy + 43, { size: 8, fill: "#7E76A6" }));
  cy += 46;

  // ---- Optional blocks, admitted only when they fit ------------------
  const linked = [
    ["Ground operation, Khan Younis", 8.9, "6h"],
    ["Aid convoy halted at Rafah", 8.4, "11h"],
    ["Displacement order, north Gaza", 7.8, "19h"],
  ];

  // Actions sit above the footer and are never dropped.
  const actionsH = 40;
  const linkedBlockH = 10 + HELPER * 3;
  const roomForLinked = cy + actionsH + linkedBlockH <= LIMIT;

  if (expanded) {
    const trail = [
      { t: "Official statement", who: "Ministry of Health · 02:14Z", tier: "T1", ver: "Verified" },
      { t: "Wire report", who: "Reuters · 02:31Z", tier: "T1", ver: "Verified" },
      { t: "Geotagged imagery", who: "2 images · 02:40Z", tier: "T2", ver: "Corroborates" },
      { t: "Local stringer", who: "Gaza · 03:02Z", tier: "T3", ver: "Unverified" },
      { t: "Social video", who: "3 posts · 03:20Z", tier: "T4", ver: "Conflicting" },
    ];
    const trailH = 10 + 26 + trail.length * 30;
    if (cy + trailH + actionsH <= LIMIT) {
      cy += 14;
      parts.push(divider(ix, cy, iw));
      cy += 20;
      parts.push(eyebrow("EVIDENCE TRAIL", ix, cy, T.colour.textTertiary));
      cy += 10;
      trail.forEach((row, i) => {
        const ry = cy + 22 + i * 30;
        parts.push(rect(ix, ry - 12, iw, 26, { rx: 6, fill: i === 4 ? "rgba(245,208,107,0.06)" : "none" }));
        parts.push(text(row.t, ix + 8, ry, { size: 10, weight: 500, fill: T.colour.textSecondary }));
        parts.push(text(row.who, ix + 8, ry + 10, { size: 8.5, fill: T.colour.textTertiary }));
        parts.push(text(row.tier, ix + iw - 82, ry, { family: "IBM Plex Mono", size: 8.5, fill: row.tier === "T1" ? T.colour.stateOk : T.colour.textTertiary }));
        parts.push(text(row.ver, ix + iw - 8, ry, { size: 8.5, weight: 500, fill: row.ver === "Conflicting" ? T.colour.stateWarn : row.ver === "Unverified" ? T.colour.textTertiary : T.colour.stateOk, anchor: "end" }));
      });
      cy += 22 + trail.length * 30 + 4;
    }
  }

  // ---- Actions, pinned above the footer when space is tight ----------
  const actionsY = Math.min(cy + 12, LIMIT - actionsH);
  const btnW = (iw - 8) / 2;
  parts.push(button(expanded ? "Open investigation" : "Investigate", ix, actionsY, { w: btnW, variant: "primary", h: 32 }));
  parts.push(button("Add to report", ix + btnW + 8, actionsY, { w: btnW, variant: "secondary", h: 32 }));

  // ---- Linked events (only if they fit) ------------------------------
  const linkedBottom = actionsY + actionsH + 6 + 20 + HELPER * linked.length;
  if (roomForLinked && linkedBottom <= LIMIT) {
    let ly = actionsY + actionsH + 6;
    parts.push(divider(ix, ly, iw));
    ly += 20;
    parts.push(eyebrow("LINKED EVENTS", ix, ly, T.colour.textTertiary));
    linked.forEach(([title, sev, age]) => {
      ly += HELPER;
      parts.push(circle(ix + 3, ly - 3.5, 3.4, { fill: SEV_COLOUR(sev) }));
      parts.push(text(title, ix + 15, ly, { size: 10, fill: T.colour.textSecondary }));
      parts.push(text(age, ix + iw, ly, { family: "IBM Plex Mono", size: 9, fill: T.colour.textTertiary, anchor: "end" }));
    });
  }

  // ---- Footer --------------------------------------------------------
  parts.push(rect(x, y + h - 40, w, 40, { fill: "#070E17" }));
  parts.push(rect(x, y + h - 40, w, 1, { fill: T.colour.line }));
  parts.push(icon("clock", ix, y + h - 26, { size: 12, colour: T.colour.textTertiary }));
  parts.push(text("Event 02:14Z · Ingested 02:16Z · Updated 04:12Z", ix + 18, y + h - 20, { size: 8.5, fill: T.colour.textTertiary }));
  parts.push(text("Sample data · counts are stored events, not confirmed incidents", ix + 18, y + h - 8, { size: 8, fill: "#44586B" }));
  return parts;
}

/* --- Country -------------------------------------------------------- */
function countryPanelBody(x, y, w, h, iw, ix, country, events) {
  const parts = [];
  const c = country || { name: "Ukraine", iso: "UKR", score: 8.1, rank: 12, delta: 0.4 };
  let cy = y + 44;
  parts.push(rect(ix, cy, iw, 3, { rx: 1.5, fill: SEV_COLOUR(c.score * 10) }));
  cy += 26;
  parts.push(text(c.name, ix, cy, { size: 19, weight: 600, ls: -0.3, fill: T.colour.textPrimary }));
  cy += 17;
  parts.push(text(`${c.iso} · 1,284 events · 42 sources · window 7d`, ix, cy, { size: 10, fill: T.colour.textTertiary }));

  cy += 18;
  parts.push(rect(ix, cy, iw, 62, { rx: 9, fill: T.colour.raised, stroke: T.colour.line, "stroke-width": 1 }));
  [
    ["INSTABILITY", c.score.toFixed(1), SEV_COLOUR(c.score * 10)],
    ["RANK", `${c.rank}/177`, T.colour.textPrimary],
    ["7D TREND", `+${c.delta}`, T.colour.stateWarn],
    ["EVENTS", "1,284", T.colour.accent],
  ].forEach(([label, value, col], i) => {
    const sx = ix + 12 + i * ((iw - 24) / 4);
    parts.push(text(label, sx, cy + 20, { size: 7.5, weight: 600, ls: 0.7, fill: T.colour.textTertiary }));
    parts.push(text(value, sx, cy + 42, { family: "IBM Plex Mono", size: 14, weight: 600, fill: col }));
    if (i < 3) parts.push(rect(sx + (iw - 24) / 4 - 6, cy + 14, 1, 34, { fill: T.colour.line }));
  });

  cy += 78;
  parts.push(eyebrow("ASSESSED SITUATION", ix, cy, T.colour.textTertiary));
  parts.push(rect(ix, cy + 8, iw, 78, { rx: 8, fill: "rgba(139,124,255,0.07)", stroke: "rgba(139,124,255,0.24)", "stroke-width": 1 }));
  parts.push(icon("nodes", ix + 10, cy + 18, { size: 14, colour: T.colour.stateAi }));
  parts.push(text("Model assessment · not verified", ix + 32, cy + 22, { size: 9, weight: 600, fill: "#C6BFFF" }));
  wrapText("Energy infrastructure strikes are intensifying; repair capacity is degraded across three oblasts.", iw - 24, { size: 9.5 })
    .slice(0, 3)
    .forEach((ln, i) => parts.push(text(ln, ix + 12, cy + 40 + i * 13, { size: 9.5, fill: "#9C93C9" })));

  cy += 100;
  parts.push(eyebrow("SEVERITY MIX · 7D", ix, cy, T.colour.textTertiary));
  cy += 12;
  const mix = [
    ["Critical", 6, T.colour.sevCritical],
    ["High", 22, T.colour.sevHigh],
    ["Moderate", 51, T.colour.sevModerate],
    ["Low", 84, T.colour.sevLow],
    ["Unassessed", 9, T.colour.sevUnassessed],
  ];
  let bx = ix;
  const total = mix.reduce((a, m) => a + m[1], 0);
  mix.forEach(([label, value, col]) => {
    const bw = (value / total) * iw;
    parts.push(rect(bx, cy, Math.max(2, bw - 2), 8, { rx: 2, fill: col }));
    bx += bw;
  });
  cy += 20;
  mix.forEach(([label, value, col], i) => {
    const lx = ix + (i % 2) * (iw / 2);
    const ly = cy + Math.floor(i / 2) * 16;
    parts.push(circle(lx + 4, ly - 3.5, 3.4, { fill: col }));
    parts.push(text(`${label} ${value}`, lx + 14, ly, { size: 9.5, fill: T.colour.textSecondary }));
  });

  cy += 52;
  parts.push(divider(ix, cy, iw));
  cy += 22;
  parts.push(eyebrow("RECENT EVENTS IN COUNTRY", ix, cy, T.colour.textTertiary));
  (events || []).slice(0, 4).forEach((ev) => {
    cy += 38;
    parts.push(rect(ix, cy - 16, iw, 34, { rx: 6, fill: "rgba(66,201,255,0.04)" }));
    parts.push(rect(ix + 7, cy - 11, 3, 12, { rx: 1.5, fill: SEV_COLOUR(ev.sev) }));
    parts.push(text(ev.title.length > 34 ? `${ev.title.slice(0, 33)}…` : ev.title, ix + 16, cy - 9, { size: 10, weight: 500, fill: T.colour.textPrimary }));
    parts.push(text(`${SEVERITY_LABEL(ev.sev)} ${ev.sev.toFixed(1)} · ${ev.src} src · ${ev.age}`, ix + 16, cy + 3, { size: 8.5, fill: T.colour.textTertiary }));
  });

  cy += 52;
  parts.push(button("Country intelligence", ix, cy, { w: iw, variant: "primary", h: 32 }));

  parts.push(rect(x, y + h - 40, w, 40, { fill: "#070E17" }));
  parts.push(rect(x, y + h - 40, w, 1, { fill: T.colour.line }));
  parts.push(text("Assessed 04:10Z · next assessment 05:10Z", ix, y + h - 22, { size: 8.5, fill: T.colour.textTertiary }));
  parts.push(text("Sample data · assessment is model output", ix, y + h - 10, { size: 8, fill: "#44586B" }));
  return parts;
}

/* --- Multi-select --------------------------------------------------- */
function multiPanelBody(x, y, w, h, iw, ix, events) {
  const parts = [];
  const sel = (events || []).slice(0, 3);
  let cy = y + 44;
  parts.push(text(`${sel.length} events selected`, ix, cy, { size: 17, weight: 600, ls: -0.2, fill: T.colour.textPrimary }));
  cy += 16;
  parts.push(text("Compare severity, confidence and sources", ix, cy, { size: 10, fill: T.colour.textTertiary }));

  cy += 22;
  parts.push(rect(ix, cy, iw, 26, { rx: 6, fill: T.colour.raised }));
  parts.push(text("EVENT", ix + 10, cy + 17, { size: 7.5, weight: 600, ls: 0.7, fill: T.colour.textTertiary }));
  parts.push(text("SEV", ix + iw - 92, cy + 17, { size: 7.5, weight: 600, ls: 0.7, fill: T.colour.textTertiary }));
  parts.push(text("CONF", ix + iw - 54, cy + 17, { size: 7.5, weight: 600, ls: 0.7, fill: T.colour.textTertiary }));
  parts.push(text("SRC", ix + iw - 10, cy + 17, { size: 7.5, weight: 600, ls: 0.7, fill: T.colour.textTertiary, anchor: "end" }));

  sel.forEach((ev) => {
    cy += 44;
    parts.push(rect(ix, cy - 18, iw, 40, { rx: 7, fill: "#0C1826", stroke: T.colour.line, "stroke-width": 1 }));
    parts.push(rect(ix, cy - 18, 3, 40, { rx: 1.5, fill: SEV_COLOUR(ev.sev) }));
    parts.push(text(ev.title.length > 26 ? `${ev.title.slice(0, 25)}…` : ev.title, ix + 12, cy - 4, { size: 10, weight: 500, fill: T.colour.textPrimary }));
    parts.push(text(`${ev.country} · ${ev.cat}`, ix + 12, cy + 10, { size: 8.5, fill: T.colour.textTertiary }));
    parts.push(text(ev.sev.toFixed(1), ix + iw - 92, cy - 4, { family: "IBM Plex Mono", size: 11, weight: 600, fill: SEV_COLOUR(ev.sev) }));
    parts.push(text(`${Math.round(ev.conf * 100)}%`, ix + iw - 54, cy - 4, { family: "IBM Plex Mono", size: 10, fill: T.colour.textSecondary }));
    parts.push(text(String(ev.src), ix + iw - 10, cy - 4, { family: "IBM Plex Mono", size: 10, fill: T.colour.textSecondary, anchor: "end" }));
  });

  cy += 34;
  parts.push(divider(ix, cy, iw));
  cy += 22;
  parts.push(eyebrow("SHARED ATTRIBUTES", ix, cy, T.colour.textTertiary));
  cy += 8;
  [
    ["Same country", "Yes — all in Ukraine"],
    ["Same category", "No — 2 categories"],
    ["Time span", "3 hours"],
    ["Common sources", "Reuters, AP"],
  ].forEach(([k, v]) => {
    cy += 20;
    parts.push(text(k, ix, cy, { size: 10, fill: T.colour.textTertiary }));
    parts.push(text(v, ix + iw, cy, { size: 10, weight: 500, fill: T.colour.textSecondary, anchor: "end" }));
  });

  cy += 30;
  parts.push(rect(ix, cy, iw, 48, { rx: 8, fill: "rgba(139,124,255,0.07)", stroke: "rgba(139,124,255,0.24)", "stroke-width": 1 }));
  parts.push(icon("nodes", ix + 10, cy + 15, { size: 14, colour: T.colour.stateAi }));
  parts.push(text("Model assessment · not verified", ix + 32, cy + 19, { size: 9, weight: 600, fill: "#C6BFFF" }));
  parts.push(text("Likely one campaign against grid nodes.", ix + 12, cy + 36, { size: 9.5, fill: "#9C93C9" }));

  cy += 62;
  parts.push(button("Investigate selection", ix, cy, { w: iw, variant: "primary", h: 32 }));
  cy += 40;
  parts.push(button("Add all to report", ix, cy, { w: iw, variant: "secondary", h: 32 }));

  parts.push(rect(x, y + h - 40, w, 40, { fill: "#070E17" }));
  parts.push(rect(x, y + h - 40, w, 1, { fill: T.colour.line }));
  parts.push(text("Shift-click to add · Esc to clear", ix, y + h - 22, { size: 8.5, fill: T.colour.textTertiary }));
  parts.push(text("Sample data", ix, y + h - 10, { size: 8, fill: "#44586B" }));
  return parts;
}

/* ------------------------------------------------------------------ */
/* Filter bar, timeline, event list                                    */
/* ------------------------------------------------------------------ */

export function filterBar(x, y, w, { active = true, chips = [], results = "2,418 of 12,904", empty = false } = {}) {
  const parts = [];
  let chx = x;
  for (const c of chips) {
    const made = chip(c.label, chx, y, { value: c.value, removable: c.removable !== false, active: c.active });
    parts.push(made.node);
    chx += made.width + 8;
  }
  if (active) {
    parts.push(text("Clear all", chx + 4, y + 18, { size: 10.5, weight: 500, fill: T.colour.accent }));
  }
  parts.push(text(empty ? "0 of 12,904" : results, x + w, y + 18, {
    size: 10.5,
    fill: empty ? T.colour.stateWarn : T.colour.textTertiary,
    anchor: "end",
  }));
  return g({}, parts);
}

/**
 * Timeline. `range` is the selected window as a fraction of the full track, so
 * a filtered state visibly narrows the window instead of only changing label.
 */
export function timeline(x, y, w, h, { bars, range = [0, 1], label = "24h window", playing = false, focused = false } = {}) {
  const parts = [rect(x, y, w, h, { fill: "#070F1A" }), rect(x, y, w, 1, { fill: focused ? T.colour.accent : T.colour.line })];
  parts.push(icon("clock", x + 16, y + 18, { size: 16, colour: focused ? T.colour.accent : T.colour.textTertiary }));
  parts.push(text("Timeline", x + 40, y + 22, { size: 10.5, weight: 600, fill: T.colour.textSecondary }));
  parts.push(text(label, x + 40, y + 36, { family: "IBM Plex Mono", size: 9, fill: T.colour.textTertiary }));

  const trackX = x + 168;
  const trackW = w - 320;
  const maxBar = Math.max(...bars);
  const bw = trackW / bars.length;
  const [r0, r1] = range;
  bars.forEach((b, i) => {
    const bh = Math.max(2, (b / maxBar) * 24);
    const inRange = i / bars.length >= r0 && i / bars.length < r1;
    parts.push(rect(trackX + i * bw, y + 38 - bh, Math.max(1, bw - 1.2), bh, {
      rx: 1,
      fill: inRange ? T.colour.accent : "#22384C",
      opacity: inRange ? 0.85 : 1,
    }));
  });
  parts.push(rect(trackX, y + 39, trackW, 1, { fill: T.colour.lineStrong }));

  // Selection window handles — draggable affordance, not decoration
  const hx0 = trackX + trackW * r0;
  const hx1 = trackX + trackW * r1;
  parts.push(rect(hx0, y + 8, Math.max(2, hx1 - hx0), 31, { fill: T.colour.accent, opacity: 0.07 }));
  parts.push(rect(hx0 - 1.5, y + 8, 3, 31, { rx: 1.5, fill: T.colour.accent }));
  parts.push(rect(hx1 - 1.5, y + 8, 3, 31, { rx: 1.5, fill: T.colour.accent }));
  parts.push(rect(hx0 - 3, y + 5, 6, 6, { rx: 1.5, fill: T.colour.accent }));
  parts.push(rect(hx1 - 3, y + 5, 6, 6, { rx: 1.5, fill: T.colour.accent }));

  ["00:00", "06:00", "12:00", "18:00", "24:00"].forEach((t, i) => {
    const tx = trackX + (trackW / 4) * i;
    parts.push(text(t, tx, y + 56, { family: "IBM Plex Mono", size: 8.5, fill: "#4E6478", anchor: i === 0 ? "start" : i === 4 ? "end" : "middle" }));
  });

  // Play / pause
  parts.push(circle(x + w - 30, y + h / 2, 12, { fill: playing ? T.colour.textPrimary : T.colour.accent }));
  if (playing) {
    parts.push(rect(x + w - 34, y + h / 2 - 6, 3, 12, { fill: T.colour.textInverse }));
    parts.push(rect(x + w - 29, y + h / 2 - 6, 3, 12, { fill: T.colour.textInverse }));
  } else {
    parts.push(path(`M${x + w - 33} ${y + h / 2 - 6}l9 6-9 6Z`, { fill: T.colour.textInverse }));
  }
  return g({}, parts);
}

/**
 * Event list. `density` controls how much each row says; mobile drops columns
 * rather than shrinking them.
 */
export const eventColumns = (w) => ({
  sev: 0,
  event: 72,
  category: Math.round(w * 0.40),
  location: Math.round(w * 0.55),
  importance: Math.round(w * 0.72),
  conf: Math.round(w * 0.82),
  src: Math.round(w * 0.88),
  age: w - 26,
});

export function eventList(x, y, w, rows, { selectedIds = [], density = "full", empty = null } = {}) {
  const parts = [];
  if (empty) return g({}, empty);
  const rowH = density === "full" ? 30 : 26;
  const C = eventColumns(w);
  let ry = y;
  rows.forEach((row, i) => {
    const isSel = selectedIds.includes(row.id);
    if (isSel) parts.push(rect(x - 10, ry - 9, w + 20, rowH, { rx: 6, fill: "rgba(66,201,255,0.055)" }));
    const colour = SEV_COLOUR(row.sev);
    parts.push(rect(x, ry - 3, 3, 14, { rx: 1.5, fill: colour }));
    parts.push(text(row.sev.toFixed(1), x + 10, ry + 8, { family: "IBM Plex Mono", size: 11, weight: 500, fill: colour }));
    parts.push(text(row.title, x + 72, ry + 3, { size: 11.5, weight: 500, fill: T.colour.textPrimary }));
    const sub = row.evidence === "single" ? `${row.sub} · single source · unconfirmed` : `${row.sub} · developing`;
    parts.push(text(sub, x + 72, ry + 15, { size: 9, fill: row.evidence === "single" ? T.colour.stateWarn : T.colour.textTertiary }));
    if (density === "full") {
      parts.push(text(row.cat, x + C.category, ry + 8, { size: 10.5, fill: T.colour.textSecondary }));
      parts.push(icon("globe", x + C.location, ry - 3, { size: 12, colour: T.colour.textTertiary }));
      parts.push(text(`${row.place}, ${row.iso}`, x + C.location + 16, ry + 8, { size: 10.5, fill: T.colour.textSecondary }));
      const meterW = Math.round(w * 0.05);
      parts.push(meter(x + C.importance, ry + 3, meterW, row.imp, 10, T.colour.accent, { h: 4 }));
      parts.push(text(row.imp.toFixed(1), x + C.importance + meterW + 8, ry + 8, { family: "IBM Plex Mono", size: 9.5, fill: T.colour.textTertiary }));
      parts.push(text(`${Math.round(row.conf * 100)}%`, x + C.conf, ry + 8, { family: "IBM Plex Mono", size: 10, fill: row.conf >= 0.85 ? T.colour.stateOk : T.colour.textSecondary }));
      parts.push(text(String(row.src), x + C.src, ry + 8, { family: "IBM Plex Mono", size: 10, fill: T.colour.textSecondary }));
      parts.push(text(row.age, x + C.age, ry + 8, { family: "IBM Plex Mono", size: 9.5, fill: T.colour.textTertiary, anchor: "end" }));
    } else {
      parts.push(text(`${row.country} · ${row.age}`, x + w - 4, ry + 8, { size: 9.5, fill: T.colour.textTertiary, anchor: "end" }));
    }
    if (i < rows.length - 1) parts.push(rule(x, ry + 21, w, "#101F2E"));
    ry += rowH;
  });
  return g({}, parts);
}

/* ------------------------------------------------------------------ */
/* The workspace                                                       */
/* ------------------------------------------------------------------ */

/**
 * Compose a full workspace state.
 *
 * state: {
 *   id, title, subtitle, mapMode ("world" | "region" | "fullscreen"),
 *   viewport: {lon0, lat0, span} | null,
 *   events, clusters, selectedIds, panelMode, panelWidth, panelCollapsed,
 *   filters (chips), timelineRange, listState ("ok"|"empty"|"loading"|"error"),
 *   overlay (null|"filters"|"layers"|"loading"|"error"),
 *   drawerHeight, legendLayers, calloutFor, heat, showTable
 * }
 */
export function workspace(state) {
  const {
    w = WS_W,
    h = WS_H,
    title = "Global map",
    subtitle = "2,418 active events · 96 countries · window 24h",
    events = [],
    clusters = [],
    selectedIds = [],
    panelMode = "event",
    panelWidth = PANEL_W,
    panelCollapsed = false,
    panelEvent = null,
    panelCountry = null,
    filters = [],
    filtersActive = true,
    timelineRange = [0, 1],
    timelineLabel = "24h window",
    timelineFocused = false,
    listState = "ok",
    overlay = null,
    viewport = null,
    heat = {},
    layersOpen = false,
    legendVisible = true,
    calloutEvent = null,
    tableVisible = true,
    drawerHeight = DRAWER_H,
    fullscreen = false,
    actions = "default",
    banner = null,
  } = state;

  const parts = [];
  const railW = fullscreen ? 0 : RAIL;
  const headerH = fullscreen ? 0 : HEADER;
  const panelX = w - (panelCollapsed ? 48 : panelWidth);
  const contentX = railW;
  const contentW = panelX - railW;

  if (!fullscreen) parts.push(appShell(w, h, { activeId: "map" }));

  /* -- Header band -------------------------------------------------- */
  if (!fullscreen) {
    const fbY = headerH + 14;
    const titleStyle = { size: 19, weight: 600, ls: -0.3 };
    const titleW = textWidth(title, titleStyle);
    parts.push(eyebrow("GEOINT WORKSPACE", contentX + 20, fbY + 10));
    parts.push(text(title, contentX + 20, fbY + 36, { ...titleStyle, fill: T.colour.textPrimary }));
    parts.push(liveDot(contentX + 20 + titleW + 14, fbY + 31, T.colour.stateOk, "LIVE"));
    const subX = contentX + 20 + titleW + 92;
    parts.push(rect(subX - 16, fbY + 22, 1, 15, { fill: T.colour.line }));
    parts.push(text(subtitle, subX, fbY + 33, { size: 11, fill: T.colour.textTertiary }));

    let cx = contentW - 20;
    cx -= 80;
    parts.push(button("Refresh", contentX + cx, fbY + 17, { w: 80, variant: "secondary", h: 32 }));
    cx -= 148;
    parts.push(button("Open in Explorer", contentX + cx, fbY + 17, { w: 140, variant: "secondary", iconName: "external", h: 32 }));

    parts.push(filterBar(contentX + 20, fbY + 58, contentW - 40, { chips: filters, active: filtersActive }));
    parts.push(rule(contentX, headerH + FILTER_H + 8, contentW));
  }

  const mapY = fullscreen ? 0 : headerH + FILTER_H + 9;
  const bottomH = fullscreen ? 0 : (tableVisible ? drawerHeight + TIMELINE_H : TIMELINE_H);
  const mapH = h - mapY - bottomH;

  /* -- Map --------------------------------------------------------- */
  // Section children live in SECTION-LOCAL space (the frame supplies its own
  // origin), so the map box starts at (0, 0) here, not at contentX/mapY.
  const box = { x: 0, y: 0, w: contentW, h: mapH, ...(viewport || {}) };
  const mapChildren = [];
  mapChildren.push(worldCanvas(box, { heat, graticuleStep: viewport ? 10 : 20 }));

  if (state.heatLayer) mapChildren.push(heatLayer(events, box));

  // Only draw what is on screen. A zoomed viewport projects most of the world
  // far outside the frame, and off-canvas geometry makes the file slow to
  // render and the rasteriser's bounding box meaningless.
  const inView = (lon, lat, pad = 60) => {
    const [px, py] = project(lon, lat, box);
    return px >= box.x - pad && px <= box.x + box.w + pad && py >= box.y - pad && py <= box.y + box.h + pad;
  };

  for (const ev of events) {
    if (selectedIds.includes(ev.id)) continue;
    if (!inView(ev.lon, ev.lat)) continue;
    const m = marker(ev, box, { muted: filteredOut(ev, state) });
    mapChildren.push(m.node);
  }
  for (const cl of clusters) {
    if (!inView(cl.lon, cl.lat)) continue;
    mapChildren.push(clusterMarker(cl, box, { selected: selectedIds.includes(`cl-${cl.name}`) }));
  }

  for (const id of selectedIds) {
    const ev = events.find((e) => e.id === id);
    if (!ev) continue;
    const m = marker(ev, box, { selected: true });
    mapChildren.push(m.node);
    mapChildren.push(circle(m.x, m.y, m.r + 2, { fill: "none", stroke: "#FFFFFF", "stroke-width": 1.4, opacity: 0.85 }));
    if (calloutEvent && calloutEvent.id === id) mapChildren.push(callout(m.x, m.y, ev, { w: panelWidth > 400 ? 280 : 262 }));
  }

  // Floating chrome
  mapChildren.push(mapToolbar(16, 16, { fullscreen, layersOpen }));
  if (layersOpen) mapChildren.push(layerPanel(16, 60, 214));
  if (legendVisible) mapChildren.push(legend(contentW - 202, 16, { layersOpen }));
  mapChildren.push(scaleFurniture(contentW - 150, mapH - 40, 96, viewport ? viewport.span : 360, contentW));
  if (!fullscreen) {
    mapChildren.push(rect(contentW / 2 - 92, mapH - 30, 184, 20, { rx: 10, fill: "rgba(9,20,32,0.8)", stroke: T.colour.line, "stroke-width": 1 }));
    mapChildren.push(text("Scroll to read · Ctrl + scroll to zoom", contentW / 2, mapH - 16, { size: 9, fill: T.colour.textTertiary, anchor: "middle" }));
  }
  if (banner) mapChildren.push(bannerNode(0, 0, contentW, banner));

  parts.push(section("Map canvas", contentX, mapY, contentW, mapH, mapChildren));

  /* -- Timeline + list -------------------------------------------- */
  if (!fullscreen && tableVisible) {
    const tlY = mapY + mapH;
    parts.push(section("Timeline", contentX, tlY, contentW, TIMELINE_H, [timeline(0, 0, contentW, TIMELINE_H, {
      bars: TIMELINE_BARS,
      range: timelineRange,
      label: timelineLabel,
      focused: timelineFocused,
    })].flatMap((n) => n.children || [n])));

    const drY = tlY + TIMELINE_H;
    const drH = h - drY;
    const listChildren = [rect(0, 0, contentW, drH, { fill: T.colour.canvas }), rect(0, 0, contentW, 1, { fill: T.colour.line })];
    listChildren.push(rect(20, 12, 3, 16, { rx: 1.5, fill: T.colour.accent }));
    const count = listState === "empty" ? "0" : listState === "error" ? "—" : "2,418";
    listChildren.push(text(filtersActive ? "Events in this window" : "All events", 32, 25, { size: 12, weight: 600, fill: T.colour.textPrimary }));
    listChildren.push(text(count, 178, 25, { family: "IBM Plex Mono", size: 11, fill: listState === "empty" ? T.colour.stateWarn : T.colour.accent }));
    listChildren.push(text("sorted by priority", 232, 25, { size: 10, fill: T.colour.textTertiary }));
    listChildren.push(icon("chevron", contentW - 30, 14, { size: 16, colour: T.colour.textTertiary }));

    if (listState === "ok") {
      const C = eventColumns(contentW - 52);
      [
        ["SEVERITY", C.sev], ["EVENT", C.event], ["CATEGORY", C.category], ["LOCATION", C.location],
        ["IMPORTANCE", C.importance], ["CONF.", C.conf], ["SRC", C.src], ["AGE", C.age],
      ].forEach(([label, dx]) => {
        listChildren.push(text(label, 20 + dx, 50, {
          size: 8.5, weight: 600, ls: 0.9, fill: "#4E6478",
          anchor: label === "AGE" ? "end" : "start",
        }));
      });
      listChildren.push(rule(20, 58, contentW - 40));
      // Fit the rows to the drawer instead of clipping the last one. A row's
      // text baseline sits 8px below its top, so the block ends at
      // 72 + (rows-1)*rowH + 15.
      const ROW_H = 30;
      const fit = Math.max(0, Math.floor((drH - 72 - 15) / ROW_H) + 1);
      const visible = events.slice(0, fit);
      listChildren.push(eventList(20, 72, contentW - 52, visible, { selectedIds }));
      if (events.length > fit) {
        listChildren.push(text(
          `${(2418 - fit).toLocaleString("en-US")} more · scroll to load`,
          20,
          drH - 8,
          { size: 9, fill: "#4E6478" }
        ));
      }
    } else {
      listChildren.push(stateOverlay(20, 46, contentW - 56, drH - 60, listState, { compact: true }));
    }
    parts.push(section("Event list", contentX, drY, contentW, drH, listChildren));
  }

  /* -- Intelligence panel ----------------------------------------- */
  const panelChildren = [intelPanel(0, 0, panelCollapsed ? 48 : panelWidth, h - headerH, {
    mode: panelMode,
    ev: panelEvent,
    country: panelCountry,
    events,
    collapsed: panelCollapsed,
  })].flatMap((n) => n.children || []);
  parts.push(section("Intelligence panel", panelX, headerH, panelCollapsed ? 48 : panelWidth, h - headerH, panelChildren));

  /* -- Prototype hotspots ----------------------------------------- */
  if (state.hotspots) {
    const hs = section("Hotspots", contentX, headerH, w - contentX, h - headerH, state.hotspots);
    parts.push(hs);
  }

  /* -- Modal overlay ---------------------------------------------- */
  if (overlay === "filters") parts.push(filterSheet(w, h));
  if (overlay === "loading") parts.push(loadingOverlay(w, h));
  if (overlay === "error") parts.push(errorOverlay(w, h));

  return g({}, parts);
}

const filteredOut = (ev, state) => false;

/**
 * Standard prototype hotspots for a workspace state.
 *
 * Every interactive element in the prototype is backed by one of these, so
 * "it clicks" always means "this control does something" — never a decoration
 * that looks pressable and is not.
 */
export function wsHotspots({
  w = WS_W,
  h = WS_H,
  panelWidth = PANEL_W,
  panelCollapsed = false,
  contentX = 64,
  headerH = 56,
  listTop,
  rowHeight = 30,
  rows = 0,
  toDefault = null,
  toSelected = null,
  toCountry = null,
  toFullscreen = null,
  toFilters = null,
  toTimeline = null,
  toInvestigation = null,
  toEmpty = null,
  toLoading = null,
  toError = null,
  panelExpanded = false,
  toExpanded = null,
  toCollapsed = null,
  backFromOverlay = null,
}) {
  const panelX = w - (panelCollapsed ? 48 : panelWidth);
  const out = [];
  const add = (name, x, y, ww, hh, link, to) => out.push(hotspot(name, x - contentX, y - headerH, ww, hh, link, to));

  if (toDefault) add("Home · reset workspace", contentX + 20, headerH + 60, 120, 28, toDefault);
  if (toFullscreen) add("Map · fullscreen", contentX + 250, headerH + 125, 76, 30, toFullscreen);
  if (toFilters) add("Filters · open sheet", contentX + 20, headerH + 70, 420, 30, toFilters);
  if (toTimeline) add("Timeline · focus", contentX + 232, h - 300, 480, 52, toTimeline);
  if (toCountry) add("Map · select country", contentX + 560, headerH + 150, 140, 120, toCountry);
  if (toSelected) add("Map · select event marker", contentX + 380, headerH + 150, 120, 110, toSelected);
  if (toSelected) {
    for (let i = 0; i < rows; i += 1) {
      add(`Event list · row ${i + 1}`, contentX + 20, listTop + 62 + i * rowHeight - 10, 700, rowHeight - 2, toSelected);
    }
  }
  if (toCollapsed || panelCollapsed) add("Panel · collapse", panelX + (panelCollapsed ? 1 : 2), headerH + 12, 44, 28, toCollapsed);
  if (toExpanded) add("Panel · expand", panelX + (panelWidth > 400 ? 100 : 40), headerH + 12, 30, 28, toExpanded);
  if (toInvestigation) add("Panel · investigate", panelX + 20, headerH + 520, 150, 34, toInvestigation);
  if (toEmpty) add("Filters · result is empty", contentX + 700, headerH + 60, 90, 28, toEmpty);
  if (toLoading) add("Events · refresh", contentX + 940, headerH + 60, 80, 28, toLoading);
  if (toError) add("Events · simulate failure", contentX + 840, headerH + 60, 90, 28, toError);
  if (backFromOverlay) add("Overlay · dismiss", 0, 0, w, h, backFromOverlay);
  return out;
}

const TIMELINE_BARS = [6, 9, 5, 7, 12, 18, 26, 22, 16, 19, 24, 30, 28, 21, 17, 23, 31, 37, 29, 24, 18, 21, 27, 33, 25, 19, 14, 11, 9, 7, 6, 5];

/* ------------------------------------------------------------------ */
/* States: banner, empty, loading, error, filter sheet                 */
/* ------------------------------------------------------------------ */

function bannerNode(x, y, w, banner) {
  const kind = banner.kind || "info";
  const colour = kind === "warn" ? T.colour.stateWarn : kind === "danger" ? T.colour.stateDanger : T.colour.stateInfo;
  const parts = [
    rect(x + 16, y + 64, Math.min(w - 32, 620), 38, { rx: 8, fill: "rgba(9,20,32,0.97)", stroke: `${colour}66`, "stroke-width": 1 }),
    rect(x + 16, y + 64, 3, 38, { rx: 1.5, fill: colour }),
  ];
  parts.push(text(banner.title, x + 32, y + 80, { size: 10.5, weight: 600, fill: colour }));
  parts.push(text(banner.body, x + 32, y + 93, { size: 9.5, fill: T.colour.textTertiary }));
  if (banner.action) parts.push(text(banner.action, x + Math.min(w - 32, 620) - 16, y + 87, { size: 9.5, weight: 600, fill: T.colour.accent, anchor: "end" }));
  return g({}, parts);
}

/** Empty / loading / error body — the same three states everywhere. */
export function stateOverlay(x, y, w, h, kind, { title = null, body = null, action = null, compact = false } = {}) {
  const parts = [];
  const cy = y + h / 2;
  const cx = x + w / 2;

  if (kind === "loading") {
    // Skeleton rows: structure without pretending to have content.
    const rows = compact ? 3 : 6;
    for (let i = 0; i < rows; i += 1) {
      const ry = y + 8 + i * (compact ? 26 : 40);
      parts.push(rect(x, ry, w * 0.32, 8, { rx: 4, fill: "#16283A", opacity: 0.9 - i * 0.1 }));
      parts.push(rect(x + w * 0.36, ry, w * 0.44, 8, { rx: 4, fill: "#12202F", opacity: 0.9 - i * 0.1 }));
      parts.push(rect(x + w * 0.84, ry, w * 0.12, 8, { rx: 4, fill: "#12202F", opacity: 0.9 - i * 0.1 }));
    }
    if (!compact) {
      parts.push(rect(cx - 96, cy - 34, 192, 26, { rx: 6, fill: T.colour.canvas, opacity: 0.94 }));
      parts.push(text("Loading events…", cx, cy - 16, { size: 11, weight: 600, fill: T.colour.textSecondary, anchor: "middle" }));
      // Indeterminate bar
      parts.push(rect(cx - 80, cy + 2, 160, 2, { rx: 1, fill: T.colour.overlay }));
      parts.push(rect(cx - 80, cy + 2, 54, 2, { rx: 1, fill: T.colour.accent }));
    }
    return g({}, parts);
  }

  if (kind === "error") {
    const boxW = compact ? Math.min(w, 420) : 420;
    const bx = cx - boxW / 2;
    parts.push(rect(bx, cy - 84, boxW, 168, { rx: 12, fill: "#0B1420", stroke: "rgba(255,93,115,0.32)", "stroke-width": 1 }));
    parts.push(rect(bx, cy - 84, boxW, 3, { rx: 1.5, fill: T.colour.stateDanger }));
    parts.push(circle(cx, cy - 40, 16, { fill: "rgba(255,93,115,0.1)", stroke: "rgba(255,93,115,0.4)", "stroke-width": 1 }));
    parts.push(text("!", cx, cy - 34, { size: 16, weight: 700, fill: T.colour.stateDanger, anchor: "middle" }));
    parts.push(text(title || "Could not load events", cx, cy + 2, { size: 13, weight: 600, fill: T.colour.textPrimary, anchor: "middle" }));
    (body || ["The events service did not respond within 10s.", "Your filters are unchanged. Retrying will not lose them."]).forEach((ln, i) =>
      parts.push(text(ln, cx, cy + 22 + i * 15, { size: 10, fill: T.colour.textTertiary, anchor: "middle" }))
    );
    parts.push(button(action || "Retry", cx - 140, cy + 58, { w: 132, variant: "primary", h: 30 }));
    parts.push(button("Open system health", cx + 8, cy + 58, { w: 132, variant: "secondary", h: 30 }));
    return g({}, parts);
  }

  // Empty
  const boxW = compact ? Math.min(w, 460) : 460;
  const bx = cx - boxW / 2;
  parts.push(circle(cx, cy - 52, 22, { fill: "none", stroke: T.colour.lineStrong, "stroke-width": 1.2 }));
  parts.push(icon("search", cx - 8, cy - 60, { size: 16, colour: T.colour.textTertiary }));
  parts.push(text(title || "No events match these filters", cx, cy - 6, { size: 13, weight: 600, fill: T.colour.textPrimary, anchor: "middle" }));
  (body || ["4 filters are active across a 6h window.", "Widen the window or remove a filter to see results."]).forEach((ln, i) =>
    parts.push(text(ln, cx, cy + 14 + i * 15, { size: 10, fill: T.colour.textTertiary, anchor: "middle" }))
  );
  parts.push(button(action || "Clear all filters", cx - 70, cy + 44, { w: 140, variant: "secondary", h: 30 }));

  // Show what was searched — never a blank void. Compact layout keeps the
  // whole block inside the drawer it sits in.
  if (!compact) {
    parts.push(rect(bx, cy + 90, boxW, 34, { rx: 8, fill: T.colour.panel, stroke: T.colour.line, "stroke-width": 1 }));
    parts.push(icon("search", bx + 12, cy + 99, { size: 14, colour: T.colour.textTertiary }));
    parts.push(text("port attack  ·  severity 8.5+  ·  6h  ·  Maritime", bx + 32, cy + 111, { size: 10, fill: T.colour.textSecondary }));
  }
  return g({}, parts);
}

/** Filter drawer: the full filter set, reachable on any breakpoint. */
export function filterSheet(w, h, { x = null } = {}) {
  const sw = 520;
  const sx = x ?? w - sw - 120;
  const parts = [
    rect(0, 0, w, h, { fill: "#04101A", opacity: 0.55 }),
    rect(sx, 56, sw, h - 56, { fill: "#0A1421", stroke: T.colour.lineStrong, "stroke-width": 1 }),
  ];
  parts.push(rect(sx, 56, sw, 56, { fill: "#070F1A" }));
  parts.push(text("Filters", sx + 24, 90, { size: 15, weight: 600, fill: T.colour.textPrimary }));
  parts.push(text("5 active", sx + 88, 90, { size: 10, fill: T.colour.accent }));
  parts.push(icon("close", sx + sw - 36, 80, { size: 16, colour: T.colour.textTertiary }));

  const groups = [
    { title: "SEVERITY", kind: "range", rows: [["Critical 8.5+", true], ["High 6.5–8.4", true], ["Moderate 4.5–6.4", true], ["Low 2.5–4.4", false], ["Minimal < 2.5", false], ["Unassessed", false]] },
    { title: "WINDOW", kind: "seg", rows: [["1h", false], ["6h", true], ["24h", true], ["7d", false]] },
    { title: "EVIDENCE", kind: "check", rows: [["Corroborated", true], ["Reported", true], ["Single source", true], ["Model assessment", false]] },
    { title: "CATEGORY", kind: "check", rows: [["Armed conflict", true], ["Energy infra.", true], ["Humanitarian", true], ["Transport", false], ["Economic", false], ["Natural hazard", false]] },
  ];

  let y = 140;
  for (const grp of groups) {
    parts.push(text(grp.title, sx + 24, y, { size: 9.5, weight: 600, ls: 1.2, fill: T.colour.textTertiary }));
    y += 14;
    if (grp.kind === "seg") {
      const segW = (sw - 48 - 3 * 8) / 4;
      grp.rows.forEach(([label, on], i) => {
        const segX = sx + 24 + i * (segW + 8);
        parts.push(rect(segX, y, segW, 30, { rx: 6, fill: on ? T.colour.accentSoft : T.colour.panel, stroke: on ? T.colour.accent : T.colour.line, "stroke-width": 1 }));
        parts.push(text(label, segX + segW / 2, y + 20, { size: 11, weight: 600, fill: on ? T.colour.accent : T.colour.textSecondary, anchor: "middle" }));
      });
      y += 44;
      continue;
    }
    grp.rows.forEach(([label, on], i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const rx = sx + 24 + col * ((sw - 48) / 2);
      const ry = y + row * 26;
      const boxSize = 14;
      parts.push(rect(rx, ry, boxSize, boxSize, { rx: 3, fill: on ? T.colour.accent : "none", stroke: on ? T.colour.accent : T.colour.lineStrong, "stroke-width": 1.2 }));
      if (on) parts.push(path(`M${rx + 3.5} ${ry + 7}l3 3 4-6.5`, { fill: "none", stroke: T.colour.textInverse, "stroke-width": 1.6 }));
      parts.push(text(label, rx + 22, ry + 11, { size: 10.5, fill: on ? T.colour.textPrimary : T.colour.textSecondary }));
    });
    y += Math.ceil(grp.rows.length / 2) * 26 + 16;
  }

  parts.push(rect(sx, h - 60, sw, 60, { fill: "#070F1A" }));
  parts.push(rect(sx, h - 60, sw, 1, { fill: T.colour.line }));
  parts.push(text("2,418 events match", sx + 24, h - 26, { size: 10.5, fill: T.colour.textTertiary }));
  parts.push(button("Reset", sx + sw - 236, h - 44, { w: 96, variant: "secondary", h: 32 }));
  parts.push(button("Show 2,418", sx + sw - 128, h - 44, { w: 104, variant: "primary", h: 32 }));
  return g({}, parts);
}

/** Full-screen loading: skeleton chrome, never a blank frame. */
export function loadingOverlay(w, h) {
  const parts = [];
  parts.push(rect(0, 0, w, h, { fill: "#04101A", opacity: 0.66 }));
  parts.push(rect(w / 2 - 150, h / 2 - 62, 300, 124, { rx: 12, fill: "#0B1420", stroke: T.colour.lineStrong, "stroke-width": 1 }));
  parts.push(text("Loading the workspace", w / 2, h / 2 - 22, { size: 13, weight: 600, fill: T.colour.textPrimary, anchor: "middle" }));
  parts.push(text("Fetching events, sources and country scores", w / 2, h / 2 - 2, { size: 10, fill: T.colour.textTertiary, anchor: "middle" }));
  parts.push(rect(w / 2 - 120, h / 2 + 18, 240, 3, { rx: 1.5, fill: T.colour.overlay }));
  parts.push(rect(w / 2 - 120, h / 2 + 18, 86, 3, { rx: 1.5, fill: T.colour.accent }));
  parts.push(text("Step 2 of 4 · events", w / 2, h / 2 + 42, { size: 9, fill: T.colour.textTertiary, anchor: "middle" }));
  return g({}, parts);
}

export function errorOverlay(w, h) {
  const parts = [rect(0, 0, w, h, { fill: "#04101A", opacity: 0.5 })];
  parts.push(stateOverlay(w / 2 - 260, h / 2 - 120, 520, 240, "error", {
    title: "Could not load events",
    body: ["The events service returned 503 at 04:12Z.", "The map and your filters are unaffected."],
  }));
  return g({}, parts);
}

/* ------------------------------------------------------------------ */
/* Text wrapping with real font metrics                                */
/* ------------------------------------------------------------------ */

export function wrapText(content, maxW, style) {
  const words = String(content).split(" ");
  const lines = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (textWidth(candidate, style) > maxW && line) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}
