import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { loadWorldGeoJSON } from "../../services/worldGeoJson.jsx";
import { getPolygonCapColor, getPointColor } from "./globeColors";
import { pointImportance } from "./mapPoints.jsx";
import {
  FLAT_VIEW_H,
  FLAT_VIEW_W,
  countryCodeOf,
  countryNameOf,
  featurePath,
  pointPlainLabel,
  projectEquirectangular,
  visibleLatLngBounds,
} from "./flatMapProjection.jsx";

const MIN_ZOOM = 1;
const MAX_ZOOM = 8;

/**
 * Flat 2D world map — the worldmonitor dual-engine pattern's second surface.
 *
 * Renders the same data as the 3D globe from the same bundled GeoJSON:
 * country shading from `polygonEvents`, pins/clusters/country aggregates
 * from `events`, with identical click routing (MapView passes the same
 * handlers). Zoom is wheel/button based; shapes are equirectangular and
 * distort toward the poles, which the view badge states.
 */
export default function FlatMap({
  mode = "events",
  events = [],
  polygonEvents,
  weather = [],
  onSelectEvent,
  onSelectCountry,
  selectedCountryCode,
  // Density heatmap replaces the pins when on (counts, not severity).
  heatmap = false,
  // {latitude, longitude, nonce}: centre the view on this point.
  focusPoint = null,
  // Increment to return to the global view (controlled reset).
  resetSignal = 0,
  // Selected event id: its marker is highlighted.
  selectedId = null,
  // Show country boundary shapes.
  boundaries = true,
  // {dir: "in"|"out", nonce}: step the zoom.
  zoomSignal = null,
  // Viewport reporting for viewport-aware data loading: called
  // (debounced) with geographic bounds when zoomed in, null at the
  // full-world view. The globe does not report bounds (camera-derived
  // bounds are approximate); the flat map's are exact.
  onViewportChange = null,
}) {
  const [features, setFeatures] = useState([]);
  const [loadError, setLoadError] = useState(false);
  const [view, setView] = useState({ scale: 1, tx: 0, ty: 0 });
  const [drag, setDrag] = useState(null);
  const svgRef = useRef(null);

  useEffect(() => {
    if (!onViewportChange) return undefined;
    // Debounced: panning must not fire a fetch per animation frame.
    const timer = window.setTimeout(
      () => onViewportChange(visibleLatLngBounds(view)),
      350
    );
    return () => window.clearTimeout(timer);
  }, [view, onViewportChange]);

  useEffect(() => {
    if (!focusPoint) return;
    const [x, y] = projectEquirectangular(focusPoint.longitude, focusPoint.latitude);
    const scale = focusPoint.is_country_level ? 1.8 : 2.6;
    setView({ scale, tx: FLAT_VIEW_W / 2 - x * scale, ty: FLAT_VIEW_H / 2 - y * scale });
  }, [focusPoint]);

  useEffect(() => {
    if (resetSignal) setView({ scale: 1, tx: 0, ty: 0 });
  }, [resetSignal]);

  useEffect(() => {
    if (!zoomSignal) return;
    setView((current) => {
      const factor = zoomSignal.dir === "in" ? 1.4 : 1 / 1.4;
      const scale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, current.scale * factor));
      return scale === 1 ? { scale: 1, tx: 0, ty: 0 } : { ...current, scale };
    });
  }, [zoomSignal]);

  useEffect(() => {
    let cancelled = false;
    loadWorldGeoJSON()
      .then((geojson) => {
        if (!cancelled) setFeatures(geojson.features || []);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const shadingEvents = polygonEvents ?? events;
  const points = useMemo(
    () =>
      mode === "events"
        ? (events || []).filter(
            (event) => event.latitude !== null && event.longitude !== null
          )
        : [],
    [events, mode]
  );

  const zoomBy = useCallback((factor) => {
    setView((current) => {
      const scale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, current.scale * factor));
      // Keep the pan roughly stable when returning to the full view.
      return scale === 1 ? { scale: 1, tx: 0, ty: 0 } : { ...current, scale };
    });
  }, []);

  const handleWheel = useCallback((event) => {
    event.preventDefault();
    if (event.deltaY !== 0) zoomBy(event.deltaY < 0 ? 1.15 : 1 / 1.15);
  }, [zoomBy]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return undefined;
    svg.addEventListener("wheel", handleWheel, { passive: false });
    return () => svg.removeEventListener("wheel", handleWheel);
  }, [handleWheel]);

  const handlePointerDown = (event) => {
    if (view.scale === 1) return;
    setDrag({ x: event.clientX, y: event.clientY, tx: view.tx, ty: view.ty });
  };
  const handlePointerMove = (event) => {
    if (!drag) return;
    setView((current) => ({
      ...current,
      tx: drag.tx + (event.clientX - drag.x),
      ty: drag.ty + (event.clientY - drag.y),
    }));
  };
  const endDrag = () => setDrag(null);

  return (
    <div className="flatmap-stage" data-testid="flat-map">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${FLAT_VIEW_W} ${FLAT_VIEW_H}`}
        className="flatmap-svg"
        role="img"
        aria-label="Flat world map of stored events"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerLeave={endDrag}
      >
        <defs>
          <filter id="ws-heat-blur" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
        </defs>
        <rect x="0" y="0" width={FLAT_VIEW_W} height={FLAT_VIEW_H} className="flatmap-ocean" />
        <g transform={`translate(${view.tx} ${view.ty}) scale(${view.scale})`}>
          {features.map((feature, index) => {
            const code = countryCodeOf(feature);
            const selected = code && selectedCountryCode && code === selectedCountryCode;
            return (
              <path
                key={code || index}
                d={featurePath(feature)}
                fill={getPolygonCapColor(feature, shadingEvents, selectedCountryCode, mode, weather)}
                className={`flatmap-country${selected ? " is-selected" : ""}`}
                onClick={() => {
                  if (code) onSelectCountry?.({ code, name: countryNameOf(feature) });
                }}
              >
                <title>{countryNameOf(feature)}</title>
              </path>
            );
          })}
          {heatmap && (
            <g filter="url(#ws-heat-blur)" aria-hidden="true">
              {points.map((point) => {
                const [x, y] = projectEquirectangular(point.longitude, point.latitude);
                return (
                  <circle
                    key={`heat-${point.id}`}
                    cx={x}
                    cy={y}
                    r={16}
                    fill="rgba(255, 110, 50, 0.20)"
                  />
                );
              })}
            </g>
          )}
          {!heatmap && points.map((point) => {
            const [x, y] = projectEquirectangular(point.longitude, point.latitude);
            const radius = point.is_cluster
              ? 9
              : point.is_country_aggregate
                ? 8
                : point.is_country_level
                  ? 5
                  : 3.2 + Math.min(2.8, pointImportance(point) * 0.3);
            return (
              <g
                key={point.id}
                className="flatmap-point"
                onClick={(event) => {
                  event.stopPropagation();
                  onSelectEvent?.(point);
                }}
              >
                <circle
                  cx={x}
                  cy={y}
                  r={point.id === selectedId ? radius + 2 : radius}
                  fill={point.id === selectedId ? "#ffffff" : getPointColor(point)}
                  stroke={point.id === selectedId ? "#42c9ff" : "none"}
                  strokeWidth={point.id === selectedId ? 1.6 : 0}
                />
                {(point.is_cluster || point.is_country_aggregate) && (
                  <text x={x} y={y + 3} className="flatmap-point-count">
                    {point.cluster_count ?? point.aggregate_count ?? ""}
                  </text>
                )}
                <title>{pointPlainLabel(point)}</title>
              </g>
            );
          })}
        </g>
      </svg>
      <div className="flatmap-controls">
        <button type="button" aria-label="Zoom in" onClick={() => zoomBy(1.4)}>+</button>
        <button type="button" aria-label="Zoom out" onClick={() => zoomBy(1 / 1.4)}>−</button>
        <button
          type="button"
          aria-label="Reset view"
          onClick={() => setView({ scale: 1, tx: 0, ty: 0 })}
        >
          ⟲
        </button>
      </div>
      <div className="flatmap-badge" aria-hidden="true">
        {loadError
          ? "Country outlines unavailable"
          : features.length
            ? "Flat map · scroll to zoom · drag to pan when zoomed"
            : "Loading country outlines…"}
      </div>
    </div>
  );
}
