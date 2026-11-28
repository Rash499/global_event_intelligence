import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../services/api.jsx", () => ({
  getCountryRisk: vi.fn(async () => ({
    country: "Sri Lanka",
    country_code: "LK",
    period_days: 7,
    total_events: 12,
    articles: 30,
    publishers: 6,
    movement: { events_24h: 2, events_7d: 9 },
  })),
}));

const { default: MapIntelPanel } = await import("./MapIntelPanel.jsx");

const baseProps = {
  mode: "events",
  days: 7,
  selected: null,
  detailEvent: null,
  detailLoading: false,
  detailError: null,
  onRetryDetail: vi.fn(),
  onBackFromEvent: vi.fn(),
  onOpenInvestigation: vi.fn(),
  onOpenRelated: vi.fn(),
  selectedCluster: null,
  onCloseCluster: vi.fn(),
  onOpenClusterEvent: vi.fn(),
  onZoomCluster: vi.fn(),
  selectedCountry: null,
  countryEvents: [],
  shadingRow: null,
  onBackFromCountry: vi.fn(),
  onOpenCountryPage: vi.fn(),
  onSelectPoint: vi.fn(),
  visibleItems: [],
  plottableCount: 0,
  countryPointsCount: 0,
  countryLevel: [],
  unknownLocationCount: 0,
  topCountries: [],
  onSelectCountryRow: vi.fn(),
  spatial: { data: { items: [] }, error: null, reload: vi.fn() },
  replayActive: false,
  backendCoverage: null,
  effectiveShading: [],
  onShadingCountry: vi.fn(),
  scope: "all",
  rowsFetched: 0,
  rowsCap: 2000,
  layersOn: 7,
  layersTotal: 7,
  clusterCount: 0,
  legendNote: "test note",
  showEmpty: false,
  majorDefinition: "severity ≥ 6.5 or importance ≥ 8",
};

const quake = {
  id: 8,
  title: "Magnitude 7.2 earthquake near Tokyo",
  category: "natural_disaster",
  country: "Japan",
  country_code: "JP",
  latitude: 35.67,
  longitude: 139.65,
  location_precision: "approximate",
  severity: 9.1,
  importance: 4.0,
  confidence: 0.35,
  priority_score: 8.8,
  occurred_at: "2026-01-01T00:00:00Z",
  first_seen_at: "2026-01-01T01:00:00Z",
};

