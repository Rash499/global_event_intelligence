import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe, toHaveNoViolations } from "jest-axe";
import { describe, expect, it, vi } from "vitest";

import NavigationRail from "./NavigationRail.jsx";
import WorkspaceHeader from "./WorkspaceHeader.jsx";
import { workspaceSections } from "../../navigation/workspaceNav";

expect.extend(toHaveNoViolations);

function Shell({ handlers, railProps = {}, headerProps = {} }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  return (
    <>
      <WorkspaceHeader
        user={{ display_name: "Rashmika", email: "r@example.com" }}
        onToggleMobileNav={() => setMobileOpen((value) => !value)}
        mobileNavOpen={mobileOpen}
        {...handlers}
        {...headerProps}
      />
      <NavigationRail
        onCloseMobile={() => setMobileOpen(false)}
        mobileOpen={mobileOpen}
        {...handlers}
        {...railProps}
      />
    </>
  );
}

const setup = (props = {}) => {
  const handlers = {
    onNavigate: vi.fn(),
    onOverview: vi.fn(),
    onOpenSearch: vi.fn(),
    onCollect: vi.fn(),
    onLogout: vi.fn(),
  };
  const user = userEvent.setup();
  const utils = render(<Shell handlers={handlers} {...props} />);
  return { user, ...handlers, ...utils };
};

