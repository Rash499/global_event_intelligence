# SCREEN_DESIGN_SPECIFICATIONS.md

**Every current application screen**, specified against the code on `origin/master` @ `3eecf80`.

Format per screen: purpose · tasks · layout · component hierarchy · content hierarchy ·
interaction · responsive · states · accessibility. Where a screen is unchanged from what ships,
the spec describes the shipped design — it is not a proposal. Proposals are marked.

The GEOINT workspace has its own document (`GEOINT_DESIGN_SPECIFICATION.md`).

---

## 0. Shared shell (applies to every screen below)

- `<header>` 52px: brand, global search, feed status, alerts, command palette, account.
- `<nav>` rail: 12 sections, 3 groups, 68px collapsed / 218px expanded.
- `<main id="main-content" tabIndex="-1">` supplied by `PageFrame` on every non-map route.
- `<footer>`: data freshness + sample-data notice. **Hidden on the map route.**
- Skip link is the first focusable element on every page.

Shared primitives used across screens: `Panel`, `Stat`, `Badge`, `Empty`, `ErrorState`,
`Loading`, `SourceNote`, `UpdatedAt`, `HBars`, `Skeleton`.

---

## 1. Global Map — `map`

See `GEOINT_DESIGN_SPECIFICATION.md`. Summary: full-bleed canvas at 75% width, docked
`MapDock`, 10 states, map-first. **Do not shrink the map.**

---

## 2. Overview — `overview`

| | |
| --- | --- |
| **Purpose** | A supporting intelligence summary — the live picture in panels, explicitly *not* a second map. |
| **Tasks** | Scan posture; jump to Situations; jump to Cases; see latest signals. |
| **Layout** | `PageFrame` → view head → stat row → panel grid (2–3 col, collapses to 1). |
| **Hierarchy** | H1 "Overview" → KPI tiles → situation panel (with "Open situations") → case panel (with "Open cases") → fresh-signal list. |
| **Interaction** | Buttons navigate to `situations` / `cases`; rows open events. |
| **Responsive** | Panel grid → 1 col at ≤900. |
| **States** | Loading skeletons per panel; empty per panel; error per panel with retry. |
| **A11y** | Each panel is a landmark section with a heading. |
| **Issue** | F-02 — this page is the *only* entry to two workspaces. |

---

## 3. Analytics Overview — `analytics`

| | |
| --- | --- |
| **Purpose** | Period-scoped aggregate analysis with an equal-length baseline window. |
| **Tasks** | Choose 24H/7D/30D; read KPIs; read trend; read facets; drill into records. |
| **Layout** | `AnalyseTabs` strip → view head with period segmented control → KPI row → trend chart with dashed baseline overlay → facet columns (`HBars`) → caveat line. |
| **Hierarchy** | Period selector is the primary control and must be adjacent to every figure it scopes. |
| **Interaction** | Period change refetches all figures. Change chips compare to the previous window. Missing baseline shows `—`, never `0`. |
| **Responsive** | KPI row 4→2→1; trend chart keeps a 16:9 minimum; facets stack. |
| **States** | Loading skeleton per figure; error per figure with retry; empty when a window has no reports. |
| **A11y** | Chart has a table-equivalent or text summary of its series. Period control is a labelled radio group, not an unlabelled button row. |
| **Copy rule** | The page must keep its caveat: reporting volume is coverage, not incident frequency. Removing it would make the page misleading. |

---

## 4. Events — `events`

| | |
| --- | --- |
| **Purpose** | Paginated search/queue over stored events. |
| **Tasks** | Filter, scan, sort, page, open. |
| **Layout** | `PageFrame` → filter panel (compact grid) → results list → pagination row. |
| **Hierarchy** | Filters first (persistent), then result count, then rows, then paging. |
| **Density** | Rows `min-height: 34px`; list `max-height: min(58vh, 620px)` and scrolls internally. |
| **Interaction** | Filter chips reflect every active filter with a clear affordance. Cursor-based `goToNextPage`; page counter. |
| **Responsive** | Filter grid 3→2→1; at <600 the row becomes a stacked card. |
| **States** | Loading skeleton rows; empty "No events match"; error with retry. |
| **A11y** | Rows focusable; sort state exposed via `aria-sort` where sortable. |
| **Issue** | F-05 — 9px filter labels break the 10.5px floor. |

