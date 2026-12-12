import { describe, expect, it } from "vitest";
import {
  deriveActiveView,
  deriveScreen,
  initialNavState,
  isMapScreen,
  navReducer,
  navStateFromHash,
  navStateToHash,
  workspaceSections,
} from "./workspaceNav";

const reduce = (actions) => actions.reduce(navReducer, initialNavState);

describe("workspaceNav", () => {
  it("starts at overview/events", () => {
    expect(deriveScreen(initialNavState)).toBe("map");
    expect(deriveActiveView(initialNavState)).toBe("map");
    expect(isMapScreen(initialNavState)).toBe(true);
  });

  it("exposes the grouped operations sections with unique ids", () => {
    const ids = workspaceSections.map((section) => section.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(
      expect.arrayContaining(["map", "events", "alerts", "countries", "providers", "reports", "system"])
    );
  });

  it("keeps the rail to a manageable number of destinations", () => {
    // The explicit analyst assistant adds one destination to the existing rail.
    expect(workspaceSections.length).toBeLessThanOrEqual(13);
    const groups = new Set(workspaceSections.map((section) => section.group));
    expect(groups.size).toBeLessThanOrEqual(3);
  });

  it("exposes the assistant as a direct hash-routable rail destination", () => {
    expect(workspaceSections.map((section) => section.id)).toContain("assistant");
    const assistant = navReducer(initialNavState, { type: "navigate", page: "assistant" });
    expect(deriveScreen(assistant)).toBe("assistant");
    expect(deriveActiveView(assistant)).toBe("assistant");
    expect(navStateToHash(assistant)).toBe("#/assistant");
    expect(navStateFromHash("#/assistant")?.page).toBe("assistant");
  });

  it("exposes Overview and Analytics as direct rail destinations", () => {
    for (const page of ["overview", "analytics"]) {
      expect(workspaceSections.map((section) => section.id)).toContain(page);
      const state = navReducer(initialNavState, { type: "navigate", page });
      expect(deriveScreen(state)).toBe(page);
      expect(deriveActiveView(state)).toBe(page);
    }
  });

  it("navigates to every section and marks it active", () => {
    for (const section of workspaceSections) {
      const state = navReducer(initialNavState, { type: "navigate", page: section.id });
      expect(deriveScreen(state)).toBe(section.id === "weather" ? "map" : section.id);
      expect(deriveActiveView(state)).toBe(section.id === "weather" ? "map" : section.id);
    }
  });

  it("countries section resolves to the countries screen (regression: it used to fall through to overview)", () => {
    const state = navReducer(initialNavState, { type: "navigate", page: "countries" });
    expect(state.page).toBe("countries");
    expect(deriveScreen(state)).toBe("countries");
    expect(deriveActiveView(state)).toBe("countries");
    // Selecting a country (map/search) layers the country detail screen
    // on top, which is a different screen from the countries index.
    const withCountry = navReducer(state, {
      type: "selectCountry",
      country: { code: "LK", name: "Sri Lanka" },
    });
    expect(deriveScreen(withCountry)).toBe("country");
  });

  it("overview and global map are separate screens", () => {
    const overview = navReducer(initialNavState, { type: "navigate", page: "overview" });
    expect(deriveScreen(overview)).toBe("overview");
    const map = navReducer(initialNavState, { type: "navigate", page: "map" });
    expect(deriveScreen(map)).toBe("map");
    expect(isMapScreen(map)).toBe(true);
  });

  it("falls back to overview for an unknown section", () => {
    const state = navReducer(initialNavState, { type: "navigate", page: "does-not-exist" });
    expect(deriveScreen(state)).toBe("overview");
  });

  it("clears detail selections when changing section", () => {
    let state = navReducer(initialNavState, { type: "selectEvent", event: { id: 7 } });
    state = navReducer(state, { type: "navigate", page: "alerts" });
    expect(state.selectedEvent).toBeNull();
    expect(state.selectedEventId).toBeNull();
    expect(deriveScreen(state)).toBe("alerts");
  });

  it("keeps pending filters for the target section", () => {
    const state = navReducer(initialNavState, {
      type: "navigate",
      page: "events",
      filters: { category: "natural_disaster" },
    });
    expect(state.pendingFilters).toEqual({ category: "natural_disaster" });
    const cleared = navReducer(state, { type: "navigate", page: "system" });
    expect(cleared.pendingFilters).toBeNull();
  });

  it("retires the legacy dashboard page", () => {
    // The dashboard was unreachable (nothing dispatched its action) and
    // rendered an empty shell (events={[]}). It, its seven supporting files
    // and its route are deleted. An unknown action must leave state alone
    // rather than navigate somewhere that no longer renders.
    const state = reduce([{ type: "dashboard" }]);
    expect(deriveScreen(state)).not.toBe("dashboard");
    expect(state.page).toBe(initialNavState.page);
    // With state untouched, the active view is simply the opening screen.
    expect(deriveActiveView(state)).toBe("map");
  });

  it("handles weather mode and detail", () => {
    const weather = reduce([{ type: "weather" }]);
    expect(deriveScreen(weather)).toBe("map");
    expect(deriveActiveView(weather)).toBe("map");
    expect(isMapScreen(weather)).toBe(true);
    const detail = navReducer(weather, { type: "selectWeather", weather: { country_code: "JP" } });
    expect(deriveScreen(detail)).toBe("weather-detail");
    expect(isMapScreen(detail)).toBe(false);
  });

  it("gives selections precedence", () => {
    const event = { id: 1 };
    const country = { code: "JP" };
    let state = navReducer(initialNavState, { type: "selectEvent", event });
    expect(deriveScreen(state)).toBe("event");
    expect(state.selectedEventId).toBe(1);
    state = navReducer(state, { type: "selectCountry", country });
    expect(deriveScreen(state)).toBe("country");
    expect(state.selectedEventId).toBeNull();
  });

  it("clears selections on request", () => {
    let state = navReducer(initialNavState, { type: "selectEvent", event: { id: 3 } });
    state = navReducer(state, { type: "clearEvent" });
    expect(deriveScreen(state)).toBe("map");
    state = navReducer(state, { type: "selectWeather", weather: { country_code: "JP" } });
    state = navReducer(state, { type: "clearWeather" });
    expect(deriveScreen(state)).toBe("map");
  });

  it("serialises the current page into the URL hash and restores it", () => {
    const analyse = navReducer(initialNavState, { type: "navigate", page: "analytics" });
    expect(navStateToHash(analyse)).toBe("#/analytics");
    expect(navStateFromHash("#/analytics")?.page).toBe("analytics");

    const countries = navReducer(initialNavState, {
      type: "navigate",
      page: "countries",
      filters: { code: "JP", name: "Japan" },
    });
    expect(navStateToHash(countries)).toBe("#/countries?code=JP&name=Japan");
    const restoredCountries = navStateFromHash("#/countries?code=JP&name=Japan");
    expect(restoredCountries?.pendingFilters).toEqual({ code: "JP", name: "Japan" });

    const countryDetail = navReducer(initialNavState, {
      type: "selectCountry",
      country: { code: "JP", name: "Japan" },
    });
    expect(navStateToHash(countryDetail)).toBe("#/country/JP?name=Japan");
    const restoredDetail = navStateFromHash("#/country/JP?name=Japan");
    expect(deriveScreen(restoredDetail)).toBe("country");
    expect(restoredDetail.selectedCountry.code).toBe("JP");

    const eventDetail = navReducer(initialNavState, { type: "selectEvent", event: { id: 42 } });
    expect(navStateToHash(eventDetail)).toBe("#/event/42");
    expect(navStateFromHash("#/event/42")?.selectedEventId).toBe(42);

    const entity = navReducer(initialNavState, {
      type: "navigate",
      page: "entities",
      filters: { entity: 5 },
    });
    expect(navStateToHash(entity)).toBe("#/entities?entity=5");
    expect(navStateFromHash("#/entities?entity=5")?.pendingFilters).toEqual({ entity: 5 });

    const weather = navReducer(initialNavState, { type: "setMode", mode: "weather" });
    expect(navStateToHash(weather)).toBe("#/map?mode=weather");
    expect(navStateFromHash("#/map?mode=weather")?.mode).toBe("weather");
  });

  it("ignores non-route hashes and unknown pages", () => {
    expect(navStateFromHash("#main-content")).toBeNull();
    expect(navStateFromHash("")).toBeNull();
    expect(navStateFromHash("#/nope")).toBeNull();
    expect(navStateFromHash(undefined)).toBeNull();
  });

  it("restores whole state through the reducer", () => {
    const restored = navStateFromHash("#/historical");
    const state = navReducer(initialNavState, { type: "restore", state: restored });
    expect(state.page).toBe("historical");
    expect(navStateToHash(state)).toBe("#/historical");
  });

  it("sets map mode explicitly", () => {
    const state = navReducer(initialNavState, { type: "setMode", mode: "weather" });
    expect(state.mode).toBe("weather");
    expect(deriveActiveView(state)).toBe("map");
  });
});
