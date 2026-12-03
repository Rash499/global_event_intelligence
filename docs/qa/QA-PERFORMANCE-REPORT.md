# Performance QA Report

## Method

A local Uvicorn/HTTPX microbenchmark ran against the active branch with a disposable SQLite DB containing **1,500 deterministic synthetic events**. Environment: Python 3.11.2, Linux x86_64 (kernel 6.1.158+, glibc 2.36), two reported CPUs, one Uvicorn worker, no scheduler/RAG/Ollama/provider traffic. A health request warmed the process; the 50-request endpoint loops included the first measured request. No production SLA was provided, so these are observations, not pass/fail service objectives.

Runner log start timestamp: `2026-12-03T09:26:29Z`; Arena session date is 2026-12-01 UTC, so timestamp discrepancy is noted rather than corrected. The DB and test data were removed with the temporary directory after the run.

## HTTP measurements

| Scenario | Requests | p50 | p95 | p99 | Mean | Wall / throughput | Errors |
|---|---:|---:|---:|---:|---:|---:|---:|
| `GET /api/map/events?days=7&limit=2000` | 50 sequential | 117.67 ms | 152.92 ms | 177.65 ms | 124.70 ms | 6.243 s / 8.01 req/s | 0/50 |
| `GET /api/events?limit=50` | 50 sequential | 18.62 ms | 28.05 ms | 28.52 ms | 19.53 ms | 0.977 s / 51.20 req/s | 0/50 |
| `GET /api/events?limit=50`, 10 concurrent clients | 100 total | 166.02 ms | 252.87 ms | 385.75 ms | 160.66 ms | 1.881 s / 53.16 req/s | 0/100 |

Map endpoint coverage for the generated set: 1,500 returned; 1,200 coordinate-plotted; 300 country-level only; 0 without location. This confirms fixture accounting for this test data, not global geospatial correctness.

The Python benchmark process reported max RSS **118,636 KiB** after the concurrent run (97,756 KiB before that phase) and 2.365 s process CPU during the 100-request concurrent phase. RSS includes the local test harness, Uvicorn, HTTP clients, and worker threads; it is not a production server-only memory figure.

The existing `tests/test_performance.py` tests use the same 1,500-event synthetic scale and a generous 10-second assertion per map/list request; both passed in the 371-test suite.

## Frontend build-weight observations

`npm run build` succeeded. Emitted bundle excerpts:

- Globe chunk: 1,197.39 kB raw / 359.65 kB gzip.
- Three.js chunk: 553.97 kB raw / 140.63 kB gzip.
- Main JS chunk: 416.79 kB raw / 130.81 kB gzip.
- CSS: 139.45 kB raw / 27.39 kB gzip.

Vite emitted a dynamic/static import warning for `EventInvestigation.jsx`: it is dynamically imported by `App.jsx` but statically imported by `MapIntelPanel.jsx`, so the module will not be separated as intended by that dynamic import. See [Frontend Report](QA-FRONTEND-REPORT.md).

## Interpretation and limitations

The measured map response is slower than the paginated event response, as expected for a 1,500-item map payload. Ten-client concurrency produced no HTTP errors but increased p95 to about 253 ms and p99 to about 386 ms. This is a small local sample on two CPUs and SQLite; it does not establish capacity, tail latency under sustained traffic, cache-cold behavior, memory limits, external-service latency, or behavior with multiple workers.

No browser Lighthouse/Web Vitals, mobile device, large-scale soak, 50+ concurrent clients, network impairment, or production database load test was run. Do not compare these active-branch measurements directly with the separate older-master archive benchmark; that archived run is excluded from this report's results.
