"""Stress and platform-specific regressions for SQLite hardening."""

from __future__ import annotations

import os
import sqlite3
import threading
from concurrent.futures import ThreadPoolExecutor


def test_retention_handles_large_expired_set_without_bound_parameters(db_path):
    from app.database.db import get_connection, purge_expired_events

    conn = get_connection()
    conn.executemany(
        "INSERT INTO events (title, category, event_time, source_count, unique_source_count) "
        "VALUES (?, 'other', '2020-01-01T00:00:00Z', 1, 1)",
        [(f"expired-{index}",) for index in range(1600)],
    )
    conn.executemany(
        "INSERT INTO events (title, category, event_time, source_count, unique_source_count) "
        "VALUES (?, 'other', datetime('now'), 1, 1)",
        [(f"current-{index}",) for index in range(20)],
    )
    conn.commit()
    conn.close()

    assert purge_expired_events(retention_days=30) == 1600

    conn = get_connection()
    try:
        assert conn.execute("SELECT COUNT(*) FROM events").fetchone()[0] == 20
        assert conn.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
        assert conn.execute("PRAGMA foreign_key_check").fetchall() == []
    finally:
        conn.close()


def test_concurrent_database_readers_and_writer(db_path):
    from app.database.db import get_connection, write_connection

    barrier = threading.Barrier(3)

    def writer():
        barrier.wait()
        with write_connection() as conn:
            conn.executemany(
                "INSERT INTO events (title, category, event_time, source_count, unique_source_count) "
                "VALUES (?, 'other', datetime('now'), 1, 1)",
                [(f"concurrent-{index}",) for index in range(500)],
            )

    def reader():
        barrier.wait()
        observed = 0
        for _ in range(12):
            conn = get_connection()
            try:
                observed = max(observed, conn.execute("SELECT COUNT(*) FROM events").fetchone()[0])
            finally:
                conn.close()
        return observed

    with ThreadPoolExecutor(max_workers=3) as pool:
        write_future = pool.submit(writer)
        reader_futures = [pool.submit(reader) for _ in range(2)]
        write_future.result(timeout=30)
        for future in reader_futures:
            assert future.result(timeout=30) >= 0

    conn = get_connection()
    try:
        assert conn.execute("SELECT COUNT(*) FROM events WHERE title LIKE 'concurrent-%'").fetchone()[0] == 500
        assert conn.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    finally:
        conn.close()


def test_windows_lock_backend_locks_and_unlocks_stable_byte(tmp_path):
    from app.database import migrations

    class FakeMsvcrt:
        LK_NBLCK = 1
        LK_UNLCK = 2

        def __init__(self):
            self.operations = []

        def locking(self, descriptor, mode, count):
            self.operations.append((os.lseek(descriptor, 0, os.SEEK_CUR), mode, count))

    lock_path = tmp_path / "windows-lock-file"
    descriptor = os.open(lock_path, os.O_CREAT | os.O_RDWR, 0o600)
    fake = FakeMsvcrt()
    try:
        migrations._lock_migration_file(descriptor, platform="nt", windows_api=fake)
        migrations._unlock_migration_file(descriptor, platform="nt", windows_api=fake)
        assert os.fstat(descriptor).st_size >= 1
        assert fake.operations == [(0, fake.LK_NBLCK, 1), (0, fake.LK_UNLCK, 1)]
    finally:
        os.close(descriptor)


def test_retention_failure_rolls_back_all_deletions(db_path):
    from app.database import db as database

    conn = database.get_connection()
    conn.executemany(
        "INSERT INTO events (title, category, event_time, source_count, unique_source_count) "
        "VALUES (?, 'other', '2020-01-01T00:00:00Z', 1, 1)",
        [(f"old-{index}",) for index in range(1100)],
    )
    conn.execute(
        """
        CREATE TRIGGER injected_retention_failure BEFORE DELETE ON events
        BEGIN SELECT RAISE(ABORT, 'injected retention failure'); END
        """
    )
    conn.commit()
    conn.close()

    try:
        database.purge_expired_events(retention_days=30)
    except sqlite3.IntegrityError as exc:
        assert "injected retention failure" in str(exc)
    else:
        raise AssertionError("injected failure was not raised")

    conn = database.get_connection()
    try:
        assert conn.execute("SELECT COUNT(*) FROM events").fetchone()[0] == 1100
    finally:
        conn.close()
