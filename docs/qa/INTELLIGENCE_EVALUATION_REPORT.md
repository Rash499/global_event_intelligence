# Intelligence evaluation report

**Target:** `dc11ca43ae71dfcf13aee8d9f291759ec974b9ce`. **Disposition: FAIL for unattended or consequential decision use; CONDITIONAL only for human-reviewed decision support.** The deterministic evaluator completes without processing errors, but its absolute scores—especially the eight-case holdout—do not establish production fitness.

## Method and datasets

Ran `backend/scripts/run_evaluation.py --compare-baseline` against `golden_dev` and `--dataset holdout` against `golden_holdout`, using the deterministic provider (no LLM/Ollama or live provider). Outputs were run IDs `eval-20261203T150801Z-281ee17f` and `eval-20261203T150801Z-2536be66`. The local JSON outputs and an extracted metric summary are recorded under [`evidence/intelligence-evaluation-summary-dc11ca43.json`](evidence/intelligence-evaluation-summary-dc11ca43.json); raw per-case JSON remains outside the repository in `/tmp` to avoid committing generated datasets.

## Results

| Metric | Dev `golden_dev` v1.1.0 | Holdout `golden_holdout` v1.0.0 |
|---|---:|---:|
| Cases / review status | 42; 41 reviewed, 1 unreviewed | 8; all reviewed |
| Overall case outcomes | 28 pass, 14 fail, 0 processing errors | 4 pass, 4 fail, 0 processing errors |
| Classification accuracy | 0.7857 (33/42) | 0.625 (5/8) |
| Classification macro-F1 | 0.5820 | 0.4545 |
| Deduplication F1 | 0.3333 (precision 1.00, recall 0.20) | 0.0000 (only one negative pair; no positive duplicate pair) |
| Clustering pairwise F1 / ARI | 0.3636 / 0.3604 | 0.0000 / 1.0000 (eight singleton clusters; pairwise metric has no positive pair) |
| Geography country / unresolved accuracy | 0.8529 / 0.8750 | 0.8333 / 1.0000 |
| Importance MAE / Spearman | 1.5714 / 0.5192 | 2.2500 / −0.1494 |
| Confidence ECE | 0.1373 | 0.3357 |
| Source-verification accuracy | 1.0000 (5 scenarios) | 1.0000 (1 scenario) |

The dev comparison reported **zero delta** versus the stored baseline on the compared metrics. This is a non-regression result only; the absolute dev score remains 28/42 case passes and weak deduplication/clustering performance. Case-level pass status is distinct from classification accuracy (a case may pass or fail other location/importance criteria even when its category is correct).

## Observed miss patterns and data-quality caveats

- Dev has 14 case-level quality misses, including category disagreements, geography/unresolved-location mismatches, and importance errors. The held-out four failures include two category disagreements, one missing expected US country-only location, and one category disagreement. These are output mismatches, not pytest failures or processing crashes.
- Holdout classification macro-F1 is 0.4545; importance Spearman is negative (−0.1494), MAE is 2.25, and ECE is 0.3357. This is not a strong calibration/ranking signal.
- The holdout has only eight cases, one duplicate pair (negative only), and one source scenario. Deduplication/clustering metrics at this sample size are not reliable evidence of generalization; ARI 1.0 here reflects eight singleton clusters, not successful merge detection.
- Dev contains one unreviewed case. Two examples tagged `multilingual` have `language: null`; the tag outcomes (2/2) therefore do not demonstrate robust multilingual input handling.
- Dataset balance is limited (including a large natural-disaster share in dev), and there is no product-owner acceptance threshold for per-class recall, geography precision, confidence calibration, deduplication, or importance ranking.

## Interpretation and release use

- **Functional evaluation plumbing:** PASS (both runs completed with zero processing errors and persisted/returned metrics).
- **Non-regression vs stored dev baseline:** PASS (reported deltas were zero).
- **Absolute quality:** FAIL for unattended automation or consequential use; no agreed acceptance threshold was supplied, and held-out misses remain material.
- **Permitted bounded use:** human-reviewed exploratory decision support only, with uncertainty/coverage caveats visible and no automated action based solely on the model output.

No thresholds, labels, or evaluation code were changed. Required next steps are to adjudicate the unreviewed dev case, preserve holdout separation, expand reviewed held-out examples across categories/languages/geographies, and set acceptance thresholds before any quality sign-off. This audit did not tune the model or change labels to improve scores.