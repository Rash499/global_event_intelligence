import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  __applyRealtimeMessageForTests,
  __resetRealtimeStateForTests,
} from "../../realtime/useRealtimeFeed";
import LiveStatus from "./LiveStatus.jsx";

const criticalMessage = {
  id: "live-status-1",
  type: "event_created",
  schema_version: "1.0",
  timestamp: "2026-11-29T00:00:00Z",
  sequence: 1,
  payload: {
    event_id: 42,
    title: "Major earthquake strikes coastal city",
    category: "natural_disaster",
    country: "Japan",
    country_code: "JP",
    severity: 9.2,
    importance: 9.5,
    confidence: 0.9,
    status: "ongoing",
    location_precision: "exact",
    coordinates: { lat: 35.68, lng: 139.69 },
    event_sequence: 1,
  },
};

describe("LiveStatus notification centre", () => {
  beforeEach(() => {
    __resetRealtimeStateForTests();
    window.localStorage.clear();
  });

  it("shows the feed state and an empty centre before any event", () => {
    render(<LiveStatus onOpenEvent={vi.fn()} />);
    expect(screen.getByText("Live off")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Notifications/ }));
    expect(screen.getByText(/No significant events yet/)).toBeInTheDocument();
  });

  it("collects critical notifications, opens the event, and dismisses", () => {
    const onOpenEvent = vi.fn();
    render(<LiveStatus onOpenEvent={onOpenEvent} />);

    act(() => __applyRealtimeMessageForTests(criticalMessage));
    expect(screen.getByText("1")).toBeInTheDocument(); // unread badge

    fireEvent.click(screen.getByRole("button", { name: /Notifications/ }));
    expect(screen.getByText("Critical alert")).toBeInTheDocument();
    expect(screen.getByText("Major earthquake strikes coastal city")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Major earthquake strikes coastal city"));
    expect(onOpenEvent).toHaveBeenCalledWith(42);
  });

  it("dismiss removes the notification", () => {
    render(<LiveStatus onOpenEvent={vi.fn()} />);
    act(() => __applyRealtimeMessageForTests(criticalMessage));
    fireEvent.click(screen.getByRole("button", { name: /Notifications/ }));
    fireEvent.click(
      screen.getByRole("button", { name: /Dismiss Major earthquake/ })
    );
    expect(screen.queryByText("Major earthquake strikes coastal city")).not.toBeInTheDocument();
  });

  it("ignores minor events below the notification threshold", () => {
    render(<LiveStatus onOpenEvent={vi.fn()} />);
    act(() =>
      __applyRealtimeMessageForTests({
        ...criticalMessage,
        id: "live-status-2",
        sequence: 2,
        payload: { ...criticalMessage.payload, event_id: 43, importance: 3, event_sequence: 2 },
      })
    );
    fireEvent.click(screen.getByRole("button", { name: /Notifications/ }));
    expect(screen.getByText(/No significant events yet/)).toBeInTheDocument();
  });
});
