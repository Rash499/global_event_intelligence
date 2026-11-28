import { describe, expect, it } from "vitest";

import {
  normalizeMapPoint,
  pointConfidence,
  pointImportance,
  pointImportanceScore,
  pointPriorityScore,
  pointSeverity,
} from "./mapPoints.jsx";

describe("mapPoints field separation", () => {
  it("keeps severity, importance, priority and confidence independent", () => {
    const point = normalizeMapPoint({
      id: 1,
      severity: 9.2,
      importance: 3.1,
      priority_score: 7.7,
      confidence: 0.42,
    });
    expect(pointSeverity(point)).toBe(9.2);
    expect(pointImportanceScore(point)).toBe(3.1);
    expect(point.priority_score).toBe(7.7);
    expect(pointPriorityScore(point)).toBe(7.7);
    expect(pointConfidence(point)).toBe(0.42);
  });

  it("priority is never borrowed from importance (or vice versa)", () => {
    const point = normalizeMapPoint({ id: 6, importance: 9.9, priority_score: null });
    expect(pointPriorityScore(point)).toBeNull();
    expect(pointImportanceScore(point)).toBe(9.9);
  });

  it("never borrows severity as importance (the old MapView bug)", () => {
    const point = normalizeMapPoint({ id: 2, severity: 9.5, importance: null });
    // A severe but un-scored event must NOT become a huge marker.
    expect(pointImportanceScore(point)).toBeNull();
    expect(pointImportance(point)).toBe(0);
    expect(pointSeverity(point)).toBe(9.5);
  });

  it("missing severity stays null (neutral), not minimal or borrowed", () => {
    const point = normalizeMapPoint({ id: 3, severity: null, importance: 8 });
    expect(pointSeverity(point)).toBeNull();
    expect(pointImportance(point)).toBe(8);
  });

  it("coerces numeric strings and rejects junk without inventing values", () => {
    const point = normalizeMapPoint({ id: 4, severity: "6.5", importance: "high", confidence: "" });
    expect(pointSeverity(point)).toBe(6.5);
    expect(pointImportanceScore(point)).toBeNull();
    expect(pointConfidence(point)).toBeNull();
  });

  it("preserves the original row fields", () => {
    const point = normalizeMapPoint({ id: 5, title: "Quake", severity: 5, importance: 5 });
    expect(point.title).toBe("Quake");
    expect(point.id).toBe(5);
  });
});
