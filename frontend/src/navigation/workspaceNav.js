/**
 * Workspace navigation model.
 *
 * The app is an operations workspace: a small set of top-level sections, with
 * detail screens layered on top of a section (event investigation, country
 * risk, weather brief). Keeping this as a pure reducer means the navigation
 * rules are unit-testable and the shell never grows ad-hoc `if` chains.
 *
 * Sections
 *   overview    live globe + latest signals (home)
 *   events      paginated event search / queue
 *   investigation  single event evidence view
 *   countries   country risk + comparison
 *   map         dedicated map workspace (globe or weather layers)
 *   weather     weather layer of the map workspace + brief
 *   alerts      alert centre (rules + triggered alerts)
 *   providers   provider health / collection runs
 *   reports     generated intelligence reports + export
 *   system      system status, configuration and data quality
 *   historical  historical explorer
 *   dashboard   analytics dashboard (existing feature, kept as-is)
 */

/**
 * Top-level navigation.
 *
 * The app is map-first: the map is home and everything else is either a
 * supporting workspace or live data docked beside it.
 *
 * `overview` is deliberately NOT a rail item. Its content is the map dock's
 * Summary tab, and its route is still reachable (`navReducer` keeps handling
 * `{type: "overview"}`, which the History page's "back" action dispatches).
 * Removing the entry here only removes the competing top-level destination.
 */
export const workspaceSections = [
  { id: "map", label: "Global Map", group: "Monitor" },
  { id: "events", label: "Events", group: "Monitor" },
  { id: "alerts", label: "Alerts", group: "Monitor" },
  { id: "countries", label: "Countries", group: "Analyse" },
  { id: "entities", label: "Entities", group: "Analyse" },
  { id: "historical", label: "Historical Intelligence", group: "Analyse" },

  { id: "reports", label: "Reports", group: "Operate" },
  { id: "providers", label: "Providers", group: "Operate" },
  { id: "system", label: "System", group: "Operate" },
  { id: "evaluation", label: "Evaluation", group: "Operate" },
];

/** Sections whose primary surface is the globe/weather map. */
const MAP_SECTIONS = new Set(["overview", "map", "weather"]);

export const initialNavState = {
  // The global map is the primary workspace: the app opens on it, and
  // every other section supports exploration from there.
  page: "map",
  mode: "events",
  selectedEvent: null,
  selectedEventId: null,
  selectedCountry: null,
  selectedWeather: null,
  /** Pre-applied filters when jumping from a search result into a section. */
  pendingFilters: null,
};

const cleared = {
  selectedEvent: null,
  selectedEventId: null,
  selectedCountry: null,
  selectedWeather: null,
  pendingFilters: null,
};

const SECTION_PAGES = new Set([
  // `overview` is not a rail section (it is the map dock's Summary tab) but it
  // is still a renderable page, so it must stay navigable. `situations`
  // (Phase 2 Situation Intelligence) is likewise routable without a rail
  // destination — the rail is deliberately capped (see the guard test);
  // its entry point is the Overview panel.
  ...workspaceSections.map((section) => section.id),
  "overview",
  "situations",
  "cases",
  // `analytics` (Analytics Overview) is routable without a rail
  // destination — the rail stays capped at 10; its entry point is the
  // Analyse tab strip on the Analyse pages.
  "analytics",
]);

export function navReducer(state, action) {
  switch (action.type) {
    case "navigate": {
      const page = SECTION_PAGES.has(action.page) ? action.page : "overview";
      const mode =
        page === "weather" ? "weather" : page === "map" ? state.mode : "events";
      return {
        ...state,
        ...cleared,
        page: page === "weather" ? "map" : page,
        mode: page === "map" || page === "overview" ? mode : "events",
        pendingFilters: action.filters || null,
      };
    }
    case "overview":
      return { ...state, ...cleared, page: "overview", mode: "events" };
    // Kept for backwards compatibility with existing callers/tests.
    // Weather is a layer of the map workspace, so it lands on "map"
    // (it used to land on "overview" back when overview hosted the map).
    case "weather":
      return { ...state, ...cleared, page: "map", mode: "weather" };
    case "historical":
      return { ...state, ...cleared, page: "historical", mode: "events" };
    case "setMode":
      // Mode toggling happens inside the map workspace; it must stay
      // there rather than bouncing the user to the overview page.
      return { ...state, ...cleared, page: "map", mode: action.mode };
    case "selectEvent":
      return {
        ...state,
        selectedEvent: action.event,
        selectedEventId: action.event?.id ?? null,
        selectedCountry: null,
      };
    case "clearEvent":
      return { ...state, selectedEvent: null, selectedEventId: null };
    case "selectCountry":
      return {
        ...state,
        selectedEvent: null,
        selectedEventId: null,
        selectedCountry: action.country,
      };
    case "selectWeather":
      return { ...state, selectedWeather: action.weather };
    case "clearWeather":
      return { ...state, selectedWeather: null };
    case "restore":
      // Whole-state restore from the URL (initial load, back/forward).
      return action.state ? { ...initialNavState, ...cleared, ...action.state } : state;
    default:
      return state;
  }
}

