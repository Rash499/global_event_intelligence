#!/usr/bin/env python3
"""Descriptive evaluation-partition analysis; deliberately performs no fitting.

The current confidence score is an evidence index, not a probability. Output
rates are empirical associations with the adjudicated joint outcome, not
calibration estimates or forecasts.
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

try:  # package import in tests
    from .validate_calibration_dataset import DatasetError, validate
except ImportError:  # direct script execution
    from validate_calibration_dataset import DatasetError, validate

BANDS = [(i / 5, (i + 1) / 5) for i in range(5)]


def wilson_interval(successes: int, total: int, z: float = 1.959963984540054) -> tuple[float, float] | None:
    """Two-sided 95% Wilson interval for a binomial proportion."""
    if total == 0:
        return None
    p = successes / total
    denominator = 1 + z * z / total
    center = (p + z * z / (2 * total)) / denominator
    margin = z * math.sqrt((p * (1 - p) + z * z / (4 * total)) / total) / denominator
    return max(0.0, center - margin), min(1.0, center + margin)


def analyze(data: dict) -> dict:
    validate(data)
    evaluation = [r for r in data["records"] if r["partition"] == "evaluation"]
    resolved = [r for r in evaluation if r["adjudicated"]["joint_correct"] is not None]
    output = []
    for index, (low, high) in enumerate(BANDS):
        members = [
            r for r in resolved
            if low <= r["raw_score"] < high or (index == len(BANDS) - 1 and r["raw_score"] == 1)
        ]
        successes = sum(r["adjudicated"]["joint_correct"] is True for r in members)
        interval = wilson_interval(successes, len(members))
        output.append({
            "score_band": f"{low:.1f}-{high:.1f}",
            "n": len(members),
            "mean_score": round(sum(r["raw_score"] for r in members) / len(members), 4) if members else None,
            "joint_correct_rate": round(successes / len(members), 4) if members else None,
            "wilson_95": [round(interval[0], 4), round(interval[1], 4)] if interval else None,
        })
    return {
        "dataset": data["dataset"],
        "version": data["version"],
        "partition": "evaluation",
        "evaluation_records": len(evaluation),
        "resolved_joint_outcomes": len(resolved),
        "indeterminate_joint_outcomes": len(evaluation) - len(resolved),
        "score_bands": output,
        "interpretation": (
            "Descriptive association for an evidence-strength index; not a probability calibration estimate. "
            "Fixed score bands are reported with counts and Wilson intervals. No fit, threshold selection, "
            "or holdout access is performed."
        ),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dataset", type=Path, help="frozen golden_calibration JSON")
    args = parser.parse_args()
    try:
        data = json.loads(args.dataset.read_text(encoding="utf-8"))
        if data.get("collection_status") != "frozen":
            raise DatasetError("analysis requires collection_status=frozen")
        result = analyze(data)
    except (OSError, json.JSONDecodeError, DatasetError) as exc:
        print(f"NOT ANALYZED: {exc}", file=sys.stderr)
        return 1
    print(json.dumps(result, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
