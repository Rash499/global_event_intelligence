import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../services/api.jsx", () => ({
  getHistoricalExplore: vi.fn(async () => ({
    start: "2026-11-27T00:00:00Z",
    end: "2026-12-04T00:00:00Z",
    total: 14,
    items: [],
    statistics: {
      summary: {
        events: 14,
        articles: 41,
        countries: 3,
        major_events: 2,
        confidence_scored: 11,
        severity_bands: { critical: 2, high: 3, moderate: 4, low: 2, minimal: 1, unassessed: 2 },
      },
    },
    trend: [
      { day: "2026-12-02", events: 5, articles: 12 },
      { day: "2026-12-03", events: 9, articles: 29 },
    ],
    facets: {
      categories: [{ category: "natural_disaster", count: 8 }],
      countries: [{ code: "JP", name: "Japan", count: 9 }],
      sources: [{ source: "Example Wire", count: 6 }],
      actors: [{ id: 5, name: "Example Agency", count: 4 }],
      regions: [],
    },
    data_quality: { events_without_occurrence_time: 0 },
  })),
}));

const { default: AnalyticsOverviewView } = await import("./AnalyticsOverviewView.jsx");
const api = await import("../../services/api.jsx");

describe("AnalyticsOverviewView", () => {
  it("renders synchronized KPIs, severity bands and distributions from one scope", async () => {
    render(<AnalyticsOverviewView onNavigate={vi.fn()} />);
    expect(await screen.findByText("Reported events")).toBeInTheDocument();
    expect(screen.getByText("14")).toBeInTheDocument();
    expect(screen.getByText("Major events")).toBeInTheDocument();
    // Unassessed confidence = 14 events - 11 scored; never zero-filled.
    expect(screen.getByText("Without confidence score")).toBeInTheDocument();
    expect(screen.getByText("Critical")).toBeInTheDocument();
    expect(screen.getByText("Unassessed")).toBeInTheDocument();
    expect(screen.getByText(/Peak: 9 events on 2026-12-03/)).toBeInTheDocument();
    expect(screen.getByText(/not a measure of real-world incident frequency/)).toBeInTheDocument();
  });

  it("shows plain-language insights, change chips and the previous-period overlay (Analyse UI polish)", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(<AnalyticsOverviewView onNavigate={onNavigate} />);
    await screen.findByText("Reported events");
    // Insight strip: computed from the same explore response, no invented numbers.
    expect(screen.getByText(/Natural Disaster was the most reported category/)).toBeInTheDocument();
    expect(screen.getByText(/Reporting peaked on 2026-12-03/)).toBeInTheDocument();
    expect(screen.getByText(/reached major importance/)).toBeInTheDocument();
    // Previous window returns identical figures in this mock -> honest 0% chips.
    expect((await screen.findAllByText(/vs previous period/)).length).toBeGreaterThan(0);
    // Previous-period overlay can be switched off.
    const toggle = screen.getByLabelText("Compare to previous period");
    expect(toggle).toBeChecked();
    await user.click(toggle);
    expect(toggle).not.toBeChecked();
    // Severity stacked bar is decorative; values stay printed in the rows.
    expect(screen.getByText("Critical")).toBeInTheDocument();
    // Method note is collapsed by default but present.
    expect(screen.getByText("Method & limitations")).toBeInTheDocument();
    // Insight drill-down.
    const user2 = user;
    await user2.click(screen.getByRole("button", { name: /most reported category/ }));
    expect(onNavigate).toHaveBeenCalledWith("historical");
  });

  it("switching period refetches with a new window and marks the active preset", async () => {
    const user = userEvent.setup();
    render(<AnalyticsOverviewView onNavigate={vi.fn()} />);
    await screen.findByText("Reported events");
    const firstCall = api.getHistoricalExplore.mock.calls.at(-1)[0];
    await user.click(screen.getByRole("button", { name: "24H" }));
    expect(screen.getByRole("button", { name: "24H" })).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(api.getHistoricalExplore.mock.calls.length).toBeGreaterThan(1));
    const secondCall = api.getHistoricalExplore.mock.calls.at(-1)[0];
    expect(secondCall.start).not.toBe(firstCall.start);
  });

  it("drills down: countries to country detail, actors to entities, categories to the explorer", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(<AnalyticsOverviewView onNavigate={onNavigate} />);
    await screen.findByText("Reported events");

    await user.click(screen.getByRole("button", { name: /Open country intelligence for Japan/ }));
    expect(onNavigate).toHaveBeenCalledWith("countries", { code: "JP", name: "Japan" });

    await user.click(screen.getByRole("button", { name: "Example Agency" }));
    expect(onNavigate).toHaveBeenCalledWith("entities", { entity: 5 });

    await user.click(screen.getByRole("button", { name: /Explore in Historical Intelligence: Natural Disaster/ }));
    expect(onNavigate).toHaveBeenCalledWith("historical");
  });

  it("shows an error state with retry instead of fabricated figures", async () => {
    api.getHistoricalExplore.mockRejectedValueOnce(new Error("offline"));
    render(<AnalyticsOverviewView onNavigate={vi.fn()} />);
    expect(await screen.findByRole("button", { name: /try again/i })).toBeInTheDocument();
    expect(screen.queryByText("Reported events")).not.toBeInTheDocument();
  });
});
