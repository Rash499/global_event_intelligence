# Intelligence Evaluation Report

**Date:** 2026-12-03 · **Dataset:** `golden_dev` v1.1.0 (42 cases,
10 duplicate pairs, fixed seed; holdout untouched).
**Command (executed):** `backend/.venv/bin/python scripts/run_evaluation.py --compare-baseline`

## Results (candidate == stored baseline; zero regressions)
| Metric | Audit era (26/42) | Current |
|---|---|---|
| Cases passed | 26/42 | **28/42** |
| Classification accuracy | — | 0.7857 |
| Classification macro-F1 | 0.4948 | 0.582 |
| Dedup precision / recall / F1 | — / 0.2 / — | 1.0 / 0.33 / 0.3333 |
| Clustering pairwise F1 / ARI | — | 0.3636 / 0.3604 |
| Geography country accuracy | — | 0.8529 |
| Geography unresolved accuracy | — | 0.875 |
| Multilingual tag | 0/2 | **2/2** (ES earthquake, FR protest) |
| Importance MAE / Spearman | — | 1.5714 / 0.5192 |
| Confidence ECE | — | 0.1373 |
| Source verification accuracy | — | 1.0 |

## Known weaknesses (documented, with rationale)
- **Deduplication recall (0.33).** The four missed pairs are
  paraphrase-grade duplicates (e.g. USGS-style “M 6.3 – 42km SSW of
  Kandrian” vs “Strong earthquake strikes off the Papua New Guinea
  coast”). The golden set deliberately contains near-identical
  *distinct*-event negatives (two different Kenya flood events)
  which any country+category+time loosening would merge — violating
  the platform's core “linked, never merged” rule. The deterministic
  matcher therefore stays precision-first (1.0). Recall improvement
  requires semantic similarity with per-pair evaluation, and is
  recorded as future work, not a silent threshold change.
- **Geography misses (dev-004/013/023/024/029):** Vanuatu/Fiji/NZ
  located cases resolve to none; one ES case resolves FR. Gazetteer
  coverage for Pacific island states is the limiting factor.
- **Category confusion (dev-008/021/026/032/036/037/038):**
  boundary classes (natural_disaster vs severe_weather;
  transportation vs crime_public_safety) remain keyword-boundary
  limited.

## Methodology & limits
Deterministic harness, no network/Ollama; metrics computed by
`app/evaluation/metrics.py` (pair-decision P/R/F1, pairwise
clustering, calibration ECE). The dev set is small (42 cases) and
English-heavy with ES/FR representation; scores are regression
signals, not ground-truth accuracy claims. Baseline file:
`backend/evaluation/baselines/dev-baseline.json`.
