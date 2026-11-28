import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import Globe from "../Globe.jsx";
import FlatMap from "../globe/FlatMap.jsx";
import MapToolbar from "./map/MapToolbar.jsx";
import MapIntelPanel from "./map/MapIntelPanel.jsx";
import { Icon } from "../shell/icons.jsx";
import WeatherModeToggle from "../weather/WeatherModeToggle.jsx";
import useApiResource from "../../hooks/useApiResource";
import { getEvent, getMapEvents, getSpatialConvergence } from "../../services/api.jsx";
import { formatCount, formatNumber, isPlottable } from "../../services/format.jsx";
import { formatDateTime } from "../../services/dateFormat.jsx";
import {
  ALL_LAYER_IDS,
  MAP_LAYERS,
  categoriesForLayers,
  layerFreshness,
} from "../globe/mapLayers.jsx";
import { clusterMapPoints } from "../globe/mapClustering.jsx";
import {
  normalizeMapPoint,
  pointImportanceScore,
  pointPriorityScore,
  pointSeverity,
} from "../globe/mapPoints.jsx";
import { ErrorState, UpdatedAt } from "./primitives.jsx";

const PRECISION_MODES = [
  { id: "coordinates", label: "Mapped locations only" },
  { id: "country", label: "Country-level only" },
  { id: "all", label: "Everything" },
];

