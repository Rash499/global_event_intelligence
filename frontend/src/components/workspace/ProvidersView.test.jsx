import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

// Status vocabulary mirrors backend provider health: a provider that
// has never run is "idle", never silently "healthy" (QA UIX-01).
const api = vi.hoisted(() => ({
  getProviders: vi.fn(async () => ({
    count: 3,
    by_status: { idle: 1, healthy: 1, unavailable: 1 },
    items: [
      {
        provider: "gdelt", name: "GDELT Global Knowledge Graph", provider_type: "news",
        status: "idle", enabled: true, last_success_at: null, last_attempt_at: null,
        freshness_status: "unknown", consecutive_failures: 0, last_error: null,
      },
      {
        provider: "rss", name: "RSS news feeds", provider_type: "news",
        status: "healthy", enabled: true, last_success_at: "2026-12-03T08:00:00Z",
        last_attempt_at: "2026-12-03T08:00:00Z", freshness_status: "fresh",
        consecutive_failures: 0, last_error: null,
      },
      {
        provider: "firms", name: "NASA FIRMS", provider_type: "structured",
        status: "unavailable", enabled: true, last_success_at: "2026-12-02T08:00:00Z",
        last_attempt_at: "2026-12-03T07:00:00Z", freshness_status: "stale",
        consecutive_failures: 2, last_error: "TimeoutError: fetch exceeded its 210s collection budget",
        requires_credentials: true, verification_status: "unverified",
      },
    ],
  })),
  getIntelligenceGaps: vi.fn(async () => ({ count: 0, window_days: 7, caveat: "Computed from stored data.", gaps: [] })),
  getProviderHistory: vi.fn(async () => ({
    items: [
      { id: 1, started_at: "2026-12-03T08:00:00Z", status: "healthy", records_received: 25, records_failed: 0, events_created: 9, duration_ms: 1200 },
    ],
  })),
  getIngestionStatus: vi.fn(async () => ({ running: false, enabled_providers: [] })),
  runProviderIngestion: vi.fn(async () => ({ events_created: 4, articles_seen: 9, errors: [] })),
}));

vi.mock("../../services/api.jsx", () => api);

const { default: ProvidersView } = await import("./ProvidersView.jsx");

describe("ProvidersView", () => {
  it("distinguishes idle from healthy instead of implying all is well", async () => {
    render(<ProvidersView />);
    expect(await screen.findByText("GDELT Global Knowledge Graph")).toBeInTheDocument();
    expect(screen.getByText("Configured, no run recorded yet")).toBeInTheDocument();
    expect(screen.getByText(/Idle · 1/)).toBeInTheDocument();
    expect(screen.getByText(/Healthy · 1/)).toBeInTheDocument();
    expect(screen.getByText("RSS news feeds")).toBeInTheDocument();
  });

  it("shows failing providers with their error and unverified status", async () => {
    render(<ProvidersView />);
    expect(await screen.findByText("NASA FIRMS")).toBeInTheDocument();
    expect(screen.getByText("Failing — the last attempt errored")).toBeInTheDocument();
    expect(screen.getByText(/fetch exceeded its 210s collection budget/)).toBeInTheDocument();
    expect(screen.getByText(/Unverified — never run against a real account/)).toBeInTheDocument();
  });

  it("opens run history and reports a manual collection result", async () => {
    const user = userEvent.setup();
    render(<ProvidersView />);
    const historyButtons = await screen.findAllByRole("button", { name: "Run history" });
    await user.click(historyButtons[0]);
    await waitFor(() => expect(api.getProviderHistory).toHaveBeenCalledWith("gdelt", 40));
    expect(await screen.findByText("Hide runs")).toBeInTheDocument();

    const collectButtons = screen.getAllByRole("button", { name: "Collect now" });
    await user.click(collectButtons[1]); // RSS card
    expect(await screen.findByText(/finished: 4 events created, 9 articles seen/)).toBeInTheDocument();
  });

  it("treats a 409 as an already-running collection, not an error", async () => {
    const user = userEvent.setup();
    api.runProviderIngestion.mockRejectedValueOnce({ response: { status: 409 } });
    render(<ProvidersView />);
    const collectButtons = await screen.findAllByRole("button", { name: "Collect now" });
    await user.click(collectButtons[0]);
    expect(
      await screen.findByText(/The running collection finished; status refreshed/),
    ).toBeInTheDocument();
  });
});
