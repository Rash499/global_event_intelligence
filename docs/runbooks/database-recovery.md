# Runbook: SQLite Database Backup and Recovery

Scope: SQLite store of record configured by `DATABASE_URL` (default `backend/data/events.db`). Run commands as the same operating-system account as the backend. Never perform recovery operations against a live database unless a step explicitly uses SQLite's Online Backup API.

## Current backup behavior and limits

- `backup_database()` uses SQLite's Online Backup API, so committed WAL data is included. It writes a temporary snapshot beside the database, validates it with `PRAGMA quick_check`, applies owner-only permissions on POSIX, then atomically publishes a timestamped `.bak` file.
- Destructive migrations marked for backup take a pre-migration snapshot by default outside the test environment. If the required backup fails, migration startup fails closed.
- There is no scheduled backup rotation or off-site backup service. Configure, monitor, and test your own backup retention and off-site copy process. Migration snapshots alone are not a disaster-recovery plan.
- Never use `cp events.db ...` against a live WAL database: committed pages may still be in `events.db-wal` and a main-file copy can silently omit them. Do not copy a live `-wal` or `-shm` file independently.

## Create a consistent manual backup while the service is running

For the production Compose profile, use the host helper to create a consistent application snapshot, copy it from the backend container, validate integrity/schema/foreign keys on the host, write a SHA-256 sidecar, then transfer both files via rsync:

```bash
BACKUP_DESTINATION=backupuser@backup.example.org:/srv/backups/gei/ \
  ENV_FILE=.env.production scripts/backup-production-db.sh
```

`BACKUP_DESTINATION` may also be a protected local mount. For a remote target, configure SSH keys and known hosts for the account running the script; do not put credentials in the command or repository. The helper removes its temporary in-volume snapshot only after validation and a successful rsync. On failure, it leaves that snapshot in the container volume and prints its path so the operator can retry or investigate. Remote retention, access control, encryption at rest, scheduling, alerting, and restore drills must be configured separately; this helper is not a managed backup service.

For local development or a manual in-container snapshot, use the same Python environment and configuration as the backend. The application helper resolves the configured database path and performs the safe online snapshot:

```bash
cd backend
.venv/bin/python - <<'PY'
from app.database.db import backup_database

result = backup_database("manual")
if not result.get("created") or not result.get("path"):
    raise SystemExit("No complete SQLite backup was created")
print(result["path"])
PY
```

Keep the emitted `.bak` path. Copy that completed snapshot—not the live database or its sidecars—to an access-controlled off-host location using your organization’s backup process. The application does not encrypt database or backup contents at rest; protect them accordingly. On POSIX, database and backup files should be mode `0600`.

## Verify a backup before relying on it

Run against the snapshot, not the live database:

```bash
.venv/bin/python - /path/to/events.<timestamp>.manual.bak <<'PY'
import sqlite3
import sys

path = sys.argv[1]
conn = sqlite3.connect(path)
try:
    integrity = conn.execute("PRAGMA integrity_check").fetchone()[0]
    foreign_key_errors = conn.execute("PRAGMA foreign_key_check").fetchall()
    version = conn.execute("SELECT MAX(version) FROM schema_migrations").fetchone()[0]
    event_count = conn.execute("SELECT COUNT(*) FROM events").fetchone()[0]
    print({"integrity": integrity, "foreign_key_errors": foreign_key_errors,
           "schema_version": version, "event_count": event_count})
    if integrity != "ok" or foreign_key_errors:
        raise SystemExit("Backup validation failed")
finally:
    conn.close()
PY
```

Compare schema version and representative counts with expected values from the backup time. `quick_check` during creation is a useful early check, not a substitute for restore drills and application-level verification.

## Diagnose a migration/startup failure

1. Keep the complete startup logs, including the migration version/name, but do not disclose filesystem paths or operational details publicly.
2. Check the ledger read-only:
   `sqlite3 /path/to/events.db "SELECT version,name,applied_at FROM schema_migrations ORDER BY version;"`
3. Run read-only integrity checks:
   `sqlite3 /path/to/events.db "PRAGMA integrity_check; PRAGMA foreign_key_check;"`
4. Confirm the active `DATABASE_URL`, filesystem availability/permissions, free disk space, and whether a matching pre-migration `.bak` exists.
5. If a required pre-migration backup failed, do not disable the guard or edit `schema_migrations`. Resolve the storage/permission issue, verify a backup, then restart.
6. Migration execution is serialized for each database file with an adjacent `.migrate.lock` advisory lock. Do not delete a lock file to force progress; the OS releases the lock when its process exits. Confirm no migration process remains before escalating.

## Restore a verified snapshot

Schedule downtime and stop the backend first so no process has the database open. Preserve the current database and both sidecars before installing the verified snapshot; a stale WAL must never be paired with a replacement main file.

```bash
# Set these to the configured database path and the verified snapshot.
DB=/path/to/events.db
BACKUP=/path/to/events.<timestamp>.manual.bak
STAMP=$(date +%Y%m%d-%H%M%S)

mv "$DB" "$DB.suspect-$STAMP"
[ ! -e "$DB-wal" ] || mv "$DB-wal" "$DB-wal.suspect-$STAMP"
[ ! -e "$DB-shm" ] || mv "$DB-shm" "$DB-shm.suspect-$STAMP"
cp "$BACKUP" "$DB"
chmod 600 "$DB"
```

Then, before restarting:

1. Run `PRAGMA integrity_check` and `PRAGMA foreign_key_check` against the restored database.
2. Confirm the migration ledger and expected event/article counts.
3. Ensure the database path is owned/accessed by the intended service account; do not change ownership blindly.
4. Start the backend. Pending migrations will run under the migration lock; monitor startup and verify health plus a representative authenticated operational check.
5. Retain the suspect database and the restored-from snapshot until application behavior and expected data have been confirmed. Do not overwrite the only known-good backup.

## Retention behavior

Event retention uses `HISTORICAL_RETENTION_DAYS`; orphan article cleanup uses `RETENTION_ARTICLE_DAYS`. Expired event memberships in `situation_events` are removed and affected situation aggregates are recomputed; the situation records themselves remain. Purging data is irreversible without a verified backup. Check actual configured values before changing retention.

## Never

- Delete the database to fix migration/adoption errors.
- Edit `schema_migrations` manually or mark an unapplied migration as complete.
- Use a raw copy of the live main database file as a backup.
- Restore only `events.db` while leaving its old `-wal`/`-shm` beside it.
- Run destructive tests or exploratory updates against production. Use a disposable/copy database.
