"""Migration 025 adds only justified cascades to the membership junction."""

from __future__ import annotations


def test_migration_025_cleans_orphans_and_enforces_parent_lifecycles(db_path, caplog):
    from app.database.db import get_connection
    from app.database.migrations import run_migrations

    conn = get_connection()
    conn.execute("PRAGMA foreign_keys = OFF")
    conn.execute("DROP TABLE situation_events")
    conn.execute(
        """CREATE TABLE situation_events (
            situation_id INTEGER NOT NULL,
            event_id INTEGER NOT NULL,
            relationship TEXT NOT NULL DEFAULT 'related_event',
            confidence REAL,
            reason TEXT,
            signals TEXT NOT NULL DEFAULT '[]',
            added_by INTEGER,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            PRIMARY KEY (situation_id, event_id)
        )"""
    )
    conn.execute("INSERT INTO events (title, category) VALUES ('Valid one', 'test')")
    event_one = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
    conn.execute("INSERT INTO events (title, category) VALUES ('Valid two', 'test')")
    event_two = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
    conn.execute("INSERT INTO situations (title) VALUES ('Valid situation')")
    situation_id = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
    conn.executemany(
        """INSERT INTO situation_events
           (situation_id, event_id, relationship, confidence, reason, signals, created_at)
           VALUES (?, ?, 'related_event', 0.8, 'fixture', '[]', '2026-01-01T00:00:00Z')""",
        [(situation_id, event_one), (situation_id, event_two), (999, event_one), (situation_id, 999)],
    )
    conn.execute("DELETE FROM schema_migrations WHERE version = 25")
    conn.commit()
    conn.execute("PRAGMA foreign_keys = ON")

    summary = run_migrations(conn)
    assert summary["applied"] == [25]
    assert conn.execute("SELECT COUNT(*) FROM situation_events").fetchone()[0] == 2
    foreign_keys = conn.execute("PRAGMA foreign_key_list(situation_events)").fetchall()
    assert {(row["table"], row["on_delete"]) for row in foreign_keys} == {
        ("situations", "CASCADE"),
        ("events", "CASCADE"),
    }
    assert conn.execute("PRAGMA foreign_key_check").fetchall() == []
    warning_text = " ".join(record.getMessage() for record in caplog.records)
    assert "missing situation: 1, missing event: 1" in warning_text

    conn.execute("DELETE FROM events WHERE id = ?", (event_one,))
    assert conn.execute(
        "SELECT COUNT(*) FROM situation_events WHERE event_id = ?", (event_one,)
    ).fetchone()[0] == 0
    conn.execute("DELETE FROM situations WHERE id = ?", (situation_id,))
    assert conn.execute(
        "SELECT COUNT(*) FROM situation_events WHERE situation_id = ?", (situation_id,)
    ).fetchone()[0] == 0
    conn.close()
