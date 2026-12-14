import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Fixture mirrors the real /api/system/status shape (migrations as
// objects with version/name) — the QA UIX-06 regression input.
const statusPayload = {
  environment: "development",
  version: "1.0.0",
  retention_days: 90,
  database: {
    available: true,
    integrity: "ok",
    path: "/tmp/test.db",
    size_bytes: 2048,
    migrations: {
      current_version: 17,
      latest_version: 17,
      up_to_date: true,
      applied: [
        { version: 16, name: "analyst_intelligence", applied_at: "2026-12-01T00:00:00Z" },
        { version: 17, name: "alert_watchlists", applied_at: "2026-12-02T00:00:00Z" },
      ],
    },
  },
  scheduler: {
    enabled: false,
    running: [],
    tick_seconds: 30,
    jobs: [
      { provider: "gdelt", enabled: true, interval_seconds: 1800, next_run_at: null },
      { provider: "rss", enabled: false, interval_seconds: 900, next_run_at: null },
    ],
  },
  ai: { ingestion_enabled: false, classification_enabled: false, rag_enabled: false },
  security: { demo_data_enabled: false, ssrf_private_hosts_allowed: false, cors_origins: [] },
};

const api = vi.hoisted(() => ({ current: null, ingestion: null, gaps: null }));
api.current = statusPayload;
api.ingestion = { running: false, enabled_providers: ["gdelt", "rss"], recent_runs: [] };
api.gaps = { count: 0, caveat: "Gaps are computed from stored data.", gaps: [] };

vi.mock("../../services/api.jsx", () => ({
  getSystemStatus: vi.fn(async () => api.current),
  getIngestionStatus: vi.fn(async () => api.ingestion),
  getIntelligenceGaps: vi.fn(async () => api.gaps),
}));

const { default: SystemView } = await import("./SystemView.jsx");

describe("SystemView", () => {
  beforeEach(() => {
    api.current = statusPayload;
    api.ingestion = { running: false, enabled_providers: ["gdelt", "rss"], recent_runs: [] };
    api.gaps = { count: 0, caveat: "Gaps are computed from stored data.", gaps: [] };
  });
  it("renders populated operational status and distinguishes database, scheduler, security, gaps, and run states", async () => {
    api.current = {
      ...statusPayload,
      environment: "production",
      database: { available: false, integrity: "corrupt", path: "", size_bytes: 0, error: "read-only", migrations: { current_version: null, latest_version: null, up_to_date: false, applied: [] } },
      scheduler: { enabled: true, running: [], tick_seconds: 0, jobs: [{ provider: "gdelt", enabled: false, interval_seconds: 0, next_run_at: null }, { provider: "rss", enabled: true, interval_seconds: 60, next_run_at: "2026-12-03T10:00:00Z" }] },
      ai: { ingestion_enabled: true, classification_enabled: true, rag_enabled: true },
      security: { demo_data_enabled: true, ssrf_private_hosts_allowed: true, cors_origins: ["https://console.example"] },
    };
    api.ingestion = { running: true, enabled_providers: [], recent_runs: [
      { id: 1, provider_key: "gdelt", status: "healthy", records_received: 1, events_created: 2, started_at: null },
      { id: 2, provider_key: "rss", status: "degraded", records_received: null, events_created: 0, started_at: "2026-12-03T10:00:00Z" },
      { id: 3, provider_key: "other", status: "failed", records_received: 0, events_created: 0, started_at: "2026-12-03T10:00:00Z" },
    ] };
    api.gaps = { count: 2, caveat: "Limited coverage", gaps: [
      { type: "provider", status: "error", provider: "gdelt", detail: "Unavailable" },
      { type: "category", status: "warning", category: "weather", detail: "Sparse" },
    ] };
    render(<SystemView />);
    expect(await screen.findByText("Production")).toBeInTheDocument();
    expect(screen.getByText("unavailable")).toBeInTheDocument();
    expect(screen.getByText("read-only")).toBeInTheDocument();
    expect(screen.getByText("yes (unsafe)")).toBeInTheDocument();
    expect(screen.getByText("enabled — seed endpoint reachable")).toBeInTheDocument();
    expect(screen.getByText("healthy")).toBeInTheDocument();
    expect(screen.getByText("degraded")).toBeInTheDocument();
    expect(screen.getByText("failed")).toBeInTheDocument();
    expect(screen.getByText(/a collection is running/)).toBeInTheDocument();
    expect(screen.getByText("Limited coverage")).toBeInTheDocument();
    expect(screen.getByText("Unavailable")).toBeInTheDocument();
    expect(screen.getByText("Sparse")).toBeInTheDocument();
    expect(screen.getByText(/next Dec 3, 2026, 10:00 AM/)).toBeInTheDocument();
    api.current = statusPayload;
    api.ingestion = { running: false, enabled_providers: ["gdelt", "rss"], recent_runs: [] };
    api.gaps = { count: 0, caveat: "Gaps are computed from stored data.", gaps: [] };
  });

  it("renders migration versions from objects, never [object Object] (UIX-06)", async () => {
    const { container } = render(<SystemView />);
    expect(await screen.findByText(/v16, v17/)).toBeInTheDocument();
    expect(container.textContent).not.toContain("[object Object]");
    expect(screen.getByText("Schema version")).toBeInTheDocument();
  });

  it("never calls eligible jobs 'scheduled' while the scheduler is off (UIX-07)", async () => {
    render(<SystemView />);
    expect(await screen.findByText("Background scheduling is disabled in configuration. Collection only happens when triggered manually.")).toBeInTheDocument();
    expect(screen.getAllByText("scheduler off")).toHaveLength(2);
    expect(screen.queryByText("scheduled")).not.toBeInTheDocument();
  });

  it("labels jobs scheduled only when the global scheduler runs, and flags pending migrations", async () => {
    api.current = {
      ...statusPayload,
      database: {
        ...statusPayload.database,
        migrations: { current_version: 16, latest_version: 17, up_to_date: false, applied: [] },
      },
      scheduler: {
        enabled: true,
        running: ["gdelt"],
        tick_seconds: 30,
        jobs: [
          { provider: "gdelt", enabled: true, interval_seconds: 1800, next_run_at: "2026-12-03T10:00:00Z" },
          { provider: "rss", enabled: false, interval_seconds: 900, next_run_at: null },
        ],
      },
    };
    render(<SystemView />);
    expect(await screen.findByText("scheduled")).toBeInTheDocument();
    expect(screen.getByText("not scheduled")).toBeInTheDocument();
    expect(screen.getByText(/Migrations are pending/)).toBeInTheDocument();
    expect(screen.getByText("no — migrations pending")).toBeInTheDocument();
    api.current = statusPayload;
  });
});
