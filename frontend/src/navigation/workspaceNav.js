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
