"""Evaluation engine: run the real intelligence pipeline over golden
datasets and score the predictions against human ground truth.

The pipeline functions evaluated here are the exact ones ingestion
uses — `classify_article`, `extract_location`, `assess_severity`,
`assess_confidence`, `compare_articles`/`is_duplicate`,
`find_matching_event`, `assess_independence`. Expected labels are
never passed into any of them (no evaluation-data leakage).

Deterministic by construction: no network, no Ollama, no wall-clock
dependence in predictions (timestamps come from the dataset).
An alternative classifier can be injected (`classify_fn`) to compare
model/prompt configurations against the identical cases.
"""

from __future__ import annotations

import hashlib
import json
import time
import uuid
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

from ..config import settings
from ..intelligence.classification import classify_article
from ..intelligence.clustering import find_matching_event, haversine_distance_km
from ..intelligence.confidence import assess_confidence
from ..intelligence.deduplication import assess_independence, is_duplicate
from ..intelligence.geolocation import extract_location
from ..intelligence.importance import importance_from_severity
from ..intelligence.severity import assess_severity
from ..intelligence.taxonomy import TAXONOMY_VERSION
from . import metrics as metric_lib

DATASETS_DIR = Path(__file__).resolve().parents[2] / "evaluation" / "datasets"

SPLITS = {"dev": "golden_dev.json", "holdout": "golden_holdout.json"}


def load_dataset(split: str = "dev") -> dict:
    """Load a golden dataset by split name ('dev' or 'holdout')."""
    if split not in SPLITS:
        raise ValueError(f"Unknown dataset split: {split!r} (expected one of {sorted(SPLITS)})")
    import json

    path = DATASETS_DIR / SPLITS[split]
    with path.open(encoding="utf-8") as handle:
        return json.load(handle)


def dataset_summary(dataset: dict) -> dict:
    cases = dataset.get("cases", [])
    reviewed = sum(1 for c in cases if c.get("review", {}).get("status") == "reviewed")
    return {
        "dataset": dataset.get("dataset"),
        "version": dataset.get("version"),
        "split": dataset.get("split"),
        "cases": len(cases),
        "reviewed_cases": reviewed,
        "unreviewed_cases": len(cases) - reviewed,
        "duplicate_pairs": len(dataset.get("duplicate_pairs", [])),
        "source_scenarios": len(dataset.get("source_scenarios", [])),
    }


def _article(case: dict) -> dict:
    return {
        "title": case.get("title", ""),
        "description": case.get("description", ""),
        "publisher": case.get("publisher"),
        "publisher_domain": case.get("publisher_domain"),
        "url": case.get("url"),
        "published_at": case.get("published_at"),
    }


def _geo_outcome(expected: dict, predicted_country: str | None) -> tuple[bool, str]:
    """(correct, mode) for one case's geography."""
    expectation = expected.get("location_expectation", "located")
    expected_country = expected.get("event_country_code")
    if expectation == "unresolved":
        return (predicted_country is None, "unresolved")
    return (predicted_country == expected_country, expectation)


