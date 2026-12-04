import { useMemo, useState } from "react";

import useApiResource from "../../hooks/useApiResource";
import { getHistoricalExplore } from "../../services/api.jsx";
import { SEVERITY_BANDS, formatCount, formatNumber, humanise } from "../../services/format.jsx";
import { PALETTE } from "../../services/palette.jsx";
import { Icon } from "../shell/icons.jsx";
import AnalyseTabs from "./AnalyseTabs.jsx";
import { HBars } from "./HBars.jsx";
import { Empty, ErrorState, Loading, Panel, SourceNote, Stat, UpdatedAt } from "./primitives.jsx";

/**
 * Analytics Overview — the Analyse section's entry point.
 *
 * Period-scoped and aggregate-only: one /api/intelligence/explore
 * request (occurrence-time canonical, the same synchronized WHERE for
 * KPIs, trend and facets, so nothing on the page can disagree) feeds
 * every figure. It deliberately does not duplicate the operational
 * OverviewView (all stored events, ops posture) or the Historical
 * Explorer (record-level search): rows here drill into those tools.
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

function TrendChart({ trend }) {
  if (!trend?.length) return <Empty title="No daily data in this period" />;
  const max = Math.max(...trend.map((row) => row.events), 0);
  const peak = trend.reduce((best, row) => (row.events > (best?.events ?? -1) ? row : best), null);
  const width = 640;
  const height = 120;
  const barWidth = width / trend.length;
  return (
    <div>
      <svg
        className="an-trend"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Daily reported event volume. Peak ${max} events on ${peak?.day}.`}
        preserveAspectRatio="none"
      >
        {trend.map((row, index) => {
          const barHeight = Math.max(2, (row.events / Math.max(max, 1)) * (height - 18));
          return (
            <rect
              key={row.day}
              x={index * barWidth + 1}
              y={height - 14 - barHeight}
              width={Math.max(1, barWidth - 2)}
              height={barHeight}
              fill="var(--c-accent)"
              opacity={row.events === max ? 1 : 0.55}
            >
              <title>{`${row.day}: ${row.events} events · ${row.articles} articles in reporting`}</title>
            </rect>
          );
        })}
      </svg>
      <div className="an-trend-axis" aria-hidden="true">
        <span>{trend[0].day}</span>
        <span>{trend[trend.length - 1].day}</span>
      </div>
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
  const data = useApiResource(
    () =>
      getHistoricalExplore({
        start: range.start,
        end: range.end,
        page: 1,
        page_size: 1,
        sort: "event_date",
        direction: "desc",
      }),
    [range.start, range.end]
  );

  const summary = data.data?.statistics?.summary;
  const facets = data.data?.facets || {};
  const total = summary?.events ?? 0;
  const topCategory = facets.categories?.[0];
  const unassessedConfidence =
    summary != null ? Math.max(0, (summary.events || 0) - (summary.confidence_scored || 0)) : null;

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

  const categoryRows = toRows(facets.categories, (c) => humanise(c.category), (c) => c.category);
  const countryRows = toRows(
    facets.countries,
    (c) => `${c.name || c.code} (${c.code})`,
    (c) => c.code
  );
  const sourceRows = toRows(facets.sources, (s) => s.source, (s) => s.source);
  const maxOf = (rows) => Math.max(...rows.map((row) => row.value), 0);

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
        <Loading label="Loading analytics" />
      ) : (
        <>
          <div className="an-kpis" aria-label="Key figures for the selected period">
            <Stat icon="events" label="Reported events" value={summary?.events ?? null} hint={`${PERIODS.find((p) => p.id === period)?.label} window, occurrence time`} />
            <Stat icon="newspaper" label="Articles in reporting" value={summary?.articles ?? null} hint="Source coverage behind the events" />
            <Stat icon="countries" label="Countries represented" value={summary?.countries ?? null} hint="With attributed events in period" />
            <Stat icon="alerts" label="Major events" value={summary?.major_events ?? null} hint="Importance 8 or higher" tone={summary?.major_events > 0 ? "warn" : "default"} />
            <Stat
              icon="layers"
              label="Most active category"
              value={topCategory ? humanise(topCategory.category) : null}
              hint={topCategory ? `${formatCount(topCategory.count, "event")}` : undefined}
            />
            <Stat
              icon="shield"
              label="Without confidence score"
              value={unassessedConfidence}
              hint="Shown as unassessed, never zero-filled"
              tone={unassessedConfidence > 0 ? "warn" : "default"}
            />
          </div>

          <div className="an-grid">
            <Panel title="Event volume over time" eyebrow="DAILY REPORTED EVENTS">
              <TrendChart trend={data.data.trend} />
            </Panel>

            <Panel title="Severity distribution" eyebrow="CANONICAL BANDS + UNASSESSED">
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

          <SourceNote>
            All figures come from one synchronized query over stored reporting for the selected window
            ({range.start.slice(0, 10)} → {range.end.slice(0, 10)}, occurrence time). Events without an
            occurrence time are excluded rather than re-dated.
          </SourceNote>
        </>
      )}
    </div>
  );
}
