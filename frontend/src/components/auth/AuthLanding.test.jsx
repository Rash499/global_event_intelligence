import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../services/api.jsx", () => ({
  getEventHistory: vi.fn(() => Promise.resolve([])),
}));

vi.mock("../Globe", () => ({
  default: () => <div data-testid="globe-stub" />,
}));

vi.mock("./AuthContext", () => ({
  useAuth: () => ({ login: vi.fn(), register: vi.fn() }),
}));

import AuthLanding, { formatConfidence, selectTopSignals } from "./AuthLanding";

const event = (overrides) => ({
  id: 1,
  title: "Event",
  severity: 5,
  event_time: "2026-11-30T10:00:00Z",
  ...overrides,
});

describe("formatConfidence", () => {
  it("renders a 0–1 ratio as a percentage", () => {
    expect(formatConfidence(0.94)).toBe("94%");
    expect(formatConfidence(0)).toBe("0%");
  });

  it("treats values above 1 as already being percentages", () => {
    expect(formatConfidence(88)).toBe("88%");
  });

  it("renders a missing value as unknown, never as 0%", () => {
    // An unassessed event must not read as a confirmed zero.
    expect(formatConfidence(null)).toBe("unknown");
    expect(formatConfidence(undefined)).toBe("unknown");
    expect(formatConfidence("")).toBe("unknown");
    expect(formatConfidence(Number.NaN)).toBe("unknown");
  });
});

describe("selectTopSignals", () => {
  it("drops events without a severity assessment", () => {
    const signals = selectTopSignals([
      event({ id: 1, severity: null }),
      event({ id: 2, severity: 4.2 }),
      event({ id: 3, severity: undefined }),
    ]);
    expect(signals.map((item) => item.id)).toEqual([2]);
  });

  it("orders by severity, then by most recent", () => {
    const signals = selectTopSignals([
      event({ id: 1, severity: 6.1, event_time: "2026-11-29T10:00:00Z" }),
      event({ id: 2, severity: 9.1, event_time: "2026-11-28T10:00:00Z" }),
      event({ id: 3, severity: 6.1, event_time: "2026-11-30T10:00:00Z" }),
    ]);
    expect(signals.map((item) => item.id)).toEqual([2, 3, 1]);
  });

  it("respects the limit and tolerates junk input", () => {
    expect(selectTopSignals([event({ id: 1 }), event({ id: 2 })], 1)).toHaveLength(1);
    expect(selectTopSignals(null)).toEqual([]);
    expect(selectTopSignals(undefined)).toEqual([]);
  });
});

describe("AuthLanding", () => {
  it("opens in sign-in mode with accessible fields", () => {
    render(<AuthLanding />);
    expect(screen.getByRole("heading", { name: /Welcome back/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Email$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Password$/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Sign in to the map/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Sign in/i })).toHaveAttribute("aria-selected", "true");
  });

  it("starts with the password masked and exposes a reveal control", () => {
    render(<AuthLanding />);
    expect(screen.getByLabelText(/^Password$/i)).toHaveAttribute("type", "password");
    expect(screen.getByRole("button", { name: /^Show$/i })).toHaveAttribute("aria-pressed", "false");
  });

  it("renders the globe preview and the product headline", () => {
    render(<AuthLanding />);
    expect(screen.getByTestId("globe-stub")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /See the signals/i })).toBeInTheDocument();
  });
});
