# Frontend Performance Baseline (Phase 0)

Measured 2026-12-03 on the sandbox (Node 22, Vite 7.3.8 production
build; backend in-process TestClient, SQLite). Browser runtime metrics
(map init time, long tasks, interaction latency) are **not** measured
here — no browser is available in this environment; they are listed as
unmeasured with a methodology, never estimated as fact.
Risk class: MEDIUM (new API params + loading changes; PR awaits review).

## Architecture and rendering flow

- Reducer-routed SPA (`workspaceNav.js`), map is the initial page.
- `App.jsx` lazy-loads every workspace view except the shell and
  `MapView` (the default screen). `EventInvestigation` IS split: a
  dedicated 13.49 kB chunk (verified in build output; the old
  static+dynamic import chain was fixed by extracting
  `ConfidenceExplanation`).
- `MapView.jsx` (1,143 lines) owns map state, fetches via
  `useApiResource` (`/api/map/events?...&limit=2000`), derives
  plottable/shading/country/cluster point sets in `useMemo`, and feeds
  `components/globe/Globe.jsx` (globe.gl) or `FlatMap.jsx` (SVG).
- Globe lifecycle: `useGlobeInit` creates the globe.gl instance once;
  `useEventPoints`/`useCountryPolygons`/rings/heatmap update data on
  the existing instance — the map is not recreated when data changes.
- Realtime updates merge client-side over the fetched window
  (`mergedItems`), no refetch per socket message.

## Measured bundle (production build, this commit)

| Chunk | Raw | gzip | Initial? |
|---|---|---|---|
| index (entry: shell + MapView + services) | 415.36 kB | 130.94 kB | yes |
| react (manual chunk) | 11.88 kB | 4.20 kB | yes (preloaded) |
| three | 553.97 kB | 140.63 kB | **yes (modulepreload)** |
| globe (globe.gl stack) | 1,197.39 kB | 359.65 kB | **yes (modulepreload)** |
| index CSS (single bundle) | 157.58 kB | 30.66 kB | yes |
| EventInvestigation (lazy) | 13.49 kB | 4.59 kB | no |
| HistoricalIntelligenceDashboard (lazy) | 17.29 kB | 5.74 kB | no |
| Other views (lazy) | 4.7–22.1 kB | 1.8–9.8 kB | no |

Initial JS ≈ **2.18 MB raw / 635 kB gzip**, because `MapView`
statically imports `Globe.jsx` and `FlatMap.jsx`, so Rollup emits
three/globe as static dependencies and `index.html` modulepreloads
them — even though the first screen a signed-out user sees is the
auth landing, and the globe is only needed once the map renders.
`public/world.geojson` adds an 838,725-byte runtime fetch (HTTP-cached)
parsed on globe init.

## Measured API/data (in-process, synthetic factory events)

| Scenario | Median | Raw bytes | gzip |
|---|---|---|---|
| `/api/map/events?days=7&limit=2000`, 1,500 events in window | 76.9 ms | 795,722 | 26,945 |
| same, 5,000 events in DB (2,000 returned, priority-ordered) | 116.3 ms | 1,058,318 | 34,341 |

Existing tripwire (`mapDataPerformance.test.jsx`): normalize+cluster
of 5,000 points completes < 5 s in jsdom CI. Clustering exists
(`mapClustering.jsx`), points are capped by the 2,000 limit, and
ordering is priority-first so truncation never silently drops the
most important events first.

## Findings (prioritized, evidence-linked)

1. **P1 — Heavy 3D stack in the initial preload set.**
   `frontend/src/components/workspace/MapView.jsx:3-4` statically
   imports Globe/FlatMap; `frontend/dist/index.html` modulepreloads
   three+globe (1.75 MB raw). Fix: `React.lazy` both surfaces inside
   MapView with a stage fallback; chunks load when the map mounts.
2. **P2 — No request cancellation.** No `AbortController` anywhere in
   `services/`/`hooks/`; `useApiResource` discards stale results by
   request id (correct state, wasted bandwidth/CPU). Rapid filter
   changes stack full 2,000-row responses. Fix: per-run
   AbortController in `useApiResource`, signal-aware `getMapEvents`.
3. **P3 — No viewport-aware loading.** `/api/map/events` takes no
   geographic bounds; every interaction ships the whole window
   (≤2,000 points). Payload is small after gzip, but main-thread
   normalize/cluster work scales with window size. Fix: optional
   bbox params (validated, antimeridian-correct) + debounced use
   from the flat map, whose viewport is derivable; globe camera
   bounds are approximate and stay unfiltered (documented).
4. **P4 — No bundle budget enforcement.** Budgets exist only as this
   document. Fix: a `perf:bundle` script asserting the entry stays
   lean and three/globe are not preloaded.
5. **Checked, no action:** EventInvestigation split (works, 13.5 kB);
   EventsView list (server-paginated at 50 — virtualization unjustified);
   globe instance lifecycle (init-once, data updates in place);
   `world.geojson` (already HTTP force-cache + in-memory cached);
   backdrop-filter usage (≤3 per stylesheet, identity-bearing).

## Unmeasured (methodology for CI/follow-up)

Browser map-init time, pan/zoom frame latency, long tasks, and mobile
viewports require a real browser (Playwright in CI has one; this
sandbox does not). Phase 4 re-runs the bundle/API measurements and
the existing tripwires; browser traces remain future work and are
called out as such in the validation doc.

## Implementation plan

Phase 1: AbortController plumbing (`useApiResource`, `getMapEvents`,
MapView fetchers) + bbox params on `/api/map/events` with tests;
debounced FlatMap viewport reporting wired to the layer fetcher.
Phase 2: lazy Globe/FlatMap in MapView + `perf:bundle` budget script.
Phase 3: CSS/rendering — no changes justified by evidence (recorded).
Phase 4: re-measure build + API, extend tripwires, full gates, docs
(`frontend-performance-implementation.md`, `-validation.md`).