def run_evaluation(dataset: dict, config: dict | None = None, *, classify_fn=None) -> dict:
    """Execute the pipeline over a dataset and return a run record.

    The record is self-contained (config, metrics, per-case results,
    failures) so it can be persisted, exported, and compared without
    re-running anything.
    """
    started = time.perf_counter()
    classify = classify_fn or classify_article
    config = {
        "provider": "deterministic",
        "model": None,
        "model_version": None,
        "prompt_version": None,
        "taxonomy_version": TAXONOMY_VERSION,
        **(config or {}),
    }
    if classify_fn is not None:
        config.setdefault("provider", "custom")

    cases = list(dataset.get("cases", []))
    # A content digest makes a run traceable to the exact dataset payload,
    # including labels, duplicate pairs, source scenarios, and metadata.
    dataset_sha256 = hashlib.sha256(
        json.dumps(
            dataset, sort_keys=True, separators=(",", ":"), ensure_ascii=False
        ).encode("utf-8")
    ).hexdigest()
    config["dataset_sha256"] = dataset_sha256
    case_by_id = {case["id"]: case for case in cases}

    # Independent-publisher counts per cluster (real independence
    # assessment over the cluster's articles), used as confidence input.
    clusters: dict[str, list[dict]] = defaultdict(list)
    for case in cases:
        clusters[case.get("cluster_id")].append(case)
    independence_by_cluster: dict[str, dict] = {}
    for cluster_id, members in clusters.items():
        try:
            # Same call shape as production ingestion
            # (ingestion/service.py passes the configured syndication
            # domains so aggregators never count as independent).
            independence_by_cluster[cluster_id] = assess_independence(
                [_article(member) for member in members],
                settings.syndication_domain_set,
            ).as_dict()
        except Exception:  # noqa: BLE001 - a broken scenario must not kill the run
            independence_by_cluster[cluster_id] = {
                "independent_publishers": len({m.get("publisher") for m in members}),
                "syndicated_publishers": 0,
            }

    case_results: list[dict] = []
    durations_ms: list[float] = []
    y_true_cls: list[str] = []
    y_pred_cls: list[str] = []
    by_difficulty: dict[str, dict[str, int]] = defaultdict(lambda: {"total": 0, "correct": 0})
    geo_country_total = geo_country_correct = 0
    unresolved_total = unresolved_correct = 0
    coordinate_errors: list[float] = []
    coordinate_valid = coordinate_total = 0
    importance_expected: list[float] = []
    importance_predicted: list[float] = []
    calibration_confidences: list[float] = []
    calibration_outcomes: list[bool] = []
    failures: list[dict] = []

    # Incremental clustering simulation, in publication order.
    ordered = sorted(cases, key=lambda c: (c.get("published_at") or "", c["id"]))
    predicted_events: list[dict] = []
    predicted_cluster_by_case: dict[str, str] = {}

    for case in ordered:
        case_started = time.perf_counter()
        expected = case.get("expected", {})
        article = _article(case)
        errors: list[str] = []
        try:
            classification = classify(article)
            location = extract_location(
                f"{case.get('title', '')}. {case.get('description', '')}"
            ).as_dict()
            severity = assess_severity(
                category=classification.get("category"),
                subcategory=classification.get("subcategory"),
                location_precision=location.get("precision"),
                article_count=1,
            )
            predicted_importance = (
                importance_from_severity(severity["score"])
                if severity.get("score") is not None
                else None
            )
            independence = independence_by_cluster[case.get("cluster_id")]
            confidence = assess_confidence(
                independent_publishers=independence["independent_publishers"],
                syndicated_publishers=independence["syndicated_publishers"],
                total_articles=len(clusters[case.get("cluster_id")]),
                classification_confidence=classification.get("confidence"),
                location_precision=location.get("precision"),
            )
        except Exception as exc:  # noqa: BLE001 - record, never discard
            duration = (time.perf_counter() - case_started) * 1000
            durations_ms.append(duration)
            failure = {
                "case_id": case["id"],
                "status": "error",
                "errors": [f"pipeline_exception: {type(exc).__name__}: {exc}"],
            }
            case_results.append(failure)
            failures.append(failure)
            continue

        duration = (time.perf_counter() - case_started) * 1000
        durations_ms.append(duration)

        predicted_category = classification.get("category")
        category_correct = predicted_category == expected.get("category")
        y_true_cls.append(expected.get("category"))
        y_pred_cls.append(predicted_category)
        bucket = by_difficulty[case.get("difficulty", "unknown")]
        bucket["total"] += 1
        bucket["correct"] += int(category_correct)

        geo_correct, geo_mode = _geo_outcome(expected, location.get("country_code"))
        if geo_mode == "unresolved":
            unresolved_total += 1
            unresolved_correct += int(geo_correct)
        else:
            geo_country_total += 1
            geo_country_correct += int(geo_correct)

        # Coordinate validity + error (only where both sides locate
        # precisely enough for distance to be meaningful).
        if location.get("latitude") is not None and location.get("longitude") is not None:
            coordinate_total += 1
            if -90 <= location["latitude"] <= 90 and -180 <= location["longitude"] <= 180:
                coordinate_valid += 1
            if (
                expected.get("latitude") is not None
                and location.get("precision") in {"exact", "city", "approximate"}
            ):
                coordinate_errors.append(
                    haversine_distance_km(
                        expected["latitude"], expected["longitude"],
                        location["latitude"], location["longitude"],
                    )
                )

        if predicted_importance is not None and expected.get("importance") is not None:
            importance_expected.append(float(expected["importance"]))
            importance_predicted.append(float(predicted_importance))

        outcome_correct = bool(category_correct and geo_correct)
        if confidence.get("score") is not None:
            calibration_confidences.append(float(confidence["score"]))
            calibration_outcomes.append(outcome_correct)

        # Clustering: match against previously predicted events. The
        # candidate carries the same fields a stored event would have
        # in production (title, summary, category, geography with its
        # precision, time) — the matcher reads all of them.
        event_view = {
            "title": case.get("title"),
            "summary": case.get("description"),
            "category": predicted_category,
            "country_code": location.get("country_code"),
            "latitude": location.get("latitude"),
            "longitude": location.get("longitude"),
            "location_precision": location.get("precision"),
            "event_time": case.get("published_at"),
        }
        match = find_matching_event(event_view, predicted_events)
        if match is not None:
            predicted_cluster_by_case[case["id"]] = match["cluster_label"]
        else:
            label = f"pred-{len(predicted_events) + 1}"
            predicted_cluster_by_case[case["id"]] = label
            predicted_events.append({**event_view, "cluster_label": label})

        if not category_correct:
            errors.append(
                f"category: expected {expected.get('category')}, got {predicted_category}"
            )
        if not geo_correct:
            errors.append(
                f"geography: expected {expected.get('event_country_code')} "
                f"({geo_mode}), got {location.get('country_code')}"
            )

        result = {
            "case_id": case["id"],
            "status": "passed" if not errors else "failed",
            "tags": case.get("tags", []),
            "difficulty": case.get("difficulty"),
            "review_status": case.get("review", {}).get("status", "unreviewed"),
            "predicted": {
                "category": predicted_category,
                "subcategory": classification.get("subcategory"),
                "classification_confidence": classification.get("confidence"),
                "country_code": location.get("country_code"),
                "city": location.get("city"),
                "latitude": location.get("latitude"),
                "longitude": location.get("longitude"),
                "precision": location.get("precision"),
                "severity": severity.get("score"),
                "importance": predicted_importance,
                "confidence": confidence.get("score"),
            },
            "expected": expected,
            "errors": errors,
            "duration_ms": round(duration, 3),
        }
        case_results.append(result)
        if errors:
            failures.append(result)

    # Deduplication pairs.
    pair_decisions: list[tuple[bool, bool]] = []
    pair_results: list[dict] = []
    for pair in dataset.get("duplicate_pairs", []):
        left = case_by_id.get(pair["a_id"])
        right = case_by_id.get(pair["b_id"])
        if left is None or right is None:
            pair_results.append({**pair, "status": "skipped", "reason": "case not found"})
            continue
        try:
            predicted_duplicate = bool(is_duplicate(_article(left), _article(right)))
        except Exception as exc:  # noqa: BLE001
            pair_results.append({**pair, "status": "error", "reason": str(exc)})
            continue
        pair_decisions.append((bool(pair["expected_duplicate"]), predicted_duplicate))
        pair_results.append({
            **pair,
            "status": "passed" if predicted_duplicate == pair["expected_duplicate"] else "failed",
            "predicted_duplicate": predicted_duplicate,
        })

    # Source verification scenarios.
    source_results: list[dict] = []
    source_exact = 0
    for scenario in dataset.get("source_scenarios", []):
        try:
            assessment = assess_independence(
                scenario.get("articles", []), settings.syndication_domain_set
            ).as_dict()
            ok = (
                assessment["independent_publishers"] == scenario["expected_independent_publishers"]
                and assessment["syndicated_publishers"] == scenario["expected_syndicated_publishers"]
            )
        except Exception as exc:  # noqa: BLE001
            source_results.append({**scenario, "status": "error", "reason": str(exc)})
            continue
        source_exact += int(ok)
        source_results.append({
            "id": scenario["id"],
            "status": "passed" if ok else "failed",
            "predicted_independent_publishers": assessment["independent_publishers"],
            "predicted_syndicated_publishers": assessment["syndicated_publishers"],
            "expected_independent_publishers": scenario["expected_independent_publishers"],
            "expected_syndicated_publishers": scenario["expected_syndicated_publishers"],
        })

    true_cluster_labels = [case.get("cluster_id") for case in ordered]
    pred_cluster_labels = [predicted_cluster_by_case[case["id"]] for case in ordered]

    # Per-tag outcomes: difficult-case classes (syndication,
    # multilingual, similar-but-distinct, ...) must be visible on
    # their own — aggregate accuracy hides exactly the failures the
    # golden set exists to catch.
    by_tag: dict[str, dict] = {}
    for result in case_results:
        for tag in result.get("tags") or []:
            bucket = by_tag.setdefault(tag, {"cases": 0, "passed": 0})
            bucket["cases"] += 1
            bucket["passed"] += int(result["status"] == "passed")
    for bucket in by_tag.values():
        bucket["pass_rate"] = (
            round(bucket["passed"] / bucket["cases"], 4) if bucket["cases"] else None
        )

    classification = metric_lib.classification_metrics(y_true_cls, y_pred_cls)
    classification["by_difficulty"] = {
        level: {
            "total": counts["total"],
            "correct": counts["correct"],
            "accuracy": round(counts["correct"] / counts["total"], 4) if counts["total"] else 0.0,
        }
        for level, counts in sorted(by_difficulty.items())
    }

    coordinate_errors_sorted = sorted(coordinate_errors)
    geo = {
        "country_accuracy": round(geo_country_correct / geo_country_total, 4) if geo_country_total else None,
        "country_cases": geo_country_total,
        "unresolved_accuracy": round(unresolved_correct / unresolved_total, 4) if unresolved_total else None,
        "unresolved_cases": unresolved_total,
        "coordinate_validity": round(coordinate_valid / coordinate_total, 4) if coordinate_total else None,
        "coordinate_error_km": {
            "count": len(coordinate_errors),
            "median": round(coordinate_errors_sorted[len(coordinate_errors_sorted) // 2], 2) if coordinate_errors else None,
            "mean": round(sum(coordinate_errors) / len(coordinate_errors), 2) if coordinate_errors else None,
        },
    }

    elapsed = time.perf_counter() - started
    passed = sum(1 for r in case_results if r["status"] == "passed")
    failed = sum(1 for r in case_results if r["status"] == "failed")
    errored = sum(1 for r in case_results if r["status"] == "error")

    record = {
        "run_id": f"eval-{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}-{uuid.uuid4().hex[:8]}",
        "executed_at": datetime.now(timezone.utc).isoformat(),
        "dataset": {**dataset_summary(dataset), "sha256": dataset_sha256},
        "config": config,
        "counts": {
            "total": len(case_results),
            "passed": passed,
            "failed": failed,
            "errors": errored,
            "skipped": 0,
        },
        "duration_seconds": round(elapsed, 3),
        "metrics": {
            "classification": classification,
            "by_tag": dict(sorted(by_tag.items())),
            "deduplication": metric_lib.pair_decision_metrics(pair_decisions),
            "clustering": metric_lib.pairwise_clustering_metrics(true_cluster_labels, pred_cluster_labels),
            "geography": geo,
            "importance": metric_lib.importance_metrics(importance_expected, importance_predicted),
            "confidence_calibration": metric_lib.calibration_metrics(
                calibration_confidences, calibration_outcomes
            ),
            "source_verification": {
                "scenarios": len(source_results),
                "exact_matches": source_exact,
                "accuracy": round(source_exact / len(source_results), 4) if source_results else None,
            },
            "performance": metric_lib.timing_summary(durations_ms),
        },
        "case_results": case_results,
        "pair_results": pair_results,
        "source_results": source_results,
        "failures": failures,
    }
    return record


def compare_runs(baseline: dict, candidate: dict) -> dict:
    """Metric-by-metric delta between two run records (or a baseline
    file with the same `metrics` shape). Positive delta = candidate
    higher. Regression flags use the thresholds stored alongside the
    baseline; see docs for the approval process to update them."""
    def pick(record: dict, *path: str):
        node = record.get("metrics", record)
        for key in path:
            if not isinstance(node, dict):
                return None
            node = node.get(key)
        return node

    tracked = {
        "classification_macro_f1": ("classification", "macro_f1"),
        "classification_accuracy": ("classification", "accuracy"),
        "deduplication_f1": ("deduplication", "f1"),
        "deduplication_precision": ("deduplication", "precision"),
        "clustering_pairwise_f1": ("clustering", "pairwise_f1"),
        "geography_country_accuracy": ("geography", "country_accuracy"),
        "geography_unresolved_accuracy": ("geography", "unresolved_accuracy"),
        "importance_mae": ("importance", "mae"),
        "confidence_ece": ("confidence_calibration", "ece"),
        "confidence_brier": ("confidence_calibration", "brier_score"),
        "source_verification_accuracy": ("source_verification", "accuracy"),
    }
    # Metrics where lower is better. ECE remains reported, but is not a CI
    # gate for this 42-case set: ten-bin ECE is highly sensitive to binning
    # and the confidence score is explicitly an evidence score, not a truth
    # probability. Brier is currently only a non-regression proxy, not a valid
    # probability-calibration gate until score semantics and labels are approved.
    lower_is_better = {"importance_mae", "confidence_brier"}

    deltas: dict[str, dict] = {}
    for name, path in tracked.items():
        base_value = pick(baseline, *path)
        cand_value = pick(candidate, *path)
        delta = (
            round(cand_value - base_value, 4)
            if isinstance(base_value, (int, float)) and isinstance(cand_value, (int, float))
            else None
        )
        deltas[name] = {"baseline": base_value, "candidate": cand_value, "delta": delta}

    thresholds = (baseline.get("regression_thresholds") or {}) if isinstance(baseline, dict) else {}
    regressions: list[dict] = []
    for name, info in deltas.items():
        if info["delta"] is None:
            continue
        allowed = thresholds.get(name)
        if allowed is None:
            continue
        worsened = -info["delta"] if name not in lower_is_better else info["delta"]
        if worsened > allowed:
            regressions.append({
                "metric": name,
                "baseline": info["baseline"],
                "candidate": info["candidate"],
                "delta": info["delta"],
                "allowed_worsening": allowed,
            })

    return {
        "baseline_run_id": baseline.get("run_id"),
        "candidate_run_id": candidate.get("run_id"),
        "deltas": deltas,
        "regressions": regressions,
        "regression_detected": bool(regressions),
    }
