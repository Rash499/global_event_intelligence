# Evaluation dataset changelog

Datasets are versioned. Any change to cases, labels, or expectations
requires a version bump here and human review of the diff — labels
are ground truth, and quietly editing them invalidates historical
run comparisons (see `docs/architecture/intelligence-evaluation.md`).

## golden_dev

### 1.1.0 — 2026-12-03 (Phase 1 difficult-case expansion)
- +18 cases (dev-025…dev-042, 24 → 42) and +4 duplicate pairs
  (6 → 10 pairs), each case carrying `tags` for the difficult class
  it exercises: syndication, same-event, similar-but-distinct,
  cross-border, multilingual (es/fr), maritime, ambiguous-location,
  structured-observation, conflicting-claims, historical-reference.
- Labels were authored from the text alone and were **not** adjusted
  to match pipeline output. Measured findings at 1.1.0 (recorded,
  not hidden): multilingual classification 0/2 (EN-centric keyword
  classifier — Phase 8), conflicting-claims categories 0/2,
  cross-border primary-country choice differs (FR vs labelled ES),
  historical-reference classified as the referenced disaster.
- Engine now reports `metrics.by_tag` so these classes stay visible.
- Geolocation gazetteer gained Papua New Guinea (dev-034/035 proved
  it unresolved); baseline regenerated via `--write-baseline` as a
  reviewed dataset-change act, per the process below.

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
