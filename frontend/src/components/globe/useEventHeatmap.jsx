import { useEffect } from "react";

/**
 * Event-density heatmap for the globe (globe.gl heatmap layer).
 *
 * Every located event contributes the same weight: the layer shows how
 * much *reporting* an area has, never how severe it is - a cluster of
 * low-severity reports must not glow like a disaster zone. Points are
 * hidden while the heatmap is on (MapView gates useEventPoints), so the
 * two readings of the same filtered data never compete.
 */
export function useEventHeatmap({ globeRef, events, enabled }) {
  useEffect(() => {
    const globe = globeRef.current;
    if (!globe) return;

    if (!enabled) {
      globe.heatmapsData([]);
      return;
    }

    const points = (events || [])
      .filter((event) => event.latitude != null && event.longitude != null)
      .map((event) => ({ lat: event.latitude, lng: event.longitude, weight: 1 }));

    globe
      .heatmapsData([points])
      .heatmapPointLat("lat")
      .heatmapPointLng("lng")
      .heatmapPointWeight("weight")
      .heatmapBandwidth(3.4)
      .heatmapBaseAltitude(0.012)
      .heatmapTopAltitude(0.14);
  }, [globeRef, events, enabled]);
}
