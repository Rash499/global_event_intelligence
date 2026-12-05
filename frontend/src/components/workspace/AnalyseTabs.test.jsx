import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import AnalyseTabs from "./AnalyseTabs.jsx";

describe("AnalyseTabs (Analyse UI polish)", () => {
  it("shows a purpose line under each tab label and keeps aria-current on the active page", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(<AnalyseTabs active="countries" onNavigate={onNavigate} />);
    expect(screen.getByText("Period snapshot")).toBeInTheDocument();
    expect(screen.getByText("Compare risk")).toBeInTheDocument();
    expect(screen.getByText("Who is involved")).toBeInTheDocument();
    expect(screen.getByText("Search records")).toBeInTheDocument();
    const active = screen.getByRole("button", { name: /Countries/ });
    expect(active).toHaveAttribute("aria-current", "page");
    await user.click(screen.getByRole("button", { name: /Entities/ }));
    expect(onNavigate).toHaveBeenCalledWith("entities");
  });
});
