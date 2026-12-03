/**
 * Page 9 — Implementation specifications.
 *
 * Written so a frontend engineer can build the workspace without asking a
 * designer what a number means. Every value here is the value the design uses;
 * none of it is aspirational.
 */
import { TOKENS as T, SEVERITY } from "../theme.js";
import { g, rect, text, eyebrow, rule, icon, circle, path, section, textWidth } from "../svgkit.js";

const MONO = "IBM Plex Mono";
const W = 1520;

function card(x, y, w, h, title, sub = null) {
  const parts = [
    rect(x, y, w, h, { rx: 12, fill: "#0A1421", stroke: T.colour.line, "stroke-width": 1 }),
    text(title, x + 24, y + 32, { size: 15, weight: 600, ls: -0.1, fill: T.colour.textPrimary }),
  ];
  if (sub) parts.push(text(sub, x + 24, y + 52, { size: 10, fill: T.colour.textTertiary }));
  return { node: g({}, parts), parts };
}

function table(rows, x, y, cols, { size = 10, rowH = 22, mono = [] } = {}) {
  const parts = [];
  rows.forEach((row, r) => {
    row.forEach((cell, c) => {
      if (cell === null || cell === undefined) return;
      const isMono = mono.includes(c);
      parts.push(text(String(cell), x + cols[c], y + r * rowH, {
        size: r === 0 ? size - 1 : size,
        weight: r === 0 ? 700 : 400,
        ls: r === 0 ? 0.9 : 0,
        fill: r === 0 ? T.colour.accent : c === 0 ? T.colour.textSecondary : T.colour.textTertiary,
        family: isMono && r > 0 ? MONO : "Inter",
      }));
    });
  });
  return g({}, parts);
}

