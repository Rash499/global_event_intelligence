"""Saved Searches intelligence API routes."""

from __future__ import annotations

import json

from fastapi import APIRouter, Body, Depends, HTTPException, Query

from ...database.db import get_connection, write_connection
from ..auth import get_optional_user, require_user
from .alerts.common import require_admin_role, require_resource_mutation

router = APIRouter(tags=["intelligence"])


@router.get("/saved-searches")
def saved_searches(user=Depends(get_optional_user)):
    owner_id = user["id"] if user else -1
    conn = get_connection()
    try:
        rows = [
            dict(row)
            for row in conn.execute(
                "SELECT * FROM saved_searches WHERE user_id IS NULL OR user_id = ? "
                "ORDER BY COALESCE(last_used_at, created_at) DESC",
                (owner_id,),
            ).fetchall()
        ]
    finally:
        conn.close()
    for row in rows:
        if isinstance(row.get("filters"), str):
            try:
                row["filters"] = json.loads(row["filters"])
            except (TypeError, ValueError):
                pass
    return {"items": rows}


@router.post("/saved-searches", status_code=201)
def create_saved_search(
    payload: dict = Body(...),
    shared: bool = Query(default=False),
    user=Depends(require_user),
):
    name = str(payload.get("name") or "").strip()
    if not name:
        raise HTTPException(status_code=422, detail="A name is required")
    with write_connection() as conn:
        if shared:
            require_admin_role(conn, user)
        search_id = conn.execute(
            "INSERT INTO saved_searches (user_id, name, query, filters) VALUES (?, ?, ?, ?)",
            (
                None if shared else user["id"],
                name[:120],
                str(payload.get("query") or "")[:300],
                json.dumps(payload.get("filters") or {}),
            ),
        ).lastrowid
    return {"id": search_id, "name": name}


@router.delete("/saved-searches/{search_id}", status_code=204)
def delete_saved_search(search_id: int, user=Depends(get_optional_user)):
    with write_connection() as conn:
        row = conn.execute("SELECT * FROM saved_searches WHERE id = ?", (search_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Saved search not found")
        require_resource_mutation(conn, row, user, "Saved search")
        cursor = conn.execute("DELETE FROM saved_searches WHERE id = ?", (search_id,))
    if not cursor.rowcount:
        raise HTTPException(status_code=404, detail="Saved search not found")
