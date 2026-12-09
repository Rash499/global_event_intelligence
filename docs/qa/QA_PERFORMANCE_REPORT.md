# Performance QA Report

**Target:** `origin/master` SHA `3eecf80b5eb598f77195616a82a658cfbae6218b`. These are isolated local measurements using synthetic data, not service-level objectives or production capacity claims.

## 1. Method and environment

- Python 3.11.2; Linux x86_64, kernel 6.1.158+; 2 logical CPUs reported.
- One Uvicorn worker, one local HTTPX client, SQLite with WAL, 1,500 deterministic synthetic event rows from the repository test factory.
- A disposable SQLite file was created under `/tmp`; application defaults were adjusted only in the child test process (`ENVIRONMENT=test`, demo data/scheduler/RAG/Ollama disabled). The process and database were removed after measurement.
- Readiness was warmed with `/api/health`. First measured API requests were included in samples. The loop reused a local keep-alive client. Percentiles select the sorted sample at `floor((n-1)×p)` (no interpolation) from 50 sequential or 100 concurrent samples.
- No live provider, external service, real user data, production proxy, or browser was involved.

## 2. Backend HTTP measurements

| Endpoint / load | Requests | p50 | p95 | p99 | Mean | Wall / observed throughput | HTTP success |
|---|---:|---:|---:|---:|---:|---:|---:|
| `GET /api/map/events?days=7&limit=2000`, sequential | 50 | 72.87 ms | 80.27 ms | 100.27 ms | 74.88 ms | 3.744 s / 13.36 req/s | 50/50 |
| `GET /api/events?limit=50`, sequential | 50 | 11.35 ms | 13.44 ms | 13.93 ms | 11.71 ms | 0.586 s / 85.37 req/s | 50/50 |
| `GET /api/events?limit=50`, 10 concurrent workers | 100 | 103.20 ms | 126.70 ms | 129.47 ms | 100.77 ms | 1.042 s / 96.00 req/s | 100/100 |

The map response accounted for all **1,500** fixture records: 1,200 plotted with coordinates, 300 country-level-only, and 0 with no location. That is fixture-accounting evidence, not a claim of geospatial accuracy on live data.

The repository’s two `tests/test_performance.py` regression tests also passed. They use the same 1,500-event scale and a generous **10-second** per-request ceiling; they are tripwires against pathological regressions, not a benchmark or SLA.

## 3. Frontend build-weight observations

`npm run build` passed after transforming 575 modules. The bundle checker passed its **250 kB gzip eager-JavaScript budget**:

- Eager JavaScript total: **128.1 kB gzip**.
- Largest lazy chunk, `Globe`: **1,717.2 kB raw / 489.9 kB gzip** in the bundle-budget report (Vite reported 1,758.37 kB / 501.67 kB using its displayed units).
- Main entry: Vite reported **417.75 kB raw / 131.14 kB gzip**.
- CSS: **205.45 kB raw / 38.53 kB gzip**.
- Vite emitted its configured warning because a chunk exceeds **1,300 kB** after minification. The globe code is lazy-loaded, so the bundle checker still passed the eager budget; this does not prove the map route loads quickly on a slow device.

These are build artifact sizes. No browser transfer, parse/execute, route hydration, map rendering, or Core Web Vitals measurement was available.

## 4. Intelligence evaluation timing (separate workload)

The deterministic evaluation runner processes cases in-process, not through the API. On the runner, development-set per-case processing was mean **7.993 ms**, median **4.639 ms**, p95 **13.012 ms** (42 cases). Held-out per-case timing was mean **13.779 ms**, median **11.756 ms**, p95 **43.052 ms** (8 cases). The tiny sample and local CPU make these diagnostic only. Quality scores are in the [master report](QA_MASTER_REPORT.md) and must not be inferred from runtime speed.

## 5. Interpretation and limitations

The map endpoint is the slowest of the measured API reads, as expected for a 1,500-item payload. Concurrent paginated reads completed successfully in this short run, but the ten-client result does not establish sustained concurrency, tail behavior under load, multi-worker scaling, or production database capacity. The service is designed as a local-first single-node SQLite application; its scheduler and rate limiter are process-local.

**NOT MEASURED:** cold-start readiness, sustained/soak traffic, 50+ concurrent clients, large multi-year history, database growth/vacuum behavior, network impairment, cold browser cache, globe render on mobile hardware, accessibility-tech performance, Lighthouse/Web Vitals, external provider latency, Ollama/Qdrant latency, production ingress/CDN, memory/RSS under steady load, backup/restore time, or production SLA attainment. No performance SLO was supplied, so no pass/fail latency threshold is asserted.

The local browser executable was unavailable; the exact-SHA CI browser suite provides functional checks but not Web Vitals. The current map-height failure is tracked separately from runtime performance in [the bug register](QA_BUG_REGISTER.md#ui-01--responsive-map-height-fails-the-current-browser-gate).
