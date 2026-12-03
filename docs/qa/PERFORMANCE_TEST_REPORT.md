# Performance test report — synthetic local SQLite probes

**Target:** `dc11ca43ae71dfcf13aee8d9f291759ec974b9ce`. **Result: CONDITIONAL PASS as a local performance smoke only.** No production SLO or load budget was supplied; these figures are not release-level latency claims.

## Method

- The exact extracted baseline was exercised through FastAPI `TestClient` against disposable SQLite databases and synthetic, deterministic events/alerts/situations/evaluation-run data.
- Primary probes used 1,500, 5,000 and 10,000 events; secondary probes added up to 10,000 alerts, 100 situations and one evaluation run. The existing backend performance tests also exercise the 1,500-event map and page-list endpoints with a deliberately generous 10-second regression bound.
- Five request samples were captured per endpoint at the 10,000-event scale. Reported p95 is the **maximum of five samples**, not a statistically stable percentile. Median and decoded response bytes are listed. Country-risk measurement was explicitly cold-cache; other measurements are in-process TestClient/SQLite and not network timings.
- Environment: Linux x86_64, Python 3.11.2, SQLite 3.40.1, 2 CPUs and approximately 3.8 GiB RAM reported.
- This did not use production data, live providers, remote browser, network proxy, concurrent client load, ramp/stress/soak testing or a production database.

## 10,000-event results

| Endpoint | Synthetic data | Median (ms) | p95 proxy (ms) | Decoded response bytes |
|---|---|---:|---:|---:|
| `GET /api/map/events` | 10,000 events | 172.57 | 178.47 | 1,059,115 |
| `GET /api/events` page | 10,000 events | 18.77 | 20.43 | 95,832 |
| `GET /api/search` | 10,000 events | 8.91 | 9.38 | 9,644 |
| `GET /api/intelligence/history` | 10,000 events | 43.98 | 45.73 | 14,046 |
| `GET /api/intelligence/countries/history` | 10,000 events | 21.81 | 22.26 | 714 |
| `GET /api/countries/JP/risk` cold cache | 10,000 events | 40.88 | 78.38 | 12,682 |
| `GET /api/situations` | 10,000 events + 100 situations | 6.79 | 7.78 | 22,523 |
| `GET /api/alerts` | 10,000 events + 10,000 alerts | 34.68 | 34.99 | 26,602 |
| `GET /api/providers` | 10,000 events + 10,000 alerts + 100 situations | 6.36 | 6.91 | 12,558 |
| `GET /api/evaluation/datasets` | 10,000 events + 1 evaluation run | 3.28 | 3.63 | 327 |
| `GET /api/evaluation/runs` | 10,000 events + 1 evaluation run | 5.10 | 5.25 | 8,000 |
| `GET /api/evaluation/runs/{id}` | 10,000 events + 1 evaluation run | 9.34 | 9.56 | 38,431 |

Machine-readable summary: [`evidence/performance-dc11ca43.csv`](evidence/performance-dc11ca43.csv). The five-sample measurements were also gathered at 1.5k and 5k scales, but only the 10k endpoint timings are available in the retained summary; this report does not invent the omitted scale-specific values.

## Interpretation

- All measured endpoints returned HTTP 200 in the synthetic harness; no latency acceptance threshold was defined, so there is no justified pass/fail SLO comparison.
- The map payload was approximately 1.06 MB decoded at 10k events. That is a potentially material client-transfer/render cost but is not a demonstrated production bottleneck; gzip byte counts, browser parse/render cost and network conditions are not reported here.
- Cold country-risk p95 proxy varied more than the median (78.38 vs 40.88 ms), but five samples are too few to diagnose tail behavior.
- Existing pytest performance checks assert correctness and a 10-second upper bound for 1,500-event map/list requests; that generous tripwire is not an operational latency objective.
- The separate small SQLite concurrency smoke (500-row transaction with 250 reader queries) had no errors, but is not concurrent HTTP load testing and does not validate multiple processes or replicas.

## Untested performance domains

Production-sized historical data distribution and indexes; HTTP/TLS/reverse-proxy overhead; compression ratios; browser bundle startup, rendering and memory on actual devices; concurrent reads/writes under contention; connection-pool behavior; event ingestion throughput/backpressure; long-running scheduler/provider workloads; RAG/vector search with production corpus; multi-worker rate-limit coordination; horizontal scale; resource saturation; p95/p99 over statistically useful samples; soak, failover, cold-start and recovery performance.

## Conclusion

The data supports a **local synthetic performance smoke**, not a production capacity claim. Define an SLO and a representative deployment/data profile before deciding whether these numbers are acceptable for release.