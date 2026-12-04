import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  __applyRealtimeMessageForTests,
  __resetRealtimeStateForTests,
} from "../../realtime/useRealtimeFeed";
import LiveEventToasts from "./LiveEventToasts.jsx";

const arrival = {
  id: "toast-1",
  type: "event_created",
  schema_version: "1.0",
  timestamp: "2026-12-04T00:00:00Z",
  sequence: 1,
  payload: {
    event_id: 7,
    title: "Coastal storm makes landfall",
    category: "natural_disaster",
    country: "Japan",
    country_code: "JP",
    severity: 8.1,
    importance: 8.4,
    confidence: 0.8,
    status: "ongoing",
    location_precision: "exact",
    coordinates: { lat: 35.6, lng: 139.7 },
    event_sequence: 1,
  },
};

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
      __applyRealtimeMessageForTests(arrival);
    });
    return screen.getByRole("status");
  };

  it("announces politely, not as an assertive alert", () => {
    const toast = showToast();
    expect(toast).toHaveAttribute("aria-live", "polite");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(toast).toHaveTextContent("Coastal storm makes landfall");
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
