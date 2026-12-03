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
