#!/usr/bin/env python3
"""Validate calibration-study records without fitting or scoring a model.

This checks structure, label semantics, and event-family split leakage only.
It does not establish sample representativeness or reviewer blinding.
"""
from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from pathlib import Path

DECISIONS = {"correct", "incorrect", "indeterminate"}
PARTITIONS = {"fit", "validation", "evaluation"}


class DatasetError(ValueError):
    pass


def _require(condition: bool, message: str) -> None:
    if not condition:
        raise DatasetError(message)


def validate(data: dict) -> dict:
    _require(isinstance(data, dict), "top level must be an object")
    _require(data.get("dataset") == "golden_calibration", "dataset must be golden_calibration")
    _require(isinstance(data.get("version"), str) and data["version"], "version is required")
    _require(data.get("collection_status") in {"planned", "collecting", "frozen"},
             "collection_status must be planned, collecting, or frozen")
    _require(isinstance(data.get("sampling_frame"), str) and data["sampling_frame"].strip(),
             "sampling_frame must describe the population")
    _require(isinstance(data.get("protocol_version"), str) and data["protocol_version"].strip(),
             "protocol_version is required")
    records = data.get("records")
    _require(isinstance(records, list), "records must be an array")
    _require(not (data.get("collection_status") == "frozen" and not records),
             "a frozen dataset cannot be empty")

    ids: set[str] = set()
    family_partitions: dict[str, str] = {}
    partition_counts: Counter[str] = Counter()
    indeterminate = 0
    for index, row in enumerate(records):
        prefix = f"records[{index}]"
        _require(isinstance(row, dict), f"{prefix} must be an object")
        for field in ("event_id", "event_family_id", "stratum", "score_version", "source_reference_hash"):
            _require(isinstance(row.get(field), str) and row[field].strip(),
                     f"{prefix}.{field} is required")
        _require(row["event_id"] not in ids, f"duplicate event_id: {row['event_id']}")
        ids.add(row["event_id"])
        score = row.get("raw_score")
        _require(isinstance(score, (int, float)) and not isinstance(score, bool) and 0 <= score <= 1,
                 f"{prefix}.raw_score must be numeric in [0, 1]")
        partition = row.get("partition")
        _require(partition in PARTITIONS, f"{prefix}.partition must be one of {sorted(PARTITIONS)}")
        partition_counts[partition] += 1
        prior = family_partitions.setdefault(row["event_family_id"], partition)
        _require(prior == partition,
                 f"event family {row['event_family_id']} leaks across partitions")

        reviewers = row.get("reviewers")
        _require(isinstance(reviewers, list) and len(reviewers) == 2,
                 f"{prefix}.reviewers must contain exactly two independent reviewers")
        reviewer_ids: set[str] = set()
        for r_index, reviewer in enumerate(reviewers):
            _require(isinstance(reviewer, dict), f"{prefix}.reviewers[{r_index}] must be an object")
            rid = reviewer.get("reviewer_id")
            _require(isinstance(rid, str) and rid, f"{prefix}.reviewers[{r_index}].reviewer_id required")
            _require(rid not in reviewer_ids, f"{prefix} reviewers must be distinct")
            reviewer_ids.add(rid)
            for field in ("category", "geography"):
                _require(reviewer.get(field) in DECISIONS,
                         f"{prefix}.reviewers[{r_index}].{field} must be a decision")

        adjudicated = row.get("adjudicated")
        _require(isinstance(adjudicated, dict), f"{prefix}.adjudicated is required")
        for field in ("category", "geography"):
            _require(adjudicated.get(field) in DECISIONS,
                     f"{prefix}.adjudicated.{field} must be a decision")
        _require(adjudicated.get("resolution") in {"reviewer_agreement", "third_reviewer"},
                 f"{prefix}.adjudicated.resolution must record agreement or third_reviewer")
        _require(isinstance(adjudicated.get("adjudicated_at"), str) and adjudicated["adjudicated_at"],
                 f"{prefix}.adjudicated.adjudicated_at is required")
        expected_joint = (
            adjudicated["category"] == "correct" and adjudicated["geography"] == "correct"
            if adjudicated["category"] != "indeterminate" and adjudicated["geography"] != "indeterminate"
            else None
        )
        _require(adjudicated.get("joint_correct") is expected_joint,
                 f"{prefix}.adjudicated.joint_correct must be {expected_joint!r} from adjudicated labels")
        if expected_joint is None:
            indeterminate += 1
        _require(isinstance(row.get("evidence_reference_hashes"), list)
                 and row["evidence_reference_hashes"],
                 f"{prefix}.evidence_reference_hashes must contain at least one reference hash")

    _require(not records or set(partition_counts) == PARTITIONS,
             "non-empty dataset must include fit, validation, and evaluation partitions")
    return {
        "records": len(records),
        "partition_counts": dict(sorted(partition_counts.items())),
        "indeterminate_joint_outcomes": indeterminate,
        "event_families": len(family_partitions),
        "ready_to_freeze": bool(records) and data.get("collection_status") == "frozen",
        "notice": "Structural validation only; sampling, reviewer blinding, and evidence quality require human audit.",
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dataset", type=Path, help="JSON calibration dataset")
    args = parser.parse_args()
    try:
        result = validate(json.loads(args.dataset.read_text(encoding="utf-8")))
    except (OSError, json.JSONDecodeError, DatasetError) as exc:
        print(f"INVALID: {exc}", file=sys.stderr)
        return 1
    print(json.dumps(result, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
