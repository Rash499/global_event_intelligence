import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getCountriesSummary: vi.fn(),
  getCountryRisk: vi.fn(),
  // Shape mirrors backend/app/intelligence/insights.py country_impact().
  getCountryImpact: vi.fn(async () => ({
    country_code: "JP",
    window_days: 30,
    method: "Event counts and severities are reported values from ingested sources. Claim figures are attributed claims; they are not confirmed casualties or damage.",
    indicators: [{ category: "armed_conflict", events: 3, max_severity: 8.4, source: "stored platform events", kind: "reported", uncertainty: "Depends on provider coverage." }],
    active_situations: 1,
    reported_claims: [{ claim_type: "deaths", value: "12", verification_status: "unverified", claims: 2 }],
  })),
}));

vi.mock("../../services/api.jsx", () => api);

const { default: CountriesView, resolveCountryCode } = await import("./CountriesView.jsx");
const realtime = await import("../../realtime/useRealtimeFeed");

const summaryPayload = {
  count: 2,
  period_days: 30,
  items: [
    {
      country_code: "JP",
      country: "Japan",
      event_count: 3,
      max_severity: 9.1,
      average_severity: 7.0,
      developing: 1,
      trend: { events_24h: 2, events_7d: 3, events_previous_7d: 1, direction: "rising" },
    },
    {
      country_code: "GB",
      country: "United Kingdom",
      event_count: 0,
      max_severity: null,
      average_severity: null,
      developing: 0,
      trend: { events_24h: 0, events_7d: 0, events_previous_7d: 0, direction: "steady" },
    },
  ],
};

const japanRisk = {
  country: "Japan",
  country_code: "JP",
  period_days: 30,
  total_events: 3,
  articles: 5,
  publishers: 2,
  coverage: { level: "partial", note: "5 articles from 2 publishers provide partial coverage." },
  risk_score: {
    score: 42.5,
    level: "moderate",
    formula: "clamp(0.40 × baseline + 0.60 × eventScore + capped provider boosts + applicable floors, 0, 100)",
    baseline: { score: 35, source: "fallback_static_default" },
    event_score: 48.2,
    components: { unrest: 10, conflict: 20, security: 5, information: 60 },
    boosts: { usgs_earthquakes: { score: 2, cap: 8, observations: 1 } },
    floors_applied: [],
    coverage: { warning: null },
  },
  severity_distribution: { critical: 1, high: 1, moderate: 1, low: 0, minimal: 0, unassessed: 0 },
  dimensions: [
    {
      dimension: "natural_disasters",
      event_count: 2,
      average_severity: 8.0,
      max_severity: 9.1,
      developing_events: 1,
      categories: ["natural_disaster"],
      input_event_ids: [1, 2],
      coverage: "observed",
    },
    {
      dimension: "conflict_security",
      event_count: 0,
      average_severity: null,
      max_severity: null,
      developing_events: 0,
      categories: ["armed_conflict"],
      input_event_ids: [],
      coverage: "no_events",
    },
  ],
  movement: { events_24h: 2, events_previous_24h: 1, events_7d: 3, events_previous_7d: 1 },
  active_signals: [
    { category: "natural_disaster", label: "Natural Disasters", event_count: 2, max_severity: 9.1, latest_at: "2026-11-27T03:00:00Z" },
  ],
  timeline: {
    window_days: 7,
    days: [
      { date: "2026-11-21", total: 0, max_severity: null, by_category: {} },
      { date: "2026-11-22", total: 0, max_severity: null, by_category: {} },
      { date: "2026-11-23", total: 0, max_severity: null, by_category: {} },
      { date: "2026-11-24", total: 0, max_severity: null, by_category: {} },
      { date: "2026-11-25", total: 0, max_severity: null, by_category: {} },
      { date: "2026-11-26", total: 1, max_severity: 6.4, by_category: { natural_disaster: { events: 1, max_severity: 6.4 } } },
      { date: "2026-11-27", total: 2, max_severity: 9.1, by_category: { natural_disaster: { events: 2, max_severity: 9.1 } } },
    ],
  },
  recent_events: [
    { id: 1, title: "Magnitude 7.2 earthquake strikes Japan", severity: 9.1, event_state: "ongoing" },
  ],
  methodology: "Indicators are counts and severity averages of stored events.",
  limitations: ["Countries with less collected reporting will show fewer events."],
};

const emptyRisk = {
  ...japanRisk,
  country: "United Kingdom",
  country_code: "GB",
  total_events: 0,
  articles: 0,
  publishers: 0,
  coverage: { level: "none", note: "No reporting was collected for this country in the selected period." },
  severity_distribution: { critical: 0, high: 0, moderate: 0, low: 0, minimal: 0, unassessed: 0 },
  dimensions: japanRisk.dimensions.map((dimension) => ({
    ...dimension,
    event_count: 0,
    average_severity: null,
    max_severity: null,
    developing_events: 0,
    input_event_ids: [],
    coverage: "no_events",
  })),
  movement: { events_24h: 0, events_previous_24h: 0, events_7d: 0, events_previous_7d: 0 },
  active_signals: [],
  timeline: { window_days: 7, days: [] },
  recent_events: [],
};

