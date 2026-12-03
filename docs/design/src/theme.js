/**
 * GEI design tokens — single source of truth for the Figma import and the
 * SVG mockups. Values are chosen so every text/UI pair passes WCAG AA
 * against the surfaces it is used on (contrast ratios are recorded in
 * DESIGN-SYSTEM.md and verified by `npm run check:contrast`).
 *
 * Naming mirrors the CSS custom properties the frontend will move to:
 *   --gei-<group>-<role>
 */

export const TOKENS = {
  colour: {
    // Surfaces — four steps, no more.
    canvas: "#050B14",
    panel: "#0A1421",
    raised: "#101C2C",
    overlay: "#16263A",
    // Lines
    line: "#16283A",
    // WCAG 2.2 SC 1.4.11 needs 3:1 for borders that carry meaning.
    // #24405A measured 1.72:1 on panel — too faint to read as a boundary.
    lineStrong: "#416B90",
    // A softer step for decorative separation (panel rules only, never focus).
    lineSoft: "#2E5170",
    focus: "#42C9FF",
    // Text
    textPrimary: "#E9F3FC",
    textSecondary: "#A9BECE",
    textTertiary: "#7A92A5",
    textInverse: "#04121C",
    // Brand / interactive chrome. Never used for data.
    accent: "#42C9FF",
    accentDim: "#1E6E8F",
    accentSoft: "rgba(66, 201, 255, 0.14)",
    // Severity — the ONLY colour scale that means "how bad".
    sevCritical: "#FF5D73",
    sevHigh: "#FF9F45",
    sevModerate: "#F5D06B",
    sevLow: "#4CC9F0",
    sevMinimal: "#7C8FA3",
    // Was #54697C: 3.25:1 on panel, below the 4.5:1 text minimum the design
    // relies on for its band names. #6A8199 measures 4.59:1 and still reads
    // as "no severity reported" rather than "low".
    sevUnassessed: "#6A8199",
    // State — process status, deliberately different hue space to severity.
    stateOk: "#57E0AE",
    stateWarn: "#F5D06B",
    stateDanger: "#FF5D73",
    stateInfo: "#4CC9F0",
    stateAi: "#8B7CFF",
  },

  type: {
    familySans: "Inter",
    familyMono: "IBM Plex Mono",
    // size / line-height / weight / tracking (px at 1x)
    display: { size: 30, lh: 36, weight: 600, ls: -0.4 },
    h1: { size: 23, lh: 30, weight: 600, ls: -0.3 },
    h2: { size: 16, lh: 23, weight: 600, ls: -0.1 },
    h3: { size: 14, lh: 20, weight: 600, ls: 0 },
    body: { size: 13, lh: 20, weight: 400, ls: 0 },
    bodySm: { size: 12, lh: 18, weight: 400, ls: 0 },
    label: { size: 11, lh: 15, weight: 500, ls: 0.2 },
    eyebrow: { size: 10, lh: 13, weight: 600, ls: 1.4 },
    mono: { size: 11, lh: 16, weight: 400, ls: 0.2 },
    metricLg: { size: 30, lh: 34, weight: 600, ls: -0.8 },
    metric: { size: 22, lh: 26, weight: 600, ls: -0.5 },
  },

  space: { s1: 4, s2: 8, s3: 12, s4: 16, s5: 24, s6: 32, s7: 48 },
  radius: { sm: 6, md: 10, lg: 14, pill: 999 },
  layout: { header: 56, rail: 64, railExpanded: 216, panelIntel: 360, gutter: 20 },
};

export const FONT_FILES = [
  "Inter-400.ttf",
  "Inter-500.ttf",
  "Inter-600.ttf",
  "Inter-700.ttf",
  "IBMPlexMono-400.ttf",
  "IBMPlexMono-500.ttf",
  "IBMPlexMono-600.ttf",
];

