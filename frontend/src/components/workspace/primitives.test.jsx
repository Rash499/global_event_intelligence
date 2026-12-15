import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { DataTable, Empty } from "./primitives.jsx";

describe("Empty state markup", () => {
  it("supports text, icons, block content, and action buttons without invalid nesting", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const { container } = render(
      <Empty title="No results" icon="◎">
        <span>Try another query.</span>
        <div><button type="button">Clear filters</button></div>
      </Empty>,
    );

    expect(screen.getByText("Try another query.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clear filters" })).toBeInTheDocument();
    expect(container.querySelector(".ws-empty-content > div")).toBeInTheDocument();
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("renders plain text and an icon when no actions are supplied", () => {
    render(<Empty title="Nothing here" icon="✦">A short explanation.</Empty>);
    expect(screen.getByText("Nothing here")).toBeInTheDocument();
    expect(screen.getByText("A short explanation.")).toBeInTheDocument();
    expect(screen.getByText("✦")).toHaveAttribute("aria-hidden", "true");
  });
});

describe("DataTable pagination", () => {
  it("paginates long tables and shows row ranges", () => {
    const rows = Array.from({ length: 12 }, (_, index) => ({ id: index + 1, name: `Row ${index + 1}` }));
    render(<DataTable rows={rows} rowKey={(row) => row.id} columns={[{ key: "name", label: "Name" }]} />);

    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("row")).toHaveLength(7);
    expect(screen.getByText("Rows 1–6 of 12")).toBeInTheDocument();
    expect(screen.getByText("Row 1")).toBeInTheDocument();
    expect(screen.queryByText("Row 7")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(within(table).getAllByRole("row")).toHaveLength(7);
    expect(screen.getByText("Rows 7–12 of 12")).toBeInTheDocument();
    expect(screen.getByText("Row 12")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(screen.getByText("Row 1")).toBeInTheDocument();
  });

  it("does not show pagination for short tables", () => {
    render(<DataTable rows={[{ id: 1, name: "One" }]} rowKey={(row) => row.id} columns={[{ key: "name", label: "Name" }]} />);
    expect(screen.queryByRole("navigation", { name: "Table pagination" })).not.toBeInTheDocument();
  });
});
