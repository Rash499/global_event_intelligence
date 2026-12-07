import { useCallback, useState } from "react";

import useApiResource from "../../hooks/useApiResource";
import {
  geojsonUrl,
  getAnomalies,
  getConvergence,
  getDashboardOverview,
  getEarlyWarning,
  searchEvidence,
} from "../../services/api.jsx";
import { formatRelativeTime } from "../../services/dateFormat.jsx";
import { formatCount, formatNumber, severityColour } from "../../services/format.jsx";
import { Icon } from "../shell/icons.jsx";
import EventRow from "./EventRow.jsx";
import { Badge, Empty, ErrorState, Loading, Panel, SourceNote, Stat, UpdatedAt } from "./primitives.jsx";

const STATE_TONES = { new: "info", developing: "warn", escalating: "danger", stable: "ok" };
const OVERVIEW_PAGE_SIZE = 5;

function getOverviewPage(items, page) {
  const pageCount = Math.max(1, Math.ceil(items.length / OVERVIEW_PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * OVERVIEW_PAGE_SIZE;
  return {
    items: items.slice(start, start + OVERVIEW_PAGE_SIZE),
    currentPage,
    pageCount,
    start,
    end: Math.min(start + OVERVIEW_PAGE_SIZE, items.length),
    total: items.length,
  };
}

function OverviewPagination({ label, page, onPageChange }) {
  if (page.pageCount <= 1) return null;

  return (
    <nav className="ws-overview-pagination" aria-label={`${label} pagination`}>
      <button
        type="button"
        className="ws-button"
        aria-label={`Previous ${label} page`}
        disabled={page.currentPage <= 1}
        onClick={() => onPageChange(page.currentPage - 1)}
      >
        Previous
      </button>
      <span role="status">
        Showing {page.start + 1}–{page.end} of {formatNumber(page.total)}
      </span>
      <button
        type="button"
        className="ws-button"
        aria-label={`Next ${label} page`}
        disabled={page.currentPage >= page.pageCount}
        onClick={() => onPageChange(page.currentPage + 1)}
      >
        Next
      </button>
    </nav>
  );
}

export default function OverviewView({ onSelectEvent, onNavigate, refreshMs = 60000 }) {
  const overview = useApiResource(() => getDashboardOverview(24), [], { pollMs: refreshMs });
  const anomalies = useApiResource(() => getAnomalies(), [], { pollMs: refreshMs * 2 });
  const convergence = useApiResource(() => getConvergence(), [], { pollMs: refreshMs * 2 });
  const earlyWarning = useApiResource(() => getEarlyWarning(7), [], { pollMs: refreshMs * 2 });

  const [evidenceQuery, setEvidenceQuery] = useState("");
  const [evidence, setEvidence] = useState(null);
  const [evidenceState, setEvidenceState] = useState("idle");
  const [countryPage, setCountryPage] = useState(1);
  const [sourcePage, setSourcePage] = useState(1);
  const [convergencePage, setConvergencePage] = useState(1);
  const [priorityPage, setPriorityPage] = useState(1);
  const [earlyWarningPage, setEarlyWarningPage] = useState(1);
  const [evidencePage, setEvidencePage] = useState(1);
  const [anomalyPage, setAnomalyPage] = useState(1);

  const runEvidenceSearch = async (event) => {
    event.preventDefault();
    const query = evidenceQuery.trim();
    if (query.length < 3) return;
    setEvidenceState("pending");
    setEvidencePage(1);
    try {
      setEvidence(await searchEvidence(query));
      setEvidenceState("idle");
    } catch {
      setEvidence(null);
      setEvidenceState("error");
    }
  };

  const data = overview.data;
  const totals = data?.totals || {};
  const distribution = (data?.severity_distribution || []).filter((band) => band.count > 0);
  const maxBand = Math.max(1, ...distribution.map((band) => band.count));
  const countries = data?.countries || [];
  const maxCountryEvents = Math.max(1, ...countries.map((country) => Number(country.event_count) || 0));
  const sources = data?.source_mix || [];
  const totalSourceArticles = sources.reduce((sum, source) => sum + (Number(source.articles) || 0), 0);
  const countryPageData = getOverviewPage(countries, countryPage);
  const sourcePageData = getOverviewPage(sources, sourcePage);
  const convergenceItems = convergence.data?.items || [];
  const convergencePageData = getOverviewPage(convergenceItems, convergencePage);
  const priorityEvents = data?.important_events || [];
  const priorityPageData = getOverviewPage(priorityEvents, priorityPage);
  const earlyWarnings = earlyWarning.data?.findings || [];
  const earlyWarningPageData = getOverviewPage(earlyWarnings, earlyWarningPage);
  const evidenceResults = evidence?.results || [];
  const evidencePageData = getOverviewPage(evidenceResults, evidencePage);
  const anomaliesList = anomalies.data?.items || [];
  const anomalyPageData = getOverviewPage(anomaliesList, anomalyPage);

  const handleSelect = useCallback((event) => onSelectEvent?.({ id: event.id, event }), [onSelectEvent]);

  if (overview.loading && !data) return <Loading label="Loading workspace overview" />;
  if (overview.error) {
    return <ErrorState error={overview.error} onRetry={overview.reload} title="Overview unavailable" />;
  }

  return (
    <div className="ws-view ws-overview">
      <header className="ws-view-head ws-overview-head">
        <div className="ws-title-block">
          <p className="eyebrow"><span className="ws-overview-accent" aria-hidden="true" /> OPERATIONS OVERVIEW</p>
          <h1>Global situation</h1>
          <p className="ws-subtitle">
            A current operational picture from collected reporting. Coverage and data freshness shape what this dashboard can show.
          </p>
        </div>
        <div className="ws-head-meta">
          <UpdatedAt value={overview.updatedAt} loading={overview.loading} />
          <button type="button" className="ws-button ws-overview-refresh" onClick={overview.reload}>
            <Icon name="collect" size={14} /> Refresh data
          </button>
        </div>
      </header>

      <div className="ws-stat-grid">
        <Stat icon="events" label="Active events" value={totals.active_events} hint="not resolved or archived" />
        <Stat icon="clock" label="Events last 24h" value={totals.events_24h} hint="by occurrence time" />
        <Stat icon="gauge" label="Critical severity" value={totals.critical_events} hint="≥ 8.5" tone="danger" />
        <Stat icon="shield" label="High confidence" value={totals.high_confidence_events} hint="≥ 0.75 evidence score" tone="ok" />
        <Stat icon="trending" label="Developing / escalating" value={totals.developing_events} tone="warn" />
        <Stat icon="countries" label="Countries affected" value={totals.countries_affected} />
        <Stat icon="alerts" label="Open alerts" value={totals.active_alerts} tone={totals.active_alerts ? "warn" : "default"} />
        <Stat icon="analytics" label="New alerts" value={(anomalies.data?.count ?? null)} hint="anomalies detected" tone="warn" />
      </div>

      <div className="ws-grid-3">
        <Panel title="Severity mix" eyebrow="ALL STORED EVENTS" className="ws-overview-chart-panel">
          {distribution.length === 0 ? (
            <Empty title="No assessed events yet">
              Events appear here once collection and assessment have run. Nothing is pre-filled.
            </Empty>
          ) : (
            <ul className="ws-bars">
              {distribution.map((band) => (
                <li key={band.label}>
                  <span className="ws-bar-label">{band.label}</span>
                  <div className="ws-bar-track">
                    <span
                      className="ws-bar-fill"
                      style={{ width: `${(band.count / maxBand) * 100}%`, background: severityColour(
                        { critical: 9, high: 7, moderate: 5, low: 3, minimal: 1, unknown: null }[band.label]
                      ) }}
                    />
                  </div>
                  <span className="ws-bar-value">{formatNumber(band.count)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Top countries" eyebrow="BY EVENT COUNT" className="ws-overview-chart-panel">
          {countries.length === 0 ? (
            <Empty title="No country attribution yet" />
          ) : (
            <ul className="ws-overview-rank-list">
              {countryPageData.items.map((country) => (
                <li key={country.country_code}>
                  <div className="ws-overview-rank-head">
                    <button type="button" className="ws-link" onClick={() => onNavigate?.("countries", { country: country.country_code })}>
                      {country.country || country.country_code}
                    </button>
                    {country.max_severity != null && (
                      <Badge colour={severityColour(country.max_severity)}>max {formatNumber(country.max_severity, 1)}</Badge>
                    )}
                    <span className="ws-overview-rank-value">{formatCount(country.event_count, "event")}</span>
                  </div>
                  <span className="ws-overview-rank-track" aria-hidden="true">
                    <span style={{ width: `${((Number(country.event_count) || 0) / maxCountryEvents) * 100}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          )}
          <OverviewPagination label="countries" page={countryPageData} onPageChange={setCountryPage} />
        </Panel>

        <Panel title="Source mix" eyebrow="ARTICLES BY PROVIDER" className="ws-overview-chart-panel">
          {sources.length === 0 ? (
            <Empty title="No articles collected yet">
              Configure providers in <code>backend/.env</code>, then run a collection.
            </Empty>
          ) : (
            <ul className="ws-overview-rank-list ws-overview-source-list">
              {sourcePageData.items.map((source) => (
                <li key={source.provider}>
                  <div className="ws-overview-rank-head">
                    <span className="ws-overview-provider">{source.provider}</span>
                    <span className="ws-overview-rank-value">{formatCount(source.articles, "article")}</span>
                  </div>
                  <span className="ws-overview-rank-track" aria-hidden="true">
                    <span
                      style={{
                        width: `${totalSourceArticles ? ((Number(source.articles) || 0) / totalSourceArticles) * 100 : 0}%`,
                      }}
                    />
                  </span>
                  <span className="ws-muted">{formatCount(source.publishers, "publisher")}</span>
                </li>
              ))}
            </ul>
          )}
          <OverviewPagination label="sources" page={sourcePageData} onPageChange={setSourcePage} />
        </Panel>
      </div>

      <Panel title="Convergence" eyebrow="MULTI-CATEGORY ESCALATION BY COUNTRY" className="ws-overview-convergence">
        {convergence.error ? (
          <p className="ws-error-text">Convergence analysis failed to load.</p>
        ) : convergenceItems.length === 0 ? (
          <Empty title="No converging escalations in the last 7 days">
            No country currently has {convergence.data?.min_groups ?? 3} or more category groups escalating
            at once (rising stored volume, or a critical-severity event). That describes collected
            reporting — with thin coverage, real convergence can go unseen.
          </Empty>
        ) : (
          <>
            <ul className="ws-convergence-list">
              {convergencePageData.items.map((country) => (
                <li key={country.country_code} className="ws-convergence-item">
                  <div className="ws-convergence-head">
                    <button
                      type="button"
                      className="ws-link"
                      onClick={() => onNavigate?.("countries", { country: country.country_code })}
                    >
                      {country.country || country.country_code}
                    </button>
                    <Badge tone="warn">
                      {formatCount(country.escalated_groups, "group")} escalating
                    </Badge>
                    <span className="ws-muted">
                      {formatCount(country.total_current, "event")} in window vs{" "}
                      {formatCount(country.total_previous, "event")} before
                    </span>
                  </div>
                  <ul className="ws-chip-row ws-signal-chips">
                    {country.groups
                      .filter((group) => group.escalated)
                      .map((group) => (
                        <li key={group.group} className="ws-signal-chip">
                          <i style={{ background: severityColour(group.max_severity) }} aria-hidden="true" />
                          {group.label} · {formatNumber(group.current)} vs {formatNumber(group.previous)} · max{" "}
                          {group.max_severity == null ? "not assessed" : formatNumber(group.max_severity, 1)}
                        </li>
                      ))}
                  </ul>
                  <ul className="ws-compact-list">
                    {country.groups
                      .filter((group) => group.escalated)
                      .flatMap((group) =>
                        (group.evidence || []).slice(0, 2).map((event) => ({ ...event, groupLabel: group.label }))
                      )
                      .slice(0, 4)
                      .map((event) => (
                        <li key={event.id}>
                          <button type="button" className="ws-link" onClick={() => handleSelect(event)}>
                            {event.title}
                          </button>
                          <span className="ws-muted">
                            {event.groupLabel}
                            {event.severity != null ? ` · severity ${formatNumber(event.severity, 1)}` : ""}
                          </span>
                        </li>
                      ))}
                  </ul>
                </li>
              ))}
            </ul>
            <OverviewPagination
              label="convergence results"
              page={convergencePageData}
              onPageChange={setConvergencePage}
            />
            <SourceNote>{convergence.data?.definition}</SourceNote>
          </>
        )}
      </Panel>

      <div className="ws-overview-operations-grid">
        <div className="ws-stack ws-overview-left-stack">
          <Panel
            title="Priority queue"
            eyebrow="HIGHEST OPERATIONAL PRIORITY IN THE LAST 24H"
            className="ws-overview-priority"
            actions={<button type="button" className="ws-button" onClick={() => onNavigate?.("events")}>All events</button>}
          >
            {priorityEvents.length === 0 ? (
              <Empty title="No prioritised events in this window">
                Priority is computed from severity, confidence, corroboration and event state. With no stored events in
                the last 24 hours this list stays empty rather than showing examples.
              </Empty>
            ) : (
              <>
                <div className="ws-event-list">
                  {priorityPageData.items.map((event) => (
                    <EventRow key={event.id} event={event} onSelect={handleSelect} />
                  ))}
                </div>
                <OverviewPagination label="priority events" page={priorityPageData} onPageChange={setPriorityPage} />
              </>
            )}
          </Panel>

          <Panel title="Coverage" eyebrow="HOW COMPLETE IS THIS PICTURE" className="ws-overview-coverage">
            <dl className="ws-facts">
              <div><dt>Events with coordinates</dt><dd>{formatNumber(data?.coverage?.events_with_coordinates)}</dd></div>
              <div><dt>Country-level only</dt><dd>{formatNumber(data?.coverage?.events_country_only)}</dd></div>
              <div><dt>Unknown location</dt><dd>{formatNumber(data?.coverage?.events_unknown_location)}</dd></div>
              <div><dt>Earliest event</dt><dd>{formatRelativeTime(data?.coverage?.earliest_event_at, "none stored")}</dd></div>
              <div><dt>Last ingestion</dt><dd>{formatRelativeTime(data?.freshness?.latest_ingestion, "no run recorded")}</dd></div>
            </dl>
            <p className="ws-muted ws-small">
              Collection coverage differs by region and language. Absence of events is not evidence of calm.
            </p>
          </Panel>

          <Panel
            title="Anomalies"
            eyebrow="STATISTICAL DEVIATIONS"
            className="ws-overview-anomalies"
            actions={<button type="button" className="ws-button" onClick={() => onNavigate?.("alerts")}>Alert centre</button>}
          >
            {anomalies.error ? (
              <p className="ws-error-text">{anomalies.error?.response?.data?.detail || "Anomaly detection failed."}</p>
            ) : anomaliesList.length === 0 ? (
              <p className="ws-muted ws-small">
                No anomaly cleared the detection threshold (2σ against a 14-day baseline with at least 3 observed and 3
                baseline events). This is a coverage-limited baseline, not a guarantee of normality.
              </p>
            ) : (
              <>
                <ul className="ws-anomaly-list">
                  {anomalyPageData.items.map((anomaly) => (
                    <li key={anomaly.id}>
                      <Badge tone="warn">{anomaly.dimension?.replace(/_/g, " ")}</Badge>
                      <strong>{String(anomaly.key || "").replace(/_/g, " ")}</strong>
                      <span className="ws-muted">
                        {formatNumber(anomaly.observed)} observed vs {formatNumber(anomaly.baseline, 1)} baseline
                        {anomaly.deviation ? ` · ${formatNumber(anomaly.deviation, 1)}σ` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
                <OverviewPagination label="anomalies" page={anomalyPageData} onPageChange={setAnomalyPage} />
              </>
            )}
          </Panel>
        </div>

        <div className="ws-stack ws-overview-right-stack">
          <Panel
            title="Situations"
            eyebrow="DEVELOPING SITUATIONS"
            actions={<button type="button" className="ws-button" onClick={() => onNavigate?.("situations")}>Open situations</button>}
          >
            <p className="ws-muted ws-small">
              Related events — demonstrations, transport disruption, emergency announcements — grouped into
              developing situations, linked rather than merged, each with an explainable status.
            </p>
          </Panel>

          <Panel title="Early warning" eyebrow="TREND ACCELERATION — NOT A FORECAST">
            {earlyWarning.status === "error" ? (
              <p className="ws-muted ws-small">Early-warning trends are unavailable right now.</p>
            ) : earlyWarnings.length === 0 ? (
              <p className="ws-muted ws-small">
                No country-category trend is accelerating enough to flag. This is not proof of calm —
                monitoring coverage differs by region and language.</p>
            ) : (
              <>
                <ul className="ws-stack" aria-label="Early-warning findings">
                  {earlyWarningPageData.items.map((finding) => (
                    <li key={finding.country_code}>
                      <div className="ws-row-actions">
                        <strong>{finding.country_code}</strong>
                        <span className="ws-badge">{finding.risk_band}</span>
                        <span className="ws-muted ws-small">max sev {formatNumber(finding.max_severity, 1)}</span>
                      </div>
                      <span className="ws-muted ws-small">
                        {finding.events} events in {earlyWarning.data.window_days}d
                        {finding.ratio != null
                          ? ` vs ${finding.baseline_events_per_window}/window baseline (${finding.ratio}×)`
                          : " — no baseline history"}
                      </span>
                      {(finding.reasons ?? []).map((reason) => (
                        <span key={reason} className="ws-muted ws-small">{reason}</span>
                      ))}
                    </li>
                  ))}
                </ul>
                <OverviewPagination
                  label="early-warning findings"
                  page={earlyWarningPageData}
                  onPageChange={setEarlyWarningPage}
                />
                <p className="ws-muted ws-small">{earlyWarning.data?.method}</p>
              </>
            )}
          </Panel>

          <Panel title="Evidence search" eyebrow="STORED EVIDENCE ONLY — NO GENERATED ANSWERS">
            <form className="ws-toolbar" onSubmit={runEvidenceSearch}>
              <label className="ws-field ws-field-grow">
                <span>Search stored events</span>
                <input
                  type="text"
                  value={evidenceQuery}
                  onChange={(event) => setEvidenceQuery(event.target.value)}
                  placeholder="e.g. earthquake Sendai"
                />
              </label>
              <button
                type="submit"
                className="ws-button"
                disabled={evidenceQuery.trim().length < 3 || evidenceState === "pending"}
              >
                {evidenceState === "pending" ? "Searching…" : "Search evidence"}
              </button>
            </form>
            {evidenceState === "error" ? (
              <p className="ws-muted ws-small">Evidence search needs a signed-in account and a reachable API.</p>
            ) : evidence?.status === "abstained" ? (
              <p className="ws-muted ws-small">{evidence.reason}</p>
            ) : evidence ? (
              evidenceResults.length > 0 ? (
                <>
              <ul className="ws-compact-list">
                {evidencePageData.items.map((result) => (
                  <li key={result.event_id}>
                    <button
                      type="button"
                      className="ws-link"
                      onClick={() => onSelectEvent?.({ id: result.event_id })}
                    >
                      {result.title}
                    </button>
                    <span className="ws-muted ws-small">
                      {result.citations.length > 0
                        ? `cited by ${[...new Set(result.citations.map((c) => c.publisher).filter(Boolean))].join(", ") || "stored articles"}`
                        : "no stored article citations"}
                    </span>
                  </li>
                ))}
              </ul>
                  <OverviewPagination label="evidence results" page={evidencePageData} onPageChange={setEvidencePage} />
                </>
              ) : (
                <p className="ws-muted ws-small">No matching stored evidence was returned.</p>
              )
            ) : (
              <p className="ws-muted ws-small">
                Retrieves matching stored events with their article citations — and says so when nothing matches.</p>
            )}
          </Panel>

          <Panel title="GeoJSON export" eyebrow="PRECISION TRAVELS WITH THE DATA">
            <div className="ws-row-actions">
              <a className="ws-button" href={geojsonUrl("events", 7)} download>Events (7d)</a>
              <a className="ws-button" href={geojsonUrl("situations", 7)} download>Situations</a>
            </div>
            <p className="ws-muted ws-small">
              Every feature carries its location_precision; a situation polygon is the bounding
              box of its member events, not an affected-area boundary.</p>
          </Panel>

          <Panel
            title="Investigation cases"
            eyebrow="ANALYST WORKSPACES"
            actions={<button type="button" className="ws-button" onClick={() => onNavigate?.("cases")}>Open cases</button>}
          >
            <p className="ws-muted ws-small">
              Your private cases collecting events, situations, entities and claims as live references.
            </p>
          </Panel>

        </div>
      </div>

      <Panel title="Event state" eyebrow="LIFECYCLE" className="ws-overview-state">
        {(data?.event_states || []).length === 0 ? (
          <Empty title="No lifecycle data" />
        ) : (
          <div className="ws-chip-row">
            {data.event_states.map((state) => (
              <Badge key={state.state} tone={STATE_TONES[state.state] || "muted"}>
                {String(state.state || "unknown").replace(/_/g, " ")} · {formatNumber(state.count)}
              </Badge>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
