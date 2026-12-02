import { useEffect } from "react";
import { getRingColor } from "./globeColors";
import { pointImportance } from "./mapPoints.jsx";

/**
 * Ring sizing: deliberately small. The previous radius
 * (1.8 + importance * 0.28, up to ~4.6 globe units) rendered as
 * giant radar sweeps that swamped the map after a Collect run, when
 * many fresh/high-importance events ring at once. The radius now
 * tops out around 1.5 units, and the propagation/repeat timing
 * keeps roughly three gentle concentric circles visible per marker.
 */
export const ringRadiusFor = (event) => 0.7 + pointImportance(event) * 0.08;
export const RING_PROPAGATION_SPEED = 0.8;
export const RING_REPEAT_PERIOD_MS = 650;

export function useEventRings({ globeRef, events }) {
  useEffect(() => {
    if (!globeRef.current) return;

    // High-importance dots ring, as on the reference globe - including
    // per-event country dots (the ring sits on the display anchor, like
    // the dot). Clusters and legacy aggregates do not ring. Events that
    // just arrived live also get a brief arrival ring (the flag is
    // cleared by the map view after ~20s, so this never becomes a
    // continuous animation of every marker).
    const importantEvents = events.filter(
      (event) =>
        event.latitude !== null &&
        event.longitude !== null &&
        (pointImportance(event) >= 7 || event.is_new_arrival) &&
        !event.is_country_aggregate &&
        !event.is_cluster
    );

    globeRef.current
      .ringsData(importantEvents)
      .ringLat("latitude")
      .ringLng("longitude")
      .ringColor(getRingColor)
      .ringMaxRadius(ringRadiusFor)
      .ringPropagationSpeed(RING_PROPAGATION_SPEED)
      .ringRepeatPeriod(RING_REPEAT_PERIOD_MS);
  }, [globeRef, events]);
}