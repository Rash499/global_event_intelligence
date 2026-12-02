import { useState } from "react";

import { workspaceSections } from "../../navigation/workspaceNav";
import { useGroupedSections } from "../../services/format.jsx";
import { Icon, SECTION_ICONS } from "./icons.jsx";

const STORAGE_KEY = "gei.rail.expanded";

/**
 * Vertical navigation rail (desktop) / drawer (mobile).
 *
 * The Global Map is the primary workspace and leads the Monitor group.
 * The rail collapses to an icon strip (64–76px); the expanded state is
 * remembered for the session. Collapsed buttons keep their full text
 * label in a visually-hidden span, so screen readers and voice control
 * still hear "Global Map", and a `title` tooltip serves sighted users.
 */
export default function NavigationRail({
  activeView = "map",
  onNavigate,
  onOverview,
  alertCount = 0,
  mobileOpen = false,
  onCloseMobile,
}) {
  const [expanded, setExpanded] = useState(() => {
    try {
      return window.sessionStorage.getItem(STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const groups = useGroupedSections(workspaceSections);

  const toggleExpanded = () => {
    setExpanded((value) => {
      const next = !value;
      try {
        window.sessionStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      } catch {
        /* session storage unavailable: state still toggles */
      }
      return next;
    });
  };

  const go = (id) => {
    onCloseMobile?.();
    // "overview" is no longer a rail item (it is the map dock's Summary tab),
    // but the handler stays so a caller can still request that route.
    if (id === "overview" && onOverview) onOverview();
    else onNavigate?.(id);
  };

  return (
    <nav
      id="workspace-nav-rail"
      className={`ws-rail${expanded ? " is-expanded" : ""}${mobileOpen ? " is-mobile-open" : ""}`}
      aria-label="Workspace"
    >
      <div className="ws-rail-groups">
        {groups.map((group) => (
          <div className="ws-rail-group" key={group.name}>
            <span className="ws-rail-group-label" aria-hidden="true">
              {group.name}
            </span>
            {group.items.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`ws-rail-link${activeView === item.id ? " is-active" : ""}${item.id === "map" ? " is-primary" : ""}`}
                aria-current={activeView === item.id ? "page" : undefined}
                onClick={() => go(item.id)}
                title={expanded ? undefined : item.label}
              >
                <Icon name={SECTION_ICONS[item.id] || "overview"} size={21} />
                <span className={expanded ? "ws-rail-text" : "ws-rail-text sr-only"}>
                  {item.label}
                </span>
                {item.id === "alerts" && alertCount > 0 && (
                  <span className="ws-rail-count" aria-label={`${alertCount} new alerts`}>
                    {alertCount}
                  </span>
                )}
              </button>
            ))}
          </div>
        ))}
      </div>

      <button
        type="button"
        className="ws-rail-toggle"
        aria-expanded={expanded}
        onClick={toggleExpanded}
        title={expanded ? "Collapse navigation" : "Expand navigation"}
      >
        <Icon name={expanded ? "chevronLeft" : "chevronRight"} size={18} />
        <span className={expanded ? "ws-rail-text" : "ws-rail-text sr-only"}>
          {expanded ? "Collapse" : "Expand"}
        </span>
      </button>
    </nav>
  );
}
