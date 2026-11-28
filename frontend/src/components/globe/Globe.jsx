import { useEffect, useRef } from "react";
import { useGlobeInit } from "./useGlobeInit";
import { useCountryPolygons } from "./useCountryPolygons";
import { useEventPoints } from "./useEventPoints";
import { useEventHeatmap } from "./useEventHeatmap";
import { useEventFocus } from "./useEventFocus";
import { useEventRings } from "./useEventRings";
import { useCameraFocus } from "./useCameraFocus";
import { useWeatherPoints } from "./useWeatherPoints";

export default function Globe({
  mode = "events",
  events,
  // Events used only to colour country polygons. Kept separate from
  // `events` (points/rings/camera) so country-precision events — which must
  // never become pins — can still shade their country on the globe.
  polygonEvents,
  weather,
  onSelectEvent,
  onSelectWeather,
  onSelectCountry,
  selectedCountryCode,
  // Density heatmap replaces the point layer when on (same data, a
  // count reading - never a severity reading).
  heatmap = false,
  // The currently selected map point; the camera centres on it.
  focusEvent = null,
  // Increment to fly back to the global view (no instance recreation).
  resetSignal = 0,
  // Selected event id: its marker is highlighted (white, larger).
  selectedId = null,
  // Show country boundary polygons + shading.
  boundaries = true,
  // {dir: "in"|"out", nonce}: step the camera altitude.
  zoomSignal = null,
}) {
  const containerRef = useRef(null);
  const globeRef = useRef(null);

  useGlobeInit(containerRef, globeRef);

  useCountryPolygons({
    globeRef,
    events: polygonEvents ?? events,
    weather,
    mode,
    onSelectCountry,
    selectedCountryCode,
    boundaries,
  });

  useEventPoints({
    globeRef,
    events: mode === "events" ? events : [],
    enabled: mode === "events" && !heatmap,
    onSelectEvent,
    selectedId,
  });

  useEventHeatmap({
    globeRef,
    events: mode === "events" ? events : [],
    enabled: mode === "events" && heatmap,
  });

  useEventFocus({ globeRef, focusEvent });

  useEffect(() => {
    if (!resetSignal) return;
    const globe = globeRef.current;
    if (globe) globe.pointOfView({ lat: 20, lng: 10, altitude: 1.95 }, 900);
  }, [resetSignal]);

  useEffect(() => {
    if (!zoomSignal) return;
    const globe = globeRef.current;
    if (!globe) return;
    const current = globe.pointOfView();
    const factor = zoomSignal.dir === "in" ? 0.62 : 1.6;
    const altitude = Math.min(2.6, Math.max(0.45, (current?.altitude ?? 2.15) * factor));
    globe.pointOfView({ ...(current || { lat: 18, lng: 20 }), altitude }, 450);
  }, [zoomSignal]);

  useEventRings({
    globeRef,
    events: mode === "events" ? events : [],
  });

  useWeatherPoints({
    globeRef,
    weather: mode === "weather" ? weather : [],
    enabled: mode === "weather",
    onSelectWeather,
  });

  useCameraFocus({
    globeRef,
    events: mode === "events" ? events : [],
    selectedCountryCode,
  });

  return (
    <div className="globe-stage">
      <div ref={containerRef} className="globe" />
      <div className="globe-interaction-hint" aria-hidden="true">
        <span>✦</span>
        <div>
          <strong>EXPLORE THE GLOBE</strong>
          <small>Drag to rotate · Ctrl + scroll to zoom · Click a marker</small>
        </div>
      </div>
    </div>
  );
}