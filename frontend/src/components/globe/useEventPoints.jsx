import { useEffect } from "react";
import { getPointColor, getPointLabel } from "./globeColors";
import { pointImportance } from "./mapPoints.jsx";

export function useEventPoints({ globeRef, events, enabled, onSelectEvent, selectedId = null }) {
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
          : 0.035 + Math.min(0.045, pointImportance(event) * 0.006) + (event.id === selectedId ? 0.02 : 0)
      )
      .pointRadius((event) => {
        const base = event.is_cluster
          ? 0.8
          : event.is_country_aggregate
            ? 0.55
            : event.is_country_level
              ? 0.34
              : 0.24 + Math.min(0.22, pointImportance(event) * 0.025);
        // The selected marker stands out by size as well as colour.
        return event.id === selectedId ? base + 0.16 : base;
      })
      // Marker cylinders are repeated across the dataset; 10 radial segments
      // retain a smooth silhouette at map scale with half the geometry of the
      // previous 20-segment setting.
      .pointResolution(10)
      .pointColor((event) => (event.id === selectedId ? "#ffffff" : getPointColor(event)))
      .pointLabel(getPointLabel)
      .onPointClick((event) => onSelectEvent(event));
  }, [globeRef, events, enabled, onSelectEvent, selectedId]);
}