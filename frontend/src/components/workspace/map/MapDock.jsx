import { useCallback, useId, useMemo, useRef, useState } from "react";

/**
 * Right-hand intelligence dock.
 *
 * A rearrangement, not a feature: every panel already existed as its own view
 * or as MapView's aside. The dock gives them one fixed home beside the map so
 * switching what you are looking at never moves the map or changes its camera.
 *
 * Tabs are data (`tabs` prop), so a caller decides which panels exist. The
 * component owns only the tab strip, the collapse affordance and keyboard
 * behaviour; each panel keeps its own markup and props untouched.
 *
 * Accessibility contract:
 *   - `role="tablist"` with roving arrow-key navigation (Left/Right/Home/End)
 *   - `<section role="tabpanel">` wired by `aria-labelledby`/`aria-controls`
 *   - collapse is a labelled button with `aria-expanded`
 *   - collapsed state renders the reopen control, same as before
 */
export default function MapDock({
  tabs = [],
  defaultTab,
  title = "Intelligence",
  context,
  open = true,
  onOpenChange,
  children,
  className = "",
  ...rest
}) {
  const baseId = useId();
  const enabledTabs = useMemo(() => tabs.filter(Boolean), [tabs]);
  const [activeId, setActiveId] = useState(() => defaultTab || enabledTabs[0]?.id || "");
  const tabRefs = useRef({});

  // Keep the selection valid if a caller removes the active tab (e.g. the
  // Events tab disappears when no events match). Derive the effective tab
  // during render instead of correcting it in an effect: an effect here ran
  // once before the caller's tabs had resolved and blanked the whole strip.
  const resolvedId = enabledTabs.some((tab) => tab.id === activeId)
    ? activeId
    : defaultTab && enabledTabs.some((tab) => tab.id === defaultTab)
      ? defaultTab
      : enabledTabs[0]?.id;

  const setOpen = useCallback(
    (next) => {
      onOpenChange?.(next);
    },
    [onOpenChange]
  );

  const onKeyDown = (event) => {
    const ids = enabledTabs.map((tab) => tab.id);
    const index = ids.indexOf(resolvedId);
    if (index < 0) return;
    let next = null;
    if (event.key === "ArrowRight") next = ids[(index + 1) % ids.length];
    else if (event.key === "ArrowLeft") next = ids[(index - 1 + ids.length) % ids.length];
    else if (event.key === "Home") next = ids[0];
    else if (event.key === "End") next = ids[ids.length - 1];
    if (next) {
      event.preventDefault();
      setActiveId(next);
      tabRefs.current[next]?.focus();
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        className="ws-intel-reopen"
        onClick={() => setOpen(true)}
        aria-expanded={false}
      >
        {title}
      </button>
    );
  }

  const active = enabledTabs.find((tab) => tab.id === resolvedId) || enabledTabs[0];

  return (
    <aside className={`ws-map-aside ws-dock ${className}`.trim()} aria-label={`${title} dock`} {...rest}>
      <div className="ws-intel-head">
        <strong>
          {title}
          {context ? (
            <>
              {" · "}
              <span className="ws-intel-context">{context}</span>
            </>
          ) : null}
        </strong>
        <button
          type="button"
          className="ws-intel-collapse"
          aria-label="Collapse intelligence panel"
          aria-expanded
          onClick={() => setOpen(false)}
        >
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <path d="M15 4v16" />
          </svg>
        </button>
      </div>

      {enabledTabs.length > 1 && (
        <div className="ws-dock-tabs" role="tablist" aria-label={`${title} panels`} onKeyDown={onKeyDown}>
          {enabledTabs.map((tab) => {
            const selected = tab.id === active?.id;
            return (
              <button
                key={tab.id}
                ref={(node) => {
                  tabRefs.current[tab.id] = node;
                }}
                type="button"
                role="tab"
                id={`${baseId}-tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`${baseId}-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                className={`ws-dock-tab${selected ? " is-active" : ""}`}
                onClick={() => setActiveId(tab.id)}
              >
                {tab.label}
                {tab.count > 0 && <span className="ws-dock-tab-count">{tab.count}</span>}
              </button>
            );
          })}
        </div>
      )}

      {active && (
        <section
          key={active.id}
          className="ws-dock-panel"
          role="tabpanel"
          id={`${baseId}-panel-${active.id}`}
          aria-labelledby={`${baseId}-tab-${active.id}`}
          tabIndex={-1}
        >
          {active.content
            ? typeof active.content === "function"
              ? active.content()
              : active.content
            : children}
        </section>
      )}
    </aside>
  );
}
