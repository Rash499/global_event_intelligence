"""Investigation cases API (master plan Phase 9).

Cases are analyst-owned workspaces: owner-only under the same rule
as alert rules and saved searches (SEC-01) — another user's case is
indistinguishable from a missing one (404). A case references
events, situations, entities and claims by id; it never copies
their content, so a case always shows current intelligence.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..database.db import get_connection
from .auth import require_user

router = APIRouter(prefix="/api/cases", tags=["cases"])

ITEM_TYPES = ("event", "situation", "entity", "claim")
CASE_STATUSES = ("open", "active", "monitoring", "closed")
# Tables used to validate + hydrate item references.
_ITEM_TABLES = {
    "event": "events",
    "situation": "situations",
    "entity": "entities",
    "claim": "event_claims",
}


class CaseCreate(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str | None = Field(default=None, max_length=4000)


class CasePatch(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    description: str | None = Field(default=None, max_length=4000)
    status: str | None = None


class ItemCreate(BaseModel):
    item_type: str
    item_id: int
    note: str | None = Field(default=None, max_length=1000)


def _own_case(conn, case_id: int, user_id: int) -> dict:
    row = conn.execute(
        "SELECT * FROM cases WHERE id = ? AND user_id = ?", (case_id, user_id)
    ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Case not found")
    return dict(row)


def _case_detail(conn, case: dict) -> dict:
    items = [
        dict(row)
        for row in conn.execute(
            "SELECT * FROM case_items WHERE case_id = ? ORDER BY created_at, id",
            (case["id"],),
        ).fetchall()
    ]
    targets_by_type = {item_type: {} for item_type in ITEM_TYPES}
    for item_type, table in _ITEM_TABLES.items():
        item_ids = list(
            dict.fromkeys(
                item["item_id"] for item in items if item["item_type"] == item_type
            )
        )
        # Keep well below SQLite's bound-variable limit even for unusually
        # large analyst cases, while reducing the normal path to one lookup
        # per referenced type rather than one lookup per item.
        for offset in range(0, len(item_ids), 500):
            batch = item_ids[offset : offset + 500]
            placeholders = ",".join("?" for _ in batch)
            targets = conn.execute(
                f"SELECT * FROM {table} WHERE id IN ({placeholders})", batch
            ).fetchall()
            targets_by_type[item_type].update({target["id"]: dict(target) for target in targets})

    for item in items:
        target = targets_by_type[item["item_type"]].get(item["item_id"])
        if target is None:
            item["target"] = None
            item["target_missing"] = True
        else:
            item["target"] = {
                "id": target["id"],
                "title": target.get("title") or target.get("name") or target.get("value"),
                "category": target.get("category") or target.get("entity_type") or target.get("claim_type"),
                "status": target.get("status") or target.get("verification_status"),
            }
    return {**case, "items": items, "item_count": len(items)}


@router.post("", status_code=201)
def create_case(payload: CaseCreate, user=Depends(require_user)):
    conn = get_connection()
    try:
        cursor = conn.execute(
            "INSERT INTO cases (user_id, title, description) VALUES (?, ?, ?)",
            (user["id"], payload.title, payload.description),
        )
        conn.commit()
        return _case_detail(conn, _own_case(conn, cursor.lastrowid, user["id"]))
    finally:
        conn.close()


@router.get("")
def list_cases(user=Depends(require_user)):
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT c.*, (SELECT COUNT(*) FROM case_items i WHERE i.case_id = c.id) AS item_count "
            "FROM cases c WHERE c.user_id = ? ORDER BY c.updated_at DESC",
            (user["id"],),
        ).fetchall()
        return {"count": len(rows), "items": [dict(r) for r in rows]}
    finally:
        conn.close()


@router.get("/{case_id}")
def get_case(case_id: int, user=Depends(require_user)):
    conn = get_connection()
    try:
        return _case_detail(conn, _own_case(conn, case_id, user["id"]))
    finally:
        conn.close()


@router.patch("/{case_id}")
def patch_case(case_id: int, payload: CasePatch, user=Depends(require_user)):
    if payload.status is not None and payload.status not in CASE_STATUSES:
        raise HTTPException(status_code=422, detail=f"status must be one of {CASE_STATUSES}")
    conn = get_connection()
    try:
        _own_case(conn, case_id, user["id"])
        for field_name in ("title", "description", "status"):
            value = getattr(payload, field_name)
            if value is not None:
                conn.execute(
                    f"UPDATE cases SET {field_name} = ?, updated_at = datetime('now') WHERE id = ?",
                    (value, case_id),
                )
        conn.commit()
        return _case_detail(conn, _own_case(conn, case_id, user["id"]))
    finally:
        conn.close()


@router.delete("/{case_id}", status_code=204)
def delete_case(case_id: int, user=Depends(require_user)):
    conn = get_connection()
    try:
        _own_case(conn, case_id, user["id"])
        conn.execute("DELETE FROM case_items WHERE case_id = ?", (case_id,))
        conn.execute("DELETE FROM cases WHERE id = ?", (case_id,))
        conn.commit()
        return None
    finally:
        conn.close()


@router.post("/{case_id}/items", status_code=201)
def add_item(case_id: int, payload: ItemCreate, user=Depends(require_user)):
    if payload.item_type not in ITEM_TYPES:
        raise HTTPException(status_code=422, detail=f"item_type must be one of {ITEM_TYPES}")
    conn = get_connection()
    try:
        _own_case(conn, case_id, user["id"])
        table = _ITEM_TABLES[payload.item_type]
        if not conn.execute(
            f"SELECT 1 FROM {table} WHERE id = ?", (payload.item_id,)
        ).fetchone():
            raise HTTPException(status_code=422, detail=f"{payload.item_type} not found")
        cursor = conn.execute(
            "INSERT OR IGNORE INTO case_items (case_id, item_type, item_id, note, added_by) "
            "VALUES (?, ?, ?, ?, ?)",
            (case_id, payload.item_type, payload.item_id, payload.note, user["id"]),
        )
        conn.execute(
            "UPDATE cases SET updated_at = datetime('now') WHERE id = ?", (case_id,)
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM case_items WHERE case_id = ? AND item_type = ? AND item_id = ?",
            (case_id, payload.item_type, payload.item_id),
        ).fetchone()
        return dict(row)
    finally:
        conn.close()


@router.delete("/{case_id}/items/{item_row_id}", status_code=204)
def remove_item(case_id: int, item_row_id: int, user=Depends(require_user)):
    conn = get_connection()
    try:
        _own_case(conn, case_id, user["id"])
        conn.execute(
            "DELETE FROM case_items WHERE id = ? AND case_id = ?",
            (item_row_id, case_id),
        )
        conn.execute(
            "UPDATE cases SET updated_at = datetime('now') WHERE id = ?", (case_id,)
        )
        conn.commit()
        return None
    finally:
        conn.close()
