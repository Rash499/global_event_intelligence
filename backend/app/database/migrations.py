"""Versioned database migrations.

``CREATE TABLE IF NOT EXISTS`` cannot express a schema change, so the database
now carries a ``schema_migrations`` ledger and every structural change is an
explicit, ordered, idempotent migration.

Rules that the runner enforces:

* migrations are applied in ascending version order inside one transaction each;
* a version recorded in the ledger is never applied twice;
* each migration is idempotent (``IF NOT EXISTS`` / column checks) so a
  partially applied database can be repaired;
* destructive migrations request a backup first via ``Migration(backup=True)``;
* existing databases created by the pre-migration code are adopted: migration
  ``001`` is the original bootstrap schema, so an existing file simply gets the
  ledger row and then receives ``002`` onwards.
"""

from __future__ import annotations

import errno
import logging
import os
import sqlite3
import time
from contextlib import contextmanager
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

from ..config import settings

logger = logging.getLogger(__name__)

if os.name == "nt":
    import msvcrt
else:
    import fcntl


def _lock_migration_file(descriptor: int, *, platform: str | None = None, windows_api=None) -> None:
    """Acquire an exclusive cross-process lock on the lock file."""
    platform = platform or os.name
    windows_api = windows_api or (msvcrt if platform == "nt" else None)
    if platform == "nt":
        # msvcrt locks a byte range from the current file position. Ensure byte
        # zero exists and always lock the same byte across all processes.
        if os.fstat(descriptor).st_size == 0:
            os.write(descriptor, b"\0")
        os.lseek(descriptor, 0, os.SEEK_SET)
        while True:
            try:
                windows_api.locking(descriptor, windows_api.LK_NBLCK, 1)
                return
            except OSError as exc:
                if exc.errno not in (errno.EACCES, errno.EAGAIN, errno.EDEADLK) and getattr(
                    exc, "winerror", None
                ) != 33:
                    raise
                time.sleep(0.1)
    else:
        fcntl.flock(descriptor, fcntl.LOCK_EX)


def _unlock_migration_file(descriptor: int, *, platform: str | None = None, windows_api=None) -> None:
    platform = platform or os.name
    windows_api = windows_api or (msvcrt if platform == "nt" else None)
    if platform == "nt":
        os.lseek(descriptor, 0, os.SEEK_SET)
        windows_api.locking(descriptor, windows_api.LK_UNLCK, 1)
    else:
        fcntl.flock(descriptor, fcntl.LOCK_UN)


@dataclass
class Migration:
    version: int
    name: str
    apply: Callable[[sqlite3.Connection], None]
    # Request a file backup before running (schema rewrites, data moves).
    backup: bool = False
    notes: str = ""


# ----------------------------------------------------------------------
# Helpers used by migrations
# ----------------------------------------------------------------------
def _columns(conn: sqlite3.Connection, table: str) -> set[str]:
    return {row[1] for row in conn.execute(f"PRAGMA table_info({table})").fetchall()}


def _tables(conn: sqlite3.Connection) -> set[str]:
    return {
        row[0]
        for row in conn.execute(
            "SELECT name FROM sqlite_master WHERE type = 'table'"
        ).fetchall()
    }


def add_column(
    conn: sqlite3.Connection, table: str, column: str, ddl: str
) -> None:
    """Add a column only when it is missing (idempotent)."""
    if column in _columns(conn, table):
        return
    conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}")


def add_index(conn: sqlite3.Connection, name: str, target: str) -> None:
    conn.execute(f"CREATE INDEX IF NOT EXISTS {name} ON {target}")


def _exec(conn: sqlite3.Connection, sql: str) -> None:
    """Execute a SQL script without implicitly committing the transaction.

    ``sqlite3.Connection.executescript()`` implicitly commits an active
    transaction before it starts.  Migration statements must instead be
    executed individually so the runner's ledger update and schema changes
    remain in the same transaction.
    """
    statement = ""
    for line in sql.splitlines():
        statement = f"{statement}\n{line}" if statement else line
        if sqlite3.complete_statement(statement):
            conn.execute(statement)
            statement = ""
    if statement.strip():
        conn.execute(statement)


# ----------------------------------------------------------------------
# 001 - original bootstrap schema (adopted as-is by existing databases)
# ----------------------------------------------------------------------
BOOTSTRAP_SQL = """
CREATE TABLE IF NOT EXISTS articles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    url TEXT UNIQUE NOT NULL,
    source TEXT,
    published_at TEXT,
    description TEXT,
    image_url TEXT,
    content_hash TEXT
);

CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    summary TEXT,
    category TEXT NOT NULL,
    country TEXT,
    country_code TEXT,
    latitude REAL,
    longitude REAL,
    importance INTEGER DEFAULT 5,
    confidence REAL DEFAULT 0.5,
    article_count INTEGER DEFAULT 1,
    source_count INTEGER DEFAULT 1,
    unique_source_count INTEGER DEFAULT 1,
    corroboration_level TEXT DEFAULT 'single',
    first_seen_at TEXT,
    last_seen_at TEXT,
    source_domains TEXT,
    event_time TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS event_articles (
    event_id INTEGER NOT NULL,
    article_id INTEGER NOT NULL,
    PRIMARY KEY(event_id, article_id)
);

CREATE TABLE IF NOT EXISTS event_likes (
    event_id INTEGER NOT NULL,
    user_id TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(event_id, user_id)
);

CREATE TABLE IF NOT EXISTS event_comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL,
    user_id TEXT NOT NULL,
    author TEXT,
    body TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS auth_sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS event_claims (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL,
    article_id INTEGER,
    claim_type TEXT,
    value TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_user
    ON auth_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_event_comments_event
    ON event_comments(event_id);
CREATE INDEX IF NOT EXISTS idx_event_likes_event
    ON event_likes(event_id);
CREATE INDEX IF NOT EXISTS idx_events_event_time
    ON events(event_time DESC);
CREATE INDEX IF NOT EXISTS idx_events_country_time
    ON events(country_code, event_time DESC);
CREATE INDEX IF NOT EXISTS idx_events_category_time
    ON events(category, event_time DESC);
CREATE INDEX IF NOT EXISTS idx_event_articles_article
    ON event_articles(article_id);
"""


