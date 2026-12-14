import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  listReports: vi.fn(async () => ({
    items: [
      { id: 3, title: "Weekly global brief", scope: "global", generated_at: "2026-12-01T09:00:00Z", days: 7 },
    ],
  })),
  generateReport: vi.fn(async () => ({
    id: 9,
    title: "Global situation report",
    scope: "global",
    generated_at: "2026-12-03T09:00:00Z",
    sections: [{ title: "Highlights", body: "Two significant events.", items: ["Quake near Sendai"] }],
  })),
  reportExportUrl: vi.fn((id, format) => `/api/reports/${id}/export?format=${format}`),
}));

vi.mock("../../services/api.jsx", () => api);

const { default: ReportsView } = await import("./ReportsView.jsx");

describe("ReportsView", () => {
  it("generates a report and offers server-rendered exports", async () => {
    const user = userEvent.setup();
    render(<ReportsView onSelectEvent={vi.fn()} />);
    await user.click(await screen.findByRole("button", { name: "Generate report" }));
    expect(await screen.findByText("Global situation report")).toBeInTheDocument();
    expect(screen.getByText("Two significant events.")).toBeInTheDocument();
    const csvLinks = screen.getAllByRole("link", { name: "CSV" });
    expect(csvLinks.some((link) => link.getAttribute("href") === "/api/reports/9/export?format=csv")).toBe(true);
    await waitFor(() =>
      expect(api.generateReport).toHaveBeenCalledWith(
        expect.objectContaining({ scope: "global", days: 7, include_ai: false }),
      ),
    );
  });

  it("renders optional report content and passes scoped AI generation fields", async () => {
    const user = userEvent.setup();
    const onSelectEvent = vi.fn();
    api.generateReport.mockResolvedValueOnce({
      id: 10,
      scope: "country",
      generated_at: null,
      ai_narrative: "Assessment only",
      limitations: "Sparse source coverage",
      sections: [
        { title: "Events", items: [{ title: "Object item" }], events: [{ id: 4, title: "Unassessed event", severity: null }, { id: 5, title: "Scored event", severity: 7.25 }] },
        { title: "Empty section", body: "", items: [], events: [] },
      ],
    });
    render(<ReportsView onSelectEvent={onSelectEvent} />);
    await user.selectOptions(screen.getByLabelText("Scope"), "country");
    await user.type(screen.getByLabelText("Country code"), "JP");
    await user.clear(screen.getByLabelText("Days"));
    await user.type(screen.getByLabelText("Days"), "0");
    await user.click(screen.getByLabelText(/Include AI assessment/));
    await user.click(screen.getByRole("button", { name: "Generate report" }));
    expect(await screen.findByText("Assessment only")).toBeInTheDocument();
    expect(screen.getByText("Sparse source coverage")).toBeInTheDocument();
    expect(screen.getByText("Object item")).toBeInTheDocument();
    expect(screen.getByText("not assessed")).toBeInTheDocument();
    expect(screen.getByText("severity 7.3")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Unassessed event" }));
    expect(onSelectEvent).toHaveBeenCalledWith({ id: 4, event: expect.objectContaining({ title: "Unassessed event" }) });
    expect(api.generateReport).toHaveBeenCalledWith({ scope: "country", scope_value: "JP", days: 7, include_ai: true });
  });

  it("shows the empty history state and loads report history errors with retry", async () => {
    api.listReports.mockResolvedValueOnce({ items: [] });
    const { unmount } = render(<ReportsView onSelectEvent={vi.fn()} />);
    expect(await screen.findByText("No reports yet")).toBeInTheDocument();
    unmount();

    api.listReports.mockRejectedValueOnce(new Error("history unavailable"));
    render(<ReportsView onSelectEvent={vi.fn()} />);
    expect(await screen.findByText("history unavailable")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("lists stored reports and surfaces generation failures", async () => {
    const user = userEvent.setup();
    render(<ReportsView onSelectEvent={vi.fn()} />);
    expect(await screen.findByText("Weekly global brief")).toBeInTheDocument();

    api.generateReport.mockRejectedValueOnce({
      response: { data: { detail: "No events in scope." } },
    });
    await user.click(screen.getByRole("button", { name: "Generate report" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("No events in scope.");
  });
});
