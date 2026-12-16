"""Intelligence evaluation framework tests (Phase 4).

Metrics are pinned against hand-computed examples; the engine is
run end-to-end over the golden datasets; the API is exercised
through the real router with the isolated test database. Everything
is deterministic and offline — no providers, no Ollama.
"""

from __future__ import annotations

import pytest

from app.evaluation import metrics as metric_lib
from app.evaluation.engine import (
    compare_runs,
    dataset_summary,
    load_dataset,
    run_evaluation,
)


# ----------------------------------------------------------------------
# Metrics (hand-computed expectations)
# ----------------------------------------------------------------------

def test_classification_metrics_hand_computed():
    result = metric_lib.classification_metrics(
        ["a", "a", "b", "b"], ["a", "b", "b", "b"]
    )
    assert result["accuracy"] == 0.75
    assert result["confusion_matrix"]["a"] == {"a": 1, "b": 1}
    assert result["per_class"]["a"]["recall"] == 0.5
    assert result["per_class"]["b"]["precision"] == round(2 / 3, 4)
    assert result["most_confused"] == [
        {"expected": "a", "predicted": "b", "count": 1}
    ]


def test_pair_decision_metrics_hand_computed():
    result = metric_lib.pair_decision_metrics(
        [(True, True), (True, False), (False, True), (False, False)]
    )
    assert (result["tp"], result["fn"], result["fp"], result["tn"]) == (1, 1, 1, 1)
    assert result["precision"] == 0.5
    assert result["recall"] == 0.5
    assert result["false_positive_rate"] == 0.5


def test_pairwise_clustering_perfect_and_disjoint():
    perfect = metric_lib.pairwise_clustering_metrics(
        ["x", "x", "y"], ["a", "a", "b"]
    )
    assert perfect["pairwise_f1"] == 1.0
    assert perfect["adjusted_rand_index"] == 1.0
    assert perfect["purity"] == 1.0

    merged = metric_lib.pairwise_clustering_metrics(
        ["x", "x", "y"], ["a", "a", "a"]
    )
    assert merged["pairwise_precision"] < 1.0
    assert merged["pairwise_recall"] == 1.0


def test_importance_metrics_hand_computed():
    result = metric_lib.importance_metrics([2.0, 5.0, 9.0], [3.0, 5.0, 7.0])
    assert result["mae"] == 1.0
    assert result["exact_accuracy"] == round(1 / 3, 4)
    assert result["within_one_accuracy"] == round(2 / 3, 4)
    assert result["spearman"] == 1.0  # same ordering


def test_calibration_metrics_extremes():
    confident_right = metric_lib.calibration_metrics([1.0, 1.0], [True, True])
    assert confident_right["ece"] == 0.0
    assert confident_right["brier_score"] == 0.0

    confident_wrong = metric_lib.calibration_metrics([1.0], [False])
    assert confident_wrong["ece"] == 1.0
    assert confident_wrong["brier_score"] == 1.0


# ----------------------------------------------------------------------
# Engine over the golden datasets
# ----------------------------------------------------------------------

def test_dev_dataset_evaluation_is_complete_and_deterministic():
    dataset = load_dataset("dev")
    first = run_evaluation(dataset)
    second = run_evaluation(dataset)

    assert first["counts"]["total"] == len(dataset["cases"]) == 42
    assert len(first["dataset"]["sha256"]) == 64
    assert first["dataset"]["sha256"] == second["dataset"]["sha256"]
    assert first["counts"]["errors"] == 0
    # Failed cases are recorded, never silently discarded.
    assert first["counts"]["failed"] == len(first["failures"]) > 0
    # Deterministic: identical quality metrics across runs. Processing
    # timings are the single intentionally non-deterministic part.
    first_metrics = {k: v for k, v in first["metrics"].items() if k != "performance"}
    second_metrics = {k: v for k, v in second["metrics"].items() if k != "performance"}
    assert first_metrics == second_metrics
    # Every case carries a prediction and (where wrong) an explanation.
    for result in first["case_results"]:
        assert "predicted" in result and "expected" in result
        if result["status"] == "failed":
            assert result["errors"]


def test_dataset_fingerprint_changes_when_evaluation_input_changes():
    dataset = load_dataset("dev")
    original = run_evaluation(dataset)
    changed = {
        **dataset,
        "cases": [
            {**dataset["cases"][0], "expected": {**dataset["cases"][0]["expected"], "importance": 0}}
        ],
        "duplicate_pairs": [],
        "source_scenarios": [],
    }
    changed_record = run_evaluation(changed)
    assert original["dataset"]["sha256"] != changed_record["dataset"]["sha256"]


