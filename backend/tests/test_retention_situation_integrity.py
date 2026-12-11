"""Event retention must keep situation membership and derived counts consistent."""

from __future__ import annotations


def test_retention_removes_expired_situation_memberships_and_recomputes_counts(db_path):
    from app.database.db import get_connection, purge_expired_events

    conn = get_connection()
    conn.execute(
        "INSERT INTO events (title, category, event_time, source_count, unique_source_count) "
        "VALUES ('Expired event', 'other', '2020-01-01T00:00:00Z', 7, 7)"
    )
    expired_event_id = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
    conn.execute(
        "INSERT INTO events (title, category, event_time, source_count, unique_source_count) "
        "VALUES ('Current event', 'other', datetime('now'), 3, 3)"
    )
    current_event_id = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
    conn.execute("INSERT INTO situations (id, title, event_count, source_count) VALUES (501, 'Mixed', 2, 10)")
    conn.execute("INSERT INTO situations (id, title, event_count, source_count) VALUES (502, 'Expired only', 1, 7)")
    conn.execute(
        "INSERT INTO situation_events (situation_id, event_id, relationship) VALUES (?, ?, 'related_event')",
        (501, expired_event_id),
    )
    conn.execute(
        "INSERT INTO situation_events (situation_id, event_id, relationship) VALUES (?, ?, 'related_event')",
        (501, current_event_id),
    )
    conn.execute(
        "INSERT INTO situation_events (situation_id, event_id, relationship) VALUES (?, ?, 'related_event')",
        (502, expired_event_id),
    )
    conn.commit()
    conn.close()

    assert purge_expired_events(retention_days=30) == 1

    conn = get_connection()
    try:
        assert conn.execute(
            "SELECT COUNT(*) FROM situation_events WHERE event_id = ?", (expired_event_id,)
        ).fetchone()[0] == 0
        assert [
            row["event_id"]
            for row in conn.execute(
                "SELECT event_id FROM situation_events WHERE situation_id = 501"
            ).fetchall()
        ] == [current_event_id]
        mixed = conn.execute(
            "SELECT event_count, source_count FROM situations WHERE id = 501"
        ).fetchone()
        assert (mixed["event_count"], mixed["source_count"]) == (1, 3)
        emptied = conn.execute(
            "SELECT event_count, source_count FROM situations WHERE id = 502"
        ).fetchone()
        assert (emptied["event_count"], emptied["source_count"]) == (0, 0)
        assert conn.execute("PRAGMA foreign_key_check").fetchall() == []
    finally:
        conn.close()
