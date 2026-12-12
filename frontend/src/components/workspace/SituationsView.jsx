import { useState } from "react";

import {
  addSituationNote,
  discoverSituations,
  getSituation,
  getSituations,
  mergeSituation,
  splitSituation,
  updateSituation,
} from "../../services/api.jsx";
import { formatDateTime } from "../../services/dateFormat.jsx";
import { formatCount, formatNumber } from "../../services/format.jsx";
import useApiResource from "../../hooks/useApiResource";
import { Badge, Empty, ErrorState, Loading, Panel } from "./primitives.jsx";

export const SITUATION_STATUSES = [
  "emerging",
  "developing",
  "escalating",
  "stabilizing",
  "monitoring",
  "resolved",
];

const statusLabel = (value) =>
  value ? value.charAt(0).toUpperCase() + value.slice(1) : "Unknown";

/**
 * Situation Intelligence (Phase 2).
 *
 * A situation links DISTINCT events that are developing together —
 * demonstrations, transport disruption, an emergency announcement —
 * without merging them. Every figure here is recomputed from the
 * member events and carries its reason; analyst corrections
 * (status, merge, split, notes) are audited on the backend.
 */
export default function SituationsView({ onSelectEvent, onNavigate }) {
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [discovering, setDiscovering] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [statusDraft, setStatusDraft] = useState("");
  const [mergeSource, setMergeSource] = useState("");
  const [splitIds, setSplitIds] = useState(() => new Set());

  const list = useApiResource(
    () => getSituations({ status: status || undefined, limit: 100 }),
    [status],
  );
  const detail = useApiResource(() => getSituation(selected), [selected], {
    enabled: Boolean(selected),
  });
  const situation =
    detail.data && detail.data.id === selected ? detail.data : null;

  const refresh = () => {
    list.reload();
    detail.reload();
  };

  const runAction = async (fn, successMessage) => {
    setActionError("");
    try {
      await fn();
      if (successMessage) setNotice(successMessage);
      refresh();
    } catch (error) {
      setActionError(
        error?.response?.data?.detail ||
          "That action needs a signed-in analyst account, or the server rejected it.",
      );
    }
  };

  const onDiscover = async () => {
    setDiscovering(true);
    setActionError("");
    try {
      const result = await discoverSituations(14);
      setNotice(
        `Discovery complete: ${result.created} new, ${result.updated} updated ` +
          `from ${result.events_considered} recent events.`,
      );
      list.reload();
    } catch {
      setActionError("Discovery needs a signed-in account.");
    } finally {
      setDiscovering(false);
    }
  };

  const toggleSplit = (eventId) => {
    setSplitIds((current) => {
      const next = new Set(current);
      if (next.has(eventId)) next.delete(eventId);
      else next.add(eventId);
      return next;
    });
  };

  return (
    <div className="ws-view ws-situations">
      <header className="ws-view-head">
        <div className="ws-title-block">
          <p className="eyebrow">SITUATION INTELLIGENCE</p>
          <h1>Situations</h1>
          <p className="ws-subtitle">
            Related events grouped into developing situations — linked, never merged.
            Every status carries the reason the system believes it.
          </p>
        </div>
        <div className="ws-head-actions">
          <button type="button" className="ws-button" onClick={onDiscover} disabled={discovering}>
            {discovering ? "Discovering…" : "Discover situations"}
          </button>
        </div>
      </header>

      {notice && <p className="ws-inline-note" role="status">{notice}</p>}
      {actionError && <p className="ws-inline-note is-error" role="alert">{actionError}</p>}

      <div className="ws-grid-main-aside">
        <Panel title="Situations" eyebrow={formatCount(list.data?.count ?? 0, "situation")}>
          <div className="ws-toolbar">
            <label className="ws-field">
              <span>Status</span>
              <select value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="">All statuses</option>
                {SITUATION_STATUSES.map((value) => (
                  <option key={value} value={value}>{statusLabel(value)}</option>
                ))}
              </select>
            </label>
          </div>
          {list.error ? (
            <ErrorState error={list.error} onRetry={list.reload} title="Situations could not be loaded" />
          ) : list.loading && !list.data ? (
            <Loading label="Loading situations" />
          ) : (list.data?.items || []).length === 0 ? (
            <Empty title="No situations yet">
              Run discovery to group recent related events, or check back after collecting new events.
            </Empty>
          ) : (
            <div className="ws-list">
              {(list.data?.items || []).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`ws-list-row${item.id === selected ? " is-active" : ""}`}
                  aria-current={item.id === selected || undefined}
                  onClick={() => {
                    setSelected(item.id);
                    setSplitIds(new Set());
                  }}
                >
                  <span className="ws-list-title">{item.title}</span>
                  <span className="ws-list-meta">
                    <Badge>{statusLabel(item.status)}</Badge>
                    {formatCount(item.event_count, "event")} · severity{" "}
                    {item.severity != null ? formatNumber(item.severity) : "—"} ·{" "}
                    {formatDateTime(item.last_event_at)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </Panel>

        <div className="ws-detail-stack">
          {!selected ? (
            <Empty title="Select a situation">
              Pick a situation to see its timeline, member events, actors and evidence.
            </Empty>
          ) : detail.error ? (
            <ErrorState error={detail.error} onRetry={detail.reload} title="Situation could not be loaded" />
          ) : !situation ? (
            <Loading label="Loading situation" />
          ) : (
            <>
              <Panel title={situation.title} eyebrow={statusLabel(situation.status)}>
                <p className="ws-body-text">{situation.summary}</p>
                {situation.status_reason && (
                  <p className="ws-muted">Status reason: {situation.status_reason}</p>
                )}
                <dl className="ws-facts">
                  <div><dt>Events</dt><dd>{formatNumber(situation.event_count)}</dd></div>
                  <div><dt>Severity (max)</dt><dd>{situation.severity != null ? formatNumber(situation.severity) : "—"}</dd></div>
                  <div><dt>Confidence (mean)</dt><dd>{situation.confidence != null ? `${Math.round(situation.confidence * 100)}%` : "—"}</dd></div>
                  <div><dt>Sources</dt><dd>{formatNumber(situation.source_coverage?.source_count ?? situation.source_count)}</dd></div>
                  <div><dt>First event</dt><dd>{formatDateTime(situation.first_event_at)}</dd></div>
                  <div><dt>Latest event</dt><dd>{formatDateTime(situation.last_event_at)}</dd></div>
                </dl>
                <p className="ws-muted">
                  Geographic extent:{" "}
                  {situation.geographic_extent?.country_codes?.join(", ") || "not located"}
                  {situation.geographic_extent?.bbox
                    ? ` · ${situation.geographic_extent.located_events} located events`
                    : ""}
                </p>
                {onNavigate && (
                  <button type="button" className="ws-button" onClick={() => onNavigate("map")}>
                    View events on map
                  </button>
                )}
              </Panel>

              <Panel title="Timeline" eyebrow={formatCount(situation.timeline?.length ?? 0, "entry", "entries")}>
                <ol className="ws-timeline">
                  {(situation.timeline || []).map((entry, index) => (
                    <li key={`${entry.type}-${entry.event_id ?? entry.action}-${index}`}>
                      <span className="ws-muted">{formatDateTime(entry.at)}</span>{" "}
                      {entry.type === "event" ? entry.title : `Analyst/system: ${entry.action}`}
                    </li>
                  ))}
                </ol>
              </Panel>

              <Panel title="Related events" eyebrow="Linked, not merged">
                <div className="ws-list">
                  {(situation.events || []).map((event) => (
                    <div key={event.id} className="ws-list-row">
                      <label className="ws-check">
                        <input
                          type="checkbox"
                          aria-label={`Select event ${event.id} for split`}
                          checked={splitIds.has(event.id)}
                          onChange={() => toggleSplit(event.id)}
                        />
                      </label>
                      <button
                        type="button"
                        className="ws-link"
                        onClick={() => onSelectEvent?.(event)}
                      >
                        {event.title}
                      </button>
                      <span className="ws-list-meta">
                        {event.category?.replaceAll("_", " ")} ·{" "}
                        {formatDateTime(event.occurred_at)} · link: {event.link_reason || event.relationship}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="ws-toolbar">
                  <button
                    type="button"
                    className="ws-button"
                    disabled={
                      splitIds.size === 0 ||
                      splitIds.size >= (situation.events || []).length
                    }
                    onClick={() =>
                      runAction(
                        () => splitSituation(situation.id, [...splitIds]),
                        "Events split into a new situation.",
                      )
                    }
                  >
                    Split selected into new situation
                  </button>
                </div>
              </Panel>

              <Panel title="Related actors" eyebrow={formatCount(situation.actors?.length ?? 0, "actor")}>
                {(situation.actors || []).length === 0 ? (
                  <p className="ws-muted">No actors extracted from member events yet.</p>
                ) : (
                  <p className="ws-chip-row">
                    {(situation.actors || []).map((actor) => (
                      <Badge key={actor.id} title={`${actor.event_mentions} event mentions`}>
                        {actor.name}
                      </Badge>
                    ))}
                  </p>
                )}
                <p className="ws-muted">
                  Source coverage: {situation.source_coverage?.domain_count ?? 0} domains ·{" "}
                  {(situation.source_coverage?.domains || []).slice(0, 8).join(", ") || "unknown"}
                </p>
              </Panel>

              <Panel title="Analyst actions" eyebrow="Audited">
                <div className="ws-toolbar">
                  <label className="ws-field">
                    <span>Set status</span>
                    <select
                      value={statusDraft}
                      onChange={(event) => setStatusDraft(event.target.value)}
                    >
                      <option value="">Keep current</option>
                      {SITUATION_STATUSES.map((value) => (
                        <option key={value} value={value}>{statusLabel(value)}</option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    className="ws-button"
                    disabled={!statusDraft}
                    onClick={() =>
                      runAction(
                        () => updateSituation(situation.id, { status: statusDraft }),
                        "Status updated.",
                      )
                    }
                  >
                    Apply status
                  </button>
                  <label className="ws-field">
                    <span>Merge situation</span>
                    <select
                      value={mergeSource}
                      onChange={(event) => setMergeSource(event.target.value)}
                    >
                      <option value="">Select source…</option>
                      {(list.data?.items || [])
                        .filter((item) => item.id !== situation.id)
                        .map((item) => (
                          <option key={item.id} value={item.id}>{item.title}</option>
                        ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    className="ws-button"
                    disabled={!mergeSource}
                    onClick={() =>
                      runAction(
                        () => mergeSituation(situation.id, Number(mergeSource)),
                        "Situations merged.",
                      )
                    }
                  >
                    Merge into this
                  </button>
                </div>

                <div className="ws-notes">
                  {(situation.notes || []).map((note) => (
                    <p key={note.id} className="ws-note">
                      <span className="ws-muted">{formatDateTime(note.created_at)}</span>{" "}
                      {note.body}
                    </p>
                  ))}
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (!noteDraft.trim()) return;
                      runAction(async () => {
                        await addSituationNote(situation.id, noteDraft.trim());
                        setNoteDraft("");
                      });
                    }}
                  >
                    <label className="ws-field ws-field-grow">
                      <span>Add analyst note</span>
                      <input
                        type="text"
                        value={noteDraft}
                        onChange={(event) => setNoteDraft(event.target.value)}
                        placeholder="What should the next analyst know?"
                      />
                    </label>
                    <button type="submit" className="ws-button" disabled={!noteDraft.trim()}>
                      Add note
                    </button>
                  </form>
                </div>
              </Panel>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
