import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useEventPoints } from "./useEventPoints";

function createGlobeMock() {
  const globe = {};
  for (const method of [
    "pointsData",
    "pointLat",
    "pointLng",
    "pointAltitude",
    "pointRadius",
    "pointResolution",
    "pointColor",
    "pointLabel",
    "onPointClick",
  ]) {
    globe[method] = vi.fn(() => globe);
  }
  return globe;
}

describe("useEventPoints rendering configuration", () => {
  it("uses lower radial resolution for repeated globe markers", () => {
    const globe = createGlobeMock();
    const globeRef = { current: globe };
    const events = [{ id: 1, latitude: 35.6, longitude: 139.7 }];

    renderHook(() =>
      useEventPoints({
        globeRef,
        events,
        enabled: true,
        onSelectEvent: vi.fn(),
      }),
    );

    expect(globe.pointsData).toHaveBeenCalledWith(events);
    expect(globe.pointResolution).toHaveBeenCalledWith(10);
  });
});
