"""Situation intelligence API (master plan Phase 2).

Reads are public like other intelligence reads; every mutation
requires a signed-in user (`require_user`) and is audited in
`situation_history`. Situations link distinct events — nothing here
merges or alters events themselves.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from ..database.db import get_connection
from ..intelligence import situations as svc
from .auth import require_user

router = APIRouter(prefix="/api/situations", tags=["situations"])


class DiscoverRequest(BaseModel):
    days: int = Field(default=14, ge=1, le=90)


class CreateRequest(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    event_ids: list[int] = Field(default_factory=list, max_length=500)


class PatchRequest(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    summary: str | None = Field(default=None, max_length=4000)
    status: str | None = None


class EventActionRequest(BaseModel):
    event_id: int
    action: str = "add"


class MergeRequest(BaseModel):
    source_id: int


class SplitRequest(BaseModel):
    event_ids: list[int] = Field(min_length=1, max_length=500)
    title: str | None = Field(default=None, min_length=3, max_length=200)


class NoteRequest(BaseModel):
    body: str = Field(min_length=1, max_length=2000)


def _detail_or_404(conn, situation_id: int) -> dict:
    detail = svc.situation_detail(conn, situation_id)
    if not detail or detail.get("merged_into_id"):
        raise HTTPException(status_code=404, detail="Situation not found")
    return detail


@router.get("")
def list_all(
    status: str | None = None,
    country: str | None = None,
    q: str | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
):
    if status and status not in svc.STATUSES:
        raise HTTPException(status_code=422, detail=f"status must be one of {svc.STATUSES}")
    conn = get_connection()
    try:
        return svc.list_situations(
            conn, status=status, country=country, q=q, limit=limit, offset=offset
        )
    finally:
        conn.close()


@router.post("/discover")
def discover(payload: DiscoverRequest | None = None, user=Depends(require_user)):
    conn = get_connection()
    try:
        return svc.discover_situations(
            conn, days=(payload.days if payload else 14), user_id=user["id"]
        )
    finally:
        conn.close()


@router.post("", status_code=201)
def create(payload: CreateRequest, user=Depends(require_user)):
    conn = get_connection()
    try:
        for event_id in payload.event_ids:
            if not conn.execute(
                "SELECT 1 FROM events WHERE id = ?", (event_id,)
            ).fetchone():
                raise HTTPException(status_code=422, detail=f"event {event_id} not found")
        situation = svc.create_situation(
            conn, title=payload.title, event_ids=payload.event_ids, user_id=user["id"]
        )
        return svc.situation_detail(conn, situation["id"])
    finally:
        conn.close()


@router.get("/{situation_id}")
def detail(situation_id: int):
    conn = get_connection()
    try:
        return _detail_or_404(conn, situation_id)
    finally:
        conn.close()


@router.patch("/{situation_id}")
def patch(situation_id: int, payload: PatchRequest, user=Depends(require_user)):
    if payload.status and payload.status not in svc.STATUSES:
        raise HTTPException(status_code=422, detail=f"status must be one of {svc.STATUSES}")
    conn = get_connection()
    try:
        _detail_or_404(conn, situation_id)
        if payload.title is not None:
            conn.execute(
                "UPDATE situations SET title = ?, updated_at = datetime('now') WHERE id = ?",
                (payload.title, situation_id),
            )
        if payload.summary is not None:
            conn.execute(
                "UPDATE situations SET summary = ?, summary_auto = 0, updated_at = datetime('now') WHERE id = ?",
                (payload.summary, situation_id),
            )
        if payload.status is not None:
            conn.execute(
                "UPDATE situations SET status = ?, status_reason = 'Set by analyst', updated_at = datetime('now') WHERE id = ?",
                (payload.status, situation_id),
            )
            svc._history(conn, situation_id, user["id"], "status_changed", {"status": payload.status})
        conn.commit()
        return _detail_or_404(conn, situation_id)
    finally:
        conn.close()


@router.post("/{situation_id}/events")
def event_action(situation_id: int, payload: EventActionRequest, user=Depends(require_user)):
    if payload.action not in ("add", "remove"):
        raise HTTPException(status_code=422, detail="action must be 'add' or 'remove'")
    conn = get_connection()
    try:
        _detail_or_404(conn, situation_id)
        if payload.action == "add":
            if not conn.execute(
                "SELECT 1 FROM events WHERE id = ?", (payload.event_id,)
            ).fetchone():
                raise HTTPException(status_code=422, detail="event not found")
            svc.attach_event(conn, situation_id, payload.event_id, user["id"])
        else:
            svc.detach_event(conn, situation_id, payload.event_id, user["id"])
        return _detail_or_404(conn, situation_id)
    finally:
        conn.close()


@router.post("/{situation_id}/merge")
def merge(situation_id: int, payload: MergeRequest, user=Depends(require_user)):
    conn = get_connection()
    try:
        _detail_or_404(conn, situation_id)
        try:
            svc.merge_situations(conn, situation_id, payload.source_id, user["id"])
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        return _detail_or_404(conn, situation_id)
    finally:
        conn.close()


@router.post("/{situation_id}/split", status_code=201)
def split(situation_id: int, payload: SplitRequest, user=Depends(require_user)):
    conn = get_connection()
    try:
        _detail_or_404(conn, situation_id)
        try:
            created = svc.split_situation(
                conn, situation_id, payload.event_ids, payload.title, user["id"]
            )
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        return _detail_or_404(conn, created["id"])
    finally:
        conn.close()


@router.post("/{situation_id}/notes", status_code=201)
def note(situation_id: int, payload: NoteRequest, user=Depends(require_user)):
    conn = get_connection()
    try:
        _detail_or_404(conn, situation_id)
        return svc.add_note(conn, situation_id, user["id"], payload.body.strip())
    finally:
        conn.close()
