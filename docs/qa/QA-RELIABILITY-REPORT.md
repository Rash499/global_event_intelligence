# Reliability QA Report

## Evidence of fault handling and recovery

The active backend suite passed 371 tests. Existing deterministic tests exercise provider retries, permanent errors, circuit-breaker opening, disabled/unconfigured/idle state reporting, failure isolation between providers, duplicate handling, scheduled/manual ingestion consistency, rejected-record accounting, and scheduler status. Security tests cover rate limits and SSRF timeout/redirect/body-size failures. Realtime behavior is exercised in `test_realtime.py`. TestClient fixtures run normal app lifespan startup/shutdown, but no dedicated kill/restart, long-duration, or lifecycle soak test was identified.

A temporary-DB API smoke validated startup and shutdown, the 14-migration bootstrap, health, provider inventory, auth session issue/revocation, and CORS. `PRAGMA integrity_check` returned `ok`, `foreign_key_check` returned no rows, and system-status `quick_check` executed. Exact-HEAD GitHub CI passed its three jobs, including E2E smoke/accessibility.

## Measured service behavior

A local one-worker Uvicorn microbenchmark with 1,500 synthetic rows returned 200 for every request in the map/list samples. Ten concurrent HTTP clients completed 100 paginated event requests with zero errors; p95 was 252.87 ms and p99 385.75 ms. See [Performance Report](QA-PERFORMANCE-REPORT.md). This is not a sustained load or availability test.

## Reliability model and limits

- SQLite is the only supported database. The scheduler, rate limiter, provider health counters, and realtime hub are process-local; the scheduler module describes a single-process design, not a distributed queue. Multi-worker/multi-instance coordination was not tested.
- Provider network calls, actual third-party rate limits, outage recovery, schema changes, and data freshness were not tested because external providers were intentionally not called.
- Local RAG/Ollama and scheduled provider jobs were disabled during smoke/performance checks. Unit tests use mocks; they do not validate service availability.
- No Docker build/runtime, container healthcheck, reverse-proxy, TLS, deployment restart, rolling upgrade, backup restore, disk exhaustion, kill/restart, or multi-process SQLite locking test was possible.
- Local Playwright E2E was blocked before browser assertions by missing `libnspr4.so`. Exact-HEAD CI passed the configured E2E job, but there is no independent local browser soak or user-facing manual check.
- No sustained/chaos test, uptime observation, SLO, or recovery-time objective was supplied.

## Risk observations

1. Detailed `/api/system/status` information is available without authentication in production mode; this is tracked as `SEC-003`.
2. `docker-compose.yml` runs the Vite development server and has no backend healthcheck; `backend/Dockerfile` has no explicit non-root user. These are important if Compose is used beyond local development.
3. Performance and correctness depend on a single SQLite process model; scaling horizontally without a coordination/database design review may invalidate in-memory scheduling/rate-limit assumptions.
4. Evaluation accuracy is materially below a safe unattended decision posture on the small holdout; reliability of an event's classification/location should be treated as a human-review workflow.

## Conclusion

Unit-level retry, migration, and data-integrity behavior has positive evidence. Operational resilience under live provider outages, multi-instance deployment, browser sessions, container restarts, and sustained load remains unverified. Reliability is **partial**, not production-certified.
