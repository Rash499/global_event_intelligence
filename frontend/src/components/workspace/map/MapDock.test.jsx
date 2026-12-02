import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import MapDock from "./MapDock.jsx";

const tabs = [
  { id: "events", label: "Events", count: 12, content: <p>event list</p> },
  { id: "intel", label: "Intel" },
];

const setup = (props = {}) => {
  const onOpenChange = vi.fn();
  const utils = render(
    <MapDock tabs={tabs} defaultTab="intel" onOpenChange={onOpenChange} {...props}>
      <p>intel panel</p>
    </MapDock>
  );
  return { ...utils, onOpenChange };
};

describe("MapDock", () => {
  it("renders the default tab and its children", () => {
    setup();
    expect(screen.getByRole("tab", { name: /Intel/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("intel panel")).toBeInTheDocument();
    expect(screen.queryByText("event list")).toBeNull();
  });

  it("switches panels on click without unmounting the dock", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("tab", { name: /Events/ }));
    expect(screen.getByRole("tab", { name: /Events/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("event list")).toBeInTheDocument();
    expect(screen.queryByText("intel panel")).toBeNull();
  });

  it("exposes the tab count so the header and list cannot disagree", () => {
    setup();
    expect(screen.getByRole("tab", { name: /Events\s*12/ })).toBeInTheDocument();
  });

  it("moves between tabs with the arrow keys and Home/End", async () => {
    const user = userEvent.setup();
    setup();
    const intel = screen.getByRole("tab", { name: /Intel/ });
    intel.focus();

    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("tab", { name: /Events/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: /Events/ })).toHaveFocus();

    await user.keyboard("{End}");
    expect(screen.getByRole("tab", { name: /Intel/ })).toHaveAttribute("aria-selected", "true");

    await user.keyboard("{Home}");
    expect(screen.getByRole("tab", { name: /Events/ })).toHaveAttribute("aria-selected", "true");

    // Wraps: Events -> ArrowLeft -> Intel
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("tab", { name: /Intel/ })).toHaveAttribute("aria-selected", "true");
  });

  it("only the selected tab is in the tab order", () => {
    setup();
    expect(screen.getByRole("tab", { name: /Intel/ })).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("tab", { name: /Events/ })).toHaveAttribute("tabindex", "-1");
  });

  it("labels the panel from its tab", () => {
    setup();
    const panel = screen.getByRole("tabpanel");
    const tab = screen.getByRole("tab", { name: /Intel/ });
    expect(panel).toHaveAttribute("aria-labelledby", tab.id);
  });

  it("collapses through the labelled control and reports the change", async () => {
    const user = userEvent.setup();
    const { onOpenChange } = setup();
    await user.click(screen.getByRole("button", { name: "Collapse intelligence panel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("renders only the reopen control when closed", async () => {
    const user = userEvent.setup();
    const { onOpenChange } = setup({ open: false });
    expect(screen.queryByRole("tabpanel")).toBeNull();
    const reopen = screen.getByRole("button", { name: /Intelligence/ });
    expect(reopen).toHaveAttribute("aria-expanded", "false");
    await user.click(reopen);
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });

  it("keeps its own classes when a caller passes one", () => {
    // Regression: className arriving through ...rest used to REPLACE the
    // dock's classes, so the aside lost .ws-map-aside entirely and every
    // style keyed on it stopped applying.
    const { container } = render(
      <MapDock tabs={tabs} onOpenChange={() => {}} className="is-sheet">
        <p>x</p>
      </MapDock>
    );
    const aside = container.querySelector("aside");
    expect(aside).toHaveClass("ws-map-aside");
    expect(aside).toHaveClass("ws-dock");
    expect(aside).toHaveClass("is-sheet");
  });

  it("hides the tab strip for a single panel", () => {
    render(
      <MapDock tabs={[{ id: "intel", label: "Intel" }]} onOpenChange={() => {}}>
        <p>only</p>
      </MapDock>
    );
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.getByText("only")).toBeInTheDocument();
  });

  it("falls back to the first tab when the active one disappears", () => {
    const { rerender } = render(
      <MapDock tabs={tabs} defaultTab="events" onOpenChange={() => {}}>
        <p>intel panel</p>
      </MapDock>
    );
    expect(screen.getByText("event list")).toBeInTheDocument();
    // The "events" tab vanishes (e.g. no events match a filter).
    rerender(
      <MapDock tabs={[{ id: "intel", label: "Intel" }]} onOpenChange={() => {}}>
        <p>intel panel</p>
      </MapDock>
    );
    expect(screen.getByText("intel panel")).toBeInTheDocument();
  });
});