beforeEach(() => {
  api.getCountriesSummary.mockReset().mockResolvedValue(summaryPayload);
  api.getCountryRisk
    .mockReset()
    .mockImplementation(async (code) => (code === "GB" ? emptyRisk : japanRisk));
});

describe("resolveCountryCode", () => {
  it("normalizes every supported selection shape to an uppercase ISO code", () => {
    expect(resolveCountryCode("jp")).toBe("JP");
    expect(resolveCountryCode(" UA ")).toBe("UA");
    expect(resolveCountryCode({ country: "gb" })).toBe("GB");
    expect(resolveCountryCode({ code: "lk" })).toBe("LK");
    expect(resolveCountryCode({ country_code: "us" })).toBe("US");
  });

  it("rejects shapes that carry no usable code", () => {
    expect(resolveCountryCode(null)).toBeNull();
    expect(resolveCountryCode(undefined)).toBeNull();
    expect(resolveCountryCode({ name: "Nowhere" })).toBeNull();
    expect(resolveCountryCode({ country: undefined, name: "Nowhere" })).toBeNull();
    expect(resolveCountryCode("")).toBeNull();
  });
});

describe("CountriesView (PR-3)", () => {
  it("shows trend, movement, active signals and the 7-day lane timeline", async () => {
    render(<CountriesView initialSelection="JP" />);

    // List trend column: rising, 3 events in 7d vs 1 in the previous 7d.
    await waitFor(() => expect(screen.getByText(/▲/)).toBeInTheDocument());

    // Movement stats + the honest framing of what movement means.
    await waitFor(() => expect(screen.getByText("Events · 24h")).toBeInTheDocument());
    expect(screen.getByText(/Movement compares stored reporting volume/)).toBeInTheDocument();

    // Active-signal chips carry count and worst severity.
    expect(screen.getByText("Active signals")).toBeInTheDocument();
    expect(screen.getByText(/Natural Disasters · 2 events · max 9\.1/)).toBeInTheDocument();
    expect(screen.getByText(/A missing signal means nothing was collected/)).toBeInTheDocument();

    // Lane timeline: Natural & weather lane, 2026-11-27 cell with 2 events.
    expect(screen.getByText("7-day activity")).toBeInTheDocument();
    expect(
      screen.getByTitle(/Natural & weather · 2026-11-27: 2 stored events, max severity 9\.1/)
    ).toBeInTheDocument();
    expect(
      screen.getByTitle(/Natural & weather · 2026-11-21: nothing collected/)
    ).toBeInTheDocument();

    // Severity distribution includes the unassessed bucket.
    expect(screen.getByText("Severity distribution")).toBeInTheDocument();
    expect(screen.getByText(/Unassessed · 0/)).toBeInTheDocument();
  });
});

describe("CountriesView gauge and country search (Analyse UI polish)", () => {
  it("renders the instability gauge from the existing score and filters countries by name", async () => {
    const user = userEvent.setup();
    render(<CountriesView />);
    await user.click(await screen.findByRole("button", { name: /Japan JP/ }));
    expect(await screen.findByRole("img", { name: /Instability score: 42.5 of 100/ })).toBeInTheDocument();
    const search = screen.getByPlaceholderText(/Search a country/);
    await user.type(search, "zzz");
    expect(await screen.findByText(/No countries match “zzz”/)).toBeInTheDocument();
    await user.clear(search);
    await user.type(search, "jap");
    expect(await screen.findByRole("button", { name: "Japan JP" })).toBeInTheDocument();
  });
});

describe("CountriesView comparison (Analyse Phase 3)", () => {
  it("compares two ticked countries on the same period's metrics, unassessed shown as —", async () => {
    const user = userEvent.setup();
    render(<CountriesView />);
    await screen.findByLabelText("Compare Japan");

    expect(screen.queryByText("Country comparison")).not.toBeInTheDocument();
    await user.click(screen.getByLabelText("Compare Japan"));
    expect(screen.queryByText("Country comparison")).not.toBeInTheDocument();
    await user.click(screen.getByLabelText("Compare United Kingdom"));

    expect(await screen.findByText("Country comparison")).toBeInTheDocument();
    expect(screen.getByText("Japan (JP)")).toBeInTheDocument();
    expect(screen.getByText("United Kingdom (GB)")).toBeInTheDocument();
    // GB has no severities: exact-value cells say —, never 0.
    const gbRow = screen.getByText("United Kingdom (GB)").closest("tr");
    expect(gbRow).toHaveTextContent("—");

    await user.click(screen.getByRole("button", { name: "Clear comparison" }));
    expect(screen.queryByText("Country comparison")).not.toBeInTheDocument();
  });
});

