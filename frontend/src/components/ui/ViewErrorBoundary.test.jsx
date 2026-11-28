import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import ViewErrorBoundary from "./ViewErrorBoundary.jsx";

function Bomb({ explode }) {
  if (explode) throw new Error("kaboom");
  return <p>fine</p>;
}

describe("ViewErrorBoundary", () => {
  it("renders children untouched when nothing throws", () => {
    render(
      <ViewErrorBoundary>
        <Bomb explode={false} />
      </ViewErrorBoundary>
    );
    expect(screen.getByText("fine")).toBeInTheDocument();
  });

  it("turns a render crash into an explained, recoverable error - never a blank page", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { rerender } = render(
        <ViewErrorBoundary>
          <Bomb explode />
        </ViewErrorBoundary>
      );
      expect(screen.getByRole("alert")).toHaveTextContent(/unexpected error/);
      expect(screen.getByText(/kaboom/)).toBeInTheDocument();

      // The boundary holds the error until retry; with a healthy
      // child swapped in (as navigation would), retry recovers.
      rerender(
        <ViewErrorBoundary>
          <Bomb explode={false} />
        </ViewErrorBoundary>
      );
      expect(screen.getByRole("alert")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      expect(screen.getByText("fine")).toBeInTheDocument();
    } finally {
      consoleSpy.mockRestore();
    }
  });
});
