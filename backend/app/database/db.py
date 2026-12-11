"""SQLite connection lifecycle, migration bootstrap and retention.

The connection path is derived from ``Settings.database_url`` so the documented
configuration is the only source of truth.
"""

from __future__ import annotations

import logging
import os
import sqlite3
import tempfile
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

from ..config import settings

logger = logging.getLogger(__name__)

# ``DB_PATH`` is the configured database file. ``get_connection`` resolves its
# path at call time (rather than binding it at import) so tests can point a
# module-level ``DB_PATH`` at a temporary file and all layers follow.
DB_PATH = settings.ensure_data_dir()
BUSY_TIMEOUT_MS = settings.db_busy_timeout_ms


def current_db_path() -> Path:
    """Resolve the active database path.

    Module attribute first (patched by tests), otherwise the configured
    ``DATABASE_URL``. This keeps a single source of truth while remaining
    testable.
    """
    candidate = globals().get("DB_PATH")
    if candidate:
        return Path(candidate)
    return settings.db_path


def _safe_round(value, digits):
    """NULL-safe replacement for SQLite's ``round()``.

    ``round(NULL, 2)`` is NULL in SQLite, and SQLite refuses to hand NULL to a
    user-defined function ("user-defined function raised exception" -> 500).
    Wrapping the call keeps aggregates over empty/sparse tables returning NULL
    instead of failing, which is what the API contracts promise.
    """
    if value is None:
        return None
    try:
        return round(float(value), int(digits))
    except (TypeError, ValueError):
        return None


def _secure_sqlite_file(path: Path) -> None:
    """Restrict SQLite database and sidecar files to the owning OS user."""
    if os.name == "posix" and path.exists():
        path.chmod(0o600)


def get_connection(db_path: Path | None = None) -> sqlite3.Connection:
    """Return a configured connection (row factory, busy timeout, WAL)."""
    path = Path(db_path) if db_path else current_db_path()
    if os.name == "posix":
        # Create new databases with restrictive permissions and correct any
        # overly broad mode on an existing database before SQLite opens it.
        descriptor = os.open(path, os.O_CREAT | os.O_RDWR, 0o600)
        os.close(descriptor)
        _secure_sqlite_file(path)
    conn = sqlite3.connect(path, timeout=BUSY_TIMEOUT_MS / 1000)
    conn.row_factory = sqlite3.Row
    # Registered on every connection so aggregate rounding stays NULL-safe on
    # any SQLite build (behaviour differs across versions and distributions).
    conn.create_function("round", 2, _safe_round, deterministic=True)
    conn.execute(f"PRAGMA busy_timeout = {BUSY_TIMEOUT_MS}")
    # Foreign keys are off by default in SQLite and must be enabled per
    # connection.
    conn.execute("PRAGMA foreign_keys = ON")
    if settings.db_wal_enabled:
        try:
            conn.execute("PRAGMA journal_mode = WAL")
            conn.execute("PRAGMA synchronous = NORMAL")
        except sqlite3.Error:
            # A database on a filesystem without WAL support still works.
            logger.warning("WAL mode unavailable for %s; continuing", path)
    if os.name == "posix":
        _secure_sqlite_file(Path(f"{path}-wal"))
        _secure_sqlite_file(Path(f"{path}-shm"))
    return conn


@contextmanager
def write_connection(db_path: Path | None = None):
    """Yield a connection holding the write lock for the whole block.

    ``sqlite3`` opens transactions in *deferred* mode, so a read-then-write
    transaction has to upgrade its lock and can fail with ``SQLITE_BUSY``
    immediately (the busy timeout does not apply to upgrades). Ingestion reads
    existing articles and then inserts, so the lock is taken up front with
    ``BEGIN IMMEDIATE`` and the busy timeout then applies.
    """
    conn = get_connection(db_path)
    conn.isolation_level = None
    try:
        conn.execute("BEGIN IMMEDIATE")
        yield conn
        conn.execute("COMMIT")
    except Exception:
        try:
            conn.execute("ROLLBACK")
        except sqlite3.Error:
            pass
        raise
    finally:
        conn.close()


