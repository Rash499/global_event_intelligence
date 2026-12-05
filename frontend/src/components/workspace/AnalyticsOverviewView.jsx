import { useMemo, useState } from "react";

import useApiResource from "../../hooks/useApiResource";
import { getHistoricalExplore } from "../../services/api.jsx";
import { SEVERITY_BANDS, formatCount, formatNumber, formatPercent, humanise } from "../../services/format.jsx";
import { PALETTE } from "../../services/palette.jsx";
import { Icon } from "../shell/icons.jsx";
import { Skeleton } from "../ui/Skeleton.jsx";
import AnalyseTabs from "./AnalyseTabs.jsx";
import { HBars } from "./HBars.jsx";
import { Empty, ErrorState, Panel, SourceNote, Stat, UpdatedAt } from "./primitives.jsx";

/**
 * Analytics Overview — the Analyse section's entry point.
 *
 * Period-scoped and aggregate-only: /api/intelligence/explore requests
 * (occurrence-time canonical, one synchronized WHERE per window) feed
 * every figure. The current window drives KPIs, trend and facets; an
 * equal-length immediately-previous window supplies change chips and
 * the dashed trend overlay — percentages are versus that baseline, and
 * where a baseline is missing the chip shows "—", never zero. It
 * deliberately does not duplicate the operational OverviewView
 * (all stored events, ops posture) or the Historical Explorer
 * (record-level search): rows here drill into those tools.
 *
 * Reporting volume is reporting coverage, never a claim about real-
 * world incident frequency; that caveat is printed on the page.
 */

const PERIODS = [
  { id: "24h", label: "24H", hours: 24 },
  { id: "7d", label: "7D", hours: 24 * 7 },
  { id: "30d", label: "30D", hours: 24 * 30 },
];

function windowFor(periodId) {
  const period = PERIODS.find((item) => item.id === periodId) || PERIODS[1];
  const end = new Date();
  const start = new Date(end.getTime() - period.hours * 3600 * 1000);
  return { start: start.toISOString(), end: end.toISOString() };
}

function previousWindow(range) {
  const startMs = new Date(range.start).getTime();
  const lengthMs = new Date(range.end).getTime() - startMs;
  return { start: new Date(startMs - lengthMs).toISOString(), end: range.start };
}

/** Percent change versus a baseline; null when there is no honest baseline. */
function pctChange(current, previous) {
  if (current == null || previous == null || previous === 0) return null;
  return ((current - previous) / previous) * 100;
}