const SCOPES = [
  { id: "major", label: "Major events" },
  { id: "all", label: "All events" },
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
  // Contextual intelligence panel: collapsible; the map expands when
  // it is closed, and any selection reopens it. On smaller screens
  // (tablet portrait and phones) it starts COLLAPSED so the map is
  // the first thing visible; a selection opens it as a bottom sheet.
  const [panelOpen, setPanelOpen] = useState(
    () => typeof window === "undefined" || window.innerWidth >= 1024
  );
  // Advanced filters (client-side over the fetched rows, so markers,
  // list, clusters, heatmap and statistics always agree).
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [minImportance, setMinImportance] = useState("");
  const [minConfidence, setMinConfidence] = useState("");
  const [countryFilter, setCountryFilter] = useState("");
  // Map-local geographic selection (right panel's third state). The
  // full country page stays one click away via onSelectCountry.
  const [selectedCountryLocal, setSelectedCountryLocal] = useState(null);
  const [boundaries, setBoundaries] = useState(true);
  const [zoomSignal, setZoomSignal] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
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
    let rows = displayItems;
    if (replayActive && replayCutoffMs !== null) {
      rows = rows.filter((event) => {
        const t = event.occurred_at ? Date.parse(event.occurred_at) : NaN;
        return Number.isFinite(t) && t <= replayCutoffMs;
      });
    }
    // Advanced filters apply to the same fetched rows the markers use.
    if (minImportance !== "") {
      const floor = Number(minImportance);
      // Canonical importance only. This filter previously read
      // priority_score first, so "minimum importance" actually
      // filtered by operational priority. An event with no importance
      // score cannot be shown to meet the floor, so it is excluded -
      // deliberately, never by borrowing priority or severity.
      rows = rows.filter((event) => {
        const importance = pointImportanceScore(event);
        return importance !== null && importance >= floor;
      });
    }
    if (minConfidence !== "") {
      const floor = Number(minConfidence);
      rows = rows.filter((event) => (event.confidence ?? -1) >= floor);
    }
    if (countryFilter) {
      rows = rows.filter((event) => event.country_code === countryFilter);
    }
    return rows;
  }, [displayItems, replayActive, replayCutoffMs, minImportance, minConfidence, countryFilter]);
  const replayHiddenCount = displayItems.length - visibleItems.length;

  // Country options for the advanced filter come from the fetched set
  // (before the country filter itself is applied).
  const countryOptions = useMemo(() => {
    const byCode = new Map();
    for (const event of displayItems) {
      if (event.country_code && !byCode.has(event.country_code)) {
        byCode.set(event.country_code, event.country || event.country_code);
      }
    }
    return [...byCode.entries()]
      .map(([code, name]) => ({ code, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [displayItems]);

  // This is the honesty rule: a pin requires coordinates *and* a precision that
  // supports a point. Country-level rows are never given a synthetic position.
  const plottable = useMemo(
    () =>
      visibleItems
        .filter((event) => isPlottable(event))
        .map((event) => normalizeMapPoint(event)),
    [visibleItems]
  );

  // Country-precision events cannot be pins, but they *can* shade their
  // country. They are passed to the globe separately (polygonEvents) so the
  // map is never blank just because reporting is country-level.
  const shadingEvents = useMemo(
    () =>
      visibleItems
        .filter((event) => event.country_code)
        .map((event) => normalizeMapPoint(event)),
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
    setSelectedCountryLocal(null);
    setSelected(point);
    setPanelOpen(true);
    if (point?.latitude != null && point?.longitude != null) {
      setFocusPoint({ ...point, nonce: Date.now() });
    }
  }, []);

  // Select an event from any list: prefer its map point (pin or
  // disclosed country dot) so the camera and panel respond; unlocated
  // events open their details directly - never an invented location.
  const selectFromList = useCallback(
    (event) => {
      const point = globeEvents.find((candidate) => candidate.id === event.id);
      if (point) {
        selectPoint(point);
      } else if (event.latitude != null && event.longitude != null) {
        selectPoint(event);
      } else {
        onSelectEvent?.(event);
      }
    },
    [globeEvents, selectPoint, onSelectEvent]
  );

  const selectCountryLocal = useCallback((country) => {
    if (!country?.code) return;
    setSelected(null);
    setSelectedCluster(null);
    setSelectedCountryLocal({ code: country.code, name: country.name || country.country || country.code });
    setPanelOpen(true);
  }, []);

  const handleGlobeSelect = useCallback(
    (event) => {
      if (event?.is_cluster) {
        setSelectedCluster(event);
        setPanelOpen(true);
        return;
      }
      if (event?.is_country_aggregate) {
        selectCountryLocal({ code: event.country_code, name: event.country });
        return;
      }
      // Selecting a marker keeps the user on the map: the right panel
      // becomes the event's intelligence panel and the camera centres.
      selectPoint(event);
    },
    [selectCountryLocal, selectPoint]
  );

  // Full event detail for the selection panel (existing /events/{id}).
  const detail = useApiResource(
    () => (selected?.id ? getEvent(selected.id) : Promise.resolve(null)),
    [selected?.id]
  );
  // useApiResource keeps the previous event's data while the next one
  // loads: only trust detail that belongs to the current selection, so
  // the panel never shows event A's summary under event B's title.
  const detailEvent =
    detail.data && selected && detail.data.id === selected.id ? detail.data : null;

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
    setMinImportance("");
    setMinConfidence("");
    setCountryFilter("");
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
    if (minImportance !== "") chips.push({ id: "importance", label: `Importance ≥ ${minImportance}`, clear: () => setMinImportance("") });
    if (minConfidence !== "") chips.push({ id: "confidence", label: `Confidence ≥ ${minConfidence}`, clear: () => setMinConfidence("") });
    if (countryFilter) chips.push({ id: "country", label: `Country: ${countryOptions.find((option) => option.code === countryFilter)?.name || countryFilter}`, clear: () => setCountryFilter("") });
    if (!allLayersOn) chips.push({ id: "layers", label: `${enabledLayers.length}/${MAP_LAYERS.length} layers`, clear: () => setEnabledLayers(ALL_LAYER_IDS) });
    if (replayActive) chips.push({ id: "replay", label: "Time replay active", clear: () => { setReplayDays(null); setPlaying(false); } });
    return chips;
  }, [scope, precision, category, minSeverity, minImportance, minConfidence, countryFilter, countryOptions, allLayersOn, enabledLayers.length, replayActive]);

  const handleCountry = useCallback(
    (country) => {
      if (mode === "weather") {
        onSelectWeather?.(country);
        return;
      }
      // Geographic selection stays on the map: the right panel shows
      // the country's intelligence; the full country page is one
      // explicit click away from there.
      selectCountryLocal(country);
    },
    [mode, onSelectWeather, selectCountryLocal]
  );

  const selectedCountryEvents = useMemo(
    () =>
      selectedCountryLocal
        ? visibleItems.filter((event) => event.country_code === selectedCountryLocal.code)
        : [],
    [visibleItems, selectedCountryLocal]
  );
  const selectedShadingRow = useMemo(
    () =>
      selectedCountryLocal
        ? effectiveShading.find((row) => row.country_code === selectedCountryLocal.code) || null
        : null,
    [effectiveShading, selectedCountryLocal]
  );

  const zoomBy = useCallback((dir) => {
    setZoomSignal({ dir, nonce: Date.now() });
  }, []);

  return (
    <div className="ws-view ws-map ws-map-view">
      <header className="ws-view-head">
        <div className="ws-title-block">
          <p className="eyebrow">GEOINT WORKSPACE</p>
          <h1>{mode === "weather" ? "Weather layer" : "Global event map"}</h1>
        </div>
        <div className="ws-head-meta">
          <WeatherModeToggle mode={mode} onChange={onModeChange} />
          <UpdatedAt value={layer.updatedAt} loading={layer.loading} />
        </div>
      </header>

      {mode === "events" && (
        <div>
          <div className="ws-filter-bar" aria-label="Map filters">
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
            <button
              type="button"
              className="ws-button"
              aria-expanded={showAdvanced}
              onClick={() => setShowAdvanced((value) => !value)}
            >
              <Icon name="sliders" size={14} /> Advanced filters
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
            <button type="button" className="ws-button" onClick={layer.reload}>Refresh</button>
          </div>

          {showAdvanced && (
            <div className="ws-filter-popover" aria-label="Advanced filters">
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
                <span>Min importance</span>
                <input
                  type="number" min="0" max="10" step="0.5" value={minImportance}
                  onChange={(event) => setMinImportance(event.target.value)}
                />
              </label>
              <label className="ws-field ws-field-narrow">
                <span>Min confidence (0–1)</span>
                <input
                  type="number" min="0" max="1" step="0.05" value={minConfidence}
                  onChange={(event) => setMinConfidence(event.target.value)}
                />
              </label>
              <label className="ws-field">
                <span>Country</span>
                <select value={countryFilter} onChange={(event) => setCountryFilter(event.target.value)}>
                  <option value="">All countries</option>
                  {countryOptions.map((option) => (
                    <option key={option.code} value={option.code}>{option.name}</option>
                  ))}
                </select>
              </label>
              <p className="ws-muted ws-small">
                Importance, confidence and country apply to the fetched window and update
                markers, clusters, heatmap, shading, the event list and panel statistics
                together. Scope, precision, severity, category and window query the backend.
              </p>
            </div>
          )}

          {activeFilterChips.length > 0 && (
            <div className="ws-filter-head" style={{ marginTop: 8 }}>
              <span className="ws-chip-row" aria-label="Active filters">
                {activeFilterChips.map((chip) => (
                  <button key={chip.id} type="button" className="ws-chip" onClick={chip.clear} title="Remove this filter">
                    {chip.label} ×
                  </button>
                ))}
              </span>
              <button type="button" className="ws-button" onClick={clearFilters}>Clear all filters</button>
            </div>
          )}
        </div>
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

      <div className={panelOpen ? "ws-map-grid" : "ws-map-grid is-panel-collapsed"}>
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
              selectedCountryCode={selectedCountryLocal?.code || selectedCountryCode}
              heatmap={heatmap}
              focusEvent={focusPoint}
              resetSignal={globeResetKey}
              selectedId={selected?.id ?? null}
              boundaries={boundaries}
              zoomSignal={zoomSignal}
            />
          ) : (
            <FlatMap
              mode={mode}
              events={globeEvents}
              polygonEvents={shadingEvents}
              weather={weather || []}
              onSelectEvent={handleGlobeSelect}
              onSelectCountry={handleCountry}
              selectedCountryCode={selectedCountryLocal?.code || selectedCountryCode}
              heatmap={heatmap}
              focusPoint={focusPoint}
              resetSignal={flatResetSignal}
              selectedId={selected?.id ?? null}
              boundaries={boundaries}
              zoomSignal={zoomSignal}
            />
          )}
          <MapToolbar
            viewMode={viewMode}
            onViewMode={setViewMode}
            onZoomIn={() => zoomBy("in")}
            onZoomOut={() => zoomBy("out")}
            onReset={resetView}
            onFullscreen={toggleFullscreen}
            heatmap={heatmap}
            onToggleHeatmap={() => setHeatmap((value) => !value)}
            clustering={clustering}
            onToggleClustering={() => { setClustering((value) => !value); setSelectedCluster(null); }}
            showLegend={showLegend}
            onToggleLegend={() => setShowLegend((value) => !value)}
            onLocate={locateSelected}
            canLocate={Boolean(selected)}
            boundaries={boundaries}
            onToggleBoundaries={() => setBoundaries((value) => !value)}
            enabledLayers={enabledLayers}
            onToggleLayer={toggleLayer}
            layerStats={layerStats}
          />
          {!panelOpen && (
            <button
              type="button"
              className="ws-intel-reopen"
              onClick={() => setPanelOpen(true)}
              aria-expanded={false}
            >
              <Icon name="panelRight" size={15} /> Intelligence
            </button>
          )}
          {showLegend && mode === "events" && (
            <div className="ws-map-legend" aria-label="Marker legend">
              <strong>Colour = severity</strong> <span className="ws-legend-dot" style={{ background: "#ff5d7a" }} /> Critical <span className="ws-legend-dot" style={{ background: "#ff9f43" }} /> High <span className="ws-legend-dot" style={{ background: "#ffd166" }} /> Moderate <span className="ws-legend-dot" style={{ background: "#36b8ff" }} /> Low <span className="ws-legend-dot" style={{ background: "#7d93a8" }} /> Minimal <span className="ws-legend-dot" style={{ background: "#4b5f73" }} /> Unassessed (no severity reported — not low) · <span className="ws-legend-sky" /> country-level (display anchor) · <span className="ws-legend-ring" /> ring = importance ≥ 7 · <strong>Size = importance</strong> (unscored events use the baseline size)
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
              <Icon name={playing ? "pause" : "play"} size={13} /> {playing ? "Pause" : "Play"}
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

        {mode === "events" && visibleItems.length > 0 && (
          <div className="ws-events-drawer">
            <button
              type="button"
              className="ws-events-drawer-head"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen((value) => !value)}
            >
              <Icon name="events" size={15} />
              Events in this view ({formatNumber(visibleItems.length)})
              <span className="ws-muted ws-small">same filters as the map · {drawerOpen ? "hide" : "show"}</span>
            </button>
            {drawerOpen && (
              <div className="ws-events-drawer-body">
                <ul className="ws-view-list">
                  {visibleItems.slice(0, 30).map((event) => (
                    <li key={event.id} className={selected?.id === event.id ? "is-selected" : ""}>
                      <button
                        type="button"
                        className="ws-rank-link"
                        aria-current={selected?.id === event.id || undefined}
                        onClick={() => selectFromList(event)}
                      >
                        {event.title}
                      </button>
                      <span className="ws-muted ws-small">
                        {(event.category || "unclassified").replace(/_/g, " ")} · {event.country || event.location_text || "location not specified"} · sev {formatNumber(pointSeverity(event), 1)} · imp {formatNumber(pointImportanceScore(event), 1)} · pri {formatNumber(pointPriorityScore(event), 1)} · {formatDateTime(event.occurred_at)}
                      </span>
                    </li>
                  ))}
                </ul>
                {visibleItems.length > 30 && (
                  <p className="ws-muted ws-small">
                    Showing 30 of {formatNumber(visibleItems.length)} — open the Event Explorer for the full filtered list.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
        </div>

{panelOpen && (
        <aside className={selected || selectedCluster || selectedCountryLocal ? "ws-map-aside is-sheet" : "ws-map-aside"}>
          <div className="ws-intel-head">
            <strong>
              Intelligence ·{" "}
              <span className="ws-intel-context">
                {selected ? "Event" : selectedCluster ? "Cluster" : selectedCountryLocal ? "Country" : "Global"}
              </span>
            </strong>
            <span>
              {selected && (
                <button type="button" className="ws-intel-collapse" onClick={detail.reload} title="Reload event detail">
                  Refresh
                </button>
              )}
              <button
                type="button"
                className="ws-intel-collapse"
                aria-label="Collapse intelligence panel"
                onClick={() => setPanelOpen(false)}
              >
                <Icon name="panelRight" size={15} />
              </button>
            </span>
          </div>
          <MapIntelPanel
            mode={mode}
            days={days}
            selected={selected}
            detailEvent={detailEvent}
            detailLoading={detail.loading}
            detailError={detail.error}
            onRetryDetail={detail.reload}
            onBackFromEvent={() => { setSelected(null); setSelectedCluster(null); }}
            onOpenInvestigation={(event) => onSelectEvent?.(event)}
            onOpenRelated={(eventId) => onSelectEvent?.({ id: eventId })}
            selectedCluster={selectedCluster}
            onCloseCluster={() => setSelectedCluster(null)}
            onOpenClusterEvent={(event) => onSelectEvent?.({ id: event.id, event })}
            onZoomCluster={(cluster) => {
              if (cluster?.latitude != null && cluster?.longitude != null) {
                setFocusPoint({ latitude: cluster.latitude, longitude: cluster.longitude, nonce: Date.now() });
              }
            }}
            selectedCountry={selectedCountryLocal}
            countryEvents={selectedCountryEvents}
            shadingRow={selectedShadingRow}
            onBackFromCountry={() => setSelectedCountryLocal(null)}
            onOpenCountryPage={(country) => onSelectCountry?.(country)}
            onSelectPoint={selectFromList}
            visibleItems={visibleItems}
            plottableCount={plottable.length}
            countryPointsCount={countryPoints.length}
            countryLevel={countryLevel}
            unknownLocationCount={unknownLocation.length}
            topCountries={topCountries}
            onSelectCountryRow={selectCountryLocal}
            spatial={spatial}
            replayActive={replayActive}
            backendCoverage={displayData?.coverage || null}
            effectiveShading={effectiveShading}
            onShadingCountry={selectCountryLocal}
            scope={scope}
            rowsFetched={displayItems.length}
            rowsCap={fallbackActive ? 500 : 2000}
            layersOn={enabledLayers.length}
            layersTotal={MAP_LAYERS.length}
            clusterCount={clusterPoints.length}
            legendNote={layer.data?.legend?.note}
            showEmpty={displayItems.length === 0 && !layer.loading && !layer.error}
            majorDefinition={layer.data?.major_definition}
          />
        </aside>
        )}
      </div>

      {weatherLoading && <p className="ws-muted">Loading weather layer…</p>}
    </div>
  );
}
