# Evaluation dataset changelog

Datasets are versioned. Any change to cases, labels, or expectations
requires a version bump here and human review of the diff — labels
are ground truth, and quietly editing them invalidates historical
run comparisons (see `docs/architecture/intelligence-evaluation.md`).

## golden_dev

### 1.0.0 — 2026-11-29 (scenario-semantics correction before first baseline)
- `src-syndicated` renamed `src-aggregated`, expected syndicated
  count corrected 2 → 0: under the platform's documented semantics,
  aggregator copies are excluded from both counts. Added
  `src-republished` for the true syndication case (expected
  independent 1, syndicated 1). Source scenarios now number 5.

### 1.0.0 — 2026-11-29 (label-quality corrections before first baseline)
- dev-017 (Athens wildfire): expected category corrected
  `environmental` → `natural_disaster` on human classification
  grounds (evacuation-causing wildfire = disaster event).
- dev-024 (Wellington bakery): expected category corrected
  `economic_financial` → `other` (fits no economic_financial
  subcategory). Importance anchor (1) unchanged.
- Both corrections were made and recorded **before** any baseline
  was generated, and are documented per-case in the review notes.

### 1.0.0 — 2026-11-29
- Initial development set: 24 articles across 10 taxonomy areas and
  7 world regions; 6 duplicate pairs (3 positive, 3 negative);
  4 source-verification scenarios.
- Difficulty mix: easy 13, medium 7, hard 3, plus 1 deliberately
  unreviewed case (dev-021) to exercise review-status reporting.
- Held-out discipline: this is the only dataset used for ordinary
  development and CI regression checks.

## golden_holdout

### 1.0.0 — 2026-11-29
- Initial held-out set: 8 articles, 1 negative duplicate pair,
  1 source scenario. **Frozen for tuning purposes**: do not adjust
  rules, prompts, or thresholds against these cases. Run it to
  measure, not to fit.
