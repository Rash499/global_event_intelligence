import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { HBars } from "./HBars.jsx";

describe("HBars (Analyse UI polish)", () => {
  it("renders rank, value, share and a change chip, with a chevron on clickable rows", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <HBars
        max={10}
        onSelect={onSelect}
        selectLabel="Open"
        rows={[
          { key: "a", label: "Alpha", value: 10, share: 0.5, change: 25 },
          { key: "b", label: "Beta", value: 5, share: 0.25, change: null },
        ]}
      />
    );
    const first = screen.getByRole("button", { name: /Open Alpha: 10/ });
    expect(first).toHaveTextContent("1");
    expect(first).toHaveTextContent("10 · 50%");
    expect(screen.getByLabelText("Up 25 percent versus the previous period")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    await user.click(first);
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ key: "a" }));
  });

  it("shows the empty state when there are no rows", () => {
    render(<HBars rows={[]} max={0} />);
    expect(screen.getByText("No data in this period")).toBeInTheDocument();
  });
});