def _m001_bootstrap(conn: sqlite3.Connection) -> None:
    _exec(conn, BOOTSTRAP_SQL)
    add_column(conn, "articles", "image_url", "TEXT")
    for column, ddl in {
        "article_count": "INTEGER DEFAULT 1",
        "source_count": "INTEGER DEFAULT 1",
        "unique_source_count": "INTEGER DEFAULT 1",
        "corroboration_level": "TEXT DEFAULT 'single'",
        "first_seen_at": "TEXT",
        "last_seen_at": "TEXT",
        "source_domains": "TEXT",
    }.items():
        add_column(conn, "events", column, ddl)


# ----------------------------------------------------------------------
# 002 - article provenance and normalisation
# ----------------------------------------------------------------------
def _m002_article_provenance(conn: sqlite3.Connection) -> None:
    for column, ddl in {
        "canonical_url": "TEXT",
        "publisher": "TEXT",
        "publisher_domain": "TEXT",
        "provider": "TEXT",
        "provider_record_id": "TEXT",
        "language": "TEXT",
        "author": "TEXT",
        "description_hash": "TEXT",
        "extraction_status": "TEXT DEFAULT 'metadata'",
        "first_seen_at": "TEXT",
        "last_seen_at": "TEXT",
        "reporting_type": "TEXT DEFAULT 'direct'",
        "syndication_of": "TEXT",
        "event_time": "TEXT",
        "event_time_precision": "TEXT DEFAULT 'unknown'",
        "raw_metadata": "TEXT",
        "is_independent": "INTEGER DEFAULT 1",
        "source_record_at": "TEXT",
        "updated_at": "TEXT",
    }.items():
        add_column(conn, "articles", column, ddl)

    add_index(conn, "idx_articles_publisher", "articles(publisher_domain)")
    add_index(conn, "idx_articles_provider", "articles(provider)")
    add_index(conn, "idx_articles_published", "articles(published_at DESC)")
    add_index(conn, "idx_articles_first_seen", "articles(first_seen_at)")
    add_index(conn, "idx_articles_content_hash", "articles(content_hash)")
    add_index(conn, "idx_articles_canonical", "articles(canonical_url)")

    # Backfill: existing rows get the only provenance we can honestly derive.
    conn.execute(
        """
        UPDATE articles
        SET canonical_url = COALESCE(canonical_url, url),
            first_seen_at = COALESCE(first_seen_at, created_at, CURRENT_TIMESTAMP),
            last_seen_at = COALESCE(last_seen_at, CURRENT_TIMESTAMP)
        """
    ) if "created_at" in _columns(conn, "articles") else conn.execute(
        """
        UPDATE articles
        SET canonical_url = COALESCE(canonical_url, url),
            first_seen_at = COALESCE(first_seen_at, CURRENT_TIMESTAMP),
            last_seen_at = COALESCE(last_seen_at, CURRENT_TIMESTAMP)
        """
    )


# ----------------------------------------------------------------------
# 003 - event intelligence fields (taxonomy, lifecycle, assessment)
# ----------------------------------------------------------------------
def _m003_event_intelligence(conn: sqlite3.Connection) -> None:
    for column, ddl in {
        "subcategory": "TEXT",
        "taxonomy_version": "TEXT DEFAULT '1.0'",
        "classification_method": "TEXT DEFAULT 'deterministic'",
        "classification_confidence": "REAL",
        "severity": "REAL",
        "severity_label": "TEXT",
        "severity_components": "TEXT",
        "confidence_components": "TEXT",
        "confidence_explanation": "TEXT",
        "priority_score": "REAL",
        "priority_label": "TEXT",
        "location_precision": "TEXT DEFAULT 'unknown'",
        "location_text": "TEXT",
        "geocoding_source": "TEXT",
        "geocoding_confidence": "REAL",
        "event_state": "TEXT DEFAULT 'newly_detected'",
        "event_state_updated_at": "TEXT",
        "occurred_at": "TEXT",
        "occurred_at_precision": "TEXT DEFAULT 'unknown'",
        "observed_at": "TEXT",
        "updated_at": "TEXT",
        "assessment_updated_at": "TEXT",
        "independent_source_count": "INTEGER DEFAULT 0",
        "syndicated_source_count": "INTEGER DEFAULT 0",
        "ai_assessment": "TEXT",
        "ai_assessment_at": "TEXT",
        "ai_model": "TEXT",
        "escalation_trend": "TEXT",
        "provider_keys": "TEXT",
        "data_sources": "TEXT",
        "is_structured_observation": "INTEGER DEFAULT 0",
    }.items():
        add_column(conn, "events", column, ddl)

    add_index(conn, "idx_events_severity", "events(severity DESC)")
    add_index(conn, "idx_events_state", "events(event_state)")
    add_index(conn, "idx_events_subcategory", "events(category, subcategory)")
    add_index(conn, "idx_events_priority", "events(priority_score DESC)")
    add_index(conn, "idx_events_last_seen", "events(last_seen_at DESC)")
    add_index(conn, "idx_events_geo", "events(country_code, latitude, longitude)")

    # Sensible defaults for historical rows so analytics stay meaningful.
    conn.execute(
        """
        UPDATE events
        SET occurred_at = COALESCE(occurred_at, event_time, created_at),
            occurred_at_precision = COALESCE(occurred_at_precision, 'timestamp'),
            event_state = COALESCE(event_state, 'newly_detected'),
            taxonomy_version = COALESCE(taxonomy_version, '1.0'),
            independent_source_count = COALESCE(
                independent_source_count, unique_source_count, 0
            )
        WHERE occurred_at IS NULL OR event_state IS NULL
           OR taxonomy_version IS NULL OR independent_source_count IS NULL
        """
    )


