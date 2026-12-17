import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getHistoricalExplore: vi.fn(),
  compareHistoricalPeriods: vi.fn(),
}));

vi.mock("../services/api.jsx", () => api);

const { default: HistoricalIntelligenceDashboard } = await import(
  "./HistoricalIntelligenceDashboard.jsx"
);

const exploreResponse = (overrides = {}) => ({
  start: "2026-11-26T00:00:00Z",
  end: "2026-12-03T00:00:00Z",
  total: 2,
  page: 1,
  page_size: 25,
  total_pages: 1,
  items: [
    {
      id: 11, title: "Harbour protest grows", summary: "Workers gather at the port.",
      category: "protest_unrest", country: "Sri Lanka", country_code: "LK",
      location_text: "Colombo", occurred_at: "2026-12-01T09:00:00Z",
      occurred_at_precision: "timestamp", importance: 9, confidence: 0.8,
      reporting_volume: 14, sources: ["Wire Service", "Daily Paper"],
    },
    {
      id: 12, title: "Unscored wire brief", summary: "",
      category: "natural_disaster", country: "Sri Lanka", country_code: "LK",
      location_text: null, occurred_at: "2026-12-02T09:00:00Z",
      occurred_at_precision: "day", importance: null, confidence: null,
      reporting_volume: 1, sources: [],
    },
  ],
  statistics: {
    summary: {
      events: 2, articles: 15, major_events: 1, countries: 1,
      average_importance: 9.0, average_confidence: 0.8, confidence_coverage: 0.5,
    },
  },
  trend: [
    { day: "2026-12-01", events: 1, articles: 14 },
    { day: "2026-12-02", events: 1, articles: 1 },
  ],
  facets: {
    countries: [{ code: "LK", name: "Sri Lanka", count: 2 }],
    categories: [
      { category: "protest_unrest", count: 1 },
      { category: "natural_disaster", count: 1 },
    ],
    sources: [{ source: "Wire Service", count: 1 }],
    actors: [{ id: 5, name: "Dock Workers Union", count: 1 }],
    regions: ["Asia", "Europe"],
  },
  data_quality: { events_without_occurrence_time: 3 },
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  api.getHistoricalExplore.mockResolvedValue(exploreResponse());
  api.compareHistoricalPeriods.mockResolvedValue({
    summary: { events_change: 2, articles_change: 5 },
    category_changes: [{ key: "protest_unrest", before: 0, after: 1 }],
  });
});

const lastParams = () => api.getHistoricalExplore.mock.calls.at(-1)[0];

describe("Historical trend drill-down (Analyse Phase 4)", () => {
  it("activating a day bar scopes the explorer to that single day", async () => {
    const user = userEvent.setup();
    render(<HistoricalIntelligenceDashboard onOpenEvent={() => {}} />);
    const dayButton = await screen.findByRole("button", { name: "Show records for 2026-12-02 only" });
    const callsBefore = api.getHistoricalExplore.mock.calls.length;
    await user.click(dayButton);
    await waitFor(() =>
      expect(api.getHistoricalExplore.mock.calls.length).toBeGreaterThan(callsBefore)
    );
    expect(lastParams().start).toBe("2026-12-02T00:00:00.000Z");
    expect(lastParams().end).toBe("2026-12-03T00:00:00.000Z");
  });
});

