import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../services/api.jsx", () => ({
  getCases: vi.fn(async () => ({
    count: 1,
    items: [
      { id: 4, title: "Mombasa port unrest", status: "open", item_count: 1, updated_at: "2026-11-26T09:00:00Z" },
    ],
  })),
  getCase: vi.fn(async () => ({
    id: 4, title: "Mombasa port unrest", status: "open", description: "Track the strike.",
    items: [
      { id: 9, item_type: "event", item_id: 11, note: "Trigger", target: { id: 11, title: "Port strike in Mombasa" } },
    ],
  })),
  createCase: vi.fn(async ({ title }) => ({ id: 5, title, status: "open", items: [] })),
  updateCase: vi.fn(async () => ({})),
  deleteCase: vi.fn(async () => {}),
  addCaseItem: vi.fn(async () => ({ id: 10 })),
  removeCaseItem: vi.fn(async () => {}),
  getEventClaims: vi.fn(async () => ({
    event_id: 11,
    claims: [
      {
        id: 2, claim_type: "deaths", value: "12", verification_status: "unverified",
        publisher: "Wire", passage: "At least 12 people were killed.",
      },
    ],
    agreement: {
      deaths: { claims: 1, articles: 1, distinct_values: ["12"], suggested_status: "unverified" },
    },
  })),
  extractEventClaims: vi.fn(async () => ({ created: 1, articles_scanned: 2 })),
  patchClaim: vi.fn(async () => ({})),
}));

const { default: CasesView } = await import("./CasesView.jsx");
const { default: ClaimsPanel } = await import("./ClaimsPanel.jsx");
const api = await import("../../services/api.jsx");

describe("CasesView", () => {
  it("lists cases and opens one with its evidence items", async () => {
    const user = userEvent.setup();
    const onSelectEvent = vi.fn();
    render(<CasesView onSelectEvent={onSelectEvent} />);
    await user.click(await screen.findByRole("button", { name: /Mombasa port unrest/ }));
    expect(await screen.findByText("Trigger")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Port strike in Mombasa" }));
    expect(onSelectEvent).toHaveBeenCalledWith({ id: 11 });
  });
});

describe("ClaimsPanel", () => {
  it("shows passage-bound claims, the suggestion, and records analyst states", async () => {
    const user = userEvent.setup();
    render(<ClaimsPanel eventId={11} />);
    expect(await screen.findByText(/At least 12 people were killed/)).toBeInTheDocument();
    expect(screen.getByText(/system suggestion:/)).toBeInTheDocument();
    await user.selectOptions(
      screen.getByLabelText("Verification state for deaths claim 12"),
      "disputed",
    );
    await waitFor(() =>
      expect(api.patchClaim).toHaveBeenCalledWith(2, { verification_status: "disputed" }),
    );
    await user.click(screen.getByRole("button", { name: "Extract claims" }));
    await waitFor(() => expect(api.extractEventClaims).toHaveBeenCalledWith(11));
  });
});