# ----------------------------------------------------------------------
# 004 - provider registry, collection runs, scheduler jobs
# ----------------------------------------------------------------------
def _m004_providers(conn: sqlite3.Connection) -> None:
    _exec(
        conn,
        """
CREATE TABLE IF NOT EXISTS providers (
    key TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    provider_type TEXT NOT NULL,
    enabled INTEGER DEFAULT 0,
    config_satisfied INTEGER DEFAULT 1,
    config_notes TEXT,
    docs_url TEXT,
    requires_credentials INTEGER DEFAULT 0,
    last_attempt_at TEXT,
    last_success_at TEXT,
    last_error TEXT,
    consecutive_failures INTEGER DEFAULT 0,
    circuit_open_until TEXT,
    avg_duration_ms REAL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS collection_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    provider_key TEXT NOT NULL,
    trigger TEXT NOT NULL DEFAULT 'manual',
    status TEXT NOT NULL DEFAULT 'running',
    started_at TEXT NOT NULL,
    finished_at TEXT,
    duration_ms REAL,
    records_received INTEGER DEFAULT 0,
    records_accepted INTEGER DEFAULT 0,
    records_rejected INTEGER DEFAULT 0,
    records_duplicate INTEGER DEFAULT 0,
    records_failed INTEGER DEFAULT 0,
    events_created INTEGER DEFAULT 0,
    events_updated INTEGER DEFAULT 0,
    error TEXT,
    details TEXT
);

CREATE INDEX IF NOT EXISTS idx_collection_runs_provider
    ON collection_runs(provider_key, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_collection_runs_started
    ON collection_runs(started_at DESC);
""",
    )


# ----------------------------------------------------------------------
# 005 - event relationships, locations, timeline, alerts, entities
# ----------------------------------------------------------------------
def _m005_intelligence_graph(conn: sqlite3.Connection) -> None:
    _exec(
        conn,
        """
CREATE TABLE IF NOT EXISTS event_relationships (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_event_id INTEGER NOT NULL,
    target_event_id INTEGER NOT NULL,
    relationship TEXT NOT NULL,
    confidence REAL DEFAULT 0.5,
    reason TEXT,
    evidence TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(source_event_id, target_event_id, relationship)
);

CREATE INDEX IF NOT EXISTS idx_event_rel_source
    ON event_relationships(source_event_id);
CREATE INDEX IF NOT EXISTS idx_event_rel_target
    ON event_relationships(target_event_id);
CREATE INDEX IF NOT EXISTS idx_event_rel_type
    ON event_relationships(relationship);

CREATE TABLE IF NOT EXISTS event_locations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    country TEXT,
    country_code TEXT,
    latitude REAL,
    longitude REAL,
    precision TEXT NOT NULL DEFAULT 'unknown',
    confidence REAL,
    source TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(event_id, name)
);

CREATE INDEX IF NOT EXISTS idx_event_locations_event
    ON event_locations(event_id);

CREATE TABLE IF NOT EXISTS event_timeline (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL,
    occurred_at TEXT NOT NULL,
    change_type TEXT NOT NULL,
    description TEXT NOT NULL,
    article_id INTEGER,
    confidence REAL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_event_timeline_event
    ON event_timeline(event_id, occurred_at);

CREATE TABLE IF NOT EXISTS entities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    normalized_name TEXT NOT NULL UNIQUE,
    entity_type TEXT NOT NULL,
    country_code TEXT,
    description TEXT,
    first_seen_at TEXT,
    last_seen_at TEXT,
    mention_count INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_entities_type ON entities(entity_type);
CREATE INDEX IF NOT EXISTS idx_entities_country ON entities(country_code);

CREATE TABLE IF NOT EXISTS entity_aliases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_id INTEGER NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
    alias TEXT NOT NULL,
    normalized_alias TEXT NOT NULL,
    UNIQUE(entity_id, normalized_alias)
);

CREATE INDEX IF NOT EXISTS idx_entity_aliases_alias
    ON entity_aliases(normalized_alias);

CREATE TABLE IF NOT EXISTS event_entity_mentions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL,
    entity_id INTEGER NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
    article_id INTEGER,
    role TEXT,
    confidence REAL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(event_id, entity_id)
);

CREATE INDEX IF NOT EXISTS idx_event_entity_event
    ON event_entity_mentions(event_id);
CREATE INDEX IF NOT EXISTS idx_event_entity_entity
    ON event_entity_mentions(entity_id);

CREATE TABLE IF NOT EXISTS entity_relationships (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_entity_id INTEGER NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
    target_entity_id INTEGER NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
    relationship TEXT NOT NULL,
    confidence REAL,
    evidence TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(source_entity_id, target_entity_id, relationship)
);

CREATE TABLE IF NOT EXISTS alert_rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT,
    name TEXT NOT NULL,
    enabled INTEGER DEFAULT 1,
    country_code TEXT,
    category TEXT,
    subcategory TEXT,
    min_severity REAL,
    min_confidence REAL,
    min_magnitude REAL,
    event_state TEXT,
    entity TEXT,
    keywords TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    last_evaluated_at TEXT
);

CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rule_id INTEGER,
    event_id INTEGER NOT NULL,
    triggered_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    severity REAL,
    confidence REAL,
    title TEXT,
    reason TEXT,
    evidence TEXT,
    acknowledged_at TEXT,
    resolved_at TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(rule_id, event_id)
);

CREATE INDEX IF NOT EXISTS idx_alerts_status ON alerts(status, triggered_at DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_event ON alerts(event_id);

CREATE TABLE IF NOT EXISTS saved_searches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT,
    name TEXT NOT NULL,
    query TEXT,
    filters TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    last_used_at TEXT
);

CREATE TABLE IF NOT EXISTS watchlists (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT,
    name TEXT NOT NULL,
    country_codes TEXT,
    categories TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS anomalies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    detected_at TEXT NOT NULL,
    dimension TEXT NOT NULL,
    key TEXT,
    window_hours INTEGER NOT NULL,
    observed INTEGER NOT NULL,
    baseline REAL NOT NULL,
    expected REAL NOT NULL,
    deviation REAL NOT NULL,
    score REAL NOT NULL,
    independent_sources INTEGER DEFAULT 0,
    confidence REAL,
    explanation TEXT,
    sample_event_ids TEXT,
    dismissed INTEGER DEFAULT 0,
    UNIQUE(dimension, key, window_hours, detected_at)
);

CREATE INDEX IF NOT EXISTS idx_anomalies_detected
    ON anomalies(detected_at DESC);

CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT,
    title TEXT NOT NULL,
    scope TEXT NOT NULL,
    scope_value TEXT,
    period_start TEXT,
    period_end TEXT,
    body TEXT NOT NULL,
    format TEXT DEFAULT 'json',
    generated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
""",
    )


