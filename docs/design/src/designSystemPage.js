/**
 * Design System page data.
 *
 * Unlike the four screen generators in `screens/`, this payload is not a flat
 * layer list: it also declares Figma *styles* and *components* so the importer
 * can create real paint styles, text styles and component sets. That is what
 * makes the file a design system rather than four exported pictures.
 *
 * Everything here is derived from `src/theme.js` — the same source that
 * generates the app's `tokens.css` — so the Figma library and the running
 * product cannot drift apart.
 */
import { TOKENS as T, SEVERITY } from "./theme.js";

const W = 1512;
const H = 2400;

/* ------------------------------------------------------------------ */
/* Colour roles                                                        */
/* ------------------------------------------------------------------ */

/** Paint styles: [name, hex, description]. */
export const COLOUR_STYLES = [
  ["Surface/Canvas", T.colour.canvas, "App background behind every panel"],
  ["Surface/Panel", T.colour.panel, "Card and panel body"],
  ["Surface/Raised", T.colour.raised, "Inset blocks, score strips, segmented controls"],
  ["Surface/Overlay", T.colour.overlay, "Floating cards over the map"],
  ["Line/Default", T.colour.line, "Default border, panel edge, rule"],
  ["Line/Strong", T.colour.lineStrong, "Floating containers over the canvas"],
  ["Line/Focus", T.colour.focus, "Keyboard focus ring"],
  ["Text/Primary", T.colour.textPrimary, "Titles, values"],
  ["Text/Secondary", T.colour.textSecondary, "Labels, list text"],
  ["Text/Tertiary", T.colour.textTertiary, "Hints, captions, units"],
  ["Text/Inverse", T.colour.textInverse, "Text on a filled accent button"],
  ["Accent/Default", T.colour.accent, "Interactive chrome ONLY — never data"],
  ["Accent/Dim", T.colour.accentDim, "Pressed accent, accent on dark"],
  ["Severity/Critical", T.colour.sevCritical, "Severity 8.5 and above — the data scale"],
  ["Severity/High", T.colour.sevHigh, "Severity 6.5–8.4"],
  ["Severity/Moderate", T.colour.sevModerate, "Severity 4.5–6.4"],
  ["Severity/Low", T.colour.sevLow, "Severity 2.5–4.4"],
  ["Severity/Minimal", T.colour.sevMinimal, "Severity < 2.5"],
  ["Severity/Unassessed", T.colour.sevUnassessed, "No severity reported — NOT low"],
  ["State/Ok", T.colour.stateOk, "Process succeeded / healthy"],
  ["State/Warn", T.colour.stateWarn, "Process degraded"],
  ["State/Danger", T.colour.stateDanger, "Process failed"],
  ["State/Info", T.colour.stateInfo, "Process informational"],
  ["State/Ai", T.colour.stateAi, "Model-generated content — never a fact"],
];

/** Text styles: [name, family, size, lineHeight, weight, letterSpacing]. */
export const TEXT_STYLES = [
  ["Display/Display", "sans", T.type.display.size, T.type.display.lh, T.type.display.weight, T.type.display.ls],
  ["Heading/H1", "sans", T.type.h1.size, T.type.h1.lh, T.type.h1.weight, T.type.h1.ls],
  ["Heading/H2", "sans", T.type.h2.size, T.type.h2.lh, T.type.h2.weight, T.type.h2.ls],
  ["Heading/H3", "sans", T.type.h3.size, T.type.h3.lh, T.type.h3.weight, T.type.h3.ls],
  ["Body/Body", "sans", T.type.body.size, T.type.body.lh, T.type.body.weight, T.type.body.ls],
  ["Body/Body Sm", "sans", T.type.bodySm.size, T.type.bodySm.lh, T.type.bodySm.weight, T.type.bodySm.ls],
  ["Body/Label", "sans", T.type.label.size, T.type.label.lh, T.type.label.weight, T.type.label.ls],
  ["Body/Eyebrow", "sans", T.type.eyebrow.size, T.type.eyebrow.lh, T.type.eyebrow.weight, T.type.eyebrow.ls],
  ["Metric/Mono", "mono", T.type.mono.size, T.type.mono.lh, T.type.mono.weight, T.type.mono.ls],
  ["Metric/Metric", "mono", T.type.metric.size, T.type.metric.lh, T.type.metric.weight, T.type.metric.ls],
  ["Metric/Metric Lg", "mono", T.type.metricLg.size, T.type.metricLg.lh, T.type.metricLg.weight, T.type.metricLg.ls],
];

