import useApiResource from "../../../hooks/useApiResource";
import { pointPriorityScore, pointSeverity } from "../../globe/mapPoints.jsx";
import { getCountryRisk } from "../../../services/api.jsx";
import { formatCount, formatNumber, severityColour, severityBand } from "../../../services/format.jsx";
import { formatDateTime } from "../../../services/dateFormat.jsx";
import { Badge, Empty, ErrorState, Loading, Panel, SourceNote } from "../primitives.jsx";

const LEGEND = [
  { label: "Critical ≥ 8.5", value: 9 },
  { label: "High ≥ 6.5", value: 7 },
  { label: "Moderate ≥ 4.5", value: 5 },
  { label: "Low ≥ 2.5", value: 3 },
  { label: "Minimal", value: 1 },
  // severityColour(null) is the neutral grey: unknown is not "minimal".
  { label: "Unassessed — no severity reported", value: null },
];

/**
 * Contextual intelligence panel for the map workspace.
 *
 * Three states, all fed by the same filtered event set as the markers:
 * a selected event (full intelligence from GET /events/{id}), a
 * selected country (geographic context from the country risk API plus
 * the events currently in view), or the global situation. A selected
 * cluster lists its member events. Nothing here invents data: counts
 * come from the fetched rows, country figures from the risk endpoint.
 */
