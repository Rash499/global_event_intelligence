# Frontend Performance Implementation (Phases 1–3)

Companion to `frontend-performance-baseline.md`. Every change below
traces to a baseline finding; nothing was optimized on speculation.

## Phase 1 — GEOINT map data path

**Viewport bounds API** (`backend/app/api/intelligence.py`,
`tests/test_map_bounds.py`): `/api/map/events` accepts optional
`north/south/east/west`. All-or-none; FastAPI range-checks
(lat ±90, lng ±180) plus an explicit `north > south` 422; west ≤ east
uses BETWEEN, west > east is an antimeridian crossing handled with an
OR predicate. Bounds apply **only to the items query** —
`country_shading` aggregates are country-precision events without
coordinates, and bounding them by lat/lng would silently erase country
bubbles. The response echoes `bounds` (null when unused). Existing
callers see unchanged responses.

**Request cancellation** (`hooks/useApiResource.js`,
`services/api.jsx`, `hooks/useApiResource.test.jsx`): each run creates
an `AbortController`, aborts the previous request and passes the
signal to the fetcher (`getMapEvents(params, signal)`); cancelled
requests (`ERR_CANCELED`/aborted) never set the error state, and
unmount aborts. Before this, rapid filter changes downloaded multiple
2,000-row responses and discarded all but the last.

**Flat-map viewport reporting** (`components/globe/FlatMap.jsx`,
`flatMapProjection.jsx:visibleLatLngBounds`): FlatMap reports its
visible geographic bounds debounced (350 ms) when zoomed past the
full-world view; `MapView` sends them as bbox params. The globe does
not report bounds — camera-derived rectangles are approximate, and
the globe always loads the priority-ordered window (documented
decision, not an omission). Server ordering (priority, severity, id)
means the 2,000-point cap always keeps the most important events.

**Checked, deliberately unchanged:** the globe instance lifecycle
(init once in `useGlobeInit`, layers updated in place by
`useEventPoints`/`useCountryPolygons`/rings/heatmap — no recreation
on data change); clustering (`mapClustering.jsx`) with the existing
5,000-point tripwire; `world.geojson` (839 kB, HTTP force-cache +
in-memory cache); no new state or data libraries.

## Phase 2 — bundle and loading

The baseline's static-import fix was necessary but **not sufficient**;
the investigation found two more edges keeping the 3D stack eager:

1. `MapView` now `React.lazy`-loads `Globe`/`FlatMap` (Suspense
   fallback keeps the canvas honest while the chunk loads).
2. `AuthLanding` (the signed-out first paint) lazy-loads its
   decorative hero globe the same way.
3. **`vite.config.ts`: the object-form `manualChunks` was removed.**
   It forced `three`/`globe.gl` into named chunks, and Rollup placed
   a shared CJS-interop helper (`__esModule` unwrap) in the globe
   chunk that the entry chunk then imported statically — so
   `index.html` modulepreloaded 1.75 MB of 3D stack for every
   visitor. Automatic chunking now places the whole stack in the
   lazy Globe chunk's closure.

Result (production build, same machine/method as baseline): eager JS
**619.0 → 126.4 kB gzip** (baseline doc's 635 kB figure included the
CSS/rounding of the earlier snapshot; both measured here from
`dist/index.html` references). The 3D stack is one lazy chunk
(1,717 kB raw / 490 kB gzip) fetched only when a map surface renders.
`EventInvestigation` was already correctly split (13.4 kB lazy) —
verified, no change. The 403 kB entry chunk (shell + MapView +
react-dom) is the next lever if ever needed; it is within budget.

**Budget enforcement:** `npm run perf:bundle`
(`scripts/bundle-budget.mjs`) builds, inspects `dist/index.html`,
fails if three/globe chunks are eager or eager JS exceeds 250 kB
gzip, and prints the full chunk table.

## Phase 3 — CSS/rendering

Reviewed only; no changes justified by evidence: backdrop-filter use
is ≤3 rules per stylesheet and part of the product identity,
transitions and `prefers-reduced-motion` handling already exist, and
no browser is available here to profile paint/layout. Recorded as
unmeasured in the baseline rather than "optimized" blind.
