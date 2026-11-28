import { useEffect } from "react";
import { getRingColor } from "./globeColors";

export function useEventRings({ globeRef, events }) {
  useEffect(() => {
    if (!globeRef.current) return;

    // High-importance dots ring, as on the reference globe - including
    // per-event country dots (the ring sits on the display anchor, like
    // the dot). Clusters and legacy aggregates do not ring.
    const importantEvents = events.filter(
      (event) =>
        event.latitude !== null &&
        event.longitude !== null &&
        event.importance >= 7 &&
        !event.is_country_aggregate &&
        !event.is_cluster
    );

    globeRef.current
      .ringsData(importantEvents)
      .ringLat("latitude")
      .ringLng("longitude")
      .ringColor(getRingColor)
      .ringMaxRadius((event) => 1.8 + event.importance * 0.28)
      .ringPropagationSpeed(1.15)
      .ringRepeatPeriod(1200);
  }, [globeRef, events]);
}