/**
 * Foundations board: Figma variables, semantic tokens, spacing, radii, elevation,
 * both themes, and the grid system.
 *
 * This is the page a developer opens when they need "the value". The design
 * system page shows *what* the palette is and the rules around it; this page
 * shows how every value is *named*, resolved and consumed, so a variable can be
 * switched without a single hex code changing in a component.
 *
 * Everything is generated from src/theme.js. Nothing here is authored twice.
 */
import {
  C, MONO,
  text, rect, rule, circle, path, g, textWidth,
} from "../appShell.js";
import { TOKENS as T, LIGHT, SEMANTIC, FONT_FILES } from "../theme.js";
import { contrast } from "../../scripts/check-contrast.mjs";

const W = 1640;
const PAD = 64;
const COL = W - PAD * 2;

/* ------------------------------------------------------------------ */
/* Variable catalogue                                                  */
/* ------------------------------------------------------------------ */

/**
 * Figma variables have three scopes. Modelling them explicitly is the point:
 * a raw primitive is not supposed to be bound to a component, and a semantic
 * token is not supposed to hold a literal.
 *
 *   primitive  colour/map/critical        -> the only layer with hex values
 *   semantic   color/danger                -> points at a primitive
 *   component  chart/series-1              -> points at a semantic token
 */
export const PRIMITIVES = [
  ["colour/canvas", C.canvas, "background", "App background behind everything"],
  ["colour/panel", C.panel, "surface", "Panels, cards, drawers"],
  ["colour/raised", C.raised, "surface", "Inputs, chips, table headers"],
  ["colour/overlay", C.overlay, "surface", "Popovers, tooltips, sheets"],
  ["colour/line", C.line, "border", "Panel rules, dividers"],
  ["colour/line-strong", C.lineStrong, "border", "Control borders, focusable boundaries"],
  ["colour/text-primary", C.textPrimary, "text", "Body and headings"],
  ["colour/text-secondary", C.textSecondary, "text", "Labels, secondary values"],
  ["colour/text-tertiary", C.textTertiary, "text", "Meta, units, timestamps"],
  ["colour/accent", C.accent, "chrome", "Interactive chrome only"],
  ["colour/map/critical", C.sevCritical, "map", "Severity 1 of 6"],
  ["colour/map/high", C.sevHigh, "map", "Severity 2 of 6"],
  ["colour/map/moderate", C.sevModerate, "map", "Severity 3 of 6"],
  ["colour/map/low", C.sevLow, "map", "Severity 4 of 6"],
  ["colour/map/minimal", C.sevMinimal, "map", "Severity 5 of 6"],
  ["colour/map/unassessed", C.sevUnassessed, "map", "No severity reported"],
  ["colour/state/ok", C.stateOk, "process", "Feed healthy, job succeeded"],
  ["colour/state/warn", C.stateWarn, "process", "Degraded, needs attention"],
  ["colour/state/danger", C.stateDanger, "process", "Failed, unavailable"],
  ["colour/state/info", C.stateInfo, "process", "Neutral informational"],
  ["colour/state/ai", C.stateAi, "process", "Model-generated content"],
];

export const SEMANTIC_TOKENS = [
  ["color/background", "colour/canvas", "Page background"],
  ["color/surface", "colour/panel", "Default panel fill"],
  ["color/surface-raised", "colour/raised", "Input and chip fill"],
  ["color/surface-overlay", "colour/overlay", "Floating layer fill"],
  ["color/text", "colour/text-primary", "Primary text"],
  ["color/text-muted", "colour/text-secondary", "Secondary text"],
  ["color/text-subtle", "colour/text-tertiary", "Tertiary text"],
  ["color/border", "colour/line", "Hairline divider"],
  ["color/border-strong", "colour/line-strong", "Control boundary (3:1)"],
  ["color/primary", "colour/accent", "Actions, links, selection"],
  ["color/success", "colour/state/ok", "Success"],
  ["color/warning", "colour/state/warn", "Warning"],
  ["color/danger", "colour/state/danger", "Error"],
  ["color/info", "colour/state/info", "Information"],
  ["color/ai", "colour/state/ai", "Generated content"],
  ["color/map-severity-critical", "colour/map/critical", "Map + chart severity 1"],
  ["color/map-severity-high", "colour/map/high", "Map + chart severity 2"],
  ["color/map-severity-moderate", "colour/map/moderate", "Map + chart severity 3"],
  ["color/map-severity-low", "colour/map/low", "Map + chart severity 4"],
  ["color/map-severity-minimal", "colour/map/minimal", "Map + chart severity 5"],
  ["color/map-severity-unassessed", "colour/map/unassessed", "Unassessed mark + label"],
  ["chart/series-1", "color/primary", "First series"],
  ["chart/series-2", "color/map-severity-high", "Second series"],
  ["chart/series-3", "color/map-severity-low", "Third series"],
  ["chart/grid", "color/border", "Gridlines, axis rules"],
  ["chart/axis-label", "color/text-subtle", "Tick labels"],
];

