import { describe, expect, it } from "vitest";

import { getPointColor, getPolygonCapColor } from "./globeColors.jsx";
import { PALETTE } from "../../services/palette.jsx";

const country = (code) => ({ properties: { ISO_A2: code } });

describe("country shading severity semantics", () => {
  it("a country whose events all lack severity gets the neutral unassessed fill, not low-severity blue", () => {
    const events = [
      { country_code: "UA", severity: null },
      { country_code: "UA" },
    ];
    const colour = getPolygonCapColor(country("UA"), events, null);
    expect(colour).toBe("rgba(125, 147, 168, 0.28)");
    // The low band fill it must never be confused with:
    expect(colour).not.toBe("rgba(60, 180, 255, 0.35)");
  });

  it("assessed events still shade by their worst severity", () => {
    const events = [
      { country_code: "UA", severity: null },
      { country_code: "UA", severity: 9.0 },
      { country_code: "UA", severity: 3.0 },
    ];
    expect(getPolygonCapColor(country("UA"), events, null)).toBe("rgba(255, 93, 122, 0.45)");
  });

  it("a genuinely low-severity country keeps the low fill", () => {
    const events = [{ country_code: "UA", severity: 3.0 }];
    expect(getPolygonCapColor(country("UA"), events, null)).toBe("rgba(60, 180, 255, 0.35)");
  });
});

describe("marker colours", () => {
  // Compare against the palette rather than literals: the assertion that
  // matters is "unassessed is never a severity colour", not the exact hex.
  it("an unassessed event pin is the neutral colour, never a severity colour", () => {
    const colour = getPointColor({ severity: null, importance: 9 });
    expect(colour).toBe(PALETTE.sevUnassessed);
    expect([PALETTE.sevCritical, PALETTE.sevHigh, PALETTE.sevModerate, PALETTE.sevLow, PALETTE.sevMinimal]).not.toContain(colour);
  });

  it("importance never drives colour: a calm-but-important event is not red", () => {
    expect(getPointColor({ severity: 3.0, importance: 10 })).toBe(PALETTE.sevLow);
    expect(getPointColor({ severity: 9.2, importance: 0 })).toBe(PALETTE.sevCritical);
  });
});