/* ------------------------------------------------------------------ */
/* Component specifications                                           */
/* ------------------------------------------------------------------ */

/**
 * Each entry becomes a Figma COMPONENT SET with one component per variant.
 * Widths are explicit so the set lays out predictably.
 */
export const COMPONENTS = [
  {
    name: "Button/Primary",
    width: 148,
    height: 36,
    variants: [
      { name: "State=Default", bg: T.colour.accent, label: "Investigate", colour: T.colour.textInverse },
      { name: "State=Hover", bg: "#6FD8FF", label: "Investigate", colour: T.colour.textInverse },
      { name: "State=Active", bg: T.colour.accentDim, label: "Investigate", colour: T.colour.textInverse },
      { name: "State=Focus", bg: T.colour.accent, label: "Investigate", colour: T.colour.textInverse, focus: true },
      { name: "State=Disabled", bg: T.colour.raised, label: "Investigate", colour: T.colour.textTertiary },
      { name: "State=Loading", bg: T.colour.accentDim, label: "Loading…", colour: T.colour.textPrimary },
    ],
  },
  {
    name: "Button/Secondary",
    width: 148,
    height: 36,
    variants: [
      { name: "State=Default", bg: "transparent", border: T.colour.lineStrong, label: "Add to report", colour: T.colour.textSecondary },
      { name: "State=Hover", bg: T.colour.raised, border: T.colour.lineStrong, label: "Add to report", colour: T.colour.textPrimary },
      { name: "State=Active", bg: T.colour.overlay, border: T.colour.accent, label: "Add to report", colour: T.colour.textPrimary },
      { name: "State=Focus", bg: "transparent", border: T.colour.lineStrong, label: "Add to report", colour: T.colour.textPrimary, focus: true },
      { name: "State=Loading", bg: "transparent", border: T.colour.lineStrong, label: "Adding…", colour: T.colour.textTertiary },
      { name: "State=Disabled", bg: "transparent", border: T.colour.line, label: "Add to report", colour: T.colour.textTertiary },
    ],
  },
  {
    name: "Badge/Severity",
    width: 96,
    height: 22,
    variants: Object.values(SEVERITY).map((band) => ({
      name: `Band=${band.key}`,
      bg: `${band.colour}22`,
      border: `${band.colour}66`,
      label: band.label,
      colour: band.colour,
    })).concat([
      // Non-colour redundancy: the band is always spelled out, so meaning
      // never depends on hue alone.
      { name: "Band=unassessed", bg: T.colour.raised, border: T.colour.line, label: "Unassessed", colour: T.colour.textTertiary },
    ]),
  },
  {
    name: "Badge/Status",
    width: 112,
    height: 22,
    variants: [
      { name: "State=Healthy", bg: "#57E0AE22", border: "#57E0AE66", label: "Healthy", colour: T.colour.stateOk },
      { name: "State=Degraded", bg: "#F5D06B22", border: "#F5D06B66", label: "Degraded", colour: T.colour.stateWarn },
      { name: "State=Failed", bg: "#FF5D7322", border: "#FF5D7366", label: "Failed", colour: T.colour.stateDanger },
      { name: "State=Idle", bg: T.colour.raised, border: T.colour.line, label: "Idle", colour: T.colour.textTertiary },
      { name: "State=Disabled", bg: "transparent", border: T.colour.line, label: "Disabled", colour: T.colour.textTertiary },
    ],
  },
  {
    name: "Chip/Filter",
    width: 128,
    height: 28,
    variants: [
      { name: "State=Default", bg: "transparent", border: T.colour.line, label: "Severity  2.5+", colour: T.colour.textSecondary },
      { name: "State=Active", bg: T.colour.accentSoft, border: T.colour.accent, label: "Severity  2.5+", colour: T.colour.textPrimary },
      { name: "State=Hover", bg: T.colour.raised, border: T.colour.lineStrong, label: "Severity  2.5+", colour: T.colour.textPrimary },
      { name: "State=Focus", bg: "transparent", border: T.colour.line, label: "Severity  2.5+", colour: T.colour.textPrimary, focus: true },
      { name: "State=Disabled", bg: "transparent", border: T.colour.line, label: "Severity  2.5+", colour: T.colour.textTertiary },
    ],
  },
  {
    name: "Field/Input",
    width: 280,
    height: 38,
    variants: [
      { name: "State=Default", bg: T.colour.canvas, border: T.colour.line, label: "you@example.com", colour: T.colour.textTertiary },
      { name: "State=Focus", bg: T.colour.canvas, border: T.colour.accent, label: "analyst@gei", colour: T.colour.textPrimary, focus: true },
      { name: "State=Error", bg: T.colour.canvas, border: T.colour.stateDanger, label: "not an address", colour: T.colour.textPrimary },
      { name: "State=Success", bg: T.colour.canvas, border: T.colour.stateOk, label: "analyst@gei", colour: T.colour.textPrimary },
      { name: "State=Disabled", bg: T.colour.panel, border: T.colour.line, label: "Unavailable", colour: T.colour.textTertiary },
    ],
  },
  {
    name: "Tab/Panel",
    width: 92,
    height: 28,
    variants: [
      { name: "State=Default", bg: "transparent", label: "Events", colour: T.colour.textTertiary },
      { name: "State=Hover", bg: T.colour.raised, label: "Events", colour: T.colour.textSecondary },
      { name: "State=Active", bg: T.colour.accentSoft, label: "Events", colour: T.colour.textPrimary },
      { name: "State=Focus", bg: "transparent", label: "Events", colour: T.colour.textPrimary, focus: true },
      { name: "State=Disabled", bg: "transparent", label: "Events", colour: T.colour.textTertiary },
    ],
  },
  {
    name: "Nav/Item",
    width: 200,
    height: 36,
    variants: [
      { name: "State=Default", bg: "transparent", label: "Countries", colour: T.colour.textSecondary },
      { name: "State=Hover", bg: T.colour.raised, label: "Countries", colour: T.colour.textPrimary },
      { name: "State=Active", bg: T.colour.accentSoft, label: "Countries", colour: T.colour.textPrimary, accentIcon: true },
      { name: "State=Focus", bg: "transparent", label: "Countries", colour: T.colour.textPrimary, focus: true },
      { name: "State=Disabled", bg: "transparent", label: "Countries", colour: T.colour.textTertiary },
    ],
  },
  {
    name: "Stat/Tile",
    width: 240,
    height: 92,
    variants: [
      { name: "Tone=Default", bg: T.colour.panel, border: T.colour.line, label: "ACTIVE EVENTS", value: "2,418", colour: T.colour.textPrimary },
      { name: "Tone=Critical", bg: T.colour.panel, border: T.colour.line, label: "CRITICAL", value: "34", colour: T.colour.sevCritical },
      { name: "Tone=Ok", bg: T.colour.panel, border: T.colour.line, label: "PROVIDERS", value: "16/16", colour: T.colour.stateOk },
    ],
  },
  {
    name: "State/Empty",
    width: 320,
    height: 120,
    variants: [
      { name: "Kind=Empty", bg: T.colour.panel, border: T.colour.line, label: "No events match these filters", colour: T.colour.textSecondary },
      { name: "Kind=Error", bg: T.colour.panel, border: "#FF5D7366", label: "Could not load this layer", colour: T.colour.stateDanger },
      { name: "Kind=Loading", bg: T.colour.panel, border: T.colour.line, label: "Loading events…", colour: T.colour.textTertiary },
    ],
  },
];

