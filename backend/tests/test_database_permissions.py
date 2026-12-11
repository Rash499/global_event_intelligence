"""SQLite main, sidecar, and snapshot files must not be world-readable."""

from __future__ import annotations

import os
import stat
from pathlib import Path

import pytest


pytestmark = pytest.mark.skipif(os.name != "posix", reason="POSIX file mode assertions")


def _mode(path):
    return stat.S_IMODE(path.stat().st_mode)


def test_connection_restricts_existing_database_and_wal_sidecars(db_path):
    from app.database.db import get_connection

    # Make the already-migrated fixture file permissive to verify that opening
    # it repairs permissions before application access.
    db_path.chmod(0o644)
    conn = get_connection()
    try:
        assert _mode(db_path) == 0o600
        conn.execute(
            "INSERT INTO events (title, category, event_time) "
            "VALUES ('permissions probe', 'other', datetime('now'))"
        )
        conn.commit()
        for sidecar in (db_path.with_name(f"{db_path.name}-wal"), db_path.with_name(f"{db_path.name}-shm")):
            assert sidecar.exists()
            assert _mode(sidecar) == 0o600
    finally:
        conn.close()


def test_created_database_and_backup_are_owner_only(db_path):
    from app.database import db as database

    db_path.unlink()
    database.init_db()
    conn = database.get_connection()
    conn.execute(
        "INSERT INTO events (title, category, event_time) "
        "VALUES ('backup permissions probe', 'other', datetime('now'))"
    )
    conn.commit()
    conn.close()

    result = database.backup_database("permissions")
    backup_path = Path(result["path"])
    assert result["created"] is True
    assert _mode(db_path) == 0o600
    assert _mode(backup_path) == 0o600
