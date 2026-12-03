# Performance Baseline

**Environment:** dev sandbox (≈2 CPU / 4 GB), SQLite, FastAPI
TestClient, 1,500 synthetic events (`tests.factories.insert_event`),
5 requests per endpoint. Local smoke numbers — not an SLA.

## API payloads/latency — audit (2026-12-01) vs current (2026-12-03)
| Endpoint | Audit bytes | Audit median | Current bytes | Current median |
|---|---|---|---|---|
| `GET /api/map/events?days=7&limit=2000` | 796,892 | 89.7 ms | 795,722 | 105.5 ms |
| `GET /api/events?limit=50` | 95,587 | 25.1 ms | 95,811 | 16.8 ms |
| `GET /api/countries/summary?days=30` | — | — | 54 | 4.4 ms |
| `GET /api/early-warning?days=7` | — | — | 4,988 | 7.7 ms |

Interpretation: map payload size is unchanged by design (it is the
marker set; precision fields included). Latency differences are
within sandbox variance; no regression is claimed or hidden. The
~796 KB map payload remains the known optimization target if field
data shows transfer pain (compression/pagination are deployment
choices, deliberately not changed blind).

## Frontend bundle — before/after this remediation
| Asset | Before | After |
|---|---|---|
| Build warning (EventInvestigation static+dynamic) | present | **gone** |
| EventInvestigation chunk | folded into index | own lazy chunk, 13.54 kB (4.6 kB gzip) |
| Main index chunk | — | 428.8 kB |
| three chunk | 554.0 kB | 554.0 kB (lazy, map only) |
| globe chunk | 1,197.4 kB | 1,197.4 kB (lazy, map only) |

Fix: `ConfidenceExplanation` extracted to its own module so
`MapIntelPanel` no longer statically imports the investigation view.
Globe/three load only with the map workspace (unchanged). Browser
FCP/LCP from the audit (220–252 ms local preview) was not re-measured
here — no browser is available in this sandbox; CI E2E covers
rendering behaviour, not field performance. Device budgets
(PERF-RISK-01) remain an open product task.


## Round 2 (PR #83): transfer compression

`GZipMiddleware` (minimum 1 KB) is enabled. Measured with 1,500
synthetic factory events: `/api/map/events?days=7&limit=2000` decodes
to 795,722 B and compresses to 27,161 B (29×) — synthetic repeated
text compresses unusually well, so treat the wire-size win as
"large" rather than exactly 29× on production data. The response
schema is unchanged; clients without gzip support are unaffected
(`test_large_json_responses_are_gzip_compressed`).
