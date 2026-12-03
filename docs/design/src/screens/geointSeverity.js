/**
 * GEOINT severity — one palette, proven.
 *
 * This page exists because the map legend and the map markers disagree on
 * severity colour in the running application. The audit recorded it as a design
 * defect (C-01 / G-01) caused by application code; this page is the design's
 * answer: the single source of truth, drawn at every place severity appears, so
 * a reviewer can see that markers, legend, list, drawer and chart all resolve
 * from the same token.
 *
 * The severity bands are the APPLICATION'S OWN classification — Critical, High,
 * Moderate, Low, Minimal, Unassessed. Nothing here invents a new scale.
 */
import {
  C, APP, MONO,
  text, rect, rule, circle, path, g, textWidth,
} from "../appShell.js";
import { TOKENS as T } from "../theme.js";
import { contrast } from "../../scripts/check-contrast.mjs";

const W = 1640;
const PAD = 64;
const COL = W - PAD * 2;
const MAP_BG = "#071120";

/**
 * The six bands, with thresholds taken from backend/app/intelligence/severity.py
 * `LABELS`: (8.5 critical) (6.5 high) (4.5 moderate) (2.5 low) (0.0 minimal),
 * and `severity_label(None)` returning "unknown".
 *
 * These are the application's own cut-offs, not a design invention. An earlier
 * draft of this page used 7.0 / 5.0 / 3.0 — plausible round numbers that would
 * have relabelled thousands of events. The source wins.
 */
export const BANDS = [
  { key: "critical", label: "Critical", range: "8.5 - 10", token: C.sevCritical, threshold: ">= 8.5" },
  { key: "high", label: "High", range: "6.5 - 8.4", token: C.sevHigh, threshold: ">= 6.5" },
  { key: "moderate", label: "Moderate", range: "4.5 - 6.4", token: C.sevModerate, threshold: ">= 4.5" },
  { key: "low", label: "Low", range: "2.5 - 4.4", token: C.sevLow, threshold: ">= 2.5" },
  { key: "minimal", label: "Minimal", range: "0 - 2.4", token: C.sevMinimal, threshold: ">= 0.0" },
  { key: "unassessed", label: "Unassessed", range: "no score", token: C.sevUnassessed, threshold: "null" },
];

/**
 * The application's current values, measured against this palette.
 * Recorded here so the handoff names the exact drift rather than describing it.
 */
export const APP_DRIFT = [
  { band: "Critical", token: "#FF5D73", app: "#ff5d7a", reads: "MapView.jsx:974" },
  { band: "High", token: "#FF9F45", app: "#ff9f43", reads: "MapView.jsx:974" },
  { band: "Moderate", token: "#F5D06B", app: "#ffd166", reads: "MapView.jsx:974" },
  { band: "Low", token: "#4CC9F0", app: "#36b8ff", reads: "MapView.jsx:974" },
  { band: "Minimal", token: "#7C8FA3", app: "#7d93a8", reads: "MapView.jsx:974" },
  { band: "Unassessed", token: "#6A8199", app: "#4b5f73", reads: "MapView.jsx:974" },
];

/** Marker shapes: colour is never the only cue. */
function markerFor(band, x, y, { size = 6, hollow = false, ring = false } = {}) {
  const out = [];
  if (ring) {
    out.push(circle(x, y, size + 5, { fill: "none", stroke: band.token, "stroke-width": 1, opacity: 0.55 }));
  }
  if (hollow) {
    out.push(circle(x, y, size, { fill: "none", stroke: band.token, "stroke-width": 2 }));
  } else {
    out.push(circle(x, y, size, { fill: band.token }));
  }
  return out;
}

