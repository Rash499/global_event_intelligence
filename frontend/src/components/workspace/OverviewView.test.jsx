import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../services/api.jsx", () => ({
  getDashboardOverview: vi.fn(async () => ({
    totals: {},
    severity_distribution: [],
    countries: [],
    source_mix: [],
    important_events: [],
    coverage: {},
    freshness: {},
    event_states: [],
  })),
  // Shape mirrors backend/app/intelligence/insights.py early_warning()
  // exactly — a drift here once crashed the map dock's Summary tab on
  // real data while mocked unit tests stayed green.
  getEarlyWarning: vi.fn(async () => ({
    window_days: 7,
    generated_at: "2026-11-27T00:00:00Z",
    method: "Observed reporting change only. This is not a forecast and says nothing about places with no reporting coverage.",
    findings: [
      {
        country_code: "KE",
        risk_band: "elevated",
        events: 5,
        max_severity: 9,
        baseline_events_per_window: 1,
        ratio: 5,
        reasons: ["5 events in 7d vs 1.0/window baseline (5.0x)"],
        evidence_events: [],
      },
    ],
  })),
  searchEvidence: vi.fn(async (query) =>
    query.includes("volcano")
      ? {
          status: "abstained",
          reason: "No stored events match this query. The platform will not answer from outside its evidence base.",
          query,
          results: [],
        }
      : {
          status: "evidence",
          query,
          results: [
            {
              event_id: 31,
              title: "Earthquake strikes Sendai",
              category: "natural_disaster",
              country: "Japan",
              severity: 8,
              occurred_at: "2026-11-27T00:00:00Z",
              matched_terms: 2,
              citations: [
                { article_id: 5, title: "Wire report", publisher: "Wire Service", url: "https://example.com/5", published_at: null },
              ],
            },
          ],
        },
  ),
  geojsonUrl: vi.fn((kind, days = 7) => `/api/geoint/${kind}.geojson?days=${days}`),
  getAnomalies: vi.fn(async () => ({ items: [], count: 0 })),
  getConvergence: vi.fn(async () => ({
    window_days: 7,
    min_groups: 3,
    definition: "A category group counts as escalating for a country when...",
    count: 1,
    items: [
      {
        country_code: "JP",
        country: "Japan",
        escalated_groups: 3,
        total_current: 6,
        total_previous: 1,
        max_severity: 7.5,
        groups: [
          {
            group: "conflict_security",
            label: "Conflict & security",
            current: 2,
            previous: 1,
            max_severity: 7.0,
            escalated: true,
            reasons: ["volume_increase"],
            evidence: [{ id: 11, title: "Clash A", category: "armed_conflict", severity: 7.0, occurred_at: "2026-11-27T00:00:00Z" }],
          },
          {
            group: "natural_weather",
            label: "Natural & weather",
            current: 2,
            previous: 0,
            max_severity: 7.5,
            escalated: true,
            reasons: ["volume_increase"],
            evidence: [{ id: 12, title: "Quake A", category: "natural_disaster", severity: 7.5, occurred_at: "2026-11-27T00:00:00Z" }],
          },
          {
            group: "politics_unrest",
            label: "Politics & unrest",
            current: 2,
            previous: 0,
            max_severity: 5.5,
            escalated: true,
            reasons: ["volume_increase"],
            evidence: [],
          },
        ],
      },
    ],
  })),
}));

const { default: OverviewView } = await import("./OverviewView.jsx");
const api = await import("../../services/api.jsx");