function TrendChart({ trend, previousTrend, onOpenExplorer }) {
  const [activeDay, setActiveDay] = useState(null);
  const [showPrevious, setShowPrevious] = useState(true);
  if (!trend?.length) return <Empty title="No daily data in this period" />;
  const max = Math.max(...trend.map((row) => row.events), ...(showPrevious && previousTrend ? previousTrend.map((row) => row.events) : []), 0);
  const peak = trend.reduce((best, row) => (row.events > (best?.events ?? -1) ? row : best), null);
  const width = 640;
  const height = 168;
  const padLeft = 30;
  const plotWidth = width - padLeft - 4;
  const barWidth = plotWidth / trend.length;
  const baselineY = height - 16;
  const plotHeight = height - 40;
  const yFor = (value) => baselineY - (value / Math.max(max, 1)) * plotHeight;
  const overlayPoints =
    showPrevious && previousTrend?.length > 1
      ? previousTrend
          .map((row, index) => `${padLeft + (index / (previousTrend.length - 1)) * plotWidth},${yFor(row.events)}`)
          .join(" ")
      : null;
  const midDay = trend[Math.floor(trend.length / 2)]?.day;
  return (
    <div>
      {previousTrend?.length > 1 && (
        <div className="an-trend-controls">
          <label className="an-trend-toggle">
            <input type="checkbox" checked={showPrevious} onChange={(event) => setShowPrevious(event.target.checked)} />
            Compare to previous period
          </label>
          <span className="an-trend-legend">
            <span><i className="an-swatch an-swatch-current" aria-hidden="true" /> Current period</span>
            <span><i className="an-swatch an-swatch-previous" aria-hidden="true" /> Previous period</span>
          </span>
        </div>
      )}
      <svg
        className="an-trend"
        viewBox={`0 0 ${width} ${height}`}
        role={onOpenExplorer ? "group" : "img"}
        aria-label={`Daily reported event volume. Peak ${max} events on ${peak?.day}.${onOpenExplorer ? " Activate a bar to open Historical Intelligence." : ""}`}
        preserveAspectRatio="none"
      >
        {[max, Math.round(max / 2), 0].map((tick) => (
          <g key={tick}>
            <line x1={padLeft} x2={width - 2} y1={yFor(tick)} y2={yFor(tick)} stroke="var(--c-line)" strokeWidth="1" />
            <text x={padLeft - 5} y={yFor(tick) + 3} textAnchor="end" fontSize="10" fill="var(--c-text-tertiary)">{tick}</text>
          </g>
        ))}
        {trend.map((row, index) => {
          const barHeight = Math.max(2, baselineY - yFor(row.events));
          const x = padLeft + index * barWidth + 1;
          const isPeak = peak && row.day === peak.day && row.events === max;
          return (
            <g key={row.day}>
              <rect
                x={x}
                y={yFor(row.events)}
                width={Math.max(1, barWidth - 2)}
                height={barHeight}
                fill="var(--c-accent)"
                opacity={row.events === max ? 1 : 0.55}
                {...(onOpenExplorer
                  ? {
                      role: "button",
                      tabIndex: 0,
                      "aria-label": `${row.day}: ${row.events} events, ${row.articles} articles in reporting. Open Historical Intelligence`,
                      style: { cursor: "pointer" },
                      onClick: () => onOpenExplorer(),
                      onMouseEnter: () => setActiveDay(row),
                      onFocus: () => setActiveDay(row),
                      onKeyDown: (event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          onOpenExplorer();
                        }
                      },
                    }
                  : {})}
              >
                <title>{`${row.day}: ${row.events} events · ${row.articles} articles in reporting`}</title>
              </rect>
              {isPeak && (
                <text
                  x={Math.min(Math.max(x + barWidth / 2, padLeft + 18), width - 20)}
                  y={yFor(row.events) - 6}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="600"
                  fill="var(--c-text-primary)"
                >
                  Peak {formatNumber(max)}
                </text>
              )}
            </g>
          );
        })}
        {overlayPoints && (
          <polyline
            points={overlayPoints}
            fill="none"
            stroke="var(--c-text-tertiary)"
            strokeWidth="1.5"
            strokeDasharray="5 4"
            aria-hidden="true"
          />
        )}
      </svg>
      <div className="an-trend-axis" aria-hidden="true">
        <span>{trend[0].day}</span>
        {midDay && <span>{midDay}</span>}
        <span>{trend[trend.length - 1].day}</span>
      </div>
      {activeDay && (
        <p className="an-trend-readout" aria-live="polite">
          {activeDay.day} — {formatNumber(activeDay.events)} events · {formatNumber(activeDay.articles)} articles in reporting
        </p>
      )}
      <p className="ws-muted ws-small">
        Peak: {formatNumber(max)} events on {peak?.day} (by calendar day, occurrence time).
      </p>
      <table className="sr-only">
        <caption>Daily reported event and article counts</caption>
        <thead>
          <tr><th>Day</th><th>Events</th><th>Articles</th></tr>
        </thead>
        <tbody>
          {trend.map((row) => (
            <tr key={row.day}><td>{row.day}</td><td>{row.events}</td><td>{row.articles}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AnalyticsOverviewView({ onNavigate }) {
  const [period, setPeriod] = useState("7d");
  const range = useMemo(() => windowFor(period), [period]);
  const prevRange = useMemo(() => previousWindow(range), [range]);
  const exploreParams = (window) => ({
    start: window.start,
    end: window.end,
    page: 1,
    page_size: 1,
    sort: "event_date",
    direction: "desc",
  });
  const data = useApiResource(
    () => getHistoricalExplore(exploreParams(range)),
    [range.start, range.end]
  );
  const previous = useApiResource(
    () => getHistoricalExplore(exploreParams(prevRange)),
    [prevRange.start, prevRange.end]
  );

  const summary = data.data?.statistics?.summary;
  const prevSummary = previous.data?.statistics?.summary;
  const facets = data.data?.facets || {};
  const prevFacets = previous.data?.facets || {};
  const total = summary?.events ?? 0;
  const topCategory = facets.categories?.[0];
  const unassessedConfidence =
    summary != null ? Math.max(0, (summary.events || 0) - (summary.confidence_scored || 0)) : null;
  const prevUnassessed =
    prevSummary != null ? Math.max(0, (prevSummary.events || 0) - (prevSummary.confidence_scored || 0)) : null;
  const changeFor = (current, prev) => (previous.data ? pctChange(current, prev) : undefined);
  const prevCategoryCount = (category) =>
    prevFacets.categories?.find((item) => item.category === category)?.count ?? null;

  const severityRows = useMemo(() => {
    const bands = summary?.severity_bands || {};
    const rows = SEVERITY_BANDS.map((band) => ({
      key: band.key,
      label: band.label,
      value: bands[band.key] ?? 0,
      colour: band.colour,
      share: total > 0 ? (bands[band.key] ?? 0) / total : null,
    }));
    rows.push({
      key: "unassessed",
      label: "Unassessed",
      value: bands.unassessed ?? 0,
      colour: PALETTE.sevUnassessed,
      share: total > 0 ? (bands.unassessed ?? 0) / total : null,
    });
    return rows;
  }, [summary, total]);

  const toRows = (items, labelOf, keyOf) =>
    (items || []).slice(0, 8).map((item) => ({
      key: keyOf(item),
      label: labelOf(item),
      value: item.count,
      share: total > 0 ? item.count / total : null,
      item,
    }));

  const categoryRows = toRows(facets.categories, (c) => humanise(c.category), (c) => c.category).map((row) => ({
    ...row,
    change: changeFor(row.value, prevCategoryCount(row.item.category)),
  }));
  const countryRows = toRows(
    facets.countries,
    (c) => `${c.name || c.code} (${c.code})`,
    (c) => c.code
  );
  const sourceRows = toRows(facets.sources, (s) => s.source, (s) => s.source);
  const maxOf = (rows) => Math.max(...rows.map((row) => row.value), 0);

  const trend = data.data?.trend || [];
  const peakDay = trend.reduce((best, row) => (row.events > (best?.events ?? -1) ? row : best), null);
  const insights = [];
  if (summary && total > 0 && topCategory) {
    insights.push({
      key: "category",
      text: `${humanise(topCategory.category)} was the most reported category — ${formatCount(topCategory.count, "event")} of ${formatNumber(total)} reported (${formatPercent(topCategory.count / total, 0)}).`,
      target: "historical",
    });
  }
  if (peakDay) {
    insights.push({
      key: "peak",
      text: `Reporting peaked on ${peakDay.day} with ${formatCount(peakDay.events, "event")} in that day's collected reporting.`,
      target: "historical",
    });
  }
  if (summary && (summary.major_events ?? 0) > 0) {
    insights.push({
      key: "major",
      text: `${formatCount(summary.major_events, "event")} reached major importance (importance 8 or higher) in this period.`,
      target: "historical",
    });
  }

  return (
    <div className="ws-view ws-analytics">
      <header className="ws-view-head">
        <div className="ws-title-block">
          <p className="eyebrow">ANALYSE</p>
          <h1>Analytics Overview</h1>
          <p className="ws-subtitle">
            Reported event patterns for a selected period, by occurrence time. Reporting volume shows
            what collected sources covered — it is not a measure of real-world incident frequency.
          </p>
        </div>
        <div className="ws-head-meta">
          <UpdatedAt value={data.updatedAt} loading={data.loading} />
          <button type="button" className="ws-button" onClick={data.reload} disabled={data.loading}>
            Refresh
          </button>
        </div>
      </header>

      <AnalyseTabs active="analytics" onNavigate={onNavigate} />

      <div className="an-period" role="group" aria-label="Reporting period">
        {PERIODS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`an-period-button${period === item.id ? " is-active" : ""}`}
            aria-pressed={period === item.id}
            onClick={() => setPeriod(item.id)}
          >
            {item.label}
          </button>
        ))}
        <span className="ws-muted ws-small">One period drives every figure below.</span>
      </div>

      {data.error ? (
        <ErrorState error={data.error} onRetry={data.reload} />
      ) : data.loading && !data.data ? (
        <div className="an-skeleton" role="status" aria-label="Loading analytics">
          <Skeleton className="skeleton-line skeleton-line-mid" />
          <div className="an-skeleton-cards" aria-hidden="true">
            <Skeleton className="view-fallback-card" />
            <Skeleton className="view-fallback-card" />
            <Skeleton className="view-fallback-card" />
          </div>
          <Skeleton className="skeleton-line" />
          <Skeleton className="skeleton-line skeleton-line-short" />
        </div>
      ) : (
        <>
          {insights.length > 0 && (
            <section className="an-insights" aria-label="Key findings for this period">
              <h2 className="an-mini-title">At a glance</h2>
              <div className="an-insight-row">
                {insights.map((insight) => (
                  <button
                    key={insight.key}
                    type="button"
                    className="an-insight"
                    onClick={() => onNavigate?.(insight.target)}
                  >
                    <span>{insight.text}</span>
                    <span className="an-bar-chevron" aria-hidden="true">›</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          <div className="an-kpis" aria-label="Key figures for the selected period">
            <Stat icon="events" label="Reported events" value={summary?.events ?? null} hint={`${PERIODS.find((p) => p.id === period)?.label} window, occurrence time`} change={changeFor(summary?.events, prevSummary?.events)} spark={trend.map((row) => row.events)} />
            <Stat icon="newspaper" label="Articles in reporting" value={summary?.articles ?? null} hint="Source coverage behind the events" change={changeFor(summary?.articles, prevSummary?.articles)} spark={trend.map((row) => row.articles)} />
            <Stat icon="countries" label="Countries represented" value={summary?.countries ?? null} hint="With attributed events in period" change={changeFor(summary?.countries, prevSummary?.countries)} />
            <Stat icon="alerts" label="Major events" value={summary?.major_events ?? null} hint="Importance 8 or higher" tone={summary?.major_events > 0 ? "warn" : "default"} change={changeFor(summary?.major_events, prevSummary?.major_events)} />
            <Stat
              icon="layers"
              label="Most active category"
              value={topCategory ? humanise(topCategory.category) : null}
              hint={topCategory ? `${formatCount(topCategory.count, "event")}` : undefined}
              change={topCategory ? changeFor(topCategory.count, prevCategoryCount(topCategory.category)) : undefined}
            />
            <Stat
              icon="shield"
              label="Without confidence score"
              value={unassessedConfidence}
              hint="Shown as unassessed, never zero-filled"
              tone={unassessedConfidence > 0 ? "warn" : "default"}
              change={changeFor(unassessedConfidence, prevUnassessed)}
            />
          </div>

          <Panel title="Event volume over time" eyebrow="DAILY REPORTED EVENTS" className="an-hero">
            <TrendChart trend={trend} previousTrend={previous.data?.trend} onOpenExplorer={() => onNavigate?.("historical")} />
          </Panel>

          <div className="an-grid">
            <Panel title="Severity distribution" eyebrow="CANONICAL BANDS + UNASSESSED">
              <div className="an-sev-stack" aria-hidden="true">
                {severityRows.filter((row) => row.value > 0).map((row) => (
                  <span
                    key={row.key}
                    style={{ width: `${(row.share || 0) * 100}%`, background: row.colour }}
                    title={`${row.label}: ${formatNumber(row.value)}`}
                  />
                ))}
              </div>
              <HBars rows={severityRows} max={maxOf(severityRows)} />
              <SourceNote>Severity is event impact as assessed at ingestion; confidence and importance are separate measures.</SourceNote>
            </Panel>

            <Panel title="Category comparison" eyebrow="EVENTS BY TAXONOMY CATEGORY">
              <HBars
                rows={categoryRows}
                max={maxOf(categoryRows)}
                onSelect={() => onNavigate?.("historical")}
                selectLabel="Explore in Historical Intelligence:"
              />
            </Panel>

            <Panel title="Top countries" eyebrow="BY REPORTED EVENT VOLUME">
              <HBars
                rows={countryRows}
                max={maxOf(countryRows)}
                onSelect={(row) => onNavigate?.("countries", { code: row.item.code, name: row.item.name })}
                selectLabel="Open country intelligence for"
              />
            </Panel>

            <Panel title="Source contribution" eyebrow="DISTINCT EVENTS COVERED PER SOURCE">
              <HBars
                rows={sourceRows}
                max={maxOf(sourceRows)}
                onSelect={() => onNavigate?.("historical")}
                selectLabel="Explore in Historical Intelligence:"
              />
              <SourceNote>Contribution counts coverage in collected reporting — not credibility or reliability ratings.</SourceNote>
            </Panel>

            <Panel title="Most mentioned actors" eyebrow="REPORTING MENTIONS IN PERIOD">
              {(facets.actors || []).length === 0 ? (
                <Empty title="No actor mentions in this period" />
              ) : (
                <ul className="an-actors">
                  {facets.actors.slice(0, 8).map((actor) => (
                    <li key={actor.id}>
                      <button
                        type="button"
                        className="ws-link"
                        onClick={() => onNavigate?.("entities", { entity: actor.id })}
                      >
                        {actor.name}
                      </button>
                      <span className="ws-muted">{formatCount(actor.count, "event")} mentioned in</span>
                    </li>
                  ))}
                </ul>
              )}
              <SourceNote>Mentions measure reporting coverage, not an actor's real-world importance.</SourceNote>
            </Panel>
          </div>

          <div className="an-actions">
            <button type="button" className="ws-button" onClick={() => onNavigate?.("historical")}>
              <Icon name="historical" size={14} /> Explore the underlying records in Historical Intelligence
            </button>
            <button type="button" className="ws-button" onClick={() => onNavigate?.("countries")}>
              <Icon name="countries" size={14} /> Compare countries
            </button>
          </div>

          <details className="an-method">
            <summary>Method &amp; limitations</summary>
            <SourceNote>
              All figures come from synchronized queries over stored reporting for the selected window
              ({range.start.slice(0, 10)} → {range.end.slice(0, 10)}, occurrence time) and the equal-length
              previous window ({prevRange.start.slice(0, 10)} → {prevRange.end.slice(0, 10)}) used only for
              change chips and the trend overlay. Events without an occurrence time are excluded rather
              than re-dated. Reporting volume reflects source coverage, not real-world incident frequency.
            </SourceNote>
          </details>
        </>
      )}
    </div>
  );
}
