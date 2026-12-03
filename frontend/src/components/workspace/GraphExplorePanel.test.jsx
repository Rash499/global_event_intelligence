import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../services/api.jsx", () => ({
  // Shape mirrors backend/app/intelligence/insights.py explore_graph().
  getGraphExplore: vi.fn(async () => ({
    center: { type: "event", id: 11, label: "Port strike in Mombasa" },
    nodes: [
      { type: "event", id: 11, label: "Port strike in Mombasa" },
      { type: "entity", id: 7, label: "Dock Workers Union" },
      { type: "situation", id: 3, label: "GUARD rail disruption" },
      { type: "event", id: 12, label: "Ferry services suspended" },
    ],
    edges: [
      { source: "event:11", target: "entity:7", relationship: "mentions" },
      { source: "event:11", target: "situation:3", relationship: "part_of_situation" },
      { source: "situation:3", target: "event:12", relationship: "includes_event" },
    ],
  })),
}));

const { default: GraphExplorePanel } = await import("./GraphExplorePanel.jsx");
const api = await import("../../services/api.jsx");

describe("GraphExplorePanel", () => {
  it("lists connected items by type and opens connected events", async () => {
    const user = userEvent.setup();
    const onSelectEvent = vi.fn();
    render(<GraphExplorePanel itemType="event" itemId={11} onSelectEvent={onSelectEvent} />);

    expect(await screen.findByText("Dock Workers Union")).toBeInTheDocument();
    expect(screen.getByText("GUARD rail disruption")).toBeInTheDocument();
    expect(screen.getByText(/3 connected items · 3 links at depth 1/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Ferry services suspended" }));
    expect(onSelectEvent).toHaveBeenCalledWith({ id: 12 });
  });

  it("says so when nothing is connected yet", async () => {
    api.getGraphExplore.mockResolvedValueOnce({
      center: { type: "event", id: 99, label: "Isolated report" },
      nodes: [{ type: "event", id: 99, label: "Isolated report" }],
      edges: [],
    });
    render(<GraphExplorePanel itemType="event" itemId={99} onSelectEvent={vi.fn()} />);
    expect(
      await screen.findByText("Nothing is connected to this item yet in the stored graph."),
    ).toBeInTheDocument();
  });

  it("offers a retry when the graph cannot load", async () => {
    const user = userEvent.setup();
    api.getGraphExplore.mockRejectedValueOnce(new Error("network"));
    render(<GraphExplorePanel itemType="event" itemId={11} onSelectEvent={vi.fn()} />);
    expect(await screen.findByText("Graph could not be loaded")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Dock Workers Union")).toBeInTheDocument();
  });
});