# ----------------------------------------------------------------------
# 006 - foreign keys on the pre-existing relationship tables
# ----------------------------------------------------------------------
def _m006_foreign_keys(conn: sqlite3.Connection) -> None:
    """Recreate ``event_articles``/``event_likes``/``event_comments`` with
    ``ON DELETE CASCADE``.

    Valid relationship rows are preserved. Rows whose event or article parent
    no longer exists are unreachable orphans: count and log them, then exclude
    them from the rebuilt foreign-key tables.
    """
    for table, ddl, copy_columns, valid_parent_predicate in (
        (
            "event_articles",
            """CREATE TABLE event_articles_new (
                event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
                article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
                PRIMARY KEY(event_id, article_id)
            )""",
            "event_id, article_id",
            "EXISTS (SELECT 1 FROM events e WHERE e.id = event_articles.event_id) "
            "AND EXISTS (SELECT 1 FROM articles a WHERE a.id = event_articles.article_id)",
        ),
        (
            "event_likes",
            """CREATE TABLE event_likes_new (
                event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
                user_id TEXT NOT NULL,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY(event_id, user_id)
            )""",
            "event_id, user_id, created_at",
            "EXISTS (SELECT 1 FROM events e WHERE e.id = event_likes.event_id)",
        ),
        (
            "event_comments",
            """CREATE TABLE event_comments_new (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
                user_id TEXT NOT NULL,
                author TEXT,
                body TEXT NOT NULL,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )""",
            "id, event_id, user_id, author, body, created_at",
            "EXISTS (SELECT 1 FROM events e WHERE e.id = event_comments.event_id)",
        ),
    ):
        if table not in _tables(conn):
            continue
        orphan_count = conn.execute(
            f"SELECT COUNT(*) FROM {table} WHERE NOT ({valid_parent_predicate})"
        ).fetchone()[0]
        if orphan_count:
            logger.warning(
                "Migration 006 found %d orphan rows in %s; removing unreachable relationships",
                orphan_count,
                table,
            )
        conn.execute(ddl)
        conn.execute(
            f"INSERT OR IGNORE INTO {table}_new ({copy_columns}) "
            f"SELECT {copy_columns} FROM {table} WHERE {valid_parent_predicate}"
        )
        conn.execute(f"DROP TABLE {table}")
        conn.execute(f"ALTER TABLE {table}_new RENAME TO {table}")

    _exec(
        conn,
        """
CREATE INDEX IF NOT EXISTS idx_event_articles_article
    ON event_articles(article_id);
CREATE INDEX IF NOT EXISTS idx_event_articles_event
    ON event_articles(event_id);
CREATE INDEX IF NOT EXISTS idx_event_comments_event
    ON event_comments(event_id);
CREATE INDEX IF NOT EXISTS idx_event_likes_event
    ON event_likes(event_id);
""",
    )


def _m007_source_credibility(conn: sqlite3.Connection) -> None:
    for column, ddl in {
        "source_tier": "TEXT DEFAULT 'undeclared'",
        "propaganda_risk": "TEXT DEFAULT 'medium'",
        "state_affiliated": "INTEGER DEFAULT 0",
        "source_region": "TEXT",
    }.items():
        add_column(conn, "articles", column, ddl)
    add_column(conn, "events", "credibility_score", "INTEGER")
    add_index(conn, "idx_events_credibility", "events(credibility_score)")


def _m008_importance_alert_preferences(conn: sqlite3.Connection) -> None:
    add_column(conn, "events", "importance_score", "REAL")
    conn.execute("""
        CREATE TABLE IF NOT EXISTS user_alert_preferences (
            user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            sensitivity TEXT NOT NULL DEFAULT 'critical_and_high'
                CHECK (sensitivity IN ('critical_only', 'critical_and_high')),
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS alert_event_suppressions (
            event_id INTEGER PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE,
            suppressed_until TEXT NOT NULL,
            severity TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
    """)
    add_column(conn, "providers", "consecutive_empty_runs", "INTEGER DEFAULT 0")


def _m009_region_baselines(conn: sqlite3.Connection) -> None:
    add_column(conn, "anomalies", "severity", "TEXT")
    conn.execute("""
        CREATE TABLE IF NOT EXISTS region_baseline_samples (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            region TEXT NOT NULL,
            bucket_kind TEXT NOT NULL CHECK(bucket_kind IN ('weekday','month')),
            bucket_key TEXT NOT NULL,
            sample_date TEXT NOT NULL,
            observed_count REAL NOT NULL,
            sample_event_ids TEXT NOT NULL DEFAULT '[]',
            UNIQUE(region,bucket_kind,bucket_key,sample_date)
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS region_baselines (
            region TEXT NOT NULL,
            bucket_kind TEXT NOT NULL,
            bucket_key TEXT NOT NULL,
            sample_count INTEGER NOT NULL DEFAULT 0,
            mean REAL NOT NULL DEFAULT 0,
            m2 REAL NOT NULL DEFAULT 0,
            updated_at TEXT NOT NULL,
            PRIMARY KEY(region,bucket_kind,bucket_key)
        )
    """)
    add_index(conn, "idx_region_baseline_sample_date", "region_baseline_samples(sample_date)")
    add_index(conn, "idx_region_baselines_region", "region_baselines(region,bucket_kind)")


