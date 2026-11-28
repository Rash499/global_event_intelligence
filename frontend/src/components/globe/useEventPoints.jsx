import { useEffect } from "react";
import { getPointColor, getPointLabel } from "./globeColors";

export function useEventPoints({ globeRef, events, enabled, onSelectEvent }) {
  useEffect(() => {
    if (!globeRef.current || !enabled) return;

    const validEvents = events.filter(
      (event) => event.latitude !== null && event.longitude !== null
    );

    globeRef.current
      .pointsData(validEvents)
      .pointLat("latitude")
      .pointLng("longitude")
      .pointAltitude((event) =>
        event.is_country_aggregate || event.is_country_level || event.is_cluster
          ? 0.012
          : 0.035 + Math.min(0.045, event.importance * 0.006)
      )
      .pointRadius((event) =>
        event.is_cluster
          ? 0.8
          : event.is_country_aggregate
            ? 0.55
            : event.is_country_level
              ? 0.34
              : 0.24 + Math.min(0.22, event.importance * 0.025)
      )
      .pointResolution(20)
      .pointColor(getPointColor)
      .pointLabel(getPointLabel)
      .onPointClick((event) => onSelectEvent(event));
  }, [globeRef, events, enabled, onSelectEvent]);
}