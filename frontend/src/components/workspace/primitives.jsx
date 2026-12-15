/**
 * Shared workspace primitives.
 *
 * Every number rendered through these components comes from the API. When the
 * API has no value, the component says so ("not assessed") instead of showing
 * a zero or a placeholder figure, and every score can be opened to show the
 * evidence it was computed from.
 */
import { useEffect, useMemo, useState } from "react";

import { formatCount, formatNumber } from "../../services/format.jsx";
import { Icon } from "../shell/icons.jsx";

export function Panel({ title, eyebrow, actions, children, className = "", footer, as: Tag = "section" }) {
  return (
    <Tag className={`ws-panel ${className}`.trim()}>
      {(title || actions) && (
        <header className="ws-panel-head">
          <div>
            {eyebrow && <p className="eyebrow">{eyebrow}</p>}
            {title && <h2>{title}</h2>}
          </div>
          {actions && <div className="ws-panel-actions">{actions}</div>}
        </header>
      )}
      <div className="ws-panel-body">{children}</div>
      {footer && <footer className="ws-panel-foot">{footer}</footer>}
    </Tag>
  );
}

export function Stat({ label, value, hint, tone = "default", format, icon = null, change, spark }) {
  const rendered =
    value === null || value === undefined
      ? "—"
      : typeof value === "number" && format === "count"
        ? formatCount(value, hint || "record")
        : typeof value === "number"
          ? formatNumber(value)
          : value;
  const sparkPoints = useMemo(() => {
    if (!Array.isArray(spark) || spark.length < 2) return null;
    const max = Math.max(...spark, 0);
    return spark
      .map((point, index) => `${(index / (spark.length - 1)) * 64},${18 - (max > 0 ? (point / max) * 16 : 0)}`)
      .join(" ");
  }, [spark]);
  return (
    <div className={`ws-stat tone-${tone}`}>
      <span className="ws-stat-label">
        {icon ? <Icon name={icon} size={12} /> : null}
        {label}
      </span>
      <strong className="ws-stat-value">{rendered}</strong>
      {sparkPoints && (
        <svg className="ws-stat-spark" viewBox="0 0 64 20" aria-hidden="true" focusable="false">
          <polyline points={sparkPoints} fill="none" stroke="var(--c-accent)" strokeWidth="1.5" />
        </svg>
      )}
      {change !== undefined &&
        (change === null || !Number.isFinite(change) ? (
          <span className="ws-stat-change is-none">— vs previous period</span>
        ) : (
          <span
            className="ws-stat-change"
            aria-label={`${change > 0 ? "Up" : change < 0 ? "Down" : "No change"} ${formatNumber(Math.abs(change), 0)} percent versus the previous equal-length period`}
          >
            <span aria-hidden="true">{change > 0 ? "▲" : change < 0 ? "▼" : "→"}</span>{" "}
            {formatNumber(Math.abs(change), 0)}% vs previous period
          </span>
        ))}
      {hint && typeof value === "number" && format === "count" ? null : hint ? (
        <span className="ws-stat-hint">{hint}</span>
      ) : null}
    </div>
  );
}

export function Badge({ children, colour, title, tone }) {
  const style = colour ? { "--badge-colour": colour } : undefined;
  return (
    <span className={`ws-badge ${tone ? `tone-${tone}` : ""}`.trim()} style={style} title={title}>
      {children}
    </span>
  );
}

export function Meter({ value, max = 10, colour = "#42c9ff", label, caption }) {
  const safe = Math.max(0, Math.min(Number(value) || 0, max));
  const pct = (safe / max) * 100;
  return (
    <div className="ws-meter" role="group" aria-label={label}>
      <div className="ws-meter-track">
        <span className="ws-meter-fill" style={{ width: `${pct}%`, background: colour }} />
      </div>
      {caption && <span className="ws-meter-caption">{caption}</span>}
    </div>
  );
}

/** Collapsible "why is this score what it is" block. */
export function Explain({ summary = "How this was scored", children, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <details className="ws-explain" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{summary}</summary>
      <div className="ws-explain-body">{children}</div>
    </details>
  );
}

