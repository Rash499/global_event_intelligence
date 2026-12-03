import { useState } from "react";

import {
  extractEventClaims,
  getEventClaims,
  patchClaim,
} from "../../services/api.jsx";
import useApiResource from "../../hooks/useApiResource";
import { Badge, Empty, ErrorState, Loading, Panel } from "./primitives.jsx";

export const CLAIM_STATES = [
  "unverified",
  "partially_corroborated",
  "corroborated",
  "disputed",
  "contradicted",
  "withdrawn",
];

/**
 * Claim-level verification (Phase 4). Claims are atomic quantified
 * statements extracted from linked articles, each with its passage.
 * The agreement summary only *suggests* a state — the analyst's
 * recorded state is authoritative and is never overwritten.
 */
export default function ClaimsPanel({ eventId }) {
  const claims = useApiResource(() => getEventClaims(eventId), [eventId], {
    enabled: Boolean(eventId),
  });
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (fn) => {
    setActionError("");
    setBusy(true);
    try {
      await fn();
      claims.reload();
    } catch {
      setActionError("That action needs a signed-in analyst account.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel
      title="Claims & verification"
      eyebrow="CLAIM-LEVEL EVIDENCE"
      actions={
        <button
          type="button"
          className="ws-button"
          disabled={busy}
          onClick={() => run(() => extractEventClaims(eventId))}
        >
          Extract claims
        </button>
      }
    >
      {actionError && <p className="ws-inline-note is-error" role="alert">{actionError}</p>}
      {claims.error ? (
        <ErrorState error={claims.error} onRetry={claims.reload} title="Claims could not be loaded" />
      ) : claims.loading && !claims.data ? (
        <Loading label="Loading claims" />
      ) : (claims.data?.claims || []).length === 0 ? (
        <Empty title="No claims extracted yet">
          Run extraction to pull quantified claims (casualties, injuries, displacement, magnitude)
          from the linked articles. Nothing is invented: a claim exists only where a number is
          bound to its measure in the source text.
        </Empty>
      ) : (
        <>
          <ul className="ws-compact-list">
            {(claims.data?.claims || []).map((claim) => (
              <li key={claim.id}>
                <Badge>{claim.claim_type}</Badge>
                <strong>{claim.value}</strong>
                <Badge>{claim.verification_status}</Badge>
                <span className="ws-muted">
                  {claim.publisher || "unknown publisher"} — “{claim.passage}”
                </span>
                <select
                  aria-label={`Verification state for ${claim.claim_type} claim ${claim.value}`}
                  value={claim.verification_status}
                  disabled={busy}
                  onChange={(event) =>
                    run(() =>
                      patchClaim(claim.id, { verification_status: event.target.value }),
                    )
                  }
                >
                  {CLAIM_STATES.map((state) => (
                    <option key={state} value={state}>{state.replaceAll("_", " ")}</option>
                  ))}
                </select>
                {claim.analyst_note && <span className="ws-muted">Note: {claim.analyst_note}</span>}
              </li>
            ))}
          </ul>
          {Object.entries(claims.data?.agreement || {}).map(([type, summary]) => (
            <p key={type} className="ws-muted ws-small">
              {type}: {summary.claims} claim(s) across {summary.articles} article(s); values{" "}
              {summary.distinct_values.join(", ") || "—"}; system suggestion:{" "}
              <strong>{summary.suggested_status.replaceAll("_", " ")}</strong> (suggestion only —
              the analyst state above governs).
            </p>
          ))}
        </>
      )}
    </Panel>
  );
}