describe("HistoricalIntelligenceDashboard", () => {
  it("renders synchronized KPIs, trend and event cards from one scope", async () => {
    render(<HistoricalIntelligenceDashboard onBack={() => {}} onOpenEvent={() => {}} />);

    expect(await screen.findByRole("button", { name: "Harbour protest grows" })).toBeInTheDocument();
    expect(screen.getByText("Unscored wire brief")).toBeInTheDocument();
    // Missing scores stay honest: not assessed, never 0.
    expect(screen.getAllByText("not assessed")).toHaveLength(2);
    expect(screen.getByText(/2 matching events/)).toBeInTheDocument();
    expect(screen.getByText(/3 stored events have no occurrence time/)).toBeInTheDocument();
    expect(screen.getByText(/14 articles · Wire Service, Daily Paper/)).toBeInTheDocument();
    expect(lastParams()).toMatchObject({ sort: "event_date", direction: "desc", page: 1 });
  });

  it("opens the existing investigation when an event is clicked", async () => {
    const user = userEvent.setup();
    const onOpenEvent = vi.fn();
    render(<HistoricalIntelligenceDashboard onBack={() => {}} onOpenEvent={onOpenEvent} />);
    await user.click(await screen.findByRole("button", { name: "Harbour protest grows" }));
    expect(onOpenEvent).toHaveBeenCalledWith(expect.objectContaining({ id: 11 }));
  });

  it("switches quick ranges and re-queries", async () => {
    const user = userEvent.setup();
    render(<HistoricalIntelligenceDashboard onBack={() => {}} onOpenEvent={() => {}} />);
    await screen.findByRole("button", { name: "Harbour protest grows" });
    const callsBefore = api.getHistoricalExplore.mock.calls.length;
    await user.click(screen.getByRole("button", { name: "24H" }));
    await waitFor(() => expect(api.getHistoricalExplore.mock.calls.length).toBeGreaterThan(callsBefore));
    const rangeMs = new Date(lastParams().end) - new Date(lastParams().start);
    expect(Math.abs(rangeMs - 86400000)).toBeLessThan(60000);
  });

  it("validates custom ranges and applies a valid one", async () => {
    const user = userEvent.setup();
    render(<HistoricalIntelligenceDashboard onBack={() => {}} onOpenEvent={() => {}} />);
    await screen.findByRole("button", { name: "Harbour protest grows" });
    await user.click(screen.getByRole("button", { name: "Custom" }));

    const startInput = screen.getByLabelText("Start date");
    const endInput = screen.getByLabelText("End date");
    fireEvent.change(startInput, { target: { value: "2026-11-10" } });
    fireEvent.change(endInput, { target: { value: "2026-11-01" } });
    await user.click(screen.getByRole("button", { name: "Apply range" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/End date cannot be earlier/);
    expect(lastParams().start).not.toBe("2026-11-10T00:00:00.000Z");

    fireEvent.change(endInput, { target: { value: "2026-11-20" } });
    await user.click(screen.getByRole("button", { name: "Apply range" }));
    await waitFor(() => expect(lastParams().start).toBe("2026-11-10T00:00:00.000Z"));
  });

  it("sends search and combined filters, shows chips, clears all", async () => {
    const user = userEvent.setup();
    render(<HistoricalIntelligenceDashboard onBack={() => {}} onOpenEvent={() => {}} />);
    await screen.findByRole("button", { name: "Harbour protest grows" });

    await user.type(screen.getByLabelText("Search historical events"), "harbour");
    await user.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() => expect(lastParams().search).toBe("harbour"));

    await user.click(screen.getByRole("button", { name: /Filters \(1\)/ }));
    await user.click(screen.getByLabelText(/Protest Unrest/));
    await waitFor(() => expect(lastParams().categories).toBe("protest_unrest"));
    expect(screen.getByText("Category: Protest Unrest")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Clear all filters" }));
    await waitFor(() => {
      expect(lastParams().search).toBeUndefined();
      expect(lastParams().categories).toBeUndefined();
    });
  });

  it("paginates with accurate totals", async () => {
    const user = userEvent.setup();
    api.getHistoricalExplore.mockResolvedValue(exploreResponse({ total: 30, total_pages: 2 }));
    render(<HistoricalIntelligenceDashboard onBack={() => {}} onOpenEvent={() => {}} />);
    await screen.findByRole("button", { name: "Harbour protest grows" });
    expect(screen.getByText(/Page 1 of 2 · 30 results/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next →" }));
    await waitFor(() => expect(lastParams().page).toBe(2));
  });

  it("shows an honest empty state and error state with retry", async () => {
    api.getHistoricalExplore.mockResolvedValue(
      exploreResponse({ total: 0, total_pages: 0, items: [], trend: [] }),
    );
    const { container, unmount } = render(<HistoricalIntelligenceDashboard onBack={() => {}} onOpenEvent={() => {}} />);
    expect(await screen.findByText("No events match this scope")).toBeInTheDocument();
    expect(container.querySelector(".ws-empty-content > p > div")).toBeNull();
    expect(container.querySelector(".ws-empty-content > div > button")).toHaveTextContent("Clear all filters");
    unmount();

    api.getHistoricalExplore.mockRejectedValueOnce(new Error("down"));
    render(<HistoricalIntelligenceDashboard onBack={() => {}} onOpenEvent={() => {}} />);
    expect(await screen.findByText("Historical intelligence unavailable")).toBeInTheDocument();
    api.getHistoricalExplore.mockResolvedValue(exploreResponse());
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Harbour protest grows" })).toBeInTheDocument();
  });
});

describe("HistoricalIntelligenceDashboard custom range display and validation", () => {
  const utcDay = (offsetDays) =>
    new Date(Date.now() + offsetDays * 86400000).toISOString().slice(0, 10);

  const openCustom = async (user) => {
    render(<HistoricalIntelligenceDashboard onBack={() => {}} onOpenEvent={() => {}} />);
    await screen.findByRole("button", { name: "Harbour protest grows" });
    await user.click(screen.getByRole("button", { name: "Custom" }));
    return {
      startInput: screen.getByLabelText("Start date"),
      endInput: screen.getByLabelText("End date"),
    };
  };

  it("displays the selected inclusive end date, not the exclusive API end", async () => {
    const user = userEvent.setup();
    const { startInput, endInput } = await openCustom(user);
    fireEvent.change(startInput, { target: { value: "2026-11-10" } });
    fireEvent.change(endInput, { target: { value: "2026-11-20" } });
    await user.click(screen.getByRole("button", { name: "Apply range" }));

    await waitFor(() => expect(lastParams().start).toBe("2026-11-10T00:00:00.000Z"));
    // API end remains the exclusive next midnight...
    expect(lastParams().end).toBe("2026-11-21T00:00:00.000Z");
    // ...but nothing on screen shows the following day.
    expect(screen.getAllByText(/20 Nov 2026/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/21 Nov 2026/)).not.toBeInTheDocument();
  });

  it("rejects a future start date without querying", async () => {
    const user = userEvent.setup();
    const { startInput, endInput } = await openCustom(user);
    const calls = api.getHistoricalExplore.mock.calls.length;
    fireEvent.change(startInput, { target: { value: utcDay(1) } });
    fireEvent.change(endInput, { target: { value: utcDay(2) } });
    await user.click(screen.getByRole("button", { name: "Apply range" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Start date cannot be in the future/);
    expect(api.getHistoricalExplore.mock.calls.length).toBe(calls);
  });

  it("rejects a future end date without querying or clamping", async () => {
    const user = userEvent.setup();
    const { startInput, endInput } = await openCustom(user);
    const calls = api.getHistoricalExplore.mock.calls.length;
    fireEvent.change(startInput, { target: { value: utcDay(-2) } });
    fireEvent.change(endInput, { target: { value: utcDay(1) } });
    await user.click(screen.getByRole("button", { name: "Apply range" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/End date cannot be in the future/);
    expect(api.getHistoricalExplore.mock.calls.length).toBe(calls);
  });

  it("accepts a range ending today and a one-day range as entered", async () => {
    const user = userEvent.setup();
    const { startInput, endInput } = await openCustom(user);
    fireEvent.change(startInput, { target: { value: utcDay(-2) } });
    fireEvent.change(endInput, { target: { value: utcDay(0) } });
    await user.click(screen.getByRole("button", { name: "Apply range" }));
    await waitFor(() =>
      expect(lastParams().start).toBe(`${utcDay(-2)}T00:00:00.000Z`),
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    fireEvent.change(startInput, { target: { value: "2026-11-15" } });
    fireEvent.change(endInput, { target: { value: "2026-11-15" } });
    await user.click(screen.getByRole("button", { name: "Apply range" }));
    await waitFor(() => expect(lastParams().start).toBe("2026-11-15T00:00:00.000Z"));
    expect(lastParams().end).toBe("2026-11-16T00:00:00.000Z");
  });
});

describe("Historical shared chart legend (Analyse UI polish)", () => {
  it("states that every chart shares the page filters", async () => {
    render(<HistoricalIntelligenceDashboard onOpenEvent={() => {}} />);
    expect(await screen.findByLabelText("How to read the charts on this page")).toHaveTextContent(
      "Every chart and result on this page shares the same date range, search and filters"
    );
  });
});