---

## 5. Alerts — `alerts`

| | |
| --- | --- |
| **Purpose** | Alert centre: status-filtered list plus rule management. |
| **Tasks** | Filter by status; read an alert; open its event; manage rules. |
| **Layout** | View head with segmented status filter + counts in eyebrow → list → rule panel. |
| **Hierarchy** | Status filter and its counts are the spine of the page. |
| **Interaction** | Segmented control (`aria-pressed`) refetches per status. |
| **States** | Per-status empty copy explains *why* alerts appear ("Alerts appear when a stored event matches an enabled rule"). |
| **A11y** | **F-06** — status is currently carried by `tone-*` colour classes; the text status badge must appear in every row. |

---

## 6. Countries — `countries`

| | |
| --- | --- |
| **Purpose** | Country instability indicator over collected reporting, with source coverage shown alongside; drill to a country's breakdown. |
| **Tasks** | Compare countries; open a breakdown; open related events. |
| **Layout** | `AnalyseTabs` → view head (H1 "Country indicators" + the descriptive-not-forecast caption) → comparison table → selected-country breakdown panel. |
| **Hierarchy** | The table caption states the click outcome — this is the fix for the earlier ambiguity and must be kept. |
| **Interaction** | Row click or explicit `ws-link` opens the breakdown; empty state says "Pick a country from the table". |
| **States** | Loading, error (`Country indicators unavailable` + retry), empty ("Select a country"). |
| **Copy rule** | "Descriptive only; not a forecast" must remain adjacent to the indicator. |

---

## 7. Entities — `entities`

| | |
| --- | --- |
| **Purpose** | Who is involved: entity list, involvement detail, graph exploration, claims. |
| **Layout** | `AnalyseTabs` → filter/search → entity table → detail panel; `GraphExplorePanel` for the relationship view; `ClaimsPanel` for attributed claims. |
| **Interaction** | Select an entity to load involvement; graph nodes are selectable. |
| **States** | Loading / empty / error per panel. |
| **Note** | Densest surface in the product; do not add chrome to it. |

---

## 8. Historical Intelligence — `historical`

| | |
| --- | --- |
| **Purpose** | Record-level search across history with facets and a timeline. |
| **Layout** | `AnalyseTabs` → H1 "Historical Event Explorer" (23px token) → facet rail → result list → timeline. |
| **Density** | Body 12–13px; facet labels 0.78–0.85rem. The earlier oversized-type problem is resolved. |
| **Interaction** | Facets filter; date range via custom range fields; chips show active scope. |
| **Responsive** | Facet rail collapses to a drawer below 900. |
| **States** | Loading, empty ("no records in scope"), error with retry. |
| **Issue** | F-12 — `.hx-*` sizes use rem rather than tokens. |

---

## 9. Event Investigation — `event`

| | |
| --- | --- |
| **Purpose** | Single-event evidence view. |
| **Tasks** | Understand what/where/when/how severe; see sources; see claims and confidence; see evolution; move to related events or the country. |
| **Layout** | `PageFrame` → header (title, severity badge, time, location) → claims panel → confidence explanation → sources → location map → related/evolution. |
| **Hierarchy** | Severity and the core facts above the fold; provenance (claims, sources) immediately after; analysis (confidence) clearly separated. |
| **Interaction** | `onBack`, `onSelectEvent` (related), `onOpenCountry`. |
| **States** | Loading skeleton; "event not found" error; per-panel empty for claims/sources. |
| **A11y** | Severity always prints its band name. |
| **Issue** | F-03 — no in-app trail back to the originating list. |

---

## 10. Reports — `reports`

| | |
| --- | --- |
| **Purpose** | Generated intelligence reports + export. Read-only generation from stored events. |
| **Layout** | View head → generator panel (scope + window + generate) → export links → saved reports. |
| **States** | Empty ("no reports yet"), error with retry. |
| **Rule** | No report *authoring* control exists; do not design one without product approval. |

