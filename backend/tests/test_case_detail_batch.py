"""Case detail hydration uses bounded batched target lookups."""

from __future__ import annotations


def test_case_detail_batches_targets_by_type_and_preserves_missing_behavior(conn):
    from app.api.cases import _case_detail

    event_ids = [
        conn.execute(
            "INSERT INTO events (title, category) VALUES (?, 'case_batch')",
            (f"Case event {index}",),
        ).lastrowid
        for index in range(40)
    ]
    situation_id = conn.execute(
        "INSERT INTO situations (title, event_count) VALUES ('Case situation', 0)"
    ).lastrowid
    entity_id = conn.execute(
        "INSERT INTO entities (name, normalized_name, entity_type) VALUES ('NATO', 'nato', 'organization')"
    ).lastrowid
    claim_id = conn.execute(
        "INSERT INTO event_claims (event_id, claim_type, value) VALUES (?, 'assertion', 'Claim text')",
        (event_ids[0],),
    ).lastrowid
    case_id = 901
    for item_type, item_id in [
        *(("event", event_id) for event_id in event_ids),
        ("situation", situation_id),
        ("entity", entity_id),
        ("claim", claim_id),
        ("event", 999999),
    ]:
        conn.execute(
            "INSERT INTO case_items (case_id, item_type, item_id) VALUES (?, ?, ?)",
            (case_id, item_type, item_id),
        )
    conn.commit()

    select_statements = []
    conn.set_trace_callback(
        lambda statement: select_statements.append(statement)
        if statement.lstrip().upper().startswith("SELECT")
        else None
    )
    detail = _case_detail(conn, {"id": case_id, "title": "Batch case"})
    conn.set_trace_callback(None)

    assert len(detail["items"]) == 44
    assert detail["item_count"] == 44
    assert len(select_statements) == 5  # membership list plus four type batches
    targets = {(item["item_type"], item["item_id"]): item for item in detail["items"]}
    assert targets[("event", event_ids[0])]["target"] == {
        "id": event_ids[0],
        "title": "Case event 0",
        "category": "case_batch",
        "status": None,
    }
    assert targets[("situation", situation_id)]["target"]["title"] == "Case situation"
    assert targets[("entity", entity_id)]["target"]["category"] == "organization"
    assert targets[("claim", claim_id)]["target"] == {
        "id": claim_id,
        "title": "Claim text",
        "category": "assertion",
        "status": "unverified",
    }
    missing = targets[("event", 999999)]
    assert missing["target"] is None
    assert missing["target_missing"] is True