describe("OverviewView convergence panel", () => {
  it("shows country and provider bars derived from stored totals", async () => {
    api.getDashboardOverview.mockResolvedValueOnce({
      totals: { active_events: 12 },
      severity_distribution: [],
      countries: [
        { country_code: "JP", country: "Japan", event_count: 8, max_severity: 8 },
        { country_code: "KE", country: "Kenya", event_count: 4, max_severity: 6 },
      ],
      source_mix: [
        { provider: "gdelt", articles: 9, publishers: 3 },
        { provider: "rss", articles: 3, publishers: 2 },
      ],
      important_events: [],
      coverage: {},
      freshness: {},
      event_states: [],
    });

    render(<OverviewView onSelectEvent={vi.fn()} onNavigate={vi.fn()} />);

    const countriesHeading = await screen.findByRole("heading", { name: "Top countries" });
    const countriesPanel = within(countriesHeading.closest("section"));
    const sourcePanel = within(screen.getByRole("heading", { name: "Source mix" }).closest("section"));
    const japanRow = (await countriesPanel.findByRole("button", { name: "Japan" })).closest("li");
    const kenyaRow = countriesPanel.getByRole("button", { name: "Kenya" }).closest("li");
    const gdeltRow = sourcePanel.getByText("gdelt").closest("li");
    const rssRow = sourcePanel.getByText("rss").closest("li");

    expect(japanRow.querySelector(".ws-overview-rank-track > span")).toHaveStyle({ width: "100%" });
    expect(kenyaRow.querySelector(".ws-overview-rank-track > span")).toHaveStyle({ width: "50%" });
    expect(gdeltRow.querySelector(".ws-overview-rank-track > span")).toHaveStyle({ width: "75%" });
    expect(rssRow.querySelector(".ws-overview-rank-track > span")).toHaveStyle({ width: "25%" });
  });

  it("paginates long country and provider lists and returns to the previous page", async () => {
    const user = userEvent.setup();
    api.getDashboardOverview.mockResolvedValueOnce({
      totals: {},
      severity_distribution: [],
      countries: Array.from({ length: 7 }, (_, index) => ({
        country_code: `C${index + 1}`,
        country: `Country ${index + 1}`,
        event_count: 7 - index,
      })),
      source_mix: Array.from({ length: 7 }, (_, index) => ({
        provider: `provider-${index + 1}`,
        articles: 7 - index,
        publishers: 1,
      })),
      important_events: [],
      coverage: {},
      freshness: {},
      event_states: [],
    });

    render(<OverviewView onSelectEvent={vi.fn()} onNavigate={vi.fn()} />);

    const countriesHeading = await screen.findByRole("heading", { name: "Top countries" });
    const countriesPanel = within(countriesHeading.closest("section"));
    const sourcePanel = within(screen.getByRole("heading", { name: "Source mix" }).closest("section"));
    expect(countriesPanel.getByRole("button", { name: "Country 1" })).toBeInTheDocument();
    expect(countriesPanel.queryByRole("button", { name: "Country 6" })).not.toBeInTheDocument();

    await user.click(countriesPanel.getByRole("button", { name: "Next countries page" }));
    expect(countriesPanel.getByRole("button", { name: "Country 6" })).toBeInTheDocument();
    expect(countriesPanel.getByRole("status")).toHaveTextContent("Showing 6–7 of 7");
    await user.click(countriesPanel.getByRole("button", { name: "Previous countries page" }));
    expect(countriesPanel.getByRole("button", { name: "Country 1" })).toBeInTheDocument();

    expect(sourcePanel.getByText("provider-1")).toBeInTheDocument();
    expect(sourcePanel.queryByText("provider-6")).not.toBeInTheDocument();
    await user.click(sourcePanel.getByRole("button", { name: "Next sources page" }));
    expect(sourcePanel.getByText("provider-6")).toBeInTheDocument();
    expect(sourcePanel.getByRole("status")).toHaveTextContent("Showing 6–7 of 7");
  });

  it("keeps the priority queue compact and stacks coverage beneath it", async () => {
    api.getDashboardOverview.mockResolvedValueOnce({
      totals: {},
      severity_distribution: [],
      countries: [],
      source_mix: [],
      important_events: Array.from({ length: 7 }, (_, index) => ({
        id: index + 1,
        title: `Priority event ${index + 1}`,
        category: "natural_disaster",
        country: "Japan",
        severity: 7,
        confidence: 0.8,
        priority_score: 8,
        event_state: "developing",
        occurred_at: "2026-12-07T10:00:00Z",
        independent_source_count: 2,
      })),
      coverage: {},
      freshness: {},
      event_states: [],
    });

    render(<OverviewView onSelectEvent={vi.fn()} onNavigate={vi.fn()} />);

    const priorityHeading = await screen.findByRole("heading", { name: "Priority queue" });
    const priorityPanel = priorityHeading.closest("section");
    const leftStack = priorityPanel.parentElement;
    const rightStack = screen.getByRole("heading", { name: "Situations" }).closest("section").parentElement;

    expect(leftStack).toHaveClass("ws-overview-left-stack");
    expect(within(leftStack).getByRole("heading", { name: "Coverage" })).toBeInTheDocument();
    expect(within(leftStack).getByRole("heading", { name: "Anomalies" })).toBeInTheDocument();
    expect(rightStack).toHaveClass("ws-overview-right-stack");
    expect(priorityPanel.querySelectorAll(".ws-event-row")).toHaveLength(5);
    expect(within(priorityPanel).getByRole("button", { name: "Next priority events page" })).toBeInTheDocument();
  });

  it("lists converging countries with group chips and clickable evidence", async () => {
    const onSelectEvent = vi.fn();
    render(<OverviewView onSelectEvent={onSelectEvent} onNavigate={vi.fn()} />);

    await waitFor(() => expect(screen.getByText("Convergence")).toBeInTheDocument());
    expect(screen.getByText("Japan")).toBeInTheDocument();
    expect(screen.getByText(/3 groups escalating/)).toBeInTheDocument();
    expect(screen.getByText(/Conflict & security · 2 vs 1 · max 7\.0/)).toBeInTheDocument();
    expect(screen.getByText(/Natural & weather · 2 vs 0 · max 7\.5/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Quake A" }));
    expect(onSelectEvent).toHaveBeenCalledWith(expect.objectContaining({ id: 12 }));

    // Early warning panel: band, baseline comparison and method label.
    expect(screen.getByText("Early warning")).toBeInTheDocument();
    expect(screen.getByText("KE")).toBeInTheDocument();
    expect(screen.getByText("elevated")).toBeInTheDocument();
    // The count line and the backend reason both state the window.
    expect(screen.getAllByText(/5 events in 7d/)).toHaveLength(2);
    expect(screen.getByText(/\(5×\)/)).toBeInTheDocument();
    expect(screen.getAllByText(/not a forecast/i).length).toBeGreaterThan(0);

    // GeoJSON export links point at the Phase 5 endpoints.
    expect(screen.getByRole("link", { name: "Events (7d)" })).toHaveAttribute(
      "href",
      "/api/geoint/events.geojson?days=7",
    );
    expect(screen.getByRole("link", { name: "Situations" })).toHaveAttribute(
      "href",
      "/api/geoint/situations.geojson?days=7",
    );
  });

  it("evidence search returns cited events and abstains honestly", async () => {
    const user = userEvent.setup();
    const onSelectEvent = vi.fn();
    render(<OverviewView onSelectEvent={onSelectEvent} onNavigate={vi.fn()} />);

    await user.type(await screen.findByLabelText("Search stored events"), "earthquake Sendai");
    await user.click(screen.getByRole("button", { name: "Search evidence" }));
    const result = await screen.findByRole("button", { name: "Earthquake strikes Sendai" });
    expect(screen.getByText(/cited by Wire Service/)).toBeInTheDocument();
    await user.click(result);
    expect(onSelectEvent).toHaveBeenCalledWith({ id: 31 });

    await user.clear(screen.getByLabelText("Search stored events"));
    await user.type(screen.getByLabelText("Search stored events"), "volcano Reykjavik");
    await user.click(screen.getByRole("button", { name: "Search evidence" }));
    expect(await screen.findByText(/will not answer from outside its evidence base/)).toBeInTheDocument();
  });

  it("explains when evidence search is unavailable (signed out or API down)", async () => {
    const user = userEvent.setup();
    api.searchEvidence.mockRejectedValueOnce(new Error("401"));
    render(<OverviewView onSelectEvent={vi.fn()} onNavigate={vi.fn()} />);
    await user.type(await screen.findByLabelText("Search stored events"), "harbour blockade");
    await user.click(screen.getByRole("button", { name: "Search evidence" }));
    expect(
      await screen.findByText("Evidence search needs a signed-in account and a reachable API."),
    ).toBeInTheDocument();
  });
});
