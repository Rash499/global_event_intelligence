"""SQLite backup/recovery tests use real disposable WAL databases."""

from __future__ import annotations

import sqlite3
import shutil
from pathlib import Path

import pytest


def _connect_wal(path: Path) -> sqlite3.Connection:
    conn = sqlite3.connect(path, timeout=5)
    assert conn.execute("PRAGMA journal_mode=WAL").fetchone()[0].lower() == "wal"
    conn.execute("CREATE TABLE IF NOT EXISTS backup_probe (id INTEGER PRIMARY KEY, value TEXT NOT NULL)")
    conn.commit()
    return conn


def _rows(path: Path) -> list[tuple[int, str]]:
    with sqlite3.connect(path) as conn:
        return conn.execute("SELECT id,value FROM backup_probe ORDER BY id").fetchall()


def _integrity(path: Path) -> None:
    with sqlite3.connect(path) as conn:
        assert conn.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
        assert conn.execute("PRAGMA foreign_key_check").fetchall() == []


def test_wal_committed_data_is_restored_by_sqlite_backup_api(db_path, monkeypatch):
    """The old raw-copy fallback omitted committed rows held in a WAL file."""
    from app.database import db as database

    writer = _connect_wal(db_path)
    writer.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    reader = sqlite3.connect(db_path, timeout=5)
    reader.execute("BEGIN")
    reader.execute("SELECT COUNT(*) FROM backup_probe").fetchone()  # pin pre-write snapshot
    writer.execute("INSERT INTO backup_probe(value) VALUES('committed-only-in-wal')")
    writer.commit()
    assert Path(f"{db_path}-wal").exists()

    # Reproduce why copying only the main file was unsafe: the active reader
    # prevents checkpointing the writer's committed frame into that file.
    unsafe_copy = db_path.with_name("unsafe-main-file-only-copy.db")
    shutil.copy2(db_path, unsafe_copy)
    assert _rows(unsafe_copy) == []

    result = database.backup_database("wal-regression")
    backup = Path(result["path"])
    assert result["created"] is True
    assert _rows(db_path) == [(1, "committed-only-in-wal")]
    assert _rows(backup) == _rows(db_path)

    restored = db_path.with_name("restored-from-wal-backup.db")
    with sqlite3.connect(backup) as source, sqlite3.connect(restored) as destination:
        source.backup(destination)
    assert _rows(restored) == _rows(db_path)
    _integrity(backup)
    _integrity(restored)

    reader.close()
    writer.close()


def test_backup_during_active_reader_is_a_complete_snapshot(db_path):
    from app.database import db as database

    writer = _connect_wal(db_path)
    writer.executemany("INSERT INTO backup_probe(value) VALUES(?)", [(f"row-{i}",) for i in range(20)])
    writer.commit()
    reader = sqlite3.connect(db_path, timeout=5)
    reader.execute("BEGIN")
    assert reader.execute("SELECT COUNT(*) FROM backup_probe").fetchone()[0] == 20

    result = database.backup_database("active-reader")
    assert result["created"] is True
    assert _rows(Path(result["path"])) == _rows(db_path)
    _integrity(Path(result["path"]))
    reader.close()
    writer.close()


def test_backup_during_active_writer_excludes_uncommitted_then_captures_commit(db_path):
    from app.database import db as database

    writer = _connect_wal(db_path)
    writer.execute("INSERT INTO backup_probe(value) VALUES('already-committed')")
    writer.commit()
    writer.execute("BEGIN IMMEDIATE")
    writer.execute("INSERT INTO backup_probe(value) VALUES('not-committed-yet')")

    during_write = database.backup_database("during-writer")
    assert during_write["created"] is True
    assert _rows(Path(during_write["path"])) == [(1, "already-committed")]
    _integrity(Path(during_write["path"]))

    writer.commit()
    after_commit = database.backup_database("after-writer")
    assert after_commit["created"] is True
    assert _rows(Path(after_commit["path"])) == [
        (1, "already-committed"),
        (2, "not-committed-yet"),
    ]
    writer.close()


def test_sqlite_backup_failure_never_falls_back_to_raw_copy(db_path, monkeypatch):
    from app.database import db as database

    writer = _connect_wal(db_path)
    writer.execute("INSERT INTO backup_probe(value) VALUES('committed-row')")
    writer.commit()
    writer.close()

    def fail_backup(_source, _destination):
        raise sqlite3.OperationalError("injected backup API failure")

    monkeypatch.setattr(database, "_run_sqlite_backup", fail_backup)
    before = set(db_path.parent.iterdir())
    with pytest.raises(RuntimeError, match="SQLite backup failed"):
        database.backup_database("forced-failure")
    after = set(db_path.parent.iterdir())
    assert not [path for path in after - before if path.suffix == ".bak" or path.suffix == ".partial"]
    assert _rows(db_path) == [(1, "committed-row")]


def test_backup_destination_creation_failure_is_explicit_and_cleans_temp(db_path, monkeypatch):
    from app.database import db as database

    writer = _connect_wal(db_path)
    writer.execute("INSERT INTO backup_probe(value) VALUES('still-safe')")
    writer.commit()
    writer.close()

    def fail_tempfile(*_args, **_kwargs):
        raise PermissionError("injected destination failure")

    monkeypatch.setattr(database.tempfile, "mkstemp", fail_tempfile)
    with pytest.raises(RuntimeError, match="SQLite backup failed"):
        database.backup_database("destination-failure")
    assert not list(db_path.parent.glob("*.destination-failure.bak"))
    assert not list(db_path.parent.glob(".*.partial"))
    assert _rows(db_path) == [(1, "still-safe")]


def test_interrupted_backup_removes_incomplete_artifact(db_path, monkeypatch):
    from app.database import db as database

    writer = _connect_wal(db_path)
    writer.execute("INSERT INTO backup_probe(value) VALUES('source-row')")
    writer.commit()
    writer.close()

    def interrupt(_source, destination):
        destination.execute("CREATE TABLE partial_copy (value TEXT)")
        raise KeyboardInterrupt("simulated interruption")

    monkeypatch.setattr(database, "_run_sqlite_backup", interrupt)
    with pytest.raises(KeyboardInterrupt, match="simulated interruption"):
        database.backup_database("interrupted")
    assert not list(db_path.parent.glob("*.interrupted.bak"))
    assert not list(db_path.parent.glob(".*.partial"))
    assert _rows(db_path) == [(1, "source-row")]


def test_pre_migration_backup_failure_blocks_migration(db_path, monkeypatch):
    from app.database import db as database
    from app.database import migrations

    conn = database.get_connection(db_path)
    conn.execute("DELETE FROM schema_migrations WHERE version > 5")
    conn.commit()
    assert migrations.current_version(conn) == 5
    from types import SimpleNamespace

    monkeypatch.setattr(
        migrations,
        "settings",
        SimpleNamespace(
            is_test=False,
            db_backup_before_migration=True,
            ensure_data_dir=lambda: None,
        ),
    )

    def fail_required_backup(_reason, *, source_path=None):
        raise RuntimeError("backup failed")

    monkeypatch.setattr(database, "backup_database", fail_required_backup)
    try:
        with pytest.raises(RuntimeError, match="backup failed"):
            migrations.run_migrations(conn)
        assert migrations.current_version(conn) == 5
    finally:
        conn.close()
