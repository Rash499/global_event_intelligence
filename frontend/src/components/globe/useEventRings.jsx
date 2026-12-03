import { useEffect } from "react";
import { getRingColor } from "./globeColors";
import { pointImportance } from "./mapPoints.jsx";

/**
 * Ring sizing: deliberately TINY — a subtle pulse hugging the marker
 * dot, not a radar sweep. Radii are in degrees (three-globe). Marker
 * dots are 0.24–0.46° in radius, so a ring topping out at ~0.85°
 * stays within roughly twice the dot's width. Two earlier attempts
 * (4.6°, then 1.5°) still read as giant radar circles after Collect:
 * dozens of markers sweep continuously at once. Three defences now:
 * small radius, slow/calm timing (~3 concentric circles per marker),
 * and a hard cap on simultaneous ringing markers, fresh arrivals
 * first. Weather rings in useWeatherPoints follow the same scale.
 */
export const ringRadiusFor = (event) =>
  0.55 + Math.min(10, pointImportance(event)) * 0.03;
export const RING_PROPAGATION_SPEED = 0.55;
export const RING_REPEAT_PERIOD_MS = 500;
export const RING_MAX_EVENTS = 15;

export function selectRingEvents(events) {
  return (events || [])
    .filter(
      (event) =>
        event.latitude !== null &&
        event.longitude !== null &&
        (pointImportance(event) >= 7 || event.is_new_arrival) &&
        !event.is_country_aggregate &&
        !event.is_cluster
    )
    .sort((a, b) => {
      // Fresh arrivals are the point of the post-Collect highlight;
      // within each group the most important events win the cap.
      const arrivalDelta =
        Number(Boolean(b.is_new_arrival)) - Number(Boolean(a.is_new_arrival));
      return arrivalDelta !== 0
        ? arrivalDelta
        : pointImportance(b) - pointImportance(a);
    })
    .slice(0, RING_MAX_EVENTS);
}

export function useEventRings({ globeRef, events }) {
  useEffect(() => {
    if (!globeRef.current) return;

    globeRef.current
      .ringsData(selectRingEvents(events))
      .ringLat("latitude")
      .ringLng("longitude")
      .ringColor(getRingColor)
      .ringMaxRadius(ringRadiusFor)
      .ringPropagationSpeed(RING_PROPAGATION_SPEED)
      .ringRepeatPeriod(RING_REPEAT_PERIOD_MS);
  }, [globeRef, events]);
}
