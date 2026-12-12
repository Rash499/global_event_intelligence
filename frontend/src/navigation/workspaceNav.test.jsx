import { describe, expect, it } from "vitest";

import { SECTION_ICONS } from "../components/shell/icons.jsx";
import {
  deriveActiveView,
  deriveScreen,
  initialNavState,
  navReducer,
  workspaceSections,
} from "./workspaceNav";

/**
 * Navigation contract.
 *
 * The rail is generated from `workspaceSections`, so a model mistake becomes a
 * UI mistake: a duplicated id renders two buttons to the same page, and a
 * section without an icon falls back to the Overview glyph — which is exactly
 * what had happened to Evaluation before this test existed.
 */

describe("workspaceSections", () => {
  it("has unique ids", () => {
    const ids = workspaceSections.map((section) => section.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("has unique labels — no two destinations read the same", () => {
    const labels = workspaceSections.map((section) => section.label);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("gives every section a real icon, not a fallback", () => {
    const unmapped = workspaceSections.filter((section) => !SECTION_ICONS[section.id]);
    expect(unmapped.map((section) => section.id)).toEqual([]);
  });

  it("does not give two sections the same icon", () => {
    // Two identical glyphs in one rail is a usability bug even if the
    // labels differ.
    const used = workspaceSections.map((section) => SECTION_ICONS[section.id]);
    expect(new Set(used).size).toBe(used.length);
  });

  it("keeps the legacy icon glyph field out of the model", () => {
    // The rail renders SVG components; a `icon: "◍"` string left behind
    // invites a future component to render the glyph again.
    const withGlyphs = workspaceSections.filter((section) => "icon" in section);
    expect(withGlyphs).toEqual([]);
  });

  it("groups every section into a known group", () => {
    const groups = new Set(workspaceSections.map((section) => section.group));
    expect([...groups].every((group) => typeof group === "string" && group.length > 0)).toBe(true);
  });
});

describe("navReducer", () => {
  it("navigates to a known section and clears detail state", () => {
    const state = navReducer(
      { ...initialNavState, selectedEvent: { id: 1 }, selectedCountry: { code: "GB" } },
      { type: "navigate", page: "events" }
    );
    expect(state.page).toBe("events");
    expect(state.selectedEvent).toBeNull();
    expect(state.selectedCountry).toBeNull();
  });

  it("falls back to overview for an unknown page rather than a blank screen", () => {
    expect(navReducer(initialNavState, { type: "navigate", page: "nope" }).page).toBe("overview");
  });

  it("opens on the map workspace", () => {
    expect(initialNavState.page).toBe("map");
  });

  it("keeps mode changes inside the map workspace", () => {
    const state = navReducer({ ...initialNavState, page: "events" }, { type: "setMode", mode: "weather" });
    expect(state.page).toBe("map");
    expect(state.mode).toBe("weather");
  });

  it("routes weather to the map screen, since weather is a layer not a page", () => {
    expect(navReducer(initialNavState, { type: "weather" }).page).toBe("map");
  });

  it("selecting an event clears any selected country", () => {
    const state = navReducer(
      { ...initialNavState, selectedCountry: { code: "GB" } },
      { type: "selectEvent", event: { id: 7 } }
    );
    expect(state.selectedEventId).toBe(7);
    expect(state.selectedCountry).toBeNull();
  });

  it("selecting a country clears any selected event", () => {
    const state = navReducer(
      { ...initialNavState, selectedEvent: { id: 7 }, selectedEventId: 7 },
      { type: "selectCountry", country: { code: "GB" } }
    );
    expect(state.selectedCountry).toEqual({ code: "GB" });
    expect(state.selectedEvent).toBeNull();
  });

  it("ignores unknown actions", () => {
    expect(navReducer(initialNavState, { type: "somethingElse" })).toBe(initialNavState);
  });
});

describe("deriveActiveView / deriveScreen", () => {
  it("marks the map as active for the map and weather sections", () => {
    expect(deriveActiveView({ ...initialNavState, page: "map" })).toBe("map");
    expect(deriveActiveView({ ...initialNavState, page: "map", mode: "weather" })).toBe("map");
  });

  it("marks overview active for the overview section", () => {
    expect(deriveActiveView({ ...initialNavState, page: "overview" })).toBe("overview");
  });

  it("prefers the detail screen when a country is selected", () => {
    expect(deriveScreen({ ...initialNavState, page: "countries", selectedCountry: { code: "GB" } })).toBe("country");
  });

  it("prefers the event screen when an event is selected", () => {
    expect(deriveScreen({ ...initialNavState, page: "events", selectedEventId: 3 })).toBe("event");
  });
});
