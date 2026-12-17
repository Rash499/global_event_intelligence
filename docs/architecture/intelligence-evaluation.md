# Intelligence Evaluation

Status: `IMPLEMENTED` (Phase 4). Reproducible, offline evaluation of
the intelligence pipeline against versioned golden datasets. No live
providers, no Ollama, no network — the same functions ingestion uses
are executed directly, so CI can evaluate deterministically.

## Architecture

```
backend/evaluation/datasets/     golden datasets (JSON) + CHANGELOG.md
backend/evaluation/baselines/    dev-baseline.json (human-approved)
backend/app/evaluation/
  engine.py    run_evaluation(): pipeline over cases -> run record
               compare_runs(): metric deltas + regression flags
  metrics.py   pure-stdlib metric implementations (unit-tested)
  store.py     append-only persistence (migration 13 tables)
backend/app/api/evaluation.py    /api/evaluation/* (runs are admin-only)
backend/scripts/run_evaluation.py  CLI (run / persist / baseline / compare)
frontend EvaluationView          workspace > Intelligence > Evaluation
```

Pipeline functions under evaluation (never reimplemented):
`classify_article`, `extract_location`, `assess_severity` +
`importance_from_severity`, `assess_confidence`, `is_duplicate`,
`find_matching_event`/`compare_events`, `assess_independence`
(called with `settings.syndication_domain_set`, exactly as
`ingestion/service.py` calls it). Candidates carry the same fields a
stored production event has (title, summary, category, geography
with precision, time). Expected labels are **never** passed into the
pipeline — pinned by
`test_engine_never_receives_expected_labels`.

## Datasets

| File | Split | Cases | Purpose |
| --- | --- | --- | --- |
| `datasets/golden_dev.json` | development v1.1.0 | 42 articles, 10 duplicate pairs, 5 source scenarios (41 reviewed; 1 unreviewed) | ordinary development + CI regression gate |
| `datasets/golden_holdout.json` | held_out v1.0.0 | 8 articles, 1 negative pair, 1 source scenario | measurement only — **never tune against it** |

Case fields: `id`, `difficulty` (easy/medium/hard), article
(title/description/publisher/domain/published_at/url), `expected`
(category, event_country_code, optional lat/lon,
`location_expectation` = located/country_only/unresolved, importance
0–10 human reference), `cluster_id` (ground-truth grouping),
optional `duplicate_group`, and `review` ({status, reviewed_by,
notes}). Version history and every label correction:
`datasets/CHANGELOG.md`.

### Ground-truth methodology and human review

- Labels are human-authored *before* looking at system output for
  that case. Two label corrections during dataset creation
  (dev-017 wildfire, dev-024 bakery) were made on documented
  human-taxonomy grounds **before the first baseline existed** and
  are recorded in the changelog and per-case notes.
- Every case carries a review status. Unreviewed cases (dev-021 at
  v1.0.0) are counted and reported separately in dataset summaries
  and run results; they are never silently treated as reviewed.
- An AI model must never mark its own predictions as ground truth.
  Label changes require a dataset version bump, a changelog entry,
  and human approval of the diff (HIGH-risk-adjacent: treat like a
  scoring change under
  [../engineering/change-management.md](../engineering/change-management.md)).
- Dataset growth process: add cases with the same schema, prefer
  real failure patterns (redacted/synthetic text), assign difficulty
  and review status, bump the version, record in the changelog.

## Metrics (definitions)

- **Classification**: accuracy, per-class precision/recall/F1, macro
  and weighted F1, confusion matrix, most-confused pairs, accuracy
  by difficulty. Single-label, matching the taxonomy (the system
  assigns one category per article).
- **Deduplication**: precision/recall/F1, false-positive/negative
  rates over labelled article pairs (`deduplication.is_duplicate`).
  Note: production ingestion additionally matches articles to events
  (`find_matching_event`); the pair metric isolates the article-level
  verdict.
- **Clustering**: incremental assignment in publication order via
  `find_matching_event`. Pairwise precision/recall/F1, cluster
  purity, Adjusted Rand Index.
- **Geography**: event-country accuracy (located/country-only
  cases), unresolved-handling accuracy (system must return no
  country where ground truth has none), coordinate validity
  (lat −90..90, lon −180..180), and haversine coordinate error
  (median/mean km) where ground-truth coordinates exist and the
  prediction is precise (exact/city/approximate). Country-precision
  predictions are excluded from distance scoring — a display anchor
  is not an incident location. **Actor countries are recorded in
  case notes but not scored**: the pipeline does not extract actors,
  and the framework does not pretend otherwise.
- **Importance**: MAE/RMSE against human 0–10 references, Spearman
  rank correlation, exact/within-one accuracy, band accuracy
  (low 0–3, medium 4–6, high 7–10).
- **Confidence calibration**: the binary outcome is "category AND geography
  both correct"; the score is `assess_confidence` using the cluster's real
  independent-publisher count. Reports ECE, Brier score, and 10 reliability
  bins. The score is evidence/corroboration strength, **not** a calibrated
  probability of truth. ECE and Brier are descriptive comparisons to the
  evaluator's joint correctness outcome, not evidence of probability calibration;
  in particular, Brier's proper-scoring interpretation requires forecast
  probabilities. Neither metric is an absolute calibration acceptance test.
  The CI currently uses Brier as a non-regression proxy with the stored 0.03
  tolerance, but that does not resolve this construct mismatch. See
  `docs/qa/CONFIDENCE_CALIBRATION_STUDY.md` for the required independent study
  and the decision needed before any score remapping.
