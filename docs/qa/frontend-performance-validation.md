# Frontend Performance Validation (Phase 4)

Executed 2026-12-03/04 in the sandbox (Node 22, Vite 7.3.8; backend
in-process TestClient, temp SQLite). Before = baseline commit
measurements in `frontend-performance-baseline.md`; after = this
branch, same methodology and machine.

## Before / after (measured)

| Metric | Before | After |
|---|---|---|
| Eager JS (dist/index.html refs) | 619.0 kB gzip | **126.4 kB gzip** |
| three/globe.gl in initial preload set | yes (1.75 MB raw) | **no (lazy chunk, 490 kB gzip on map render)** |
| `/api/map/events` 1,500 events, full window | 76.9 ms median | 78.8 ms (unchanged path) |
| same, Tokyo viewport bounds | n/a (no bounds) | **15.8 ms median** |
| `/api/map/events` 5,000 events, full window | 116.3 ms median | 117.0 ms |
| same, Tokyo bounds | n/a | **49.8 ms median** |
| In-flight request cancellation | none | AbortController, previous request aborted on refetch |
| Bundle budget check | none | `npm run perf:bundle` — OK |

The full-window path is intentionally unchanged (compatibility);
bounded requests are faster because SQLite filters before
serialization, and the client then normalizes/clusters fewer points.

## Test evidence

- Backend: `tests/test_map_bounds.py` (4 tests: viewport filter,
  antimeridian, validation 422s, composition with category filters +
  unchanged no-bounds shape). Full suite **431 passed**, Ruff clean.
- Frontend: new `hooks/useApiResource.test.jsx` (signal passed,
  previous aborted on refetch, cancelled never errors, abort on
  unmount); `flatMapProjection.test.jsx` bounds cases; `MapView` test
  updated for lazy surfaces (`findByTestId`). Full suite with
  coverage: statements 88.42%, **branches 76.29%** (gate 75, lowered
  nothing), functions 72.54%; `tsc -b` clean; Biome clean; production
  build clean; `perf:bundle` OK.
- `npx playwright test --list`: suite includes the global-map smoke
  coverage; browser execution is CI-only (no browser in sandbox).

## Not measured here (honest limits)

Map init time, pan/zoom frame latency, long tasks, memory, and
mobile-viewport behaviour need a real browser; Lighthouse was not
run. The existing jsdom tripwire (normalize+cluster 5,000 points
< 5 s) still passes, and interaction latency claims are limited to
the network/main-thread input reductions measured above (fewer
points fetched, obsolete requests aborted, 490 kB of 3D code no
longer parsed before first paint).

## Remaining bottlenecks

1. Entry chunk 403 kB raw / 126 kB gzip (shell + MapView + react-dom)
   — acceptable; splitting MapView itself is the next lever.
2. Globe interaction latency unprofiled (needs browser traces).
3. `world.geojson` (839 kB) downloads on first map render; cached
   thereafter. A compressed/topology variant would need an asset
   decision, not code.
4. The globe view still loads the full priority-ordered window
   (documented: camera bounds are approximate).
