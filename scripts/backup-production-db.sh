#!/usr/bin/env bash
# Create a consistent SQLite snapshot in the running backend, validate it,
# and transfer it to a configured local or rsync/SSH destination.
set -euo pipefail

: "${BACKUP_DESTINATION:?Set BACKUP_DESTINATION to a protected directory or rsync user@host:path/}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.production.yml}"
ENV_FILE="${ENV_FILE:-.env.production}"

command -v docker >/dev/null || { echo "docker is required" >&2; exit 1; }
command -v rsync >/dev/null || { echo "rsync is required" >&2; exit 1; }
command -v python3 >/dev/null || { echo "python3 is required" >&2; exit 1; }
[[ -r "$ENV_FILE" ]] || { echo "Compose env file is not readable: $ENV_FILE" >&2; exit 1; }

compose=(docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE")
temp_dir="$(mktemp -d)"
container_backup=""
cleanup() {
  rm -rf -- "$temp_dir"
  if [[ -n "$container_backup" ]]; then
    echo "A container-side snapshot may remain at $container_backup; remove it only after confirming the off-host copy." >&2
  fi
}
trap cleanup EXIT

container_backup="$("${compose[@]}" exec -T backend python - <<'PY'
from app.database.db import backup_database

result = backup_database("offsite")
if not result.get("created") or not result.get("path"):
    raise SystemExit("SQLite Online Backup API did not create a snapshot")
print(result["path"])
PY
)"
filename="$(basename -- "$container_backup")"
[[ "$filename" == *.bak ]] || { echo "Unexpected backup filename returned by backend" >&2; exit 1; }

"${compose[@]}" cp "backend:$container_backup" "$temp_dir/$filename"
python3 - "$temp_dir/$filename" <<'PY'
import sqlite3
import sys

path = sys.argv[1]
with sqlite3.connect(path) as conn:
    integrity = conn.execute("PRAGMA integrity_check").fetchone()[0]
    foreign_key_errors = conn.execute("PRAGMA foreign_key_check").fetchall()
    version = conn.execute("SELECT MAX(version) FROM schema_migrations").fetchone()[0]
if integrity != "ok" or foreign_key_errors:
    raise SystemExit(f"Backup validation failed: integrity={integrity!r}, foreign_key_errors={len(foreign_key_errors)}")
print(f"Validated SQLite snapshot (schema version {version})")
PY

(
  cd "$temp_dir"
  sha256sum "$filename" > "$filename.sha256"
)
destination="${BACKUP_DESTINATION%/}/"
rsync --archive --checksum -- "$temp_dir/$filename" "$temp_dir/$filename.sha256" "$destination"

# Remove the temporary in-volume copy only after successful validation and transfer.
"${compose[@]}" exec -T backend rm -f -- "$container_backup"
container_backup=""
echo "Backup snapshot validated and transferred successfully. Apply retention and restore-drill procedures to the destination."