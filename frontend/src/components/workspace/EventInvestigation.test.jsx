import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// Regression: EventInvestigation crashed with
// "ReferenceError: ConfidenceExplanation is not defined" because the
// PERF-FU-01 extraction left only a re-export
// (`export { default as ConfidenceExplanation } from ...`) in this
// module — a re-export creates no local binding for the JSX below.
// workspace.test.jsx imported the named export (which worked) but
// never rendered EventInvestigation itself, so the crash shipped.
// This suite renders the real view.

const eventFixture = {
  id: 42,
  title: "Magnitude 6.4 earthquake strikes coastal region",
  category: "natural_disaster",
  country: "Japan",
  country_code: "JP",
  severity: 8.4,
  severity_label: "high",
  confidence: 0.72,
  priority_label: "flash",
  priority_score: 8.1,
  event_state: "developing",
  occurred_at: "2026-12-03T08:00:00Z",
  summary: "A strong offshore earthquake was reported by multiple wires.",
  independent_source_count: 3,
  syndicated_source_count: 1,
  sources: [],
  confidence_explanation: {
    summary: "Intelligence confidence is 72% (corroborated by multiple independent publishers)",
    corroboration_level: "well_corroborated",
    corroboration_description: "corroborated by multiple independent publishers",
    independent_publishers: 3,
    syndicated_publishers: 1,
    limitations: ["The incident time is approximate or unknown."],
    state_reason: "New reports within the last day",
  },
};

vi.mock("../../services/api.jsx", () => ({
  getEvent: vi.fn(async () => eventFixture),
  getEventClaims: vi.fn(async () => ({ event_id: 42, claims: [], agreement: {} })),
  extractEventClaims: vi.fn(async () => ({ event_id: 42, claims: [] })),
  patchClaim: vi.fn(async () => ({})),
  getGraphExplore: vi.fn(async () => ({
    center: { type: "event", id: 42, label: eventFixture.title },
    nodes: [{ type: "event", id: 42, label: eventFixture.title }],
    edges: [],
  })),
}));

const { default: EventInvestigation } = await import("./EventInvestigation.jsx");

describe("EventInvestigation", () => {
  it("renders the investigation, including the confidence explanation", async () => {
    render(
      <EventInvestigation
        eventId={42}
        initialEvent={eventFixture}
        onBack={() => {}}
        onSelectEvent={() => {}}
      />,
    );

    expect(
      await screen.findByRole("heading", { name: /Magnitude 6\.4 earthquake/ }),
    ).toBeInTheDocument();
    // The structured explanation object renders field-by-field — this
    // is the exact subtree that threw the ReferenceError.
    expect(await screen.findByText(/Intelligence confidence is 72%/)).toBeInTheDocument();
    expect(screen.getByText(/3 independent publishers/)).toBeInTheDocument();
    expect(screen.getByText(/incident time is approximate/)).toBeInTheDocument();
  });
});