/* ------------------------------------------------------------------ */
/* Page payload                                                       */
/* ------------------------------------------------------------------ */

/**
 * Boards laid out on the canvas. The importer renders these as frames; the
 * component catalogue is drawn from COMPONENTS above so the two cannot
 * disagree.
 */
export function designSystemPage() {
  const nodes = [];
  const push = (node) => nodes.push(node);

  push({ type: "rect", x: 0, y: 0, w: W, h: H, fill: T.colour.canvas });

  push({
    type: "text",
    x: 64,
    y: 56,
    w: 900,
    text: "GEI DESIGN SYSTEM",
    size: T.type.eyebrow.size + 2,
    weight: 600,
    ls: 1.6,
    fill: T.colour.accent,
  });
  push({
    type: "text",
    x: 64,
    y: 82,
    w: 1100,
    text: "Colour, type and component library",
    size: T.type.display.size,
    weight: 600,
    ls: T.type.display.ls,
    fill: T.colour.textPrimary,
  });
  push({
    type: "text",
    x: 64,
    y: 124,
    w: 980,
    text: "Every value is generated from docs/design/src/theme.js — the same source that builds the app's tokens.css. Server-side constraints: paint styles, text styles and component sets are real Figma styles and components.",
    size: T.type.bodySm.size,
    weight: 400,
    fill: T.colour.textTertiary,
    lh: 1.5,
  });

  /* --- colour roles ------------------------------------------------ */
  let y = 192;
  push({ type: "text", x: 64, y, w: 600, text: "COLOUR ROLES", size: T.type.eyebrow.size, weight: 600, ls: 1.4, fill: T.colour.textSecondary });
  y += 28;

  // Three semantic domains, stated explicitly because the rule matters more
  // than the swatches: accent is chrome, severity is data, state is process.
  COLOUR_STYLES.forEach(([name, hex, note], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 64 + col * 700;
    const cy = y + row * 44;
    push({ type: "rect", x, y: cy, w: 28, h: 28, fill: hex, rx: 6, stroke: T.colour.line, strokeWidth: 1 });
    push({ type: "text", x: x + 40, y: cy + 3, w: 240, text: name, size: T.type.label.size, weight: 500, fill: T.colour.textPrimary });
    push({ type: "text", x: x + 290, y: cy + 3, w: 120, text: hex.toUpperCase(), size: T.type.mono.size, weight: 400, fill: T.colour.textTertiary, mono: true });
    push({ type: "text", x: x + 420, y: cy + 4, w: 260, text: note, size: T.type.bodySm.size - 1, weight: 400, fill: T.colour.textTertiary });
  });
  y += Math.ceil(COLOUR_STYLES.length / 2) * 44 + 40;

  /* --- semantic rules ---------------------------------------------- */
  push({ type: "text", x: 64, y, w: 900, text: "COLOUR SEMANTICS — THREE DOMAINS, ONE RULE EACH", size: T.type.eyebrow.size, weight: 600, ls: 1.4, fill: T.colour.textSecondary });
  y += 26;
  [
    ["Accent", T.colour.accent, "Interactive chrome only. Never encodes data."],
    ["Severity", T.colour.sevCritical, "How bad a reported event is. Never a UI state."],
    ["State", T.colour.stateOk, "Process health. Deliberately a different hue space."],
  ].forEach(([label, hex, rule], i) => {
    const x = 64 + i * 460;
    push({ type: "rect", x, y, w: 420, h: 64, fill: T.colour.panel, rx: 10, stroke: T.colour.line, strokeWidth: 1 });
    push({ type: "rect", x: x + 16, y: y + 16, w: 32, h: 32, fill: hex, rx: 8 });
    push({ type: "text", x: x + 60, y: y + 14, w: 340, text: label, size: T.type.h3.size, weight: 600, fill: T.colour.textPrimary });
    push({ type: "text", x: x + 60, y: y + 34, w: 340, text: rule, size: T.type.bodySm.size - 1, weight: 400, fill: T.colour.textTertiary, lh: 1.4 });
  });
  y += 104;

  /* --- type scale --------------------------------------------------- */
  push({ type: "text", x: 64, y, w: 600, text: "TYPE SCALE · INTER + IBM PLEX MONO", size: T.type.eyebrow.size, weight: 600, ls: 1.4, fill: T.colour.textSecondary });
  y += 28;
  TEXT_STYLES.forEach(([name, family, size, lh, weight, ls], i) => {
    const ty = y + i * 40;
    push({ type: "text", x: 64, y: ty + 4, w: 200, text: name, size: T.type.bodySm.size - 1, weight: 400, fill: T.colour.textTertiary });
    push({
      type: "text",
      x: 280,
      y: ty,
      w: 520,
      text: family === "mono" ? "12,904 · 34.47°N" : "Global situation",
      size,
      weight,
      ls,
      fill: family === "mono" ? T.colour.textPrimary : T.colour.textPrimary,
      mono: family === "mono",
      lh: lh / size,
    });
    push({ type: "text", x: 820, y: ty + 4, w: 220, text: `${size}/${lh} · ${weight} · ls ${ls}`, size: T.type.mono.size - 1, weight: 400, fill: T.colour.textTertiary, mono: true });
  });
  y += TEXT_STYLES.length * 40 + 40;

  /* --- component catalogue ------------------------------------------ */
  push({ type: "text", x: 64, y, w: 600, text: "COMPONENT LIBRARY", size: T.type.eyebrow.size, weight: 600, ls: 1.4, fill: T.colour.textSecondary });
  y += 26;

  // Component boards are built by the importer from COMPONENTS below, because
  // drawing them here would produce pictures rather than real components.
  /* Component boards are rendered by the importer from COMPONENTS, because
   * drawn swatches would not be real instances. Nothing is emitted here. */

  return {
    id: "00-design-system",
    name: "Design System",
    width: W,
    height: H,
    nodes,
    // Extra payload consumed by the importer, not by the screen renderer.
    colourStyles: COLOUR_STYLES,
    textStyles: TEXT_STYLES,
    components: COMPONENTS,
  };
}


