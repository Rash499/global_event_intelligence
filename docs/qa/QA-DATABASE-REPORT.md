# Database QA Report

## Scope

The active application uses SQLite and rejects non-SQLite `DATABASE_URL` schemes in settings validation. Database tests, manual smoke, and performance checks used temporary SQLite files; no existing or production database was migrated, altered, or used for destructive checks.

## Automated migration and data-integrity coverage

The active backend suite passed **371 tests**. Existing `test_foundation.py` coverage includes fresh migrations, migration idempotence, legacy database adoption, failed-migration rollback, rerun behavior, and foreign-key cascades. Test fixtures call the real migration runner against isolated `tmp_path` databases.

A separate fresh-database API smoke applied migrations **001–014**. After auth/session operations, checks returned:

- `PRAGMA integrity_check`: `ok`.
- `PRAGMA foreign_key_check`: zero violating rows.
- `schema_migrations`: 14 entries.

The system-status route (which calls `PRAGMA quick_check`) was exercised in production-mode smoke and returned 200; the JSON integrity field was not separately captured. A disposable pre-migration backup was created by startup in the temporary directory; no restore test was performed.

## Schema and compatibility findings

- The codebase currently implements SQLite as its only supported persistence backend; PostgreSQL/MySQL compatibility was not tested and is not claimed.
- Migrations are versioned and idempotent, and the tests exercise adoption/rollback paths. The live-production upgrade path, large legacy files, backup restoration, disk-full behavior, and multi-process locking were not tested.
- Database module line coverage from the coverage XML: `app/database/db.py` **69.00%** (61.11% branches), `migrations.py` **96.36%** (88.24% branches), and `queries.py` **92.00%** (66.67% branches). Core migration lines are better covered than all runtime database branches.
- The 1,500-event performance dataset and all smoke identities were synthetic and disposable.

## Operational/security observation

Unauthenticated `GET /api/system/status` in `ENVIRONMENT=production` returned database metadata including the absolute DB path, migration health, and size, alongside CORS/security configuration. This is documented as `SEC-003`; consider making operational detail admin-only or redacting it while preserving the minimal liveness endpoint.

## Limitations

No real production database access, schema migration, rollback of an actual deployment, restore drill, concurrent multi-process write stress, WAL recovery test, or alternative database engine was attempted. Docker/Compose were unavailable. The QA run did not change data outside disposable SQLite files.

## Conclusion

Fresh-schema creation, migration ledger, and SQLite integrity checks passed in isolation. Production upgrade/restore and horizontal write reliability remain unverified; this report does not certify a production data migration.