export function Breakdown({ components, labels, max = 10 }) {
  if (!components || !Object.keys(components).length) {
    return <p className="ws-muted">No component breakdown was stored for this score.</p>;
  }
  const entries = Object.entries(components)
    .filter(([, value]) => typeof value === "number" && Number.isFinite(value))
    .sort((a, b) => b[1] - a[1]);

  return (
    <ul className="ws-breakdown">
      {entries.map(([key, value]) => (
        <li key={key}>
          <span>{labels?.[key] || key.replace(/_/g, " ")}</span>
          <Meter value={value} max={max} caption={formatNumber(value, 2)} />
        </li>
      ))}
    </ul>
  );
}

export function Empty({ title = "Nothing to show", children, icon = "◎" }) {
  return (
    <div className="ws-empty">
      <span aria-hidden="true">{icon}</span>
      <h3>{title}</h3>
      {children && <div className="ws-empty-content">{children}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry, title = "Could not load this data" }) {
  const message =
    error?.response?.data?.detail ||
    error?.message ||
    "The request failed. The backend may not be running.";
  return (
    <div className="ws-error" role="alert">
      <strong>{title}</strong>
      <p>{message}</p>
      {error?.response?.status && <p className="ws-muted">HTTP {error.response.status}</p>}
      {onRetry && (
        <button type="button" className="ws-button" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function Loading({ label = "Loading data" }) {
  return (
    <div className="ws-loading" role="status" aria-live="polite">
      <span className="ws-spinner" aria-hidden="true" />
      {label}
    </div>
  );
}

export function DataTable({ columns, rows, rowKey, onRowClick, rowClassName, caption, empty = "No rows", pageSize = 6 }) {
  const [page, setPage] = useState(1);
  const safeRows = rows || [];
  const pageCount = Math.max(1, Math.ceil(safeRows.length / pageSize));
  const visibleRows = safeRows.slice((page - 1) * pageSize, page * pageSize);

  useEffect(() => {
    setPage((current) => Math.min(current, pageCount));
  }, [pageCount]);

  if (!safeRows.length) return <Empty title={empty} />;
  const firstVisible = (page - 1) * pageSize + 1;
  const lastVisible = Math.min(page * pageSize, safeRows.length);
  return (
    <div className="ws-data-table">
      <div className="ws-table-wrap">
        <table className="ws-table">
        {caption && <caption>{caption}</caption>}
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col" className={column.align ? `align-${column.align}` : undefined}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visibleRows.map((row, index) => (
            <tr
              key={rowKey ? rowKey(row) : index}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={[onRowClick && "is-clickable", rowClassName?.(row)].filter(Boolean).join(" ") || undefined}
            >
              {columns.map((column) => (
                <td key={column.key} className={column.align ? `align-${column.align}` : undefined}>
                  {column.render ? column.render(row) : (row[column.key] ?? "—")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        </table>
      </div>
      {pageCount > 1 && (
        <nav className="ws-table-pagination" aria-label="Table pagination">
          <span className="ws-table-page-status" aria-live="polite">
            Rows {formatNumber(firstVisible)}–{formatNumber(lastVisible)} of {formatNumber(safeRows.length)}
          </span>
          <div className="ws-table-page-controls">
            <button type="button" className="ws-button ws-button-quiet" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page === 1}>
              Previous
            </button>
            <span aria-current="page">Page {formatNumber(page)} of {formatNumber(pageCount)}</span>
            <button type="button" className="ws-button ws-button-quiet" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={page === pageCount}>
              Next
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}

export function Toolbar({ children, className = "" }) {
  return <div className={`ws-toolbar ${className}`.trim()}>{children}</div>;
}

export function SourceNote({ children, tone = "muted" }) {
  return (
    <p className={`ws-source-note tone-${tone}`} role="note">
      {children}
    </p>
  );
}

export function UpdatedAt({ value, loading }) {
  if (loading) return <span className="ws-muted">refreshing…</span>;
  if (!value) return null;
  const date = new Date(value);
  return (
    <span className="ws-muted" title={value}>
      updated {Number.isNaN(date.getTime()) ? value : date.toLocaleTimeString()}
    </span>
  );
}