def _m010_digest_snapshots(conn: sqlite3.Connection) -> None:
    conn.execute("""
        CREATE TABLE IF NOT EXISTS digest_snapshots (
            snapshot_key TEXT PRIMARY KEY,
            payload TEXT NOT NULL,
            generated_at TEXT NOT NULL
        )
    """)


def _m011_anomaly_z_score(conn: sqlite3.Connection) -> None:
    add_column(conn, "anomalies", "z_score", "REAL")


def _m012_user_roles(conn: sqlite3.Connection) -> None:
    add_column(
        conn,
        "users",
        "role",
        "TEXT NOT NULL DEFAULT 'user'",
    )


def _m014_realtime_sequence(conn: sqlite3.Connection) -> None:
    # Real-time delivery (Phase 5). Additive only: a monotonic
    # per-event sequence assigned inside the ingestion write
    # transaction after processing+persistence, so clients can
    # recover missed updates via /api/realtime/updates?since_seq=.
    # Existing rows keep 0 ("never published"); the counter table
    # holds the last assigned sequence for this database.
    add_column(conn, "events", "realtime_seq", "INTEGER NOT NULL DEFAULT 0")
    conn.execute("""
        CREATE TABLE IF NOT EXISTS realtime_state (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            last_seq INTEGER NOT NULL DEFAULT 0
        )
    """)
    conn.execute("INSERT OR IGNORE INTO realtime_state (id, last_seq) VALUES (1, 0)")
    add_index(conn, "idx_events_realtime_seq", "events(realtime_seq)")


def _m015_situations(conn: sqlite3.Connection) -> None:
    # Situation intelligence (master plan Phase 2). Additive only: a
    # situation groups DISTINCT events that are developing together
    # (linked, never merged — events keep their own identity,
    # sources and scores). Analyst corrections are audited in
    # situation_history; merged-away situations point at their
    # survivor via merged_into_id and disappear from listings.
    conn.execute("""
        CREATE TABLE IF NOT EXISTS situations (
            id INTEGER PRIMARY KEY,
            title TEXT NOT NULL,
            summary TEXT,
            summary_auto INTEGER NOT NULL DEFAULT 1,
            status TEXT NOT NULL DEFAULT 'emerging',
            status_reason TEXT,
            severity REAL,
            confidence REAL,
            primary_country_code TEXT,
            country_codes TEXT NOT NULL DEFAULT '[]',
            categories TEXT NOT NULL DEFAULT '[]',
            event_count INTEGER NOT NULL DEFAULT 0,
            source_count INTEGER NOT NULL DEFAULT 0,
            first_event_at TEXT,
            last_event_at TEXT,
            merged_into_id INTEGER,
            created_by INTEGER,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS situation_events (
            situation_id INTEGER NOT NULL,
            event_id INTEGER NOT NULL,
            relationship TEXT NOT NULL DEFAULT 'related_event',
            confidence REAL,
            reason TEXT,
            signals TEXT NOT NULL DEFAULT '[]',
            added_by INTEGER,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            PRIMARY KEY (situation_id, event_id)
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS situation_notes (
            id INTEGER PRIMARY KEY,
            situation_id INTEGER NOT NULL,
            user_id INTEGER,
            body TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS situation_history (
            id INTEGER PRIMARY KEY,
            situation_id INTEGER NOT NULL,
            user_id INTEGER,
            action TEXT NOT NULL,
            details TEXT NOT NULL DEFAULT '{}',
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
    """)
    add_index(conn, "idx_situations_status", "situations(status)")
    add_index(conn, "idx_situation_events_event", "situation_events(event_id)")
    add_index(conn, "idx_situation_notes_situation", "situation_notes(situation_id)")
    add_index(conn, "idx_situation_history_situation", "situation_history(situation_id)")


def _m016_analyst_intelligence(conn: sqlite3.Connection) -> None:
    # Master plan Phases 3, 4 and 9. Additive only.
    # Phase 3: relationships gain a verification state (confirmed /
    # inferred / disputed — extraction alone only ever earns
    # 'inferred') and temporal validity.
    add_column(conn, "entity_relationships", "verification_status",
               "TEXT NOT NULL DEFAULT 'inferred'")
    add_column(conn, "entity_relationships", "valid_from", "TEXT")
    add_column(conn, "entity_relationships", "valid_to", "TEXT")
    # Phase 4: claims gain the analyst verification workflow. Claim
    # confidence, source reliability and event confidence stay
    # separate fields — a reputable publisher is not proof.
    add_column(conn, "event_claims", "verification_status",
               "TEXT NOT NULL DEFAULT 'unverified'")
    add_column(conn, "event_claims", "verified_by", "INTEGER")
    add_column(conn, "event_claims", "verified_at", "TEXT")
    add_column(conn, "event_claims", "analyst_note", "TEXT")
    add_column(conn, "event_claims", "passage", "TEXT")
    add_column(conn, "event_claims", "extraction_confidence", "REAL")
    # Phase 9: investigation cases. Owner-scoped (user_id NOT NULL);
    # items reference events, situations, entities or claims by id
    # without copying their content.
    conn.execute("""
        CREATE TABLE IF NOT EXISTS cases (
            id INTEGER PRIMARY KEY,
            user_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            description TEXT,
            status TEXT NOT NULL DEFAULT 'open',
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS case_items (
            id INTEGER PRIMARY KEY,
            case_id INTEGER NOT NULL,
            item_type TEXT NOT NULL,
            item_id INTEGER NOT NULL,
            note TEXT,
            added_by INTEGER,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            UNIQUE (case_id, item_type, item_id)
        )
    """)
    add_index(conn, "idx_cases_user", "cases(user_id)")
    add_index(conn, "idx_case_items_case", "case_items(case_id)")
    add_index(conn, "idx_event_claims_event", "event_claims(event_id)")


