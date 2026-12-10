"""Entities intelligence API routes."""

from __future__ import annotations

from fastapi import APIRouter
from fastapi import APIRouter, Body, Depends, HTTPException, Query
from ...database.db import get_connection, write_connection
from ..auth import get_optional_user, require_user
from .common import RelationshipVerificationRequest

router = APIRouter(tags=["intelligence"])


@router.get("/entities")
def entity_list(
    entity_type: str | None = None,
    q: str | None = None,
    limit: int = Query(50, ge=1, le=200),
):
    conditions, params = [], []
    if entity_type:
        conditions.append("entity_type = ?")
        params.append(entity_type)
    if q:
        conditions.append("(name LIKE ? OR description LIKE ?)")
        params.extend([f"%{q}%", f"%{q}%"])
    where = f"WHERE {' AND '.join(conditions)}" if conditions else ""
    conn = get_connection()
    try:
        rows = [
            dict(row)
            for row in conn.execute(
                f"""
                SELECT * FROM entities {where}
                ORDER BY mention_count DESC, name ASC
                LIMIT ?
                """,
                (*params, limit),
            ).fetchall()
        ]
    finally:
        conn.close()
    return {"items": rows, "count": len(rows)}


@router.get("/entities/{entity_id}")
def entity_detail(entity_id: int):
    conn = get_connection()
    try:
        entity = conn.execute("SELECT * FROM entities WHERE id = ?", (entity_id,)).fetchone()
        if not entity:
            raise HTTPException(status_code=404, detail="Entity not found")
        events = [
            dict(row)
            for row in conn.execute(
                """
                SELECT e.id, e.title, e.category, e.country_code, e.severity,
                       COALESCE(e.occurred_at, e.event_time) AS occurred_at, m.role
                FROM event_entity_mentions m
                JOIN events e ON e.id = m.event_id
                WHERE m.entity_id = ?
                ORDER BY COALESCE(e.occurred_at, e.event_time) DESC
                LIMIT 50
                """,
                (entity_id,),
            ).fetchall()
        ]
        aliases = [
            row["alias"]
            for row in conn.execute(
                "SELECT alias FROM entity_aliases WHERE entity_id = ?", (entity_id,)
            ).fetchall()
        ]
        relationships = [
            dict(row)
            for row in conn.execute(
                """
                SELECT r.id AS relationship_id, r.relationship, r.confidence, r.evidence,
                       r.verification_status,
                       en.id AS entity_id, en.name, en.entity_type
                FROM entity_relationships r
                JOIN entities en ON en.id = CASE
                    WHEN r.source_entity_id = ? THEN r.target_entity_id
                    ELSE r.source_entity_id END
                WHERE r.source_entity_id = ? OR r.target_entity_id = ?
                """,
                (entity_id, entity_id, entity_id),
            ).fetchall()
        ]
    finally:
        conn.close()
    return {**dict(entity), "aliases": aliases, "events": events, "relationships": relationships}


RELATIONSHIP_VERIFICATION_STATES = ("confirmed", "inferred", "disputed")


@router.get("/entities/{entity_id}/graph")
def entity_graph(entity_id: int):
    """One-hop relationship graph for the entity explorer (Phase 3).

    Nodes are the entity and its direct neighbours; edges carry the
    relationship type, extractor confidence, evidence text and the
    analyst verification state. Relationships are never invented:
    every edge comes from `entity_relationships`."""
    conn = get_connection()
    try:
        center = conn.execute("SELECT * FROM entities WHERE id = ?", (entity_id,)).fetchone()
        if not center:
            raise HTTPException(status_code=404, detail="Entity not found")
        edges = [
            dict(row)
            for row in conn.execute(
                """
                SELECT r.id, r.source_entity_id AS source, r.target_entity_id AS target,
                       r.relationship, r.confidence, r.evidence,
                       r.verification_status, r.valid_from, r.valid_to
                FROM entity_relationships r
                WHERE r.source_entity_id = ? OR r.target_entity_id = ?
                """,
                (entity_id, entity_id),
            ).fetchall()
        ]
        neighbour_ids = sorted({e["source"] for e in edges} | {e["target"] for e in edges})
        nodes = []
        if neighbour_ids:
            placeholders = ",".join("?" * len(neighbour_ids))
            nodes = [
                {
                    "id": row["id"],
                    "name": row["name"],
                    "entity_type": row["entity_type"],
                    "mention_count": row["mention_count"],
                }
                for row in conn.execute(
                    f"SELECT id, name, entity_type, mention_count FROM entities WHERE id IN ({placeholders})",
                    neighbour_ids,
                ).fetchall()
            ]
    finally:
        conn.close()
    return {"center": dict(center), "nodes": nodes, "edges": edges}


@router.patch("/entity-relationships/{relationship_id}")
def set_relationship_verification(
    relationship_id: int,
    payload: RelationshipVerificationRequest,
    user=Depends(require_user),
):
    if payload.verification_status not in RELATIONSHIP_VERIFICATION_STATES:
        raise HTTPException(
            status_code=422,
            detail=f"verification_status must be one of {RELATIONSHIP_VERIFICATION_STATES}",
        )
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM entity_relationships WHERE id = ?", (relationship_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Relationship not found")
        conn.execute(
            "UPDATE entity_relationships SET verification_status = ? WHERE id = ?",
            (payload.verification_status, relationship_id),
        )
        conn.commit()
        updated = conn.execute(
            "SELECT * FROM entity_relationships WHERE id = ?", (relationship_id,)
        ).fetchone()
        return dict(updated)
    finally:
        conn.close()
