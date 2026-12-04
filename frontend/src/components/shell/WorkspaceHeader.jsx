import { useEffect, useRef, useState } from "react";

import { Icon } from "./icons.jsx";
import LiveStatus from "./LiveStatus.jsx";

/**
 * Compact top header: brand, global search, provider/live status,
 * collection, notifications shortcut and the account menu.
 *
 * Kept deliberately slim (52px) so the map workspace below it keeps
 * the viewport. Accessible names come from visible (or sr-only) text,
 * never from aria-labels that diverge from what is on screen.
 */
export default function WorkspaceHeader({
  onNavigate,
  onOpenSearch,
  onCollect,
  collecting,
  providerHealth,
  alertCount = 0,
  onOpenEvent,
  user,
  onLogout,
  mobileNavOpen = false,
  onToggleMobileNav,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const accountRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onPointerDown = (event) => {
      if (accountRef.current && !accountRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        // Focus return (A11Y-07): if focus was inside the closing
        // menu, it would otherwise drop to <body> when it unmounts.
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const healthTone =
    providerHealth?.unavailable > 0
      ? "danger"
      : providerHealth?.degraded > 0
        ? "warn"
        : // "Feeds OK" requires at least one actually healthy
          // provider: a fleet that is entirely idle/disabled is not
          // OK (QA UIX-01).
          providerHealth && providerHealth.healthy > 0
          ? "ok"
          : "unknown";
  const healthLabel = providerHealth
    ? `${providerHealth.healthy || 0} healthy, ${providerHealth.degraded || 0} degraded, ${
        providerHealth.unavailable || 0
      } unavailable, ${providerHealth.not_configured || 0} not configured`
    : "Provider status unknown";

  return (
    <header className="ws-header">
      <button
        type="button"
        className="ws-header-burger"
        aria-expanded={mobileNavOpen}
        aria-controls="workspace-nav-rail"
        onClick={onToggleMobileNav}
      >
        <Icon name="menu" size={20} />
        <span>Sections</span>
      </button>

      {/* No aria-label: the accessible name comes from the visible
          text itself ("Global Intelligence / OPERATIONS WORKSPACE"),
          which is what voice-control users speak (axe
          label-content-name-mismatch, WCAG 2.5.3). At mobile widths
          the text is visually hidden (not display:none) so the
          name still computes (QA UIX-02). */}
      <button className="navbar-brand ws-header-brand" onClick={() => onNavigate?.("map")}>
        <span className="navbar-orbit" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span>
          <strong>Global Intelligence</strong>
          <small>OPERATIONS WORKSPACE</small>
        </span>
      </button>

      <div className="ws-header-spacer" />

      <button type="button" className="navbar-search ws-header-search" onClick={onOpenSearch}>
        <Icon name="search" size={16} />
        <span className="navbar-search-text">Search</span>
        <kbd>⌘K</kbd>
      </button>

      <button
        type="button"
        className={`navbar-health tone-${healthTone} ws-header-health`}
        onClick={() => onNavigate?.("providers")}
        title={healthLabel}
      >
        <i aria-hidden="true" />
        <span className="sr-only">Provider health: </span>
        {healthTone === "unknown" ? "Feeds" : healthTone === "ok" ? "Feeds OK" : "Feed issues"}
      </button>

      <LiveStatus onOpenEvent={onOpenEvent} />

      {alertCount > 0 && (
        <button
          type="button"
          className="ws-header-alerts"
          onClick={() => onNavigate?.("alerts")}
          title="Open alerts"
        >
          <Icon name="alerts" size={18} />
          <span className="sr-only">Alerts: </span>
          {alertCount}
        </button>
      )}

      <button className="navbar-collect ws-header-collect" onClick={onCollect} disabled={collecting}>
        <span className={collecting ? "spin" : ""} aria-hidden="true">
          <Icon name="collect" size={15} />
        </span>
        {collecting ? "Collecting" : "Collect"}
      </button>

      <div className="navbar-account" ref={accountRef}>
        <button
          ref={triggerRef}
          className="account-trigger"
          onClick={() => setMenuOpen((value) => !value)}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
        >
          <span className="account-avatar">{(user?.display_name || "U").slice(0, 1).toUpperCase()}</span>
          <span className="account-copy">
            <strong>{user?.display_name || "User"}</strong>
            <small>ONLINE</small>
          </span>
          <span className="account-chevron" aria-hidden="true">
            ⌄
          </span>
        </button>
        {menuOpen && (
          <div className="account-menu" role="menu">
            <span>{user?.email}</span>
            <button role="menuitem" onClick={onLogout}>
              Sign out
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
