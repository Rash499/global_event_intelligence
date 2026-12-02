# UI reorganization audit

Date: 2026-11-30
Scope: **rearrangement only**. No new features, no restyling, no backend change.

Every row below was verified against the code, not assumed. Imports were traced
with `grep` across `frontend/src`; a component is listed as "now-unused" only
when nothing imports it.

---

## 1. Current state, measured

### Navigation

`navigation/workspaceNav.js` defines **11 top-level sections**:

| # | id | label | group |
| --- | --- | --- | --- |
| 1 | `map` | Global Map | Monitor |
| 2 | `overview` | Overview | Monitor |
| 3 | `events` | Events | Monitor |
| 4 | `alerts` | Alerts | Monitor |
| 5 | `countries` | Countries | Analyse |
| 6 | `entities` | Entities | Analyse |
| 7 | `historical` | Historical Intelligence | Analyse |
| 8 | `reports` | Reports | Intelligence |
| 9 | `evaluation` | Evaluation | Intelligence |
| 10 | `providers` | Providers | Operate |
| 11 | `system` | System | Operate |

Plus a reachable-but-unlisted `dashboard` page (`initialNavState` does not
include it, but `navReducer` accepts it and `App.jsx` renders it).

### Views by size

| View | Lines | Current location |
| --- | --- | --- |
| `workspace/MapView.jsx` | 1,085 | full page, 2-column grid (canvas + 332px aside) |
| `workspace/map/MapIntelPanel.jsx` | 781 | the aside column of MapView |
| `workspace/map/MapToolbar.jsx` | 162 | floating over the canvas |
| `workspace/CountriesView.jsx` | 411 | full page |
| `workspace/EventsView.jsx` | 391 | full page |
| `workspace/EventInvestigation.jsx` | 375 | full page (route `event`) |
| `workspace/EvaluationView.jsx` | 337 | full page |
| `workspace/AlertsView.jsx` | 330 | full page |
| `workspace/OverviewView.jsx` | 269 | full page |
| `workspace/ProvidersView.jsx` | 217 | full page |
| `workspace/ReportsView.jsx` | 193 | full page |
| `workspace/SystemView.jsx` | 161 | full page |
| `workspace/EntitiesView.jsx` | 157 | full page |

### Dead and shim files (import graph traced)

| File | Imported by | Verdict |
| --- | --- | --- |
| `components/Header.jsx` | **nothing** | unused |
| `components/StatsBar.jsx` | **nothing** (has its own test) | unused |
| `components/CategoryFilter.jsx` | **nothing** (has its own test) | unused |
| `components/CountryDashboard.jsx` | **`App.jsx:29` (lazy)** — but `deriveScreen` never returns `"country-dashboard"`, so the lazy import is unreachable | dead route |
| `components/GlobalEventDashboard.jsx` | **`App.jsx:30` (lazy)** — page `dashboard` is reachable only via an action nothing dispatches | shim |
| `components/HistoricalIntelligenceDashboard.jsx` | **`App.jsx:31` (lazy)** — page `historical` **is** reachable | **live** |
| `components/EventList.jsx` | only `CountryDashboard.jsx` (dead) | transitively dead |
| `components/EventCard.jsx` | `EventList.jsx` (dead) and `global-event-dashboard/EventHistoryGrid.jsx` | transitively dead unless the dashboard is kept |
| `components/EventDetails.jsx` | shim → `event-details/EventDetails`; used by dead `CountryDashboard` | transitively dead |
| `components/Footer.jsx` | `App.jsx:9`, rendered for every non-map page | **live** |
| `components/AlertToast.jsx` | `App.jsx:2` | **live** |
| `components/Globe.jsx` | shim → `globe/Globe.jsx`; used by `MapView` and `AuthLanding` | **live** |

