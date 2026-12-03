import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const entityA = {
  id: 1,
  name: "United Nations",
  entity_type: "organization",
  mention_count: 12,
  country_code: "US",
  aliases: [],
  relationships: [
    { entity_id: 2, name: "Syria", relationship: "mentioned_with", confidence: 0.5 },
  ],
  events: [],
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

const { default: EntitiesView } = await import("./EntitiesView.jsx");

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
});
