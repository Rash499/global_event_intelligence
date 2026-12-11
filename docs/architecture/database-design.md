# Database Design

Status: `IMPLEMENTED`. SQLite is the system of record. Runtime code lives in `backend/app/database/db.py` (connections, backups and retention), `migrations.py` (versioned schema), and `queries.py` (shared event read models).

## Engine, files, and configuration

- SQLite via `DATABASE_URL` (default `sqlite:///./data/events.db`, relative to `backend/`). Other database URLs are rejected.
- `get_connection()` enables `PRAGMA foreign_keys=ON`, configures the busy timeout, registers the NULL-safe `round()` function, and enables WAL when `DB_WAL_ENABLED=true`. WAL may gracefully fall back on filesystems that do not support it.
- On POSIX, the database file is created/restricted to mode `0600` before SQLite opens it; existing `-wal`/`-shm` sidecars are restricted on connection open. Backup snapshots are owner-only before publication. The process does not change file ownership. Non-POSIX permission behavior is platform-managed.
- Reads use `get_connection()`; transaction-scoped writes use `write_connection()` (`BEGIN IMMEDIATE`).

## Tables and relationship intent

See the migration DDL for the exact current schema. Core areas include:

| Area | Tables |
| --- | --- |
| Event record and sources | `events`, `articles`, `event_articles`, `event_claims`, `event_locations`, `event_timeline`, `event_relationships` |
| Entity graph | `entities`, `entity_aliases`, `event_entity_mentions`, `entity_relationships` |
| Situations | `situations`, `situation_events`, `situation_notes`, `situation_history` |
| Investigations | `cases`, `case_items` |
| Alerts | `alert_rules`, `alerts`, `alert_rule_matches`, `alert_updates`, delivery/channel tables |
| Users | `users`, `auth_sessions`, `event_likes`, `event_comments`, saved searches and watchlists |
| Operations/analysis | `providers`, `collection_runs`, `schema_migrations`, anomalies, baselines, reports, evaluation tables |

`event_articles` is the event-to-source many-to-many relation. `situation_events` is a true membership junction and has cascading foreign keys to both parent tables (migration 025). Other tables with declared foreign keys are recorded in migration DDL; do not infer an FK merely from an integer column name.

Some references are intentionally not constrained: `case_items` is polymorphic across events/situations/entities/claims and preserves analyst references when a target is removed; situation notes/history are audit records; merged situations retain their `merged_into_id` history. Their application behavior is not equivalent to cascade-delete membership links.

The canonical event row carries deduplicated content and denormalized assessments such as severity, importance, priority, confidence, and JSON component fields. Treat these as derived values; serializers parse JSON fields before returning them.

## Migrations and concurrent startup

- Migrations 1–25 are registered in `backend/app/database/migrations.py` and tracked in `schema_migrations`. Applied versions do not run again.
- Each migration and its ledger insert run transactionally; SQLite errors and migration-code exceptions roll back and stop startup. Migration 6 temporarily disables foreign-key enforcement outside its transaction to rebuild legacy relation tables.
- Migration runners for a file database serialize through an adjacent `<database>.migrate.lock` advisory lock before reading the ledger and hold it through the migration sequence. The lock file is created with POSIX mode `0600`. In-memory databases are process-local and skip that lock.
- Destructive migrations marked `backup=True` take a pre-migration snapshot when `DB_BACKUP_BEFORE_MIGRATION=true` (default outside tests). The runner passes the active connection's database path to the backup routine and fails closed if the backup cannot be confirmed. A failed required backup prevents migration application.
- Existing databases are adopted in place. Never reset or recreate a production database to address a migration problem. Historical migration numbers are immutable; new schema changes use new versions.

## Query and performance conventions

- SQL values are bound parameters; dynamic identifiers/order clauses must come from fixed allowlists.
- Shared event reads live in `database/queries.py`. Be careful with joins that multiply rows; use distinct aggregates where required.
- Add indexes through migrations and validate important plans with `EXPLAIN QUERY PLAN`. The default recent-event feed order has a matching expression index; occurrence-range queries have dedicated expression indexes. The API event feed is cursor-paginated.
- `sqlite3.Row` has no `.get()`; convert to `dict(row)` before using mapping helpers.

## Retention and referential integrity

- The retention task removes expired events and their explicit dependent rows. Declared `ON DELETE CASCADE` constraints also apply. Situation membership links to expired events are removed before event deletion; affected situations are recomputed from surviving events. Empty situations are retained with zero derived event/source counts.
- Do not delete old migrations, bypass the retention service, or assume that all historical records are governed by the same cascade policy. Case references and audit history are intentionally retained.
- Run `PRAGMA foreign_key_check` after restore and when investigating referential-integrity failures.

## Backup and recovery limits

`backup_database()` uses SQLite's Online Backup API, which includes committed WAL data. It writes to a same-directory temporary database, runs `PRAGMA quick_check`, closes resources, restricts permissions, and atomically publishes the timestamped `.bak` snapshot. It never falls back to copying only the main database file. Failures are explicit and incomplete temporary files are removed.

Pre-migration snapshots are automatic only for migrations marked destructive; there is no scheduled or off-site backup service. Operators must establish and monitor their own backup retention/off-site process. Follow [the database recovery runbook](../runbooks/database-recovery.md) for live consistent backup, verification, and restoration steps.