/** Which top-level navigation item should read as active. */
export function deriveActiveView(state) {
  if (MAP_SECTIONS.has(state.page)) {
    if (state.mode === "weather" || state.selectedWeather) return "map";
    return state.page === "overview" ? "overview" : "map";
  }
  return state.page;
}

export function deriveScreen(state) {
  if (state.selectedCountry) return "country";
  if (state.selectedWeather) return "weather-detail";
  if (state.selectedEvent || state.selectedEventId) return "event";
  return state.page;
}

/** True when the current screen is the full map workspace. */
export function isMapScreen(state) {
  return deriveScreen(state) === "map";
}

/**
 * URL synchronisation (hash-based, so it works on any static host and
 * never fights the skip-link's `#main-content` anchor — only `#/...`
 * hashes are routes). The address bar always shows the current page:
 * `#/countries`, `#/analytics`, `#/event/123`, `#/country/JP?name=Japan`.
 * The reducer stays the single source of truth; the URL is a
 * serialisation of it, restored on load and on back/forward.
 */
export function navStateToHash(state) {
  const screen = deriveScreen(state);
  if (screen === "country" && state.selectedCountry?.code) {
    const params = new URLSearchParams();
    if (state.selectedCountry.name) params.set("name", state.selectedCountry.name);
    const query = params.toString();
    return `#/country/${encodeURIComponent(state.selectedCountry.code)}${query ? `?${query}` : ""}`;
  }
  if (screen === "event" && state.selectedEventId != null) {
    return `#/event/${encodeURIComponent(String(state.selectedEventId))}`;
  }
  if (screen === "weather-detail") return "#/map?mode=weather";
  const params = new URLSearchParams();
  if (state.page === "map" && state.mode === "weather") params.set("mode", "weather");
  if (state.page === "entities" && state.pendingFilters?.entity != null) {
    params.set("entity", String(state.pendingFilters.entity));
  }
  if (state.page === "countries" && state.pendingFilters?.code) {
    params.set("code", state.pendingFilters.code);
    if (state.pendingFilters.name) params.set("name", state.pendingFilters.name);
  }
  const query = params.toString();
  return `#/${state.page}${query ? `?${query}` : ""}`;
}

/** Parse a `#/...` route hash back into a full nav state, or null. */
export function navStateFromHash(hash) {
  if (typeof hash !== "string" || !hash.startsWith("#/")) return null;
  const [path, query = ""] = hash.slice(2).split("?");
  const params = new URLSearchParams(query);
  const [head, tail] = path.split("/");
  const base = { ...initialNavState, ...cleared };
  if (head === "country" && tail) {
    return {
      ...base,
      page: "countries",
      selectedCountry: {
        code: decodeURIComponent(tail).toUpperCase(),
        name: params.get("name") || undefined,
      },
    };
  }
  if (head === "event" && tail) {
    const raw = decodeURIComponent(tail);
    const id = Number(raw);
    return { ...base, page: "events", selectedEventId: Number.isNaN(id) ? raw : id };
  }
  if (!SECTION_PAGES.has(head)) return null;
  const page = head === "weather" ? "map" : head;
  const state = {
    ...base,
    page,
    mode: page === "map" && params.get("mode") === "weather" ? "weather" : page === "map" ? base.mode : "events",
  };
  if (page === "entities" && params.get("entity")) {
    const raw = params.get("entity");
    const id = Number(raw);
    state.pendingFilters = { entity: Number.isNaN(id) ? raw : id };
  }
  if (page === "countries" && params.get("code")) {
    state.pendingFilters = { code: params.get("code"), name: params.get("name") || undefined };
  }
  return state;
}
