import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getAlerts: vi.fn(),
  getAlertChannels: vi.fn(),
  getAlertDiagnostics: vi.fn(),
  getAlertPreferences: vi.fn(),
  previewAlertRule: vi.fn(),
  saveAlertChannel: vi.fn(),
  testAlertChannel: vi.fn(),
  patchAlertRule: vi.fn(),
  snoozeAlert: vi.fn(),
  muteAlertRule: vi.fn(),
  getAlertRules: vi.fn(),
  getAnomalies: vi.fn(),
  createAlertRule: vi.fn(),
  deleteAlertRule: vi.fn(),
  updateAlertPreferences: vi.fn(),
  updateAlertStatus: vi.fn(),
  dismissAnomaly: vi.fn(),
}));

vi.mock("../../services/api.jsx", () => api);

const { default: AlertsView } = await import("./AlertsView.jsx");

beforeEach(() => {
  vi.clearAllMocks();
  api.getAlerts.mockResolvedValue({ items: [], by_status: {} });
  api.getAlertChannels.mockResolvedValue({ items: [] });
  api.getAlertDiagnostics.mockResolvedValue({ items: [] });
  api.getAlertPreferences.mockResolvedValue({ sensitivity: "critical_and_high" });
  api.getAlertRules.mockResolvedValue({ items: [] });
  api.getAnomalies.mockResolvedValue({ items: [] });
});

describe("AlertsView", () => {
  it("renders triggered alerts with rule provenance and severity", async () => {
    api.getAlerts.mockResolvedValue({
      items: [
        {
          id: 5,
          status: "new",
          event_id: 42,
          event_title: "Earthquake strikes coastal region",
          event_severity: 9.1,
          rule_name: "Japan seismic watch",
          country_code: "JP",
          triggered_at: "2026-11-29T10:00:00Z",
        },
      ],
      by_status: { new: 1 },
    });

    render(<AlertsView onSelectEvent={vi.fn()} />);

    expect(await screen.findByText("Earthquake strikes coastal region")).toBeInTheDocument();
    expect(screen.getByText("rule: Japan seismic watch")).toBeInTheDocument();
    expect(screen.getByText("severity 9.1")).toBeInTheDocument();
  });

  it("exposes supported rule criteria, per-rule noisy guidance, and alert updates", async () => {
    api.getAlertRules.mockResolvedValue({ items: [{ id: 3, name: "Noisy watcher", enabled: true,
      stats: { fired: 10, acknowledged: 1, dismissed: 8, resolved: 1, precision: 0.2, noisy: true } }] });
    api.getAlerts.mockResolvedValue({ items: [{ id: 11, status: "new", event_id: 22, event_title: "Timeline alert",
      matched_rules: [{ id: 3, name: "Noisy watcher" }], peak_severity: 8.8, occurrence_count: 2,
      updates: [{ id: 1, occurred_at: "2026-12-10T09:00:00Z", trigger: "crossed_critical" }] }], by_status: { new: 1 } });
    render(<AlertsView onSelectEvent={vi.fn()} />);
    expect(await screen.findByLabelText("Countries multi-select")).toBeInTheDocument();
    expect(screen.getByText("Minimum importance")).toBeInTheDocument();
    expect(screen.getByText("Minimum corroboration")).toBeInTheDocument();
    expect(await screen.findByText(/Noisy rule — consider tightening/)).toBeInTheDocument();
    expect(screen.getByText("matched rules: Noisy watcher")).toBeInTheDocument();
    expect(screen.getByText(/crossed_critical/)).toBeInTheDocument();
  });

  it("shows the empty state for the active status filter", async () => {
    render(<AlertsView onSelectEvent={vi.fn()} />);

    expect(await screen.findByText("No new alerts")).toBeInTheDocument();
  });

  it("switching the status filter refetches alerts for that status", async () => {
    render(<AlertsView onSelectEvent={vi.fn()} />);
    await screen.findByText("No new alerts");

    fireEvent.click(screen.getByRole("button", { name: "acknowledged" }));

    await waitFor(() => {
      expect(api.getAlerts).toHaveBeenCalledWith(expect.objectContaining({ status: "acknowledged" }));
    });
    expect(await screen.findByText("No acknowledged alerts")).toBeInTheDocument();
  });

  it("acknowledging an alert calls the status endpoint and reloads", async () => {
    api.getAlerts.mockResolvedValue({
      items: [
        { id: 9, status: "new", event_id: 1, event_title: "Alert to acknowledge", triggered_at: null },
      ],
      by_status: { new: 1 },
    });
    api.updateAlertStatus.mockResolvedValue({});

    render(<AlertsView onSelectEvent={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Acknowledge" }));

    await waitFor(() => {
      expect(api.updateAlertStatus).toHaveBeenCalledWith(9, "acknowledged");
    });
    expect(await screen.findByText("Alert acknowledged.")).toHaveAttribute("role", "status");
  });

  it("alert load failure renders an error state with retry, not a blank panel", async () => {
    api.getAlerts.mockRejectedValue(new Error("backend down"));

    render(<AlertsView onSelectEvent={vi.fn()} />);

    expect(await screen.findByText("Could not load this data")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("clicking an alert title selects the underlying event", async () => {
    const onSelectEvent = vi.fn();
    api.getAlerts.mockResolvedValue({
      items: [
        { id: 3, status: "new", event_id: 77, event_title: "Open this event", triggered_at: null },
      ],
      by_status: { new: 1 },
    });

    render(<AlertsView onSelectEvent={onSelectEvent} />);
    fireEvent.click(await screen.findByRole("button", { name: "Open this event" }));

    expect(onSelectEvent).toHaveBeenCalledWith({ id: 77 });
  });
});
