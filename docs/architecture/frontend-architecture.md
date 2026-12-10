# Frontend Architecture

Status: `IMPLEMENTED`. React 19.1 + Vite 7.1, TypeScript 5.9 for
entry/config/generated contracts, JavaScript (JSX) for components.
Entry: `frontend/src/main.tsx` → `App.jsx`.

## Application layout and navigation

- `App.jsx` renders the **workspace shell** (`components/shell/`):
  compact header, navigation rail (three groups — Monitor / Analyse /
  Operate; 10 destinations, guard-tested ceiling), and the main
  column — in that order.
- Navigation is a **reducer**, not React Router:
  `frontend/src/navigation/workspaceNav.js`. Destinations map to
  workspace views; event/country selection is layered state on top of
  the current destination, so leaving an investigation returns to the
  previous section.
- The current page is **shown in the URL** as a hash route, kept in
  sync by `App.jsx` (`navStateToHash` / `navStateFromHash` in
  `workspaceNav.js`): `#/analytics`, `#/countries?code=JP`,
  `#/country/JP?name=Japan`, `#/event/42`, `#/entities?entity=5`,
  `#/map?mode=weather`. The initial state is restored from the URL
  (deep links and refresh land on the right page), later navigations
  `pushState`, and `popstate`/`hashchange` dispatch a `restore`
  action so browser back/forward move through the workspace. Hash
  routes keep this working on any static host, and non-route hashes
  (the `#main-content` skip link) are ignored. The browser tab title
  names the page as well. Weather *detail* selections are transient
  objects with no stable id, so they serialise to
  `#/map?mode=weather`. Routable pages without a rail destination
  (guard-capped rail): `overview`, `situations`, `cases`, `analytics`
  (reached via the Analyse tab strip).
- Views (`components/workspace/` unless noted): `OverviewView`,
  `MapView` (GEOINT), `EventsView`, `EventInvestigation`,
  `CountriesView`, `EntitiesView`, `AnalyticsOverviewView`,
  `SituationsView`, `CasesView`, `AlertsView`, `ProvidersView`,
  `ReportsView`, `EvaluationView`, `SystemView`,
  `components/HistoricalIntelligenceDashboard.jsx`, plus the Analyse
  building blocks `AnalyseTabs.jsx` (secondary nav with
  `aria-current`) and `HBars.jsx` (shared ranked bars), and
  `CommandPalette` (Ctrl/Cmd-K).
- Older top-level components (`GlobalEventDashboard.jsx`,
  `EventList.jsx`, `StatsBar.jsx`, `Header.jsx`, `Footer.jsx`, …)
  remain in the tree from earlier layouts — `NEEDS VERIFICATION`
  before reuse or removal; the workspace views are the live UI.

## Component and state organization

- Shared building blocks: `components/workspace/primitives.jsx`
  (`Panel`, `Stat` — with optional icon, previous-period change chip
  and sparkline, `Badge`, `Meter`, `Explain`, `Breakdown`,
  `Empty`, `ErrorState`, `Loading`, `DataTable`, `Toolbar`,
  `SourceNote`, `UpdatedAt`) — prefer these over new ad-hoc markup;
  loading placeholders use `components/ui/Skeleton.jsx`.
- Data fetching: `hooks/useApiResource.js` (`{data, error, loading,
  reload}`) for most views; Axios underneath (below). The hook
  **retains previous data while reloading** — when keying a resource
  to a selection (event id, country code), gate rendering on the
  payload identity (`data.id === selected.id`,
  `data.country_code === selected`) so stale data never renders under
  a new selection.
- Authentication: `components/auth/AuthContext.jsx` (`AuthProvider`,
  `useAuth`) restores the session on load via `GET /api/auth/me`;
  token storage in `services/authSession.jsx`
  (`gei.auth.access_token`).