def test_engine_never_receives_expected_labels():
    """The pipeline must not see ground truth: predictions derive
    from title/description only. Verified by construction in the
    engine; this test pins that a case with absurd labels still gets
    the pipeline's real answer."""
    dataset = {
        "dataset": "synthetic", "version": "0", "split": "development",
        "cases": [{
            "id": "x-1", "difficulty": "easy",
            "title": "Magnitude 7.2 earthquake strikes off the coast of Sendai, Japan",
            "description": "A strong earthquake struck northern Japan.",
            "publisher": "Example Wire", "publisher_domain": "examplewire.example",
            "published_at": "2026-11-20T06:12:00Z", "url": "https://example.invalid/x",
            "expected": {"category": "economic_financial", "event_country_code": "BR",
                         "location_expectation": "located", "importance": 1},
            "cluster_id": "x", "review": {"status": "reviewed"},
        }],
        "duplicate_pairs": [], "source_scenarios": [],
    }
    record = run_evaluation(dataset)
    [result] = record["case_results"]
    assert result["predicted"]["category"] == "natural_disaster"
    assert result["status"] == "failed"  # honest failure against the absurd label


def test_evaluation_reports_per_tag_outcomes():
    """Difficult-case tags (Phase 1) must surface in metrics.by_tag:
    one passing + one failing case under a tag gives pass_rate 0.5,
    untagged cases appear nowhere."""
    base = {
        "difficulty": "easy", "publisher": "Example Wire",
        "publisher_domain": "examplewire.example",
        "published_at": "2026-11-20T06:12:00Z",
        "url": "https://example.invalid/x",
        "cluster_id": "x", "review": {"status": "reviewed"},
    }
    dataset = {
        "dataset": "synthetic", "version": "0", "split": "development",
        "cases": [
            {**base, "id": "t-1", "tags": ["multilingual"],
             "title": "Magnitude 7.2 earthquake strikes off the coast of Sendai, Japan",
             "description": "A strong earthquake struck northern Japan.",
             "expected": {"category": "natural_disaster", "event_country_code": "JP",
                          "location_expectation": "located", "importance": 9}},
            {**base, "id": "t-2", "tags": ["multilingual"],
             "title": "Magnitude 7.2 earthquake strikes off the coast of Sendai, Japan",
             "description": "A strong earthquake struck northern Japan.",
             "expected": {"category": "economic_financial", "event_country_code": "BR",
                          "location_expectation": "located", "importance": 1}},
            {**base, "id": "t-3",
             "title": "Local bakery wins regional bread award",
             "description": "A bakery won an award.",
             "expected": {"category": "other", "event_country_code": None,
                          "location_expectation": "unresolved", "importance": 1}},
        ],
        "duplicate_pairs": [], "source_scenarios": [],
    }
    record = run_evaluation(dataset)
    assert record["metrics"]["by_tag"] == {
        "multilingual": {"cases": 2, "passed": 1, "pass_rate": 0.5}
    }
    assert [r["tags"] for r in record["case_results"]] == [
        ["multilingual"], ["multilingual"], [],
    ]


def test_holdout_dataset_loads_and_runs():
    dataset = load_dataset("holdout")
    summary = dataset_summary(dataset)
    assert summary["split"] == "held_out"
    record = run_evaluation(dataset)
    assert record["counts"]["total"] == summary["cases"] == 8


def test_compare_runs_flags_regressions_beyond_thresholds():
    baseline = {
        "run_id": "base",
        "metrics": {
            "classification": {"macro_f1": 0.80, "accuracy": 0.85},
            "importance": {"mae": 1.0},
            "confidence_calibration": {"ece": 0.10, "brier_score": 0.20},
        },
        "regression_thresholds": {
            "classification_macro_f1": 0.03,
            "importance_mae": 0.25,
            "confidence_brier": 0.03,
        },
    }
    candidate = {
        "run_id": "cand",
        "metrics": {
            "classification": {"macro_f1": 0.70, "accuracy": 0.84},
            "importance": {"mae": 1.1},
            "confidence_calibration": {"ece": 0.50, "brier_score": 0.24},
        },
    }
    comparison = compare_runs(baseline, candidate)
    assert comparison["regression_detected"] is True
    assert [r["metric"] for r in comparison["regressions"]] == ["classification_macro_f1", "confidence_brier"]
    assert comparison["deltas"]["confidence_ece"]["delta"] == 0.4


