import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { DataTable } from "./primitives.jsx";

describe("DataTable pagination", () => {
  it("paginates long tables and shows row ranges", () => {
    const rows = Array.from({ length: 12 }, (_, index) => ({ id: index + 1, name: `Row ${index + 1}` }));
    render(<DataTable rows={rows} rowKey={(row) => row.id} columns={[{ key: "name", label: "Name" }]} />);

    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("row")).toHaveLength(11);
    expect(screen.getByText("Rows 1–10 of 12")).toBeInTheDocument();
    expect(screen.getByText("Row 1")).toBeInTheDocument();
    expect(screen.queryByText("Row 11")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(within(table).getAllByRole("row")).toHaveLength(3);
    expect(screen.getByText("Rows 11–12 of 12")).toBeInTheDocument();
    expect(screen.getByText("Row 12")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(screen.getByText("Row 1")).toBeInTheDocument();
  });

  it("does not show pagination for short tables", () => {
    render(<DataTable rows={[{ id: 1, name: "One" }]} rowKey={(row) => row.id} columns={[{ key: "name", label: "Name" }]} />);
    expect(screen.queryByRole("navigation", { name: "Table pagination" })).not.toBeInTheDocument();
  });
});
