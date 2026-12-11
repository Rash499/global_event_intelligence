"""Plan regression for the default event feed order."""

from __future__ import annotations


def test_recent_event_feed_uses_occurrence_order_index(conn):
    plan = conn.execute(
        """
        EXPLAIN QUERY PLAN
        SELECT e.id
        FROM events e
        WHERE e.importance >= ?
        ORDER BY COALESCE(e.occurred_at, e.event_time) DESC, e.id DESC
        LIMIT ?
        """,
        (1, 51),
    ).fetchall()
    details = [row["detail"] for row in plan]
    assert any("idx_events_feed_occurrence" in detail for detail in details), details
    assert not any("USE TEMP B-TREE FOR ORDER BY" in detail for detail in details), details
