import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import Globe from "../Globe.jsx";
import FlatMap from "../globe/FlatMap.jsx";
import WeatherModeToggle from "../weather/WeatherModeToggle.jsx";
import useApiResource from "../../hooks/useApiResource";
import { getEvent, getMapEvents, getSpatialConvergence } from "../../services/api.jsx";
import { formatCount, formatNumber, isPlottable, severityColour, severityBand } from "../../services/format.jsx";
import { formatDateTime } from "../../services/dateFormat.jsx";
import { formatRelativeTime } from "../../services/dateFormat.jsx";
import {
  ALL_LAYER_IDS,
  MAP_LAYERS,
  categoriesForLayers,
  layerFreshness,
} from "../globe/mapLayers.jsx";
import { clusterMapPoints } from "../globe/mapClustering.jsx";
import { Badge, ErrorState, Empty, Loading, Panel, SourceNote, Toolbar, UpdatedAt } from "./primitives.jsx";

const PRECISION_MODES = [
  { id: "coordinates", label: "Mapped locations only" },
  { id: "country", label: "Country-level only" },
  { id: "all", label: "Everything" },
];

const SCOPES = [
  { id: "major", label: "Major events" },
  { id: "all", label: "All events" },
];

const LEGEND = [
  { label: "Critical ≥ 8.5", value: 9 },
  { label: "High ≥ 6.5", value: 7 },
  { label: "Moderate ≥ 4.5", value: 5 },
  { label: "Low ≥ 2.5", value: 3 },
  { label: "Minimal", value: 1 },
];

/**
 * Map workspace.
 *
 * The map is fed by /api/map/events, which reports location precision per
 * event. Only events the source actually located are plotted as pins; events
 * known at country level are listed and shaded as country indicators, because
 * placing them at a capital would be fabricated geography.
 */
