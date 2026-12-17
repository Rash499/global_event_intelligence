# Intelligence evaluation report

## Current remediation candidate — 2026-12-07

**Audited application commit:** `b76566c` (`fix: remediate intelligence, empty markup, and architecture docs`), based on active-branch baseline `642cec4` (latest master merge `fc5aeca`). The execution environment generated run IDs dated `2026-12-15`, eight days later than the session date supplied for this audit; the discrepancy is recorded rather than silently treating either clock as authoritative.

**Integrity:** No dataset, label, split, baseline, or holdout content was changed. The development run used `golden_dev` v1.1.0 (42 cases; 41 reviewed, 1 unreviewed; SHA-256 `3a4e90aa183741b67925fa18cb4827ec91ad6d607a02545e7fbf94e46af01e37`). The separate measurement-only holdout used `golden_holdout` v1.0.0 (8 reviewed cases; SHA-256 `a3fab697bdd1742b428267fa7ea58d6994dd84824020eb05c3d0aa9f07cb351c`). No thresholds, labels, or datasets were changed to fit holdout results. The holdout was measured before and after the candidate during remediation; its tiny sample does not support generalization claims.

| Metric | Dev before (run `eval-20261215T081401Z-bf09a5b3`) | Dev candidate (run `eval-20261215T082303Z-4927804b`) | Holdout before (run `eval-20261215T081401Z-0305e5c5`) | Holdout candidate (run `eval-20261215T082303Z-e59fd9c3`) |
|---|---:|---:|---:|---:|
| Overall cases passed | 31/42 | 40/42 | 4/8 | 4/8 |
| Classification accuracy / macro-F1 | 0.7857 / 0.5820 | 0.9524 / 0.8698 | 0.6250 / 0.4545 | 0.6250 / 0.4545 |
| Dedup precision / recall / F1 | 1.000 / 0.200 / 0.3333 | 1.000 / 1.000 / 1.000 | no positive pairs; one negative | unchanged |
| Clustering pairwise-F1 / ARI | 0.3636 / 0.3604 | 0.5000 / 0.4969 | 0.0000 / 1.0000 | unchanged |
| Geography country / unresolved accuracy | 0.9412 / 0.8750 | 1.000 / 1.000 | 0.8333 / 1.000 | unchanged |
| Importance MAE / Spearman | 1.5714 / 0.5192 | 1.4524 / 0.6105 | 2.2500 / −0.1494 | unchanged |
| Confidence ECE (reported; not CI-gated) | 0.1516 | **0.3367** | 0.4471 | 0.4471 |
| Confidence Brier (CI regression gate) | 0.2080 | **0.1610** | 0.2119 | 0.2119 |
| Source-verification accuracy | 1.000 | 1.000 | 1.000 | 1.000 |

### Development per-class precision / recall / F1 (candidate)

| Class | Precision | Recall | F1 | Support |
|---|---:|---:|---:|---:|
| armed_conflict | 1.000 | 1.000 | 1.000 | 3 |
| crime_public_safety | 1.000 | 1.000 | 1.000 | 2 |
| cyber_technology | 1.000 | 0.667 | 0.800 | 3 |
| economic_financial | 1.000 | 1.000 | 1.000 | 4 |
| environmental | 0.000 | 0.000 | 0.000 | 0 |
| international_relations | 1.000 | 1.000 | 1.000 | 1 |
| natural_disaster | 0.944 | 1.000 | 0.971 | 17 |
| other | 1.000 | 0.500 | 0.667 | 2 |
| political_development | 1.000 | 1.000 | 1.000 | 1 |
| protest_unrest | 1.000 | 1.000 | 1.000 | 4 |
| public_health | 1.000 | 1.000 | 1.000 | 2 |
| severe_weather | 0.000 | 0.000 | 0.000 | 0 |
| transportation | 1.000 | 1.000 | 1.000 | 3 |

Empty-support classes have no meaningful per-class estimate. The candidate fixes reviewed development examples involving rewritten duplicate reports, incident geography ordering, flood wording, maritime piracy, bridge collapse, treaty classification and investment classification. Two development cases remain mismatched: `dev-021` (unreviewed) and `dev-038` (historical-reference); neither was removed or relabelled. The holdout still misses `hold-003` and `hold-005`, with no measured aggregate improvement.