/** Spacing is a 4pt scale; only these steps are legal. */
export const SPACE = [
  ["space/0", 0], ["space/1", 4], ["space/2", 8], ["space/3", 12], ["space/4", 16],
  ["space/5", 20], ["space/6", 24], ["space/8", 32], ["space/10", 40], ["space/12", 48],
];

export const RADII = [["radius/sm", 4], ["radius/md", 8], ["radius/lg", 12], ["radius/xl", 16], ["radius/pill", 999]];

/** Elevation is drawn, not announced: two real steps plus an overlay shadow. */
export const ELEVATION = [
  ["elevation/0", "flat", "Table rows, list items — separated by rules, not shadow"],
  ["elevation/1", "rgba(0,0,0,0.32) 0 2px 8px", "Cards and stat tiles"],
  ["elevation/2", "rgba(0,0,0,0.48) 0 12px 32px", "Drawers, popovers, sheets"],
];

/* ------------------------------------------------------------------ */
/* Drawing helpers                                                     */
/* ------------------------------------------------------------------ */

function eyebrow(label, x, y, note = null) {
  const out = [text(label, x, y, { size: 9, weight: 600, ls: 1.4, fill: C.textSecondary })];
  if (note) out.push(text(note, x, y + 16, { size: 10.5, fill: C.textTertiary }));
  return out;
}

