/**
 * Canonical colour palette — the single source of truth in JS.
 *
 * The same values are generated into `styles/tokens.css` from
 * `docs/design/src/theme.js`. `palette.test.jsx` reads that stylesheet and
 * fails if these drift, so severity colours cannot disagree between a badge
 * rendered by CSS and a marker painted by Three.js.
 *
 * Rules (see docs/design/DESIGN-SYSTEM.md):
 *   severity  — how bad a reported event is. Never used for UI state.
 *   state     — process status (ok / warn / danger / info / ai).
 *   accent    — interactive chrome only. Never data.
 */
export const PALETTE = {
  // Surfaces
  canvas: "#050B14",
  panel: "#0A1421",
  raised: "#101C2C",
  overlay: "#16263A",
  // Lines and focus
  line: "#16283A",
  lineStrong: "#24405A",
  focus: "#42C9FF",
  // Text
  textPrimary: "#E9F3FC",
  textSecondary: "#A9BECE",
  textTertiary: "#7A92A5",
  textInverse: "#04121C",
  // Interactive chrome
  accent: "#42C9FF",
  accentDim: "#1E6E8F",
  accentSoft: "rgba(66, 201, 255, 0.14)",
  // Severity — the only "how bad" scale.
  sevCritical: "#FF5D73",
  sevHigh: "#FF9F45",
  sevModerate: "#F5D06B",
  sevLow: "#4CC9F0",
  sevMinimal: "#7C8FA3",
  sevUnassessed: "#54697C",
  // Process state — deliberately a different hue space to severity.
  stateOk: "#57E0AE",
  stateWarn: "#F5D06B",
  stateDanger: "#FF5D73",
  stateInfo: "#4CC9F0",
  stateAi: "#8B7CFF",
};