export function geointSeverityPage() {
  const parts = [];
  let y = 96;

  parts.push(text("02b · GEOINT Severity System", PAD, y, { size: 30, weight: 600, ls: -0.4, fill: C.textPrimary }));
  parts.push(text("One palette, resolved from one token source, shown at every place severity appears on the map. The bands are the application's own.",
    PAD, y + 28, { size: 12.5, fill: C.textSecondary }));
  parts.push(rect(PAD, y + 46, 96, 3, { rx: 1.5, fill: C.accent }));
  y += 96;

  /* ---------------- 1. The six bands ---------------- */
  parts.push(text("1 · THE SIX BANDS", PAD, y, { size: 9, weight: 600, ls: 1.4, fill: C.textSecondary }));
  parts.push(text("Each band has a colour, a name, a numeric range, and a distinct shape. Remove any one of those and the others still carry the meaning.",
    PAD, y + 16, { size: 10.5, fill: C.textTertiary }));
  y += 48;

  BANDS.forEach((band, i) => {
    const x = PAD + i * ((COL) / 6);
    const cw = COL / 6 - 12;
    parts.push(rect(x, y, cw, 150, { rx: 10, fill: C.panel, stroke: C.line, "stroke-width": 1 }));
    // Large marker, drawn the way it appears on the map.
    const hollow = band.key === "unassessed";
    parts.push(...markerFor(band, x + cw / 2, y + 42, { size: 13, hollow }));
    parts.push(text(band.label, x + cw / 2, y + 78, { size: 11.5, weight: 600, fill: C.textPrimary, anchor: "middle" }));
    parts.push(text(band.range, x + cw / 2, y + 96, { family: MONO, size: 9, fill: C.textTertiary, anchor: "middle" }));
    parts.push(text(band.token.toUpperCase(), x + cw / 2, y + 114, { family: MONO, size: 8.5, fill: C.textTertiary, anchor: "middle" }));
    const ratio = contrast(band.token, MAP_BG);
    parts.push(text(`${ratio.toFixed(2)}:1 on map`, x + cw / 2, y + 132, {
      family: MONO, size: 8.5, fill: ratio >= 3 ? C.stateOk : C.stateDanger, anchor: "middle",
    }));
  });
  y += 176;

  parts.push(rect(PAD, y, COL, 58, { rx: 8, fill: "rgba(139,124,255,0.06)", stroke: "rgba(139,124,255,0.30)", "stroke-width": 1 }));
  parts.push(text("SHAPE CARRIES MEANING TOO", PAD + 16, y + 22, { size: 8.5, weight: 700, ls: 1, fill: C.stateAi }));
  parts.push(text("Filled = scored. Hollow ring = Unassessed (no severity reported, which is not the same as low). Outer halo = importance 7+. Size = importance.",
    PAD + 16, y + 42, { size: 10, fill: C.textSecondary }));
  y += 84;

  /* ---------------- 2. The same token, five places ---------------- */
  parts.push(text("2 · ONE TOKEN, FIVE SURFACES", PAD, y, { size: 9, weight: 600, ls: 1.4, fill: C.textSecondary }));
  parts.push(text("A reviewer should be able to trace a single hex from the marker to the legend. Here is that trace, on one frame.",
    PAD, y + 16, { size: 10.5, fill: C.textTertiary }));
  y += 48;

  const mapW = 860;
  const mapH = 330;

  // --- map ---
  parts.push(rect(PAD, y, mapW, mapH, { rx: 10, fill: MAP_BG, stroke: C.line, "stroke-width": 1 }));
  for (let i = 1; i < 7; i += 1) parts.push(rect(PAD, y + i * (mapH / 7), mapW, 1, { fill: "rgba(36,64,90,0.28)" }));
  for (let i = 1; i < 11; i += 1) parts.push(rect(PAD + i * (mapW / 11), y, 1, mapH, { fill: "rgba(36,64,90,0.28)" }));

  // One marker per band, labelled with its band so the mapping is checkable.
  const spots = [
    [0.16, 0.30, 0], [0.34, 0.55, 1], [0.52, 0.28, 2],
    [0.66, 0.62, 3], [0.80, 0.34, 4], [0.44, 0.80, 5],
  ];
  spots.forEach(([fx, fy, bi]) => {
    const band = BANDS[bi];
    const mx = PAD + mapW * fx;
    const my = y + mapH * fy;
    parts.push(...markerFor(band, mx, my, { size: 7, hollow: band.key === "unassessed" }));
    // Hairline to its label, so nothing is guessed.
    parts.push(path(`M ${mx + 10} ${my - 4} L ${mx + 26} ${my - 14}`, { stroke: C.lineStrong, "stroke-width": 0.8, fill: "none" }));
    parts.push(text(band.label, mx + 29, my - 12, { size: 8, fill: C.textSecondary }));
  });

  // In-map legend: the same tokens, in the same order.
  parts.push(rect(PAD + 14, y + mapH - 148, 176, 134, { rx: 8, fill: "rgba(9,20,32,0.95)", stroke: C.lineStrong, "stroke-width": 1 }));
  parts.push(text("SEVERITY", PAD + 28, y + mapH - 128, { size: 7.5, weight: 600, ls: 0.9, fill: C.textTertiary }));
  BANDS.slice(0, 5).forEach((band, i) => {
    parts.push(circle(PAD + 34, y + mapH - 108 + i * 19, 4.5, { fill: band.token }));
    parts.push(text(band.label, PAD + 46, y + mapH - 104 + i * 19, { size: 9, fill: C.textSecondary }));
  });
  parts.push(circle(PAD + 34, y + mapH - 22, 4.5, { fill: "none", stroke: C.sevUnassessed, "stroke-width": 1.4 }));
  parts.push(text("Unassessed", PAD + 46, y + mapH - 18, { size: 9, fill: C.textTertiary }));

  // --- annotations, right ---
  const ax = PAD + mapW + 28;
  const aw = COL - mapW - 28;
  parts.push(text("TRACE THIS", ax, y + 10, { size: 8.5, weight: 600, ls: 1, fill: C.textTertiary }));
  [
    ["Marker fill", "color/map-severity-<band>", C.sevCritical],
    ["In-map legend dot", "same token, no copy", C.sevCritical],
    ["Event list dot", "same token", C.sevCritical],
    ["Drawer severity bar", "same token", C.sevCritical],
    ["Chart series colour", "chart/series-<n> maps to the same primitive", C.accent],
  ].forEach(([what, how, dot], i) => {
    const ry = y + 34 + i * 40;
    parts.push(circle(ax + 4, ry + 4, 3.5, { fill: dot }));
    parts.push(text(what, ax + 16, ry + 7, { size: 10, fill: C.textSecondary }));
    parts.push(text(how, ax + 16, ry + 22, { family: MONO, size: 8.5, fill: C.textTertiary }));
  });
  parts.push(rule(ax, y + 240, aw, C.line));
  parts.push(text("No surface keeps its own hex. Every one binds the token, so a change lands everywhere at once.",
    ax, y + 262, { size: 9.5, fill: C.textTertiary }));
  y += mapH + 44;

  /* ---------------- 3. Not colour alone ---------------- */
  parts.push(text("3 · WHY COLOUR IS NEVER ALONE", PAD, y, { size: 9, weight: 600, ls: 1.4, fill: C.textSecondary }));
  parts.push(text("The same six events, with colour removed. Every band is still identifiable — that is the test.",
    PAD, y + 16, { size: 10.5, fill: C.textTertiary }));
  y += 48;

  // A simulated greyscale row: same markers drawn in a single neutral.
  const monoRow = y;
  parts.push(rect(PAD, monoRow, COL, 96, { rx: 10, fill: C.panel, stroke: C.line, "stroke-width": 1 }));
  parts.push(text("GREYSCALE", PAD + 16, monoRow + 22, { size: 8, weight: 600, ls: 1, fill: C.textTertiary }));
  BANDS.forEach((band, i) => {
    const bx = PAD + 40 + i * 150;
    const by = monoRow + 52;
    if (band.key === "unassessed") {
      parts.push(circle(bx, by, 7, { fill: "none", stroke: C.textSecondary, "stroke-width": 2 }));
    } else {
      parts.push(circle(bx, by, 7, { fill: C.textSecondary }));
    }
    // The label is what actually carries the meaning, at every size.
    parts.push(text(band.label, bx + 16, by + 4, { size: 10, fill: C.textPrimary }));
  });
  y += 120;

  const a11y = [
    ["Legend text", "Band name spelled out next to every dot. A colour-blind reviewer reads the word."],
    ["Marker shape", "Unassessed is hollow, so 'no score' is never mistaken for 'low score' in greyscale."],
    ["List rows", "Severity column shows the band word and the numeric score, not a bare dot."],
    ["Drawer", "Severity bar plus the words 'CRITICAL  SEVERITY 9.1'."],
    ["Chart", "Series are labelled directly, and the caption states what the height means."],
  ];
  a11y.forEach(([where, how], i) => {
    const ry = y + i * 26;
    parts.push(circle(PAD + 4, ry - 3, 2.5, { fill: C.stateOk }));
    parts.push(text(where, PAD + 16, ry, { size: 10, weight: 600, fill: C.textSecondary }));
    parts.push(text(how, PAD + 150, ry, { size: 10, fill: C.textTertiary }));
  });
  y += a11y.length * 26 + 40;

  /* ---------------- 4. The application drift ---------------- */
  parts.push(text("4 · APPLICATION DRIFT — HANDOFF, NOT FIXED HERE", PAD, y, { size: 9, weight: 600, ls: 1.4, fill: C.stateWarn }));
  parts.push(text("Measured from the running application's source. This is the defect the design cannot fix from inside Figma.",
    PAD, y + 16, { size: 10.5, fill: C.textTertiary }));
  y += 48;

  const cols = [PAD, PAD + 150, PAD + 280, PAD + 400, PAD + 640, PAD + 900];
  ["BAND", "TOKEN (CORRECT)", "APP TODAY", "READS", "DELTA", "VERDICT"].forEach((h, i) => {
    parts.push(text(h, cols[i], y, { size: 8, weight: 600, ls: 0.8, fill: C.textTertiary }));
  });
  y += 18;

  APP_DRIFT.forEach((d, i) => {
    const ry = y + i * 32;
    if (i % 2 === 0) parts.push(rect(PAD - 8, ry - 10, COL + 16, 28, { rx: 4, fill: "rgba(255,255,255,0.02)" }));
    const tokenR = contrast(d.token, MAP_BG);
    const appR = contrast(d.app, MAP_BG);
    // Anything visually further than a rounding step is a real drift.
    const delta = Math.max(
      Math.abs(parseInt(d.token.slice(1, 3), 16) - parseInt(d.app.slice(1, 3), 16)),
      Math.abs(parseInt(d.token.slice(3, 5), 16) - parseInt(d.app.slice(3, 5), 16)),
      Math.abs(parseInt(d.token.slice(5, 7), 16) - parseInt(d.app.slice(5, 7), 16)),
    );
    const failsA11y = appR < 3;
    const verdict = failsA11y ? "FAILS 3:1 on map" : delta > 6 ? "visible drift" : "rounding only";

    parts.push(text(d.band, cols[0], ry, { size: 10, fill: C.textPrimary }));
    parts.push(rect(cols[1] - 10, ry - 8, 12, 12, { rx: 2, fill: d.token }));
    parts.push(text(d.token.toUpperCase(), cols[1] + 8, ry, { family: MONO, size: 9, fill: C.textSecondary }));
    parts.push(rect(cols[2] - 10, ry - 8, 12, 12, { rx: 2, fill: d.app }));
    parts.push(text(d.app.toUpperCase(), cols[2] + 8, ry, { family: MONO, size: 9, fill: C.textSecondary }));
    parts.push(text(d.reads, cols[3], ry, { family: MONO, size: 8.5, fill: C.textTertiary }));
    parts.push(text(`max ${delta}`, cols[4], ry, { family: MONO, size: 9, fill: delta > 6 ? C.stateWarn : C.textTertiary }));
    parts.push(text(verdict, cols[5], ry, {
      size: 9, weight: failsA11y ? 600 : 400,
      fill: failsA11y ? C.stateDanger : delta > 6 ? C.stateWarn : C.textTertiary,
    }));
  });
  y += APP_DRIFT.length * 32 + 20;

  parts.push(rect(PAD, y, COL, 76, { rx: 8, fill: "rgba(255,93,115,0.06)", stroke: "rgba(255,93,115,0.32)", "stroke-width": 1 }));
  parts.push(text("UNASSESSED IS THE ONE THAT MATTERS", PAD + 16, y + 24, { size: 8.5, weight: 700, ls: 1, fill: C.stateDanger }));
  parts.push(text("The app paints unassessed markers #4b5f73 — 2.87:1 on the map canvas, below the 3:1 WCAG requires for a graphical object.",
    PAD + 16, y + 44, { size: 10, fill: C.textSecondary }));
  parts.push(text("An analyst working a dark screen can lose those markers entirely, and they are the events nobody has scored yet.",
    PAD + 16, y + 60, { size: 10, fill: C.textSecondary }));
  y += 100;

  /* ---------------- 5. Which files ---------------- */
  parts.push(text("5 · A SECOND DRIFT: THE WORD ITSELF", PAD, y, { size: 9, weight: 600, ls: 1.4, fill: C.textSecondary }));
  y += 24;
  parts.push(rect(PAD, y, COL, 62, { rx: 8, fill: "rgba(245,208,107,0.05)", stroke: "rgba(245,208,107,0.30)", "stroke-width": 1 }));
  parts.push(text("The API returns severity_label = \"unknown\" for an event with no score (backend/app/intelligence/severity.py:99).",
    PAD + 16, y + 24, { size: 10, fill: C.textSecondary }));
  parts.push(text("The interface calls that same state \"Unassessed\" and explains why: 'not low, no severity recorded'. One concept, two words.",
    PAD + 16, y + 42, { size: 10, fill: C.textSecondary }));
  parts.push(text("The design keeps \"Unassessed\". The handoff asks the API to align its label, or the UI to map it explicitly — not both silently.",
    PAD + 16, y + 58, { size: 9.5, fill: C.textTertiary }));
  y += 90;

  parts.push(text("6 · EVERY FILE THAT CARRIES A SEVERITY HEX", PAD, y, { size: 9, weight: 600, ls: 1.4, fill: C.textSecondary }));
  y += 26;
  [
    ["frontend/src/components/globe/MapView.jsx", "974", "Map legend — six hardcoded hex"],
    ["frontend/src/components/globe/useWeatherPoints.jsx", "5-8", "Weather layer severity ramp"],
    ["frontend/src/components/weather/CountryMiniMap.jsx", "30-34", "Country mini-map severity"],
    ["frontend/src/styles/dashboard/country.css", "227", "--stat-accent: #ff5d7a"],
    ["frontend/src/services/palette.jsx", "-", "Correct: matches the token set"],
    ["frontend/src/styles/tokens.css", "-", "Correct: generated from theme.js"],
  ].forEach(([file, line, note], i) => {
    const ry = y + i * 24;
    parts.push(text(file, PAD, ry, { family: MONO, size: 9, fill: note.startsWith("Correct") ? C.textSecondary : C.stateWarn }));
    parts.push(text(line, PAD + 420, ry, { family: MONO, size: 9, fill: C.textTertiary }));
    parts.push(text(note, PAD + 500, ry, { size: 9, fill: C.textTertiary }));
  });
  y += 6 * 24 + 40;

  parts.push(text("Design files are not the fix. The fix is one shared palette module imported by all four call sites — a development task, documented in DESIGN_TO_DEVELOPMENT_HANDOFF.md.",
    PAD, y, { size: 9.5, fill: C.textTertiary }));
  y += 60;

  return g({ name: "GEOINT severity page" }, parts);
}