describe("Workspace shell (header + rail)", () => {
  it("renders every workspace section once in the rail", () => {
    setup();
    for (const section of workspaceSections) {
      expect(screen.getAllByRole("button", { name: section.label, exact: true })).toHaveLength(1);
    }
  });

  it("routes rail sections through onNavigate", async () => {
    // The rail hands every section id (including standalone Overview and Analytics)
    // to the navigation handler.
    const { user, onNavigate, onOverview } = setup();
    await user.click(screen.getByRole("button", { name: "Overview", exact: true }));
    expect(onOverview).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Analytics Overview", exact: true }));
    expect(onNavigate).toHaveBeenCalledWith("analytics");
    await user.click(screen.getByRole("button", { name: /Events/ }));
    expect(onNavigate).toHaveBeenCalledWith("events");
    await user.click(screen.getByRole("button", { name: /Providers/ }));
    expect(onNavigate).toHaveBeenCalledWith("providers");
    await user.click(screen.getByRole("button", { name: /System/ }));
    expect(onNavigate).toHaveBeenCalledWith("system");
  });

  it("the brand button returns to the global map", async () => {
    const { user, onNavigate } = setup();
    await user.click(screen.getByRole("button", { name: /Global Intelligence/ }));
    expect(onNavigate).toHaveBeenCalledWith("map");
  });

  it("marks exactly the active rail item with aria-current", () => {
    setup({ railProps: { activeView: "alerts" } });
    const current = screen
      .getAllByRole("button")
      .filter((b) => b.getAttribute("aria-current") === "page");
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveTextContent("Alerts");
    expect(current[0]).toHaveClass("is-active");
  });

  it("shows the unread alert count only when there are new alerts", () => {
    const { unmount } = setup({ railProps: { alertCount: 4 }, headerProps: { alertCount: 4 } });
    expect(screen.getByLabelText("4 new alerts")).toHaveTextContent("4");
    unmount();
    setup();
    expect(screen.queryByLabelText(/new alerts/)).not.toBeInTheDocument();
  });

  it("rail expands and collapses, remembering the choice for the session", async () => {
    const { user } = setup();
    const rail = screen.getByRole("navigation", { name: "Workspace" });
    expect(rail).not.toHaveClass("is-expanded");
    await user.click(screen.getByRole("button", { name: /Expand/ }));
    expect(rail).toHaveClass("is-expanded");
    expect(window.sessionStorage.getItem("gei.rail.expanded")).toBe("1");
    await user.click(screen.getByRole("button", { name: /Collapse/ }));
    expect(rail).not.toHaveClass("is-expanded");
    expect(window.sessionStorage.getItem("gei.rail.expanded")).toBe("0");
  });

  it("collapsed rail buttons keep full text names and tooltips", () => {
    setup();
    const mapButton = screen.getByRole("button", { name: "Global Map" });
    expect(mapButton).toHaveAttribute("title", "Global Map");
  });

  it("summarises provider health without inventing a status", () => {
    const { unmount } = setup({
      headerProps: { providerHealth: { healthy: 3, degraded: 1, unavailable: 0, not_configured: 2 } },
    });
    expect(screen.getByRole("button", { name: /Provider health/ })).toHaveAttribute(
      "title",
      "3 healthy, 1 degraded, 0 unavailable, 2 not configured"
    );
    expect(screen.getByRole("button", { name: /Provider health/ })).toHaveTextContent("Feed issues");
    unmount();
    setup();
    expect(screen.getByRole("button", { name: /Provider health/ })).toHaveTextContent("Feeds");
  });

  it("opens the command palette", async () => {
    const { user, onOpenSearch } = setup();
    await user.click(screen.getByRole("button", { name: "Search⌘K" }));
    expect(onOpenSearch).toHaveBeenCalledTimes(1);
  });

  it("disables collection while collecting and triggers it otherwise", async () => {
    const { unmount } = setup({ headerProps: { collecting: true } });
    expect(screen.getByRole("button", { name: /Collecting/ })).toBeDisabled();
    unmount();
    const second = setup();
    await second.user.click(screen.getByRole("button", { name: /Collect/ }));
    expect(second.onCollect).toHaveBeenCalledTimes(1);
  });

  it("shows the user's initial and falls back gracefully", () => {
    const { unmount } = setup();
    expect(screen.getByText("R")).toBeInTheDocument();
    unmount();
    render(<WorkspaceHeader user={null} />);
    expect(screen.getByText("U")).toBeInTheDocument();
    expect(screen.getByText("User")).toBeInTheDocument();
  });

  it("burger toggles the mobile navigation drawer", async () => {
    const { user } = setup();
    const burger = screen.getByRole("button", { name: /Sections/ });
    expect(burger).toHaveAttribute("aria-expanded", "false");
    await user.click(burger);
    expect(burger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("navigation", { name: "Workspace" })).toHaveClass("is-mobile-open");
    await user.click(screen.getByRole("button", { name: /Reports/ }));
    expect(burger).toHaveAttribute("aria-expanded", "false");
  });

  describe("account menu", () => {
    it("opens, shows the email and signs out", async () => {
      const { user, onLogout } = setup();
      const trigger = screen.getByRole("button", { name: /Rashmika/ });
      expect(trigger).toHaveAttribute("aria-expanded", "false");
      await user.click(trigger);
      expect(trigger).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByText("r@example.com")).toBeInTheDocument();
      await user.click(screen.getByRole("menuitem", { name: "Sign out" }));
      expect(onLogout).toHaveBeenCalledTimes(1);
    });

    it("closes on Escape", async () => {
      const { user } = setup();
      await user.click(screen.getByRole("button", { name: /Rashmika/ }));
      await user.keyboard("{Escape}");
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });

    it("returns focus to the trigger when Escape closes the menu (A11Y-07)", async () => {
      const { user } = setup();
      const trigger = screen.getByRole("button", { name: /Rashmika/ });
      await user.click(trigger);
      const signOut = screen.getByRole("menuitem", { name: "Sign out" });
      signOut.focus();
      expect(signOut).toHaveFocus();
      await user.keyboard("{Escape}");
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
      expect(trigger).toHaveFocus();
    });

    it("closes on an outside click but not on an inside one", async () => {
      const { user } = setup();
      await user.click(screen.getByRole("button", { name: /Rashmika/ }));
      await user.click(screen.getByText("r@example.com"));
      expect(screen.getByRole("menu")).toBeInTheDocument();
      await user.click(document.body);
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });
  });

  it("has no axe violations", async () => {
    const { container } = setup();
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("WorkspaceHeader provider health (QA fixes)", () => {
  it("does not claim Feeds OK when zero providers are healthy (UIX-01)", () => {
    render(
      <WorkspaceHeader
        user={null}
        providerHealth={{ healthy: 0, degraded: 0, unavailable: 0, not_configured: 6 }}
      />,
    );
    expect(screen.queryByText("Feeds OK")).not.toBeInTheDocument();
    expect(screen.getByText("Feeds")).toBeInTheDocument();
  });

  it("brand and search buttons keep accessible names (UIX-02)", () => {
    render(<WorkspaceHeader user={null} />);
    // Names derive from the visible text (WCAG 2.5.3); the CSS keeps
    // that text available to the name computation at mobile widths.
    expect(screen.getByRole("button", { name: /Global Intelligence/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Search/ })).toBeInTheDocument();
  });
});
