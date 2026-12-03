# Code Quality and Maintainability Report

## Automated quality gates

- Backend `ruff check app tests scripts` passed with Ruff 0.14.10. The configured Ruff selection is intentionally limited to `E4`, `E7`, `E9`, and `F`, with several rules ignored; “pass” applies to that configured rule set.
- Frontend `npm run lint` passed with Biome 2.6.9; 171 files checked, no fixes applied.
- `npm run build` passed, including `tsc -b`; generated API type check had no drift on a successful rerun from 71 OpenAPI paths.
- `pip check` reported no broken requirements.
- Build warning: `EventInvestigation.jsx` is both dynamically imported by `App.jsx` and statically imported by `MapIntelPanel.jsx`; the dynamic import will not move it to a separate chunk.

## Complexity and maintainability indicators

Radon 6.0.1 scanned the active backend:

- **765 code blocks**, mean cyclomatic complexity **5.48**.
- Distribution: A 534, B 128, C 73, D 17, E 10, F 3.
- Highest CC blocks: `evaluation.engine.run_evaluation` 55; `intelligence.clustering.compare_events` 48; `ingestion.service._recompute_event_statistics` 44; `api.intelligence.country_risk` 40; `intelligence.importance.calculate_importance_score` 38; `ingestion.service.ingest` 38.
- Maintainability Index ran over 100 modules, mean **60.76**. Lowest reported: `ingestion/providers/structured.py` 0.0 (C); `api/intelligence.py` 4.10 (C); `ingestion/service.py` 13.47 (B); `rag/query.py` 20.85 (A); `rag/vector_store.py` 21.04 (A).

These are heuristics for review prioritization, not proof of a functional defect. Radon was run as a read-only scan; no refactoring occurred.

## Import-graph inspection

A custom AST scan of 100 `app` modules reported two source-level cycles:

1. `app.database.db` ↔ `app.database.migrations` (imports are function-local/deferred).
2. `app.scheduler.runner` ↔ `app.api.intelligence` (imports used for scheduled snapshot refresh/system status are function-local/deferred).

The application import and test suite pass; the scan does **not** establish an import-time failure. The deferred edges are a coupling/maintainability concern and should be reviewed if either subsystem is refactored.

## Other maintainability observations

- The API exposes 76 HTTP operations across 71 OpenAPI paths plus a WebSocket; the generated frontend API types are in sync on the successful generation run.
- Coverage shows untested screens and backend areas; see [Coverage Report](QA-COVERAGE-REPORT.md).
- Local performance checks are acceptable at the tested synthetic scale but are not a capacity certification; see [Performance Report](QA-PERFORMANCE-REPORT.md).
- Bandit reported 59 findings. Representative parameterized SQL was inspected, but all sinks were not manually triaged; see [Security Report](QA-SECURITY-REPORT.md).

## Conclusion

Configured lint/type/build gates are green. The largest maintainability risks are several high-complexity routines, low-MI ingestion/intelligence modules, two deferred import cycles, uneven coverage, and the bundling warning. No code change was authorized or made to address these observations.
