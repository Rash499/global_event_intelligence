import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  __applyRealtimeMessageForTests,
  __resetRealtimeStateForTests,
} from "../../realtime/useRealtimeFeed";
import LiveEventToasts from "./LiveEventToasts.jsx";

const message = (type, eventId, seq, extra = {}) => ({
  id: `toast-${type}-${eventId}-${seq}`,
  type,
  schema_version: "1.0",
  timestamp: "2026-11-29T00:00:00Z",
  sequence: seq,
  payload: {
    event_id: eventId,
    title: `Event ${eventId} title`,
    category: "natural_disaster",
    country: "Japan",
    country_code: "JP",
    severity: 7,
    importance: 8,
    confidence: 0.9,
    status: "ongoing",
    location_precision: "exact",
    coordinates: { lat: 43.06, lng: 141.35 },
    event_sequence: seq,
    ...extra,
  },
});

describe("LiveEventToasts", () => {
  beforeEach(() => {
    __resetRealtimeStateForTests();
  });

  it("alerts when a new event happens and opens it on click", () => {
    const onOpenEvent = vi.fn();
    render(<LiveEventToasts onOpenEvent={onOpenEvent} />);

    act(() => __applyRealtimeMessageForTests(message("event_created", 11, 1)));
    expect(screen.getByText("New event")).toBeInTheDocument();
    expect(screen.getByText("Event 11 title")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Event 11 title"));
    expect(onOpenEvent).toHaveBeenCalledWith(11);
    expect(screen.queryByText("Event 11 title")).not.toBeInTheDocument();
  });

  it("does not alert for updates or replayed (recovered) creations", () => {
    render(<LiveEventToasts onOpenEvent={vi.fn()} />);

    act(() => __applyRealtimeMessageForTests(message("event_updated", 12, 2)));
    act(() =>
      __applyRealtimeMessageForTests(message("event_created", 13, 3), { recovered: true })
    );
    expect(screen.queryByText("New event")).not.toBeInTheDocument();
  });

  it("dismiss removes the alert without opening the event", () => {
    const onOpenEvent = vi.fn();
    render(<LiveEventToasts onOpenEvent={onOpenEvent} />);

    act(() => __applyRealtimeMessageForTests(message("event_created", 14, 4)));
    fireEvent.click(screen.getByRole("button", { name: /Dismiss alert for Event 14/ }));
    expect(screen.queryByText("Event 14 title")).not.toBeInTheDocument();
    expect(onOpenEvent).not.toHaveBeenCalled();
  });
});

/**
 * A11Y-02: realtime toasts must announce politely (never assertively
 * interrupt per event) and must never auto-dismiss from under the
 * user's focus or pointer.
 */
describe("LiveEventToasts accessibility", () => {
  beforeEach(() => {
    __resetRealtimeStateForTests();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const showToast = () => {
    render(<LiveEventToasts onOpenEvent={vi.fn()} />);
    act(() => {
      __applyRealtimeMessageForTests(message("event_created", 21, 9));
    });
    return screen.getByRole("status");
  };

  it("announces politely, not as an assertive alert", () => {
    const toast = showToast();
    expect(toast).toHaveAttribute("aria-live", "polite");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(toast).toHaveTextContent("Event 21 title");
  });

  it("auto-dismisses after the timeout when untouched", () => {
    showToast();
    act(() => vi.advanceTimersByTime(8000));
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("pauses auto-dismiss while it holds focus, resumes after blur", () => {
    showToast();
    const openButton = screen.getByRole("button", { name: /New event/ });
    fireEvent.focusIn(openButton);
    act(() => vi.advanceTimersByTime(30000));
    expect(screen.getByRole("status")).toBeInTheDocument(); // focus never pulled away

    fireEvent.focusOut(openButton);
    act(() => vi.advanceTimersByTime(8000));
    expect(screen.queryByRole("status")).toBeNull();
  });
});
