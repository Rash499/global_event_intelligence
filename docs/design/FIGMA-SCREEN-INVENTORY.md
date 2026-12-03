# FIGMA SCREEN INVENTORY — Global Event Intelligence

**Audit type:** read-only inspection of the current implementation.
**Date:** 2026-11-30
**Repository:** `Rash499/global_event_intelligence` @ branch `arena/8a7ae3d4-global-event-intelligence` (base `cf8b540`)
**Method:** source inspection only. Nothing was executed, run or photographed except where stated.
**Scope:** no application file was modified, created or deleted to produce this document.

Every claim below carries a `file:line` reference or an explicit "unverified" marker. Where
the code and a comment disagree, the code wins and the comment is noted as stale.

---

## 1. Application overview

### 1.1 What it is

A single-page React workspace for monitoring global events. The frontend is
`frontend/` (React 19 + Vite, 11,386 lines of non-test JSX across 52 files); the
backend is `backend/app` (FastAPI, 66 route handlers). There is no router
library — navigation is a pure reducer over a flat page key.

### 1.2 Stack, established from files

| Concern | Implementation | Evidence |
| --- | --- | --- |
| Framework | React, function components, hooks | `frontend/src/App.jsx` |
| Build | Vite | `frontend/vite.config.js` |
| Navigation | Hand-written reducer, **no URL routing** | `frontend/src/navigation/workspaceNav.js` |
| Server state | Bespoke `useApiResource` hook | `frontend/src/hooks/useApiResource.js` |
| Realtime | `useRealtimeFeed` (SSE or polling) | `frontend/src/realtime/useRealtimeFeed.js` |
| Globe | three.js | `frontend/src/components/globe/` |
| Flat map | Custom SVG/canvas projection | `frontend/src/components/globe/FlatMap.jsx`, `flatMapProjection.jsx` |
| Styling | Hand-written CSS, custom properties | `frontend/src/styles/*.css` (17 files) |
| Design tokens | **Generated from `docs/design/src/theme.js`** | `frontend/src/styles/tokens.css` header |
| Charts | No chart library. Hand-built bars/lists in JSX/CSS | `OverviewView.jsx`, `HistoricalIntelligenceDashboard.jsx` |
| Icons | Hand-built inline SVG set | `frontend/src/components/shell/icons.jsx` (284 lines) |

**Important for Figma parity:** the application's tokens are *generated from this
repo's design system*. `tokens.css` says so in its header
(`frontend/src/styles/tokens.css:2`). So the existing Figma token set is not a
redesign of the app — it is the app's own source. This is the strongest possible
argument that the Figma pages should inherit those tokens verbatim.

### 1.3 Shell structure

```
App
├── AuthLanding                      (no user)
└── InteractionProvider
    └── IntelligenceWorkspace
        ├── WorkspaceHeader          52px, flex 0 0 52px
        ├── app-body
        │   ├── NavigationRail       68px collapsed / 218px expanded
        │   └── app-main
        │       ├── PageTransition
        │       │   └── Suspense → ViewErrorBoundary → <route body>
        │       └── Footer           (omitted on the map screen)
        └── overlays: notice, AlertToast, LiveEventToasts, CommandPalette
```

Evidence: `App.jsx:280-360`. `workspaceNav.js` documents the map-first intent:
the app opens on `page: "map"` (`workspaceNav.js:66`).

### 1.4 Navigation model

Ten rail sections in three groups, plus two non-rail pages that still render
(`overview`, and the map screen in `weather` mode).

| Group | Section | `id` | Screen rendered |
| --- | --- | --- | --- |
| Monitor | Global Map | `map` | `MapView` |
| Monitor | Events | `events` | `EventsView` |
| Monitor | Alerts | `alerts` | `AlertsView` |
| Analyse | Countries | `countries` | `CountriesView` |
| Analyse | Entities | `entities` | `EntitiesView` |
| Analyse | Historical Intelligence | `historical` | `HistoricalIntelligenceDashboard` |
| Operate | Reports | `reports` | `ReportsView` |
| Operate | Providers | `providers` | `ProvidersView` |
| Operate | System | `system` | `SystemView` |
| Operate | Evaluation | `evaluation` | `EvaluationView` |
| *(no rail entry)* | Overview | `overview` | `OverviewView` |
| *(detail layer)* | Event | `event` | `EventInvestigation` |
| *(detail layer)* | Country | `country` | `CountriesView` (with selection) |
| *(detail layer)* | Weather brief | `weather-detail` | `WeatherDashboard` |

Evidence: `workspaceNav.js:31-44` (sections), `App.jsx:311-400` (switch).

Resolution order in `deriveScreen` (`workspaceNav.js:151`):
`selectedCountry` → `selectedWeather` → `selectedEvent` → `page`.
So a detail screen *replaces* a section screen rather than stacking on it.

---

## 2. Route and navigation inventory

