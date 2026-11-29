import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { makeEvent } from "../../test/factories";

const api = vi.hoisted(() => ({
  getEventsPage: vi.fn(),
  getSavedSearches: vi.fn(),
  createSavedSearch: vi.fn(),
  deleteSavedSearch: vi.fn(),
  getTaxonomy: vi.fn(),
}));

vi.mock("../../services/api.jsx", () => api);

const { default: EventsView } = await import("./EventsView.jsx");

const page = (items) => ({ items, next_cursor: null, has_more: false });

beforeEach(() => {
  vi.clearAllMocks();
  api.getSavedSearches.mockResolvedValue({ items: [] });
  api.getTaxonomy.mockResolvedValue({
    categories: [
      { key: "natural_disaster", label: "Natural Disaster" },
      { key: "conflict_security", label: "Conflict & Security" },
    ],
  });
});

describe("EventsView", () => {
  it("renders the events returned by the API with their scores kept separate", async () => {
    api.getEventsPage.mockResolvedValue(
      page([
        makeEvent({ id: 1, title: "Earthquake strikes coastal region", severity: 9.1, confidence: 0.82 }),
        makeEvent({ id: 2, title: "Parliament passes budget", category: "political_development", severity: null, confidence: null }),
      ]),
    );

    render(<EventsView onSelectEvent={vi.fn()} />);

    expect(await screen.findByText("Earthquake strikes coastal region")).toBeInTheDocument();
    expect(screen.getByText("Parliament passes budget")).toBeInTheDocument();
    // Missing scores stay honest: n/a + not assessed, never 0.
    expect(screen.getAllByText("n/a").length).toBeGreaterThan(0);
    expect(screen.getByText("not assessed")).toBeInTheDocument();
  });

  it("shows the confirmed-empty state when no events match", async () => {
    api.getEventsPage.mockResolvedValue(page([]));

    render(<EventsView onSelectEvent={vi.fn()} />);

    expect(await screen.findByText("No events match these filters")).toBeInTheDocument();
  });

  it("shows an error state with retry, and retry reloads the queue", async () => {
    api.getEventsPage
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValue(page([makeEvent({ id: 7, title: "Recovered event" })]));

    render(<EventsView onSelectEvent={vi.fn()} />);

    expect(await screen.findByText("Could not load this data")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Recovered event")).toBeInTheDocument();
  });

  it("search text is sent to the API as a filter parameter", async () => {
    api.getEventsPage.mockResolvedValue(page([]));

    render(<EventsView onSelectEvent={vi.fn()} />);
    await screen.findByText("No events match these filters");

    fireEvent.change(screen.getByPlaceholderText("e.g. flood, election, ceasefire"), {
      target: { value: "flood" },
    });

    await waitFor(() => {
      const lastCall = api.getEventsPage.mock.calls.at(-1)[0];
      expect(lastCall.search).toBe("flood");
    });
  });

  it("category selection is sent to the API as a filter parameter", async () => {
    api.getEventsPage.mockResolvedValue(page([]));

    render(<EventsView onSelectEvent={vi.fn()} />);
    await screen.findByText("No events match these filters");

    fireEvent.change(screen.getByLabelText("Category"), {
      target: { value: "natural_disaster" },
    });

    await waitFor(() => {
      const lastCall = api.getEventsPage.mock.calls.at(-1)[0];
      expect(lastCall.category).toBe("natural_disaster");
    });
    // The active filter is visible as a removable chip.
    expect(screen.getByText(/Category: natural_disaster/)).toBeInTheDocument();
  });

  it("clicking an event selects it for investigation", async () => {
    const onSelectEvent = vi.fn();
    api.getEventsPage.mockResolvedValue(page([makeEvent({ id: 42, title: "Clickable event" })]));

    render(<EventsView onSelectEvent={onSelectEvent} />);
    fireEvent.click(await screen.findByRole("button", { name: "Clickable event" }));

    expect(onSelectEvent).toHaveBeenCalledWith(expect.objectContaining({ id: 42 }));
  });
});
