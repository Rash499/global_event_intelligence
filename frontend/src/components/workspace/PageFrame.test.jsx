import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import PageFrame from "./PageFrame.jsx";

describe("PageFrame landmarks", () => {
  it("provides one focusable main target around route content", () => {
    render(
      <PageFrame>
        <div className="ws-map-view">Map content</div>
      </PageFrame>
    );

    const main = screen.getByRole("main");
    expect(main).toHaveAttribute("id", "main-content");
    expect(main).toHaveAttribute("tabindex", "-1");
    expect(main).toContainElement(screen.getByText("Map content"));
    expect(document.querySelectorAll("main")).toHaveLength(1);
    expect(document.querySelectorAll("#main-content")).toHaveLength(1);
    expect(main.querySelector("main")).toBeNull();
  });
});
