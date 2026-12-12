import { useState } from "react";

import {
  addCaseItem,
  createCase,
  deleteCase,
  getCase,
  getCases,
  removeCaseItem,
  updateCase,
} from "../../services/api.jsx";
import { formatDateTime } from "../../services/dateFormat.jsx";
import { formatCount } from "../../services/format.jsx";
import useApiResource from "../../hooks/useApiResource";
import { Badge, Empty, ErrorState, Loading, Panel } from "./primitives.jsx";

const ITEM_TYPES = ["event", "situation", "entity", "claim"];

/**
 * Investigation cases (Phase 9). A case is an analyst-owned
 * workspace referencing events, situations, entities and claims by
 * id — never copies — so it always shows current intelligence.
 * Cases are private to their owner (the API returns 404 for anyone
 * else's), matching alert-rule ownership.
 */
export default function CasesView({ onSelectEvent }) {
  const [selected, setSelected] = useState(null);
  const [title, setTitle] = useState("");
  const [actionError, setActionError] = useState("");
  const [itemType, setItemType] = useState("event");
  const [itemId, setItemId] = useState("");

  const list = useApiResource(() => getCases(), []);
  const detail = useApiResource(() => getCase(selected), [selected], {
    enabled: Boolean(selected),
  });
  const activeCase = detail.data && detail.data.id === selected ? detail.data : null;

  const run = async (fn) => {
    setActionError("");
    try {
      await fn();
      list.reload();
      detail.reload();
    } catch {
      setActionError("Cases need a signed-in account, and only the owner can change a case.");
    }
  };

  return (
    <div className="ws-view ws-cases">
      <header className="ws-view-head">
        <div className="ws-title-block">
          <p className="eyebrow">INVESTIGATION CASES</p>
          <h1>Cases</h1>
          <p className="ws-subtitle">
            Your private investigation workspaces. Items are live references — open one and you
            see today's intelligence, not a stale copy.
          </p>
        </div>
      </header>

      {actionError && <p className="ws-inline-note is-error" role="alert">{actionError}</p>}

      <Panel title="New case" eyebrow="CREATE">
        <form
          className="ws-toolbar"
          onSubmit={(event) => {
            event.preventDefault();
            if (!title.trim()) return;
            run(async () => {
              const created = await createCase({ title: title.trim() });
              setTitle("");
              setSelected(created.id);
            });
          }}
        >
          <label className="ws-field ws-field-grow">
            <span>Case title</span>
            <input
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. Mombasa port unrest"
            />
          </label>
          <button type="submit" className="ws-button" disabled={!title.trim()}>
            Create case
          </button>
        </form>
      </Panel>

      <div className="ws-grid-main-aside">
        <Panel title="Your cases" eyebrow={formatCount(list.data?.count ?? 0, "case")}>
          {list.error ? (
            <ErrorState error={list.error} onRetry={list.reload} title="Cases could not be loaded" />
          ) : list.loading && !list.data ? (
            <Loading label="Loading cases" />
          ) : (list.data?.items || []).length === 0 ? (
            <Empty title="No cases yet">Create your first case above.</Empty>
          ) : (
            <div className="ws-list">
              {(list.data?.items || []).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`ws-list-row${item.id === selected ? " is-active" : ""}`}
                  onClick={() => setSelected(item.id)}
                >
                  <span className="ws-list-title">{item.title}</span>
                  <span className="ws-list-meta">
                    <Badge>{item.status}</Badge>
                    {formatCount(item.item_count, "item")} · updated {formatDateTime(item.updated_at)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </Panel>

        <div className="ws-detail-stack">
          {!selected ? (
            <Empty title="Select a case">Pick a case to manage its evidence items.</Empty>
          ) : detail.error ? (
            <ErrorState error={detail.error} onRetry={detail.reload} title="Case could not be loaded" />
          ) : !activeCase ? (
            <Loading label="Loading case" />
          ) : (
            <>
              <Panel title={activeCase.title} eyebrow={activeCase.status.toUpperCase()}>
                {activeCase.description && <p className="ws-body-text">{activeCase.description}</p>}
                <div className="ws-toolbar">
                  <button
                    type="button"
                    className="ws-button"
                    onClick={() =>
                      run(() =>
                        updateCase(activeCase.id, {
                          status: activeCase.status === "closed" ? "open" : "closed",
                        }),
                      )
                    }
                  >
                    {activeCase.status === "closed" ? "Reopen case" : "Close case"}
                  </button>
                  <button
                    type="button"
                    className="ws-button ws-button-quiet"
                    onClick={() =>
                      run(async () => {
                        await deleteCase(activeCase.id);
                        setSelected(null);
                      })
                    }
                  >
                    Delete case
                  </button>
                </div>
              </Panel>

              <Panel title="Evidence items" eyebrow={formatCount(activeCase.items?.length ?? 0, "item")}>
                {(activeCase.items || []).length === 0 ? (
                  <p className="ws-muted">No items yet. Add events, situations, entities or claims by id.</p>
                ) : (
                  <ul className="ws-compact-list">
                    {(activeCase.items || []).map((item) => (
                      <li key={item.id}>
                        <Badge>{item.item_type}</Badge>
                        {item.item_type === "event" && item.target ? (
                          <button
                            type="button"
                            className="ws-link"
                            onClick={() => onSelectEvent?.({ id: item.item_id })}
                          >
                            {item.target.title}
                          </button>
                        ) : (
                          <span>{item.target?.title || `#${item.item_id} (no longer available)`}</span>
                        )}
                        {item.note && <span className="ws-muted">{item.note}</span>}
                        <button
                          type="button"
                          className="ws-button ws-button-quiet"
                          onClick={() => run(() => removeCaseItem(activeCase.id, item.id))}
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <form
                  className="ws-toolbar"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const parsed = Number(itemId);
                    if (!Number.isInteger(parsed) || parsed <= 0) return;
                    run(async () => {
                      await addCaseItem(activeCase.id, { item_type: itemType, item_id: parsed });
                      setItemId("");
                    });
                  }}
                >
                  <label className="ws-field">
                    <span>Item type</span>
                    <select value={itemType} onChange={(event) => setItemType(event.target.value)}>
                      {ITEM_TYPES.map((type) => (
                        <option key={type} value={type}>{type}</option>
                      ))}
                    </select>
                  </label>
                  <label className="ws-field">
                    <span>Item id</span>
                    <input
                      type="number"
                      min="1"
                      value={itemId}
                      onChange={(event) => setItemId(event.target.value)}
                      placeholder="42"
                    />
                  </label>
                  <button type="submit" className="ws-button" disabled={!itemId}>
                    Add item
                  </button>
                </form>
              </Panel>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
