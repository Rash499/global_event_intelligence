import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  __applyRealtimeMessageForTests,
  __resetRealtimeStateForTests,
} from "../../realtime/useRealtimeFeed";

const globeProps = vi.fn();

vi.mock("../../services/api.jsx", () => ({
  getRealtimeHeatmap: vi.fn(async () => ({ countries: [], formula: "test" })),
  getRealtimeUpdates: vi.fn(async () => ({ messages: [], latest_seq: 0 })),
  getRealtimeNotifications: vi.fn(async () => ({ notifications: [] })),
  getSpatialConvergence: vi.fn(async () => ({ items: [] })),
  getEvent: vi.fn(async (id) => ({ id, title: "Detail", sources: [], timeline: [] })),
  getMapEvents: vi.fn(async (params) => {
    if (params.major_only) {
      return {
        items: [],
        country_shading: [],
        coverage: { plotted_with_coordinates: 0, country_level_only: 0, no_location: 0 },
        major_definition: "severity >= 6.5 (high/critical) or importance >= 8",
        legend: { note: "test" },
      };
    }
    // Fallback (all events): one country-precision event, no coordinates.
    return {
      items: [
        {
          id: 7,
          title: "Flooding displaces thousands in Sri Lanka",
          country: "Sri Lanka",
          country_code: "LK",
          latitude: null,
          longitude: null,
          location_precision: "country",
          severity: 6.4,
          importance: 6,
          // Deliberately higher than the importance: any code that
          // reads priority while labelling it "importance" fails.
          priority_score: 9.5,
          occurred_at: new Date().toISOString(),
        },
        {
          id: 8,
          title: "Magnitude 7.2 earthquake near Tokyo",
          country: "Japan",
          country_code: "JP",
          latitude: 35.6762,
          longitude: 139.6503,
          location_precision: "approximate",
          severity: 9.1,
          importance: 9,
          priority_score: 4.0,
          occurred_at: new Date().toISOString(),
        },
      ],
      country_shading: [{ country_code: "LK", country: "Sri Lanka", events: 1, max_severity: 6.4, latitude: 7.87, longitude: 80.77, is_country_aggregate: true }],
      // (second item added below in items)
      coverage: { plotted_with_coordinates: 0, country_level_only: 1, no_location: 0 },
      legend: { note: "test" },
    };
  }),
}));

vi.mock("../Globe.jsx", () => ({
  default: (props) => {
    globeProps(props);
    return <div data-testid="globe" />;
  },
}));

vi.mock("../globe/FlatMap.jsx", () => ({
  default: (props) => {
    globeProps(props);
    return <div data-testid="flat-map" />;
  },
}));

const { default: MapView } = await import("./MapView.jsx");

// The same event title is rendered by the context panel, the unpinned
// list and the events-in-view list (one shared filter state), so tests
// assert that it is visible somewhere rather than exactly once.
const floodTitleVisible = () =>
  screen.getAllByText(/Flooding displaces thousands/).length > 0;
const { getMapEvents } = await import("../../services/api.jsx");