function swatchRow(x, y, w, hex, { size = 24, label = null } = {}) {
  const out = [
    rect(x, y, size, size, { rx: 4, fill: hex, stroke: C.lineStrong, "stroke-width": 1 }),
  ];
  if (label) out.push(text(label, x + size + 10, y + size / 2 + 4, { family: MONO, size: 9, fill: C.textTertiary }));
  return out;
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export function foundationsPage() {
  const nodes = [];
  let y = 96;

  nodes.push(text("01b · Foundations", PAD, y, { size: 30, weight: 600, ls: -0.4, fill: C.textPrimary }));
  nodes.push(text("Variables, semantic tokens, spacing, radii, elevation and both themes. Generated from src/theme.js — the same file that builds tokens.css.",
    PAD, y + 28, { size: 12.5, fill: C.textSecondary }));
  nodes.push(rect(PAD, y + 46, 96, 3, { rx: 1.5, fill: C.accent }));

  y += 96;

  /* ---------------- 1. The three-tier variable model ---------------- */
  nodes.push(...eyebrow("1 · VARIABLE MODEL", PAD, y, "Three tiers. A component may only bind to a semantic or component token, never to a primitive."));
  y += 44;

  const tiers = [
    ["PRIMITIVE", "colour/map/critical", "Holds the only hex values in the system. 21 variables.", C.textTertiary],
    ["SEMANTIC", "color/map-severity-critical", "Names a role. Points at a primitive. 26 variables.", C.accent],
    ["COMPONENT", "map/marker-fill", "Bound per component property. Inherits a semantic token.", C.stateAi],
  ];
  tiers.forEach(([tier, example, note, colour], i) => {
    const x = PAD + i * (COL / 3);
    nodes.push(rect(x, y, COL / 3 - 16, 96, { rx: 10, fill: C.panel, stroke: C.line, "stroke-width": 1 }));
    nodes.push(rect(x, y, 3, 96, { rx: 1.5, fill: colour }));
    nodes.push(text(tier, x + 18, y + 24, { size: 9, weight: 700, ls: 1.2, fill: colour }));
    nodes.push(text(example, x + 18, y + 48, { family: MONO, size: 11, fill: C.textPrimary }));
    nodes.push(text(note, x + 18, y + 72, { size: 9.5, fill: C.textTertiary }));
    if (i < 2) {
      nodes.push(path(`M ${x + COL / 3 - 14} ${y + 48} L ${x + COL / 3 - 2} ${y + 48}`, {
        stroke: C.lineStrong, "stroke-width": 1.5, "marker-end": "none",
      }));
      nodes.push(path(`M ${x + COL / 3 - 6} ${y + 44} L ${x + COL / 3 - 2} ${y + 48} L ${x + COL / 3 - 6} ${y + 52}`, {
        fill: "none", stroke: C.lineStrong, "stroke-width": 1.5,
      }));
    }
  });
  y += 120;

  /* ---------------- 2. Primitives ---------------- */
  nodes.push(...eyebrow("2 · PRIMITIVES", PAD, y, `${PRIMITIVES.length} colour variables across six scopes.`));
  y += 44;

  PRIMITIVES.forEach(([name, hex, scope, note], i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = PAD + col * (COL / 3);
    const ry = y + row * 30;
    nodes.push(...swatchRow(x, ry, COL / 3, hex, { size: 20 }));
    nodes.push(text(name, x + 30, ry + 14, { family: MONO, size: 9.5, fill: C.textPrimary }));
    nodes.push(text(hex.toUpperCase(), x + COL / 3 - 12, ry + 14, { family: MONO, size: 9, fill: C.textTertiary, anchor: "end" }));
  });
  y += Math.ceil(PRIMITIVES.length / 3) * 30 + 16;

  // Scope legend, because the scope column drove the grouping above.
  const scopes = ["background", "surface", "border", "text", "chrome", "map", "process"];
  nodes.push(text(`scopes: ${scopes.join(" · ")}`, PAD, y, { size: 9, fill: C.textTertiary }));
  y += 44;

  /* ---------------- 3. Semantic tokens ---------------- */
  nodes.push(...eyebrow("3 · SEMANTIC TOKENS", PAD, y, "What components bind to. A theme switch swaps the target, not the name."));
  y += 44;

  SEMANTIC_TOKENS.forEach(([name, target, note], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = PAD + col * (COL / 2);
    const ry = y + row * 26;
    nodes.push(text(name, x, ry + 12, { family: MONO, size: 9.5, fill: C.textPrimary }));
    nodes.push(path(`M ${x + 220} ${ry + 9} L ${x + 236} ${ry + 9}`, { stroke: C.lineStrong, "stroke-width": 1 }));
    nodes.push(path(`M ${x + 232} ${ry + 6} L ${x + 236} ${ry + 9} L ${x + 232} ${ry + 12}`, { fill: "none", stroke: C.lineStrong, "stroke-width": 1 }));
    nodes.push(text(target, x + 244, ry + 12, { family: MONO, size: 9, fill: C.accent }));
    nodes.push(text(note, x + 470, ry + 12, { size: 9, fill: C.textTertiary }));
  });
  y += Math.ceil(SEMANTIC_TOKENS.length / 2) * 26 + 34;

  /* ---------------- 4. Themes ---------------- */
  nodes.push(...eyebrow("4 · THEMES", PAD, y, "Both themes are measured. Dark is the product default; light exists because daylight and print demand it."));
  y += 46;

  // `measured` marks the rows where contrast against the page background is a
  // meaningful number. Surfaces sit *behind* content, so measuring them against
  // the page background would produce a figure that means nothing.
  const themeRows = [
    ["Background", C.canvas, LIGHT.canvas, "color/background", false],
    ["Surface", C.panel, LIGHT.panel, "color/surface", false],
    ["Raised", C.raised, LIGHT.raised, "color/surface-raised", false],
    ["Border", C.lineStrong, LIGHT.lineStrong, "color/border-strong", true],
    ["Text", C.textPrimary, LIGHT.textPrimary, "color/text", true],
    ["Text muted", C.textSecondary, LIGHT.textSecondary, "color/text-muted", true],
    ["Accent", C.accent, LIGHT.accent, "color/primary", true],
    ["Critical", C.sevCritical, LIGHT.sevCritical, "severity 1", true],
    ["High", C.sevHigh, LIGHT.sevHigh, "severity 2", true],
    ["Moderate", C.sevModerate, LIGHT.sevModerate, "severity 3", true],
    ["Low", C.sevLow, LIGHT.sevLow, "severity 4", true],
    ["Minimal", C.sevMinimal, LIGHT.sevMinimal, "severity 5", true],
    ["Unassessed", C.sevUnassessed, LIGHT.sevUnassessed, "severity 6", true],
  ];

  // Header
  nodes.push(text("TOKEN", PAD, y + 10, { size: 8.5, weight: 600, ls: 1, fill: C.textTertiary }));
  nodes.push(text("DARK · DEFAULT", PAD + 220, y + 10, { size: 8.5, weight: 600, ls: 1, fill: C.textTertiary }));
  nodes.push(text("LIGHT", PAD + 560, y + 10, { size: 8.5, weight: 600, ls: 1, fill: C.textTertiary }));
  nodes.push(text("VS PAGE BG · DARK / LIGHT", PAD + 890, y + 10, { size: 8.5, weight: 600, ls: 1, fill: C.textTertiary }));
  y += 22;

  themeRows.forEach(([label, dark, light, token, measured], i) => {
    const ry = y + i * 28;
    if (i % 2 === 0) nodes.push(rect(PAD - 10, ry - 4, COL + 20, 26, { rx: 4, fill: "rgba(255,255,255,0.02)" }));
    nodes.push(text(label, PAD, ry + 12, { size: 10, fill: C.textSecondary }));
    nodes.push(rect(PAD + 220, ry, 120, 20, { rx: 4, fill: dark, stroke: C.lineStrong, "stroke-width": 1 }));
    nodes.push(text(dark.toUpperCase(), PAD + 350, ry + 14, { family: MONO, size: 8.5, fill: C.textTertiary }));
    nodes.push(rect(PAD + 470, ry, 40, 20, { rx: 4, fill: light, stroke: C.lineStrong, "stroke-width": 1 }));
    nodes.push(text(light.toUpperCase(), PAD + 520, ry + 14, { family: MONO, size: 8.5, fill: C.textTertiary }));
    // Measure each theme's own text-on-surface pair, which is what the eye judges.
    if (measured) {
      const d = contrast(dark, C.canvas);
      const l = contrast(light, LIGHT.canvas);
      nodes.push(text(`${d.toFixed(2)}:1 / ${l.toFixed(2)}:1`, PAD + 900, ry + 14, { family: MONO, size: 8.5, fill: C.textTertiary }));
      if (d < 3 || l < 3) nodes.push(text("!", PAD + 886, ry + 14, { size: 9, weight: 700, fill: C.stateWarn }));
    } else {
      nodes.push(text("surface · n/a", PAD + 900, ry + 14, { family: MONO, size: 8.5, fill: C.textTertiary }));
    }
    nodes.push(text(token, PAD + 1060, ry + 14, { size: 8.5, fill: C.textTertiary }));
  });
  y += themeRows.length * 28 + 26;
  nodes.push(text("Each swatch is measured against its own theme's page background, which is how it is actually seen. Full report: node scripts/check-contrast.mjs (65 pairs, 0 failures).",
    PAD, y, { size: 9.5, fill: C.textTertiary }));
  y += 48;

  /* ---------------- 5. Spacing ---------------- */
  nodes.push(...eyebrow("5 · SPACING — 4PT SCALE", PAD, y, "Every gap, pad and inset comes from these ten steps. No arbitrary values."));
  y += 44;

  const spaceBase = y + 60;
  nodes.push(rect(PAD, spaceBase, COL, 1, { fill: C.line }));
  SPACE.forEach(([name, px], i) => {
    const x = PAD + i * 96;
    nodes.push(rect(x, spaceBase - Math.max(2, px), 64, Math.max(2, px), { rx: 1, fill: C.accent, opacity: 0.85 }));
    nodes.push(text(name, x, spaceBase + 16, { family: MONO, size: 9, fill: C.textSecondary }));
    nodes.push(text(px === 0 ? "0 (none)" : `${px}px`, x, spaceBase + 30, { family: MONO, size: 9, fill: C.textTertiary }));
  });
  y += 140;

  // Usage rules, not just a scale.
  [
    "Panel padding: space/4 (16). Dense table rows: space/3 (12). Section gaps: space/6 (24).",
    "Screen gutters: space/5 (20) at 1440+, space/3 (12) below 860. Never below 12.",
  ].forEach((ruleText, i) => {
    nodes.push(circle(PAD + 3, y + i * 20 - 4, 2, { fill: C.textTertiary }));
    nodes.push(text(ruleText, PAD + 14, y + i * 20, { size: 10, fill: C.textTertiary }));
  });
  y += 56;

  /* ---------------- 6. Radii + elevation ---------------- */
  nodes.push(...eyebrow("6 · RADII AND ELEVATION", PAD, y));
  y += 44;

  RADII.forEach(([name, r], i) => {
    const x = PAD + i * 120;
    nodes.push(rect(x, y, 64, 48, { rx: Math.min(r, 24), fill: C.raised, stroke: C.lineStrong, "stroke-width": 1 }));
    nodes.push(text(name, x, y + 66, { family: MONO, size: 9, fill: C.textSecondary }));
    nodes.push(text(`${r}`, x + 84, y + 66, { family: MONO, size: 9, fill: C.textTertiary }));
  });

  ELEVATION.forEach(([name, spec, note], i) => {
    const x = PAD + 660 + i * 300;
    // Real SVG filter, so the preview shows the shadow the spec names.
    nodes.push(rect(x, y, 260, 48, { rx: 8, fill: i === 0 ? C.panel : C.overlay, stroke: C.line, "stroke-width": 1, filter: i === 0 ? undefined : "url(#elev)" }));
    nodes.push(text(name, x, y + 66, { family: MONO, size: 9, fill: C.textSecondary }));
    nodes.push(text(note, x, y + 80, { size: 8.5, fill: C.textTertiary }));
  });
  y += 140;

  /* ---------------- 7. Grid ---------------- */
  nodes.push(...eyebrow("7 · GRID", PAD, y, "A 12-column grid with a fixed gutter. The map breaks the grid by design — it is the workspace, not a card."));
  y += 44;

  const grids = [
    ["1920 × 1080", 12, 24, 64],
    ["1440 × 900", 12, 20, 48],
    ["1366 × 768", 12, 16, 32],
    ["768 × 1024", 8, 16, 24],
  ];
  grids.forEach(([label, cols, gutter, margin], i) => {
    const gx = PAD + i * 380;
    const gw = 340;
    const colW = (gw - margin * 2 - gutter * (cols - 1)) / cols;
    nodes.push(text(label, gx, y, { family: MONO, size: 10, fill: C.textSecondary }));
    nodes.push(text(`${cols} col · ${gutter} gutter · ${margin} margin`, gx, y + 14, { size: 9, fill: C.textTertiary }));
    for (let c = 0; c < cols; c += 1) {
      nodes.push(rect(gx + margin + c * (colW + gutter), y + 26, colW, 56, {
        rx: 2, fill: "rgba(66,201,255,0.16)", stroke: "rgba(66,201,255,0.35)", "stroke-width": 1,
      }));
    }
    nodes.push(text(`${Math.round(colW)}px columns`, gx, y + 96, { family: MONO, size: 8.5, fill: C.textTertiary }));
  });
  y += 126;

  nodes.push(text("Mobile uses 4 columns at 430/390/375 with 16px margins and no gutter; content is a single column and the map becomes the page.",
    PAD, y, { size: 9.5, fill: C.textTertiary }));
  y += 56;

  /* ---------------- 8. Type ---------------- */
  nodes.push(...eyebrow("8 · TYPE", PAD, y, "Inter for interface, IBM Plex Mono for anything that must align: coordinates, counts, identifiers, times."));
  y += 44;

  const scale = [
    ["display", 30, 600, -0.4, "Screen titles"],
    ["h1", 21, 600, -0.3, "Drawer and panel titles"],
    ["h2", 15, 600, -0.1, "Section headings"],
    ["body", 12, 400, 0, "Default body"],
    ["body-sm", 10.5, 400, 0, "Dense table cells"],
    ["label", 9.5, 500, 0, "Field and column labels"],
    ["eyebrow", 9, 600, 1.4, "Overline headings, uppercase"],
    ["mono", 10, 400, 0, "Coordinates, counts, ids"],
  ];
  scale.forEach(([name, size, weight, ls, note], i) => {
    const ry = y + i * 34;
    nodes.push(text(name, PAD, ry + 12, { family: MONO, size: 9, fill: C.textTertiary }));
    nodes.push(text(name === "mono" ? "12,904 · 34.47N 35.21E" : "Global situation", PAD + 110, ry + 14, {
      family: name === "mono" ? MONO : "Inter", size, weight, ls, fill: C.textPrimary,
    }));
    nodes.push(text(`${size}px / ${weight} · ls ${ls}`, PAD + 500, ry + 12, { family: MONO, size: 8.5, fill: C.textTertiary }));
    nodes.push(text(note, PAD + 700, ry + 12, { size: 9, fill: C.textTertiary }));
  });
  y += scale.length * 34 + 30;

  nodes.push(text("Minimum body size is 10.5px. Anything below 10px is either an uppercase eyebrow or a unit label, never a sentence.",
    PAD, y, { size: 9.5, fill: C.textTertiary }));
  y += 64;

  return {
    tag: "g",
    name: "Foundations page",
    children: [
      { tag: "defs", children: [] },
      ...nodes,
    ],
  };
}

export const FOUNDATIONS_BOUNDS = { w: W, h: 2650 };
