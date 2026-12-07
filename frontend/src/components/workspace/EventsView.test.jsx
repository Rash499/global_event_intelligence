import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { makeEvent } from "../../test/factories";
import {
  __applyRealtimeMessageForTests,
  __resetRealtimeStateForTests,
} from "../../realtime/useRealtimeFeed";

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

  it("offers new live events behind a pill and merges them on demand", async () => {
    __resetRealtimeStateForTests();
    api.getEventsPage.mockResolvedValue(page([makeEvent({ id: 1, title: "Existing event" })]));

    render(<EventsView onSelectEvent={vi.fn()} />);
    await screen.findByText("Existing event");

    act(() =>
      __applyRealtimeMessageForTests({
        id: "events-live-1",
        type: "event_created",
        schema_version: "1.0",
        timestamp: "2026-11-29T00:00:00Z",
        sequence: 5,
        payload: {
          event_id: 77,
          title: "Breaking live event",
          category: "natural_disaster",
          country: "Japan",
          country_code: "JP",
          severity: 8,
          importance: 8,
          confidence: 0.9,
          status: "ongoing",
          location_precision: "exact",
          coordinates: { lat: 43.06, lng: 141.35 },
          event_sequence: 5,
        },
      })
    );

    const pill = await screen.findByRole("button", { name: /1 new live event/ });
    // The list is not yanked: the new event appears only on demand.
    expect(screen.queryByText("Breaking live event")).not.toBeInTheDocument();
    fireEvent.click(pill);
    expect(await screen.findByText("Breaking live event")).toBeInTheDocument();
  });
});

describe("EventsView filters, paging and saved views", () => {
  it("sends sort and event-state filters and can clear them", async () => {
    api.getEventsPage.mockResolvedValue(page([makeEvent({ id: 1, title: "Listed event" })]));
    render(<EventsView onSelectEvent={vi.fn()} />);
    await screen.findByText("Listed event");

    fireEvent.change(screen.getByLabelText("State"), { target: { value: "developing" } });
    await waitFor(() => {
      expect(api.getEventsPage.mock.calls.at(-1)[0].event_state).toBe("developing");
    });
    fireEvent.change(screen.getByLabelText("Sort"), { target: { value: "severity" } });
    await waitFor(() => {
      expect(api.getEventsPage.mock.calls.at(-1)[0].sort).toBe("severity");
    });
    // Active-filter chips can be removed individually.
    fireEvent.click(screen.getByLabelText(/Remove filter/));
    await waitFor(() => {
      expect(api.getEventsPage.mock.calls.at(-1)[0].event_state ?? "").toBe("");
    });
  });

  it("paginates the visible queue and fetches the next cursor batch when needed", async () => {
    const firstBatch = Array.from({ length: 8 }, (_, index) =>
      makeEvent({ id: index + 1, title: `Queue event ${index + 1}` }),
    );
    api.getEventsPage
      .mockResolvedValueOnce({ items: firstBatch, next_cursor: "c2", has_more: true })
      .mockResolvedValueOnce({
        items: [
          makeEvent({ id: 9, title: "Queue event 9" }),
          makeEvent({ id: 10, title: "Queue event 10" }),
        ],
        next_cursor: null,
        has_more: false,
      });
    render(<EventsView onSelectEvent={vi.fn()} />);
    expect(await screen.findByText("Queue event 1")).toBeInTheDocument();
    expect(screen.getByText("Queue event 8")).toBeInTheDocument();
    expect(screen.queryByText("Queue event 9")).not.toBeInTheDocument();
    expect(screen.getByText(/Showing 1–8 of 8 loaded/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Queue event 8")).toBeInTheDocument();
    expect(screen.queryByText("Queue event 1")).not.toBeInTheDocument();
    expect(screen.getByText("Page 2 of 1")).toBeInTheDocument();
    expect(api.getEventsPage).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Queue event 9")).toBeInTheDocument();
    expect(screen.getByText("Queue event 10")).toBeInTheDocument();
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
    expect(api.getEventsPage).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(screen.getByText("Queue event 1")).toBeInTheDocument();
  });

  it("saves, applies and deletes a saved view", async () => {
    api.getEventsPage.mockResolvedValue(page([makeEvent({ id: 1, title: "Listed event" })]));
    api.createSavedSearch.mockResolvedValue({ id: 5, name: "Flood watch", filters: {} });
    api.getSavedSearches
      .mockResolvedValueOnce({ items: [] })
      .mockResolvedValue({ items: [{ id: 5, name: "Flood watch", filters: { category: "natural_disaster" } }] });
    api.deleteSavedSearch.mockResolvedValue({});
    render(<EventsView onSelectEvent={vi.fn()} />);
    await screen.findByText("Listed event");

    // The saved view captures the filters active at save time.
    fireEvent.change(screen.getByLabelText("Category"), { target: { value: "natural_disaster" } });
    await waitFor(() => {
      expect(api.getEventsPage.mock.calls.at(-1)[0].category).toBe("natural_disaster");
    });
    fireEvent.change(screen.getByLabelText("Name this view"), { target: { value: "Flood watch" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.createSavedSearch).toHaveBeenCalled());
    expect(await screen.findByRole("button", { name: "Flood watch" })).toBeInTheDocument();

    api.getEventsPage.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Flood watch" }));
    await waitFor(() => {
      expect(
        api.getEventsPage.mock.calls.some((call) => call[0].category === "natural_disaster"),
      ).toBe(true);
    });
    fireEvent.click(screen.getByLabelText("Delete Flood watch"));
    await waitFor(() => expect(api.deleteSavedSearch).toHaveBeenCalledWith(5));
  });
});
