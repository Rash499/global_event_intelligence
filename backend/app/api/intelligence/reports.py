"""Reports intelligence API routes."""

from __future__ import annotations

from fastapi import APIRouter
from fastapi import APIRouter, Body, Depends, HTTPException, Query
from ...database.db import get_connection, write_connection
from ..auth import get_optional_user, require_admin, require_user
import json
from ...config import settings

router = APIRouter(tags=["intelligence"])


@router.post("/reports")
def generate_report(payload: dict = Body(...), user=Depends(get_optional_user)):
    from ...reports.builder import build_report

    scope = str(payload.get("scope") or "global")
    if scope not in {"global", "country", "category", "event", "anomaly"}:
        raise HTTPException(status_code=422, detail="Unsupported report scope")
    report = build_report(
        scope=scope,
        scope_value=payload.get("scope_value"),
        days=int(payload.get("days") or 7),
        include_ai=bool(payload.get("include_ai")),
    )
    return report


@router.get("/reports")
def list_reports(limit: int = Query(20, ge=1, le=100), user=Depends(get_optional_user)):
    conn = get_connection()
    try:
        rows = [
            dict(row)
            for row in conn.execute(
                "SELECT id, title, scope, scope_value, period_start, period_end, format, generated_at "
                "FROM reports ORDER BY id DESC LIMIT ?",
                (limit,),
            ).fetchall()
        ]
    finally:
        conn.close()
    return {"items": rows}


@router.get("/system/status")
def system_status(_admin=Depends(require_admin)):
    """Operational status: database, migrations, scheduler, AI availability."""
    from ...database.migrations import verify_migrations
    from ...scheduler.runner import schedule_state

    db_status = {"available": False}
    try:
        conn = get_connection()
        try:
            conn.execute("SELECT 1").fetchone()
            db_status["available"] = True
            integrity = conn.execute("PRAGMA quick_check").fetchone()[0]
            db_status["integrity"] = integrity
            db_status["migrations"] = verify_migrations(conn)
            from ...database.db import current_db_path

            active_db = current_db_path()
            db_status["path"] = str(active_db)
            db_status["size_bytes"] = active_db.stat().st_size if active_db.exists() else 0
        finally:
            conn.close()
    except Exception as exc:  # noqa: BLE001 - reported, not raised
        db_status["error"] = type(exc).__name__

    return {
        "environment": settings.environment,
        "version": settings.app_version,
        "database": db_status,
        "scheduler": schedule_state(),
        "ai": {
            "ingestion_enabled": settings.ollama_enabled,
            "classification_enabled": settings.ai_classification_enabled,
            "rag_enabled": settings.rag_enabled,
        },
        "security": {
            "demo_data_enabled": settings.demo_data_enabled,
            "cors_origins": settings.cors_origin_list,
            "ssrf_private_hosts_allowed": settings.ssrf_allow_private_hosts,
        },
        "retention_days": settings.historical_retention_days,
    }


@router.get("/reports/{report_id}/export")
def export_report(
    report_id: int,
    format: str = Query("csv", pattern="^(csv|html)$"),
):
    from fastapi.responses import Response

    from ...reports.builder import build_report
    from ...reports.export import report_to_csv, report_to_html

    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM reports WHERE id = ?", (report_id,)).fetchone()
    finally:
        conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Report not found")

    report = json.loads(row["body"])
    report.setdefault("id", report_id)

    if format == "csv":
        return Response(
            content=report_to_csv(report),
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="intelligence-report-{report_id}.csv"'},
        )
    return Response(
        content=report_to_html(report),
        media_type="text/html",
        headers={"Content-Disposition": f'inline; filename="intelligence-report-{report_id}.html"'},
    )