---

## 11. Providers — `providers`

| | |
| --- | --- |
| **Purpose** | Provider health and collection runs. |
| **Layout** | View head → provider grid (status, last run, consecutive failures) → runs table. |
| **States** | Empty when no providers configured; error with retry. |
| **Rule** | Configuration is server-side. The screen reports; it does not create or disable. |

---

## 12. System — `system`

| | |
| --- | --- |
| **Purpose** | System status, configuration, database/data quality. |
| **Layout** | Stat row (availability, sources, DB size, retention) → databases & migrations → AI providers → retention/schedule. |
| **States** | Error per block with retry; degraded states shown as `--state-warn`. |
| **Rule** | No restart or mutation control exists. |

---

## 13. Evaluation — `evaluation`

| | |
| --- | --- |
| **Purpose** | Classification, deduplication and scoring evaluation against golden data. |
| **Layout** | View head → golden-dataset summary → evaluation run history → classification-by-category table. |
| **States** | Empty before first run; error with retry. |
| **Rule** | No re-run control is implemented; the design does not imply one. |

---

## 14. Situations — `situations`

| | |
| --- | --- |
| **Purpose** | A situation links **distinct** events developing together without merging them; every figure is recomputed from members and carries its reason; analyst corrections are audited. |
| **Tasks** | Browse by status; open a situation; read members and reasoning; change status; merge; split; add a note. |
| **Layout** | View head with status filter (six statuses) → situation list → detail panel with member events, reasoning, and the correction actions. |
| **Hierarchy** | Status vocabulary is the spine: emerging / developing / escalating / stabilizing / monitoring / resolved. |
| **Interaction** | Status change, merge, split and note are **existing mutations** and must appear with confirmation affordances. |
| **States** | Loading, empty per status, error. |
| **A11y** | Status is text, never hue alone. Merge/split are destructive and need clear labels. |
| **Issue** | F-02 — no rail entry. |

---

## 15. Cases — `cases`

| | |
| --- | --- |
| **Purpose** | An analyst-owned workspace referencing events, situations, entities and claims **by id — never copies** — so it always shows current intelligence. Private to its owner (404 for others). |
| **Tasks** | Create a case; rename; add an item (event / situation / entity / claim); remove an item; delete a case. |
| **Layout** | View head + "new case" form → case list → selected case with its item list. |
| **Interaction** | Full CRUD is implemented. Destructive actions (remove item, delete case) need confirmation. |
| **States** | Empty ("no cases yet"), error, per-action error banner (`actionError`). |
| **A11y** | Ownership privacy should be stated, not implied. |
| **Issue** | F-02 — no rail entry. |

---

## 16. Country detail — `country`

`CountriesView` with `initialSelection={{ country, name }}`. Same spec as §6 plus: it opens
scrolled to the breakdown, and `onBack` returns. Hash `#/country/JP?name=Japan`.

---

## 17. Weather brief — `weather-detail`

| | |
| --- | --- |
| **Purpose** | A single weather brief with a country mini-map and a scrollable brief list. |
| **Layout** | `<main class="app-page weather-brief-page">` → `WeatherDashboard` (brief, mini-map, list) → `onBack`, `onSelect`. |
| **States** | Empty when no weather points; loading. |
| **Issue** | F-09 — no hash of its own; `#/map?mode=weather` loses the specific brief. |

---

## 18. Auth — `AuthLanding`

| | |
| --- | --- |
| **Purpose** | Sign in / register. |
| **Tasks** | Authenticate; recover from validation errors. |
| **Layout** | Centred card on the canvas surface (rebuilt on the workspace design system). |
| **States** | Inline validation errors, including whitespace-only input (has tests); submit loading. |
| **Responsive** | Fits 390×844 without horizontal scroll (tested). |
| **A11y** | Labels are programmatic, errors are announced, focus moves to the first invalid field. |

---

## 19. Coverage statement

Specified: **18 screens** (17 routes + auth).
Not specified: none that exist.

What is *not* claimed: no screen here was observed in a browser during this pass. All
statements derive from JSX and CSS. States are specified from the code paths that produce
them, not from screenshots.
