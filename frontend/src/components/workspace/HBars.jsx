import { formatNumber, formatPercent } from "../../services/format.jsx";
import { Empty } from "./primitives.jsx";

/**
 * Horizontal bar rows shared by the Analyse pages: label, proportional
 * bar, value and share. Colour is never the only encoding — every row
 * prints its figures, and rows can be buttons when they drill down.
 */
export function HBars({ rows, max, onSelect, selectLabel }) {
  if (!rows.length) return <Empty title="No data in this period" />;
  return (
    <ul className="an-bars">
      {rows.map((row) => {
        const content = (
          <>
            <span className="an-bar-label">{row.label}</span>
            <span className="an-bar-track" aria-hidden="true">
              <span
                className="an-bar-fill"
                style={{
                  width: `${max > 0 ? Math.max(2, (row.value / max) * 100) : 0}%`,
                  background: row.colour || "var(--c-accent)",
                }}
              />
            </span>
            <span className="an-bar-value">
              {formatNumber(row.value)}
              {row.share != null && <span className="ws-muted"> · {formatPercent(row.share, 0)}</span>}
            </span>
          </>
        );
        return (
          <li key={row.key}>
            {onSelect ? (
              <button
                type="button"
                className="an-bar-row"
                onClick={() => onSelect(row)}
                aria-label={`${selectLabel || "Open"} ${row.label}: ${formatNumber(row.value)}`}
              >
                {content}
              </button>
            ) : (
              <div className="an-bar-row">{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default HBars;