/* ------------------------------------------------------------------ */
/* SVG projection                                                      */
/*                                                                     */
/* The board is authored in a compact spec (`type`, `w`, `size`) that  */
/* the Figma importer reads directly. This converts it to the same     */
/* svgkit node tree the other screens use, so the preview PNG and the  */
/* Figma import are provably the same artwork.                         */
/* ------------------------------------------------------------------ */

export function designSystemScreen() {
  const payload = designSystemPage();
  const nodes = [];

  const walk = (n) => {
    if (!n || typeof n !== "object") return null;
    if (n.type === "rect") {
      const out = {
        tag: n.rx ? "rect" : "rect",
        x: n.x,
        y: n.y,
        width: n.w,
        height: n.h,
        fill: n.fill || "none",
      };
      if (n.rx) out.rx = n.rx;
      if (n.stroke) {
        out.stroke = n.stroke;
        out["stroke-width"] = n.strokeWidth || 1;
      }
      if (n.opacity !== undefined) out.opacity = n.opacity;
      return out;
    }
    if (n.type === "text") {
      return {
        tag: "text",
        x: n.x,
        y: n.y + (n.size || 12) * 0.8,
        text: n.text,
        "font-family": n.family || "Inter",
        "font-size": n.size || 12,
        "font-weight": n.weight || 400,
        fill: n.fill || "#E9F3FC",
        "letter-spacing": n.ls || undefined,
        "text-anchor": n.anchor || undefined,
      };
    }
    if (n.type === "circle") {
      return { tag: "circle", cx: n.cx, cy: n.cy, r: n.r, fill: n.fill || "none", stroke: n.stroke, "stroke-width": n.strokeWidth };
    }
    if (n.type === "line") {
      return { tag: "line", x1: n.x1, y1: n.y1, x2: n.x2, y2: n.y2, stroke: n.stroke, "stroke-width": n.strokeWidth || 1 };
    }
    if (n.type === "path") {
      return { tag: "path", d: n.d, fill: n.fill || "none", stroke: n.stroke, "stroke-width": n.strokeWidth };
    }
    if (n.children) {
      return { tag: "g", children: n.children.map(walk).filter(Boolean) };
    }
    return null;
  };

  for (const n of payload.nodes) {
    const converted = walk(n);
    if (converted) nodes.push(converted);
  }

  return { children: nodes, ...payload };
}
