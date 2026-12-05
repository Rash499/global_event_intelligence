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
      {rows.map((row, index) => {
        const content = (
          <>
            <span className="an-bar-rank" aria-hidden="true">{index + 1}</span>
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
            {row.change !== undefined &&
              (row.change === null || !Number.isFinite(row.change) ? (
                <span className="an-bar-change is-none">—</span>
              ) : (
                <span
                  className="an-bar-change"
                  aria-label={`${row.change > 0 ? "Up" : row.change < 0 ? "Down" : "No change"} ${formatNumber(Math.abs(row.change), 0)} percent versus the previous period`}
                >
                  <span aria-hidden="true">{row.change > 0 ? "▲" : row.change < 0 ? "▼" : "→"}</span>{" "}
                  {formatNumber(Math.abs(row.change), 0)}%
                </span>
              ))}
            {onSelect && (
              <span className="an-bar-chevron" aria-hidden="true">›</span>
            )}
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
