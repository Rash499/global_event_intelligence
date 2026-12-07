import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";

// Lazy map surfaces (frontend performance Phase 2): statically importing
// the globe pulled three/globe.gl into the initial bundle's preload
// set. Both surfaces now load on demand when the map renders; the
// toolbar and panels around them stay in the MapView chunk.
const Globe = lazy(() => import("../Globe.jsx"));
const FlatMap = lazy(() => import("../globe/FlatMap.jsx"));
import MapToolbar from "./map/MapToolbar.jsx";
import MapIntelPanel from "./map/MapIntelPanel.jsx";
import MapDock from "./map/MapDock.jsx";
import OverviewView from "./OverviewView.jsx";
import { Icon } from "../shell/icons.jsx";
import WeatherModeToggle from "../weather/WeatherModeToggle.jsx";
import useApiResource from "../../hooks/useApiResource";
import { getEvent, getMapEvents, getRealtimeHeatmap, getSpatialConvergence } from "../../services/api.jsx";
import { resyncRealtime, useRealtimeFeed } from "../../realtime/useRealtimeFeed";
import { SEVERITY_BANDS, formatCount, formatNumber, isPlottable } from "../../services/format.jsx";
import { PALETTE } from "../../services/palette.jsx";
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

/** Convert an ISO instant to the local value a datetime-local input uses. */
function toLocalInputValue(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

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
  // The map is deliberately a single-surface workspace. Event and country
  // intelligence route to their dedicated pages rather than appearing here.
  // The legacy dock remains mounted for existing data panels but is hidden
  // by the map-only layout; event markers now navigate directly to detail.
  const showMapIntel = true;
  const [panelOpen, setPanelOpen] = useState(
    () => typeof window === "undefined" || window.innerWidth >= 1024
  );
  // Which dock panel is showing. Separate from panelOpen so collapsing and
  // reopening the dock returns the analyst to the tab they were reading.
  const [dockTab, setDockTab] = useState("intel");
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
  const canvasRef = useRef(null);
  // Dual map surface (worldmonitor pattern): 3D globe or flat 2D map, same
  // data and click routing either way.
  const [viewMode, setViewMode] = useState("globe");
  // Flat-map viewport bounds for viewport-aware loading (null = full
  // world). Only the flat map reports bounds; the globe camera does not
  // map cleanly to a rectangle, so the globe always loads the window.
  const [mapViewport, setMapViewport] = useState(null);
  const activeBounds = viewMode === "flat" ? mapViewport : null;
  // Phase 5: live vs historical timeline. In historical mode the map
  // shows a stored start/end window and live socket updates are held
  // (never merged over history); returning to live resyncs via the
  // missed-update recovery endpoint before resuming live merges.
  const [timelineMode, setTimelineMode] = useState("live");
  const [historicalEnd, setHistoricalEnd] = useState(() => new Date().toISOString());
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const heldVersionRef = useRef(0);
  // Ids that arrived live recently: only these get the arrival ring.
  const [arrivals, setArrivals] = useState({});
  const feed = useRealtimeFeed();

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

  // Historical window: the chosen end minus the selected window
  // length. Sent as explicit start/end so the backend serves stored
  // events as they were, not a rolling window ending now.
  const histWindow = useMemo(() => {
    if (timelineMode !== "historical") return null;
    const end = new Date(historicalEnd);
    if (Number.isNaN(end.getTime())) return null;
    const start = new Date(end.getTime() - days * 24 * 3600 * 1000);
    return { start: start.toISOString(), end: end.toISOString() };
  }, [timelineMode, historicalEnd, days]);

  const layer = useApiResource(
    (signal) =>
      getMapEvents(
        {
          days,
          precision,
          limit: 2000,
          ...(histWindow ? { start: histWindow.start, end: histWindow.end } : {}),
          ...(scope === "major" ? { major_only: true } : {}),
          ...(categoriesParam !== null ? { categories: categoriesParam } : {}),
          ...(category ? { category } : {}),
          ...(minSeverity !== "" ? { min_severity: Number(minSeverity) } : {}),
          ...(activeBounds ? activeBounds : {}),
        },
        signal
      ),
    [days, precision, category, minSeverity, scope, categoriesParam, histWindow, activeBounds]
  );

  const items = layer.data?.items || [];

  // If the major scope matches nothing in the window, an empty globe helps
  // nobody. Fall back to all events in the same window and say so plainly
  // (fallbackActive drives the banner + coverage labels below).
  const majorEmpty =
    scope === "major" && !layer.loading && !layer.error && items.length === 0;
  const fallbackLayer = useApiResource(
    (signal) =>
      getMapEvents(
        {
          days,
          precision,
          limit: 500,
          ...(histWindow ? { start: histWindow.start, end: histWindow.end } : {}),
          ...(categoriesParam !== null ? { categories: categoriesParam } : {}),
          ...(category ? { category } : {}),
          ...(minSeverity !== "" ? { min_severity: Number(minSeverity) } : {}),
        },
        signal
      ),
    [days, precision, category, minSeverity, categoriesParam, histWindow],
    { enabled: majorEmpty }
  );
  const fallbackActive = majorEmpty && (fallbackLayer.data?.items || []).length > 0;
  const displayItems = fallbackActive ? fallbackLayer.data.items : items;
  const displayData = fallbackActive ? fallbackLayer.data : layer.data;

  // Phase 5 live merge: socket updates are layered over the fetched
  // window without refetching it. Updates replace rows in place,
  // creations prepend (subject to the same server-side filter
  // context), withdrawals remove. In historical mode nothing is
  // merged — history is never overwritten by live traffic.
  const mergedItems = useMemo(() => {
    if (timelineMode !== "live") return displayItems;
    const withdrawn = new Set(feed.withdrawnIds);
    let rows = displayItems.filter((row) => !withdrawn.has(row.id));
    const liveById = new Map(feed.liveEvents.map((event) => [event.id, event]));
    rows = rows.map((row) =>
      liveById.has(row.id) ? { ...row, ...liveById.get(row.id) } : row
    );
    const known = new Set(rows.map((row) => row.id));
    const layerCategories = categoriesParam === null ? null : categoriesForLayers(enabledLayers);
    const fresh = feed.liveEvents.filter(
      (event) =>
        !known.has(event.id) &&
        !withdrawn.has(event.id) &&
        (!category || event.category === category) &&
        (layerCategories === null || layerCategories.includes(event.category)) &&
        (minSeverity === "" || (event.severity ?? -1) >= Number(minSeverity))
    );
    return [
      ...fresh.slice(0, 100).map((event) => ({
        ...event,
        is_new_arrival: Boolean(arrivals[event.id]),
      })),
      ...rows,
    ];
  }, [displayItems, feed.liveEvents, feed.withdrawnIds, timelineMode, category, categoriesParam, enabledLayers, minSeverity, arrivals]);

  // Track fresh arrivals (they alone get the one-shot arrival ring)
  // and prune the marks after ~20 seconds.
  useEffect(() => {
    if (timelineMode !== "live") return;
    const fetchedIds = new Set(displayItems.map((row) => row.id));
    setArrivals((current) => {
      const next = { ...current };
      let changed = false;
      for (const event of feed.liveEvents) {
        if (!fetchedIds.has(event.id) && !next[event.id]) {
          next[event.id] = Date.now();
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [feed.liveEvents, displayItems, timelineMode]);

  useEffect(() => {
    if (!Object.keys(arrivals).length) return undefined;
    const timer = setInterval(() => {
      setArrivals((current) => {
        const cutoff = Date.now() - 20000;
        const next = Object.fromEntries(
          Object.entries(current).filter(([, at]) => at > cutoff)
        );
        return Object.keys(next).length === Object.keys(current).length ? current : next;
      });
    }, 5000);
    return () => clearInterval(timer);
  }, [arrivals]);

  // Historical playback: advance the window end in 6-hour steps.
  useEffect(() => {
    if (!playing || timelineMode !== "historical") return undefined;
    const timer = setInterval(() => {
      setHistoricalEnd((current) => {
        const next = new Date(new Date(current).getTime() + 6 * 3600 * 1000 * speed);
        if (next >= new Date()) {
          setPlaying(false);
          return new Date().toISOString();
        }
        return next.toISOString();
      });
    }, 1500);
    return () => clearInterval(timer);
  }, [playing, timelineMode, speed]);

  // Country heat (weighted scores from persisted records) is fetched
  // only while the heatmap is on.
  const heat = useApiResource(
    () => getRealtimeHeatmap({ days, ...(category ? { category } : {}) }),
    [days, category],
    { enabled: heatmap && mode === "events" && typeof getRealtimeHeatmap === "function" }
  );

  const enterHistorical = useCallback(() => {
    heldVersionRef.current = feed.liveVersion;
    setPlaying(false);
    setTimelineMode("historical");
    setHistoricalEnd(new Date().toISOString());
  }, [feed.liveVersion]);

  const returnToLive = useCallback(async () => {
    setPlaying(false);
    setTimelineMode("live");
    await resyncRealtime();
    layer.reload();
  }, [layer]);

  const stepHistorical = useCallback((hours) => {
    setHistoricalEnd((current) => {
      const next = new Date(new Date(current).getTime() + hours * 3600 * 1000);
      return (next > new Date() ? new Date() : next).toISOString();
    });
  }, []);

  const visibleItems = useMemo(() => {
    let rows = mergedItems;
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
  }, [mergedItems, minImportance, minConfidence, countryFilter]);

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
  const effectiveShading = shading;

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
        setSelectedCluster(null);
        if (event.latitude != null && event.longitude != null) {
          setFocusPoint({ latitude: event.latitude, longitude: event.longitude, nonce: Date.now() });
        }
        return;
      }
      if (event?.is_country_aggregate) {
        onSelectCountry?.({ code: event.country_code, name: event.country });
        return;
      }
      // Event intelligence belongs on its own investigation page, not in
      // a sidebar dock beside the map.
      onSelectEvent?.(event);
    },
    [onSelectEvent, onSelectCountry]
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
    return chips;
  }, [scope, precision, category, minSeverity, minImportance, minConfidence, countryFilter, countryOptions, allLayersOn, enabledLayers.length]);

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

  {/* Dock tabs. "Intel" is the existing MapIntelPanel (rendered as the
      dock's children so its props stay untouched). "Events" is the
      existing in-view list, moved here from under the canvas so the dock
      and the list cannot show different slices of the same filter set. */}
  const dockTabs = [];
  if (mode === "events") {
    dockTabs.push({
      id: "events",
      label: "Events",
      count: visibleItems.length,
      content: () => (
        <div className="ws-events-drawer-body">
          {visibleItems.length === 0 ? (
            <p className="ws-muted ws-small">No events match the current filters.</p>
          ) : (
            <>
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
            </>
          )}
        </div>
      ),
    });
  }
  dockTabs.push({ id: "intel", label: "Intel" });
  dockTabs.unshift({
    id: "summary",
    label: "Summary",
    // The existing Overview view, unchanged, minus its page header: the dock
    // already provides the heading, and a second h1 inside a tabpanel would
    // break the heading order.
    content: () => (
      <div className="ws-dock-summary">
        <OverviewView onSelectEvent={(event) => onSelectEvent?.(event)} />
      </div>
    ),
  });

  return (
    <main id="main-content" tabIndex={-1} className="ws-view ws-map ws-map-view">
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
            <fieldset className="ws-segmented">
              <legend>Window</legend>
              {[1, 7, 30].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={days === preset}
                  className={days === preset ? "is-active" : ""}
                  onClick={() => setDays(preset)}
                >
                  {preset === 1 ? "24h" : `${preset}d`}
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

          <div className="ws-live-timeline" aria-label="Timeline mode">
            <fieldset className="ws-segmented">
              <legend>Timeline</legend>
              <button
                type="button"
                aria-pressed={timelineMode === "live"}
                className={timelineMode === "live" ? "is-active" : ""}
                onClick={returnToLive}
              >
                Live
              </button>
              <button
                type="button"
                aria-pressed={timelineMode === "historical"}
                className={timelineMode === "historical" ? "is-active" : ""}
                onClick={enterHistorical}
              >
                Historical
              </button>
            </fieldset>
            {timelineMode === "historical" ? (
              <>
                <label className="ws-field">
                  <span>As of (local time)</span>
                  <input
                    type="datetime-local"
                    value={toLocalInputValue(historicalEnd)}
                    onChange={(event) => {
                      const next = new Date(event.target.value);
                      if (!Number.isNaN(next.getTime())) setHistoricalEnd(next.toISOString());
                    }}
                  />
                </label>
                <button type="button" className="ws-button" onClick={() => stepHistorical(-6)}>−6h</button>
                <button
                  type="button"
                  className="ws-button"
                  aria-pressed={playing}
                  onClick={() => setPlaying((value) => !value)}
                >
                  {playing ? "Pause" : "Play"}
                </button>
                <button type="button" className="ws-button" onClick={() => stepHistorical(6)}>+6h</button>
                <label className="ws-field ws-field-narrow">
                  <span>Speed</span>
                  <select value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
                    <option value={1}>1×</option>
                    <option value={2}>2×</option>
                    <option value={4}>4×</option>
                  </select>
                </label>
                <span className="ws-muted ws-small" role="status">
                  Historical view — live updates paused
                  {feed.liveVersion > heldVersionRef.current
                    ? ` (${feed.liveVersion - heldVersionRef.current} held)`
                    : ""}
                </span>
                <button type="button" className="ws-button" onClick={returnToLive}>
                  Return to live
                </button>
              </>
            ) : (
              <span className="ws-muted ws-small" role="status">
                {feed.status === "live"
                  ? "Live — the globe and feed update as events are processed"
                  : `Real-time feed: ${feed.status}`}
              </span>
            )}
          </div>
        </div>
      )}

      {fallbackActive && (
        <p className="ws-inline-note" role="status">
          No major events ({layer.data?.major_definition || "severity ≥ 6.5 or importance ≥ 8"}) were stored in the
          last {days} days, so the map is showing all events in that window instead. Collect more data or widen
          the window to see major events here.
        </p>
      )}


      <div className={panelOpen ? "ws-map-grid" : "ws-map-grid is-panel-collapsed"}>
        <div className="ws-map-main">
        <div className="ws-map-canvas" ref={canvasRef}>
          <Suspense
            fallback={
              <div className="globe-stage" role="status">
                Loading map…
              </div>
            }
          >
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
              onViewportChange={setMapViewport}
            />
          )}
          </Suspense>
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
          {showMapIntel && !panelOpen && (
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
              {/* Swatches derive from the canonical SEVERITY_BANDS palette
                  (QA Phase 4): hardcoded hexes here had drifted from the
                  colours markers actually paint. */}
              <strong>Colour = severity</strong>
              {SEVERITY_BANDS.map((band) => (
                <span key={band.key}>
                  {" "}
                  <span className="ws-legend-dot" style={{ background: band.colour }} /> {band.label}
                </span>
              ))}{" "}
              <span className="ws-legend-dot" style={{ background: PALETTE.sevUnassessed }} /> Unassessed (no severity reported — not low) · <span className="ws-legend-sky" /> country-level (display anchor) · <span className="ws-legend-ring" /> ring = importance ≥ 7 · <strong>Size = importance</strong> (unscored events use the baseline size)
              {heatmap && <div className="ws-legend-note">Heatmap brightness = number of located events (reporting density), not severity.</div>}
            </div>
          )}
          {heatmap && mode === "events" && (
            <div className="ws-heat-panel" aria-label="Country heat scores">
              <div className="ws-heat-head">
                <strong>Country heat</strong>
                <button type="button" className="ws-button" onClick={() => setHeatmap(false)}>
                  Reset
                </button>
              </div>
              <p className="ws-heat-note">
                Weighted from stored events — importance × confidence × recency × independent
                corroboration. Duplicated reports never inflate a score.
              </p>
              {heat.loading ? (
                <p className="ws-muted ws-small">Loading heat scores…</p>
              ) : heat.error ? (
                <p className="ws-muted ws-small">Heat scores unavailable right now.</p>
              ) : (heat.data?.countries || []).length === 0 ? (
                <p className="ws-muted ws-small">No country data in this window.</p>
              ) : (
                <ul className="ws-heat-list">
                  {heat.data.countries.slice(0, 8).map((row) => (
                    <li key={row.country_code}>
                      <button
                        type="button"
                        onClick={() =>
                          selectCountryLocal({ code: row.country_code, name: row.country })
                        }
                      >
                        <span>{row.country || row.country_code}</span>
                        <span>
                          {Number(row.heat_score).toFixed(2)} · {row.active_events} active
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {layer.loading && <div className="map-loading" role="status">Loading map layer…</div>}
          {layer.error && (
            <div className="ws-map-overlay">
              <ErrorState error={layer.error} onRetry={layer.reload} title="Map layer unavailable" />
            </div>
          )}
          <div className="ws-map-scroll-hint" aria-hidden="true">
            {viewMode === "globe" ? "Scroll = page · Ctrl + scroll = zoom · drag = rotate" : "Scroll = page · drag = pan"}
          </div>
        </div>

        {showMapIntel && mode === "events" && visibleItems.length > 0 && dockTab !== "events" && (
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

{showMapIntel && panelOpen && (
        <MapDock
          className={selected || selectedCluster || selectedCountryLocal ? "is-sheet" : undefined}
          open={panelOpen}
          onOpenChange={setPanelOpen}
          context={selected ? "Event" : selectedCluster ? "Cluster" : selectedCountryLocal ? "Country" : "Global"}
          tabs={dockTabs}
          defaultTab="intel"
        >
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
        </MapDock>
        )}
      </div>

      {weatherLoading && <p className="ws-muted">Loading weather layer…</p>}
    </main>
  );
}
