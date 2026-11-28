import { useState } from "react";

import useApiResource from "../../../hooks/useApiResource";
import { pointPriorityScore, pointSeverity } from "../../globe/mapPoints.jsx";
import { Icon } from "../../shell/icons.jsx";
import { getCountryRisk } from "../../../services/api.jsx";
import { formatCount, formatNumber, severityColour, severityBand } from "../../../services/format.jsx";
import { formatDateTime } from "../../../services/dateFormat.jsx";
import { Badge, Empty, ErrorState, Loading, Panel, SourceNote } from "../primitives.jsx";
import { ConfidenceExplanation } from "../EventInvestigation.jsx";

const LEGEND = [
  { label: "Critical ≥ 8.5", value: 9 },
  { label: "High ≥ 6.5", value: 7 },
  { label: "Moderate ≥ 4.5", value: 5 },
  { label: "Low ≥ 2.5", value: 3 },
  { label: "Minimal", value: 1 },
  // severityColour(null) is the neutral grey: unknown is not "minimal".
  { label: "Unassessed — no severity reported", value: null },
];

const BAND_SEGMENTS = [
  { key: "critical", sample: 9 },
  { key: "high", sample: 7 },
  { key: "moderate", sample: 5 },
  { key: "low", sample: 3 },
  { key: "minimal", sample: 1 },
  { key: "unassessed", sample: null },
];