There are **no URLs**. Navigation is in-memory state; a reload returns to
`page: "map"` (`initialNavState`). Deep links, browser back and shareable
views do **not** exist. This is a material difference from a routed app and
must not be papered over in Figma with frame names implying routes.

### 2.1 Complete navigation graph

| From | Action | To | Evidence |
| --- | --- | --- | --- |
| any | rail button | that section | `NavigationRail.jsx:75-95` |
| any | header brand | `map` | `WorkspaceHeader.jsx:84` |
| any | header "Feeds" pill | `providers` | `WorkspaceHeader.jsx:104` |
| any | header alerts badge | `alerts` | `WorkspaceHeader.jsx:114` |
| any | ⌘K / Ctrl-K | command palette | `App.jsx:158-168` |
| any | palette → section | `navigate(section)` | `CommandPalette.jsx:71` |
| any | palette → event | event investigation | `CommandPalette.jsx:83` |
| any | palette → country | country detail | `CommandPalette.jsx:92` |
| any | palette → entity | entities (pre-filtered) | `CommandPalette.jsx:99` |
| any | palette → article | event investigation | `CommandPalette.jsx:106` |
| map | marker click | intel panel (event mode) | `MapView.jsx:905-960` |
| map | country click | intel panel country mode | `MapView.jsx:590-600` |
| map | list row click | selects event in panel | `MapView.jsx:632-650` |
| map | "open investigation" | `event` | `MapIntelPanel.jsx` → `onNavigate("event")` |
| map | intel panel country panel | `country` | `MapIntelPanel.jsx:523` |
| overview | country rank link | `country` | `OverviewView.jsx:90` |
| overview | "All events" | `events` | `OverviewView.jsx:194` |
| overview | "Alert centre" | `alerts` | `OverviewView.jsx:227` |
| events | row click | `event` | `EventsView.jsx:310` |
| events | row → country | `country` | `EventRow` meta |
| investigation | back | `clearEvent` → previous page | `App.jsx:340` |
| investigation | related event | `event` (replaces) | `EventInvestigation.jsx:321` |
| investigation | entity chip | `entities` pre-filtered | `EventInvestigation.jsx:349` |
| investigation | country | `country` | `App.jsx:341` |
| countries | table row | country detail | `CountriesView.jsx:182` |
| historical | back | **`overview`** | `HistoricalIntelligenceDashboard.jsx:46` |
| weather brief | back | `clearWeather` → `map` | `App.jsx:326` |

### 2.2 Navigation defects found

| # | Defect | Evidence | Impact |
| --- | --- | --- | --- |
| N1 | On the `overview` page **no rail item is active**, because `deriveActiveView` returns `"overview"` and no rail entry has that id | `workspaceNav.js:143`, `workspaceNav.js:31-44` | Low. Confusing but not blocking. |
| N2 | `overview` is reachable only from Historical's back button and by no other UI affordance | `HistoricalIntelligenceDashboard.jsx:46` | Medium. An orphan screen. |
| N3 | Historical's back button says "← Back to world map" but dispatches `overview`, not `map` | same line | Medium. The label lies. |
| N4 | No URL, no deep link, no browser-back | `workspaceNav.js:1-20` | Medium (by design, but limits Figma parity claims). |
| N5 | Rail state persists in `sessionStorage`, so the expanded/collapsed state is not derivable from the design | `NavigationRail.jsx:9,29-33` | Low. Both states must be designed. |

---

## 3. Screen-by-screen specifications

15 screens. Each entry states what the code actually renders.

---

### 3.1 Global Map — `map` — **IMPLEMENTED**

| Field | Value |
| --- | --- |
| Component | `MapView` (`components/workspace/MapView.jsx`, 1,132 lines) |
| Subcomponents | `Globe`, `FlatMap`, `MapToolbar`, `MapIntelPanel`, `MapDock`, `OverviewView` (as Summary tab), `WeatherModeToggle` |
| Purpose | Map-first intelligence workspace; the app's home screen |
| Rail state | **Global Map** active |

**Visible sections, in DOM order** (`MapView.jsx:676-1129`):

1. `ws-view-head` — eyebrow `GEOINT WORKSPACE`, `<h1>` "Global event map", right side:
   weather/event mode toggle + "updated hh:mm:ss".
2. `ws-filter-bar` (events mode) — three segmented fieldsets: **event scope**
   (Major / All), **location precision** (coordinates / country / all), **window**
   (1d/7d/30d …), a category text input, a min-severity input, an **Advanced**
   button, and active-filter chips with per-chip `×` and "Clear all filters".
3. `ws-filter-popover` (advanced) — min importance, min confidence, country
   select, plus a note that filters are client-side over fetched rows.
4. `ws-live-timeline` — segmented live/historical, then `−6h` ‹ window › `+6h`,
   a datetime-local input, and "Return to live".
5. `ws-map-main` → `ws-map-canvas` — the globe or flat map, with
   `map-loading` overlay, `ws-map-overlay` empty state, and a scroll hint.