def _m017_alert_watchlists(conn: sqlite3.Connection) -> None:
    # Advanced alerting (master plan Phase 10). Additive only:
    # quiet periods per rule, situation watchlists, alert assignment.
    # Duplicate suppression already exists (INSERT OR IGNORE +
    # alert_event_suppressions); these columns complete the
    # watchlist model without touching it.
    add_column(conn, "alert_rules", "quiet_hours", "INTEGER NOT NULL DEFAULT 0")
    add_column(conn, "alert_rules", "situation_id", "INTEGER")
    add_column(conn, "alerts", "assigned_to", "INTEGER")


def _m018_historical_explorer_indexes(conn: sqlite3.Connection) -> None:
    # Historical Event Explorer (brief §14/§15): occurrence-time range
    # scans are the explorer's hot path. `occurred_at` is the canonical
    # event-occurrence column (migration 003) but had no index; the
    # existing idx_events_event_time covers the legacy column only.
    # Additive indexes only — no data changes, rollback = DROP INDEX.
    add_index(conn, "idx_events_occurred", "events(occurred_at DESC)")
    add_index(
        conn,
        "idx_events_occurred_country",
        "events(occurred_at DESC, country_code)",
    )
    # The explorer's occurrence predicate is julianday(COALESCE(...))
    # for timezone-safe comparison, which a plain column index cannot
    # serve; an expression index on the identical expression can
    # (verified with EXPLAIN QUERY PLAN).
    add_index(
        conn,
        "idx_events_occurrence_expr",
        "events(julianday(COALESCE(occurred_at, event_time)))",
    )


def _m013_evaluation_runs(conn: sqlite3.Connection) -> None:
    # Intelligence evaluation history (Phase 4). Additive only: two
    # new tables, no changes to existing schema or data. Article
    # content is not duplicated — case rows store ids, predictions,
    # expectations and metric fragments as JSON.
    conn.execute("""
        CREATE TABLE IF NOT EXISTS evaluation_runs (
            run_id TEXT PRIMARY KEY,
            executed_at TEXT NOT NULL,
            dataset_name TEXT NOT NULL,
            dataset_version TEXT NOT NULL,
            dataset_split TEXT NOT NULL,
            provider TEXT NOT NULL DEFAULT 'deterministic',
            model TEXT,
            prompt_version TEXT,
            taxonomy_version TEXT,
            total_cases INTEGER NOT NULL DEFAULT 0,
            passed_cases INTEGER NOT NULL DEFAULT 0,
            failed_cases INTEGER NOT NULL DEFAULT 0,
            error_cases INTEGER NOT NULL DEFAULT 0,
            duration_seconds REAL,
            metrics TEXT NOT NULL DEFAULT '{}',
            config TEXT NOT NULL DEFAULT '{}'
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS evaluation_case_results (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            run_id TEXT NOT NULL REFERENCES evaluation_runs(run_id) ON DELETE CASCADE,
            case_id TEXT NOT NULL,
            status TEXT NOT NULL,
            difficulty TEXT,
            review_status TEXT,
            predicted TEXT NOT NULL DEFAULT '{}',
            expected TEXT NOT NULL DEFAULT '{}',
            errors TEXT NOT NULL DEFAULT '[]',
            duration_ms REAL
        )
    """)
    add_index(conn, "idx_evaluation_case_results_run", "evaluation_case_results(run_id)")


def _m019_alert_rule_thresholds(conn: sqlite3.Connection) -> None:
    """Add optional per-rule importance threshold without rewriting data."""
    add_column(conn, "alert_rules", "min_importance", "REAL")


def _m020_alert_lifecycle_and_operations(conn: sqlite3.Connection) -> None:
    """Add alert lifecycle, diagnostic, rule-match, and delivery ledgers."""
    add_column(conn, "alerts", "last_updated_at", "TEXT")
    add_column(conn, "alerts", "occurrence_count", "INTEGER NOT NULL DEFAULT 1")
    add_column(conn, "alerts", "peak_severity", "REAL")
    add_column(conn, "alerts", "last_notified_severity", "REAL")
    add_column(conn, "alerts", "snoozed_until", "TEXT")
    conn.execute("""
        CREATE TABLE IF NOT EXISTS alert_updates (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            alert_id INTEGER NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
            occurred_at TEXT NOT NULL,
            severity REAL,
            event_state TEXT,
            country_code TEXT,
            trigger TEXT NOT NULL,
            evidence TEXT NOT NULL DEFAULT '{}'
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS alert_rule_matches (
            alert_id INTEGER NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
            rule_id INTEGER NOT NULL REFERENCES alert_rules(id) ON DELETE CASCADE,
            matched_at TEXT NOT NULL,
            PRIMARY KEY(alert_id, rule_id)
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS alert_recipient_suppressions (
            event_id INTEGER NOT NULL,
            recipient_key TEXT NOT NULL,
            suppressed_until TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            PRIMARY KEY(event_id, recipient_key)
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS alert_convergence_cells (
            cell_key TEXT PRIMARY KEY,
            alert_id INTEGER NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
            last_sent_at TEXT NOT NULL,
            score REAL NOT NULL DEFAULT 0,
            severity TEXT NOT NULL DEFAULT 'medium'
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS alert_evaluations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            started_at TEXT NOT NULL,
            duration_ms REAL NOT NULL DEFAULT 0,
            events_considered INTEGER NOT NULL DEFAULT 0,
            candidates INTEGER NOT NULL DEFAULT 0,
            created INTEGER NOT NULL DEFAULT 0,
            updated INTEGER NOT NULL DEFAULT 0,
            rejection_counts TEXT NOT NULL DEFAULT '{}'
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS notification_channels (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id TEXT,
            channel TEXT NOT NULL,
            enabled INTEGER NOT NULL DEFAULT 0,
            config TEXT NOT NULL DEFAULT '{}',
            quiet_start TEXT,
            quiet_end TEXT,
            timezone TEXT NOT NULL DEFAULT 'UTC',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            UNIQUE(user_id, channel)
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS alert_deliveries (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            alert_id INTEGER NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
            channel_id INTEGER REFERENCES notification_channels(id) ON DELETE SET NULL,
            status TEXT NOT NULL DEFAULT 'pending',
            attempts INTEGER NOT NULL DEFAULT 0,
            next_attempt_at TEXT,
            last_error TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )
    """)
    add_index(conn, "idx_alert_updates_alert", "alert_updates(alert_id, occurred_at DESC)")
    add_index(conn, "idx_alert_evaluations_started", "alert_evaluations(started_at DESC)")
    add_index(conn, "idx_alert_deliveries_retry", "alert_deliveries(status, next_attempt_at)")