**Disposition: PARTIALLY FIXED; calibration remains unvalidated.** Development quality metrics improved materially and holdout aggregates did not regress. Dev ECE is 0.3367 (previous 0.1516) and Brier is 0.1610 (previous 0.2080; stored baseline 0.2275). These are descriptive score-vs-joint-correctness metrics only: the current evidence-strength index is not a forecast probability, so Brier's proper-scoring interpretation does not apply. The merged CI gate uses Brier as a non-regression proxy, not as a calibration-quality sign-off. No independent calibration sample exists yet; see `CONFIDENCE_CALIBRATION_STUDY.md` for the preregistered requirements. The eight-case holdout is too small for production-quality claims, and this report is not production sign-off.

The remainder of this file preserves the prior exact-SHA audit as historical evidence.

**Release disposition: FAIL for public/production release, unattended automation, or consequential decision use; CONDITIONAL PASS only for isolated local/demo use with human review.** The deterministic runs completed without processing errors, but these results do not establish fitness for unattended or consequential decision use. In particular, the eight-case holdout is too small to support a production-quality claim.

## Scope and provenance

- **Exact source audited:** `dc11ca43ae71dfcf13aee8d9f291759ec974b9ce`.
- **Method:** deterministic evaluation provider; no network, live provider, LLM, or Ollama calls. The dev run used `backend/scripts/run_evaluation.py --compare-baseline`; the separate holdout run used `--dataset holdout`. The holdout was not used for tuning.
- **Exact-SHA run IDs:** dev `eval-20261203T150801Z-281ee17f`; holdout `eval-20261203T150801Z-2536be66`.
- **Datasets:** `golden_dev` v1.1.0 (42 cases, 41 reviewed, one unreviewed, 10 duplicate pairs, five source scenarios) and `golden_holdout` v1.0.0 (eight reviewed cases, one negative duplicate pair, one source scenario).
- The committed [metric summary](evidence/intelligence-evaluation-summary-dc11ca43.json) records these run IDs, aggregate results, and the baseline comparison. Raw per-case run JSON was kept outside the repository; the miss patterns below are attributed to the exact-SHA deterministic run.
- No application, evaluation, threshold, label, or dependency changes were made for this audit.

## Exact-SHA results

| Metric | Dev `golden_dev` v1.1.0 | Holdout `golden_holdout` v1.0.0 |
|---|---:|---:|
| Cases / review status | 42; 41 reviewed, 1 unreviewed | 8; all reviewed |
| Case-level outcomes | 28 pass, 14 fail, 0 processing errors | 4 pass, 4 fail, 0 processing errors |
| Classification accuracy | 0.7857 (33/42) | 0.6250 (5/8) |
| Classification macro-F1 | 0.5820 | 0.4545 |
| Deduplication precision / recall / F1 | 1.000 / 0.200 / 0.3333 | F1 0.0000 (one negative pair only; no positive-pair evidence) |
| Clustering pairwise F1 / adjusted Rand index | 0.3636 / 0.3604 | 0.0000 / 1.0000 (eight singleton clusters) |
| Geography country / unresolved accuracy | 0.8529 / 0.8750 | 0.8333 / 1.0000 |
| Importance MAE / Spearman | 1.5714 / 0.5192 | 2.2500 / −0.1494 |
| Confidence ECE | 0.1373 | 0.3357 |
| Source-verification accuracy | 1.0000 (5 scenarios) | 1.0000 (1 scenario) |

The dev comparison reported zero deltas versus the stored baseline. This is **non-regression evidence only**, not an absolute quality pass. Case-level pass/fail is the evaluator's full acceptance outcome, not classification accuracy or a pytest result: the dev run had 33/42 correct classifications but 28/42 overall case passes.

Holdout pair and clustering results are especially limited: its single pair is negative, and all eight predicted clusters are singletons. The reported ARI of 1.0 therefore does not demonstrate successful duplicate detection or generalization. The negative importance Spearman, 2.25 MAE, and 0.3357 ECE are additional weak holdout signals, not reliable population estimates at this sample size.

## Separate dev-only history and metric provenance

The master-side report describes a **dev-only historical comparison** of 26/42 to 28/42 case passes, macro-F1 0.4948 to 0.582, and multilingual-tag outcomes 0/2 to 2/2. These are development-set comparisons across different evaluation states; they are not holdout results and must not be read as the exact-SHA audit's baseline delta.

