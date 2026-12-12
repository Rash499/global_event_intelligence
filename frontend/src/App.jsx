import { lazy, Suspense, useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import AlertToast from "./components/AlertToast";
import LiveEventToasts from "./components/shell/LiveEventToasts.jsx";
import CriticalAlertToast from "./components/shell/CriticalAlertToast.jsx";
import AuthLanding from "./components/auth/AuthLanding";
import { useAuth } from "./components/auth/AuthContext";
import { InteractionProvider } from "./components/interactions/InteractionProvider";
import NavigationRail from "./components/shell/NavigationRail.jsx";
import WorkspaceHeader from "./components/shell/WorkspaceHeader.jsx";
import Footer from "./components/Footer";
import PageTransition from "./components/ui/PageTransition";
import ViewErrorBoundary from "./components/ui/ViewErrorBoundary";
import PageFrame from "./components/workspace/PageFrame";
import CommandPalette from "./components/workspace/CommandPalette";
import { ViewFallback } from "./components/ui/Skeleton";
import OverviewView from "./components/workspace/OverviewView";
import MapView from "./components/workspace/MapView";
import {
  deriveActiveView,
  deriveScreen,
  initialNavState,
  navReducer,
  navStateFromHash,
  navStateToHash,
} from "./navigation/workspaceNav";
import { getEvent, getGlobalWeather, getProviders, getAlerts, runIngestion } from "./services/api.jsx";
import { loadWorldGeoJSON } from "./services/worldGeoJson.jsx";

const EventInvestigation = lazy(() => import("./components/workspace/EventInvestigation"));
const EventsView = lazy(() => import("./components/workspace/EventsView"));
const CountriesView = lazy(() => import("./components/workspace/CountriesView"));
const EntitiesView = lazy(() => import("./components/workspace/EntitiesView"));
const SituationsView = lazy(() => import("./components/workspace/SituationsView"));
const CasesView = lazy(() => import("./components/workspace/CasesView"));
const AlertsView = lazy(() => import("./components/workspace/AlertsView"));
const ProvidersView = lazy(() => import("./components/workspace/ProvidersView"));
const ReportsView = lazy(() => import("./components/workspace/ReportsView"));
const EvaluationView = lazy(() => import("./components/workspace/EvaluationView"));
const SystemView = lazy(() => import("./components/workspace/SystemView"));
const HistoricalIntelligenceDashboard = lazy(() => import("./components/HistoricalIntelligenceDashboard"));
const AnalyticsOverviewView = lazy(() => import("./components/workspace/AnalyticsOverviewView"));
const AssistantView = lazy(() => import("./components/workspace/AssistantView"));
const WeatherDashboard = lazy(() => import("./components/weather/WeatherDashboard"));
const CountryMiniMap = lazy(() => import("./components/weather/CountryMiniMap"));

function getCountryCode(feature) {
  const candidates = [feature.properties?.ISO_A2, feature.properties?.ISO_A2_E];
  return candidates.find((code) => typeof code === "string" && /^[A-Z]{2,3}$/.test(code)) || null;
}
function getCountryName(feature) {
  return feature.properties?.NAME || feature.properties?.ADMIN || "Unknown";
}
function getBoundingBoxCenter(feature) {
  const coordinates = feature.geometry?.coordinates;
  if (!coordinates) return null;
  const points = [];
  const collect = (value) => {
    if (!Array.isArray(value)) return;
    if (value.length >= 2 && Number.isFinite(value[0]) && Number.isFinite(value[1])) {
      points.push(value);
      return;
    }
    value.forEach(collect);
  };
  collect(coordinates);
  if (!points.length) return null;
  const longitudes = points.map((point) => point[0]);
  const latitudes = points.map((point) => point[1]);
  return {
    latitude: (Math.min(...latitudes) + Math.max(...latitudes)) / 2,
    longitude: (Math.min(...longitudes) + Math.max(...longitudes)) / 2,
  };
}

/**
 * Weather needs anchor points per country. These are the geometric centres of
 * the loaded country polygons — used only to ask a weather API for a country's
 * conditions, never to represent where an *event* happened.
 */
async function loadWeatherLocations() {
  const geojson = await loadWorldGeoJSON();
  return (geojson.features || [])
    .map((feature) => {
      const code = getCountryCode(feature);
      const center = getBoundingBoxCenter(feature);
      if (!code || !center) return null;
      return { country_code: code, country: getCountryName(feature), ...center };
    })
    .filter(Boolean);
}

const PAGE_TITLES = {
  map: "Global Map",
  overview: "Overview",
  events: "Events",
  event: "Event Investigation",
  countries: "Countries",
  country: "Country Intelligence",
  entities: "Entities",
  historical: "Historical Intelligence",
  analytics: "Analytics Overview",
  assistant: "AI Assistant",
  situations: "Situations",
  cases: "Cases",
  alerts: "Alerts",
  providers: "Providers",
  reports: "Reports",
  evaluation: "Evaluation",
  system: "System",
  "weather-detail": "Weather Brief",
};

function IntelligenceWorkspace({ user, onLogout }) {
  const [nav, dispatch] = useReducer(navReducer, initialNavState, (initial) =>
    typeof window !== "undefined" ? navStateFromHash(window.location.hash) || initial : initial
  );
  const { mode, selectedCountry, selectedWeather, selectedEventId, page } = nav;

  const [weather, setWeather] = useState([]);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState("");
  const [collecting, setCollecting] = useState(false);
  const [status, setStatus] = useState("");
  const [eventAlert, setEventAlert] = useState("");
  const [providerHealth, setProviderHealth] = useState(null);
  const [alertCount, setAlertCount] = useState(0);
  const [criticalAlert, setCriticalAlert] = useState(null);
  const seenAlertIds = useRef(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [pendingEvent, setPendingEvent] = useState(null);
  const automaticCollectionStarted = useRef(false);

  const loadWeather = useCallback(async () => {
    if (weather.length) return;
    setWeatherLoading(true);
    setWeatherError("");
    try {
      const locations = await loadWeatherLocations();
      const data = await getGlobalWeather(locations);
      setWeather(data.locations || []);
    } catch (error) {
      console.error("Failed to load global weather:", error);
      setWeatherError("Weather data could not be loaded. Check the FastAPI weather endpoint and world.geojson.");
    } finally {
      setWeatherLoading(false);
    }
  }, [weather.length]);

  useEffect(() => {
    if (mode === "weather") loadWeather();
  }, [mode, loadWeather]);

  const refreshOperationalState = useCallback(async () => {
    try {
      const [providers, alerts] = await Promise.all([getProviders(), getAlerts("new")]);
      setProviderHealth(providers.by_status || null);
      const newAlerts = alerts.items || [];
      setAlertCount(newAlerts.length);
      const currentIds = new Set(newAlerts.map((item) => item.id));
      if (seenAlertIds.current) {
        const critical = newAlerts.find((item) => !seenAlertIds.current.has(item.id) && Number(item.severity) >= 8.5);
        if (critical) setCriticalAlert(critical);
      }
      seenAlertIds.current = currentIds;
    } catch (error) {
      // Health is advisory chrome: a failure here must not break the workspace.
      console.error("Provider/alert summary unavailable:", error);
      setProviderHealth(null);
    }
  }, []);

  useEffect(() => {
    refreshOperationalState();
    const timer = window.setInterval(refreshOperationalState, 120000);
    return () => window.clearInterval(timer);
  }, [refreshOperationalState]);

  useEffect(() => {
    if (automaticCollectionStarted.current) return;
    automaticCollectionStarted.current = true;
    refreshOperationalState();
  }, [refreshOperationalState]);

  // Ctrl/Cmd-K opens the command palette from anywhere in the workspace.
  useEffect(() => {
    const onKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((value) => !value);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const collectEvents = useCallback(async () => {
    setCollecting(true);
    setStatus("Collecting from configured providers…");
    try {
      const result = await runIngestion();
      const count = Number(result?.events_created) || 0;
      const failures = (result?.providers || []).filter(
        (provider) => provider.status && !["healthy", "idle"].includes(provider.status)
      );
      if (count > 0) setEventAlert(`${count} new ${count === 1 ? "event" : "events"} detected`);
      setStatus(
        count
          ? `Collection complete: ${count} ${count === 1 ? "event" : "events"} added.`
          : "Collection completed. No new events were created."
      );
      if (failures.length) {
        setStatus(
          (previous) =>
            `${previous} ${failures.length} provider(s) reported problems — see Providers for details.`
        );
      }
      await refreshOperationalState();
    } catch (error) {
      console.error(error);
      const detail = error?.response?.data?.detail;
      setStatus(detail || "Collection failed. Check the backend logs and provider health.");
    } finally {
      setCollecting(false);
    }
  }, [refreshOperationalState]);

  const handleCountrySelect = (country) => {
    if (mode === "weather") {
      const item = weather.find((entry) => entry.country_code === (country.code || country.country_code));
      if (item) dispatch({ type: "selectWeather", weather: item });
      return;
    }
    dispatch({ type: "selectCountry", country });
  };

  const openEvent = useCallback(async (payload) => {
    const id = typeof payload === "number" ? payload : payload?.id;
    if (!id) return;
    if (payload?.event) {
      dispatch({ type: "selectEvent", event: payload.event });
      return;
    }
    // Navigation needs an id even before the detail request resolves, so the
    // shell renders the investigation view with its own loading state.
    dispatch({ type: "selectEvent", event: { id } });
    try {
      const full = await getEvent(id);
      setPendingEvent(full);
    } catch (error) {
      console.error("Could not prefetch event", id, error);
    }
  }, []);

  const navigate = useCallback((target, context = {}) => {
    if (target === "country" || (context.country && target === "countries")) {
      const code = context.country || context.code;
      dispatch({ type: "selectCountry", country: { code, name: context.name } });
      return;
    }
    if (target === "event" && context.id) {
      openEvent({ id: context.id });
      return;
    }
    dispatch({ type: "navigate", page: target, filters: context });
  }, [openEvent]);

  // --- URL synchronisation -------------------------------------------------
  // The address bar always names the current page (#/analytics,
  // #/country/JP, #/event/123). The reducer stays the source of truth:
  // state changes write the URL, back/forward and shared links restore
  // state from it. Hash routes keep this working on any static host.
  const lastHashRef = useRef(null);
  const urlWrittenRef = useRef(false);
  useEffect(() => {
    const hash = navStateToHash(nav);
    if (hash === lastHashRef.current) return;
    lastHashRef.current = hash;
    if (window.location.hash === hash) return;
    if (!urlWrittenRef.current) {
      window.history.replaceState(null, "", hash);
      urlWrittenRef.current = true;
    } else {
      window.history.pushState(null, "", hash);
    }
  }, [nav]);

  useEffect(() => {
    const onLocationChange = () => {
      const restored = navStateFromHash(window.location.hash);
      if (!restored) return; // not a route hash (e.g. the #main-content skip link)
      const canonical = navStateToHash(restored);
      if (canonical === lastHashRef.current) return;
      lastHashRef.current = canonical;
      urlWrittenRef.current = true;
      dispatch({ type: "restore", state: restored });
    };
    window.addEventListener("popstate", onLocationChange);
    window.addEventListener("hashchange", onLocationChange);
    return () => {
      window.removeEventListener("popstate", onLocationChange);
      window.removeEventListener("hashchange", onLocationChange);
    };
  }, []);

  const screen = deriveScreen(nav);
  const activeView = deriveActiveView(nav);

  useEffect(() => {
    document.title = `${PAGE_TITLES[screen] || "Workspace"} · Global Event Intelligence`;
  }, [screen]);
  const selectedEvent = nav.selectedEvent;

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  // The map workspace fills the available viewport: no footer or page
  // scroll, and the canvas uses the space below the map controls.
  const isMapWorkspace = screen === "map";

  const chrome = (content) => (
    <div className={isMapWorkspace ? "app-root is-map" : "app-root"}>
      {/* Bypass block (A11Y-03): first Tab stop; jumps past the header
          and navigation rail into the view's <main>. */}
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      <WorkspaceHeader
        onNavigate={navigate}
        onOpenSearch={() => setPaletteOpen(true)}
        onCollect={collectEvents}
        collecting={collecting}
        providerHealth={providerHealth}
        alertCount={alertCount}
        onOpenEvent={openEvent}
        user={user}
        onLogout={onLogout}
        mobileNavOpen={mobileNavOpen}
        onToggleMobileNav={() => setMobileNavOpen((value) => !value)}
      />
      <div className="app-body">
        <NavigationRail
          activeView={activeView}
          onNavigate={navigate}
          onOverview={() => dispatch({ type: "overview" })}
          alertCount={alertCount}
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
        />
        <div className="app-main">
          <PageTransition viewKey={screen}>
            <Suspense fallback={<ViewFallback />}>
              {/* A render failure in one view must degrade to an
                  explained error in that view, never a blank app. */}
              <ViewErrorBoundary key={screen}>{content}</ViewErrorBoundary>
            </Suspense>
          </PageTransition>
          {!isMapWorkspace && <Footer />}
        </div>
      </div>
    </div>
  );

  const body = useMemo(() => {
    switch (screen) {
      case "country":
        return (
          <PageFrame>
            <CountriesView
              initialSelection={{ country: selectedCountry?.code, name: selectedCountry?.name }}
              onSelectEvent={openEvent}
            />
          </PageFrame>
        );
      case "weather-detail":
        return (
          <main id="main-content" tabIndex={-1} className="app-page weather-brief-page">
            <WeatherDashboard
              weather={selectedWeather}
              weatherList={weather}
              miniMap={<CountryMiniMap weather={selectedWeather} />}
              onBack={() => dispatch({ type: "clearWeather" })}
              onSelect={(item) => dispatch({ type: "selectWeather", weather: item })}
            />
          </main>
        );
      case "event":
        return (
          <PageFrame>
            <EventInvestigation
              eventId={selectedEvent?.id || selectedEventId || pendingEvent?.id}
              initialEvent={selectedEvent?.title ? { ...selectedEvent, ...pendingEvent } : pendingEvent}
              onBack={() => dispatch({ type: "clearEvent" })}
              onSelectEvent={(event) => openEvent(event)}
              onOpenCountry={(country) => dispatch({ type: "selectCountry", country })}
            />
          </PageFrame>
        );
      case "events":
        return (
          <PageFrame>
            <EventsView
              initialFilters={nav.pendingFilters}
              onSelectEvent={openEvent}
              onNavigate={navigate}
            />
          </PageFrame>
        );
      case "map":
        return (
          <PageFrame>
            <MapView
              mode={mode}
              onModeChange={(next) => dispatch({ type: "setMode", mode: next })}
              onSelectEvent={openEvent}
              onSelectCountry={handleCountrySelect}
              onNavigate={navigate}
              weather={weather}
              weatherLoading={weatherLoading}
              onSelectWeather={(item) => dispatch({ type: "selectWeather", weather: item })}
              selectedCountryCode={selectedCountry?.code}
              initialFilters={nav.pendingFilters}
            />
          </PageFrame>
        );
      case "entities":
        return (
          <PageFrame>
            <EntitiesView initialSelection={nav.pendingFilters} onSelectEvent={openEvent} onNavigate={navigate} />
          </PageFrame>
        );
      case "situations":
        return (
          <main id="main-content" tabIndex={-1} className="app app-page">
            <SituationsView onSelectEvent={openEvent} onNavigate={navigate} />
          </main>
        );
      case "cases":
        return (
          <main id="main-content" tabIndex={-1} className="app app-page">
            <CasesView onSelectEvent={openEvent} />
          </main>
        );
      case "alerts":
        return (
          <PageFrame>
            <AlertsView onSelectEvent={openEvent} />
          </PageFrame>
        );
      case "providers":
        return (
          <PageFrame>
            <ProvidersView />
          </PageFrame>
        );
      case "reports":
        return (
          <PageFrame>
            <ReportsView onSelectEvent={openEvent} />
          </PageFrame>
        );
      case "evaluation":
        return (
          <PageFrame>
            <EvaluationView />
          </PageFrame>
        );
      case "system":
        return (
          <PageFrame>
            <SystemView />
          </PageFrame>
        );
      case "historical":
        return (
          <PageFrame>
            <HistoricalIntelligenceDashboard
              onBack={() => dispatch({ type: "overview" })}
              onOpenEvent={openEvent}
              onNavigate={navigate}
            />
          </PageFrame>
        );
      case "countries":
        return (
          <PageFrame>
            <CountriesView onSelectEvent={openEvent} onNavigate={navigate} />
          </PageFrame>
        );
      case "analytics":
        return (
          <PageFrame>
            <AnalyticsOverviewView onNavigate={navigate} />
          </PageFrame>
        );
      case "assistant":
        return (
          <PageFrame className="assistant-page-frame">
            <AssistantView />
          </PageFrame>
        );
      case "overview":
      default:
        // Overview is a supporting intelligence summary. The full map
        // workspace lives only on the "map" screen - rendering a second
        // MapView here made Overview a competing map dashboard.
        return (
          <PageFrame>
            <OverviewView onSelectEvent={openEvent} onNavigate={navigate} />
          </PageFrame>
        );
    }
  }, [
    screen, mode, weather, weatherLoading, selectedCountry, selectedEvent, selectedEventId,
    pendingEvent, nav.pendingFilters, openEvent, navigate, handleCountrySelect,
  ]);

  return (
    <>
      {chrome(body)}
      {status && (
        <div className="notice ws-floating-notice" role="status" aria-live="polite">
          {status}
          <button type="button" className="ws-icon-button" onClick={() => setStatus("")} aria-label="Dismiss status">×</button>
        </div>
      )}
      <AlertToast message={eventAlert} onDismiss={() => setEventAlert("")} />
      <CriticalAlertToast alert={criticalAlert} onDismiss={() => setCriticalAlert(null)} onOpen={openEvent} />
      <LiveEventToasts onOpenEvent={openEvent} />
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNavigate={navigate}
        onOpenEvent={(event) => openEvent(event)}
        onOpenCountry={(country) => dispatch({ type: "selectCountry", country })}
      />
    </>
  );
}

export default function App() {
  const { user, loading, logout } = useAuth();
  if (loading) return <main className="auth-loading" role="status">Restoring your session...</main>;
  if (!user) return <AuthLanding />;
  return (
    <InteractionProvider key={user.id}>
      <IntelligenceWorkspace user={user} onLogout={logout} />
    </InteractionProvider>
  );
}
