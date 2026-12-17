import pytest

from scripts.analyze_calibration_sample import analyze, wilson_interval
from scripts.validate_calibration_dataset import DatasetError, validate


def _record(event_id, family, partition):
    return {
        "event_id": event_id,
        "event_family_id": family,
        "stratum": "synthetic-test-only",
        "score_version": "test-version",
        "raw_score": 0.7,
        "source_reference_hash": "sha256:test",
        "partition": partition,
        "reviewers": [
            {"reviewer_id": "reviewer-a", "category": "correct", "geography": "correct"},
            {"reviewer_id": "reviewer-b", "category": "correct", "geography": "correct"},
        ],
        "adjudicated": {
            "category": "correct",
            "geography": "correct",
            "joint_correct": True,
            "resolution": "reviewer_agreement",
            "adjudicated_at": "2026-01-01T00:00:00Z",
        },
        "evidence_reference_hashes": ["sha256:evidence"],
    }


def _dataset():
    return {
        "dataset": "golden_calibration",
        "version": "1.0.0-test",
        "collection_status": "frozen",
        "sampling_frame": "synthetic test fixture only",
        "protocol_version": "test-protocol-1",
        "records": [
            _record("e-fit", "family-fit", "fit"),
            _record("e-validation", "family-validation", "validation"),
            _record("e-evaluation", "family-evaluation", "evaluation"),
        ],
    }


def test_validates_shape_and_returns_partition_counts():
    result = validate(_dataset())
    assert result["records"] == 3
    assert result["partition_counts"] == {"evaluation": 1, "fit": 1, "validation": 1}
    assert result["ready_to_freeze"] is True


def test_rejects_event_family_leakage_between_partitions():
    data = _dataset()
    data["records"][1]["event_family_id"] = data["records"][0]["event_family_id"]
    with pytest.raises(DatasetError, match="leaks across partitions"):
        validate(data)


def test_rejects_joint_outcome_inconsistent_with_adjudication():
    data = _dataset()
    data["records"][0]["adjudicated"]["joint_correct"] = False
    with pytest.raises(DatasetError, match="joint_correct must be True"):
        validate(data)


def test_reports_indeterminate_joint_result_without_coercion():
    data = _dataset()
    data["records"][0]["adjudicated"]["category"] = "indeterminate"
    data["records"][0]["adjudicated"]["joint_correct"] = None
    assert validate(data)["indeterminate_joint_outcomes"] == 1


def test_template_collection_cannot_be_frozen_without_records():
    data = _dataset()
    data["records"] = []
    with pytest.raises(DatasetError, match="cannot be empty"):
        validate(data)


def test_analysis_uses_only_evaluation_partition_and_reports_uncertainty():
    data = _dataset()
    data["records"][0]["raw_score"] = 0.99
    data["records"][0]["adjudicated"]["category"] = "incorrect"
    data["records"][0]["adjudicated"]["joint_correct"] = False
    result = analyze(data)
    assert result["evaluation_records"] == 1
    assert result["score_bands"][3]["n"] == 1  # evaluation record has score 0.7
    assert result["score_bands"][3]["joint_correct_rate"] == 1.0
    assert result["score_bands"][4]["n"] == 0  # fit record excluded despite score 0.99
    assert "not a probability calibration estimate" in result["interpretation"]


def test_wilson_interval_is_undefined_for_empty_band():
    assert wilson_interval(0, 0) is None
