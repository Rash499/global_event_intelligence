# Intelligence Evaluation Report

## Method and dataset

Evaluation was run against the active branch using `backend/scripts/run_evaluation.py`, which the source documents as deterministic/offline. No Ollama, network provider, persistence option, or baseline-writing option was enabled. JSON output was written only to `/tmp`.

Datasets: `golden_dev` v1.0.0 has 24 cases (23 reviewed, 1 unreviewed), 6 duplicate pairs, and 5 source scenarios; `golden_holdout` v1.0.0 has 8 reviewed cases, 1 duplicate pair, and 1 source scenario. These are small evaluation sets; metrics have material sampling uncertainty.

## Results

| Metric | Dev (24 cases) | Holdout (8 cases) |
|---|---:|---:|
| Cases passed / failed / processing errors | **16 / 8 / 0** | **4 / 4 / 0** |
| Classification accuracy | 0.8333 | 0.6250 |
| Classification macro-F1 | 0.6718 | 0.4545 |
| Deduplication precision / recall / F1 | 1.0000 / 0.3333 / 0.5000 | 0.0000 / 0.0000 / 0.0000 |
| Clustering pairwise F1 / ARI | 0.4000 / 0.3965 | 0.0000 / 1.0000 |
| Geography country accuracy | 0.7895 | 0.8333 |
| Geography unresolved accuracy | 0.8000 | 1.0000 |
| Importance MAE / Spearman | 1.2917 / 0.7564 | 2.2500 / -0.1494 |
| Confidence ECE | 0.1869 | 0.3357 |
| Source-verification accuracy | 1.0000 (5 scenarios) | 1.0000 (1 scenario) |
| Per-case evaluation time, mean / p95 | 10.13 / 17.679 ms | 9.993 / 42.887 ms |

The dev run's `--compare-baseline` gate exited 0 and reported **zero delta** for all configured regression metrics. This means the measured result matched the stored baseline, not that all labels were correct. The holdout command was a measurement run; it did not compare to a baseline or impose an acceptance threshold.

## Observed quality misses

Dev failures included category disagreements (for example, natural disaster vs severe weather; international relations vs political development; a cyber-technology case predicted environmental) and geography misses (including expected Vanuatu, Fiji, and New Zealand locations that were unresolved, plus a located event predicted as Singapore when the label expected unresolved). One failing dev case, `dev-021`, is unreviewed and should not be used as settled ground truth without adjudication.

Holdout failures included three category disagreements and one expected country-only geography result that was unresolved. The holdout sample is very small; its 0.0 dedupe F1 represents one duplicate pair, not a broad statistical estimate.

The dev set's coordinate-error mean was **796.13 km** while its median was **0.39 km**, indicating a severe outlier despite accurate typical cases. Importance exact accuracy was 0.1667 in dev and 0.25 in holdout. These metrics matter if the scores are consumed as precise operational rankings.

## Interpretation

- The deterministic baseline is reproducible and no processing exception occurred, but the absolute error rate remains material: 8/24 dev and 4/8 holdout cases did not meet all expected labels.
- Strong source-verification accuracy is based on only five dev and one holdout scenario.
- False negatives in deduplication/clustering and geography resolution are visible; no root cause has been isolated by this audit. Do not silently tune labels, thresholds, or datasets to improve scores.
- Do not use these results as evidence that the system is fit for unattended risk classification, event location, or importance prioritization. Human review is recommended for consequential use until the gaps are understood and acceptance thresholds are agreed.

## Reproduction

From `backend` with the project virtualenv:

```sh
ENVIRONMENT=test DEMO_DATA_ENABLED=false SCHEDULER_ENABLED=false OLLAMA_ENABLED=false RAG_ENABLED=false .venv/bin/python scripts/run_evaluation.py --dataset dev --json /tmp/gei-active-eval-dev.json --compare-baseline
ENVIRONMENT=test DEMO_DATA_ENABLED=false SCHEDULER_ENABLED=false OLLAMA_ENABLED=false RAG_ENABLED=false .venv/bin/python scripts/run_evaluation.py --dataset holdout --json /tmp/gei-active-eval-holdout.json
```

Observed run IDs began `eval-20261203T092521Z-...`; these are tool-generated timestamps and demonstrate the runner/container clock discrepancy noted in the strategy report. Neither command persisted results or changed the baseline.
