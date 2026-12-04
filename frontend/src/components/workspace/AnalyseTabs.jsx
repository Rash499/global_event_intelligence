import { Icon } from "../shell/icons.jsx";

/**
 * Analyse secondary navigation.
 *
 * The rail is capped at 10 top-level destinations (guard-tested), so
 * the Analyse workspace carries its own tab strip: the period-scoped
 * Analytics Overview (routable page, like `overview`/`situations`)
 * plus the three existing Analyse destinations. These are page
 * navigations, not tab panels, so the honest semantics are links in
 * a nav with aria-current — no tablist contract is implied.
 */
const TABS = [
  { id: "analytics", label: "Overview", icon: "overview" },
  { id: "countries", label: "Countries", icon: "countries" },
  { id: "entities", label: "Entities", icon: "entities" },
  { id: "historical", label: "Historical Intelligence", icon: "historical" },
];

export default function AnalyseTabs({ active, onNavigate }) {
  return (
    <nav className="an-tabs" aria-label="Analyse sections">
      {TABS.map((tab) => (
        <button
          key={tab.id}
          type="button"
          className={`an-tab${tab.id === active ? " is-active" : ""}`}
          aria-current={tab.id === active ? "page" : undefined}
          onClick={() => onNavigate?.(tab.id)}
        >
          <Icon name={tab.icon} size={14} />
          <span>{tab.label}</span>
        </button>
      ))}
    </nav>
  );
}