export default function MapView({
  mode = "events",
  onModeChange,
  onSelectEvent,
  onSelectCountry,
  onNavigate,
  weather,
  weatherLoading,
  onSelectWeather,
  selectedCountryCode,
  initialFilters,
}) {
  const [precision, setPrecision] = useState("all");
  // Default view: everything collected in the window. A "major events"
  // scope (backend-defined: severity >= 6.5 or importance >= 8, echoed in
  // `major_definition`) is an explicit filter, not the default: with
  // ordinary news collection almost nothing reaches "major", so a
  // major-first default showed an empty (or nearly empty) globe while
  // the events list was full - users reasonably read that as "events
  // don't show on the map". The scope control stays visible either way.
  const [scope, setScope] = useState("all");
  const [days, setDays] = useState(7);
  const [category, setCategory] = useState(initialFilters?.category || "");
  const [minSeverity, setMinSeverity] = useState("");
  // Map layers (registry in ../globe/mapLayers.jsx): all on by default. The
  // selection is sent to the backend as a taxonomy `categories` filter so
  // pins, country shading and coverage figures all agree.
  const [enabledLayers, setEnabledLayers] = useState(ALL_LAYER_IDS);
  const [clustering, setClustering] = useState(true);
  const [selectedCluster, setSelectedCluster] = useState(null);
  // Map-first workspace state: the selected event lives here (not on a
  // separate page) so the right panel becomes its intelligence panel;
  // the full investigation is one explicit click away.
  const [selected, setSelected] = useState(null);
  const [focusPoint, setFocusPoint] = useState(null);
  const [heatmap, setHeatmap] = useState(false);
  const [showLegend, setShowLegend] = useState(true);
  const [showFilters, setShowFilters] = useState(true);
  const [globeResetKey, setGlobeResetKey] = useState(0);
  const [flatResetSignal, setFlatResetSignal] = useState(0);
  const [playing, setPlaying] = useState(false);
  const canvasRef = useRef(null);
  // Dual map surface (worldmonitor pattern): 3D globe or flat 2D map, same
  // data and click routing either way.
  const [viewMode, setViewMode] = useState("globe");
  // Time replay: when set, only events that had occurred by
  // (window start + replayDays) are shown. Null = live (whole window).
  const [replayDays, setReplayDays] = useState(null);

  const allLayersOn = enabledLayers.length === MAP_LAYERS.length;
  const categoriesParam = useMemo(
    () => (allLayersOn ? null : categoriesForLayers(enabledLayers).join(",")),
    [allLayersOn, enabledLayers]
  );

  const toggleLayer = useCallback((layerId) => {
    setSelectedCluster(null);
    setEnabledLayers((current) =>
      current.includes(layerId)
        ? current.filter((id) => id !== layerId)
        : [...current, layerId]
    );
  }, []);

  const spatial = useApiResource(() => getSpatialConvergence(), []);

  const layer = useApiResource(
    () =>
      getMapEvents({
        days,
        precision,
        limit: 2000,
        ...(scope === "major" ? { major_only: true } : {}),
        ...(categoriesParam !== null ? { categories: categoriesParam } : {}),
        ...(category ? { category } : {}),
        ...(minSeverity !== "" ? { min_severity: Number(minSeverity) } : {}),
      }),
    [days, precision, category, minSeverity, scope, categoriesParam]
  );

  const items = layer.data?.items || [];

  // If the major scope matches nothing in the window, an empty globe helps
  // nobody. Fall back to all events in the same window and say so plainly
  // (fallbackActive drives the banner + coverage labels below).
  const majorEmpty =
    scope === "major" && !layer.loading && !layer.error && items.length === 0;
  const fallbackLayer = useApiResource(
    () =>
      getMapEvents({
        days,
        precision,
        limit: 500,
        ...(categoriesParam !== null ? { categories: categoriesParam } : {}),
        ...(category ? { category } : {}),
        ...(minSeverity !== "" ? { min_severity: Number(minSeverity) } : {}),
      }),
    [days, precision, category, minSeverity, categoriesParam],
    { enabled: majorEmpty }
  );
  const fallbackActive = majorEmpty && (fallbackLayer.data?.items || []).length > 0;
  const displayItems = fallbackActive ? fallbackLayer.data.items : items;
  const displayData = fallbackActive ? fallbackLayer.data : layer.data;

  // Time replay works over the already-fetched rows: an event is visible
  // when its occurrence time is at or before the replay cutoff. Events
  // without an occurrence time are hidden during replay (and counted in
  // the replay note) rather than silently kept or dropped.
  const replayActive = replayDays !== null && replayDays < days;
  const replayCutoffMs = useMemo(
    () =>
      replayActive
        ? Date.now() - (days - replayDays) * 24 * 60 * 60 * 1000
        : null,
    [replayActive, replayDays, days]
  );
  const visibleItems = useMemo(() => {
    if (!replayActive || replayCutoffMs === null) return displayItems;
    return displayItems.filter((event) => {
      const t = event.occurred_at ? Date.parse(event.occurred_at) : NaN;
      return Number.isFinite(t) && t <= replayCutoffMs;
    });
  }, [displayItems, replayActive, replayCutoffMs]);
  const replayHiddenCount = displayItems.length - visibleItems.length;

  // This is the honesty rule: a pin requires coordinates *and* a precision that
  // supports a point. Country-level rows are never given a synthetic position.
  const plottable = useMemo(
    () =>
      visibleItems
        .filter((event) => isPlottable(event))
        .map((event) => ({ ...event, importance: event.severity ?? event.importance ?? 0 })),
    [visibleItems]
  );

  // Country-precision events cannot be pins, but they *can* shade their
  // country. They are passed to the globe separately (polygonEvents) so the
  // map is never blank just because reporting is country-level.
  const shadingEvents = useMemo(
    () =>
      visibleItems
        .filter((event) => event.country_code)
        .map((event) => ({ ...event, importance: event.severity ?? event.importance ?? 0 })),
    [visibleItems]
  );

  const countryLevel = useMemo(
    () => visibleItems.filter((event) => event.location_precision === "country"),
    [visibleItems]
  );
  const unknownLocation = useMemo(
    () => visibleItems.filter((event) => !event.location_precision || event.location_precision === "unknown"),
    [visibleItems]
  );

  // Regional summary for the context panel: counts and worst severity
  // per country across the currently filtered events. Clicking a row
  // opens that country (existing navigation), which filters the view.
  const topCountries = useMemo(() => {
    const byCountry = new Map();
    for (const event of visibleItems) {
      const code = event.country_code;
      if (!code) continue;
      const row = byCountry.get(code) || {
        code,
        name: event.country || code,
        events: 0,
        max_severity: null,
      };
      row.events += 1;
      if (event.severity != null) {
        row.max_severity = Math.max(row.max_severity ?? -Infinity, event.severity);
      }
      byCountry.set(code, row);
    }
    return [...byCountry.values()].sort((a, b) => b.events - a.events);
  }, [visibleItems]);

  const shading = displayData?.country_shading || [];

  // Country aggregates (worldmonitor-style): every country-level event is
  // visible on the globe as a distinct country bubble at the country's
  // display anchor, labelled with its count - never disguised as a pin.
  // Suppressed in "coordinates" precision mode, where the user explicitly
  // asked for located incidents only.
  // During replay the backend shading describes the whole window, so the
  // aggregates are regrouped from the visible country-level rows instead
  // (positions still come from the backend's country display anchors).
  const replayShading = useMemo(() => {
    if (!replayActive) return null;
    const anchors = new Map(
      shading
        .filter((row) => row.latitude != null && row.longitude != null)
        .map((row) => [row.country_code, row])
    );
    const grouped = new Map();
    for (const event of countryLevel) {
      const anchor = anchors.get(event.country_code);
      if (!anchor) continue;
      const entry =
        grouped.get(event.country_code) ||
        {
          country_code: event.country_code,
          country: event.country || anchor.country,
          events: 0,
          max_severity: null,
          latitude: anchor.latitude,
          longitude: anchor.longitude,
          is_country_aggregate: true,
        };
      entry.events += 1;
      if (event.severity != null) {
        entry.max_severity =
          entry.max_severity == null ? event.severity : Math.max(entry.max_severity, event.severity);
      }
      grouped.set(event.country_code, entry);
    }
    return [...grouped.values()];
  }, [replayActive, shading, countryLevel]);

  const effectiveShading = replayShading ?? shading;

  // One dot per country-level event, arranged in a small deterministic
  // golden-angle spiral around the country's display anchor (the same
  // anchor the aggregate bubbles used). Every located event is visible
  // on the map, as on the reference globe; the dot is a display glyph
  // for "reported in this country", never a claimed incident location -
  // it is smaller, softer-coloured, and its label says so. Suppressed in
  // "coordinates" precision mode, where the user explicitly asked for
  // located incidents only. Unlocated events still get no dot: there is
  // no honest position for them, and they stay counted in the coverage
  // panel and the lists instead.
  const countryPoints = useMemo(() => {
    if (precision === "coordinates") return [];
    const anchors = new Map(
      shading
        .filter((row) => row.latitude != null && row.longitude != null)
        .map((row) => [row.country_code, row])
    );
    const perCountryIndex = new Map();
    return countryLevel.flatMap((event) => {
      const anchor = anchors.get(event.country_code);
      if (!anchor) return [];
      const index = perCountryIndex.get(event.country_code) || 0;
      perCountryIndex.set(event.country_code, index + 1);
      const angle = index * 2.399963; // golden angle, deterministic
      const radius = Math.min(2.4, 0.55 * Math.sqrt(index));
      return [
        {
          ...event,
          latitude: anchor.latitude + radius * Math.sin(angle),
          longitude: anchor.longitude + radius * Math.cos(angle),
          is_country_level: true,
        },
      ];
    });
  }, [countryLevel, shading, precision]);

  // Nearby pins are merged into disclosed cluster markers (position = the
  // average of the reported locations) so dense regions stay readable.
  // Aggregates are appended unclustered: they are already country rollups.
  const pinPoints = useMemo(
    () => (clustering ? clusterMapPoints(plottable) : plottable),
    [clustering, plottable]
  );
  const clusterPoints = useMemo(
    () => pinPoints.filter((point) => point.is_cluster),
    [pinPoints]
  );

  const globeEvents = useMemo(
    () => [...pinPoints, ...countryPoints],
    [pinPoints, countryPoints]
  );

  const freshness = displayData?.freshness;
  const layerStats = useMemo(
    () => layerFreshness(freshness?.category_freshness || []),
    [freshness]
  );

  const selectPoint = useCallback((point) => {
    setSelectedCluster(null);
    setSelected(point);
    if (point?.latitude != null && point?.longitude != null) {
      setFocusPoint({ ...point, nonce: Date.now() });
    }
  }, []);

  const handleGlobeSelect = useCallback(
    (event) => {
      if (event?.is_cluster) {
        setSelectedCluster(event);
        return;
      }
      if (event?.is_country_aggregate) {
        onSelectCountry?.({ code: event.country_code, name: event.country });
        return;
      }
      // Selecting a marker keeps the user on the map: the right panel
      // becomes the event's intelligence panel and the camera centres.
      selectPoint(event);
    },
    [onSelectCountry, selectPoint]
  );

  // Full event detail for the selection panel (existing /events/{id}).
  const detail = useApiResource(
    () => (selected?.id ? getEvent(selected.id) : Promise.resolve(null)),
    [selected?.id]
  );
  const detailEvent = detail.data || null;

  // Chronological playback: step the replay cursor through the window.
  useEffect(() => {
    if (!playing) return undefined;
    const timer = window.setInterval(() => {
      setReplayDays((current) => {
        const next = (current ?? 0) + days / 24;
        if (next >= days) {
          setPlaying(false);
          return null;
        }
        return next;
      });
    }, 650);
    return () => window.clearInterval(timer);
  }, [playing, days]);

  const toggleFullscreen = useCallback(() => {
    const node = canvasRef.current;
    if (!node) return;
    if (document.fullscreenElement) {
      document.exitFullscreen?.();
    } else {
      node.requestFullscreen?.();
    }
  }, []);

  const resetView = useCallback(() => {
    setFocusPoint(null);
    setGlobeResetKey((key) => key + 1);
    setFlatResetSignal((signal) => signal + 1);
  }, []);

  const locateSelected = useCallback(() => {
    if (selected?.latitude != null && selected?.longitude != null) {
      setFocusPoint({ ...selected, nonce: Date.now() });
    }
  }, [selected]);

  const clearFilters = useCallback(() => {
    setScope("all");
    setPrecision("all");
    setCategory("");
    setMinSeverity("");
    setEnabledLayers(ALL_LAYER_IDS);
    setDays(7);
    setReplayDays(null);
    setPlaying(false);
  }, []);

  const activeFilterChips = useMemo(() => {
    const chips = [];
    if (scope === "major") chips.push({ id: "scope", label: "Major events only", clear: () => setScope("all") });
    if (precision !== "all") chips.push({ id: "precision", label: precision === "coordinates" ? "Mapped locations only" : "Country-level only", clear: () => setPrecision("all") });
    if (category) chips.push({ id: "category", label: `Category: ${category}`, clear: () => setCategory("") });
    if (minSeverity !== "") chips.push({ id: "severity", label: `Severity ≥ ${minSeverity}`, clear: () => setMinSeverity("") });
    if (!allLayersOn) chips.push({ id: "layers", label: `${enabledLayers.length}/${MAP_LAYERS.length} layers`, clear: () => setEnabledLayers(ALL_LAYER_IDS) });
    if (replayActive) chips.push({ id: "replay", label: "Time replay active", clear: () => { setReplayDays(null); setPlaying(false); } });
    return chips;
  }, [scope, precision, category, minSeverity, allLayersOn, enabledLayers.length, replayActive]);

  const handleCountry = useCallback(
    (country) => {
      if (mode === "weather") {
        onSelectWeather?.(country);
        return;
      }
      onSelectCountry?.(country);
    },
    [mode, onSelectCountry, onSelectWeather]
  );

  return (
    <div className="ws-view ws-map">
      <header className="ws-view-head">
        <div className="ws-title-block">
          <p className="eyebrow">GEOINT WORKSPACE</p>
          <h1>{mode === "weather" ? "Weather layer" : "Event map"}</h1>
          <p className="ws-subtitle">
            {mode === "weather"
              ? "Country conditions from Open-Meteo. The severity index is an application score, not an official warning."
              : scope === "major"
                ? `All major events from the last ${days} days (${layer.data?.major_definition || "severity ≥ 6.5 or importance ≥ 8"}). Pins only where a source reported coordinates; country-level events are shaded, not pinned.`
                : "Every located event gets a dot: pins where a source reported coordinates, smaller country dots where only the country is known (exact location not reported). Unlocated events are counted in the coverage panel, never placed."}
          </p>
        </div>
        <div className="ws-head-meta">
          <fieldset className="ws-segmented">
            <legend>Map view</legend>
            {[
              { id: "globe", label: "Globe" },
              { id: "flat", label: "Flat map" },
            ].map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={viewMode === option.id}
                className={viewMode === option.id ? "is-active" : ""}
                onClick={() => setViewMode(option.id)}
              >
                {option.label}
              </button>
            ))}
          </fieldset>
          <WeatherModeToggle mode={mode} onChange={onModeChange} />
          <UpdatedAt value={layer.updatedAt} loading={layer.loading} />
        </div>
      </header>

      {mode === "events" && (
        <Panel className="ws-filter-panel">
          <div className="ws-filter-head">
            <button
              type="button"
              className="ws-button"
              aria-expanded={showFilters}
              onClick={() => setShowFilters((value) => !value)}
            >
              {showFilters ? "Hide filters" : "Show filters"}
            </button>
            <span className="ws-muted ws-small" role="status">
              {formatCount(visibleItems.length, "event")} in view · {formatNumber(plottable.length)} pins ·{" "}
              {formatNumber(countryPoints.length)} country dots · {formatNumber(unknownLocation.length)} unlocated
            </span>
            {onNavigate && (
              <button
                type="button"
                className="ws-button"
                onClick={() => onNavigate("events", { category: category || "", min_severity: minSeverity === "" ? "" : Number(minSeverity) })}
              >
                Open in Event Explorer
              </button>
            )}
            {activeFilterChips.length > 0 && (
              <>
                <span className="ws-chip-row" aria-label="Active filters">
                  {activeFilterChips.map((chip) => (
                    <button key={chip.id} type="button" className="ws-chip" onClick={chip.clear} title="Remove this filter">
                      {chip.label} ×
                    </button>
                  ))}
                </span>
                <button type="button" className="ws-button" onClick={clearFilters}>Clear all filters</button>
              </>
            )}
          </div>
          {showFilters && (
          <Toolbar>
            <fieldset className="ws-segmented">
              <legend>Event scope</legend>
              {SCOPES.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={scope === option.id}
                  className={scope === option.id ? "is-active" : ""}
                  onClick={() => setScope(option.id)}
                >
                  {option.label}
                </button>
              ))}
            </fieldset>
            <fieldset className="ws-segmented">
              <legend>Location precision</legend>
              {PRECISION_MODES.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={precision === option.id}
                  className={precision === option.id ? "is-active" : ""}
                  onClick={() => setPrecision(option.id)}
                >
                  {option.label}
                </button>
              ))}
            </fieldset>
            <label className="ws-field ws-field-narrow">
              <span>Window (days)</span>
              <input
                type="number" min="1" max="90" value={days}
                onChange={(event) => {
                  setDays(Math.max(1, Math.min(90, Number(event.target.value) || 1)));
                  setReplayDays(null);
                }}
              />
            </label>
            <label className="ws-field ws-field-narrow">
              <span>Min severity</span>
              <input
                type="number" min="0" max="10" step="0.5" value={minSeverity}
                onChange={(event) => setMinSeverity(event.target.value)}
              />
            </label>
            <label className="ws-field">
              <span>Category</span>
              <input value={category} onChange={(event) => setCategory(event.target.value)} placeholder="e.g. armed_conflict" />
            </label>
            <button type="button" className="ws-button" onClick={layer.reload}>Refresh</button>
          </Toolbar>
          )}
        </Panel>
      )}

      {fallbackActive && (
        <p className="ws-inline-note" role="status">
          No major events ({layer.data?.major_definition || "severity ≥ 6.5 or importance ≥ 8"}) were stored in the
          last {days} days, so the map is showing all events in that window instead. Collect more data or widen
          the window to see major events here.
        </p>
      )}

      {replayActive && (
        <p className="ws-inline-note" role="status">
          Time replay: showing {formatCount(visibleItems.length, "event")} that had occurred by{" "}
          {new Date(replayCutoffMs).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })} —{" "}
          {formatCount(replayHiddenCount, "event")} later in (or undated in) the fetched window{" "}
          {replayHiddenCount === 1 ? "is" : "are"} hidden, and country aggregates are regrouped for this
          point in time.
        </p>
      )}

      <div className="ws-map-grid">
        <div className="ws-map-main">
        <div className="ws-map-canvas" ref={canvasRef}>
          {viewMode === "globe" ? (
            <Globe
              mode={mode}
              events={globeEvents}
              polygonEvents={shadingEvents}
              weather={weather || []}
              onSelectEvent={handleGlobeSelect}
              onSelectWeather={onSelectWeather}
              onSelectCountry={handleCountry}
              selectedCountryCode={selectedCountryCode}
              heatmap={heatmap}
              focusEvent={focusPoint}
              resetSignal={globeResetKey}
            />
          ) : (
            <FlatMap
              mode={mode}
              events={globeEvents}
              polygonEvents={shadingEvents}
              weather={weather || []}
              onSelectEvent={handleGlobeSelect}
              onSelectCountry={handleCountry}
              selectedCountryCode={selectedCountryCode}
              heatmap={heatmap}
              focusPoint={focusPoint}
              resetSignal={flatResetSignal}
            />
          )}
          <div className="ws-map-controls" role="group" aria-label="Map controls">
            <button type="button" onClick={() => setHeatmap((value) => !value)} aria-pressed={heatmap} title="Show event density (counts of reporting, not severity)">
              {heatmap ? "◉ Heatmap on" : "◎ Heatmap"}
            </button>
            <button type="button" onClick={() => setClustering((value) => !value)} aria-pressed={clustering} title="Group nearby low-importance events">
              {clustering ? "Clustered" : "Ungrouped"}
            </button>
            <button type="button" onClick={() => setShowLegend((value) => !value)} aria-pressed={showLegend} title="Toggle the marker legend">
              Legend
            </button>
            <button type="button" onClick={resetView} title="Return to the global view">⌂ Global view</button>
            <button type="button" onClick={locateSelected} disabled={!selected} title="Centre the map on the selected event">◎ Selected</button>
            <button type="button" onClick={toggleFullscreen} title="Expand the map to fill the screen">⛶ Fullscreen</button>
          </div>
          {showLegend && mode === "events" && (
            <div className="ws-map-legend" aria-label="Marker legend">
              <strong>Severity</strong> <span className="ws-legend-dot" style={{ background: "#f43f5e" }} /> Critical <span className="ws-legend-dot" style={{ background: "#f59e0b" }} /> High <span className="ws-legend-dot" style={{ background: "#eab308" }} /> Elevated <span className="ws-legend-dot" style={{ background: "#38bdf8" }} /> Moderate · <span className="ws-legend-sky" /> country-level (display anchor) · <span className="ws-legend-ring" /> importance ≥ 7 · Larger = more important
              {heatmap && <div className="ws-legend-note">Heatmap brightness = number of located events (reporting density), not severity.</div>}
            </div>
          )}
          {layer.loading && <div className="map-loading" role="status">Loading map layer…</div>}
          {layer.error && (
            <div className="ws-map-overlay">
              <ErrorState error={layer.error} onRetry={layer.reload} title="Map layer unavailable" />
            </div>
          )}
        </div>

        {mode === "events" && (
          <div className="ws-timeline-bar" aria-label="Time controls">
            <fieldset className="ws-segmented">
              <legend>Window</legend>
              {[1, 7, 30].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={days === preset}
                  className={days === preset ? "is-active" : ""}
                  onClick={() => { setDays(preset); setReplayDays(null); setPlaying(false); }}
                >
                  {preset === 1 ? "24h" : `${preset}d`}
                </button>
              ))}
            </fieldset>
            <button type="button" className="ws-button" onClick={() => setPlaying((value) => !value)} aria-pressed={playing}>
              {playing ? "⏸ Pause" : "▶ Play"}
            </button>
            <span className="ws-muted ws-small" role="status">
              {replayActive
                ? `Showing events up to ${new Date(replayCutoffMs).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}`
                : `Live · last ${days} day${days === 1 ? "" : "s"}`}
            </span>
            <input
              className="ws-timeline-slider"
              type="range"
              min="0"
              max={days}
              step="0.25"
              value={replayDays ?? days}
              aria-label="Time replay position in the selected window"
              onChange={(event) => {
                const value = Number(event.target.value);
                setReplayDays(value >= days ? null : value);
                setPlaying(false);
                setSelectedCluster(null);
              }}
            />
            {replayActive && (
              <button type="button" className="ws-button" onClick={() => { setReplayDays(null); setPlaying(false); }}>
                Back to live
              </button>
            )}
          </div>
        )}
        </div>

        <aside className={selected ? "ws-map-aside is-sheet" : "ws-map-aside"}>
          {mode === "events" && selected && (
            <Panel
              title={selected.title || detailEvent?.title || "Selected event"}
              eyebrow={selected.is_country_level ? "COUNTRY-LEVEL · LOCATION NOT REPORTED MORE PRECISELY" : "SELECTED EVENT"}
            >
              <button type="button" className="ws-button" onClick={() => { setSelected(null); setSelectedCluster(null); }}>
                ← Back to global situation
              </button>
              <dl className="ws-definition-list">
                <div><dt>Category</dt><dd>{detailEvent?.category || selected.category || "unclassified"}</dd></div>
                <div><dt>Location</dt><dd>{detailEvent?.location_text || selected.location_text || selected.country || "Not specified"}</dd></div>
                <div><dt>Coordinates</dt><dd>{selected.is_country_level ? "Not reported (dot is a display anchor)" : `${formatNumber(selected.latitude, 3)}°, ${formatNumber(selected.longitude, 3)}°`}</dd></div>
                <div><dt>Severity</dt><dd>{formatNumber(detailEvent?.severity ?? selected.severity, 1)} / 10{selected.is_cluster ? "" : ""}</dd></div>
                <div><dt>Importance</dt><dd>{formatNumber(detailEvent?.priority_score ?? selected.priority_score ?? selected.importance_score, 1)}</dd></div>
                <div><dt>Confidence</dt><dd>{detailEvent?.confidence_score != null ? `${formatNumber(detailEvent.confidence_score, detailEvent.confidence_score <= 1 ? 2 : 0)}` : "—"}{detailEvent?.confidence_explanation ? ` — ${detailEvent.confidence_explanation}` : ""}</dd></div>
                <div><dt>First reported</dt><dd>{formatDateTime(selected.first_seen_at || selected.occurred_at)}</dd></div>
                <div><dt>Last update</dt><dd>{formatDateTime(detailEvent?.updated_at || selected.updated_at || selected.last_seen_at)}</dd></div>
                <div><dt>Reporting</dt><dd>{formatCount(detailEvent?.sources?.length ?? 0, "article")} · {formatCount(detailEvent?.independent_source_count ?? 0, "independent source")} · {formatCount(detailEvent?.syndicated_source_count ?? 0, "syndicated copy", "syndicated copies")}</dd></div>
              </dl>
              {detail.loading && <Loading label="Loading event intelligence…" />}
              {detail.error && <ErrorState error={detail.error} onRetry={detail.reload} title="Event detail unavailable" />}
              {detailEvent?.summary && <p className="ws-small">{detailEvent.summary}</p>}
              {detailEvent?.ai_assessment && (
                <p className="ws-small"><strong>AI assessment</strong> ({detailEvent.ai_model || "model"}): {detailEvent.ai_assessment}</p>
              )}
              {(detailEvent?.timeline || []).length > 0 && (
                <>
                  <h3 className="ws-panel-subtitle">Timeline</h3>
                  <ol className="ws-timeline">
                    {detailEvent.timeline.slice(0, 6).map((entry, index) => (
                      <li key={`${entry.occurred_at}-${index}`}>
                        <span className="ws-timeline-time">{formatDateTime(entry.occurred_at)}</span>
                        <span className="ws-timeline-body">
                          <strong>{String(entry.change_type || "update").replace(/_/g, " ")}</strong>
                          {entry.description ? ` — ${entry.description}` : ""}
                        </span>
                      </li>
                    ))}
                  </ol>
                </>
              )}
              {(detailEvent?.sources || []).length > 0 && (
                <>
                  <h3 className="ws-panel-subtitle">Sources</h3>
                  <ul className="ws-source-list">
                    {detailEvent.sources.slice(0, 5).map((source) => (
                      <li key={source.id || source.url} className="ws-source-item">
                        <a href={source.url} target="_blank" rel="noreferrer">{source.title || source.url}</a>
                        <span className="ws-muted ws-small">
                          {source.publisher || source.publisher_domain || "publisher unknown"} · {source.reporting_type || (source.is_independent ? "independent" : "syndicated")} · {formatDateTime(source.published_at)}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="ws-muted ws-small">Independent reporting is counted separately from syndicated copies; duplicates never count as verification.</p>
                </>
              )}
              <button
                type="button"
                className="ws-button ws-button-primary"
                onClick={() => onSelectEvent?.(selected)}
              >
                Open full investigation →
              </button>
            </Panel>
          )}

          {mode === "events" && !selected && (
            <>
            <Panel title="Global situation" eyebrow="CURRENT FILTERED VIEW">
              <dl className="ws-definition-list">
                <div><dt>Events</dt><dd>{formatNumber(visibleItems.length)} in window · {formatNumber(plottable.length)} pins · {formatNumber(countryPoints.length)} country dots</dd></div>
                <div><dt>Unlocated</dt><dd>{formatNumber(unknownLocation.length)} reported without a usable location (lists only, never plotted)</dd></div>
                <div><dt>Window</dt><dd>Last {days} day{days === 1 ? "" : "s"}{replayActive ? " · replaying" : ""}</dd></div>
              </dl>
              <h3 className="ws-panel-subtitle">Most active countries</h3>
              {topCountries.length === 0 ? (
                <p className="ws-muted ws-small">No located events in this view.</p>
              ) : (
                <ul className="ws-rank-list">
                  {topCountries.slice(0, 6).map((row) => (
                    <li key={row.code}>
                      <button type="button" className="ws-rank-link" onClick={() => handleCountry(row)}>
                        {row.name}
                      </button>
                      <span>{formatNumber(row.events)} events · max sev {formatNumber(row.max_severity, 1)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <h3 className="ws-panel-subtitle">Latest significant events</h3>
              <ul className="ws-rank-list">
                {[...visibleItems]
                  .sort((a, b) => (b.priority_score ?? b.importance_score ?? 0) - (a.priority_score ?? a.importance_score ?? 0))
                  .slice(0, 5)
                  .map((event) => (
                    <li key={event.id}>
                      <button type="button" className="ws-rank-link" onClick={() => (event.latitude != null ? selectPoint(event) : onSelectEvent?.(event))}>
                        {event.title}
                      </button>
                      <span className="ws-muted ws-small">{event.country || event.location_text || "—"} · sev {formatNumber(event.severity, 1)}</span>
                    </li>
                  ))}
              </ul>
            </Panel>

            <Panel title="Spatial convergence" eyebrow="24-HOUR GEOGRAPHIC CELLS">
              {spatial.error ? <ErrorState error={spatial.error} onRetry={spatial.reload} /> : (spatial.data?.items || []).length === 0 ? (
                <p className="ws-muted ws-small">No 1° cell currently contains three distinct event types. This measures co-location in collected reporting.</p>
              ) : (
                <ul className="ws-rank-list">
                  {spatial.data.items.slice(0, 8).map((item) => (
                    <li key={`${item.cell.latitude_bin}:${item.cell.longitude_bin}`}>
                      <span>{item.nearest_country?.name || "Nearest known region"} · {item.distinct_event_types} types · {item.event_count} events</span>
                      <Badge tone={item.severity === "critical" ? "danger" : "warn"}>{item.severity} · {item.score}</Badge>
                      <small className="ws-muted">{item.event_types.join(", ")} · cell {item.cell.latitude_bin}°, {item.cell.longitude_bin}°</small>
                    </li>
                  ))}
                </ul>
              )}
              <SourceNote>Cells use 1° bins over the last 24 hours. Categories are event types; nearest-country labels are approximate centers, not exact borders.</SourceNote>
            </Panel>
            </>
          )}
          {mode === "events" && (
            <Panel title="Map layers" eyebrow="STORED EVENT LAYERS">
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
                        onClick={() => toggleLayer(mapLayer.id)}
                      >
                        <span aria-hidden="true">{mapLayer.glyph}</span> {mapLayer.label}
                      </button>
                      <span className="ws-muted">
                        {formatCount(stats.events, "event")}
                        {stats.latest_event_at ? ` · ${formatRelativeTime(stats.latest_event_at)}` : ""}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <label className="ws-layer-toggle">
                <input
                  type="checkbox"
                  checked={clustering}
                  onChange={(event) => { setClustering(event.target.checked); setSelectedCluster(null); }}
                />
                Cluster nearby pins
              </label>
              <SourceNote>
                Layers filter stored events by taxonomy category — no new data source is
                fetched. Counts show events stored in this window per layer, with the
                most recent one. Latest event:{" "}
                {freshness?.latest_event_at ? formatRelativeTime(freshness.latest_event_at) : "—"} ·
                last collection:{" "}
                {freshness?.latest_ingestion_at ? formatRelativeTime(freshness.latest_ingestion_at) : "—"}.
              </SourceNote>
            </Panel>
          )}

          {selectedCluster && (
            <Panel title="Clustered events" eyebrow="NEARBY PINS GROUPED">
              <p className="ws-muted ws-small">
                These {formatCount(selectedCluster.cluster_count, "event")} were reported close
                together; the marker sits at the average of their reported locations, which is
                not itself an event location.
              </p>
              <ul className="ws-compact-list">
                {(selectedCluster.events || []).map((event) => (
                  <li key={event.id}>
                    <button type="button" className="ws-link" onClick={() => onSelectEvent?.({ id: event.id, event })}>
                      {event.title}
                    </button>
                    <span className="ws-muted">{event.country || event.country_code || ""}</span>
                  </li>
                ))}
              </ul>
              <button type="button" className="ws-button" onClick={() => setSelectedCluster(null)}>
                Close cluster
              </button>
            </Panel>
          )}

          {!selected && (
          <>
          <Panel title="Legend" eyebrow="SEVERITY BANDS">
            <ul className="ws-legend">
              {LEGEND.map((entry) => (
                <li key={entry.label}>
                  <i style={{ background: severityColour(entry.value) }} aria-hidden="true" />
                  {entry.label}
                </li>
              ))}
            </ul>
            <SourceNote>{layer.data?.legend?.note || "Location precision is reported per event."}</SourceNote>
          </Panel>

          <Panel title="Honest coverage" eyebrow="WHAT THIS MAP IS NOT SHOWING">
            <dl className="ws-facts">
              <div><dt>Plotted pins</dt><dd>{formatNumber(plottable.length)}</dd></div>
              <div><dt>Pin clusters</dt><dd>{formatNumber(clusterPoints.length)}</dd></div>
              <div><dt>Layers on</dt><dd>{enabledLayers.length}/{MAP_LAYERS.length}</dd></div>
              <div><dt>Country-level dots</dt><dd>{formatNumber(countryPoints.length)}</dd></div>
              <div><dt>Country-level events</dt><dd>{formatNumber(countryLevel.length)}</dd></div>
              <div><dt>Unknown location</dt><dd>{formatNumber(unknownLocation.length)}</dd></div>
              <div><dt>Scope</dt><dd>{scope === "major" ? `major events · last ${days}d` : `all events · last ${days}d`}</dd></div>
              <div><dt>Rows fetched</dt><dd>{formatNumber(displayItems.length)} (cap {fallbackActive ? 500 : 2000})</dd></div>
            </dl>
            {displayData?.coverage && (
              <p className="ws-muted ws-small">
                In this window the backend holds {formatCount(displayData.coverage.plotted_with_coordinates, "event")} with
                coordinates, {formatCount(displayData.coverage.country_level_only, "event")} at country level and{" "}
                {formatCount(displayData.coverage.no_location, "event")} with no location at all.
              </p>
            )}
          </Panel>

          {effectiveShading.length > 0 && (
            <Panel title="Country shading" eyebrow="COUNTRY-LEVEL EVENTS">
              {replayActive && (
                <p className="ws-muted ws-small">Counts at the replay point in time.</p>
              )}
              <ul className="ws-rank-list">
                {effectiveShading
                  .slice()
                  .sort((a, b) => (b.max_severity || 0) - (a.max_severity || 0))
                  .slice(0, 12)
                  .map((country) => (
                    <li key={country.country_code}>
                      <button
                        type="button"
                        className="ws-link"
                        onClick={() => onSelectCountry?.({ code: country.country_code, name: country.country })}
                      >
                        {country.country || country.country_code}
                      </button>
                      <span className="ws-muted">{formatCount(country.events, "event")}</span>
                      {country.max_severity != null && (
                        <Badge colour={severityColour(country.max_severity)}>
                          {severityBand(country.max_severity)?.label || formatNumber(country.max_severity, 1)}
                        </Badge>
                      )}
                    </li>
                  ))}
              </ul>
            </Panel>
          )}
          </>
          )}

          {!selected && countryLevel.length > 0 && (
            <Panel title="Unpinned events" eyebrow="COUNTRY PRECISION ONLY">
              <ul className="ws-compact-list">
                {countryLevel.slice(0, 10).map((event) => (
                  <li key={event.id}>
                    <button type="button" className="ws-link" onClick={() => selectPoint(event)}>
                      {event.title}
                    </button>
                    <span className="ws-muted">{event.country || event.country_code}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          {!selected && displayItems.length === 0 && !layer.loading && !layer.error && (
            <Empty title="Nothing to plot in this window">
              {scope === "major"
                ? `No major events (${layer.data?.major_definition || "severity ≥ 6.5 or importance ≥ 8"}) were stored in the last ${days} days matching these filters. Switch to All events or widen the window.`
                : "No stored events match these filters. The map shows only collected reporting."}
            </Empty>
          )}
        </aside>
      </div>

      {mode === "events" && visibleItems.length > 0 && (
        <Panel title="Events in this view" eyebrow="SAME FILTERS AS THE MAP">
          <ul className="ws-view-list">
            {visibleItems.slice(0, 12).map((event) => (
              <li key={event.id} className={selected?.id === event.id ? "is-selected" : ""}>
                <button
                  type="button"
                  className="ws-rank-link"
                  aria-current={selected?.id === event.id || undefined}
                  onClick={() => (event.latitude != null && event.longitude != null ? selectPoint(event) : onSelectEvent?.(event))}
                >
                  {event.title}
                </button>
                <span className="ws-muted ws-small">
                  {event.country || event.location_text || "location not specified"} · sev {formatNumber(event.severity, 1)} · {formatDateTime(event.first_seen_at || event.occurred_at)}
                </span>
              </li>
            ))}
          </ul>
          {visibleItems.length > 12 && (
            <p className="ws-muted ws-small">
              Showing 12 of {formatNumber(visibleItems.length)} — open the Event Explorer for the full filtered list.
            </p>
          )}
        </Panel>
      )}

      {weatherLoading && <p className="ws-muted">Loading weather layer…</p>}
    </div>
  );
}