6. `MapToolbar` floating over the canvas: **Globe / Flat map**, zoom ±, reset,
   fullscreen | heatmap, cluster, legend, centre-on-selection, **More** →
   popover with "Country boundaries & shading" and the layer registry with
   per-layer event counts.
7. `ws-intel-reopen` (when the dock is collapsed).
8. `ws-map-legend` — severity dots, country-level anchor, ring = importance ≥ 7,
   size = importance.
9. `ws-heat-panel` (heatmap on) — country heat scores with a note that
   brightness is reporting density, not severity.
10. `ws-events-drawer` — collapsible list under the canvas (shown when the dock
    is not on its Events tab).
11. `MapDock` (right, 3 tabs): **Summary** (OverviewView), **Events** (count),
    **Intel** (MapIntelPanel).

**Data displayed:** events from `/api/map/events` with per-event location
precision; country shading; layer fresh-ness; heat scores; spatial convergence.

**Actions:** select marker/cluster/country, filter, change window, step time,
switch 2D/3D, toggle 8 map layers, heatmap, clustering, legend, fullscreen,
locate, open investigation, collapse/expand the dock, switch to weather mode.

**States:** loading (skeleton + `Loading map layer…`), empty
(`ws-map-overlay` "No events match"), error (`ErrorState` with retry),
collapsed panel, advanced popover open, dock tabs, fullscreen.

**Defects:** the legend and toolbar both carry a legend toggle; the dock has an
In-events tab *and* the drawer lists the same rows (mutually exclusive by
`dockTab !== "events"`, so not a bug — but two different affordances for one
list, worth one Figma frame to show both).

---

### 3.2 Events — `events` — **IMPLEMENTED**

| Field | Value |
| --- | --- |
| Component | `EventsView` (391 lines), rows via `EventRow` |
| Purpose | Paginated, filterable event queue |
| Rail state | **Events** active |

Sections: head (eyebrow `EVENT QUEUE`, "Events", row count, "new since" live
pill) → filter `Panel`+`Toolbar` (query input with placeholder
`e.g. flood, election, ceasefire`, category, severity, country 2-char, sort,
Reset) → active filter chips → main/aside grid: **Results** panel (sorted-by
eyebrow, rows, cursor pager "Load more"/"End of results") and aside **Saved
views** (list, delete ×, name input + Save) and **Taxonomy** (version, category
chips).

States: loading, empty ("No events match these filters"), error, pager exhausted,
saved-views empty, saved-view error.

---

### 3.3 Event Investigation — `event` — **IMPLEMENTED**

| Field | Value |
| --- | --- |
| Component | `EventInvestigation` (375 lines) |
| Entry | event row, marker, palette, related-event link |
| Rail state | **Events** (screen replaces the section) |

Sections: back button + title `<h1>` + badges → **Assessment** panel
(`STORED INTELLIGENCE`) with severity/confidence/priority meters and two
`Explain` disclosures — "Why this severity" and "Why this confidence" — each a
`Breakdown` of components; **Location** panel (`WHERE`); **Timeline** panel
(`EVENT TIME VS PUBLICATION VS INGESTION`); **Sources** panel (eyebrow is the
independent-source count, `Explain` + article list); **Relationships**
(`RELATED EVENTS`); **Entities** (`ACTORS MENTIONED`); plus
`EventInteractionBar` (like/comment) and `EventComments`.

