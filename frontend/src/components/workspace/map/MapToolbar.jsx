import { useState } from "react";

import { Icon } from "../../shell/icons.jsx";
import { MAP_LAYERS } from "../../globe/mapLayers.jsx";
import { formatCount } from "../../../services/format.jsx";

/**
 * Floating map toolbar: grouped, icon-led controls on the canvas.
 *
 * Primary group: surface switch (3D/2D), zoom, reset, fullscreen.
 * Layer group: heatmap, clustering, legend, locate-selected.
 * "More" opens a compact popover with the secondary controls:
 * country boundaries and the stored-event layer registry. Every
 * control performs a real action on the shared map state.
 */
export default function MapToolbar({
  viewMode,
  onViewMode,
  onZoomIn,
  onZoomOut,
  onReset,
  onFullscreen,
  heatmap,
  onToggleHeatmap,
  clustering,
  onToggleClustering,
  showLegend,
  onToggleLegend,
  onLocate,
  canLocate,
  boundaries,
  onToggleBoundaries,
  enabledLayers,
  onToggleLayer,
  layerStats,
}) {
  const [moreOpen, setMoreOpen] = useState(false);

  return (
    <div className="ws-map-toolbar">
      <div className="ws-map-toolbar-group" role="group" aria-label="Map view controls">
        <button
          type="button"
          aria-pressed={viewMode === "globe"}
          onClick={() => onViewMode("globe")}
          title="3D globe"
        >
          <Icon name="map" size={15} /> Globe
        </button>
        <button
          type="button"
          aria-pressed={viewMode === "flat"}
          onClick={() => onViewMode("flat")}
          title="2D flat map"
        >
          <Icon name="layers" size={15} /> Flat map
        </button>
        <button type="button" onClick={onZoomIn} aria-label="Zoom in" title="Zoom in">
          <Icon name="plus" size={15} />
        </button>
        <button type="button" onClick={onZoomOut} aria-label="Zoom out" title="Zoom out">
          <Icon name="minus" size={15} />
        </button>
        <button type="button" onClick={onReset} title="Reset to the global view">
          <Icon name="reset" size={15} />
          <span className="sr-only">Reset view</span>
        </button>
        <button type="button" onClick={onFullscreen} title="Expand the map to fill the screen">
          <Icon name="fullscreen" size={15} />
          <span className="sr-only">Fullscreen</span>
        </button>
      </div>

      <div className="ws-map-toolbar-group" role="group" aria-label="Map layer controls">
        <button
          type="button"
          aria-pressed={heatmap}
          onClick={onToggleHeatmap}
          title="Event density heatmap (counts of reporting, not severity)"
        >
          <Icon name="heat" size={15} /> Heatmap
        </button>
        <button
          type="button"
          aria-pressed={clustering}
          onClick={onToggleClustering}
          title="Group nearby low-importance pins into clusters"
        >
          <Icon name="cluster" size={15} /> Cluster
        </button>
        <button
          type="button"
          aria-pressed={showLegend}
          onClick={onToggleLegend}
          title="Toggle the marker legend"
        >
          <Icon name="legend" size={15} /> Legend
        </button>
        <button
          type="button"
          onClick={onLocate}
          disabled={!canLocate}
          title="Centre the map on the selected event"
        >
          <Icon name="crosshair" size={15} />
          <span className="sr-only">Centre on selected event</span>
        </button>
        <button
          type="button"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen((value) => !value)}
          title="Layers, boundaries and more"
        >
          <Icon name="sliders" size={15} /> More
        </button>
      </div>

      {moreOpen && (
        <div className="ws-map-popover" role="group" aria-label="More map controls">
          <h3>Display</h3>
          <ul className="ws-layer-list">
            <li>
              <button
                type="button"
                aria-pressed={boundaries}
                className={boundaries ? "is-active" : ""}
                onClick={onToggleBoundaries}
              >
                Country boundaries &amp; shading
              </button>
            </li>
          </ul>

          <h3>Map layers</h3>
          <ul className="ws-layer-list">
            {MAP_LAYERS.map((mapLayer) => {
              const on = enabledLayers.includes(mapLayer.id);
              const stats = layerStats[mapLayer.id] || { events: 0, latest_event_at: null };
              return (
                <li key={mapLayer.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    className={on ? "is-active" : ""}
                    title={mapLayer.description}
                    onClick={() => onToggleLayer(mapLayer.id)}
                  >
                    <span aria-hidden="true">{mapLayer.glyph}</span> {mapLayer.label}
                  </button>
                  <span className="ws-muted">{formatCount(stats.events, "event")}</span>
                </li>
              );
            })}
          </ul>
          <p className="ws-muted ws-small">
            Layer selection filters the backend query, so markers, shading and coverage always agree.
          </p>
        </div>
      )}
    </div>
  );
}