/** Image that removes itself if the remote file cannot load. */
function SafeImage({ src, alt, className }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return null;
  return (
    <img
      src={src}
      alt={alt}
      className={className}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}

/** One score as a compact card: icon, label, value, proportional meter. */
function MetricCard({ icon, label, value, fraction, colour }) {
  return (
    <div className="ws-metric-card">
      <span className="ws-metric-label">
        <Icon name={icon} size={13} /> {label}
      </span>
      <strong className="ws-metric-value">{value}</strong>
      {fraction != null && (
        <span className="ws-metric-meter" aria-hidden="true">
          <span
            style={{
              width: `${Math.max(0, Math.min(100, Math.round(fraction * 100)))}%`,
              background: colour || "var(--cyan)",
            }}
          />
        </span>
      )}
    </div>
  );
}

/** Icon-led fact row used across all four panel states. */
function InfoRow({ icon, label, children }) {
  return (
    <div className="ws-info-row">
      <span className="ws-info-label">
        <Icon name={icon} size={14} /> {label}
      </span>
      <span className="ws-info-value">{children}</span>
    </div>
  );
}

function SectionTitle({ icon, children }) {
  return (
    <h3 className="ws-panel-subtitle ws-subtitle-icon">
      <Icon name={icon} size={14} /> {children}
    </h3>
  );
}

const prettyCategory = (value) => String(value || "unclassified").replace(/_/g, " ");

/**
 * Contextual intelligence panel for the map workspace.
 *
 * Four states, all fed by the same filtered event set as the markers:
 * a selected event (full intelligence from GET /events/{id}, including
 * source articles and their images), a selected cluster, a selected
 * country (geographic context from the country risk API plus the
 * events currently in view), or the global situation. Nothing here
 * invents data: counts come from the fetched rows, country figures
 * from the risk endpoint, images from the articles themselves.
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

  // Selected-event scores: detail wins over the map row, per field,
  // never across fields.
  const evSeverity = detailEvent?.severity ?? selected?.severity ?? null;
  const evImportance = detailEvent?.importance ?? selected?.importance ?? null;
  const evPriority = detailEvent?.priority_score ?? selected?.priority_score ?? null;
  const evConfidence = detailEvent?.confidence ?? selected?.confidence ?? null;
  const evBand = severityBand(evSeverity);
  const heroImage =
    detailEvent?.image_url ||
    (detailEvent?.sources || []).find((source) => source.image_url)?.image_url ||
    null;

  return (
    <>
      {selected && (
        <Panel
          title={selected.title || detailEvent?.title || "Selected event"}
          eyebrow={selected.is_country_level ? "COUNTRY-LEVEL · LOCATION NOT REPORTED MORE PRECISELY" : "SELECTED EVENT"}
        >
          <button type="button" className="ws-button ws-back-button" onClick={onBackFromEvent}>
            <Icon name="chevronLeft" size={14} /> Back to global situation
          </button>

          <div className="ws-intel-badges">
            <Badge colour={severityColour(evSeverity)}>
              {evBand ? `${evBand.label} severity` : "Severity not assessed"}
            </Badge>
            <Badge>{prettyCategory(detailEvent?.category || selected.category)}</Badge>
            {(detailEvent?.country || selected.country) && (
              <Badge>
                <Icon name="countries" size={12} /> {detailEvent?.country || selected.country}
              </Badge>
            )}
          </div>

          {detailEvent && heroImage && (
            <figure className="ws-intel-hero">
              <SafeImage src={heroImage} alt={selected.title || detailEvent.title || "Event image"} className="ws-intel-hero-img" />
              <figcaption>Image from the reporting on this event</figcaption>
            </figure>
          )}

          <div className="ws-metric-grid">
            <MetricCard
              icon="gauge"
              label="Severity"
              value={evSeverity != null ? `${formatNumber(evSeverity, 1)} / 10` : "not assessed"}
              fraction={evSeverity != null ? evSeverity / 10 : null}
              colour={severityColour(evSeverity)}
            />
            <MetricCard
              icon="trending"
              label="Importance"
              value={evImportance != null ? `${formatNumber(evImportance, 1)} / 10` : "not scored"}
              fraction={evImportance != null ? evImportance / 10 : null}
              colour="var(--cyan)"
            />
            <MetricCard
              icon="flag"
              label="Priority (ranking)"
              value={evPriority != null ? formatNumber(evPriority, 1) : "—"}
              fraction={evPriority != null ? evPriority / 10 : null}
              colour="#f5a623"
            />
            <MetricCard
              icon="shield"
              label="Confidence"
              value={evConfidence != null ? formatNumber(evConfidence, 2) : "—"}
              fraction={evConfidence != null ? evConfidence : null}
              colour="#57e0ae"
            />
          </div>
          {/* The backend stores confidence_explanation as a structured
              object ({summary, corroboration_level, …}) and serializes
              it back to that object - rendering it directly crashes
              React ("Objects are not valid as a React child"). Use the
              same safe renderer as the investigation page. */}
          {detailEvent?.confidence_explanation && (
            <div className="ws-confidence-note">
              <ConfidenceExplanation explanation={detailEvent.confidence_explanation} />
            </div>
          )}

          <div className="ws-info-list">
            <InfoRow icon="pin" label="Location">
              {detailEvent?.location_text || selected.location_text || selected.country || "Not specified"}
              <span className="ws-info-sub">
                {selected.is_country_level
                  ? "country precision — the dot is a display anchor, not the incident site"
                  : `${detailEvent?.location_precision || selected.location_precision || "reported"} precision${
                      selected.latitude != null && selected.longitude != null && !selected.is_country_level
                        ? ` · ${formatNumber(selected.latitude, 3)}°, ${formatNumber(selected.longitude, 3)}°`
                        : ""
                    }`}
              </span>
            </InfoRow>
            <InfoRow icon="calendar" label="Occurred">
              {formatDateTime(detailEvent?.occurred_at || selected.occurred_at)}
            </InfoRow>
            <InfoRow icon="eye" label="First observed">
              {formatDateTime(detailEvent?.first_seen_at || selected.first_seen_at)}
            </InfoRow>
            <InfoRow icon="clock" label="Last update">
              {formatDateTime(detailEvent?.updated_at || selected.updated_at || selected.last_seen_at)}
            </InfoRow>
            <InfoRow icon="newspaper" label="Reporting">
              {detailEvent
                ? `${formatCount(detailEvent.sources?.length ?? 0, "article")} · ${formatCount(detailEvent.independent_source_count ?? 0, "independent source")} · ${formatCount(detailEvent.syndicated_source_count ?? 0, "syndicated copy", "syndicated copies")}`
                : "loading…"}
            </InfoRow>
          </div>

          {/* Until detail for THIS event arrives, show loading - never
              the previous event's summary under a new title. */}
          {(detailLoading || !detailEvent) && !detailError && <Loading label="Loading event intelligence…" />}
          {detailError && <ErrorState error={detailError} onRetry={onRetryDetail} title="Event detail unavailable" />}

          {/* summary/ai_assessment are stored as plain text, but guard
              on type anyway: one non-string payload must never crash
              the panel (see the confidence_explanation fix above). */}
          {typeof detailEvent?.summary === "string" && detailEvent.summary && (
            <>
              <SectionTitle icon="reports">Summary</SectionTitle>
              <p className="ws-small">{detailEvent.summary}</p>
            </>
          )}
          {typeof detailEvent?.ai_assessment === "string" && detailEvent.ai_assessment && (
            <>
              <SectionTitle icon="assistant">AI assessment</SectionTitle>
              <p className="ws-small">
                {detailEvent.ai_assessment} <span className="ws-muted">({detailEvent.ai_model || "model"})</span>
              </p>
            </>
          )}

          {(detailEvent?.timeline || []).length > 0 && (
            <>
              <SectionTitle icon="clock">Timeline</SectionTitle>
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
              <SectionTitle icon="newspaper">Sources ({detailEvent.sources.length})</SectionTitle>
              <ul className="ws-source-cards">
                {detailEvent.sources.slice(0, 5).map((source) => (
                  <li key={source.id || source.url} className="ws-source-card">
                    <SafeImage src={source.image_url} alt="" className="ws-source-thumb" />
                    <div className="ws-source-main">
                      <a href={source.url} target="_blank" rel="noreferrer">
                        {source.title || source.url} <Icon name="external" size={12} />
                      </a>
                      <span className="ws-muted ws-small">
                        {source.publisher || source.publisher_domain || "publisher unknown"} ·{" "}
                        {source.reporting_type || (source.is_independent ? "independent" : "syndicated")} ·{" "}
                        {formatDateTime(source.published_at)}
                      </span>
                      {(source.source_tier || source.state_affiliated) && (
                        <span className="ws-source-tags">
                          {source.source_tier && <Badge>{String(source.source_tier).replace(/_/g, " ")}</Badge>}
                          {source.state_affiliated ? <Badge tone="warn">state affiliated</Badge> : null}
                        </span>
                      )}
                    </div>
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

          {(detailEvent?.entities || []).length > 0 && (
            <>
              <SectionTitle icon="entities">Entities mentioned</SectionTitle>
              <ul className="ws-chip-row">
                {detailEvent.entities.slice(0, 8).map((entity) => (
                  <li key={entity.id} className="ws-entity-chip">
                    {entity.name}
                    {entity.entity_type && <span>{String(entity.entity_type).replace(/_/g, " ")}</span>}
                  </li>
                ))}
              </ul>
            </>
          )}

          {(detailEvent?.relationships || []).length > 0 && (
            <>
              <SectionTitle icon="events">Related events</SectionTitle>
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
              <SectionTitle icon="pin">Other events in {selected.country || selectedCountryCode} (this view)</SectionTitle>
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
            Open full investigation <Icon name="external" size={14} />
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
          <div
            className="ws-band-bar"
            role="img"
            aria-label={`Severity mix: ${clusterSeverityBands.critical} critical, ${clusterSeverityBands.high} high, ${clusterSeverityBands.moderate} moderate, ${clusterSeverityBands.low} low, ${clusterSeverityBands.minimal} minimal, ${clusterSeverityBands.unassessed} unassessed`}
          >
            {BAND_SEGMENTS.map((segment) =>
              clusterSeverityBands[segment.key] > 0 && clusterMembers.length > 0 ? (
                <span
                  key={segment.key}
                  style={{
                    width: `${(clusterSeverityBands[segment.key] / clusterMembers.length) * 100}%`,
                    background: severityColour(segment.sample),
                  }}
                />
              ) : null
            )}
          </div>
          <div className="ws-info-list">
            <InfoRow icon="gauge" label="Severity mix">
              {clusterSeverityBands.critical} critical · {clusterSeverityBands.high} high · {clusterSeverityBands.moderate} moderate · {clusterSeverityBands.low} low · {clusterSeverityBands.minimal} minimal · {clusterSeverityBands.unassessed} unassessed
            </InfoRow>
            {clusterCategories.length > 0 && (
              <InfoRow icon="layers" label="Categories">
                {clusterCategories.map(([name, count]) => `${prettyCategory(name)} (${count})`).join(" · ")}
              </InfoRow>
            )}
          </div>
          <button type="button" className="ws-button" onClick={() => onZoomCluster?.(selectedCluster)}>
            <Icon name="crosshair" size={14} /> Zoom to cluster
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
          <button type="button" className="ws-button ws-back-button" onClick={onBackFromCountry}>
            <Icon name="chevronLeft" size={14} /> Back to global situation
          </button>
          <div className="ws-info-list">
            <InfoRow icon="events" label="Events in view">
              {formatNumber(countryEvents.length)} in the current filtered window
            </InfoRow>
            <InfoRow icon="gauge" label="High severity (≥ 6.5)">
              {formatNumber(countryHighSeverity)} in view
            </InfoRow>
            <InfoRow icon="eye" label="Unassessed severity">
              {formatNumber(countryUnassessed)} in view — no severity reported, not counted as low
            </InfoRow>
            <InfoRow icon="pin" label="Located precisely">
              {formatNumber(countryLocated)} of {formatNumber(countryEvents.length)} have reported coordinates; the rest are country-level
            </InfoRow>
            {countryCategories.length > 0 && (
              <InfoRow icon="layers" label="Main categories">
                {countryCategories.map(([name, count]) => `${prettyCategory(name)} (${count})`).join(" · ")}
              </InfoRow>
            )}
            {shadingRow?.max_severity != null && (
              <InfoRow icon="gauge" label="Highest severity">
                {formatNumber(shadingRow.max_severity, 1)} / 10
              </InfoRow>
            )}
            {countryRiskData && (
              <>
                <InfoRow icon="historical" label={`Stored events · ${countryRiskData.period_days ?? days}d`}>
                  {formatNumber(countryRiskData.total_events)}
                </InfoRow>
                <InfoRow icon="newspaper" label="Articles">
                  {formatNumber(countryRiskData.articles)}
                </InfoRow>
                <InfoRow icon="providers" label="Publishers">
                  {formatNumber(countryRiskData.publishers)}
                </InfoRow>
                <InfoRow icon="trending" label="Events · 24h / 7d">
                  {formatNumber(countryRiskData.movement?.events_24h)} / {formatNumber(countryRiskData.movement?.events_7d)}
                </InfoRow>
              </>
            )}
          </div>
          {selectedCountry && !countryRiskData && !risk.error && <Loading label="Loading country intelligence…" />}
          {risk.error && <ErrorState error={risk.error} onRetry={risk.reload} title="Country intelligence unavailable" />}
          <p className="ws-muted ws-small">
            Country-level events are summarised for the whole country; their dots sit at a
            display anchor and are not incident locations.
          </p>
          {countryEvents.length > 0 && (
            <>
              <SectionTitle icon="pin">Events in this country</SectionTitle>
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
            Open country intelligence <Icon name="external" size={14} />
          </button>
        </Panel>
      )}

      {!selected && !selectedCluster && !selectedCountry && (
        <>
          <Panel title="Global situation" eyebrow="CURRENT FILTERED VIEW">
            <div className="ws-metric-grid">
              <MetricCard
                icon="events"
                label="Events"
                value={`${formatNumber(visibleItems.length)} in window`}
                fraction={null}
                colour="var(--cyan)"
              />
              <MetricCard
                icon="gauge"
                label="High severity (≥ 6.5)"
                value={formatNumber(visibleItems.filter((event) => { const severity = pointSeverity(event); return severity !== null && severity >= 6.5; }).length)}
                fraction={null}
                colour={severityColour(7)}
              />
              <MetricCard
                icon="pin"
                label="With usable locations"
                value={`${formatNumber(plottableCount + countryPointsCount)} / ${formatNumber(visibleItems.length)}`}
                fraction={visibleItems.length ? (plottableCount + countryPointsCount) / visibleItems.length : null}
                colour="#57e0ae"
              />
              <MetricCard
                icon="countries"
                label="Active countries"
                value={formatNumber(topCountries.length)}
                fraction={null}
                colour="var(--cyan)"
              />
            </div>
            <div className="ws-info-list">
              <InfoRow icon="events" label="Placement">
                {formatNumber(plottableCount)} exact pins · {formatNumber(countryPointsCount)} country-level dots (display anchors)
              </InfoRow>
              <InfoRow icon="eye" label="Unassessed severity">
                {formatNumber(globalUnassessed)} — no severity reported (neutral markers, not low severity)
              </InfoRow>
              <InfoRow icon="eye" label="Unlocated">
                {formatNumber(unknownLocationCount)} reported without a usable location (lists only, never plotted)
              </InfoRow>
              <InfoRow icon="calendar" label="Window">
                Last {days} day{days === 1 ? "" : "s"}
              </InfoRow>
            </div>
            <SectionTitle icon="countries">Most active countries</SectionTitle>
            {topCountries.length === 0 ? (
              <p className="ws-muted ws-small">No located events in this view.</p>
            ) : (
              <ul className="ws-rank-list">
                {topCountries.slice(0, 6).map((row) => (
                  <li key={row.code}>
                    <span className="ws-sev-dot" style={{ background: severityColour(row.max_severity) }} aria-hidden="true" />
                    <button type="button" className="ws-rank-link" onClick={() => onSelectCountryRow?.(row)}>
                      {row.name}
                    </button>
                    <span>{formatNumber(row.events)} events · max sev {formatNumber(row.max_severity, 1)}</span>
                  </li>
                ))}
              </ul>
            )}
            <SectionTitle icon="trending">Latest significant events</SectionTitle>
            <ul className="ws-rank-list">
              {[...visibleItems]
                .sort((a, b) => (pointPriorityScore(b) ?? -1) - (pointPriorityScore(a) ?? -1))
                .slice(0, 5)
                .map((event) => (
                  <li key={event.id}>
                    <span className="ws-sev-dot" style={{ background: severityColour(pointSeverity(event)) }} aria-hidden="true" />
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