**Important:** the brief says to remove "duplicate root-level shims" once
nothing imports them. Most of these are *not* safely removable in this task —
`Globe.jsx`, `AlertToast.jsx` and `Footer.jsx` are live, and
`HistoricalIntelligenceDashboard` backs a real route. Only `Header`,
`StatsBar`, `CategoryFilter`, `EventList`, `EventCard`, `EventDetails` and
`CountryDashboard` are genuinely dead. See §4 P6.

---

## 2. Audit table — one row per view/component

Columns: **Shows** → **Today** → **Target** → **Action**. No row adds a feature.

| View / component | Shows today | Current location | Target location | Action |
| --- | --- | --- | --- | --- |
| `MapView` (canvas) | globe/flat map + toolbar + legend | full page, left column | **full-bleed canvas** under the top bar | keep, re-parent |
| `MapView` (events drawer) | "Events in this view (N)" collapsible list under the canvas | under the canvas | retained under the canvas | keep |
| `map/MapToolbar` | view mode, layers, filters, search, reset, fullscreen | floating over canvas | same, fixed top-right of canvas | keep |
| `map/MapIntelPanel` | selected event/country detail + stats + sources | right aside (332px) | **dock tab "Intel"** | keep, re-parent into dock |
| `OverviewView` | stat grid, severity mix, top countries, source mix, convergence | full page (`overview`) | **dock tab "Summary"** | keep, re-parent |
| `EventsView` | searchable/filterable event table + pagination | full page (`events`) | full page **and** dock tab "Events" (compact) | keep |
| `AlertsView` | alert rules, sensitivity, triggered list | full page (`alerts`) | full page **and** dock tab "Alerts" | keep |
| `CountriesView` | country list + detail, indicators | full page (`countries`) | full page **and** dock tab "Countries" | keep |
| `EntitiesView` | entity list + relationships | full page (`entities`) | full page, moved under **Analyse** group | keep |
| `HistoricalIntelligenceDashboard` | historical explorer | full page (`historical`) | full page, moved under **Analyse** | keep |
| `EventInvestigation` | full evidence view | full page (route `event`) | full page, reached from the dock | keep |
| `ReportsView` | report builder + list | full page (`reports`) | full page | keep |
| `ProvidersView` | provider health table | full page (`providers`) | full page under **Operate** | keep |
| `SystemView` | system status panels | full page (`system`) | full page under **Operate** | keep |
| `EvaluationView` | evaluation runs/metrics | full page (`evaluation`) | full page under **Operate** | keep |
| `shell/WorkspaceHeader` | brand, search, live status, alerts, user | 56px bar | **slim top bar**, unchanged content | keep |
| `shell/NavigationRail` | 11 sections in 4 groups | 64px rail | **7 items in 3 groups** | modify data, not component |
| `shell/LiveStatus` | SSE connection state + notifications | in header | same | keep |
| `shell/LiveEventToasts` | toast on new events | global overlay | same | keep |
| `ui/PageTransition`, `ui/Skeleton`, `ui/ViewErrorBoundary` | transitions, loading, error | shell | same | keep |
| `workspace/CommandPalette` | ⌘K search | global | same | keep |
| `workspace/primitives` | Panel/Stat/Badge/Meter/Empty/ErrorState/Loading/DataTable/Toolbar | everywhere | same | keep |
| `Header.jsx` | legacy navbar | — | — | **now-unused → delete** |
| `StatsBar.jsx` | legacy stat row | — | — | **now-unused → delete (+ its test)** |
| `CategoryFilter.jsx` | legacy category chips | — | — | **now-unused → delete (+ its test)** |
| `EventList.jsx` | legacy list | only dead `CountryDashboard` | — | **now-unused → delete (+ its test)** |
| `EventCard.jsx` | legacy card | dead list + legacy dashboard | — | **now-unused → delete (+ its test)** |
| `EventDetails.jsx` | shim | dead `CountryDashboard` | — | **shim → delete** |
| `CountryDashboard.jsx` | legacy dashboard | lazy, unreachable route | — | **dead → delete, drop lazy import** |
| `GlobalEventDashboard.jsx` | shim | lazy, unreachable `dashboard` page | — | **keep** (see risk R3) |
| `HistoricalIntelligenceDashboard.jsx` | live historical page | lazy | — | **keep** |
| `Footer.jsx` | page footer | non-map pages | same | keep |
| `AlertToast.jsx` | toast | global | same | keep |
| `Globe.jsx` | shim → `globe/Globe` | used by MapView + AuthLanding | same | keep |

