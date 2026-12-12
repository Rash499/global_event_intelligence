"""Persistence for evaluation runs (migration 13 tables).

History is append-only: a stored run is never overwritten or
recomputed in place. Re-running an evaluation creates a new run row,
which is what makes historical comparison meaningful.
"""

from __future__ import annotations

import json

from ..database.db import get_connection, write_connection

_RUN_COLUMNS = (
    "run_id, executed_at, dataset_name, dataset_version, dataset_split, "
    "provider, model, prompt_version, taxonomy_version, total_cases, "
    "passed_cases, failed_cases, error_cases, duration_seconds, metrics, config"
)


def save_run(record: dict) -> str:
    """Persist one run record (header + case results). Returns run_id."""
    dataset = record.get("dataset", {})
    config = record.get("config", {})
    counts = record.get("counts", {})
    with write_connection() as conn:
        conn.execute(
            f"INSERT INTO evaluation_runs ({_RUN_COLUMNS}) "
            f"VALUES ({','.join('?' * 16)})",
            (
                record["run_id"],
                record.get("executed_at"),
                dataset.get("dataset"),
                dataset.get("version"),
                dataset.get("split"),
                config.get("provider", "deterministic"),
                config.get("model"),
                config.get("prompt_version"),
                config.get("taxonomy_version"),
                counts.get("total", 0),
                counts.get("passed", 0),
                counts.get("failed", 0),
                counts.get("errors", 0),
                record.get("duration_seconds"),
                json.dumps(record.get("metrics", {})),
                json.dumps(config),
            ),
        )
        conn.executemany(
            "INSERT INTO evaluation_case_results "
            "(run_id, case_id, status, difficulty, review_status, predicted, expected, errors, duration_ms) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            [
                (
                    record["run_id"],
                    result.get("case_id"),
                    result.get("status"),
                    result.get("difficulty"),
                    result.get("review_status"),
                    json.dumps(result.get("predicted", {})),
                    json.dumps(result.get("expected", {})),
                    json.dumps(result.get("errors", [])),
                    result.get("duration_ms"),
                )
                for result in record.get("case_results", [])
            ],
        )
    return record["run_id"]


def _run_row(row) -> dict:
    data = dict(row)
    data["metrics"] = json.loads(data.pop("metrics") or "{}")
    data["config"] = json.loads(data.pop("config") or "{}")
    data["counts"] = {
        "total": data.pop("total_cases"),
        "passed": data.pop("passed_cases"),
        "failed": data.pop("failed_cases"),
        "errors": data.pop("error_cases"),
    }
    data["dataset"] = {
        "dataset": data.pop("dataset_name"),
        "version": data.pop("dataset_version"),
        "split": data.pop("dataset_split"),
    }
    if data["config"].get("dataset_sha256"):
        data["dataset"]["sha256"] = data["config"]["dataset_sha256"]
    return data


def list_runs(limit: int = 50) -> list[dict]:
    conn = get_connection()
    try:
        rows = conn.execute(
            f"SELECT {_RUN_COLUMNS} FROM evaluation_runs "
            "ORDER BY executed_at DESC LIMIT ?",
            (limit,),
        ).fetchall()
        return [_run_row(row) for row in rows]
    finally:
        conn.close()


def get_run(run_id: str) -> dict | None:
    conn = get_connection()
    try:
        row = conn.execute(
            f"SELECT {_RUN_COLUMNS} FROM evaluation_runs WHERE run_id = ?",
            (run_id,),
        ).fetchone()
        if row is None:
            return None
        run = _run_row(row)
        case_rows = conn.execute(
            "SELECT case_id, status, difficulty, review_status, predicted, "
            "expected, errors, duration_ms FROM evaluation_case_results "
            "WHERE run_id = ? ORDER BY id",
            (run_id,),
        ).fetchall()
        run["case_results"] = [
            {
                "case_id": case["case_id"],
                "status": case["status"],
                "difficulty": case["difficulty"],
                "review_status": case["review_status"],
                "predicted": json.loads(case["predicted"] or "{}"),
                "expected": json.loads(case["expected"] or "{}"),
                "errors": json.loads(case["errors"] or "[]"),
                "duration_ms": case["duration_ms"],
            }
            for case in case_rows
        ]
        run["failures"] = [c for c in run["case_results"] if c["status"] != "passed"]
        return run
    finally:
        conn.close()
