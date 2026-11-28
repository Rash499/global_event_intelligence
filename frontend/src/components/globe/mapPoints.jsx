/**
 * Canonical marker field accessors.
 *
 * The map API returns four distinct scores per event and they must
 * never be substituted for one another:
 *
 *   severity       0-10  how bad the event is        -> marker COLOUR
 *   importance     0-10  editorial significance      -> marker SIZE
 *   priority_score 0-10  ranking score               -> list ordering only
 *   confidence     0-1   evidence strength           -> shown numerically
 *
 * Missing values are deliberate, never borrowed from a sibling field:
 * a missing severity renders the neutral "not assessed" grey, and a
 * missing importance renders the baseline (smallest) marker size - a
 * small neutral dot, not a large alarming one.
 */

const finiteOrNull = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

/** Severity (0-10) or null when the event has not been assessed. */
export const pointSeverity = (event) => finiteOrNull(event?.severity);

/** Importance (0-10) or null when not scored. */
export const pointImportanceScore = (event) => finiteOrNull(event?.importance);

/**
 * Importance used for marker sizing: missing importance deliberately
 * falls back to 0, i.e. the baseline marker size.
 */
export const pointImportance = (event) => pointImportanceScore(event) ?? 0;

/** Confidence (0-1) or null. Never derived from severity/importance. */
export const pointConfidence = (event) => finiteOrNull(event?.confidence);

/**
 * Normalize one API map row for the marker pipeline. Original values
 * are preserved; the four score fields are coerced to numbers-or-null
 * in exactly one place so every surface (globe, flat map, rings,
 * shading, panel) reads the same canonical values.
 */
export function normalizeMapPoint(event) {
  if (!event) return event;
  return {
    ...event,
    severity: finiteOrNull(event.severity),
    importance: finiteOrNull(event.importance),
    confidence: finiteOrNull(event.confidence),
    priority_score: finiteOrNull(event.priority_score),
  };
}
