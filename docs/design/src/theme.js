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
    lineStrong: "#24405A",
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
    sevUnassessed: "#54697C",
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