def test_compare_runs_uses_brier_gate_when_ece_is_bin_sensitive():
    baseline = {
        "metrics": {"confidence_calibration": {"ece": 0.10, "brier_score": 0.20}},
        "regression_thresholds": {"confidence_brier": 0.03},
    }
    candidate = {
        "metrics": {"confidence_calibration": {"ece": 0.34, "brier_score": 0.16}},
    }
    comparison = compare_runs(baseline, candidate)
    assert comparison["deltas"]["confidence_ece"]["delta"] == 0.24
    assert comparison["deltas"]["confidence_brier"]["delta"] == -0.04
    assert comparison["regression_detected"] is False


def test_dev_evaluation_does_not_regress_beyond_baseline():
    """CI intelligence-regression gate (Phase 4 §14).

    Runs the dev evaluation and compares against the stored baseline
    with its recorded tolerances. Updating the baseline file is a
    human-approved act (see the evaluation docs) — if this test
    fails, either the pipeline regressed or the baseline needs a
    reviewed update; never edit the baseline just to go green.
    """
    import json
    from pathlib import Path

    baseline_path = (
        Path(__file__).resolve().parents[1]
        / "evaluation" / "baselines" / "dev-baseline.json"
    )
    baseline = json.loads(baseline_path.read_text(encoding="utf-8"))
    record = run_evaluation(load_dataset("dev"))
    comparison = compare_runs(baseline, record)
    assert comparison["regression_detected"] is False, comparison["regressions"]


# ----------------------------------------------------------------------
# API + persistence
# ----------------------------------------------------------------------

def _admin_headers(client, conn) -> dict:
    """Register a user, promote to admin in the DB (the only way a
    role is granted), and return auth headers — the same pattern as
    test_security.test_ingestion_run_requires_admin."""
    registered = client.post(
        "/api/auth/register",
        json={
            "email": "eval-admin@example.com",
            "password": "password123",
            "display_name": "Eval Admin",
        },
    )
    assert registered.status_code == 201
    conn.execute(
        "UPDATE users SET role = 'admin' WHERE email = ?",
        ("eval-admin@example.com",),
    )
    conn.commit()
    login = client.post(
        "/api/auth/login",
        json={"email": "eval-admin@example.com", "password": "password123"},
    )
    assert login.status_code == 200
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def test_evaluation_run_requires_admin(client):
    assert client.post("/api/evaluation/runs", json={"dataset": "dev"}).status_code == 401


def test_evaluation_api_run_persist_compare_export(client, conn):
    headers = _admin_headers(client, conn)
    created_response = client.post(
        "/api/evaluation/runs", json={"dataset": "dev"}, headers=headers
    )
    assert created_response.status_code == 201
    created = created_response.json()
    assert created["counts"]["total"] == 42
    assert len(created["dataset"]["sha256"]) == 64
    assert created["held_out_warning"] is None
    run_id = created["run_id"]

    listing = client.get("/api/evaluation/runs")
    assert listing.status_code == 200
    assert any(item["run_id"] == run_id for item in listing.json()["items"])

    detail = client.get(f"/api/evaluation/runs/{run_id}")
    assert detail.status_code == 200
    assert detail.json()["counts"]["total"] == 42
    assert detail.json()["dataset"]["sha256"] == created["dataset"]["sha256"]

    failures = client.get(f"/api/evaluation/runs/{run_id}/failures")
    assert failures.status_code == 200
    assert failures.json()["count"] == created["counts"]["failed"]

    comparison = client.get(
        "/api/evaluation/compare", params={"baseline": run_id, "candidate": run_id}
    )
    assert comparison.status_code == 200
    assert comparison.json()["regression_detected"] is False

    export = client.get(f"/api/evaluation/runs/{run_id}/export", params={"format": "csv"})
    assert export.status_code == 200
    assert "text/csv" in export.headers["content-type"]
    assert "dev-001" in export.text

    datasets = client.get("/api/evaluation/datasets")
    assert datasets.status_code == 200
    splits = {item["split"] for item in datasets.json()["items"]}
    assert splits == {"development", "held_out"}

    assert client.get("/api/evaluation/runs/nope").status_code == 404


def test_evaluation_tables_exist_after_migration(conn):
    tables = {
        row[0]
        for row in conn.execute(
            "SELECT name FROM sqlite_master WHERE type = 'table'"
        ).fetchall()
    }
    assert {"evaluation_runs", "evaluation_case_results"} <= tables