def _m022_remove_unused_alert_recipient_suppressions(conn: sqlite3.Connection) -> None:
    """Drop the unused recipient-suppression table after confirming no code references it."""
    conn.execute("DROP TABLE IF EXISTS alert_recipient_suppressions")


def _m023_alert_vapid_keys(conn: sqlite3.Connection) -> None:
    """Persist the server-side VAPID keypair used for Web Push subscriptions."""
    conn.execute("""CREATE TABLE IF NOT EXISTS alert_vapid_keys (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        private_key_pem TEXT NOT NULL,
        public_key TEXT NOT NULL,
        created_at TEXT NOT NULL
    )""")


def _m024_event_feed_order_index(conn: sqlite3.Connection) -> None:
    """Support the event feed's canonical occurrence-time ordering."""
    add_index(
        conn,
        "idx_events_feed_occurrence",
        "events(COALESCE(occurred_at, event_time) DESC, id DESC)",
    )


def _m025_situation_event_foreign_keys(conn: sqlite3.Connection) -> None:
    """Enforce the lifecycle of the situation-event membership junction."""
    orphan_counts = conn.execute(
        """
        SELECT
            SUM(CASE WHEN s.id IS NULL THEN 1 ELSE 0 END) AS missing_situation,
            SUM(CASE WHEN e.id IS NULL THEN 1 ELSE 0 END) AS missing_event
        FROM situation_events se
        LEFT JOIN situations s ON s.id = se.situation_id
        LEFT JOIN events e ON e.id = se.event_id
        WHERE s.id IS NULL OR e.id IS NULL
        """
    ).fetchone()
    if orphan_counts and any(orphan_counts):
        logger.warning(
            "Migration 025 found orphan situation memberships (missing situation: %d, missing event: %d); removing unreachable links",
            orphan_counts[0] or 0,
            orphan_counts[1] or 0,
        )

    conn.execute(
        """CREATE TABLE situation_events_new (
            situation_id INTEGER NOT NULL REFERENCES situations(id) ON DELETE CASCADE,
            event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
            relationship TEXT NOT NULL DEFAULT 'related_event',
            confidence REAL,
            reason TEXT,
            signals TEXT NOT NULL DEFAULT '[]',
            added_by INTEGER,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            PRIMARY KEY (situation_id, event_id)
        )"""
    )
    conn.execute(
        """INSERT INTO situation_events_new (
                situation_id, event_id, relationship, confidence, reason,
                signals, added_by, created_at
            )
            SELECT se.situation_id, se.event_id, se.relationship, se.confidence,
                   se.reason, se.signals, se.added_by, se.created_at
            FROM situation_events se
            JOIN situations s ON s.id = se.situation_id
            JOIN events e ON e.id = se.event_id"""
    )
    conn.execute("DROP TABLE situation_events")
    conn.execute("ALTER TABLE situation_events_new RENAME TO situation_events")
    add_index(conn, "idx_situation_events_event", "situation_events(event_id)")


def _m021_alert_rule_matching(conn: sqlite3.Connection) -> None:
    """Add optional structured matching criteria to alert rules."""
    add_column(conn, "events", "region", "TEXT")
    add_column(conn, "alert_rules", "exclude_keywords", "TEXT")
    add_column(conn, "alert_rules", "country_codes", "TEXT")
    add_column(conn, "alert_rules", "region", "TEXT")
    add_column(conn, "alert_rules", "latitude", "REAL")
    add_column(conn, "alert_rules", "longitude", "REAL")
    add_column(conn, "alert_rules", "radius_km", "REAL")
    add_column(conn, "alert_rules", "min_corroboration", "INTEGER")
    add_column(conn, "alert_rules", "min_source_tier", "INTEGER")
    add_column(conn, "alert_rules", "allow_low_tier_source", "INTEGER NOT NULL DEFAULT 0")
    add_column(conn, "alert_rules", "muted_until", "TEXT")


MIGRATIONS: list[Migration] = [
    Migration(1, "bootstrap_schema", _m001_bootstrap),
    Migration(2, "article_provenance", _m002_article_provenance),
    Migration(3, "event_intelligence_fields", _m003_event_intelligence),
    Migration(4, "provider_registry", _m004_providers),
    Migration(5, "intelligence_graph", _m005_intelligence_graph),
    Migration(6, "relationship_foreign_keys", _m006_foreign_keys, backup=True),
    Migration(7, "source_credibility", _m007_source_credibility),
    Migration(8, "importance_and_alert_preferences", _m008_importance_alert_preferences),
    Migration(9, "region_baselines", _m009_region_baselines),
    Migration(10, "digest_snapshots", _m010_digest_snapshots),
    Migration(11, "anomaly_z_score", _m011_anomaly_z_score),
    Migration(12, "user_roles", _m012_user_roles),
    Migration(13, "evaluation_runs", _m013_evaluation_runs),
    Migration(14, "realtime_sequence", _m014_realtime_sequence),
    Migration(15, "situations", _m015_situations),
    Migration(16, "analyst_intelligence", _m016_analyst_intelligence),
    Migration(17, "alert_watchlists", _m017_alert_watchlists),
    Migration(18, "historical_explorer_indexes", _m018_historical_explorer_indexes),
    Migration(19, "alert_rule_thresholds", _m019_alert_rule_thresholds),
    Migration(20, "alert_lifecycle_and_operations", _m020_alert_lifecycle_and_operations),
    Migration(21, "alert_rule_matching", _m021_alert_rule_matching),
    Migration(22, "remove_unused_alert_recipient_suppressions", _m022_remove_unused_alert_recipient_suppressions),
    Migration(23, "alert_vapid_keys", _m023_alert_vapid_keys),
    Migration(24, "event_feed_order_index", _m024_event_feed_order_index),
    Migration(25, "situation_event_foreign_keys", _m025_situation_event_foreign_keys),
]