- **Source verification**: exact-match rate on scenarios (single
  publisher, independent publishers, aggregator copies — excluded
  from both counts by design, true republication = syndicated,
  same-publisher repeats).
- **Performance**: per-case processing time (mean/median/p95) —
  measured, not assumed. The only non-deterministic part of a run.

## Runs, history, comparison

- A run record has a unique `run_id`, timestamp, dataset
  name/version/split and canonical-content SHA-256 (covering cases,
  labels, pairs, scenarios and dataset metadata), config (provider, model, prompt version,
  taxonomy version), counts (passed/failed/errors — failures are
  stored, never discarded), duration, full metrics, and per-case
  results (predicted vs expected + failure explanations).
- Persistence: `evaluation_runs` + `evaluation_case_results`
  (migration 13, additive). Append-only; stored runs are never
  overwritten. Article text is not duplicated into the DB.
- APIs: `POST /api/evaluation/runs` (admin; body `{"dataset":
  "dev"|"holdout"}`, held-out responses carry a warning),
  `GET /api/evaluation/runs`, `GET /api/evaluation/runs/{id}`,
  `GET /api/evaluation/runs/{id}/failures`,
  `GET /api/evaluation/compare?baseline=&candidate=`,
  `GET /api/evaluation/runs/{id}/export?format=json|csv`,
  `GET /api/evaluation/datasets`.
- The dashboard (workspace → Intelligence → Evaluation) renders only
  persisted run data: dataset inventory with review coverage, run
  history, metric overview, per-category classification table,
  most-confused pairs, failed cases, run comparison, CSV/JSON
  export. Empty history renders an explicit empty state.

## Model and prompt comparison

`run_evaluation(..., classify_fn=...)` accepts an alternative
classifier (e.g. an Ollama-backed one) and `config` records
provider/model/prompt version, so two runs over identical cases are
comparable via `/api/evaluation/compare`. No paid AI dependency
exists; ordinary CI always uses the deterministic classifier.
Nothing is auto-promoted: a better candidate still needs human
approval under the change-management gates.

## Regression detection and baselines

- `backend/evaluation/baselines/dev-baseline.json` holds measured
  baseline metrics plus allowed-worsening thresholds. The measured values
  remain untouched; the calibration regression gate uses Brier score
  (`confidence_brier: 0.03`) rather than ten-bin ECE. This gate-method change
  followed review of the 42-case results: candidate ECE rose from 0.1516 to
  0.3367 while Brier improved from 0.2080 to 0.1610; holdout ECE and Brier
  were unchanged (0.4471 and 0.2119). The ECE remains visible and is not
  represented as fixed. See current QA report for run IDs and caveats.
- CI gate: `test_dev_evaluation_does_not_regress_beyond_baseline`
  (in `backend/tests/test_evaluation.py`) runs the dev evaluation on
  every backend test run and gates every metric with an explicit tolerance;
  confidence uses Brier because the small, ten-bin ECE estimate is unstable.
- Updating the baseline is a **human-approved** act: regenerate,
  review the metric diff in the PR, and record why. Never edit the
  baseline just to make a failing test pass — that is the
  intelligence equivalent of weakening a test.
- LLM-dependent evaluation (if ever added) belongs in a separately
  configured workflow; ordinary PRs must never depend on a running
  local model.

## Historical baseline results (measured 2026-11-29, dataset v1.0.0)

These values refer only to the earlier 24-case development dataset and are retained as history; they are not current results for v1.1.0.

Development (24 cases): classification accuracy **0.833**, macro F1
**0.672**; dedup precision 1.00 / recall 0.333 / F1 0.50; clustering
pairwise F1 0.40, ARI 0.397, purity 1.00; country accuracy 0.789,
unresolved accuracy 0.80; coordinate error median 0.39 km (mean
796 km — two wrong-city predictions dominate); importance MAE 1.29,
Spearman 0.756, band accuracy 0.708; ECE 0.187, Brier 0.245; source
verification 5/5.

Known weaknesses the baseline honestly records (findings, not to be
fixed by editing labels): floods scored as severe_weather
(dev-008); treaty signing as political_development (dev-014);
Vanuatu/Fiji/Wellington absent from effective gazetteer results
(dev-004/023/024); Malacca collision assigned Singapore (dev-013);
Japan→Sri Lanka investment assigned Sri Lanka + transportation
(dev-012); rewritten-headline duplicates missed by the article-level
verdict (pairs 001/002).

Held-out (8 cases, measured once, not tuned): accuracy 0.625, macro
F1 0.455, country accuracy 0.833, unresolved 1.00, importance MAE
2.25 (Spearman −0.149 — 8 cases, treat as noise-level evidence),
ECE 0.336, source 1/1, clustering pairwise F1 0.0 (no true positive
pairs exist in the set; ARI 1.00).

## Commands

```bash
cd backend
.venv/bin/python scripts/run_evaluation.py                    # dev run, printed report
.venv/bin/python scripts/run_evaluation.py --dataset holdout  # held-out measurement
.venv/bin/python scripts/run_evaluation.py --persist          # also store in the app DB
.venv/bin/python scripts/run_evaluation.py --compare-baseline # regression check vs baseline
.venv/bin/python scripts/run_evaluation.py --json run.json    # full run record to file
.venv/bin/python scripts/run_evaluation.py --write-baseline   # HUMAN-APPROVED baseline refresh
.venv/bin/python -m pytest -q tests/test_evaluation.py        # engine + metrics + API tests
```