export function specsPage() {
  const parts = [];
  parts.push(text("9 · Implementation Specification", 64, 78, { size: 30, weight: 600, ls: -0.4, fill: T.colour.textPrimary }));
  parts.push(text("Layout, spacing, typography, states and behaviour — the numbers a frontend build needs.", 64, 106, { size: 13, fill: T.colour.textSecondary }));
  parts.push(rect(64, 126, 96, 3, { rx: 1.5, fill: T.colour.accent }));

  let y = 168;

  /* ---- 1. Workspace grid ------------------------------------------- */
  {
    const { node, parts: p } = card(64, y, 740, 300, "Workspace grid", "Desktop ≥ 1180px. All values in px, at 1× scale.");
    parts.push(node);
    const grid = [
      ["Region", "Size", "Rule"],
      ["Header", "56 tall", "fixed, full width"],
      ["Nav rail", "64 wide", "fixed, icons only"],
      ["Workspace head", "96 tall", "title + chips"],
      ["Map canvas", "fills", "min 380 tall"],
      ["Timeline", "64 tall", "under map"],
      ["Event list", "236 tall", "collapsible"],
      ["Intel panel", "360 / 460", "right, 48 collapsed"],
    ];
    p.push(table(grid, 88, y + 84, [0, 128, 268], { rowH: 22 }));
    // Mini diagram
    const dx = 496;
    const dy = y + 80;
    const dw = 224;
    const dh = 190;
    p.push(rect(dx, dy, dw, dh, { rx: 8, fill: T.colour.canvas, stroke: T.colour.line, "stroke-width": 1 }));
    p.push(rect(dx, dy, dw, 10, { fill: "#16283A" }));
    p.push(text("56", dx + 4, dy + 8, { size: 7, fill: T.colour.textTertiary }));
    p.push(rect(dx, dy + 10, 12, dh - 10, { fill: "#16283A" }));
    p.push(rect(dx + 12, dy + 10, dw - 12 - 60, 14, { fill: "#101C2C" }));
    p.push(text("96", dx + 16, dy + 22, { size: 7, fill: T.colour.textTertiary }));
    p.push(rect(dx + 12, dy + 24, dw - 12 - 60, 96, { fill: "#0C1A28", stroke: T.colour.lineStrong, "stroke-width": 0.8 }));
    p.push(text("map", dx + 60, dy + 74, { size: 9, fill: T.colour.textTertiary }));
    p.push(rect(dx + 12, dy + 120, dw - 12 - 60, 12, { fill: "#101C2C" }));
    p.push(text("64", dx + 16, dy + 129, { size: 7, fill: T.colour.textTertiary }));
    p.push(rect(dx + 12, dy + 132, dw - 12 - 60, 58, { fill: "#0C1A28", stroke: T.colour.lineStrong, "stroke-width": 0.8 }));
    p.push(text("236", dx + 60, dy + 166, { size: 9, fill: T.colour.textTertiary }));
    p.push(rect(dx + dw - 60, dy + 10, 60, dh - 10, { fill: "#080F19", stroke: T.colour.lineStrong, "stroke-width": 0.8 }));
    p.push(text("360", dx + dw - 44, dy + 100, { size: 9, fill: T.colour.textTertiary }));
    parts.push(p);
    y += 324;
  }

  /* ---- 2. Spacing and radius --------------------------------------- */
  {
    const { node, parts: p } = card(64, y, 370, 300, "Spacing scale", "4px base. Nothing between steps.");
    parts.push(node);
    const steps = [["s1", 4], ["s2", 8], ["s3", 12], ["s4", 16], ["s5", 24], ["s6", 32], ["s7", 48]];
    steps.forEach(([name, v], i) => {
      const ry = y + 84 + i * 26;
      p.push(text(name, 88, ry, { family: MONO, size: 10, fill: T.colour.textSecondary }));
      p.push(text(`${v}px`, 128, ry, { family: MONO, size: 10, fill: T.colour.accent }));
      p.push(rect(190, ry - 8, v * 3, 10, { rx: 2, fill: T.colour.accent, opacity: 0.55 }));
      p.push(text(["panel padding", "chip gap", "row gap", "card padding", "section gap", "page gutter", "block split"][i], 350, ry, { size: 9, fill: T.colour.textTertiary }));
    });
    parts.push(p);
  }
  {
    const rx = 458;
    const { node, parts: p } = card(rx, y, 346, 300, "Radius and elevation", "Two shadows exist. No glassmorphism.");
    parts.push(node);
    const rows = [
      ["sm", "6", "chips, tabs"],
      ["md", "10", "cards, sheets"],
      ["lg", "14", "panels"],
      ["pill", "999", "badges, toggles"],
    ];
    rows.forEach(([name, v, use], i) => {
      const ry = y + 86 + i * 30;
      p.push(rect(rx + 24, ry - 12, 44, 22, { rx: Number(v) === 999 ? 11 : Number(v), fill: T.colour.raised, stroke: T.colour.lineStrong, "stroke-width": 1 }));
      p.push(text(name, rx + 80, ry + 2, { family: MONO, size: 10, fill: T.colour.textSecondary }));
      p.push(text(v, rx + 116, ry + 2, { family: MONO, size: 10, fill: T.colour.accent }));
      p.push(text(use, rx + 158, ry + 2, { size: 9.5, fill: T.colour.textTertiary }));
    });
    p.push(rule(rx + 24, y + 214, 298));
    p.push(text("Elevation", rx + 24, y + 238, { size: 10, weight: 600, fill: T.colour.textSecondary }));
    p.push(text("Floating over map: 1px border + 0 8px 24px rgb(0 0 0 / .45)", rx + 24, y + 254, { size: 9, fill: T.colour.textTertiary }));
    p.push(text("Panels: 1px border only — no shadow", rx + 24, y + 270, { size: 9, fill: T.colour.textTertiary }));
    parts.push(p);
  }

  /* ---- 3. Severity semantics --------------------------------------- */
  {
    const sx = 828;
    const { node, parts: p } = card(sx, y, 692, 300, "Severity semantics", "Never colour alone: band name, number, or shape always accompanies the hue.");
    parts.push(node);
    const rows = [["Band", "Range", "Hex", "Also carried by", "Token"]];
    Object.values(SEVERITY).forEach((band) => {
      rows.push([
        band.label,
        band.min === 0 ? "< 2.5" : `${band.min}+`,
        null,
        band.key === "critical" ? "ring + 8.5 label" : "band label",
        `severity.${band.key}`,
      ]);
    });
    rows.push(["Unassessed", "unscored", null, "hollow marker", "severity.unassessed"]);
    p.push(table(rows, sx + 24, y + 92, [0, 78, 262, 340, 470], { rowH: 24, mono: [1, 4] }));
    // Colour swatch + hex in its own column, so nothing overlaps.
    const chips = Object.values(SEVERITY).map((b) => b.colour).concat([T.colour.sevUnassessed]);
    chips.forEach((hex, i) => {
      p.push(rect(sx + 158, y + 88 + (i + 1) * 24 - 9, 11, 11, { rx: 3, fill: hex }));
      p.push(text(hex, sx + 176, y + 88 + (i + 1) * 24, { family: MONO, size: 9, fill: T.colour.textTertiary }));
    });
    p.push(text("Distinct from the state scale: green/amber/red means process health, never event severity.", sx + 24, y + 268, { size: 9, fill: T.colour.textTertiary }));
    parts.push(p);
    y += 324;
  }

  /* ---- 4. States --------------------------------------------------- */
  {
    const { node, parts: p } = card(64, y, 740, 330, "Required states", "Every view that loads needs all four. A missing error state is a bug, not a gap.");
    parts.push(node);
    const rows = [
      ["State", "Trigger", "Required elements"],
      ["Loading", "request in flight > 150ms", "skeleton rows + named step"],
      ["Empty", "0 results", "echo the query + one exit action"],
      ["Error", "non-2xx / timeout > 10s", "status + time + retry + keep filters"],
      ["Partial", "some providers down", "banner naming provider, data marked stale"],
    ];
    p.push(table(rows, 88, y + 88, [0, 170, 340], { rowH: 30 }));
    p.push(rule(88, y + 226, 690));
    p.push(text("Copy rules", 88, y + 250, { size: 10, weight: 600, fill: T.colour.textSecondary }));
    p.push(text("Name the service and the time. Never say \"something went wrong\". Never claim data is live when it is a cached snapshot.", 88, y + 268, { size: 9.5, fill: T.colour.textTertiary }));
    p.push(text("Sample-data labelling is mandatory on any screen with illustrative values.", 88, y + 286, { size: 9.5, fill: T.colour.stateWarn }));
    parts.push(p);
  }

  /* ---- 5. Interaction ---------------------------------------------- */
  {
    const { node, parts: p } = card(828, y, 692, 330, "Interaction and accessibility", "Measured, not assumed.");
    parts.push(node);
    const rows = [
      ["Control", "Size", "Behaviour"],
      ["Map marker", "10–22 dia", "click selects; hover shows name"],
      ["List row", "30 tall", "whole row clickable; Enter selects"],
      ["Chip", "28 tall", "× removes; keyboard Backspace removes"],
      ["Toolbar button", "32 × 32", "44 × 44 under 1024px"],
      ["Panel collapse", "44 × 28", "focus moves to the revealed control"],
      ["Timeline handle", "6 wide", "arrow keys move 1h; Shift = 6h"],
    ];
    p.push(table(rows, 852, y + 88, [0, 120, 240], { rowH: 26 }));
    p.push(rule(852, y + 276, 640));
    p.push(text("Focus ring: 2px #42C9FF, 2px offset. Contrast: text ≥ 4.5:1, UI ≥ 3:1. Never remove outline.", 852, y + 298, { size: 9.5, fill: T.colour.textTertiary }));
    parts.push(p);
    y += 354;
  }

  /* ---- 6. Evidence taxonomy ---------------------------------------- */
  {
    const { node, parts: p } = card(64, y, 1456, 262, "Evidence taxonomy", "The distinction the product exists to make. Applied wherever a claim appears.");
    parts.push(node);
    const rows = [
      ["Label", "Definition", "Visual treatment", "Never"],
      ["Corroborated", "2+ independent sources, ≥1 official", "check icon + green text", "shown as 'confirmed fact'"],
      ["Reported", "2+ independent, none official", "doc icon + neutral text", "merged with corroborated"],
      ["Single source", "exactly one source", "hollow marker + amber ring", "displayed as a solid marker"],
      ["Model assessment", "model interpretation", "violet block, labelled", "placed in the evidence list"],
    ];
    p.push(table(rows, 88, y + 88, [0, 170, 430, 700], { rowH: 28 }));
    p.push(text("Times are three distinct facts and are labelled as such: event time, ingestion time, last update.", 88, y + 222, { size: 9.5, fill: T.colour.textTertiary }));
    p.push(text("An unassessed event is not a low-severity event. Null severity renders as 'Unassessed', never 0.", 88, y + 240, { size: 9.5, fill: T.colour.stateWarn }));
    parts.push(p);
    y += 286;
  }

  /* ---- 7. Typography ----------------------------------------------- */
  {
    const { node, parts: p } = card(64, y, 1456, 250, "Type scale", "Inter for prose and UI, IBM Plex Mono for every number that must not be misread.");
    parts.push(node);
    const rows = [
      ["Role", "Size / line-height", "Weight", "Tracking", "Family", "Used for"],
      ["Display", "30 / 36", "600", "-0.4", "Inter", "page titles"],
      ["H1", "23 / 30", "600", "-0.3", "Inter", "screen titles"],
      ["H2", "16 / 23", "600", "-0.1", "Inter", "panel section"],
      ["Body", "13 / 20", "400", "0", "Inter", "prose"],
      ["Label", "11 / 15", "500", "0.2", "Inter", "control labels"],
      ["Eyebrow", "10 / 13", "600", "1.4", "Inter", "section kickers"],
      ["Mono", "11 / 16", "400", "0.2", "IBM Plex Mono", "ids, coordinates"],
      ["Metric", "22 / 26", "600", "-0.5", "IBM Plex Mono", "scores"],
    ];
    p.push(table(rows, 88, y + 88, [0, 130, 280, 350, 430, 600], { rowH: 19, mono: [3] }));
    parts.push(p);
  }

  return g({}, parts);
}

export const SPECS_BOUNDS = { w: 1576, h: 1880 };