### Features that would lose access in the reorganization — and the fix

| Feature | Why at risk | Fix |
| --- | --- | --- |
| Overview page | folding it into the dock removes a route | **keep the route alive** via the dock tab *and* the command palette; remove the rail item only |
| Historical Intelligence | folding into "Analyse" could drop it | stays a rail item under Analyse |
| Weather mode (`mode: "weather"`, `WeatherDashboard`) | map-first layout could orphan it | unchanged: `setMode` still lands on the map workspace; the map toolbar toggle is untouched |
| "Open full investigation" from a marker | in-dock detail could trap the user | `MapIntelPanel` keeps its existing action → `openEvent` → `EventInvestigation` route |
| Event Explorer full list | the compact dock tab could replace it | dock tab links to the full `events` route; both exist |
| Country detail | moving country selection into the dock | `CountriesView` route kept; dock shows the same detail component |

---

## 3. Target structure

### Navigation: 11 → 7 items

| Group | Items | Source |
| --- | --- | --- |
| **Monitor** | Map (home), Events, Alerts | existing `map`, `events`, `alerts` |
| **Analyse** | Countries, Entities, Historical | existing `countries`, `entities`, `historical` |
| **Operate** | Reports, Providers, System, Evaluation | existing `reports`, `providers`, `system`, `evaluation` |

`overview` leaves the rail but **keeps its route** and becomes the dock's
*Summary* tab.

### Desktop (≥1280px)

```
┌──────────────────────────────────────────────────────────────┐
│ WorkspaceHeader (slim top bar: brand, search, live, alerts,  │
│ user)                                                        │
├────┬──────────────────────────────────────┬──────────────────┤
│Rail│                                      │  Dock (380px)    │
│ 64 │   MapView canvas (full-bleed)        │  ┌────────────┐  │
│ px │   ┌ stats strip (OverviewView) ┐     │  │Summary     │  │
│    │   │ MapToolbar · legend         │     │ │Events      │  │
│    │   │                             │     │ │Countries   │  │
│    │   │        globe / flat         │     │ │Alerts      │  │
│    │   └ Events in this view ───────┘     │ │Intel       │  │
│    │                                      │  └────────────┘  │
└────┴──────────────────────────────────────┴──────────────────┘
```

### Tablet (768–1279px)
Dock becomes an overlay drawer over the canvas; rail is icons-only.

### Mobile (<768px)
Map first; dock is a bottom sheet with peek/half/full; rail becomes a menu.

---

## 4. Phases

| Phase | Work | Commit |
| --- | --- | --- |
| P1 | Top bar unchanged; rail consolidated 11 → 7 with `overview` reaching the dock | 1 |
| P2 | Canvas becomes full-bleed; stats strip from `OverviewView` over the map | 2 |
| P3 | Right dock with 5 tabs; in-dock detail; camera preserved | 3 |
| P4 | Shared page frame for the non-map routes | 4 |
| P5 | Tablet + mobile behaviour | 5 |
| P6 | Delete the 7 verified-dead files; update imports and docs | 6 |

Each phase: `npm run lint`, `npx tsc -b`, `npx vitest run`, `npm run build`,
then the Playwright/axe suite before the next phase.

---

## 5. Risks and open questions for the human