export default function MapIntelPanel({
  mode,
  days,
  // Selected event
  selected,
  detailEvent,
  detailLoading,
  detailError,
  onRetryDetail,
  onBackFromEvent,
  onOpenInvestigation,
  onOpenRelated,
  // Selected cluster
  selectedCluster,
  onCloseCluster,
  onOpenClusterEvent,
  onZoomCluster,
  // Selected country (map-local selection)
  selectedCountry,
  countryEvents,
  shadingRow,
  onBackFromCountry,
  onOpenCountryPage,
  onSelectPoint,
  // Global situation
  visibleItems,
  plottableCount,
  countryPointsCount,
  countryLevel,
  unknownLocationCount,
  topCountries,
  onSelectCountryRow,
  spatial,
  replayActive,
  coverage,
  backendCoverage,
  effectiveShading,
  onShadingCountry,
  scope,
  rowsFetched,
  rowsCap,
  layersOn,
  layersTotal,
  clusterCount,
  legendNote,
  showEmpty,
  majorDefinition,
  layerLoading,
  layerError,
}) {
  const risk = useApiResource(
    () =>
      selectedCountry?.code
        ? getCountryRisk(selectedCountry.code, days)
        : Promise.resolve(null),
    [selectedCountry?.code, days]
  );
  // The hook retains the previous country's payload while the next
  // loads: only render figures that belong to the selected country.
  const countryRiskData =
    risk.data && selectedCountry?.code && risk.data.country_code === selectedCountry.code
      ? risk.data
      : null;

  // Related intelligence for the selected event, from data already on
  // screen: other events in the same country within the current
  // filtered view (backend `relationships` render separately below).
  const selectedCountryCode = selected?.country_code || detailEvent?.country_code;
  const relatedInCountry = selected
    ? visibleItems
        .filter((event) => event.id !== selected.id && event.country_code && event.country_code === selectedCountryCode)
        .sort((a, b) => (pointPriorityScore(b) ?? -1) - (pointPriorityScore(a) ?? -1))
        .slice(0, 4)
    : [];

  // Country-state derivations from the actual in-view events.
  // Missing severity is never coerced to 0 for these counts.
  const countryHighSeverity = countryEvents.filter((event) => {
    const severity = pointSeverity(event);
    return severity !== null && severity >= 6.5;
  }).length;
  const countryUnassessed = countryEvents.filter((event) => pointSeverity(event) === null).length;
  const globalUnassessed = visibleItems.filter((event) => pointSeverity(event) === null).length;
  const countryCategories = (() => {
    const counts = new Map();
    for (const event of countryEvents) {
      const key = event.category || "unclassified";
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  })();
  const countryLocated = countryEvents.filter(
    (event) => event.latitude != null && event.longitude != null
  ).length;

  // Cluster-state derivations: categories + severity distribution of
  // the member events (computed from the members, never assumed).
  const clusterMembers = selectedCluster?.events || [];
  const clusterCategories = (() => {
    const counts = new Map();
    for (const event of clusterMembers) {
      const key = event.category || "unclassified";
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  })();
  const clusterSeverityBands = (() => {
    // Missing severity is unassessed, counted separately - it used to
    // fall into "low" via `?? 0`, presenting unknown as known-mild.
    const bands = { critical: 0, high: 0, moderate: 0, low: 0, minimal: 0, unassessed: 0 };
    for (const event of clusterMembers) {
      const band = severityBand(pointSeverity(event));
      if (!band) bands.unassessed += 1;
      else bands[band.key] += 1;
    }
    return bands;
  })();

  if (mode !== "events") return null;

  return (
    <>
      {selected && (
        <Panel
          title={selected.title || detailEvent?.title || "Selected event"}
          eyebrow={selected.is_country_level ? "COUNTRY-LEVEL · LOCATION NOT REPORTED MORE PRECISELY" : "SELECTED EVENT"}
        >
          <button type="button" className="ws-button" onClick={onBackFromEvent}>
            ← Back to global situation
          </button>
          <dl className="ws-definition-list">
            <div><dt>Category</dt><dd>{detailEvent?.category || selected.category || "unclassified"}</dd></div>
            <div><dt>Location</dt><dd>{detailEvent?.location_text || selected.location_text || selected.country || "Not specified"}</dd></div>
            <div><dt>Location precision</dt><dd>{selected.is_country_level ? "country (dot is a display anchor, not the incident site)" : detailEvent?.location_precision || selected.location_precision || "reported"}</dd></div>
            <div><dt>Coordinates</dt><dd>{selected.is_country_level ? "Not reported" : `${formatNumber(selected.latitude, 3)}°, ${formatNumber(selected.longitude, 3)}°`}</dd></div>
            <div><dt>Severity</dt><dd>{(detailEvent?.severity ?? selected.severity) != null ? `${formatNumber(detailEvent?.severity ?? selected.severity, 1)} / 10` : "not assessed"}</dd></div>
            <div><dt>Importance</dt><dd>{(detailEvent?.importance ?? selected.importance) != null ? `${formatNumber(detailEvent?.importance ?? selected.importance, 1)} / 10` : "not scored"}</dd></div>
            <div><dt>Priority (ranking)</dt><dd>{(detailEvent?.priority_score ?? selected.priority_score) != null ? formatNumber(detailEvent?.priority_score ?? selected.priority_score, 1) : "—"}</dd></div>
            <div><dt>Confidence</dt><dd>{(detailEvent?.confidence ?? selected.confidence) != null ? formatNumber(detailEvent?.confidence ?? selected.confidence, 2) : "—"}{detailEvent?.confidence_explanation ? ` — ${detailEvent.confidence_explanation}` : ""}</dd></div>
            <div><dt>Occurred</dt><dd>{formatDateTime(detailEvent?.occurred_at || selected.occurred_at)}</dd></div>
            <div><dt>First observed</dt><dd>{formatDateTime(detailEvent?.first_seen_at || selected.first_seen_at)}</dd></div>
            <div><dt>Last update</dt><dd>{formatDateTime(detailEvent?.updated_at || selected.updated_at || selected.last_seen_at)}</dd></div>
            <div><dt>Reporting</dt><dd>{detailEvent ? `${formatCount(detailEvent.sources?.length ?? 0, "article")} · ${formatCount(detailEvent.independent_source_count ?? 0, "independent source")} · ${formatCount(detailEvent.syndicated_source_count ?? 0, "syndicated copy", "syndicated copies")}` : "loading…"}</dd></div>
          </dl>
          {/* Until detail for THIS event arrives, show loading - never
              the previous event's summary under a new title. */}
          {(detailLoading || !detailEvent) && !detailError && <Loading label="Loading event intelligence…" />}
          {detailError && <ErrorState error={detailError} onRetry={onRetryDetail} title="Event detail unavailable" />}
          {detailEvent?.summary && <p className="ws-small">{detailEvent.summary}</p>}
          {detailEvent?.ai_assessment && (
            <p className="ws-small"><strong>AI assessment</strong> ({detailEvent.ai_model || "model"}): {detailEvent.ai_assessment}</p>
          )}
          {(detailEvent?.timeline || []).length > 0 && (
            <>
              <h3 className="ws-panel-subtitle">Timeline</h3>
              <ol className="ws-timeline">
                {detailEvent.timeline.slice(0, 6).map((entry, index) => (
                  <li key={`${entry.occurred_at}-${index}`}>
                    <span className="ws-timeline-time">{formatDateTime(entry.occurred_at)}</span>
                    <span className="ws-timeline-body">
                      <strong>{String(entry.change_type || "update").replace(/_/g, " ")}</strong>
                      {entry.description ? ` — ${entry.description}` : ""}
                    </span>
                  </li>
                ))}
              </ol>
            </>
          )}
          {(detailEvent?.sources || []).length > 0 && (
            <>
              <h3 className="ws-panel-subtitle">Sources</h3>
              <ul className="ws-source-list">
                {detailEvent.sources.slice(0, 5).map((source) => (
                  <li key={source.id || source.url} className="ws-source-item">
                    <a href={source.url} target="_blank" rel="noreferrer">{source.title || source.url}</a>
                    <span className="ws-muted ws-small">
                      {source.publisher || source.publisher_domain || "publisher unknown"} · {source.reporting_type || (source.is_independent ? "independent" : "syndicated")} · {formatDateTime(source.published_at)}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="ws-muted ws-small">Independent reporting is counted separately from syndicated copies; duplicates never count as verification.</p>
            </>
          )}
          {detailEvent && (detailEvent.sources?.length ?? 0) === 0 && (
            /* Detail has arrived, so this is a confirmed state rather
               than a loading artefact: distinguish "no sources were
               recorded" from "the record carries no source list". */
            <p className="ws-muted ws-small">
              {Array.isArray(detailEvent.sources)
                ? "No source articles are recorded for this event yet."
                : "The source list was not included in this event record."}
            </p>
          )}
          {(detailEvent?.relationships || []).length > 0 && (
            <>
              <h3 className="ws-panel-subtitle">Related events</h3>
              <ul className="ws-compact-list">
                {detailEvent.relationships.slice(0, 5).map((rel) => (
                  <li key={rel.event_id}>
                    <button type="button" className="ws-link" onClick={() => onOpenRelated?.(rel.event_id)}>
                      {rel.title}
                    </button>
                    <span className="ws-muted">
                      {(rel.relationship || "related").replace(/_/g, " ")} · sev {formatNumber(rel.severity, 1)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {relatedInCountry.length > 0 && (
            <>
              <h3 className="ws-panel-subtitle">Other events in {selected.country || selectedCountryCode} (this view)</h3>
              <ul className="ws-compact-list">
                {relatedInCountry.map((event) => (
                  <li key={event.id}>
                    <button type="button" className="ws-link" onClick={() => onSelectPoint?.(event)}>
                      {event.title}
                    </button>
                    <span className="ws-muted">sev {formatNumber(event.severity, 1)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <button
            type="button"
            className="ws-button ws-button-primary"
            onClick={() => onOpenInvestigation?.(selected)}
          >
            Open full investigation →
          </button>
        </Panel>
      )}

      {!selected && selectedCluster && (
        <Panel title="Clustered events" eyebrow="NEARBY PINS GROUPED">
          <p className="ws-muted ws-small">
            These {formatCount(selectedCluster.cluster_count, "event")} were reported close
            together; the marker sits at the average of their reported locations, which is
            not itself an event location.
          </p>
          <dl className="ws-definition-list">
            <div><dt>Severity mix</dt><dd>{clusterSeverityBands.critical} critical · {clusterSeverityBands.high} high · {clusterSeverityBands.moderate} moderate · {clusterSeverityBands.low} low · {clusterSeverityBands.minimal} minimal · {clusterSeverityBands.unassessed} unassessed</dd></div>
            {clusterCategories.length > 0 && (
              <div><dt>Categories</dt><dd>{clusterCategories.map(([name, count]) => `${name.replace(/_/g, " ")} (${count})`).join(" · ")}</dd></div>
            )}
          </dl>
          <button type="button" className="ws-button" onClick={() => onZoomCluster?.(selectedCluster)}>
            Zoom to cluster
          </button>
          <ul className="ws-compact-list">
            {(selectedCluster.events || []).map((event) => (
              <li key={event.id}>
                <button type="button" className="ws-link" onClick={() => onOpenClusterEvent?.(event)}>
                  {event.title}
                </button>
                <span className="ws-muted">{event.country || event.country_code || ""}</span>
              </li>
            ))}
          </ul>
          <button type="button" className="ws-button" onClick={onCloseCluster}>
            Close cluster
          </button>
        </Panel>
      )}

      {!selected && !selectedCluster && selectedCountry && (
        <Panel title={selectedCountry.name || selectedCountry.code} eyebrow={`SELECTED AREA · ${selectedCountry.code}`}>
          <button type="button" className="ws-button" onClick={onBackFromCountry}>
            ← Back to global situation
          </button>
          <dl className="ws-definition-list">
            <div><dt>Events in view</dt><dd>{formatNumber(countryEvents.length)} in the current filtered window</dd></div>
            <div><dt>High severity (≥ 6.5)</dt><dd>{formatNumber(countryHighSeverity)} in view</dd></div>
            <div><dt>Unassessed severity</dt><dd>{formatNumber(countryUnassessed)} in view — no severity reported, not counted as low</dd></div>
            <div><dt>Located precisely</dt><dd>{formatNumber(countryLocated)} of {formatNumber(countryEvents.length)} have reported coordinates; the rest are country-level</dd></div>
            {countryCategories.length > 0 && (
              <div><dt>Main categories</dt><dd>{countryCategories.map(([name, count]) => `${name.replace(/_/g, " ")} (${count})`).join(" · ")}</dd></div>
            )}
            {shadingRow?.max_severity != null && (
              <div><dt>Highest severity</dt><dd>{formatNumber(shadingRow.max_severity, 1)} / 10</dd></div>
            )}
            {countryRiskData && (
              <>
                <div><dt>Stored events · {countryRiskData.period_days ?? days}d</dt><dd>{formatNumber(countryRiskData.total_events)}</dd></div>
                <div><dt>Articles</dt><dd>{formatNumber(countryRiskData.articles)}</dd></div>
                <div><dt>Publishers</dt><dd>{formatNumber(countryRiskData.publishers)}</dd></div>
                <div><dt>Events · 24h / 7d</dt><dd>{formatNumber(countryRiskData.movement?.events_24h)} / {formatNumber(countryRiskData.movement?.events_7d)}</dd></div>
              </>
            )}
          </dl>
          {selectedCountry && !countryRiskData && !risk.error && <Loading label="Loading country intelligence…" />}
          {risk.error && <ErrorState error={risk.error} onRetry={risk.reload} title="Country intelligence unavailable" />}
          <p className="ws-muted ws-small">
            Country-level events are summarised for the whole country; their dots sit at a
            display anchor and are not incident locations.
          </p>
          {countryEvents.length > 0 && (
            <>
              <h3 className="ws-panel-subtitle">Events in this country</h3>
              <ul className="ws-compact-list">
                {countryEvents.slice(0, 8).map((event) => (
                  <li key={event.id}>
                    <button type="button" className="ws-link" onClick={() => onSelectPoint?.(event)}>
                      {event.title}
                    </button>
                    <span className="ws-muted">sev {formatNumber(event.severity, 1)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <button
            type="button"
            className="ws-button ws-button-primary"
            onClick={() => onOpenCountryPage?.(selectedCountry)}
          >
            Open country intelligence →
          </button>
        </Panel>
      )}

      {!selected && !selectedCluster && !selectedCountry && (
        <>
          <Panel title="Global situation" eyebrow="CURRENT FILTERED VIEW">
            <dl className="ws-definition-list">
              <div><dt>Events</dt><dd>{formatNumber(visibleItems.length)} in window · {formatNumber(plottableCount)} pins · {formatNumber(countryPointsCount)} country dots</dd></div>
              <div><dt>With usable locations</dt><dd>{formatNumber(plottableCount + countryPointsCount)} of {formatNumber(visibleItems.length)} (pins at reported coordinates, country dots at display anchors)</dd></div>
              <div><dt>High severity (≥ 6.5)</dt><dd>{formatNumber(visibleItems.filter((event) => { const severity = pointSeverity(event); return severity !== null && severity >= 6.5; }).length)}</dd></div>
              <div><dt>Unassessed severity</dt><dd>{formatNumber(globalUnassessed)} — no severity reported (neutral markers, not low severity)</dd></div>
              <div><dt>Active countries</dt><dd>{formatNumber(topCountries.length)}</dd></div>
              <div><dt>Unlocated</dt><dd>{formatNumber(unknownLocationCount)} reported without a usable location (lists only, never plotted)</dd></div>
              <div><dt>Window</dt><dd>Last {days} day{days === 1 ? "" : "s"}{replayActive ? " · replaying" : ""}</dd></div>
            </dl>
            <h3 className="ws-panel-subtitle">Most active countries</h3>
            {topCountries.length === 0 ? (
              <p className="ws-muted ws-small">No located events in this view.</p>
            ) : (
              <ul className="ws-rank-list">
                {topCountries.slice(0, 6).map((row) => (
                  <li key={row.code}>
                    <button type="button" className="ws-rank-link" onClick={() => onSelectCountryRow?.(row)}>
                      {row.name}
                    </button>
                    <span>{formatNumber(row.events)} events · max sev {formatNumber(row.max_severity, 1)}</span>
                  </li>
                ))}
              </ul>
            )}
            <h3 className="ws-panel-subtitle">Latest significant events</h3>
            <ul className="ws-rank-list">
              {[...visibleItems]
                .sort((a, b) => (pointPriorityScore(b) ?? -1) - (pointPriorityScore(a) ?? -1))
                .slice(0, 5)
                .map((event) => (
                  <li key={event.id}>
                    <button type="button" className="ws-rank-link" onClick={() => onSelectPoint?.(event)}>
                      {event.title}
                    </button>
                    <span className="ws-muted ws-small">{event.country || event.location_text || "—"} · sev {formatNumber(event.severity, 1)}</span>
                  </li>
                ))}
            </ul>
          </Panel>

          <Panel title="Spatial convergence" eyebrow="24-HOUR GEOGRAPHIC CELLS">
            {spatial.error ? <ErrorState error={spatial.error} onRetry={spatial.reload} /> : (spatial.data?.items || []).length === 0 ? (
              <p className="ws-muted ws-small">No 1° cell currently contains three distinct event types. This measures co-location in collected reporting.</p>
            ) : (
              <ul className="ws-rank-list">
                {spatial.data.items.slice(0, 8).map((item) => (
                  <li key={`${item.cell.latitude_bin}:${item.cell.longitude_bin}`}>
                    <span>{item.nearest_country?.name || "Nearest known region"} · {item.distinct_event_types} types · {item.event_count} events</span>
                    <Badge tone={item.severity === "critical" ? "danger" : "warn"}>{item.severity} · {item.score}</Badge>
                    <small className="ws-muted">{item.event_types.join(", ")} · cell {item.cell.latitude_bin}°, {item.cell.longitude_bin}°</small>
                  </li>
                ))}
              </ul>
            )}
            <SourceNote>Cells use 1° bins over the last 24 hours. Categories are event types; nearest-country labels are approximate centers, not exact borders.</SourceNote>
          </Panel>

          <Panel title="Legend" eyebrow="SEVERITY BANDS">
            <ul className="ws-legend">
              {LEGEND.map((entry) => (
                <li key={entry.label}>
                  <i style={{ background: severityColour(entry.value) }} aria-hidden="true" />
                  {entry.label}
                </li>
              ))}
            </ul>
            <SourceNote>{legendNote || "Location precision is reported per event."}</SourceNote>
          </Panel>

          <Panel title="Honest coverage" eyebrow="WHAT THIS MAP IS NOT SHOWING">
            <dl className="ws-facts">
              <div><dt>Plotted pins</dt><dd>{formatNumber(plottableCount)}</dd></div>
              <div><dt>Pin clusters</dt><dd>{formatNumber(clusterCount)}</dd></div>
              <div><dt>Layers on</dt><dd>{layersOn}/{layersTotal}</dd></div>
              <div><dt>Country-level dots</dt><dd>{formatNumber(countryPointsCount)}</dd></div>
              <div><dt>Country-level events</dt><dd>{formatNumber(countryLevel.length)}</dd></div>
              <div><dt>Unknown location</dt><dd>{formatNumber(unknownLocationCount)}</dd></div>
              <div><dt>Scope</dt><dd>{scope === "major" ? `major events · last ${days}d` : `all events · last ${days}d`}</dd></div>
              <div><dt>Rows fetched</dt><dd>{formatNumber(rowsFetched)} (cap {rowsCap})</dd></div>
            </dl>
            {backendCoverage && (
              <p className="ws-muted ws-small">
                In this window the backend holds {formatCount(backendCoverage.plotted_with_coordinates, "event")} with
                coordinates, {formatCount(backendCoverage.country_level_only, "event")} at country level and{" "}
                {formatCount(backendCoverage.no_location, "event")} with no location at all.
              </p>
            )}
          </Panel>

          {effectiveShading.length > 0 && (
            <Panel title="Country shading" eyebrow="COUNTRY-LEVEL EVENTS">
              {replayActive && (
                <p className="ws-muted ws-small">Counts at the replay point in time.</p>
              )}
              <ul className="ws-rank-list">
                {effectiveShading
                  .slice()
                  .sort((a, b) => (b.max_severity || 0) - (a.max_severity || 0))
                  .slice(0, 12)
                  .map((country) => (
                    <li key={country.country_code}>
                      <button
                        type="button"
                        className="ws-link"
                        onClick={() => onShadingCountry?.({ code: country.country_code, name: country.country })}
                      >
                        {country.country || country.country_code}
                      </button>
                      <span className="ws-muted">{formatCount(country.events, "event")}</span>
                      {country.max_severity != null && (
                        <Badge colour={severityColour(country.max_severity)}>
                          {severityBand(country.max_severity)?.label || formatNumber(country.max_severity, 1)}
                        </Badge>
                      )}
                    </li>
                  ))}
              </ul>
            </Panel>
          )}

          {countryLevel.length > 0 && (
            <Panel title="Unpinned events" eyebrow="COUNTRY PRECISION ONLY">
              <ul className="ws-compact-list">
                {countryLevel.slice(0, 10).map((event) => (
                  <li key={event.id}>
                    <button type="button" className="ws-link" onClick={() => onSelectPoint?.(event)}>
                      {event.title}
                    </button>
                    <span className="ws-muted">{event.country || event.country_code}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          {showEmpty && (
            <Empty title="Nothing to plot in this window">
              {scope === "major"
                ? `No major events (${majorDefinition || "severity ≥ 6.5 or importance ≥ 8"}) were stored in the last ${days} days matching these filters. Switch to All events or widen the window.`
                : "No stored events match these filters. The map shows only collected reporting."}
            </Empty>
          )}
        </>
      )}
    </>
  );
}