- Other state is local React state per view; there is no global store.
- Real-time state (Phase 5) is the one deliberate exception: a single
  shared WebSocket owned by `realtime/client.js` +
  `realtime/useRealtimeFeed.js`, consumed by the header
  (`components/shell/LiveStatus.jsx`), the map and the event queue.
  Views merge live rows over their own fetched data; components never
  open their own sockets. Protocol and lifecycle:
  [realtime-system.md](realtime-system.md).

## API client and backend communication

- `services/api.jsx` is the single HTTP boundary (Axios instance,
  `VITE_API_BASE_URL`, 30s default timeout). Dev: Vite proxies `/api`
  to `127.0.0.1:8000`.
- A request interceptor attaches the bearer token; a response
  interceptor handles mid-session expiry: on a non-auth 401 it clears
  the stored token and dispatches `gei:session-expired`, which
  `AuthContext` mirrors into the signed-out state.
- Types: `services/generatedApi.ts` is generated from the backend
  OpenAPI (`npm run types:api`); CI fails if it drifts.
- Formatters: `services/format.jsx` (severity bands/colours,
  null-safe numbers — unknown renders "—", never 0),
  `services/dateFormat.jsx`.

## Map and visualization architecture

- `MapView.jsx` owns all map-workspace state (filters, layers,
  selection) — one source of truth, so markers, clusters, heatmap,
  the events drawer and the intelligence panel can never disagree
  (all derive from one `visibleItems` set).
- Surfaces: `components/Globe.jsx` (globe.gl/Three.js) and
  `components/globe/FlatMap.jsx`, switchable with identical data and
  click routing. Marker semantics live in
  `components/globe/mapPoints.jsx`: **colour = severity, size =
  importance, priority = ranking only, confidence separate**;
  missing severity is neutral grey (unassessed), never "low".
- Canvas hint/wheel policy: the map fills the available workspace
  height, and plain mouse wheel input zooms both map surfaces without
  a modifier key. The intelligence panel is a sticky column with its
  own scroll and a mobile bottom sheet (≤860px). Full design history:
  [../map-first-workspace.md](../map-first-workspace.md).

```mermaid
flowchart TD
    App[App.jsx + AuthProvider] --> Shell[Workspace shell: header + rail + main]
    Shell --> Nav[workspaceNav reducer]
    Nav --> Views[Workspace views]
    Views -->|useApiResource| API[services/api.jsx - Axios]
    API --> BE[(FastAPI /api/*)]
    Views --> Prims[workspace/primitives.jsx]
    Views --> Map[MapView: filters/selection]
    Map --> Globe[Globe.jsx - 3D]
    Map --> Flat[FlatMap.jsx - 2D]
    Map --> Panel[MapIntelPanel.jsx - context states]
```

## Error, loading, and empty states

Every view is expected to distinguish: initial `Loading`,
`ErrorState` (with retry), confirmed `Empty` (nothing matched) and
partial data (missing optional fields render as absent/"—", never 0
or fabricated). Route-level failures are contained by
`components/ui/ViewErrorBoundary.jsx` so one bad view cannot blank
the app. Assistant/provider unavailability renders as explicit
unavailable states, not empty answers.

## Frontend testing

Vitest + Testing Library (jsdom), colocated `*.test.jsx` per
component/hook/service; jest-axe for component accessibility.
Playwright + axe (`frontend/e2e/smoke.spec.ts`) covers login → map →
alerts, country switching, GEOINT wheel scrolling, event details,
the responsive sweep and the mobile sheet, Analyse tab navigation
with drill-downs, and URL/back-button navigation, against a
demo-seeded real backend. See
[../engineering/testing-strategy.md](../engineering/testing-strategy.md).

## Commands

```bash
cd frontend
npm run dev        # Vite dev server (proxies /api)
npm run test       # Vitest
npm run typecheck  # tsc -b
npm run lint       # Biome (npx biome lint src)
npm run types:api  # regenerate generatedApi.ts
npm run build      # production build
npm run test:e2e   # Playwright smoke + accessibility
```
