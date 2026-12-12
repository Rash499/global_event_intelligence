#!/usr/bin/env python3
"""Run the intelligence evaluation from the command line.

Examples:
    python scripts/run_evaluation.py                     # dev dataset
    python scripts/run_evaluation.py --dataset holdout   # held-out (measure only)
    python scripts/run_evaluation.py --persist           # also store in the DB
    python scripts/run_evaluation.py --write-baseline    # refresh the dev baseline (needs human approval per docs)
    python scripts/run_evaluation.py --json out.json     # write the full run record

Deterministic: no network, no Ollama, no live providers. Exit code
is non-zero when the run regresses beyond the stored baseline
thresholds, which is how CI-style checks can consume it.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.evaluation.engine import compare_runs, load_dataset, run_evaluation  # noqa: E402

BASELINE_PATH = BACKEND_DIR / "evaluation" / "baselines" / "dev-baseline.json"


def _headline(record: dict) -> str:
    metrics = record["metrics"]
    counts = record["counts"]
    return (
        f"{record['run_id']} dataset={record['dataset']['dataset']} "
        f"v{record['dataset']['version']} sha256={record['dataset']['sha256']} "
        f"cases={counts['total']} "
        f"passed={counts['passed']} failed={counts['failed']} errors={counts['errors']}\n"
        f"  classification accuracy={metrics['classification']['accuracy']} "
        f"macro_f1={metrics['classification']['macro_f1']}\n"
        f"  dedup f1={metrics['deduplication']['f1']} "
        f"clustering pairwise_f1={metrics['clustering']['pairwise_f1']} "
        f"ari={metrics['clustering']['adjusted_rand_index']}\n"
        f"  geography country_acc={metrics['geography']['country_accuracy']} "
        f"unresolved_acc={metrics['geography']['unresolved_accuracy']}\n"
        f"  importance mae={metrics['importance']['mae']} "
        f"spearman={metrics['importance']['spearman']} "
        f"ece={metrics['confidence_calibration']['ece']} "
        f"source_acc={metrics['source_verification']['accuracy']}"
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", choices=["dev", "holdout"], default="dev")
    parser.add_argument("--persist", action="store_true", help="store the run in the application database")
    parser.add_argument("--json", type=Path, help="write the full run record to this file")
    parser.add_argument("--write-baseline", action="store_true",
                        help="overwrite the dev baseline (human approval required; see docs)")
    parser.add_argument("--compare-baseline", action="store_true",
                        help="compare against the stored baseline and fail on regression")
    args = parser.parse_args()

    dataset = load_dataset(args.dataset)
    record = run_evaluation(dataset)
    print(_headline(record))
    for failure in record["failures"]:
        print(f"  FAIL {failure['case_id']}: {'; '.join(failure['errors'])}")

    if args.json:
        args.json.write_text(json.dumps(record, indent=2), encoding="utf-8")
        print(f"wrote {args.json}")

    if args.persist:
        from app.database.db import init_db
        from app.evaluation.store import save_run

        init_db()
        save_run(record)
        print(f"persisted run {record['run_id']}")

    exit_code = 0
    if args.write_baseline:
        if args.dataset != "dev":
            print("baselines are only maintained for the dev dataset", file=sys.stderr)
            return 2
        baseline = {
            "run_id": record["run_id"],
            "dataset": record["dataset"],
            "metrics": record["metrics"],
            "regression_thresholds": {
                "classification_macro_f1": 0.03,
                "classification_accuracy": 0.03,
                "deduplication_f1": 0.05,
                "deduplication_precision": 0.05,
                "clustering_pairwise_f1": 0.05,
                "geography_country_accuracy": 0.03,
                "geography_unresolved_accuracy": 0.05,
                "importance_mae": 0.25,
                "confidence_ece": 0.03,
                "source_verification_accuracy": 0.05,
            },
        }
        BASELINE_PATH.write_text(json.dumps(baseline, indent=2), encoding="utf-8")
        print(f"baseline written to {BASELINE_PATH}")

    if args.compare_baseline:
        if not BASELINE_PATH.exists():
            print("no baseline file found; run with --write-baseline first", file=sys.stderr)
            return 2
        baseline = json.loads(BASELINE_PATH.read_text(encoding="utf-8"))
        comparison = compare_runs(baseline, record)
        for name, info in comparison["deltas"].items():
            print(f"  {name}: baseline={info['baseline']} candidate={info['candidate']} delta={info['delta']}")
        if comparison["regression_detected"]:
            for regression in comparison["regressions"]:
                print(f"  REGRESSION {regression['metric']}: delta={regression['delta']} "
                      f"allowed={regression['allowed_worsening']}")
            exit_code = 1
    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