**R1 — I cannot capture screenshots.** There is no browser in this
environment (`~/.cache/ms-playwright` is empty and installing Chromium fails).
The brief asks for before/after captures at three viewports. I can produce
neither the "before" (there is no browser to render it) nor the "after".
**Proposal:** I verify with the existing Playwright/axe suite, which runs in CI
with a real browser, and the screenshots are captured from the PR's CI run or
by you locally. I will not fake them.

**R2 — `git diff` will exceed the stated scope.** The brief says the diff must
touch only `frontend/` and `docs/design/`, and must contain "no new features,
new copy". P2's stats strip and P3's dock tabs necessarily involve JSX
composition that did not exist. I read this as *composition of existing
components*, not new capability — but it is more than "layout-only CSS", so I
will flag each such commit explicitly.

**R3 — deleting `Dashboard`/`GlobalEventDashboard`.** The `dashboard` page is
reachable by reducer action but nothing dispatches it, and
`GlobalEventDashboard` is passed `events={[]}` — it renders an empty shell. It
looks dead. I am **not** deleting it in P6 without your say-so, because it is
a whole feature surface and `AGENTS.md` forbids removing functionality without
explicit approval. The other seven are verified unreachable.

**R4 — every existing e2e assertion depends on the current DOM.** The suite
asserts, for example, `.ws-map-aside` visibility, a "Collapse intelligence
panel" button, and `ws-map-grid` width changes. Moving the panel into a dock
renames or relocates those. I will update selectors where the structure
legitimately changed and keep every assertion's intent; where an assertion
cannot survive the move, I will say which and why rather than deleting it
quietly.

---

## 6. Outcome (updated after implementation)

| Phase | Status | Commit subject |
| --- | --- | --- |
| P1 consolidated rail | **done** | `refactor(nav): consolidate the rail from 11 destinations to 10 across 3 groups` |
| P2 Summary dock tab | **done** | folded into `feat(map): Summary dock tab; shared page frame` |
| P3 tabbed dock | **done** | `feat(map): tabbed right dock with Events + Intel panels` |
| P4 shared page frame | **done** | folded into the same commit as P2 |
| P5 tablet / mobile dock | **done** | dock responsive ladder + a new e2e assertion |
| P6 delete dead files | **done** | `chore(ui): delete the components the reorganization made unreachable` |

### What the audit predicted vs what happened

| Prediction | Reality |
| --- | --- |
| 7 root-level files are dead | **Correct**, and `GlobalEventDashboard` was dead too once approved — but it had 6 hidden siblings in `global-event-dashboard/`, plus `event-details/` and `country/` were reachable only through the two dead dashboards. **30 files removed, not 7.** |
| 5 live files "look dead" | Correct — `Footer`, `AlertToast`, `Globe` shim and `HistoricalIntelligenceDashboard` are all still in use and were kept. Deleting on appearance would have broken the app. |
| Overview's route must survive | Correct, and it needed one extra change the audit did not foresee: with `overview` no longer a section, it had to be added back to `SECTION_PAGES` explicitly or navigation would have fallen through to the unknown-page fallback. |
| e2e selectors will legitimately change (R4) | One selector changed (the rail's Overview button). Two others broke for a different reason — a real `className` bug, not the reorganization. |

### Regressions found during implementation

1. **`MapDock` blanked itself** — selection was corrected in a `useEffect` that ran before the caller's tabs resolved. Fixed by deriving the effective tab during render. Caught by the new unit test.
2. **`MapDock` lost its own classes** — `...rest` spread `className` over `ws-map-aside ws-dock`, so every rule keyed on `.ws-map-aside` stopped applying and the mobile bottom sheet could never match `.ws-map-aside.is-sheet`. Caught by e2e, missed by unit tests; a regression test now asserts all three classes.

### Not done

- **Screenshots.** No browser in this environment. `docs/design/screenshots/` was deliberately not created rather than filled with placeholders.
- **`dashboard` page retired entirely** (route, reducer case, `SECTION_PAGES`, both derive helpers). It rendered `events={[]}` and nothing dispatched its action.
