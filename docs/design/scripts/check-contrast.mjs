/**
 * WCAG 2.2 AA checking for the design's colour pairs.
 *
 * This exists because "accessible contrast" is a claim that must be measured,
 * not asserted. Every foreground/background pair the design actually uses is
 * listed below with the minimum ratio it has to clear:
 *
 *   normal text     4.5:1   (WCAG 1.4.3 AA)
 *   large text      3.0:1   (>= 24px, or >= 18.66px bold)
 *   UI components   3.0:1   (WCAG 1.4.11 non-text contrast: borders, icons,
 *                            focus rings, chart strokes)
 *
 * Run: node scripts/check-contrast.mjs
 */
import { TOKENS as T, LIGHT as L } from "../src/theme.js";

const C = T.colour;

/* ------------------------------------------------------------------ */
/* WCAG relative luminance                                             */
/* ------------------------------------------------------------------ */

function channel(v) {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function parse(hex) {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
}

export function luminance(hex) {
  const [r, g, b] = parse(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrast(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Composite a translucent fill over an opaque backdrop, so "rgba(0,0,0,.45)
 * over panel" is measured as the colour a user actually sees.
 */
export function over(hex, alpha, backdrop) {
  const f = parse(hex);
  const b = parse(backdrop);
  const mix = f.map((v, i) => Math.round(v * alpha + b[i] * (1 - alpha)));
  return `#${mix.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/* ------------------------------------------------------------------ */
/* The pairs the design actually ships                                 */
/* ------------------------------------------------------------------ */

const PAIRS = [
  // --- text on the four surfaces ---
  ["textPrimary on canvas", C.textPrimary, C.canvas, 4.5],
  ["textPrimary on panel", C.textPrimary, C.panel, 4.5],
  ["textPrimary on raised", C.textPrimary, C.raised, 4.5],
  ["textPrimary on overlay", C.textPrimary, C.overlay, 4.5],
  ["textSecondary on canvas", C.textSecondary, C.canvas, 4.5],
  ["textSecondary on panel", C.textSecondary, C.panel, 4.5],
  ["textSecondary on raised", C.textSecondary, C.raised, 4.5],
  ["textSecondary on overlay", C.textSecondary, C.overlay, 4.5],
  ["textTertiary on canvas", C.textTertiary, C.canvas, 4.5],
  ["textTertiary on panel", C.textTertiary, C.panel, 4.5],
  ["textTertiary on raised", C.textTertiary, C.raised, 4.5],
  ["textInverse on accent", C.textInverse, C.accent, 4.5],

  // --- interactive chrome (non-text UI: 3:1) ---
  ["accent on canvas (link/icon)", C.accent, C.canvas, 3],
  ["accent on panel (link/icon)", C.accent, C.panel, 3],
  ["accent on raised", C.accent, C.raised, 3],
  ["focus ring vs canvas", C.focus, C.canvas, 3],
  ["focus ring vs panel", C.focus, C.panel, 3],
  ["lineStrong border vs panel", C.lineStrong, C.panel, 3],
  ["lineStrong border vs canvas", C.lineStrong, C.canvas, 3],

  // --- severity: used for text AND for map/label UI ---
  ["sevCritical text on panel", C.sevCritical, C.panel, 4.5],
  ["sevHigh text on panel", C.sevHigh, C.panel, 4.5],
  ["sevModerate text on panel", C.sevModerate, C.panel, 4.5],
  ["sevLow text on panel", C.sevLow, C.panel, 4.5],
  ["sevMinimal text on panel", C.sevMinimal, C.panel, 4.5],
  ["sevUnassessed text on panel", C.sevUnassessed, C.panel, 4.5],

  // --- severity as map marks / chart strokes (3:1 against the map surface) ---
  ["sevCritical mark on map", C.sevCritical, "#071120", 3],
  ["sevHigh mark on map", C.sevHigh, "#071120", 3],
  ["sevModerate mark on map", C.sevModerate, "#071120", 3],
  ["sevLow mark on map", C.sevLow, "#071120", 3],
  ["sevMinimal mark on map", C.sevMinimal, "#071120", 3],
  ["sevUnassessed mark on map", C.sevUnassessed, "#071120", 3],

  // --- process state ---
  ["stateOk on panel", C.stateOk, C.panel, 4.5],
  ["stateWarn on panel", C.stateWarn, C.panel, 4.5],
  ["stateDanger on panel", C.stateDanger, C.panel, 4.5],
  ["stateInfo on panel", C.stateInfo, C.panel, 4.5],
  ["stateAi on panel", C.stateAi, C.panel, 4.5],
  ["stateAi on canvas", C.stateAi, C.canvas, 4.5],
];

/* Light theme: same semantics, its own thresholds. A light theme that has
   never been measured would be the usual "looks fine on my monitor" trap. */
const LIGHT_PAIRS = [
  ["L textPrimary on canvas", L.textPrimary, L.canvas, 4.5],
  ["L textPrimary on panel", L.textPrimary, L.panel, 4.5],
  ["L textPrimary on raised", L.textPrimary, L.raised, 4.5],
  ["L textSecondary on canvas", L.textSecondary, L.canvas, 4.5],
  ["L textSecondary on panel", L.textSecondary, L.panel, 4.5],
  ["L textSecondary on raised", L.textSecondary, L.raised, 4.5],
  ["L textTertiary on canvas", L.textTertiary, L.canvas, 4.5],
  ["L textTertiary on panel", L.textTertiary, L.panel, 4.5],
  ["L textTertiary on raised", L.textTertiary, L.raised, 4.5],
  ["L textInverse on accent", L.textInverse, L.accent, 4.5],
  ["L accent on panel", L.accent, L.panel, 3],
  ["L accent on canvas", L.accent, L.canvas, 3],
  ["L focus ring vs panel", L.focus, L.panel, 3],
  ["L lineStrong border vs panel", L.lineStrong, L.panel, 3],
  ["L sevCritical text on panel", L.sevCritical, L.panel, 4.5],
  ["L sevHigh text on panel", L.sevHigh, L.panel, 4.5],
  ["L sevModerate text on panel", L.sevModerate, L.panel, 4.5],
  ["L sevLow text on panel", L.sevLow, L.panel, 4.5],
  ["L sevMinimal text on panel", L.sevMinimal, L.panel, 4.5],
  ["L sevUnassessed text on panel", L.sevUnassessed, L.panel, 4.5],
  ["L sevCritical mark on light map", L.sevCritical, "#E9EFF5", 3],
  ["L sevHigh mark on light map", L.sevHigh, "#E9EFF5", 3],
  ["L sevModerate mark on light map", L.sevModerate, "#E9EFF5", 3],
  ["L sevLow mark on light map", L.sevLow, "#E9EFF5", 3],
  ["L stateOk on panel", L.stateOk, L.panel, 4.5],
  ["L stateWarn on panel", L.stateWarn, L.panel, 4.5],
  ["L stateDanger on panel", L.stateDanger, L.panel, 4.5],
  ["L stateAi on panel", L.stateAi, L.panel, 4.5],
];

/* Pairs that are known to fail and are deliberately NOT used for text.
   Listing them keeps the exemption visible instead of silently dropped. */
const DOCUMENTED_LIMITATIONS = [
  ["lineSoft used as a border", "Decorative panel rules only. 2.23:1 is below 1.4.11, so it must never be the only boundary of an interactive control."],
  ["severity hue as the only cue", "Never done: every band is spelled out next to its mark, and single-source events use a hollow ring, so meaning survives without colour."],
];

/* ------------------------------------------------------------------ */
/* Report                                                             */
/* ------------------------------------------------------------------ */

const results = [...PAIRS, ...LIGHT_PAIRS].map(([name, fg, bg, min]) => {
  const ratio = contrast(fg, bg);
  return { name, fg, bg, min, ratio, pass: ratio >= min };
});

export function describe(ratio) {
  return `${ratio.toFixed(2)}:1`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const failures = results.filter((r) => !r.pass);
  const closest = [...results].sort((a, b) => (a.ratio - a.min) - (b.ratio - b.min)).slice(0, 4);

  console.log(`colour pairs checked: ${results.length}`);
  console.log(`minimum ratio required: ${Math.min(...results.map((r) => r.min))}:1 (non-text UI), 4.5:1 (text)`);
  console.log("");
  for (const r of results) {
    if (!r.pass) console.log(`FAIL  ${r.name}: ${describe(r.ratio)} < ${r.min}  (${r.fg} on ${r.bg})`);
  }
  console.log("");
  console.log("tightest margins (passed, but close):");
  for (const r of closest) {
    console.log(`  ${describe(r.ratio).padStart(7)}  min ${r.min}  ${r.name}`);
  }
  console.log("");
  console.log("documented limitations (exempt by design, not by accident):");
  for (const [name, why] of DOCUMENTED_LIMITATIONS) console.log(`  · ${name} — ${why}`);

  if (failures.length) {
    console.log(`\n${failures.length} FAILURE(S)`);
    process.exit(1);
  }
  console.log("\nOK — every shipped pair clears its threshold");
  console.log(`(_exports for reuse: ${["contrast", "over", "luminance"].join(", ")})`);
}