describe("MapView", () => {
  it("shows all collected events by default, and shades country-level events", async () => {
    render(<MapView mode="events" />);

    // The default scope is "all": collected events reach the map without
    // the major-events detour (no fallback notice is shown).
    await waitFor(() =>
      expect(floodTitleVisible()).toBe(true)
    );
    expect(screen.queryByText(/showing all events in that window instead/i)).not.toBeInTheDocument();

    // Every located event reaches the globe: the located incident as a
    // pin, the country-precision event as a disclosed country dot.
    const lastProps = globeProps.mock.calls.at(-1)[0];
    expect(lastProps.events).toHaveLength(2);
    // The "near Tokyo" event has coordinates at approximate precision: it
    // must become a pin (a stale whitelist used to drop it silently).
    const pin = lastProps.events.find((e) => e.location_precision === "approximate");
    expect(pin).toBeTruthy();
    expect(pin.is_country_level).toBeFalsy();
    // The Sri Lanka event is a per-event country dot at the display
    // anchor (first for its country: no spread offset), flagged so it is
    // never styled or labelled as an incident pin.
    const countryDot = lastProps.events.find((e) => e.is_country_level);
    expect(countryDot.country_code).toBe("LK");
    expect(countryDot.latitude).toBeCloseTo(7.87);
    expect(countryDot.longitude).toBeCloseTo(80.77);
    // Shading still receives both country-coded events.
    expect(lastProps.polygonEvents).toHaveLength(2);
    expect(lastProps.polygonEvents[0].country_code).toBe("LK");

    expect(floodTitleVisible()).toBe(true);
  });

  it("falls back to all events when the user picks Major and none exist", async () => {
    render(<MapView mode="events" />);
    await waitFor(() =>
      expect(floodTitleVisible()).toBe(true)
    );

    fireEvent.click(screen.getByRole("button", { name: "Major events" }));

    // The user is told why the scope changed instead of seeing a blank map.
    await waitFor(() =>
      expect(screen.getByText(/showing all events in that window instead/i)).toBeInTheDocument()
    );
  });

  it("offers registry layers and sends the selection as a categories filter", async () => {
    getMapEvents.mockClear();
    render(<MapView mode="events" />);
    await waitFor(() =>
      expect(floodTitleVisible()).toBe(true)
    );

    // All seven registry layers live in the toolbar's "More" popover;
    // clustering is a primary toolbar toggle.
    fireEvent.click(screen.getByRole("button", { name: /More/ }));
    expect(screen.getByText("Map layers")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Cluster/ })).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: /Politics & unrest/ }));

    // The refetch excludes the politics/unrest categories but keeps the rest.
    await waitFor(() => {
      const withCategories = getMapEvents.mock.calls
        .map(([params]) => params)
        .filter((params) => typeof params.categories === "string");
      expect(withCategories.length).toBeGreaterThan(0);
      const latest = withCategories.at(-1).categories;
      expect(latest).not.toContain("political_development");
      expect(latest).not.toContain("protest_unrest");
      expect(latest).toContain("natural_disaster");
    });
    expect(screen.getByRole("button", { name: /Politics & unrest/ })).toHaveAttribute(
      "aria-pressed",
      "false"
    );
  });

  it("switches between globe and flat map surfaces with the same data", async () => {
    render(<MapView mode="events" />);
    await waitFor(() =>
      expect(floodTitleVisible()).toBe(true)
    );
    // Surfaces are lazy chunks: wait for the chunk to resolve.
    expect(await screen.findByTestId("globe")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Flat map" }));
    expect(await screen.findByTestId("flat-map")).toBeInTheDocument();
    expect(screen.queryByTestId("globe")).not.toBeInTheDocument();
    // The flat surface receives the same points (pin + country aggregate).
    const flatProps = globeProps.mock.calls.at(-1)[0];
    expect(flatProps.events).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: "Globe" }));
    expect(await screen.findByTestId("globe")).toBeInTheDocument();
  });

  it("keeps the window presets without playback controls", async () => {
    render(<MapView mode="events" />);
    await waitFor(() => expect(floodTitleVisible()).toBe(true));

    // The replay bar was removed: no Play/Pause controls, no scrub
    // slider, no "Back to live" reset anywhere on the map workspace.
    expect(screen.queryByRole("button", { name: /Play/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Pause/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Back to live/ })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Time replay position/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Speed")).not.toBeInTheDocument();
    expect(screen.queryByText(/Time replay:/)).not.toBeInTheDocument();

    // What remains is the plain time window: clicking a preset reloads
    // the map with that many days, and the markers are unchanged.
    getMapEvents.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "24h" }));
    await waitFor(() => expect(getMapEvents.mock.calls.at(-1)[0].days).toBe(1));
    expect(globeProps.mock.calls.at(-1)[0].events).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "30d" }));
    await waitFor(() => expect(getMapEvents.mock.calls.at(-1)[0].days).toBe(30));
  });

  it("selecting a map marker opens its event investigation page", async () => {
    const onSelectEvent = vi.fn();
    render(<MapView mode="events" onSelectEvent={onSelectEvent} />);
    await waitFor(() => expect(floodTitleVisible()).toBe(true));

    const mapSelection = globeProps.mock.calls.at(-1)[0].onSelectEvent;
    act(() => mapSelection({ id: 8, title: "Magnitude 7.2 earthquake near Tokyo" }));
    expect(onSelectEvent).toHaveBeenCalledWith({ id: 8, title: "Magnitude 7.2 earthquake near Tokyo" });
  });

  it("heatmap toggle switches the globe into density mode with the same events", async () => {
    render(<MapView mode="events" />);
    await waitFor(() => expect(floodTitleVisible()).toBe(true));
    expect(globeProps.mock.calls.at(-1)[0].heatmap).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: /Heatmap/ }));
    await waitFor(() => expect(globeProps.mock.calls.at(-1)[0].heatmap).toBe(true));
    // Same filtered events feed the density layer (counts, not severity).
    expect(globeProps.mock.calls.at(-1)[0].events).toHaveLength(2);
  });

  it("globe hint tells users the page scrolls and Ctrl+wheel zooms", async () => {
    render(<MapView mode="events" />);
    await waitFor(() => expect(floodTitleVisible()).toBe(true));

    // Over the canvas the user is told plainly: ordinary wheel scrolls
    // the page, Ctrl/Cmd+wheel zooms the globe, drag rotates.
    expect(screen.getByText(/Ctrl \+ scroll/i)).toBeInTheDocument();
    // The events list below the map lives in the same page flow (no
    // separately trapped scroll region), next to the expanded canvas.
    const view = document.querySelector(".ws-map-view");
    expect(view).toBeTruthy();
    expect(view.classList.contains("ws-timeline-bar")).toBe(false);
  });

  it("collapses the intelligence panel and reopens it from the canvas", async () => {
    render(<MapView mode="events" />);
    await waitFor(() => expect(floodTitleVisible()).toBe(true));
    expect(screen.getByText("Global situation")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Collapse intelligence panel" }));
    expect(screen.queryByText("Global situation")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Intelligence/ }));
    expect(screen.getByText("Global situation")).toBeInTheDocument();
  });

  it("selecting a country in the panel context opens the country state", async () => {
    render(<MapView mode="events" />);
    await waitFor(() => expect(floodTitleVisible()).toBe(true));

    // "Most active countries" rows select the geographic context locally.
    fireEvent.click(screen.getAllByRole("button", { name: "Sri Lanka" })[0]);
    await waitFor(() =>
      expect(screen.getByText(/SELECTED AREA/)).toBeInTheDocument()
    );
    expect(screen.queryByText("Global situation")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Back to global situation/ }));
    expect(screen.getByText("Global situation")).toBeInTheDocument();
  });

  it("keeps the Global map filters focused and category selection queries the map", async () => {
    render(<MapView mode="events" />);
    await waitFor(() => expect(floodTitleVisible()).toBe(true));
    expect(screen.getByText(/2 events in view/)).toBeInTheDocument();
    expect(screen.getByLabelText("Category")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Advanced filters/ })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Min severity|Min importance|Min confidence/)).not.toBeInTheDocument();

    getMapEvents.mockClear();
    fireEvent.change(screen.getByLabelText("Category"), { target: { value: "armed_conflict" } });
    await waitFor(() =>
      expect(getMapEvents.mock.calls.at(-1)[0].category).toBe("armed_conflict")
    );
  });

  it("events drawer shows importance and priority as separate canonical fields", async () => {
    render(<MapView mode="events" />);
    await waitFor(() => expect(floodTitleVisible()).toBe(true));

    fireEvent.click(screen.getByRole("button", { name: /Events in this view/ }));

    // The flood event: importance 6, priority 9.5. The row must show
    // each under its own label (priority used to be printed as "imp").
    expect(screen.getByText(/imp 6\.0 · pri 9\.5/)).toBeInTheDocument();
    expect(screen.getByText(/imp 9\.0 · pri 4\.0/)).toBeInTheDocument();
    expect(screen.queryByText(/imp 9\.5/)).not.toBeInTheDocument();
  });

  it("zoom controls send a zoom signal to the active surface", async () => {
    render(<MapView mode="events" />);
    await waitFor(() => expect(floodTitleVisible()).toBe(true));
    expect(globeProps.mock.calls.at(-1)[0].zoomSignal).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(globeProps.mock.calls.at(-1)[0].zoomSignal.dir).toBe("in");
    fireEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    expect(globeProps.mock.calls.at(-1)[0].zoomSignal.dir).toBe("out");
  });

  it("events drawer collapses without losing the shared filter state", async () => {
    render(<MapView mode="events" />);
    await waitFor(() => expect(floodTitleVisible()).toBe(true));

    fireEvent.click(screen.getByRole("button", { name: /Events in this view/ }));
    // Drawer closed: the drawer list hides, the map keeps both events.
    expect(globeProps.mock.calls.at(-1)[0].events).toHaveLength(2);
  });

  it("draws one country dot per country-level event, spread around the anchor", async () => {
    getMapEvents.mockImplementation(async () => ({
      items: [1, 2, 3].map((n) => ({
        id: 100 + n,
        title: `Flooding report ${n} in Sri Lanka`,
        country: "Sri Lanka",
        country_code: "LK",
        latitude: null,
        longitude: null,
        location_precision: "country",
        severity: 5,
        importance: 5,
        occurred_at: new Date().toISOString(),
      })),
      country_shading: [
        { country_code: "LK", country: "Sri Lanka", events: 3, max_severity: 5, latitude: 7.87, longitude: 80.77, is_country_aggregate: true },
      ],
      coverage: { plotted_with_coordinates: 0, country_level_only: 3, no_location: 0 },
      legend: { note: "test" },
    }));
    render(<MapView mode="events" />);
    await waitFor(() =>
      expect(screen.getByText(/Country-level dots/)).toBeInTheDocument()
    );
    const lastProps = globeProps.mock.calls.at(-1)[0];
    const dots = lastProps.events.filter((e) => e.is_country_level);
    // Three events, three dots - none hidden inside a single aggregate.
    expect(dots).toHaveLength(3);
    const positions = new Set(dots.map((d) => `${d.latitude.toFixed(3)},${d.longitude.toFixed(3)}`));
    expect(positions.size).toBe(3);
    expect(dots[0].latitude).toBeCloseTo(7.87);
    expect(dots[0].longitude).toBeCloseTo(80.77);
  });

  it("legend swatches use the canonical severity palette markers paint", async () => {
    const { SEVERITY_BANDS } = await import("../../services/format.jsx");
    const { PALETTE } = await import("../../services/palette.jsx");
    render(<MapView mode="events" />);
    const legend = await screen.findByLabelText("Marker legend");
    const dots = [...legend.querySelectorAll(".ws-legend-dot")].map(
      (dot) => dot.style.backgroundColor,
    );
    const toRgb = (hex) => {
      const n = parseInt(hex.slice(1), 16);
      return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
    };
    // Five bands + the unassessed swatch, in canonical order.
    expect(dots).toEqual([...SEVERITY_BANDS.map((band) => toRgb(band.colour)), toRgb(PALETTE.sevUnassessed)]);
  });
});

