import { getGraphExplore } from "../../services/api.jsx";
import useApiResource from "../../hooks/useApiResource";
import { Badge, ErrorState, Loading, Panel } from "./primitives.jsx";

/**
 * Connected graph (Phase 11). One-hop neighbourhood of an event,
 * situation, entity or claim over the platform's existing tables —
 * mentions, situation membership, extracted claims and recorded
 * entity relationships. Deeper walks (depth ≤ 2) are available from
 * the API; the panel keeps the analyst's first hop readable.
 */
export default function GraphExplorePanel({ itemType, itemId, onSelectEvent }) {
  const graph = useApiResource(() => getGraphExplore(itemType, itemId, 1), [itemType, itemId], {
    enabled: Boolean(itemId),
  });
  const data = graph.data;
  const centerKey = data ? `${data.center.type}:${data.center.id}` : null;
  const neighbours = (data?.nodes ?? []).filter((node) => `${node.type}:${node.id}` !== centerKey);

  return (
    <Panel title="Connected graph" eyebrow="ENTITIES · SITUATIONS · CLAIMS">
      {graph.error ? (
        <ErrorState error={graph.error} onRetry={graph.reload} title="Graph could not be loaded" />
      ) : graph.loading && !data ? (
        <Loading label="Loading connected graph" />
      ) : (
        <>
          <p className="ws-muted ws-small">
            {neighbours.length === 0
              ? "Nothing is connected to this item yet in the stored graph."
              : `${neighbours.length} connected item${neighbours.length === 1 ? "" : "s"} · ${(data?.edges ?? []).length} link${(data?.edges ?? []).length === 1 ? "" : "s"} at depth 1.`}
          </p>
          {neighbours.length > 0 && (
            <ul className="ws-compact-list">
              {neighbours.map((node) => (
                <li key={`${node.type}:${node.id}`}>
                  <Badge>{node.type}</Badge>
                  {node.type === "event" && onSelectEvent ? (
                    <button
                      type="button"
                      className="ws-link"
                      onClick={() => onSelectEvent({ id: node.id })}
                    >
                      {node.label}
                    </button>
                  ) : (
                    <span>{node.label}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Panel>
  );
}
