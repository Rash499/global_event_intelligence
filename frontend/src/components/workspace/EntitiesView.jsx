import { useState } from "react";

import {
  getEntities,
  getEntity,
  getEntityGraph,
  updateRelationshipVerification,
} from "../../services/api.jsx";
import { formatDateTime } from "../../services/dateFormat.jsx";
import { formatCount, formatNumber, severityColour } from "../../services/format.jsx";
import useApiResource from "../../hooks/useApiResource";
import AnalyseTabs from "./AnalyseTabs.jsx";
import { HBars } from "./HBars.jsx";
import { Badge, DataTable, Empty, ErrorState, Loading, Panel, SourceNote } from "./primitives.jsx";

const TYPES = ["", "country", "organization", "person", "location", "event", "other"];

/**
 * Entity intelligence.
 *
 * Entities are extracted from collected reporting, so mention counts reflect
 * coverage, not importance. Relationships are shown with the confidence the
 * extractor recorded.
 */
export default function EntitiesView({ initialSelection, onSelectEvent, onNavigate }) {
  const [type, setType] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(initialSelection?.entity ?? null);

  const list = useApiResource(() => getEntities({ entity_type: type || undefined, q: query || undefined, limit: 100 }), [type, query]);
  const detail = useApiResource(() => getEntity(selected), [selected], { enabled: Boolean(selected) });
  const graph = useApiResource(() => getEntityGraph(selected), [selected], { enabled: Boolean(selected) });

  return (
    <div className="ws-view ws-entities">
      <header className="ws-view-head">
        <div className="ws-title-block">
          <p className="eyebrow">ENTITY INTELLIGENCE</p>
          <h1>Actors & entities</h1>
          <p className="ws-subtitle">
            Extracted from collected reporting with the source text. Mention counts measure coverage, not importance.
          </p>
        </div>
      </header>

      <AnalyseTabs active="entities" onNavigate={onNavigate} />

      <div className="ws-grid-main-aside">
        <Panel
          title="Entities"
          eyebrow={formatCount(list.data?.count ?? 0, "entity", "entities")}
        >
          <div className="ws-toolbar">
            <label className="ws-field ws-field-grow">
              <span>Search</span>
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search an actor or organisation — e.g. “Dock Workers Union”" />
            </label>
            <label className="ws-field">
              <span>Type</span>
              <select value={type} onChange={(event) => setType(event.target.value)}>
                {TYPES.map((option) => (
                  <option key={option || "all"} value={option}>{option ? option : "All types"}</option>
                ))}
              </select>
            </label>
          </div>

          {list.error ? (
            <ErrorState error={list.error} onRetry={list.reload} />
          ) : list.loading && !list.data ? (
            <Loading label="Loading entities" />
          ) : (
            <DataTable
              empty="No entities match — try an actor or organisation name, or clear the type filter"
              rows={list.data?.items || []}
              rowKey={(row) => row.id}
              onRowClick={(row) => setSelected(row.id)}
              columns={[
                {
                  key: "name",
                  label: "Name",
                  render: (row) => (
                    <button type="button" className="ws-link" onClick={() => setSelected(row.id)}>{row.name}</button>
                  ),
                },
                { key: "entity_type", label: "Type", render: (row) => <Badge>{row.entity_type}</Badge> },
                { key: "country_code", label: "Country", render: (row) => row.country_code || "—" },
                { key: "mention_count", label: "Mentions", align: "right", render: (row) => formatNumber(row.mention_count) },
              ]}
            />
          )}
          {(list.data?.items || []).length > 1 && (
            <div className="an-entity-analytics">
              <div>
                <h3 className="an-mini-title">Types in this list</h3>
                <div className="ws-chip-row">
                  {Object.entries(
                    (list.data.items || []).reduce((acc, row) => {
                      acc[row.entity_type || "other"] = (acc[row.entity_type || "other"] || 0) + 1;
                      return acc;
                    }, {})
                  )
                    .sort((a, b) => b[1] - a[1])
                    .map(([entityType, count]) => (
                      <button
                        key={entityType}
                        type="button"
                        className="an-chip"
                        aria-pressed={type === entityType}
                        onClick={() => setType(type === entityType ? "" : entityType)}
                      >
                        {entityType} · {count}
                      </button>
                    ))}
                </div>
              </div>
              <div>
                <h3 className="an-mini-title">Most mentioned in this list</h3>
                <HBars
                  rows={[...(list.data.items || [])]
                    .sort((a, b) => (b.mention_count || 0) - (a.mention_count || 0))
                    .slice(0, 6)
                    .map((row) => ({
                      key: row.id,
                      label: row.name,
                      value: row.mention_count || 0,
                      item: row,
                    }))}
                  max={Math.max(...(list.data.items || []).map((row) => row.mention_count || 0), 0)}
                  onSelect={(row) => setSelected(row.item.id)}
                  selectLabel="Open entity"
                />
                <p className="ws-muted ws-small">
                  Mentions are reporting coverage within the listed entities — not importance.
                </p>
              </div>
            </div>
          )}
          <SourceNote>
            Entity extraction is deterministic (gazetteer and pattern based). Alternative spellings are folded into
            aliases; the canonical name is what you see here.
          </SourceNote>
        </Panel>

        <div className="ws-stack">
          {!selected ? (
            <Empty title="Select an entity">Pick an entity to see its events, aliases and relationships.</Empty>
          ) : detail.error ? (
            <ErrorState error={detail.error} onRetry={detail.reload} title="Entity could not be loaded" />
          ) : !detail.data || detail.data.id !== selected ? (
            // Data for the *current* selection has not arrived yet.
            // useApiResource sets loading in an effect, so the first
            // render after a click still has data=null (or the
            // previous entity's data while refetching): rendering the
            // detail dereferenced detail.data.name and crashed, or
            // showed the wrong entity. Show loading until the payload
            // matches the selection.
            <Loading label="Loading entity" />
          ) : (
            <>
              <Panel title={detail.data.name} eyebrow={String(detail.data.entity_type || "").toUpperCase()}>
                {detail.data.description && <p className="ws-body-text">{detail.data.description}</p>}
                <dl className="ws-facts">
                  <div><dt>Mentions</dt><dd>{formatNumber(detail.data.mention_count)}</dd></div>
                  {detail.data.country_code && <div><dt>Country</dt><dd>{detail.data.country_code}</dd></div>}
                  {detail.data.first_seen_at && <div><dt>First seen</dt><dd>{formatDateTime(detail.data.first_seen_at)}</dd></div>}
                  {detail.data.last_seen_at && <div><dt>Last seen</dt><dd>{formatDateTime(detail.data.last_seen_at)}</dd></div>}
                </dl>
                {(detail.data.aliases || []).length > 0 && (
                  <div className="ws-chip-row">
                    {detail.data.aliases.map((alias) => <Badge key={alias}>{alias}</Badge>)}
                  </div>
                )}
              </Panel>

              <Panel title="Related entities" eyebrow="CO-MENTION / RELATIONSHIP">
                {(detail.data.relationships || []).length === 0 ? (
                  <p className="ws-muted ws-small">No relationships stored for this entity.</p>
                ) : (
                  <ul className="ws-compact-list">
                    {detail.data.relationships.map((relation) => (
                      <li key={`${relation.entity_id}-${relation.relationship}`}>
                        <button type="button" className="ws-link" onClick={() => setSelected(relation.entity_id)}>
                          {relation.name}
                        </button>
                        <Badge>{relation.relationship}</Badge>
                        <Badge>{relation.verification_status || "inferred"}</Badge>
                        <span className="ws-muted">match {formatNumber((relation.confidence || 0) * 100, 0)}%</span>
                        {relation.relationship_id && (
                          <select
                            aria-label={`Verification for relationship with ${relation.name}`}
                            value={relation.verification_status || "inferred"}
                            onChange={async (event) => {
                              await updateRelationshipVerification(
                                relation.relationship_id,
                                event.target.value,
                              );
                              detail.reload();
                              graph.reload();
                            }}
                          >
                            <option value="inferred">inferred</option>
                            <option value="confirmed">confirmed</option>
                            <option value="disputed">disputed</option>
                          </select>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                <p className="ws-muted ws-small">
                  Extracted relationships start as <strong>inferred</strong>; only an analyst can confirm or dispute one.
                </p>
              </Panel>

              {graph.data?.center?.id === selected && (graph.data.nodes || []).length > 1 && (
                <Panel title="Relationship graph" eyebrow="ONE-HOP NETWORK">
                  <EntityGraphSvg graph={graph.data} onSelect={setSelected} />
                </Panel>
              )}

              <Panel title="Events mentioning this entity" eyebrow="EVIDENCE">
                {(detail.data.events || []).length === 0 ? (
                  <Empty title="No linked events" />
                ) : (
                  <ul className="ws-compact-list">
                    {detail.data.events.map((event) => (
                      <li key={event.id}>
                        <button type="button" className="ws-link" onClick={() => onSelectEvent?.({ id: event.id, event })}>
                          {event.title}
                        </button>
                        <span className="ws-muted">
                          {event.severity != null ? (
                            <Badge colour={severityColour(event.severity)}>severity {formatNumber(event.severity, 1)}</Badge>
                          ) : "not assessed"}
                          {event.role ? ` · ${event.role}` : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * One-hop relationship graph: the selected entity at the centre, its
 * direct neighbours on a ring, edges labelled by relationship. Edge
 * dashing encodes verification: solid = confirmed, dashed =
 * inferred, dotted = disputed. Positions are deterministic (no
 * physics), so the picture is stable between renders.
 */
export function EntityGraphSvg({ graph, onSelect }) {
  const center = graph.center;
  const neighbours = (graph.nodes || []).filter((node) => node.id !== center.id);
  const cx = 170;
  const cy = 120;
  const positions = new Map([[center.id, [cx, cy]]]);
  neighbours.forEach((node, index) => {
    const angle = (index / Math.max(neighbours.length, 1)) * Math.PI * 2 - Math.PI / 2;
    positions.set(node.id, [cx + Math.cos(angle) * 125, cy + Math.sin(angle) * 82]);
  });
  const dashFor = (status) =>
    status === "confirmed" ? undefined : status === "disputed" ? "2 4" : "6 4";
  return (
    <svg viewBox="0 0 340 240" className="ws-graph" role="img" aria-label={`Relationship graph for ${center.name}`}>
      {(graph.edges || []).map((edge) => {
        const [x1, y1] = positions.get(edge.source) || [cx, cy];
        const [x2, y2] = positions.get(edge.target) || [cx, cy];
        return (
          <line
            key={edge.id}
            x1={x1} y1={y1} x2={x2} y2={y2}
            stroke="var(--cyan)" strokeOpacity="0.55"
            strokeDasharray={dashFor(edge.verification_status)}
          >
            <title>{`${edge.relationship} · ${edge.verification_status || "inferred"} · ${edge.evidence || "no evidence text"}`}</title>
          </line>
        );
      })}
      {[...positions.entries()].map(([id, [x, y]]) => {
        const node = id === center.id ? center : neighbours.find((n) => n.id === id);
        if (!node) return null;
        const isCenter = id === center.id;
        // Neighbour nodes are buttons (A11Y-06): keyboard users can
        // select an entity from the graph itself, not only from the
        // Relationships list.
        const activate = () => {
          if (!isCenter) onSelect?.(id);
        };
        return (
          <g
            key={id}
            onClick={activate}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                activate();
              }
            }}
            {...(isCenter
              ? {}
              : {
                  role: "button",
                  tabIndex: 0,
                  "aria-label": `Open related entity ${node.name}`,
                  style: { cursor: "pointer" },
                })}
          >
            <circle cx={x} cy={y} r={isCenter ? 13 : 9} fill={isCenter ? "var(--cyan)" : "#12303f"} stroke="var(--cyan)" />
            <text x={x} y={y + 26} textAnchor="middle" fill="var(--text)" fontSize="9.5">
              {node.name.length > 22 ? `${node.name.slice(0, 21)}…` : node.name}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