LATEST_VERSION = max(m.version for m in MIGRATIONS)


def _ensure_ledger(conn: sqlite3.Connection) -> None:
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS schema_migrations (
            version INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
        """
    )


def current_version(conn: sqlite3.Connection) -> int:
    _ensure_ledger(conn)
    row = conn.execute("SELECT MAX(version) AS v FROM schema_migrations").fetchone()
    return int(row["v"] or 0)


def applied_versions(conn: sqlite3.Connection) -> list[dict]:
    _ensure_ledger(conn)
    return [
        dict(row)
        for row in conn.execute(
            "SELECT version, name, applied_at FROM schema_migrations ORDER BY version"
        ).fetchall()
    ]


@contextmanager
def _migration_file_lock(conn: sqlite3.Connection):
    """Serialize migration runners across processes for the same SQLite file."""
    database_file = conn.execute("PRAGMA database_list").fetchone()["file"]
    if not database_file:
        # In-memory databases cannot be shared between processes and need no file lock.
        yield
        return

    database_path = Path(database_file)
    lock_path = database_path.with_suffix(database_path.suffix + ".migrate.lock")
    descriptor = os.open(lock_path, os.O_CREAT | os.O_RDWR, 0o600)
    locked = False
    try:
        _lock_migration_file(descriptor)
        locked = True
        yield
    finally:
        try:
            if locked:
                _unlock_migration_file(descriptor)
        finally:
            os.close(descriptor)


def run_migrations(conn: sqlite3.Connection | None = None) -> dict:
    """Apply pending migrations under a cross-process lock for file databases."""
    from .db import get_connection

    owns_connection = conn is None
    if owns_connection:
        settings.ensure_data_dir()
        conn = get_connection()
    try:
        with _migration_file_lock(conn):
            return _run_migrations_locked(conn)
    finally:
        if owns_connection:
            conn.close()


def _run_migrations_locked(conn: sqlite3.Connection) -> dict:
    """Apply migrations after acquiring the database's process lock."""
    from .db import backup_database, get_connection

    owns_connection = conn is None
    if owns_connection:
        settings.ensure_data_dir()
        conn = get_connection()

    applied: list[int] = []
    backed_up: str | None = None
    try:
        _ensure_ledger(conn)
        conn.commit()
        version = current_version(conn)
        pending = [m for m in MIGRATIONS if m.version > version]

        if pending and any(m.backup for m in pending):
            if settings.db_backup_before_migration and not settings.is_test:
                database_file = conn.execute("PRAGMA database_list").fetchone()["file"]
                if not database_file:
                    raise RuntimeError(
                        "A pre-migration backup is required, but the active SQLite database is not a file"
                    )
                result = backup_database("premigration", source_path=Path(database_file))
                if not result.get("created") or not result.get("path"):
                    raise RuntimeError(
                        "A pre-migration SQLite backup was required but no complete backup was created"
                    )
                backed_up = result["path"]

        for migration in pending:
            logger.info(
                "Applying migration %03d_%s", migration.version, migration.name
            )
            # Migration 6 rebuilds tables and must run with foreign-key
            # enforcement off; the pragma is a no-op inside a transaction,
            # so it is toggled outside the BEGIN/COMMIT pair and restored
            # on every exit path.
            restore_fk = migration.version == 6
            try:
                if restore_fk:
                    conn.execute("PRAGMA foreign_keys = OFF")
                conn.execute("BEGIN")
                migration.apply(conn)
                conn.execute(
                    "INSERT INTO schema_migrations(version, name) VALUES (?, ?)",
                    (migration.version, migration.name),
                )
                conn.commit()
                applied.append(migration.version)
            except sqlite3.Error as exc:
                conn.rollback()
                logger.exception(
                    "Migration %03d_%s failed", migration.version, migration.name
                )
                raise RuntimeError(
                    f"Database migration {migration.version}_{migration.name} failed: {exc}"
                ) from exc
            except Exception:
                # A migration failing with a non-SQLite error (a bug in
                # the migration function itself) must still roll back:
                # otherwise the caller is left inside the failed
                # transaction and subsequent statements would run in it.
                conn.rollback()
                logger.exception(
                    "Migration %03d_%s failed", migration.version, migration.name
                )
                raise
            finally:
                if restore_fk:
                    conn.execute("PRAGMA foreign_keys = ON")

        return {
            "from_version": version,
            "to_version": current_version(conn),
            "applied": applied,
            "pending": max(0, LATEST_VERSION - current_version(conn)),
            "backup": backed_up,
            "latest_version": LATEST_VERSION,
        }
    finally:
        if owns_connection and conn is not None:
            conn.close()


def verify_migrations(conn: sqlite3.Connection | None = None) -> dict:
    """Health check: report schema version and whether it is current."""
    from .db import get_connection

    owns_connection = conn is None
    if owns_connection:
        conn = get_connection()
    try:
        version = current_version(conn)
        return {
            "current_version": version,
            "latest_version": LATEST_VERSION,
            "up_to_date": version >= LATEST_VERSION,
            "applied": applied_versions(conn),
        }
    finally:
        if owns_connection and conn is not None:
            conn.close()
