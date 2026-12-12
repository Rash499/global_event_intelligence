"""Claim verification API (master plan Phase 4).

Extraction and reads are available to any caller of the event;
changing a claim's verification state or analyst note requires a
signed-in user. The analyst's state is never overwritten by the
automatic agreement suggestion.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..database.db import get_connection
from ..intelligence import claims as claims_svc
from .auth import require_user

router = APIRouter(prefix="/api", tags=["claims"])


class ClaimPatch(BaseModel):
    verification_status: str | None = None
    analyst_note: str | None = Field(default=None, max_length=2000)


@router.get("/events/{event_id}/claims")
def list_claims(event_id: int):
    conn = get_connection()
    try:
        if not conn.execute("SELECT 1 FROM events WHERE id = ?", (event_id,)).fetchone():
            raise HTTPException(status_code=404, detail="Event not found")
        claims = [
            dict(row)
            for row in conn.execute(
                """
                SELECT c.*, a.publisher, a.publisher_domain, a.url AS article_url
                FROM event_claims c LEFT JOIN articles a ON a.id = c.article_id
                WHERE c.event_id = ? ORDER BY c.claim_type, c.id
                """,
                (event_id,),
            ).fetchall()
        ]
    finally:
        conn.close()
    return {
        "event_id": event_id,
        "claims": claims,
        "agreement": claims_svc.agreement_summary(claims),
    }


@router.post("/events/{event_id}/claims/extract")
def extract(event_id: int, user=Depends(require_user)):
    conn = get_connection()
    try:
        if not conn.execute("SELECT 1 FROM events WHERE id = ?", (event_id,)).fetchone():
            raise HTTPException(status_code=404, detail="Event not found")
        return claims_svc.extract_event_claims(conn, event_id)
    finally:
        conn.close()


@router.patch("/claims/{claim_id}")
def patch_claim(claim_id: int, payload: ClaimPatch, user=Depends(require_user)):
    if (
        payload.verification_status is not None
        and payload.verification_status not in claims_svc.VERIFICATION_STATES
    ):
        raise HTTPException(
            status_code=422,
            detail=f"verification_status must be one of {claims_svc.VERIFICATION_STATES}",
        )
    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT * FROM event_claims WHERE id = ?", (claim_id,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Claim not found")
        if payload.verification_status is not None:
            conn.execute(
                "UPDATE event_claims SET verification_status = ?, verified_by = ?, "
                "verified_at = datetime('now') WHERE id = ?",
                (payload.verification_status, user["id"], claim_id),
            )
        if payload.analyst_note is not None:
            conn.execute(
                "UPDATE event_claims SET analyst_note = ? WHERE id = ?",
                (payload.analyst_note, claim_id),
            )
        conn.commit()
        updated = conn.execute(
            "SELECT * FROM event_claims WHERE id = ?", (claim_id,)
        ).fetchone()
        return dict(updated)
    finally:
        conn.close()