describe("MapView Phase 5 real-time behaviour", () => {
  // Earlier suites replace the getMapEvents implementation; restore a
  // deterministic default for these tests.
  beforeEach(() => {
    getMapEvents.mockReset();
    getMapEvents.mockImplementation(async (params) => {
      if (params.major_only) {
        return {
          items: [],
          country_shading: [],
          coverage: { plotted_with_coordinates: 0, country_level_only: 0, no_location: 0 },
          major_definition: "severity >= 6.5 (high/critical) or importance >= 8",
          legend: { note: "test" },
        };
      }
      return {
        items: [
          {
            id: 7,
            title: "Flooding displaces thousands in Sri Lanka",
            country: "Sri Lanka",
            country_code: "LK",
            latitude: null,
            longitude: null,
            location_precision: "country",
            severity: 6.4,
            importance: 6,
            priority_score: 9.5,
            occurred_at: new Date().toISOString(),
          },
          {
            id: 8,
            title: "Magnitude 7.2 earthquake near Tokyo",
            country: "Japan",
            country_code: "JP",
            latitude: 35.6762,
            longitude: 139.6503,
            location_precision: "approximate",
            severity: 9.1,
            importance: 9,
            priority_score: 4.0,
            occurred_at: new Date().toISOString(),
          },
        ],
        country_shading: [
          { country_code: "LK", country: "Sri Lanka", events: 1, max_severity: 6.4, latitude: 7.87, longitude: 80.77, is_country_aggregate: true },
        ],
        coverage: { plotted_with_coordinates: 1, country_level_only: 1, no_location: 0 },
        legend: { note: "test" },
      };
    });
  });

  const liveMessage = (id, seq) => ({
    id: `test-${id}-${seq}`,
    type: "event_created",
    schema_version: "1.0",
    timestamp: "2026-11-29T00:00:00Z",
    sequence: seq,
    payload: {
      event_id: id,
      title: `Live event ${id}`,
      category: "natural_disaster",
      country: "Japan",
      country_code: "JP",
      severity: 7.5,
      importance: 8,
      confidence: 0.9,
      status: "ongoing",
      location_precision: "exact",
      coordinates: { lat: 43.06, lng: 141.35 },
      occurred_at: new Date().toISOString(),
      event_sequence: seq,
    },
  });

  it("merges a live event onto the globe without a refetch", async () => {
    __resetRealtimeStateForTests();
    render(<MapView mode="events" />);
    await waitFor(() => expect(floodTitleVisible()).toBe(true));
    const callsBefore = getMapEvents.mock.calls.length;

    act(() => __applyRealtimeMessageForTests(liveMessage(99, 1)));

    await waitFor(() => {
      const ids = globeProps.mock.calls.at(-1)[0].events.map((event) => event.id);
      expect(ids).toContain(99);
    });
    expect(getMapEvents.mock.calls.length).toBe(callsBefore);
  });

  it("historical mode queries a stored window and holds live updates", async () => {
    __resetRealtimeStateForTests();
    render(<MapView mode="events" />);
    await waitFor(() => expect(floodTitleVisible()).toBe(true));
    getMapEvents.mockClear();

    fireEvent.click(screen.getByRole("button", { name: "Historical" }));
    await waitFor(() => {
      const windows = getMapEvents.mock.calls
        .map(([params]) => params)
        .filter((params) => params.start && params.end);
      expect(windows.length).toBeGreaterThan(0);
    });
    expect(screen.getByText(/Historical view — events in the selected window before this time/)).toBeInTheDocument();
    expect(screen.getByLabelText("As of (local time)")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Play|Pause|Return to live/ })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("As of (local time)"), {
      target: { value: "2026-04-04T12:30" },
    });
    const expectedEnd = new Date("2026-04-04T12:30").toISOString();
    await waitFor(() => {
      const historicalCalls = getMapEvents.mock.calls
        .map(([params]) => params)
        .filter((params) => params.start && params.end);
      expect(historicalCalls.at(-1).end).toBe(expectedEnd);
      expect(new Date(historicalCalls.at(-1).start).getTime()).toBe(
        new Date(expectedEnd).getTime() - 7 * 24 * 60 * 60 * 1000
      );
    });

    act(() => __applyRealtimeMessageForTests(liveMessage(100, 2)));
    const idsWhileHistorical = globeProps.mock.calls.at(-1)[0].events.map((e) => e.id);
    expect(idsWhileHistorical).not.toContain(100);

    fireEvent.click(screen.getByRole("button", { name: "Live" }));
    await waitFor(() => {
      const ids = globeProps.mock.calls.at(-1)[0].events.map((event) => event.id);
      expect(ids).toContain(100);
    });
  });

  it("heatmap panel shows weighted country scores from the API", async () => {
    __resetRealtimeStateForTests();
    const { getRealtimeHeatmap } = await import("../../services/api.jsx");
    getRealtimeHeatmap.mockImplementation(async () => ({
      countries: [
        { country_code: "JP", country: "Japan", heat_score: 1.234, active_events: 4, critical_events: 1 },
      ],
      formula: "test formula",
    }));
    render(<MapView mode="events" />);
    await waitFor(() => expect(floodTitleVisible()).toBe(true));

    fireEvent.click(screen.getByRole("button", { name: /Heatmap/ }));
    await waitFor(() =>
      expect(screen.getByText(/Weighted from stored events/)).toBeInTheDocument()
    );
    expect(screen.getByText(/1\.23 · 4 active/)).toBeInTheDocument();
  });
});
