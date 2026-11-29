"""Intelligence evaluation API (Phase 4).

Runs are executed against the deterministic pipeline only — no live
providers, no Ollama, no network — so a run is reproducible anywhere.
Starting a run is an administrator action (same posture as ingestion
runs and RAG indexing); reading history is public like other
read-only intelligence surfaces. Runs persist append-only via
migration 13 tables; stored runs are never overwritten.
"""

from __future__ import annotations

import csv
import io

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field

from ..evaluation import store
from ..evaluation.engine import (
    compare_runs,
    dataset_summary,
    load_dataset,
    run_evaluation,
)
from .auth import require_admin

router = APIRouter(prefix="/api/evaluation", tags=["intelligence-evaluation"])


class EvaluationRunRequest(BaseModel):
    dataset: str = Field(default="dev", pattern="^(dev|holdout)$")


@router.get("/datasets")
def get_datasets():
    """Dataset inventory: versions, sizes, review coverage."""
    return {"items": [dataset_summary(load_dataset(split)) for split in ("dev", "holdout")]}


@router.post("/runs", status_code=201)
def start_run(payload: EvaluationRunRequest, _admin=Depends(require_admin)):
    """Execute an evaluation run and persist it.

    The held-out split is runnable (measurement is the point of it),
    but the response flags it so nobody tunes against it by accident.
    """
    dataset = load_dataset(payload.dataset)
    record = run_evaluation(dataset)
    store.save_run(record)
    return {
        **record,
        "held_out_warning": (
            "This run used the held-out dataset. Do not tune rules, "
            "prompts, or thresholds against these cases."
            if payload.dataset == "holdout"
            else None
        ),
    }


@router.get("/runs")
def get_runs(limit: int = Query(50, ge=1, le=200)):
    items = store.list_runs(limit=limit)
    return {"items": items, "count": len(items)}


@router.get("/runs/{run_id}")
def get_run_detail(run_id: str):
    run = store.get_run(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Evaluation run not found")
    return run


@router.get("/runs/{run_id}/failures")
def get_run_failures(run_id: str):
    run = store.get_run(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Evaluation run not found")
    return {"run_id": run_id, "items": run["failures"], "count": len(run["failures"])}


@router.get("/compare")
def compare(baseline: str = Query(...), candidate: str = Query(...)):
    base = store.get_run(baseline)
    cand = store.get_run(candidate)
    if base is None or cand is None:
        raise HTTPException(status_code=404, detail="Evaluation run not found")
    return compare_runs(base, cand)


@router.get("/runs/{run_id}/export")
def export_run(run_id: str, format: str = Query("json", pattern="^(json|csv)$")):
    run = store.get_run(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Evaluation run not found")
    if format == "json":
        return run
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow([
        "case_id", "status", "difficulty", "review_status",
        "expected_category", "predicted_category",
        "expected_country", "predicted_country",
        "expected_importance", "predicted_importance",
        "predicted_confidence", "errors",
    ])
    for case in run["case_results"]:
        predicted = case.get("predicted", {})
        expected = case.get("expected", {})
        writer.writerow([
            case["case_id"], case["status"], case.get("difficulty"),
            case.get("review_status"),
            expected.get("category"), predicted.get("category"),
            expected.get("event_country_code"), predicted.get("country_code"),
            expected.get("importance"), predicted.get("importance"),
            predicted.get("confidence"), "; ".join(case.get("errors", [])),
        ])
    return PlainTextResponse(
        buffer.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{run_id}.csv"'},
    )
