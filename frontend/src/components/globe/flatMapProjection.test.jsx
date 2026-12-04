import { describe, expect, it } from "vitest";

import {
  FLAT_VIEW_H,
  FLAT_VIEW_W,
  countryCodeOf,
  featurePath,
  pointPlainLabel,
  projectEquirectangular,
  visibleLatLngBounds,
} from "./flatMapProjection.jsx";

describe("flatMapProjection", () => {
  it("projects longitude/latitude linearly (equirectangular)", () => {
    expect(projectEquirectangular(0, 0)).toEqual([FLAT_VIEW_W / 2, FLAT_VIEW_H / 2]);
    expect(projectEquirectangular(-180, 90)).toEqual([0, 0]);
    expect(projectEquirectangular(180, -90)).toEqual([FLAT_VIEW_W, FLAT_VIEW_H]);
    // Tokyo is east/north of centre.
    const [x, y] = projectEquirectangular(139.65, 35.67);
    expect(x).toBeGreaterThan(FLAT_VIEW_W / 2);
    expect(y).toBeLessThan(FLAT_VIEW_H / 2);
  });

  it("builds closed SVG paths for polygon and multipolygon features", () => {
    const polygon = {
      geometry: {
        type: "Polygon",
        coordinates: [[[0, 0], [10, 0], [10, 10], [0, 0]]],
      },
    };
    const path = featurePath(polygon);
    expect(path.startsWith("M")).toBe(true);
    expect(path.endsWith("Z")).toBe(true);

    const multi = {
      geometry: {
        type: "MultiPolygon",
        coordinates: [[[[0, 0], [5, 0], [5, 5], [0, 0]]], [[[20, 20], [25, 20], [25, 25], [20, 20]]]],
      },
    };
    expect(featurePath(multi).match(/Z/g)).toHaveLength(2);
    expect(featurePath({ geometry: null })).toBe("");
    expect(featurePath({})).toBe("");
  });

  it("reads country codes, ignoring the -99 placeholder", () => {
    expect(countryCodeOf({ properties: { ISO_A2: "JP" } })).toBe("JP");
    expect(countryCodeOf({ properties: { ISO_A2: "-99", ISO_A2_E: "FR" } })).toBe(null);
    expect(countryCodeOf({ properties: {} })).toBe(null);
  });

  it("computes visible bounds only when zoomed, clamped to the world", () => {
    expect(visibleLatLngBounds({ scale: 1, tx: 0, ty: 0 })).toBeNull();
    expect(visibleLatLngBounds(null)).toBeNull();
    // Centred on Tokyo (139.7, 35.7) at focus zoom.
    const [x, y] = projectEquirectangular(139.7, 35.7);
    const bounds = visibleLatLngBounds({
      scale: 2.6,
      tx: FLAT_VIEW_W / 2 - x * 2.6,
      ty: FLAT_VIEW_H / 2 - y * 2.6,
    });
    expect(bounds.west).toBeLessThan(139.7);
    expect(bounds.east).toBeGreaterThan(139.7);
    expect(bounds.south).toBeLessThan(35.7);
    expect(bounds.north).toBeGreaterThan(35.7);
    expect(bounds.north).toBeLessThanOrEqual(90);
  });

  it("labels clusters and aggregates as derived positions, never as events", () => {
    expect(pointPlainLabel({ is_cluster: true, cluster_count: 4 })).toMatch(/average of reported locations/);
    expect(pointPlainLabel({ is_country_aggregate: true, title: "3 events in Japan" })).toMatch(/country-level aggregate/);
    expect(pointPlainLabel({ title: "Quake", country: "Japan" })).toBe("Quake — Japan");
  });
});