@contextmanager
def read_connection(db_path: Path | None = None):
    conn = get_connection(db_path)
    try:
        yield conn
    finally:
        conn.close()


def _run_sqlite_backup(source: sqlite3.Connection, destination: sqlite3.Connection) -> None:
    """Copy one consistent SQLite snapshot, including committed WAL pages."""
    source.backup(destination, pages=256, sleep=0.1)


def backup_database(reason: str = "manual", source_path: Path | None = None) -> dict:
    """Create an atomic, SQLite-consistent backup beside the source database.

    The Online Backup API reads committed pages from the database and WAL as a
    consistent snapshot. A temporary destination is fully written and checked
    before it replaces the named backup. A raw copy of the main database file
    is deliberately never used as a fallback: it can omit committed WAL data.
    """
    source = Path(source_path) if source_path is not None else current_db_path()
    if not source.exists():
        return {"created": False, "reason": "database does not exist yet"}

    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    target = source.with_name(f"{source.stem}.{stamp}.{reason}.bak")
    source_conn: sqlite3.Connection | None = None
    destination_conn: sqlite3.Connection | None = None
    temporary_path: Path | None = None
    try:
        descriptor, temporary_name = tempfile.mkstemp(
            prefix=f".{target.name}.", suffix=".partial", dir=target.parent
        )
        temporary_path = Path(temporary_name)
        os.close(descriptor)
        timeout_seconds = BUSY_TIMEOUT_MS / 1000
        source_conn = sqlite3.connect(source, timeout=timeout_seconds)
        destination_conn = sqlite3.connect(temporary_path, timeout=timeout_seconds)
        _run_sqlite_backup(source_conn, destination_conn)
        check = destination_conn.execute("PRAGMA quick_check").fetchone()
        if check is None or check[0] != "ok":
            raise sqlite3.DatabaseError(f"Backup quick_check failed: {check[0] if check else 'no result'}")

        destination_conn.close()
        destination_conn = None
        source_conn.close()
        source_conn = None
        if os.name == "posix":
            _secure_sqlite_file(temporary_path)
        os.replace(temporary_path, target)
        temporary_path = None
        return {"created": True, "path": str(target)}
    except BaseException as exc:
        logger.exception("SQLite backup failed for %s", source)
        if isinstance(exc, Exception):
            raise RuntimeError(f"SQLite backup failed for {source}: {exc}") from exc
        raise
    finally:
        for connection in (destination_conn, source_conn):
            if connection is not None:
                try:
                    connection.close()
                except sqlite3.Error:
                    logger.exception("Could not close a connection after SQLite backup %s", source)
        if temporary_path is not None:
            try:
                temporary_path.unlink(missing_ok=True)
            except OSError:
                logger.exception("Could not remove incomplete SQLite backup %s", temporary_path)


HISTORICAL_RETENTION_DAYS = max(30, settings.historical_retention_days)