describe("CountriesView selection flow (blank-page regression)", () => {
  it("clicking a country opens its details instead of blanking the page", async () => {
    render(<CountriesView />);
    // No selection yet: the picker prompt, and no detail request made.
    await waitFor(() => expect(screen.getByText("Select a country")).toBeInTheDocument());
    expect(api.getCountryRisk).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /Japan/ }));

    // The detail renders (this exact click used to throw on
    // `risk.data.country` while data was still null and unmount the
    // entire application: the reported blank page).
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Japan" })).toBeInTheDocument()
    );
    expect(screen.getByText("Instability score")).toBeInTheDocument();
    expect(api.getCountryRisk).toHaveBeenCalledWith("JP", 30);
  });

  it("accepts a lowercase { code } selection object and normalizes it", async () => {
    render(<CountriesView initialSelection={{ code: "jp" }} />);
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Japan" })).toBeInTheDocument()
    );
    expect(api.getCountryRisk).toHaveBeenCalledWith("JP", 30);
  });

  it("an unusable selection shape shows the picker, never a blank page", async () => {
    render(<CountriesView initialSelection={{ name: "Nowhere" }} />);
    await waitFor(() => expect(screen.getByText("Select a country")).toBeInTheDocument());
    expect(api.getCountryRisk).not.toHaveBeenCalled();
  });

  it("switching countries never shows the previous country while loading", async () => {
    let resolveGB;
    api.getCountryRisk.mockImplementation((code) =>
      code === "GB"
        ? new Promise((resolve) => { resolveGB = () => resolve(emptyRisk); })
        : Promise.resolve(japanRisk)
    );
    render(<CountriesView initialSelection="JP" />);
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Japan" })).toBeInTheDocument()
    );

    fireEvent.click(screen.getByRole("button", { name: /United Kingdom/ }));

    // While GB loads: a loading state, and Japan's figures are gone.
    await waitFor(() =>
      expect(screen.getByText("Loading country indicators")).toBeInTheDocument()
    );
    expect(screen.queryByRole("heading", { name: "Japan" })).not.toBeInTheDocument();

    resolveGB();
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "United Kingdom" })).toBeInTheDocument()
    );
  });

  it("a country with no events renders an honest empty state", async () => {
    render(<CountriesView initialSelection="GB" />);
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "United Kingdom" })).toBeInTheDocument()
    );
    expect(screen.getByText(/Coverage: none/)).toBeInTheDocument();
    expect(screen.getByText("No recent events")).toBeInTheDocument();
  });

  it("an API failure shows an error state and retry recovers", async () => {
    api.getCountryRisk
      .mockRejectedValueOnce(new Error("backend down"))
      .mockResolvedValue(japanRisk);
    render(<CountriesView initialSelection="JP" />);

    await waitFor(() =>
      expect(screen.getByText("Country indicators unavailable")).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Japan" })).toBeInTheDocument()
    );
  });

  it("an unknown country code surfaces the API error instead of a blank page", async () => {
    api.getCountryRisk.mockRejectedValue({
      response: { status: 404, data: { detail: "Unknown country code" } },
      message: "Request failed with status code 404",
    });
    render(<CountriesView initialSelection="XX" />);
    await waitFor(() =>
      expect(screen.getByText("Country indicators unavailable")).toBeInTheDocument()
    );
    expect(screen.getByText("Unknown country code")).toBeInTheDocument();
  });

  it("refreshes country intelligence when a live event lands", async () => {
    realtime.__resetRealtimeStateForTests();
    render(<CountriesView initialSelection="JP" />);
    await waitFor(() => expect(screen.getByRole("heading", { name: "Japan" })).toBeInTheDocument());
    api.getCountriesSummary.mockClear();
    api.getCountryRisk.mockClear();

    act(() => realtime.__applyRealtimeMessageForTests({
      id: "countries-live-1",
      type: "event_created",
      schema_version: "1.0",
      timestamp: "2026-11-29T00:00:00Z",
      sequence: 1,
      payload: {
        event_id: 501,
        title: "Live country sync event",
        category: "natural_disaster",
        country: "Japan",
        country_code: "JP",
        severity: 8,
        importance: 8,
        confidence: 0.9,
        status: "ongoing",
        location_precision: "exact",
        coordinates: { lat: 35.68, lng: 139.69 },
        event_sequence: 1,
      },
    }));

    await waitFor(() => expect(api.getCountriesSummary).toHaveBeenCalled(), { timeout: 2500 });
    await waitFor(() => expect(api.getCountryRisk).toHaveBeenCalledWith("JP", 30), { timeout: 2500 });
  });

});
