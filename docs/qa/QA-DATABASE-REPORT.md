# Database Reliability QA Report

Updated: 2026-12-11. This report reflects the current code and executions performed for the SQLite reliability hardening change; it does not reuse the historical counts that were in the previous version of this file.

## Scope and safety

SQLite remains the only supported persistence backend. No production data, developer database, or non-disposable database was used for destructive testing. Test fixtures and the retention benchmark created temporary databases; migration tests used `tmp_path` files. Frontend source and behavior were not changed. The CI workflow was extended only with a Windows database test job.

## Current schema and migration verification

- `LATEST_VERSION` is **25** (migrations 001–025).
- The complete backend suite exercised fresh initialization, legacy adoption, repeated migration execution/idempotency, failed-migration rollback, migration recovery on rerun, and foreign-key behavior using temporary SQLite databases.
- Linux cross-process migration serialization is exercised by `test_migration_process_lock.py`, which starts two independent Python worker processes against one disposable database and confirms one process applies the pending sequence while the other observes it already applied.
- The Windows locking implementation has a focused unit test that exercises byte-range acquisition/release through a simulated `msvcrt` API. The native Windows GitHub Actions job passed on `windows-latest` for the targeted migration, backup, retention, and lock regressions (PR #136 run 48839052238; 1m05s). This is native Windows CI evidence, not a local Windows execution.
- Historical migration definitions and version numbers were not changed.

## Test execution evidence

Executed on Linux, Python 3.11.2, using the backend virtual environment:

- Full backend suite with database coverage: **494 passed**, one pre-existing Starlette/httpx deprecation warning; command: `pytest --cov=app.database --cov-report=term-missing -q`.
- Focused database/migration set: **17 passed**; includes backup, permissions, synthetic retention stress, concurrent migration process, orphan relationship migration, situation retention, and situation foreign-key constraints.
- Ruff: `ruff check app tests scripts` — passed.
- `git diff --check` — passed.

Coverage from the complete run (not the focused subset):

| Module | Line coverage |
| --- | ---: |
| `app/database/db.py` | 89% |
| `app/database/migrations.py` | 94% |
| `app/database/queries.py` | 92% |
| Database package total | 92% |

These figures are line coverage; branch coverage was not measured in this run.

## Integrity, backup, restore, and interruption checks

- Backup regression tests use disposable WAL databases and cover committed WAL-only rows, active readers and writers, explicit backup failure, destination failure, interrupted backup cleanup, and required pre-migration backup failure blocking migration.
- Backup tests validate snapshots/restores with `PRAGMA integrity_check` and `PRAGMA foreign_key_check`; the current full run and focused tests passed.
- The failure-injection retention test confirms a failure during parent deletion rolls back earlier child/link deletes transactionally.
- Migration failure/rollback and safe rerun are exercised by existing migration tests. A hard process kill at every migration statement boundary and native Windows process-termination recovery were not simulated in this run.

## Retention scalability measurement

A disposable benchmark inserted **20,000 expired events and 100 current events**, then ran `purge_expired_events(retention_days=30)`. It deleted all 20,000 expired records, retained all 100 current records, completed in **0.267 seconds** on the current Linux sandbox, returned `integrity_check = ok`, and reported **zero** foreign-key violations. This is a single local measurement, not a before/after comparison or production capacity claim.

The regression test inserts 1,600 expired rows to exercise a set larger than traditional SQLite bind-variable limits. Retention now stages candidate IDs in a connection-local temporary table, uses set-based subqueries for deletes, records affected situations in a second temporary table, and recomputes situation aggregates in bounded chunks. The complete operation remains under the existing `BEGIN IMMEDIATE` write transaction.

## Platform and remaining limitations

- Linux is locally validated, including actual cross-process migration startup.
- Windows locking passed the native Windows CI regression job as well as the simulated lock-backend unit test. Forced process termination while holding the migration lock was not specifically tested (the lock relies on OS handle release).
- POSIX-specific behaviors such as `fcntl` locking and file mode restrictions were not tested on other POSIX variants.
- No production-sized database, disk-full/device failure, forced process termination during each migration statement, restore of a real deployment backup, or long-duration concurrent read/write soak was performed.
- Benchmark timing is environment-specific and has no baseline comparison.

## Conclusion

The Linux regression suite, database-specific tests, SQLite integrity checks, backup/restore tests, synthetic large-retention measurement, and targeted native Windows CI regression job passed. This report does not certify production readiness, migration of a production database, or production recovery objectives.
