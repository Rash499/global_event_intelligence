import { describe, expect, it } from "vitest";

import {
  RING_PROPAGATION_SPEED,
  RING_REPEAT_PERIOD_MS,
  ringRadiusFor,
} from "./useEventRings.jsx";

describe("event ring sizing", () => {
  it("stays small even for the most important events", () => {
    // Regression: rings used to reach ~4.6 globe units
    // (1.8 + importance * 0.28) and read as giant radar sweeps.
    expect(ringRadiusFor({ importance: 10 })).toBeLessThanOrEqual(1.5);
    expect(ringRadiusFor({ importance: 7 })).toBeLessThanOrEqual(1.3);
    expect(ringRadiusFor({ importance: 0 })).toBeGreaterThan(0);
  });

  it("keeps roughly three concentric circles visible per marker", () => {
    // A ring lives for radius / speed seconds; a new one is emitted
    // every repeat period. Their ratio is the visible ring count.
    const visibleRings =
      ringRadiusFor({ importance: 10 }) /
      RING_PROPAGATION_SPEED /
      (RING_REPEAT_PERIOD_MS / 1000);
    expect(visibleRings).toBeGreaterThan(2);
    expect(visibleRings).toBeLessThanOrEqual(3.5);
  });
});