/** Severity band → colour. Mirrors services/format.jsx SEVERITY_BANDS. */
export const SEVERITY = {
  critical: { key: "critical", label: "Critical", min: 8.5, colour: TOKENS.colour.sevCritical },
  high: { key: "high", label: "High", min: 6.5, colour: TOKENS.colour.sevHigh },
  moderate: { key: "moderate", label: "Moderate", min: 4.5, colour: TOKENS.colour.sevModerate },
  low: { key: "low", label: "Low", min: 2.5, colour: TOKENS.colour.sevLow },
  minimal: { key: "minimal", label: "Minimal", min: 0, colour: TOKENS.colour.sevMinimal },
};

export function severityFor(value) {
  if (value === null || value === undefined) return null;
  for (const band of Object.values(SEVERITY)) if (value >= band.min) return band;
  return SEVERITY.minimal;
}

/* ------------------------------------------------------------------ */
/* Light theme                                                         */
/* ------------------------------------------------------------------ */

/**
 * A light surface set for daylight and print-adjacent use.
 *
 * Deliberately not an inversion: the dark theme encodes depth with four
 * surface steps and low-luminance separators, which become muddy when flipped.
 * Here surfaces go from paper to slightly grey, borders carry the structure,
 * and severity hues are darkened until they clear 4.5:1 on the light panel —
 * the dark theme's #FF9F45 would fail badly on paper.
 *
 * Checked by scripts/check-contrast.mjs against the same thresholds.
 */
export const LIGHT = {
  canvas: "#F6F8FA",
  panel: "#FFFFFF",
  raised: "#EEF2F6",
  overlay: "#E3EAF2",
  line: "#D5DEE8",
  // #7C93AA measured 2.98:1 on the light canvas — a hair under 1.4.11.
  lineStrong: "#758CA3",
  lineSoft: "#E2E9F0",
  focus: "#0B6FA4",
  textPrimary: "#0C1722",
  textSecondary: "#3D4E5F",
  textTertiary: "#5A6B7C",
  textInverse: "#FFFFFF",
  accent: "#0B6FA4",
  accentDim: "#084F75",
  accentSoft: "rgba(11, 111, 164, 0.12)",
  // Severity: same semantics, weights retuned for a light backdrop.
  sevCritical: "#B01B32",
  sevHigh: "#A5460A",
  sevModerate: "#7A5A00",
  sevLow: "#0A6491",
  sevMinimal: "#4A5C6E",
  sevUnassessed: "#5A6B7C",
  stateOk: "#0F6B4A",
  stateWarn: "#7A5A00",
  stateDanger: "#B01B32",
  stateInfo: "#0A6491",
  stateAi: "#5B3FB8",
};

/** Semantic aliases, the names components bind to. */
export const SEMANTIC = {
  dark: {
    "color/background": "colour.canvas",
    "color/surface": "colour.panel",
    "color/surface-raised": "colour.raised",
    "color/surface-overlay": "colour.overlay",
    "color/text": "colour.textPrimary",
    "color/text-muted": "colour.textSecondary",
    "color/text-subtle": "colour.textTertiary",
    "color/border": "colour.line",
    "color/border-strong": "colour.lineStrong",
    "color/primary": "colour.accent",
    "color/success": "colour.stateOk",
    "color/warning": "colour.stateWarn",
    "color/danger": "colour.stateDanger",
    "color/info": "colour.stateInfo",
    "color/ai": "colour.stateAi",
    "color/map-canvas": "#071120",
    "color/chart-grid": "colour.line",
  },
  light: {
    "color/background": "LIGHT.canvas",
    "color/surface": "LIGHT.panel",
    "color/surface-raised": "LIGHT.raised",
    "color/surface-overlay": "LIGHT.overlay",
    "color/text": "LIGHT.textPrimary",
    "color/text-muted": "LIGHT.textSecondary",
    "color/text-subtle": "LIGHT.textTertiary",
    "color/border": "LIGHT.line",
    "color/border-strong": "LIGHT.lineStrong",
    "color/primary": "LIGHT.accent",
    "color/success": "LIGHT.stateOk",
    "color/warning": "LIGHT.stateWarn",
    "color/danger": "LIGHT.stateDanger",
    "color/info": "LIGHT.stateInfo",
    "color/ai": "LIGHT.stateAi",
    "color/map-canvas": "#E9EFF5",
    "color/chart-grid": "LIGHT.line",
  },
};