describe("MapIntelPanel", () => {
  it("global state shows metrics from the actual filtered set", () => {
    render(
      <MapIntelPanel
        {...baseProps}
        visibleItems={[quake, { ...quake, id: 9, severity: 3 }]}
        plottableCount={2}
        countryPointsCount={1}
        topCountries={[{ code: "JP", name: "Japan", events: 2, max_severity: 9.1 }]}
      />
    );
    expect(screen.getByText("Global situation")).toBeInTheDocument();
    expect(screen.getByText("High severity (≥ 6.5)")).toBeInTheDocument();
    expect(screen.getByText("With usable locations")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Japan" })).toBeInTheDocument();
  });

  it("event state keeps severity, importance, priority and confidence separate", () => {
    render(<MapIntelPanel {...baseProps} selected={quake} detailEvent={{ ...quake, sources: [] }} />);
    // Severity 9.1 drives the story; importance is the *separate* 4.0,
    // priority is labelled as ranking, confidence stays 0-1.
    expect(screen.getByText("9.1 / 10")).toBeInTheDocument();
    expect(screen.getByText("4.0 / 10")).toBeInTheDocument();
    expect(screen.getByText("Priority (ranking)")).toBeInTheDocument();
    expect(screen.getByText("0.35")).toBeInTheDocument();
    expect(screen.getByText("Occurred")).toBeInTheDocument();
    expect(screen.getByText("First observed")).toBeInTheDocument();
  });

  it("renders the structured confidence_explanation object without crashing", () => {
    // Regression: the backend returns confidence_explanation as an
    // OBJECT ({summary, corroboration_level, …}) and the panel used to
    // render it directly in a <p>, crashing React ("Objects are not
    // valid as a React child") whenever a user clicked a map event.
    render(
      <MapIntelPanel
        {...baseProps}
        selected={quake}
        detailEvent={{
          ...quake,
          sources: [],
          confidence_explanation: {
            summary: "Confidence is moderate: reporting comes from 2 independent publishers.",
            corroboration_level: "multiple_independent",
            corroboration_description: "Reported independently by multiple publisher families.",
            independent_publishers: 2,
            syndicated_publishers: 1,
            publisher_families: ["Wire A", "Wire B"],
            duplicate_pairs: [],
            limitations: ["Single language coverage"],
            state_reason: "Ongoing event",
          },
        }}
      />
    );
    expect(screen.getByText(/Confidence is moderate/)).toBeInTheDocument();
    expect(screen.getByText(/Reported independently by multiple publisher families/)).toBeInTheDocument();
    expect(screen.getByText(/1 syndicated/)).toBeInTheDocument();
    expect(screen.getByText(/Single language coverage/)).toBeInTheDocument();
  });

  it("still accepts a plain-string confidence_explanation (older records)", () => {
    render(
      <MapIntelPanel
        {...baseProps}
        selected={quake}
        detailEvent={{ ...quake, sources: [], confidence_explanation: "Based on 3 independent sources." }}
      />
    );
    expect(screen.getByText("Based on 3 independent sources.")).toBeInTheDocument();
  });

  it("shows loading instead of the previous event's detail while the next loads", () => {
    render(<MapIntelPanel {...baseProps} selected={quake} detailEvent={null} detailLoading />);
    expect(screen.getByText(/Loading event intelligence/)).toBeInTheDocument();
    expect(screen.queryByText(/AI assessment/)).not.toBeInTheDocument();
  });

  it("shows an error state with retry for a failed detail request", () => {
    const onRetryDetail = vi.fn();
    render(
      <MapIntelPanel
        {...baseProps}
        selected={quake}
        detailEvent={null}
        detailError={new Error("boom")}
        onRetryDetail={onRetryDetail}
      />
    );
    expect(screen.getByText("Event detail unavailable")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Try again/ }));
    expect(onRetryDetail).toHaveBeenCalledTimes(1);
  });

  it("missing scores are honest: not assessed / not scored, never borrowed", () => {
    const bare = { ...quake, severity: null, importance: null, confidence: null, priority_score: null };
    render(<MapIntelPanel {...baseProps} selected={bare} detailEvent={{ ...bare, sources: [] }} />);
    expect(screen.getByText("not assessed")).toBeInTheDocument();
    expect(screen.getByText("not scored")).toBeInTheDocument();
  });

  it("renders backend relationships as related events with navigation", () => {
    const onOpenRelated = vi.fn();
    render(
      <MapIntelPanel
        {...baseProps}
        selected={quake}
        onOpenRelated={onOpenRelated}
        detailEvent={{
          ...quake,
          sources: [],
          relationships: [
            { event_id: 21, title: "Tsunami advisory issued", relationship: "follow_up", severity: 6.0 },
          ],
        }}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: /Tsunami advisory/ }));
    expect(onOpenRelated).toHaveBeenCalledWith(21);
  });

  it("opens the full investigation only on explicit action", () => {
    const onOpenInvestigation = vi.fn();
    render(
      <MapIntelPanel
        {...baseProps}
        selected={quake}
        onOpenInvestigation={onOpenInvestigation}
        detailEvent={{ ...quake, sources: [] }}
      />
    );
    expect(onOpenInvestigation).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Open full investigation/ }));
    expect(onOpenInvestigation).toHaveBeenCalledTimes(1);
  });

  it("country state derives counts from in-view events and loads risk data", async () => {
    render(
      <MapIntelPanel
        {...baseProps}
        selectedCountry={{ code: "LK", name: "Sri Lanka" }}
        countryEvents={[
          { id: 1, title: "Flood A", category: "weather_event", severity: 7.2, latitude: null, longitude: null },
          { id: 2, title: "Flood B", category: "weather_event", severity: 3.0, latitude: 6.9, longitude: 79.9 },
        ]}
        shadingRow={{ max_severity: 7.2 }}
      />
    );
    expect(screen.getByText(/SELECTED AREA/)).toBeInTheDocument();
    expect(screen.getByText("High severity (≥ 6.5)")).toBeInTheDocument();
    expect(screen.getByText(/weather event \(2\)/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("Publishers")).toBeInTheDocument());
  });

  it("cluster state shows member-derived distribution and zooms on demand", () => {
    const onZoomCluster = vi.fn();
    const cluster = {
      id: "map-cluster-x",
      is_cluster: true,
      cluster_count: 3,
      latitude: 10,
      longitude: 20,
      events: [
        { id: 1, title: "A", category: "protest_unrest", severity: 9 },
        { id: 2, title: "B", category: "protest_unrest", severity: 5 },
        { id: 3, title: "C", category: "armed_conflict", severity: 2 },
      ],
    };
    render(<MapIntelPanel {...baseProps} selectedCluster={cluster} onZoomCluster={onZoomCluster} />);
    expect(screen.getByText("Clustered events")).toBeInTheDocument();
    expect(screen.getByText(/1 critical · 0 high · 1 moderate · 0 low · 1 minimal · 0 unassessed/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Zoom to cluster" }));
    expect(onZoomCluster).toHaveBeenCalledWith(cluster);
  });

  it("cluster state counts missing severity as unassessed, never as low", () => {
    const cluster = {
      id: "map-cluster-y",
      is_cluster: true,
      cluster_count: 3,
      latitude: 10,
      longitude: 20,
      events: [
        { id: 1, title: "A", category: "protest_unrest", severity: 9 },
        { id: 2, title: "B", category: "protest_unrest", severity: null },
        { id: 3, title: "C", category: "armed_conflict" },
      ],
    };
    render(<MapIntelPanel {...baseProps} selectedCluster={cluster} />);
    expect(screen.getByText(/1 critical · 0 high · 0 moderate · 0 low · 0 minimal · 2 unassessed/)).toBeInTheDocument();
  });

  it("event state does not claim zero sources while the detail is loading", () => {
    render(
      <MapIntelPanel
        {...baseProps}
        selected={{ id: 5, title: "Loading event", severity: 5, importance: 5 }}
        detailEvent={null}
        detailLoading
      />
    );
    expect(screen.getByText(/Loading event intelligence/)).toBeInTheDocument();
    expect(screen.queryByText(/0 articles/)).not.toBeInTheDocument();
  });

  it("distinguishes a confirmed empty source list from a missing one", () => {
    const { rerender } = render(
      <MapIntelPanel
        {...baseProps}
        selected={{ id: 5, title: "Event", severity: 5, importance: 5 }}
        detailEvent={{ id: 5, title: "Event", severity: 5, importance: 5, sources: [] }}
        detailLoading={false}
      />
    );
    expect(screen.getByText(/No source articles are recorded/)).toBeInTheDocument();

    rerender(
      <MapIntelPanel
        {...baseProps}
        selected={{ id: 5, title: "Event", severity: 5, importance: 5 }}
        detailEvent={{ id: 5, title: "Event", severity: 5, importance: 5 }}
        detailLoading={false}
      />
    );
    expect(screen.getByText(/source list was not included/)).toBeInTheDocument();
  });
});
