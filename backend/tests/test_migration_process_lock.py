"""Cross-process migration serialization regression test."""

from __future__ import annotations

import json
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from app.database.migrations import LATEST_VERSION


def test_concurrent_processes_apply_each_migration_once(tmp_path):
    database_path = tmp_path / "shared-migrations.db"
    worker = r"""
import json, sys
from app.database.db import get_connection
from app.database.migrations import run_migrations
conn = get_connection(sys.argv[1])
try:
    print(json.dumps(run_migrations(conn)))
finally:
    conn.close()
"""
    env = os.environ.copy()
    env["ENVIRONMENT"] = "development"

    def run_worker():
        completed = subprocess.run(
            [sys.executable, "-c", worker, str(database_path)],
            cwd=Path(__file__).resolve().parents[1],
            env=env,
            check=True,
            capture_output=True,
            text=True,
            timeout=90,
        )
        return json.loads(completed.stdout.strip().splitlines()[-1])

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda _: run_worker(), range(2)))

    assert sorted(len(result["applied"]) for result in results) == [0, LATEST_VERSION]
    assert all(result["to_version"] == LATEST_VERSION for result in results)
    assert database_path.with_suffix(".db.migrate.lock").exists()
