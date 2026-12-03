import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const situationSummary = {
  id: 7,
  title: "Kenya: developing protest unrest situation",
  status: "emerging",
  severity: 6.5,
  event_count: 6,
  last_event_at: "2026-11-26T10:00:00Z",
};

const situationDetail = {
  ...situationSummary,
  summary: "6 related events across Kenya.",
  status_reason: "6 related events within 30h",
  confidence: 0.8,
  first_event_at: "2026-11-25T04:00:00Z",
  source_count: 9,
  country_codes: ["KE"],
  geographic_extent: { country_codes: ["KE"], bbox: null, located_events: 6 },
  source_coverage: { source_count: 9, domains: ["wire.example"], domain_count: 1 },
  actors: [{ id: 3, name: "National Police Service", entity_type: "organization", event_mentions: 6 }],
  events: [
    {
      id: 11, title: "Demonstrations reported across Nairobi",
      category: "protest_unrest", occurred_at: "2026-11-25T04:00:00Z",
      relationship: "related_event", link_reason: "Shared actor(s) (1) in the same country within 7 days",
    },
    {
      id: 12, title: "Transport disruptions spread across Nairobi",
      category: "transportation", occurred_at: "2026-11-25T08:00:00Z",
      relationship: "related_event", link_reason: "Shared actor(s) (1) in the same country within 7 days",
    },
  ],
  timeline: [
    { type: "event", at: "2026-11-25T04:00:00Z", event_id: 11, title: "Demonstrations reported across Nairobi" },
  ],
  notes: [],
  history: [],
};

vi.mock("../../services/api.jsx", () => ({
  getSituations: vi.fn(async () => ({ count: 1, items: [situationSummary] })),
  getSituation: vi.fn(async () => situationDetail),
  discoverSituations: vi.fn(async () => ({ created: 1, updated: 0, events_considered: 7 })),
  updateSituation: vi.fn(async (id, patch) => ({ ...situationDetail, ...patch })),
  addSituationNote: vi.fn(async (id, body) => ({ id: 1, situation_id: id, body, created_at: "2026-11-26T11:00:00Z" })),
  mergeSituation: vi.fn(async () => situationDetail),
  splitSituation: vi.fn(async () => situationDetail),
  situationEventAction: vi.fn(async () => situationDetail),
}));

const { default: SituationsView } = await import("./SituationsView.jsx");
const api = await import("../../services/api.jsx");

describe("SituationsView", () => {
  it("lists situations and opens a detail with timeline, actors and link reasons", async () => {
    const user = userEvent.setup();
    const onSelectEvent = vi.fn();
    render(<SituationsView onSelectEvent={onSelectEvent} />);

    const row = await screen.findByRole("button", {
      name: /Kenya: developing protest unrest situation/,
    });
    await user.click(row);

    expect(await screen.findByText("Status reason: 6 related events within 30h")).toBeInTheDocument();
    expect(screen.getByText("National Police Service")).toBeInTheDocument();
    expect(screen.getAllByText(/Shared actor\(s\)/).length).toBeGreaterThan(0);

    await user.click(screen.getByRole("button", { name: "Demonstrations reported across Nairobi" }));
    expect(onSelectEvent).toHaveBeenCalledWith(expect.objectContaining({ id: 11 }));
  });

  it("runs discovery and reports the outcome", async () => {
    const user = userEvent.setup();
    render(<SituationsView />);
    await user.click(screen.getByRole("button", { name: "Discover situations" }));
    expect(
      await screen.findByText(/Discovery complete: 1 new, 0 updated from 7 recent events/),
    ).toBeInTheDocument();
  });

  it("applies an analyst status change through the API", async () => {
    const user = userEvent.setup();
    render(<SituationsView />);
    await user.click(
      await screen.findByRole("button", { name: /Kenya: developing protest unrest situation/ }),
    );
    await screen.findByText(/Status reason:/);
    await user.selectOptions(screen.getByLabelText("Set status"), "monitoring");
    await user.click(screen.getByRole("button", { name: "Apply status" }));
    await waitFor(() =>
      expect(api.updateSituation).toHaveBeenCalledWith(7, { status: "monitoring" }),
    );
  });

  it("adds a note, splits a proper subset, and jumps to the map", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(<SituationsView onSelectEvent={vi.fn()} onNavigate={onNavigate} />);
    await user.click(
      await screen.findByRole("button", { name: /Kenya: developing protest unrest situation/ }),
    );
    await screen.findByText(/Status reason:/);

    await user.click(screen.getByRole("button", { name: "View events on map" }));
    expect(onNavigate).toHaveBeenCalledWith("map");

    // Split needs a proper subset: one of two events selected.
    await user.click(screen.getByLabelText("Select event 11 for split"));
    await user.click(screen.getByRole("button", { name: "Split selected into new situation" }));
    await waitFor(() => expect(api.splitSituation).toHaveBeenCalledWith(7, [11]));
    expect(await screen.findByText("Events split into a new situation.")).toBeInTheDocument();

    // Merge with no second situation in the list stays disabled.
    expect(screen.getByRole("button", { name: "Merge into this" })).toBeDisabled();
  });

  it("records an analyst note through the API", async () => {
    const user = userEvent.setup();
    render(<SituationsView />);
    await user.click(
      await screen.findByRole("button", { name: /Kenya: developing protest unrest situation/ }),
    );
    await screen.findByText(/Status reason:/);
    const noteField = screen.getByLabelText("Add analyst note");
    await user.type(noteField, "Second wave expected at dawn.");
    await user.click(screen.getByRole("button", { name: "Add note" }));
    await waitFor(() =>
      expect(api.addSituationNote).toHaveBeenCalledWith(7, "Second wave expected at dawn."),
    );
  });
});