The archived pre-Phase-8 evidence supports the 26/42 and multilingual 0/2 findings, but its macro-F1 does not match the 0.4948 value: the stored `golden_dev` v1.1.0 baseline available before Phase 8 (run `eval-20261203T071642Z-2419b1ca`) records accuracy 0.7381 (31/42), macro-F1 0.5556, and multilingual-tag results 0/2. The contemporaneous [archived post-merge QA report](archive/POST_MERGE_QA_REPORT-a4beae65.md) records 26/42 case-level passes. The master-side [Phase 8 notes](../features/platform-intelligence.md) and report both state the earlier macro-F1 as 0.4948, but the underlying run/SHA for that value is not available in the committed evidence reviewed here. Accordingly, 0.4948 is retained as an **attributed historical report value, not an independently verified metric**; it is not silently substituted for the archived 0.5556 result.

The current stored dev baseline run `eval-20261203T084003Z-ec1064e8` records accuracy 0.7857 (33/42), macro-F1 0.5820, and multilingual-tag results 2/2. The later exact-SHA run listed above independently records 28/42 case passes and the same aggregate dev scores. The two `multilingual` cases are one Spanish earthquake and one French protest; with only two tagged examples and no populated language metadata in the dataset, 2/2 does not establish broad multilingual robustness.

## Observed weaknesses and limitations

- **Deduplication is precision-first in this evaluation, with low recall.** The dev result is TP 1, FP 0, FN 4, TN 5 across 10 pairs. The four missed positive pairs are pair-001 (Sendai earthquake), pair-002 (Kharkiv strike), pair-007 (Sutlej flood), and pair-009 (Kandrian earthquake). All five negative pairs were rejected, including two distinct Kenya flood incidents (pair-004), a different-category event in Nairobi (pair-005), and similar earthquakes in different countries (pair-003 and pair-008). Those hard negatives matter: a recall improvement must be assessed pair-by-pair so unrelated events are not merged. The 1.000 precision / 0.200 recall / 0.3333 F1 values are internally consistent; the 0.33 recall stated in the master-side version is not consistent with the committed baseline counts.
- **Geography misses:** dev-004 expected Vanuatu (VU) but returned no country; dev-023 expected Fiji (FJ) and dev-024 expected New Zealand (NZ), both unresolved; dev-013 was expected to remain unresolved but returned Singapore (SG); dev-029 expected Spain (ES) but returned France (FR). The Pacific-island misses are consistent with limited gazetteer coverage, while the SG and ES cases are false or wrong country resolutions.
- **Category disagreements:** dev-008 natural_disaster → severe_weather; dev-021 cyber_technology → environmental; dev-026 natural_disaster → other; dev-032 crime_public_safety → transportation; dev-036 transportation → severe_weather; dev-037 transportation → crime_public_safety; and dev-038 other → natural_disaster. This includes boundary confusion between disaster/weather and transport/public-safety categories, alongside other keyword-boundary misses.
- **Holdout failures:** three category disagreements (hold-003, hold-005, and hold-006) and one missing expected country-only US location (hold-004). All four are quality mismatches, not processing errors.
- The dev set is small and English-heavy; it includes one unreviewed case and only two multilingual-tagged cases. The holdout has eight cases and one source scenario. No product-owner acceptance thresholds were supplied for per-class recall, geography, calibration, deduplication, or importance ranking. No live workload, production provider, or unattended workflow was evaluated.

## Interpretation and release use

- **Evaluation plumbing:** PASS — both exact-SHA runs completed with zero processing errors and returned metrics.
- **Dev non-regression:** PASS — the exact-SHA comparison reported zero deltas against the stored baseline.
- **Absolute quality / release readiness:** FAIL for public or production release, unattended automation, and consequential decision use. Visible holdout weaknesses and small samples do not support a quality sign-off.
- **Permitted bounded use:** CONDITIONAL PASS only for isolated local/demo use with a human reviewing outputs and uncertainty/coverage caveats. Do not take automated action or make consequential decisions solely from these outputs.

Before any broader quality sign-off, adjudicate the unreviewed dev case, expand reviewed held-out examples across categories, languages, geographies, and positive duplicate pairs, and set acceptance thresholds. Preserve the holdout separation. This report does not change labels, thresholds, or evaluation code and does not claim that the evaluation establishes fitness for unattended or consequential decision use.
