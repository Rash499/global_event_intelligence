import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../services/api.jsx", () => ({
  getEventHistory: vi.fn(() => Promise.resolve([])),
  getGlobalStatistics: vi.fn(() => Promise.resolve(null)),
  getProviders: vi.fn(() => Promise.resolve({ items: [] })),
}));

vi.mock("../Globe", () => ({
  default: () => <div data-testid="globe-stub" />,
}));

vi.mock("./AuthContext", () => ({
  useAuth: () => ({ login: vi.fn(), register: vi.fn() }),
}));

import AuthLanding, { buildStats, countCritical } from "./AuthLanding";

const event = (severity) => ({ id: Math.random(), severity });

describe("countCritical", () => {
  it("counts only events in the critical band (>= 8.5)", () => {
    expect(countCritical([event(9.1), event(8.5), event(8.4), event(4)])).toBe(2);
  });

  it("ignores unassessed events instead of treating them as critical", () => {
    expect(countCritical([event(null), event(undefined), event(9)])).toBe(1);
  });

  it("tolerates non-array input", () => {
    expect(countCritical(null)).toBe(0);
    expect(countCritical(undefined)).toBe(0);
  });
});

describe("buildStats", () => {
  it("uses real counts from each source", () => {
    const stats = buildStats({
      statistics: { total_events: 1284, countries_with_events: 42 },
      providers: [{ enabled: true }, { enabled: true }, { enabled: false }],
      events: [event(9.2), event(3)],
    });
    const byKey = Object.fromEntries(stats.map((s) => [s.key, s.value]));
    expect(byKey.signals).toBe(1284);
    expect(byKey.countries).toBe(42);
    expect(byKey.critical).toBe(1);
    expect(byKey.providers).toBe(2); // enabled only
  });

  it("reports the provider total as a suffix", () => {
    const stats = buildStats({ providers: [{ enabled: true }, { enabled: false }] });
    expect(stats.find((s) => s.key === "providers")).toMatchObject({ value: 1, suffix: "/2" });
  });

  it("renders missing sources as null, never as zero", () => {
    // A failed request must not look like "nothing is happening".
    const stats = buildStats({ statistics: null, providers: null, events: [] });
    expect(stats.find((s) => s.key === "signals").value).toBeNull();
    expect(stats.find((s) => s.key === "countries").value).toBeNull();
    expect(stats.find((s) => s.key === "providers").value).toBeNull();
  });

  it("keeps a genuine zero distinct from a missing value", () => {
    const stats = buildStats({ statistics: { total_events: 0 }, events: [] });
    expect(stats.find((s) => s.key === "signals").value).toBe(0);
    expect(stats.find((s) => s.key === "critical").value).toBe(0);
  });
});

describe("AuthLanding", () => {
  it("opens in sign-in mode with accessible fields", () => {
    render(<AuthLanding />);
    expect(screen.getByRole("heading", { name: /^Sign in$/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Email$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Password$/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Sign in to the map/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Sign in/i })).toHaveAttribute("aria-selected", "true");
  });

  it("does not render register-only fields while signing in", () => {
    render(<AuthLanding />);
    expect(screen.queryByLabelText(/^Name$/i)).not.toBeInTheDocument();
  });

  it("masks the password by default and exposes a reveal control", () => {
    render(<AuthLanding />);
    expect(screen.getByLabelText(/^Password$/i)).toHaveAttribute("type", "password");
    expect(screen.getByRole("button", { name: /^Show$/i })).toHaveAttribute("aria-pressed", "false");
  });

  it("renders the globe preview and the product headline", () => {
    render(<AuthLanding />);
    expect(screen.getByTestId("globe-stub")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /See the signals/i })).toBeInTheDocument();
  });

  it("shows collection figures with a placeholder before data arrives", () => {
    render(<AuthLanding />);
    const figures = screen.getByLabelText(/Collection figures/i);
    expect(figures).toBeInTheDocument();
    // Never a fabricated 0 while the request is in flight.
    expect(figures.textContent).toContain("—");
  });
});
