# Runbook: Database Recovery

Scope: SQLite store of record (`DATABASE_URL`, default
`backend/data/events.db`). No automated/off-site backup system
exists — backups today are (a) timestamped copies taken
automatically before destructive migrations
(`DB_BACKUP_BEFORE_MIGRATION`, `database/db.py: backup_database`)
and (b) manual file copies. There are no backup scripts to invent;
do not add shell-scripted resets as "recovery".

## Back up manually

```bash
# Stop the backend first so the file (and its WAL) is consistent.
cp backend/data/events.db backend/data/events-backup-$(date +%Y%m%d-%H%M%S).db
# If using WAL (default), also keep -wal/-shm aside only while the
# backend is stopped, or checkpoint first:
sqlite3 backend/data/events.db "PRAGMA wal_checkpoint(TRUNCATE);"
```

## Diagnose a startup failure

1. Read the startup error. Migrations run in one transaction each:
   a failed migration rolls back entirely and startup stops naming
   the failure — the database is **not** half-migrated.
2. Check the ledger without changing anything:
   `sqlite3 backend/data/events.db "SELECT * FROM schema_migrations ORDER BY 1;"`
3. Confirm the file integrity:
   `sqlite3 backend/data/events.db "PRAGMA integrity_check;"`
4. If startup refuses the configuration instead, the message names
   the variable (e.g. `SSRF_ALLOW_PRIVATE_HOSTS cannot be enabled
   when ENVIRONMENT=production`) — fix the environment, not the DB.

## Restore from a backup copy

```bash
# Backend stopped. Keep the current file in case you need it:
mv backend/data/events.db backend/data/events-suspect-$(date +%Y%m%d-%H%M%S).db
cp backend/data/events-backup-<timestamp>.db backend/data/events.db
# Start the backend; pending migrations apply transactionally.
```

## What NOT to do

- Never delete the database to "fix" a migration or adoption error;
  legacy databases are adopted in place and their data must survive.
  Escalate with the error message and a copy of the ledger instead.
- Never edit `schema_migrations` by hand, and never mark a migration
  applied without running it.
- Never run destructive tests or ad-hoc UPDATEs against the real
  database — use a copied/temporary database.

## Retention behaviour (reference)

`HISTORICAL_RETENTION_DAYS` / `RETENTION_ARTICLE_DAYS` (default 365)
purge old events/articles on a periodic lifespan task; event
deletion cascades to its article links. Purged data is gone — a
manual backup before changing retention settings is the safe move.
