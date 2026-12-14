import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => Object.fromEntries([
  "getAlerts", "getAlertChannels", "getAlertDiagnostics", "getAlertPreferences", "getAlertRules", "getAnomalies",
  "previewAlertRule", "saveAlertChannel", "testAlertChannel", "patchAlertRule", "snoozeAlert", "muteAlertRule",
  "createAlertRule", "deleteAlertRule", "updateAlertPreferences", "updateAlertStatus", "dismissAnomaly",
  "getWebPushPublicKey",
].map((key) => [key, vi.fn()])));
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
  api.saveAlertChannel.mockResolvedValue({});
  api.updateAlertPreferences.mockResolvedValue({});
  api.createAlertRule.mockResolvedValue({});
  api.updateAlertStatus.mockResolvedValue({});
  api.dismissAnomaly.mockResolvedValue({});
});

const chooseChannel = (name) => fireEvent.change(screen.getByLabelText("Channel type"), { target: { value: name } });
const fill = (label, value) => fireEvent.change(screen.getAllByLabelText(label).at(-1), { target: { value } });

describe("AlertsView delivery and rule mutation paths", () => {
  it("validates a required channel field and rejects non-HTTPS webhooks", async () => {
    render(<AlertsView />);
    chooseChannel("telegram");
    fireEvent.click(screen.getByRole("button", { name: "Save channel" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Bot token is required");
    expect(api.saveAlertChannel).not.toHaveBeenCalled();
    chooseChannel("webhook");
    fill("HTTPS webhook URL", "http://insecure.example/hook");
    fireEvent.click(screen.getByRole("button", { name: "Save channel" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Webhook URL must use HTTPS");
  });

  it("saves valid notification channels and surfaces transport errors", async () => {
    render(<AlertsView />);
    fill("Topic URL", "https://ntfy.example/topic");
    fireEvent.click(screen.getByRole("button", { name: "Save channel" }));
    expect(await screen.findByText("Notification channel saved.")).toBeInTheDocument();
    expect(api.saveAlertChannel).toHaveBeenCalled();
    api.saveAlertChannel.mockRejectedValueOnce({ response: { data: { detail: "channel denied" } } });
    fireEvent.click(screen.getByRole("button", { name: "Save channel" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("channel denied");
  });

  it("renders configured channels and handles test delivery success/failure", async () => {
    api.getAlertChannels.mockResolvedValue({ items: [{ id: 5, channel: "ntfy", enabled: true }] });
    render(<AlertsView />);
    const button = await screen.findByRole("button", { name: "Send test" });
    api.testAlertChannel.mockResolvedValueOnce({});
    fireEvent.click(button);
    expect(await screen.findByText("Test notification sent.")).toBeInTheDocument();
    api.testAlertChannel.mockRejectedValueOnce(new Error("delivery down"));
    fireEvent.click(button);
    expect(await screen.findByRole("alert")).toHaveTextContent("Test notification failed");
  });

  it("runs the sensitivity preference update and handles save failure", async () => {
    render(<AlertsView />);
    fireEvent.click(await screen.findByRole("button", { name: "Critical only" }));
    await waitFor(() => expect(api.updateAlertPreferences).toHaveBeenCalledWith("critical_only"));
    api.updateAlertPreferences.mockRejectedValueOnce(new Error("offline"));
    fireEvent.click(screen.getByRole("button", { name: "Critical and high" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Updating alert sensitivity failed");
  });

  it("creates a rule, rejects short names, and saves an edited rule", async () => {
    api.getAlertRules.mockResolvedValue({ items: [{ id: 8, name: "Existing", enabled: false, country_codes: '["JP"]', min_severity: 6, min_confidence: 0.7, min_importance: 50, min_magnitude: 4, latitude: 10, longitude: 20, radius_km: 200, min_corroboration: 2, min_source_tier: 1, quiet_hours: 4 }] });
    render(<AlertsView />);
    fireEvent.click(await screen.findByRole("button", { name: "Add rule" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("at least 2 characters");
    fill("Name", "New rule");
    fill("Country code (legacy)", "jp");
    fill("Category", "natural_disaster");
    fill("Subcategory", "flood");
    fill("Event state", "active");
    fill("Entity name", "Example agency");
    fill("Keywords (comma-separated)", "flood, evacuation");
    fill("Exclude keywords", "drill");
    fill("Minimum severity", "7");
    fill("Minimum confidence", "0.8");
    fill("Minimum importance", "60");
    fill("Minimum magnitude", "5");
    fill("Minimum corroboration", "2");
    fireEvent.change(screen.getByLabelText("Maximum source tier"), { target: { value: "2" } });
    fill("Radius center latitude", "10");
    fill("Radius center longitude", "20");
    fill("Radius (km)", "300");
    fill("Rule quiet hours", "8");
    fireEvent.click(screen.getByLabelText("Allow low-tier sources"));
    fireEvent.click(screen.getByRole("button", { name: "Add rule" }));
    await waitFor(() => expect(api.createAlertRule).toHaveBeenCalledWith(expect.objectContaining({ name: "New rule", country_code: "JP", min_severity: 7, allow_low_tier_source: true, quiet_hours: 8 })));
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    expect(screen.getByRole("button", { name: "Save rule" })).toBeInTheDocument();
    fill("Name", "Edited rule");
    fireEvent.click(screen.getByRole("button", { name: "Save rule" }));
    await waitFor(() => expect(api.patchAlertRule).toHaveBeenCalledWith(8, expect.objectContaining({ name: "Edited rule" })));
  });

  it("handles rule toggle, mute, delete, and failures", async () => {
    api.getAlertRules.mockResolvedValue({ items: [{ id: 8, name: "Existing", enabled: true }] });
    render(<AlertsView />);
    fireEvent.click(await screen.findByRole("button", { name: "Disable" }));
    await waitFor(() => expect(api.patchAlertRule).toHaveBeenCalledWith(8, { enabled: false }));
    api.muteAlertRule.mockRejectedValueOnce(new Error("mute error"));
    fireEvent.click(screen.getByRole("button", { name: "Mute 1h" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Muting the rule failed");
    api.deleteAlertRule.mockRejectedValueOnce(new Error("delete error"));
    fireEvent.click(screen.getByRole("button", { name: "Delete Existing" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Deleting the rule failed");
  });

  it("shows anomalous records and handles dismissal success and failure", async () => {
    api.getAnomalies.mockResolvedValue({ newly_detected: 2, count: 3, items: [{ id: 1, dimension: "category", key: "flood", observed: 6, baseline: 2, deviation: 2, explanation: "elevated", limitations: ["sparse"] }] });
    render(<AlertsView />);
    fireEvent.click(await screen.findByRole("button", { name: "Dismiss anomaly" }));
    await waitFor(() => expect(api.dismissAnomaly).toHaveBeenCalledWith(1));
    api.dismissAnomaly.mockRejectedValueOnce(new Error("dismiss error"));
    fireEvent.click(screen.getByRole("button", { name: "Dismiss anomaly" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Dismissing the anomaly failed");
  });

  it("validates SMTP required values and saves a complete SMTP channel", async () => {
    render(<AlertsView />);
    chooseChannel("smtp");
    fireEvent.click(screen.getByRole("button", { name: "Save channel" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("SMTP host is required");
    fill("SMTP host", "mail.example.test");
    fill("Port", "2525");
    fill("From address", "alerts@example.test");
    fill("To address", "analyst@example.test");
    fill("Username", "analyst");
    fill("Password", "secret");
    fireEvent.click(screen.getByLabelText("Use STARTTLS"));
    fill("Quiet hours start", "22:00");
    fill("Quiet hours end", "06:00");
    fireEvent.click(screen.getByRole("button", { name: "Save channel" }));
    expect(await screen.findByText("Notification channel saved.")).toBeInTheDocument();
    expect(api.saveAlertChannel).toHaveBeenCalledWith(expect.objectContaining({ channel: "smtp", config: expect.objectContaining({ host: "mail.example.test", port: 2525, starttls: false }) }));
  });

  it("shows unsupported Web Push and denied permission errors", async () => {
    render(<AlertsView />);
    chooseChannel("web_push");
    fireEvent.click(screen.getByRole("button", { name: "Enable Web Push on this browser" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Web Push is not supported");
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { ready: Promise.resolve({}) } });
    Object.defineProperty(window, "PushManager", { configurable: true, value: {} });
    Object.defineProperty(window, "Notification", { configurable: true, value: { requestPermission: vi.fn(async () => "denied") } });
    fireEvent.click(screen.getByRole("button", { name: "Enable Web Push on this browser" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("permission was denied");
    delete navigator.serviceWorker;
    delete window.PushManager;
    delete window.Notification;
  });

  it("subscribes to Web Push and disables an existing subscription", async () => {
    const subscription = { toJSON: () => ({ endpoint: "https://push.example/sub" }), unsubscribe: vi.fn(async () => true) };
    const registration = { pushManager: { getSubscription: vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(subscription), subscribe: vi.fn(async () => subscription) } };
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { ready: Promise.resolve(registration) } });
    Object.defineProperty(window, "PushManager", { configurable: true, value: {} });
    Object.defineProperty(window, "Notification", { configurable: true, value: { requestPermission: vi.fn(async () => "granted") } });
    api.getWebPushPublicKey.mockResolvedValue({ public_key: "AQID" });
    api.getAlertChannels.mockResolvedValue({ items: [{ id: 9, channel: "web_push", enabled: true, timezone: "UTC" }] });
    render(<AlertsView />);
    chooseChannel("web_push");
    fireEvent.click(screen.getByRole("button", { name: "Enable Web Push on this browser" }));
    expect(await screen.findByText("Web Push notifications enabled for this browser.")).toBeInTheDocument();
    await waitFor(() => expect(api.saveAlertChannel).toHaveBeenCalledWith(expect.objectContaining({ channel: "web_push", enabled: true })));
    fireEvent.click(await screen.findByRole("button", { name: "Unsubscribe" }));
    expect(await screen.findByText("Web Push notifications disabled for this browser.")).toBeInTheDocument();
    expect(subscription.unsubscribe).toHaveBeenCalled();
    delete navigator.serviceWorker;
    delete window.PushManager;
    delete window.Notification;
  });

  it("snoozes alerts, resets cursor on filters, and loads the next page", async () => {
    api.getAlerts.mockResolvedValueOnce({ items: [{ id: 4, status: "new", event_id: 2, title: "Page one" }], next_cursor: "next" });
    api.getAlerts.mockResolvedValue({ items: [{ id: 5, status: "new", title: "Page two" }] });
    api.snoozeAlert.mockResolvedValue({});
    render(<AlertsView />);
    fireEvent.click(await screen.findByRole("button", { name: "Load more alerts" }));
    await waitFor(() => expect(api.getAlerts).toHaveBeenCalledWith(expect.objectContaining({ cursor: "next" })));
    fireEvent.click(await screen.findByRole("button", { name: "Snooze 1h" }));
    expect(await screen.findByText("Alert snoozed for one hour.")).toBeInTheDocument();
    fill("Country", "jp");
    await waitFor(() => expect(api.getAlerts).toHaveBeenCalledWith(expect.objectContaining({ country: "JP", cursor: undefined })));
  });

  it("handles failed preview and rule creation paths", async () => {
    vi.useFakeTimers();
    api.previewAlertRule.mockRejectedValue(new Error("preview down"));
    api.createAlertRule.mockRejectedValue({ response: { data: { detail: "rule denied" } } });
    render(<AlertsView />);
    fill("Name", "Preview rule");
    await vi.advanceTimersByTimeAsync(400);
    await vi.runAllTimersAsync();
    expect(screen.getByText("Enter a rule name to preview the last 7 days.")).toBeInTheDocument();
    vi.useRealTimers();
    fireEvent.click(screen.getByRole("button", { name: "Add rule" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("rule denied");
  });

  it("renders archived alert, quiet rule, disabled channel and sparse anomaly variants", async () => {
    api.getAlerts.mockResolvedValue({ items: [{ id: 12, status: "dismissed", event_id: null, title: "Archived", rule_name: "", occurrence_count: 1, matched_rules: [], last_updated_at: "2026-12-01T12:00:00Z", country_code: "", triggered_at: "2026-12-01T12:00:00Z", evidence: { timeline: [{ at: "2026-12-01T12:00:00Z", triggers: ["first", "second"] }] } }] });
    api.getAlertChannels.mockResolvedValue({ items: [{ id: 2, channel: "smtp", enabled: false }] });
    api.getAlertDiagnostics.mockResolvedValue({ items: [{ id: "run-1", started_at: "2026-12-01T12:00:00Z", events_considered: 0, created: 0, updated: 0 }] });
    api.getAlertRules.mockResolvedValue({ items: [{ id: 4, name: "Quiet rule", enabled: false, stats: { fired: 0, acknowledged: 0, dismissed: 0, resolved: 0, precision: null, noisy: false } }] });
    api.getAnomalies.mockResolvedValue({ items: [{ id: 3, dimension: "category", key: "other", observed: 1, baseline: 0, deviation: 0, explanation: "", limitations: [] }] });
    render(<AlertsView />);
    expect(await screen.findByRole("button", { name: "Archived" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Acknowledge" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Resolve" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Dismiss" })).not.toBeInTheDocument();
    expect(screen.getByText(/first, second/)).toBeInTheDocument();
    expect(screen.getByText("smtp · disabled")).toBeInTheDocument();
    expect(screen.getByText(/0 events · 0 created · 0 updated/)).toBeInTheDocument();
    expect(screen.getByText(/precision —/)).toBeInTheDocument();
    expect(screen.getByText(/0 new in the latest evaluation/)).toBeInTheDocument();
  });

  it("clears an alert update error after a successful status change", async () => {
    api.getAlerts.mockResolvedValue({ items: [{ id: 7, status: "new", event_id: 4, title: "Untitled fallback", evidence: { timeline: [{ at: null, triggers: ["opened"] }] }, source_links: [{ url: "https://source.example", publisher: "Publisher" }], triggered_at: null }] });
    api.updateAlertStatus.mockRejectedValueOnce(new Error("status failure"));
    render(<AlertsView />);
    fireEvent.click(await screen.findByRole("button", { name: "Acknowledge" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Updating the alert failed");
    fireEvent.click(screen.getByRole("button", { name: "Acknowledge" }));
    expect(await screen.findByText("Alert acknowledged.")).toBeInTheDocument();
  });
});