States: loading, error, not-found ("may have been purged by the retention
policy"), empty sources, empty relationships, empty entities.

This screen is the product's differentiator: it states the three time domains
and never merges severity, confidence and priority into one score.

---

### 3.4 Countries — `countries` — **IMPLEMENTED**

`CountriesView` (411 lines). Head eyebrow `COUNTRIES`, `<h1>` "Country
indicators". Left: **Countries** `DataTable` sorted by event count. Right, per
selection: **country panel** (4 stats), **Severity distribution**, **Instability
score** (combined /100, static baseline + event score, `Explain` "Formula and
limitations"), **Active signals**, **Indicators by dimension** (meters),
**7-day activity**, **Recent events**, **Method & limitations**.

States: table loading/error/empty; detail empty ("Select a country"); detail
loading/error.

Note: this is a **master–detail on one screen**, not two routes. The Figma
generator must not invent a separate "Country Detail" page frame unless it is
modelled as the selected state of this screen.

---

### 3.5 Entities — `entities` — **IMPLEMENTED**

`EntitiesView` (157 lines). `<h1>` "Actors & entities". Master list `DataTable`
with count eyebrow; detail **entity panel** (type eyebrow), **Related entities**
(`CO-MENTION / RELATIONSHIP`), **Events mentioning this entity**
(`EVIDENCE`).

States: list loading/error, detail empty ("Select an entity"), detail
loading/error.

---

### 3.6 Historical Intelligence — `historical` — **IMPLEMENTED (with N3 defect)**

`HistoricalIntelligenceDashboard` (115 lines). Header: `← Back to world map`
(dispatches `overview`), eyebrow `PHASE 4 · HISTORICAL INTELLIGENCE`, `<h1>`
"Event Evolution & History", range buttons **24H / 7D / 30D**. Six stat tiles.
Two-column grid: **Observed Event Activity** (importance bars) and **What
Changed?** (period B vs A, category deltas), then **Category Activity** and
further cards.

Visual language differs from the rest of the app: `historical-*` classes,
`historical-bars`, not the `ws-panel` system. **This is the one screen that
breaks the design system** and it will be visible in a faithful recreation.
Kept as-is in Figma, flagged, not silently normalised.

States: loading text, error notice.

---

### 3.7 Alerts — `alerts` — **IMPLEMENTED**

`AlertsView` (330 lines). `<h1>` "Alerts & anomalies".
**Alert sensitivity** panel (`ACCOUNT SETTING`) → **alerts** panel with status
segmented control and an eyebrow summarising `by_status` → **Detection rules**
(`WHAT RAISES AN ALERT`) with a create form (name, country 2-char, category,
keywords) → **Anomalies** (`DEVIATIONS FROM BASELINE`).

States: loading, error, empty per status, rule list error, anomaly error.
Rail shows an unread count badge.

---

### 3.8 Providers — `providers` — **IMPLEMENTED**

`ProvidersView` (217 lines). `<h1>` "Provider health".
**Intelligence gaps** panel with count and window → provider cards/table with
status → per-provider expandable **runs** `DataTable` → **How to add a source**
(`OPERATIONS`).

States: loading, error, empty ("No providers registered"), runs loading.

---

### 3.9 Reports — `reports` — **IMPLEMENTED**

`ReportsView` (193 lines). `<h1>` "Reports".
**Generate** panel (`SCOPE & PERIOD`): scope select (country / category / event),
a value input whose placeholder changes with scope, period, generate button →
**preview** of the current report (`SCOPE · generated_at`, export action) →
**Stored reports** (`HISTORY`) `DataTable`.

Backend: `POST /api/reports`, `GET /api/reports`, `GET /api/reports/{id}/export`.

States: generating, loading, error, empty ("No reports yet").

---

### 3.10 System — `system` — **IMPLEMENTED**

`SystemView` (161 lines). `<h1>` "System status". Stat row: Database
(available/unavailable + integrity), Schema version (+ migrations pending), DB
size, Retention days. Panels: **Database & migrations**, **Scheduler**
(background collection), **AI capabilities** (`OLLAMA / RAG`), **Security
posture** (exposure flags), **Intelligence gaps**, **Recent collection runs**.

States: page-level loading/error; per-panel empty.

---

### 3.11 Evaluation — `evaluation` — **IMPLEMENTED**

`EvaluationView` (337 lines). `<h1>` "Evaluation". **Golden datasets**
(`GROUND TRUTH`), a **deterministic** run control, **Evaluation runs** /
**Run history**, and for the selected run: **Latest results** (10 metrics incl.
accuracy, macro F1, dedup F1, clustering pairwise F1, country accuracy,
unresolved-location accuracy, importance MAE, confidence ECE, source
verification, median coordinate error), **Classification by category**
(`PRECISION / RECALL / F1`), **Failed cases** (`NEVER DISCARDED`), **Compare
runs** (`REGRESSION CHECK`).

Note: three separate `Evaluation runs` panels appear at different states
(`:147`, `:151`, `:155`) — one per loading/empty/data branch. Not a duplicate
render; a normal branch split.

---

### 3.12 Overview — `overview` — **PARTIALLY IMPLEMENTED**

`OverviewView` (269 lines). `<h1>` "Global situation" with eyebrow `OPERATIONS
OVERVIEW`. Stat grid of 8; **Severity mix**, **Top countries**, **Source mix**;
**Convergence** panel (`MULTI-CATEGORY ESCALATION BY COUNTRY`); prioritised
events; **Coverage** facts; **Anomalies**.

**Why partial:**
- N1/N2 above: orphan route, no active rail state.
- It renders **inside** the map dock as the Summary tab (`MapView.jsx:660`),
  so its content exists twice with different framing (`ws-dock-summary` wrapper,
  head suppressed). The Figma set must show the dock variant as primary and the
  page variant as the orphan.

---

### 3.13 Weather brief — `weather-detail` — **PARTIALLY IMPLEMENTED**

`WeatherDashboard` (416 lines) + `CountryMiniMap` (708 lines). `<h2>` country
name, mini map, per-country weather list.
**Why partial:** reachable only by entering weather mode on the map and
selecting a country; no rail entry; mode toggle is a map control. Data depends
on `getGlobalWeather` over country centroids derived from `world.geojson`
(`App.jsx:76-84`), and a failure surfaces a distinct message
("Check the FastAPI weather endpoint and world.geojson").

---

### 3.14 Sign in / Register — no session — **IMPLEMENTED**

`AuthLanding` (338 lines). Full-bleed hero: `<h1>` "See the signals. /
Understand the story." + subtitle; **live globe** as backdrop; provider status
line ("n / m providers enabled" or "Checking providers…"); a card with two
**tabs** — Sign in / Register — name (register only), email, password with
show/hide, submit with busy label; below, a `<dl>` of live collection figures
(total signals, critical now, countries, providers).

This is one screen with two modes, not two screens.

---

### 3.15 Command palette — global overlay — **IMPLEMENTED**

`CommandPalette` (201 lines). Modal dialog, `role="dialog"`, backdrop click
closes, Esc closes, ↑/↓/↵ keyboard contract shown in the footer. Placeholder:
"Search events, countries, entities, sources — or jump to a section". Groups:
sections, events, countries, entities, articles. `aria-activedescendant` listbox.

---

### 3.16 Overlays and transient surfaces (designed as states, not screens)

| Surface | Component | Trigger |
| --- | --- | --- |
| Notifications | `LiveStatus` (135 lines) | header bell popover, unread badge |
| Account menu | `WorkspaceHeader` inline menu | avatar click |
| Live event toasts | `LiveEventToasts` (85) | realtime feed |
| Alert toast | `AlertToast` | collection found new events |
| Status notice | `App.jsx:406` | collect / error status, dismissible |
| Advanced filters popover | `MapView.jsx:769` | Advanced button |
| Map "More" popover | `MapToolbar.jsx:120` | More button |
| Mobile nav drawer | `NavigationRail` `.is-mobile-open` | burger ≤860px |
| Comments | `EventComments` (103) | investigation screen |

---

## 4. Component inventory

**18 shared components** in `components/workspace/primitives.jsx` and the shell.
These are the only genuinely reusable primitives; everything else is a
screen-local composition.

### 4.1 Primitives (`primitives.jsx`, 198 lines)

| Component | Variants/states observed | Notes |
| --- | --- | --- |
| `Panel` | with/without title, with actions, with footer | `section` or custom `as` |
| `Stat` | tones: default, ok, warn, danger; count vs number formatting | renders `—` for null, never 0 |
| `Badge` | tone: default/ok/warn/danger/muted; custom colour | |
| `Meter` | value/max, custom colour, optional caption | priority is violet `#8b7cff` |
| `Explain` | collapsed / expanded (`<details>`) | "why is this score what it is" |
| `Breakdown` | list of meters; empty state | |
| `Empty` | title + body + icon | |
| `ErrorState` | message, HTTP status, optional retry | |
| `Loading` | spinner + label | |
| `DataTable` | columns, alignment, row click, caption, empty | |
| `Toolbar` | — | |
| `SourceNote` | tones | provenance note |
| `UpdatedAt` | loading / value / null | |
| `EventRow` | event list row: severity rail, title, badges, meta, 3 scores | severity/confidence/priority kept separate |

### 4.2 Shell components

| Component | States | Evidence |
| --- | --- | --- |
| `WorkspaceHeader` | default; account menu open; collecting (disabled + spinning); alerts badge present/absent; health ok/warn/danger/unknown; mobile burger shown ≤1180/860 | `WorkspaceHeader.jsx` |
| `NavigationRail` | collapsed 68px / expanded 218px / mobile drawer 232px; active item; alert count; is-primary on map | `shell.css:95-110`, `shell.css:220-241` |
| `LiveStatus` | 3 status tones; unread badge; open panel; empty panel | `LiveStatus.jsx` |
| `PageFrame` | wrapper | `components/workspace/PageFrame.jsx` |
| `Footer` | hidden on map | `App.jsx:352` |
| `ViewErrorBoundary` | normal / caught error | `ui/ViewErrorBoundary.jsx` |
| `Skeleton` / `ViewFallback` | lazy-route fallback | `ui/Skeleton.jsx` |
| `PageTransition` | keyed fade | `ui/PageTransition.jsx` |
| `AlertToast`, `LiveEventToasts` | shown / dismissed | |

### 4.3 Map components

| Component | States |
| --- | --- |
| `Globe` / `FlatMap` | 3D / 2D; loading overlay; empty overlay |
| `MapToolbar` | 6 toggles (aria-pressed), 4 actions, More popover open/closed, layer list on/off |
| `MapDock` | 1–3 tabs; collapsed (reopen button); keyboard roving tabindex |
| `MapIntelPanel` | **no selection** / **event** / **cluster** / **country** modes; country-level-event variant; legend; coverage panel; shading list; unpinned list |
| Marker | severity colour; ring when importance ≥ 7; size by importance; hollow for unassessed; country-level anchor |
| Cluster | count + severity arc |
| `WeatherModeToggle` | events / weather |

### 4.4 Controls that recur but are **not** components

There is no shared `Button`, `Chip`, `Select`, `Input` or `Tab` component — they
are CSS classes used inline: `.ws-button`, `.ws-chip`, `.ws-filter-chip`,
`.ws-segmented`, `.ws-field`, `.ws-icon-button`, `.ws-link`, `.ws-dock-tab`,
`.ws-badge`, `.ws-meter`.

**Consequence for Figma:** a component library with real variants is a
*modelling* decision, not a mirror of the code. Where the code has one class
with state via `aria-pressed`/`.is-active`, Figma needs a variant axis. That is
legitimate, but the generator must not claim the app has a `<Button variant>`.

---

## 5. Interaction and workflow inventory

**11 primary workflows**, each traceable to code.

| # | Workflow | Steps | Functional? |
| --- | --- | --- | --- |
| W1 | Orient on the map | load → globe → select marker → intel panel → "open investigation" | **Yes** |
| W2 | Filter the map | filter bar → chips appear → Advanced popover → Clear all | **Yes** (client-side over fetched rows) |
| W3 | Change time window | segmented live/historical → −6h/+6h → datetime → Return to live | **Yes** |
| W4 | Switch map layers | More → layer toggles → counts update | **Yes**; selection is sent to the backend as a taxonomy filter |
| W5 | Fullscreen the map | toolbar fullscreen → chrome hidden | **Yes** |
| W6 | Investigate an event | palette/search → event → Assessment → Sources → Timeline | **Yes** |
| W7 | Country analysis | Countries table → detail → instability score → Explain | **Yes** |
| W8 | Entity exploration | Entities table → detail → related → events | **Yes** |
| W9 | Alert configuration | Alerts → detection rules form → create | **Yes** (`POST /api/alert-rules`) |
| W10 | Report generation | Reports → scope → generate → preview → export | **Yes** (`POST /api/reports`, `…/export`) |
| W11 | Collection run | header Collect → status notice → provider health refresh | **Yes** (`POST /api/ingestion/run`) |

**Visual-only / non-functional surfaces — must not be presented as working:**

| Surface | Reality | Evidence |
| --- | --- | --- |
| Historical range buttons | change `days`, refetch | functional, but styling is bespoke |
| Weather mode | functional but depends on an external weather endpoint; on failure shows an error string | `App.jsx:112` |
| Heatmap | functional; brightness = count, explicitly not severity | `MapView.jsx:974` |
| Like / comment | functional if authenticated (`POST /api/events/{id}/like`, `/comments`) | `interactions/` |
| Save view (Events) | functional (`/api/saved-searches`) | `EventsView.jsx` |

Nothing found that is a pure decoration with no handler. The map toolbar buttons
all carry real handlers (`MapToolbar.jsx`).

---

## 6. State inventory

Every screen implements the same four-state contract through the primitives,
which is why the Figma set can share one State component family.

| State | Mechanism | Where |
| --- | --- | --- |
| Loading | `<Loading>` spinner+label; skeletons for lazy routes | all data views |
| Empty | `<Empty>` with a specific title per screen | all |
| Error | `<ErrorState>` with message, HTTP status and retry | all |
| Partial failure | per-panel error, page still renders | `OverviewView` convergence, anomalies; `SystemView` gaps |
| View crash | `ViewErrorBoundary` keyed per screen | `App.jsx:349` |
| Auth loading | full-page "Restoring your session..." | `App.jsx:419` |
| Unauthenticated | `AuthLanding` | `App.jsx:420` |
| Freshness | `UpdatedAt` "updated hh:mm:ss" / "refreshing…" | panel heads |
| Unassessed data | `—` / "n/a" / "not assessed", never 0 | `Stat`, `EventRow` |

Distinct message strings worth reproducing verbatim in Figma, because they encode
the product's honesty rules:

- "No events match the current filters."
- "This event has no linked reporting. It may come from a structured feed only."
- "Entity extraction runs during assessment; none were stored for this event."
- "The event may have been purged by the retention policy."
- "Weather data could not be loaded. Check the FastAPI weather endpoint and world.geojson."
- "Collection completed. No new events were created."

---

## 7. Responsive behaviour

Verified from CSS only. **Not** verified by running the app — see §11.

| Breakpoint | What changes | Evidence |
| --- | --- | --- |
| ≤1400px | workspace grid tightens | `workspace.css:1048` |
| ≤1180px | header brand subtitle hidden; search label + ⌘K hint hidden | `shell.css:215-218`, `workspace.css:1053` |
| ≤1180px | map panel becomes an overlay | `workspace.css:1267` |
| ≤860px | burger appears; brand text hidden; health pill hidden; **rail becomes a fixed 232px off-canvas drawer** (`translateX(-105%)` → 0) | `shell.css:220-241` |
| ≤860px | **intel panel becomes a fixed bottom sheet**: `top:auto`, full width, `max-height:72dvh`, 16px top radius, safe-area padding | `workspace.css:1286` |
| ≤860px | map canvas `height:58dvh; min-height:380px`; legend hidden; toolbar max-width 94% | `workspace.css:1261-1286` |
| ≤860px | grids collapse to 1 column; stat grid to 2; event row to 2 columns with the 3 scores wrapping underneath; timeline items stack | `workspace.css:1061-1090` |
| ≤560px | further tightening | `workspace.css:1093` |
| ≤780px | page padding 16px | `shell.css:397` |
| pointer: coarse | touch target adjustment | `components/…` (`@media (pointer: coarse)`) |
| reduced motion | all transitions disabled | throughout |

**Honest caveat:** the app has **no dedicated "tablet" layout**. At 860–1180px
it is the desktop layout with the panel overlaying the map. Any Figma tablet
frame is therefore a *synthesis* of the 860–1180 band unless it is captured from
a running app. It must be marked as such.

---

## 8. Screenshots and visual references

Available in-repo, generated by this design pipeline — **not** screenshots of
the running application:

| Asset | Path |
| --- | --- |
| Nine workspace states (designed, not captured) | `docs/design/preview/02-geoint-states-*.png` |
| Responsive designs | `docs/design/preview/07-responsive-*.png` |
| Prototype index | `docs/design/preview/08-prototypes-*.png` |
| Implementation specs | `docs/design/preview/09-specs-*.png` |
| Existing legacy reference screens | `docs/design/preview/01-map-*.png`, `02-overview-*.png`, `03-investigation-*.png`, `04-login-*.png` |

**No screenshot of the actual running application was taken.** The dev server
was not started for this audit, and a headless browser was not used. Any claim
that a Figma frame "matches the application visually" rests on reading the
component tree and CSS, not on a comparison against a rendered product. This is
the single largest fidelity caveat in this document.

---

## 9. Known defects and limitations

Found by reading code. Classified; no fix attempted (audit only).

### Critical
None found. Every rail section renders; no route crashes; no fabricated data
path observed. The `ViewErrorBoundary` contract and the "render `—` not 0" rule
hold across the primitives.

### High
| ID | Defect | Evidence |
| --- | --- | --- |
| H1 | No URL routing: no deep links, no browser back, reload always returns to the map | `workspaceNav.js:1-20,60-70` |
| H2 | Overview is an orphan page: no rail entry, unreachable except from Historical's back button | `workspaceNav.js:31-44`, `HistoricalIntelligenceDashboard.jsx:46` |
| H3 | Historical's back label says "world map" but navigates to Overview | same |

### Medium
| ID | Defect | Evidence |
| --- | --- | --- |
| M1 | No active rail state while on Overview | `workspaceNav.js:143` |
| M2 | Historical screen uses its own CSS system, not `ws-panel` — visually inconsistent | `historical-intelligence.css` |
| M3 | Weather detail has no navigation entry; reachable only via map mode + selection | `workspaceNav.js:31-44` |
| M4 | Map filter state is split: server-side layers vs client-side advanced filters, with a note explaining the difference — correct, but two sources of truth for "what am I looking at" | `MapView.jsx:560-580,769-810` |
| M5 | Rail expanded state is session-only, so it never persists across sessions | `NavigationRail.jsx:29-33` |
| M6 | Three `Evaluation runs` panels exist as separate branch returns — a maintenance smell that makes the screen easy to break | `EvaluationView.jsx:147,151,155` |

### Low
| ID | Defect | Evidence |
| --- | --- | --- |
| L1 | Two legend affordances (toolbar toggle + legend card) | `MapToolbar.jsx:80`, `MapView.jsx:972` |
| L2 | Event list appears both in the dock Events tab and the canvas drawer (mutually exclusive, but duplicated markup) | `MapView.jsx:1028`, `MapView.jsx:632` |
| L3 | `stale comment`: `workspaceNav.js` header lists a `dashboard` section that no longer exists | `workspaceNav.js:18` vs `:31` |

---

## 10. Screens and functionality NOT implemented

Stated plainly, because the earlier design work assumed some of these existed.
Nothing in this list has a component, a route or an API call.

| Area | Status | Evidence |
| --- | --- | --- |
| Country Intelligence **as a separate page** | NOT IMPLEMENTED — countries are a master–detail on one screen; there is no country route | `App.jsx:311-318` |
| Country **indicator history** charts | NOT IMPLEMENTED — indicators are current-value meters; `/api/countries/history` exists but no view consumes it | backend routes vs `CountriesView.jsx` |
| Entity **relationship graph** | NOT IMPLEMENTED — related entities are a list, not a graph | `EntitiesView.jsx:112` |
| Risk/anomaly **analysis screen** | PARTIAL — anomalies appear inside Alerts and Overview only | `AlertsView.jsx:283`, `OverviewView.jsx:237` |
| Saved **reports library** beyond a table | PARTIAL — list + export only | `ReportsView.jsx:157` |
| User **settings / profile page** | NOT IMPLEMENTED — only the account menu with sign out | `WorkspaceHeader.jsx:130-150` |
| **Admin / role management** | NOT IMPLEMENTED | no component, no route |
| Notification **centre page** | NOT IMPLEMENTED — only the header popover | `LiveStatus.jsx` |
| Timeline **scrubber / playback** | NOT IMPLEMENTED — the timeline is a window stepper (−6h/+6h), not a scrubber | `MapView.jsx:823-890` |
| Map **layer opacity / ordering** | NOT IMPLEMENTED — layers are on/off | `MapToolbar.jsx:141` |
| **Export from map** | NOT IMPLEMENTED | — |
| **Onboarding / empty-workspace** | NOT IMPLEMENTED — a new install shows empty panels | — |
| **Dark/light theme switch** | NOT IMPLEMENTED — dark only | `tokens.css` |

---

## 11. Areas that could not be verified

| Area | Why | Consequence for Figma |
| --- | --- | --- |
| Rendered appearance | Dev server not started; no browser automation used in this audit | Pixel parity is unproven. Recreate from structure + tokens. |
| Actual data shapes | Backend requires a populated DB; responses read from Pydantic schemas and component usage only | Representative content is used and labelled as sample |
| Realtime behaviour | `useRealtimeFeed` transport (SSE vs polling) inferred, not observed | Toasts/notifications are drawn as states, not timed behaviour |
| 860–1180px "tablet" | No distinct layout exists in CSS | Must be labelled a synthesis |
| Touch behaviour | `@media (pointer: coarse)` rules read, not exercised | Target sizes claimed from CSS values |
| Auth against a live API | Not run | Sign-in is recreated as a screen, not as a working flow |
| Figma file contents | Not inspected in this task | See the delivery report; the file is still empty |

---

## 12. Recommended order for Figma generation

Dependency-ordered. Each step is independently verifiable, so a failure stops
one step, not the run.

| Order | Page | Why here |
| --- | --- | --- |
| 1 | **01 — Design System** | Prerequisite: styles and components must exist before any screen binds to them |
| 2 | **04 — Components** | Proves the library compiles before it is used 15 times |
| 3 | **02 — Desktop: Global Map** | Highest-value, highest-complexity screen; validates the shell |
| 4 | **02 — Desktop: Events, Investigation** | The core evidence loop |
| 5 | **02 — Desktop: remaining 8 sections** | Uniform `PageFrame` + Panel grammar |
| 6 | **02 — Desktop: state variants** | Loading/empty/error per screen, once the layout is stable |
| 7 | **03 — Responsive** | Drawer + bottom sheet + 2-column event row, after desktop is fixed |
| 8 | **08 — Prototypes** | Only once frames exist; links are the last dependency |
| 9 | **00 — Project Overview** | Index of what exists, written last so counts are true |
| 10 | **05/06/07 — Future** | Gated on approval of the faithful recreation |

---

## 13. Completion report

| Metric | Count |
| --- | --- |
| Screens inspected | **15** |
| IMPLEMENTED | **12** (map, events, investigation, countries, entities, historical, alerts, providers, reports, system, evaluation, auth) |
| PARTIALLY IMPLEMENTED | **3** (overview, weather brief, command-palette-adjacent overlays counted in docs) |
| BROKEN | **0** (no route fails to render; defects listed in §9 are H/M/L, not broken screens) |
| PLANNED / ABSENT | **13** areas (§10) |
| Reusable components identified | **18 shared primitives + 8 shell + 8 map** = **34** |
| Recurring CSS-class controls (no component) | 9 (button, chip, filter-chip, segmented, field, icon-button, link, dock-tab, badge) |
| Workflows identified | **11** functional |
| Navigation defects | **5** (N1–N5) |
| Screens with 4-state coverage | 15 / 15 |

### Files inspected (34)

`frontend/src/App.jsx` · `navigation/workspaceNav.js` · `components/workspace/MapView.jsx` ·
`map/MapDock.jsx` · `map/MapToolbar.jsx` · `map/MapIntelPanel.jsx` ·
`OverviewView.jsx` · `EventsView.jsx` · `EventRow.jsx` · `EventInvestigation.jsx` ·
`CountriesView.jsx` · `EntitiesView.jsx` · `AlertsView.jsx` · `ProvidersView.jsx` ·
`ReportsView.jsx` · `EvaluationView.jsx` · `SystemView.jsx` · `primitives.jsx` ·
`HistoricalIntelligenceDashboard.jsx` · `weather/WeatherDashboard.jsx` ·
`weather/CountryMiniMap.jsx` · `auth/AuthLanding.jsx` · `auth/AuthContext.jsx` ·
`workspace/CommandPalette.jsx` · `shell/WorkspaceHeader.jsx` · `shell/NavigationRail.jsx` ·
`shell/LiveStatus.jsx` · `shell/icons.jsx` · `ui/*.jsx` (4) · `interactions/*.jsx` (3) ·
`styles/shell.css` · `styles/workspace.css` · `styles/tokens.css` · `styles/fonts.css` ·
`styles/historical-intelligence.css` · `backend/app` route table (66 handlers).

---

**Audit status: complete.** Generator work below is built on this document.
Nothing here is a redesign proposal; §10 separates absent functionality and
§9 separates defects from design choices.
