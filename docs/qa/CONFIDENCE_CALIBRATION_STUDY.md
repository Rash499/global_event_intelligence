# Confidence calibration study — preregistration and data requirements

**Status: blocked pending an independently adjudicated sample. No calibration fit or product-score change has been performed.** The current development (42 cases) and holdout (8 cases) sets are not suitable calibration samples; the holdout stays frozen and must not be used to select a mapping, weights, bins, or thresholds.

## Methodology finding

The current `assess_confidence` number is a weighted composite of evidence properties (corroboration, source diversity, reporting directness, time/location precision, classification certainty, and official confirmation). It is explicitly described by the application as evidence/corroboration strength, not a probability that the event conclusion is true. The current evaluator nevertheless compares that number to a binary outcome (category **and** geography correct) and reports ECE/Brier. Brier is a proper scoring rule only when its input is a forecast probability for the scored event. On the current semantics, those values are descriptive score-vs-outcome diagnostics, not proof of probability calibration; replacing ECE with Brier as a regression gate does not resolve the construct mismatch. Do not call the score calibrated or imply that its percentage is a probability.

Before fitting anything, the product owner must choose one of two estimands:

1. **Probability of conclusion correctness:** redefine/approve the UI contract as a forecast probability for a clearly specified event (e.g. “the selected category and country are both correct as of adjudication”). Then use independently adjudicated binary outcomes and proper probability scoring.
2. **Evidence-strength index (recommended pending approval):** retain the current evidence-oriented meaning. Do not call it calibration or use probability-calibration metrics as acceptance claims. Assess whether evidence-score strata have useful, stable relationships to explicitly named outcomes; report them as associations with uncertainty, not probabilities.

Do not combine these estimands or quietly relabel the existing score.

## Sample requirements and blinding

- Create a new versioned `golden_calibration` collection from production-like, representative event records, sampled across event categories, regions, languages, source counts, evidence completeness, and time periods. Record inclusion probabilities and sampling frame; avoid selecting only successful or well-covered events.
- Target at least 300 independently sampled events for an initial descriptive study, with at least 30 observations per predeclared major stratum where feasible. If strata are sparse, report that explicitly and do not extrapolate. This is a planning target, not a claim of statistical power; a statistician/product owner should approve final size based on desired interval precision and expected prevalence.
- Two reviewers independently adjudicate each outcome without seeing the system confidence score, then resolve disagreements with a third reviewer. Preserve reviewer-level labels, evidence citations, adjudication date, and an “indeterminate / insufficient evidence” option; do not force uncertain events into incorrect/correct.
- Define event-time versus later-corrected truth, category granularity, geography granularity, and source-independence policy before collection. Exclude indeterminate cases from binary scores but report their rate and reasons.
- Split by event family/time/source cluster before any fitting: calibration-fit, calibration-validation, and untouched evaluation partitions. Prevent duplicate/syndicated articles or the same incident from crossing partitions. Freeze hashes and labels before model fitting; do not use `golden_holdout` for any choice.
- Record the exact application commit, scoring implementation, dataset version/hash, adjudication protocol version, split IDs, and analysis code hash for every run. Keep source material and any sensitive data under the project's approved data-governance controls; do not commit private text or personal data.

## Analysis plan

For probability estimand only, after product approval and adequate fit data: evaluate the raw score first; fit at most one predeclared monotone mapping on the fit partition (e.g. logistic/Platt scaling; isotonic only if sample size supports it); choose no hyperparameters using the untouched evaluation partition. Evaluate raw and mapped scores on the untouched partition with Brier score, log loss, reliability plots with bin counts and uncertainty intervals, and discrimination metrics reported separately. Use event-clustered bootstrap intervals, compare against prevalence and constant-probability baselines, and audit performance by predeclared strata. Avoid single-number ECE pass/fail thresholds on small samples.

For evidence-index estimand, report score distributions and outcome rates by predeclared score strata with confidence intervals, indeterminate-label rate, and subgroup coverage. Describe this as empirical association/utility only. Do not fit a “calibrator” unless the score semantics are explicitly changed to probability forecasting and a fresh evaluation partition remains untouched.

No thresholds are proposed as product acceptance criteria here. Owners must specify the intended use, acceptable false-confidence risk, subgroup floors, and review/abstention behavior before looking at evaluation results.

## Data contract (planned; no observations supplied)

Each row must contain: stable pseudonymous event ID; sampling frame/stratum; event and adjudication timestamps; score version and raw score; independently adjudicated category correctness and geography correctness (including granularity); joint outcome derived by a documented rule; reviewer IDs pseudonymized; reviewer agreement/resolution status; indeterminate reason; evidence references/hashes; duplicate/event-family group ID; and frozen partition assignment. The schema must distinguish missing from negative labels. This document intentionally contains no fabricated rows or labels. A blank template is at `backend/evaluation/calibration/golden_calibration.template.json`. After approved records exist, run `python backend/scripts/validate_calibration_dataset.py PATH_TO_DATASET.json` from the repository root. The validator checks the record contract, derived joint outcomes, and event-family partition leakage; it cannot verify representativeness, reviewer blinding, or the provenance of adjudication. An empty template validates as a template but never qualifies as ready to freeze. Once a dataset has been independently collected, adjudicated, and frozen, `python backend/scripts/analyze_calibration_sample.py PATH_TO_DATASET.json` reports fixed score-band outcome rates and Wilson intervals for the evaluation partition only. It never fits a mapping or reads `golden_holdout`; tests use synthetic fixtures only.

## Current evidence and disposition

The existing `golden_dev` v1.1.0 (42 cases) and `golden_holdout` v1.0.0 (8 cases) results are documented in `INTELLIGENCE_EVALUATION_REPORT.md`. Holdout ECE/Brier have been measured but must not be used to fit. No independent calibration dataset or adjudicated probability target was present in the repository when this study was prepared. Therefore no numeric calibration adjustment is justified yet; the concrete next dependency is an approved sampling frame and independently adjudicated dataset. Until then, retain the score as a non-probabilistic evidence index and avoid “calibrated probability” language.
