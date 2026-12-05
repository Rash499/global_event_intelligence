import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const entityA = {
  id: 1,
  name: "United Nations",
  entity_type: "organization",
  mention_count: 12,
  country_code: "US",
  aliases: ["UN"],
  relationships: [
    {
      entity_id: 2, name: "Syria", relationship: "mentioned_with",
      confidence: 0.5, relationship_id: 9, verification_status: "inferred",
    },
  ],
  events: [
    { id: 44, title: "Security Council briefing", category: "diplomatic", occurred_at: "2026-11-26T08:00:00Z" },
  ],
};
const entityB = {
  id: 2,
  name: "Syria",
  entity_type: "country",
  mention_count: 4,
  aliases: [],
  relationships: [],
  events: [],
};

let resolveDetail = null;

vi.mock("../../services/api.jsx", () => ({
  getEntities: vi.fn(async () => ({ count: 2, items: [entityA, entityB] })),
  getEntity: vi.fn(
    (id) =>
      new Promise((resolve) => {
        resolveDetail = () => resolve(id === 1 ? entityA : entityB);
      }),
  ),
  getEntityGraph: vi.fn(async (id) => ({
    center: id === 1 ? entityA : entityB,
    nodes: [entityA, entityB],
    edges: [
      { id: 5, source: 1, target: 2, relationship: "mentioned_with", confidence: 0.5, verification_status: "inferred", evidence: "Co-mention" },
    ],
  })),
  updateRelationshipVerification: vi.fn(async () => ({})),
}));

const { default: EntitiesView, EntityGraphSvg } = await import("./EntitiesView.jsx");
const api = await import("../../services/api.jsx");

describe("EntitiesView search guidance (Analyse UI polish)", () => {
  it("search placeholder shows an example actor or organisation", async () => {
    render(<EntitiesView />);
    expect(screen.getByPlaceholderText(/Search an actor or organisation/)).toBeInTheDocument();
    await screen.findByRole("button", { name: "United Nations" });
  });
});

describe("EntitiesView entity selection", () => {
  it("shows loading instead of crashing while the clicked entity loads", async () => {
    // Regression: the first render after a click has detail.data=null
    // (useApiResource flips loading in an effect); the detail pane
    // dereferenced detail.data.name and crashed the whole view.
    const user = userEvent.setup();
    render(<EntitiesView />);

    const row = await screen.findByRole("button", { name: "United Nations" });
    await user.click(row);

    expect(screen.getByText("Loading entity")).toBeInTheDocument();
    resolveDetail();
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "United Nations" })).toBeInTheDocument(),
    );
  });

  it("does not show the previous entity while a related entity loads", async () => {
    const user = userEvent.setup();
    render(<EntitiesView />);

    await user.click(await screen.findByRole("button", { name: "United Nations" }));
    resolveDetail();
    await screen.findByRole("heading", { name: "United Nations" });

    // "Syria" appears in the table and in Related entities; the
    // relationship entry is the second button.
    const syriaButtons = screen.getAllByRole("button", { name: "Syria" });
    await user.click(syriaButtons[syriaButtons.length - 1]);
    expect(screen.getByText("Loading entity")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "United Nations" })).not.toBeInTheDocument();

    resolveDetail();
    await screen.findByRole("heading", { name: "Syria" });
  });

  it("updates relationship verification and shows recent events", async () => {
    const user = userEvent.setup();
    const onSelectEvent = vi.fn();
    render(<EntitiesView onSelectEvent={onSelectEvent} />);
    await user.click(await screen.findByRole("button", { name: "United Nations" }));
    resolveDetail();
    await screen.findByRole("heading", { name: "United Nations" });

    expect(screen.getByText("UN")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Security Council briefing/ }));
    expect(onSelectEvent).toHaveBeenCalledWith(expect.objectContaining({ id: 44 }));

    await user.selectOptions(
      screen.getByLabelText("Verification for relationship with Syria"),
      "confirmed",
    );
    await waitFor(() =>
      expect(api.updateRelationshipVerification).toHaveBeenCalledWith(9, "confirmed"),
    );
  });
});

describe("EntityGraphSvg", () => {
  it("marks unverified edges dashed and selects nodes on click", async () => {
    const onSelect = vi.fn();
    const graph = {
      center: entityA,
      nodes: [entityA, entityB],
      edges: [
        { id: 5, source: 1, target: 2, relationship: "mentioned_with", confidence: 0.5, verification_status: "inferred", evidence: "Co-mention" },
        { id: 6, source: 1, target: 1, relationship: "self", confidence: 1, verification_status: "confirmed", evidence: "" },
      ],
    };
    const { container } = render(<EntityGraphSvg graph={graph} onSelect={onSelect} />);
    const lines = container.querySelectorAll("line");
    expect(lines).toHaveLength(2);
    expect(lines[0].getAttribute("stroke-dasharray")).toBeTruthy(); // inferred = dashed
    expect(lines[1].getAttribute("stroke-dasharray")).toBeFalsy(); // confirmed = solid
    await userEvent.click(container.querySelectorAll("circle")[1]);
    expect(onSelect).toHaveBeenCalledWith(2); // node id, resolved by the parent
  });

  it("neighbour nodes are keyboard buttons (A11Y-06)", async () => {
    const onSelect = vi.fn();
    const graph = {
      center: entityA,
      nodes: [entityA, entityB],
      edges: [],
    };
    render(<EntityGraphSvg graph={graph} onSelect={onSelect} />);
    const node = screen.getByRole("button", { name: /Open related entity/ });
    expect(node).toHaveAttribute("tabindex", "0");
    node.focus();
    await userEvent.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledWith(2);
    await userEvent.keyboard("{ }");
    expect(onSelect).toHaveBeenCalledTimes(2);
  });
});
