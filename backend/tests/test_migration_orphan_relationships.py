"""Regression tests for orphan relationship handling in migration 006."""

from __future__ import annotations

import sqlite3


def test_migration_006_preserves_valid_rows_and_logs_drops_orphans(tmp_path, caplog):
    from app.database.migrations import _m006_foreign_keys

    path = tmp_path / "legacy-relations.db"
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = OFF")
    conn.executescript(
        """
        CREATE TABLE events (id INTEGER PRIMARY KEY);
        CREATE TABLE articles (id INTEGER PRIMARY KEY);
        INSERT INTO events(id) VALUES (1);
        INSERT INTO articles(id) VALUES (1);

        CREATE TABLE event_articles (event_id INTEGER, article_id INTEGER);
        INSERT INTO event_articles VALUES (1, 1);
        INSERT INTO event_articles VALUES (404, 1);
        INSERT INTO event_articles VALUES (1, 404);

        CREATE TABLE event_likes (
            event_id INTEGER, user_id TEXT, created_at TEXT
        );
        INSERT INTO event_likes VALUES (1, 'valid-user', '2024-01-01T00:00:00Z');
        INSERT INTO event_likes VALUES (404, 'orphan-user', '2024-01-02T00:00:00Z');

        CREATE TABLE event_comments (
            id INTEGER PRIMARY KEY, event_id INTEGER, user_id TEXT,
            author TEXT, body TEXT, created_at TEXT
        );
        INSERT INTO event_comments VALUES
            (10, 1, 'valid-user', 'Analyst', 'valid comment', '2024-01-01T00:00:00Z');
        INSERT INTO event_comments VALUES
            (11, 404, 'orphan-user', 'Former user', 'orphan comment', '2024-01-02T00:00:00Z');
        """
    )
    conn.commit()

    _m006_foreign_keys(conn)
    conn.commit()
    conn.execute("PRAGMA foreign_keys = ON")

    assert [tuple(row) for row in conn.execute("SELECT event_id, article_id FROM event_articles")] == [(1, 1)]
    assert [tuple(row) for row in conn.execute("SELECT event_id, user_id FROM event_likes")] == [
        (1, "valid-user")
    ]
    assert [tuple(row) for row in conn.execute("SELECT id, event_id, body FROM event_comments")] == [
        (10, 1, "valid comment")
    ]
    assert conn.execute("PRAGMA foreign_key_check").fetchall() == []

    warning_text = " ".join(record.getMessage() for record in caplog.records)
    assert "2 orphan rows in event_articles" in warning_text
    assert "1 orphan rows in event_likes" in warning_text
    assert "1 orphan rows in event_comments" in warning_text
    conn.close()
