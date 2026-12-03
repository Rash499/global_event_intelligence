import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { PALETTE } from "./palette.jsx";
import { SEVERITY_BANDS, severityColour } from "./format.jsx";

/**
 * Token drift guard.
 *
 * Severity colours are consumed twice: by CSS (badges, borders, meters) and by
 * JS (Three.js marker colours, inline swatches). Before this test they had
 * already diverged — critical was #ff5d7a in the canvas code and #FF5D73 in the
 * design tokens — so the same event rendered two different reds.
 *
 * The only durable fix is to compare the generated stylesheet to the JS
 * palette in CI, which is what this does.
 */
const tokensCss = readFileSync(resolve(import.meta.dirname, "../styles/tokens.css"), "utf8");

/** Read a custom property out of :root. */
const token = (name) => {
  const match = tokensCss.match(new RegExp(`--${name}:\\s*([^;]+);`));
  return match ? match[1].trim().toLowerCase() : null;
};

describe("palette ↔ tokens.css", () => {
  it("defines every palette colour as a token", () => {
    const missing = Object.keys(PALETTE).filter((key) => token(`c-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`) === null);
    expect(missing).toEqual([]);
  });

  it("has identical severity values in JS and CSS", () => {
    const pairs = [
      ["sevCritical", "sev-critical"],
      ["sevHigh", "sev-high"],
      ["sevModerate", "sev-moderate"],
      ["sevLow", "sev-low"],
      ["sevMinimal", "sev-minimal"],
      ["sevUnassessed", "sev-unassessed"],
    ];
    const mismatches = pairs
      .filter(([jsKey, cssName]) => token(cssName) !== PALETTE[jsKey].toLowerCase())
      .map(([jsKey, cssName]) => `${jsKey}: js=${PALETTE[jsKey]} css=${token(cssName)}`);
    expect(mismatches).toEqual([]);
  });

  it("has identical state values in JS and CSS", () => {
    const pairs = [
      ["stateOk", "state-ok"],
      ["stateWarn", "state-warn"],
      ["stateDanger", "state-danger"],
      ["stateInfo", "state-info"],
      ["stateAi", "state-ai"],
    ];
    const mismatches = pairs
      .filter(([jsKey, cssName]) => token(cssName) !== PALETTE[jsKey].toLowerCase())
      .map(([jsKey, cssName]) => `${jsKey}: js=${PALETTE[jsKey]} css=${token(cssName)}`);
    expect(mismatches).toEqual([]);
  });

  it("has identical text and surface roles", () => {
    const pairs = [
      ["canvas", "c-canvas"],
      ["panel", "c-panel"],
      ["raised", "c-raised"],
      ["overlay", "c-overlay"],
      ["line", "c-line"],
      ["lineStrong", "c-line-strong"],
      ["textPrimary", "c-text-primary"],
      ["textSecondary", "c-text-secondary"],
      ["textTertiary", "c-text-tertiary"],
      ["textInverse", "c-text-inverse"],
      ["accent", "c-accent"],
    ];
    const mismatches = pairs
      .filter(([jsKey, cssName]) => token(cssName) !== PALETTE[jsKey].toLowerCase())
      .map(([jsKey, cssName]) => `${jsKey}: js=${PALETTE[jsKey]} css=${token(cssName)}`);
    expect(mismatches).toEqual([]);
  });

  it("keeps the legacy aliases pointing at token values", () => {
    // Existing stylesheets still use --cyan / --muted / --danger. If these
    // aliases are dropped, half the app silently loses its colours.
    expect(token("cyan")).toBe("var(--c-accent)");
    expect(token("muted")).toBe("var(--c-text-tertiary)");
    expect(token("danger")).toBe("var(--state-danger)");
    expect(token("line")).toBe("var(--c-line)");
  });
});

describe("severity bands", () => {
  it("pulls its colours from the palette, not literals", () => {
    expect(SEVERITY_BANDS.map((band) => band.colour)).toEqual([
      PALETTE.sevCritical,
      PALETTE.sevHigh,
      PALETTE.sevModerate,
      PALETTE.sevLow,
      PALETTE.sevMinimal,
    ]);
  });

  it("falls back to the unassessed colour, never to a severity", () => {
    // A null severity must not be painted as "minimal" or any real band.
    expect(severityColour(null)).toBe(PALETTE.sevUnassessed);
    expect(severityColour(undefined)).toBe(PALETTE.sevUnassessed);
    expect(severityColour("not a number")).toBe(PALETTE.sevUnassessed);
  });
});