def purge_expired_events(retention_days: int | None = None) -> int:
    """Delete events older than the retention window plus their dependants.

    Returns the number of deleted events. Child tables that reference
    ``events(id)`` with ``ON DELETE CASCADE`` are cleaned by SQLite, but the
    explicit deletes are kept for databases migrated from older schemas where
    the cascade was not declared.
    """
    days = max(1, retention_days or HISTORICAL_RETENTION_DAYS)
    with write_connection() as conn:
        # Stage expired IDs in a connection-local table. This avoids loading
        # every ID into Python and keeps SQL parameter counts independent of
        # retention volume while remaining inside this write transaction.
        conn.execute(
            "CREATE TEMP TABLE IF NOT EXISTS expired_event_ids (event_id INTEGER PRIMARY KEY)"
        )
        conn.execute("DELETE FROM expired_event_ids")
        conn.execute(
            """
            INSERT INTO expired_event_ids(event_id)
            SELECT id
            FROM events
            WHERE julianday(
                CASE
                    WHEN event_time IS NULL
                      OR TRIM(event_time) = ''
                      OR julianday(event_time) IS NULL
                    THEN created_at
                    ELSE event_time
                END
            ) < julianday('now', '-' || ? || ' days')
            """,
            (days,),
        )
        expired_count = conn.execute("SELECT COUNT(*) FROM expired_event_ids").fetchone()[0]
        if not expired_count:
            return 0
        # Tables keyed by event_id, plus relationship/graph tables whose event
        # column is named differently. Only tables that actually carry the
        # column are touched, so the purge keeps working as the schema grows.
        child_tables = (
            "event_articles",
            "event_likes",
            "event_comments",
            "event_claims",
            "event_locations",
            "event_timeline",
            "event_entity_mentions",
            "alerts",
        )
        for table in child_tables:
            if _table_exists(conn, table) and _column_exists(conn, table, "event_id"):
                conn.execute(
                    f"DELETE FROM {table} WHERE event_id IN (SELECT event_id FROM expired_event_ids)"
                )
        for table, column in (
            ("event_relationships", "source_event_id"),
            ("event_relationships", "target_event_id"),
        ):
            if _table_exists(conn, table) and _column_exists(conn, table, column):
                conn.execute(
                    f"DELETE FROM {table} WHERE {column} IN (SELECT event_id FROM expired_event_ids)"
                )

        has_situation_ids = (
            _table_exists(conn, "situation_events") and _table_exists(conn, "situations")
        )
        if has_situation_ids:
            conn.execute(
                "CREATE TEMP TABLE IF NOT EXISTS affected_situation_ids "
                "(situation_id INTEGER PRIMARY KEY)"
            )
            conn.execute("DELETE FROM affected_situation_ids")
            conn.execute(
                """
                INSERT OR IGNORE INTO affected_situation_ids(situation_id)
                SELECT se.situation_id
                FROM situation_events se
                JOIN situations s ON s.id = se.situation_id
                WHERE se.event_id IN (SELECT event_id FROM expired_event_ids)
                """
            )
        if _table_exists(conn, "situation_events"):
            conn.execute(
                "DELETE FROM situation_events WHERE event_id IN (SELECT event_id FROM expired_event_ids)"
            )

        conn.execute("DELETE FROM events WHERE id IN (SELECT event_id FROM expired_event_ids)")

        if has_situation_ids:
            from ..intelligence.situations import recompute_situation

            last_situation_id = -9223372036854775808
            while rows := conn.execute(
                """
                SELECT situation_id FROM affected_situation_ids
                WHERE situation_id > ? ORDER BY situation_id LIMIT 500
                """,
                (last_situation_id,),
            ).fetchall():
                for row in rows:
                    last_situation_id = row["situation_id"]
                    recompute_situation(conn, last_situation_id)

        # Prune orphan articles (no event links) older than the article window.
        conn.execute(
            """
            DELETE FROM articles
            WHERE NOT EXISTS (
                SELECT 1 FROM event_articles ea WHERE ea.article_id = articles.id
            )
              AND julianday(COALESCE(published_at, first_seen_at, CURRENT_TIMESTAMP))
                  < julianday('now', '-' || ? || ' days')
            """,
            (max(1, settings.retention_article_days),),
        )
        return expired_count


def _column_exists(conn: sqlite3.Connection, table: str, column: str) -> bool:
    return any(row[1] == column for row in conn.execute(f"PRAGMA table_info({table})"))


def _table_exists(conn: sqlite3.Connection, table: str) -> bool:
    row = conn.execute(
        "SELECT 1 FROM sqlite_master WHERE type IN ('table','view') AND name = ?",
        (table,),
    ).fetchone()
    return row is not None


def init_db() -> dict:
    """Create/upgrade the schema through the versioned migration runner."""
    from .migrations import run_migrations

    return run_migrations()
