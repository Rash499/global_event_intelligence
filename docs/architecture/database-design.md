# Database Design

Status: `IMPLEMENTED`. One SQLite database is the system's store of
record. Implementation: `backend/app/database/db.py` (connections),
`migrations.py` (schema), `queries.py` (read models).

## Engine and configuration

- SQLite via `DATABASE_URL` (default `sqlite:///./data/events.db`,
  relative to `backend/`). Non-SQLite URLs are rejected at startup.
- Connections (`get_connection`): row factory,
  `PRAGMA foreign_keys = ON`, `PRAGMA busy_timeout =
  DB_BUSY_TIMEOUT_MS` (30000), WAL when `DB_WAL_ENABLED` (default on;
  failures degrade gracefully on filesystems without WAL support).
- Reads use `get_connection`; writes use `write_connection`
  (transaction-aware context manager).

## Tables

Verify exact columns in `migrations.py` before relying on them.

| Area | Tables |
| --- | --- |
| Events | `events`, `event_locations`, `event_timeline`, `event_relationships`, `event_claims` |
| Articles | `articles`, `event_articles` |
| Entities | `entities`, `entity_aliases`, `event_entity_mentions`, `entity_relationships` |
| Ingestion | `providers`, `collection_runs` |
| Alerts | `alerts`, `alert_rules`, `alert_event_suppressions`, `user_alert_preferences` |
| Users | `users` (incl. `role`), `auth_sessions` (token hashes only), `event_likes`, `event_comments`, `saved_searches`, `watchlists` |
| Analysis | `anomalies`, `region_baselines`, `region_baseline_samples`, `digest_snapshots`, `reports` |
| RAG | `rag_documents` (+ related index tables in `rag/schema.py`) |
| System | `schema_migrations` (the migration ledger) |

```mermaid
erDiagram
    events ||--o{ event_articles : "reported by"
    articles ||--o{ event_articles : "linked"
    events ||--o{ event_timeline : "evolves"
    events ||--o{ event_relationships : "relates"
    events ||--o{ event_entity_mentions : "mentions"
    entities ||--o{ event_entity_mentions : "mentioned in"
    events ||--o{ event_locations : "located"
    users ||--o{ auth_sessions : "holds"
    users ||--o{ alert_rules : "owns (nullable)"
    providers ||--o{ collection_runs : "collected by"
```

Relationships to know:

- `event_articles` is the many-to-many spine between events and
  reporting; per-source `image_url`, publisher metadata, tier and
  state-affiliation ride on `articles`.
- The `events` row is the canonical, deduplicated record. It carries
  denormalized assessment fields (`severity`, `importance`,
  `priority_score`, `confidence`, plus JSON strings
  `severity_components`, `confidence_components`,
  `confidence_explanation` — parsed to objects by the API serializer,
  never render them raw in the frontend).
- `digest_snapshots` holds scheduler-precomputed country-risk /
  convergence digests (invalidated on ingest) — see
  [../digest-cache.md](../digest-cache.md).

## Migrations and transactions

- Ordered migrations 1–12 in `migrations.py`, tracked in
  `schema_migrations`. Applied at startup; already-applied migrations
  never run again.
- **One transaction per migration**: schema changes and the ledger
  insert commit or roll back together. Scripts run
  statement-by-statement inside the transaction — never
  `executescript()` (it implicitly commits). A failed migration
  (SQLite error **or** a bug in the migration function) rolls back
  and stops startup with a clear error; re-running after a fix
  resumes safely. Interrupted (killed) migrations are uncommitted
  transactions and roll back on next open.
- Migration 6 rebuilds tables with foreign keys temporarily disabled
  outside its transaction (`PRAGMA foreign_keys` is a no-op inside
  one). Migration 12 adds `users.role`.
- A timestamped backup is taken before destructive migrations
  (`DB_BACKUP_BEFORE_MIGRATION`, `database/db.py: backup_database`).
- Existing databases are **adopted in place** (the bootstrap schema
  uses `IF NOT EXISTS`; legacy rows and values are preserved and
  backfilled, e.g. `events.occurred_at`). Never reset or recreate a
  real database; tests use temporary databases.

## Data access patterns

- All SQL is parameterized; read models live in
  `database/queries.py` (e.g. map event selects carry `image_url`,
  engagement counts with `LEFT JOIN ... GROUP BY` — join fan-out
  overcounts are a known bug class; add `COUNT(DISTINCT ...)` where
  grouping joins multiply rows).
- `sqlite3.Row` has no `.get()` — rows are converted with `dict(row)`.
- Indexes: primary keys plus query-path indexes created in migrations
  (`add_index`, `idx_*`); event listing is cursor-paginated.

## Retention and backup

- Retention purge (`HISTORICAL_RETENTION_DAYS`,
  `RETENTION_ARTICLE_DAYS`, both default 365) runs as a periodic
  lifespan task. Deleting events cascades to their links (FK
  `ON DELETE CASCADE` where declared).
- Backup: timestamped file copies via `backup_database()` before
  destructive migrations. There is **no** scheduled/off-site backup
  system — see
  [../runbooks/database-recovery.md](../runbooks/database-recovery.md)
  for the manual recovery procedure.
