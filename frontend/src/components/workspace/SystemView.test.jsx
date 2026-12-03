import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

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

const api = vi.hoisted(() => ({ current: null }));
api.current = statusPayload;

vi.mock("../../services/api.jsx", () => ({
  getSystemStatus: vi.fn(async () => api.current),
  getIngestionStatus: vi.fn(async () => ({
    running: false,
    enabled_providers: ["gdelt", "rss"],
    recent_runs: [],
  })),
  getIntelligenceGaps: vi.fn(async () => ({ count: 0, caveat: "Gaps are computed from stored data.", gaps: [] })),
}));

const { default: SystemView } = await import("./SystemView.jsx");

describe("SystemView", () => {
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
