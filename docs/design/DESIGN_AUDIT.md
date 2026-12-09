# DESIGN_AUDIT.md

**Global Event Intelligence — full application design audit**
Date: 2026-11-30 · Branch: `arena/8a7ae3d4-global-event-intelligence`
Base verified against: `origin/master` @ `3eecf80`
Scope of this document: findings only. Recommendations link to the specification documents.

---

## 0. Method and a correction to earlier audits

This audit was produced by reading the **current** source on `origin/master`. An earlier pass
in this same workspace audited a stale local checkout (`cf8b540`, fifty PRs behind) and
therefore reported a product that no longer exists. Those claims are corrected here and
should be treated as withdrawn:

| Earlier claim | Status now |
| --- | --- |
| "14 routes" | **Wrong.** There are 17 — `analytics`, `situations`, `cases` were added. |
| "No URL routing, no browser history" | **Wrong.** A `#/…` hash router with back/forward restore exists (`workspaceNav.js:164-200`). |
| "No analytics workspace; brief §3.3.A cannot be satisfied" | **Wrong.** `AnalyticsOverviewView` exists, is rail-reachable, and is period-scoped. |
| "Unassessed severity fails WCAG 3:1" | **Overstated.** It passes on canvas/panel/raised (3.47 / 3.25 / 3.01) and fails **only on `overlay`** at 2.69:1. |
| "Map legend hardcodes drifted hexes" | **Fixed.** `palette.jsx` now exists as the single JS source, with `palette.test.jsx` failing the build on drift. |

Nothing in this document is repeated from the earlier pass without re-verification.

**What was inspected:** `App.jsx` (render switch, lazy imports, shell assembly),
`navigation/workspaceNav.js` (sections, reducer, hash router), all 22 view components,
`styles/` (17 stylesheets incl. `workspace/` split), `services/palette.jsx`, `format.jsx`,
`api.jsx`, `docs/features/*`, `docs/architecture/*`, `docs/qa/*`, plus the Figma source under
`docs/design/src/`.

**What could not be inspected:** the Figma file itself (`tmnFkmakdm4lkVvbLguWpb` — read-only
connector, one empty page), and no running browser was available, so no screen was observed
live. Every layout statement below is derived from CSS and JSX, and is labelled as such.

---

## 1. Application structure as built

### 1.1 Routes — 17

| Route | View | Rail | Reached by |
| --- | --- | --- | --- |
| `map` | `MapView` | Global Map (Monitor) | rail, **default page** |
| `overview` | `OverviewView` | Overview (Monitor) | rail |
| `analytics` | `AnalyticsOverviewView` | Analytics Overview (Analyse) | rail + Analyse tab |
| `events` | `EventsView` | Events (Monitor) | rail |
| `alerts` | `AlertsView` | Alerts (Monitor) | rail |
| `countries` | `CountriesView` | Countries (Analyse) | rail + Analyse tab |
| `entities` | `EntitiesView` | Entities (Analyse) | rail + Analyse tab |
| `historical` | `HistoricalIntelligenceDashboard` | Historical Intelligence (Analyse) | rail + Analyse tab |
| `reports` | `ReportsView` | Reports (Operate) | rail |
| `providers` | `ProvidersView` | Providers (Operate) | rail |
| `system` | `SystemView` | System (Operate) | rail |
| `evaluation` | `EvaluationView` | Evaluation (Operate) | rail |
| `situations` | `SituationsView` | **none** | Overview → "Open situations" |
| `cases` | `CasesView` | **none** | Overview → "Open cases" |
| `event` | `EventInvestigation` | — | select an event (map/events/countries) |
| `country` | `CountriesView` + `initialSelection` | — | select a country on the map |
| `weather-detail` | `WeatherDashboard` | — | map in weather mode → open a brief |

### 1.2 The rail is capped, and that is a design constraint

`workspaceNav.test.js:32` asserts `workspaceSections.length <= 12`. There are exactly 12.
Two routable pages (`situations`, `cases`) therefore have **no rail entry** and are reachable
only from buttons on Overview. This is the single most consequential IA fact in the product:
a 17-route application navigated by a 12-item rail plus one tab strip plus two link-only
pages.

The Analyse group solves its own gap with `AnalyseTabs` — a four-tab strip repeated on all
four Analyse pages, deliberately marked up as `<nav>` + `aria-current="page"`, *not* a
tablist.

### 1.3 Shell

- Header 52px · rail 68px collapsed / 218px expanded (232px at ≤1180) · footer on every route except the map.
- `PageFrame` gives all non-map routes one `<main id="main-content" tabIndex="-1">` landmark. The map route bypasses it deliberately — full-bleed canvas.
- Hash routes: `#/countries`, `#/analytics`, `#/event/123`, `#/country/JP?name=Japan`.
  `weather-detail` serialises to `#/map?mode=weather` and has no hash of its own.

### 1.4 GEOINT layout

`.ws-map-grid` = `minmax(0,1fr) minmax(300px,332px)`, gap 8. At 1440 with the 68px rail the
map takes **≈1016px (75%)** and the dock **≈332px (24%)**. Canvas height
`clamp(560px, 100dvh - 132px, 1040px)`.

---

## 2. Page-by-page assessment

Legend: **Live** = built and routable · **Affordance** = how a user discovers it.

### 2.1 Global Map — `map`

- **Purpose:** primary GEOINT workspace; the product's home.
- **Verdict: strong.** The map occupies three-quarters of the width and the full viewport height, with a docked intelligence panel rather than a surrounding grid of cards. This is the biggest single improvement over the version described in earlier audits, where the map shared space with oversized panels.
- **Data:** event markers with severity, clusters, a heat layer, weather points, country fills, a timeline, a legend, six toolbar toggles, a filter bar, and a right dock (`MapDock`) with tab panels.
- **Affordance:** excellent — rail item 1 and the default page.
- **Issues:** see §4.

### 2.2 Overview — `overview`

- **Purpose:** supporting intelligence summary; explicitly *not* a second map (the comment at `App.jsx` §overview documents that rendering `MapView` here previously made it a competing dashboard).
- **Verdict: appropriate.** It reads as a summary, and it is the only entry point to `situations` and `cases`.
- **Issue P1:** that entry point is a button labelled "Open situations" inside a panel. Two whole workspaces are one button deep and absent from the rail.

### 2.3 Analytics Overview — `analytics`

- **Purpose:** period-scoped aggregates (24H / 7D / 30D) with a previous-equal-window baseline; change chips show "—" where no baseline exists rather than a false zero.
- **Verdict: well-conceived.** The page states its own limitation in copy — reporting volume is coverage, not incident frequency.
- **Issues:** it carries both a rail highlight *and* an Analyse tab, so two independent "you are here" indicators must agree. They do, but the redundancy is design debt.

### 2.4 Events — `events`

- **Purpose:** paginated event queue.
- **Verdict: dense and honest.** Cursor pagination with `goToNextPage`, a page counter, filtered counts.
- **Density:** filter labels at 9px, rows at `min-height 34px`, list `max-height min(58vh, 620px)`.
- **Issue P2:** 9px filter labels sit below the 10.5px floor used everywhere else. It is the one place the type scale is broken.

### 2.5 Alerts — `alerts`

- **Purpose:** alert centre — status-filtered list plus rule management.
- **Verdict: clear.** Segmented status filter (`new`/`acknowledged`/`resolved`/`dismissed`) with counts in the eyebrow, empty state that explains *why* an alert would appear.
- **Issue P2:** status is communicated by tone classes (`tone-${alert.status}`) — hue alone. A text status badge exists but the row tone reinforces by colour only.

### 2.6 Countries — `countries`

- **Purpose:** country instability indicator with transparent source coverage; drill into a country's indicator breakdown.
- **Verdict: substantially improved.** The table caption says "Click a country to open its indicator breakdown" and there is an explicit `ws-link` per row plus a "Select a country" empty state. The earlier "unclear where an indicator click leads" problem is addressed in the current build.
- **Note:** the page states the indicator is descriptive, not a forecast. Good.

### 2.7 Entities — `entities`

- **Purpose:** entity involvement, with graph exploration (`GraphExplorePanel`) and claims.
- **Verdict: adequate.** Uses the Analyse tab strip; the graph panel is the densest surface in the product.

### 2.8 Historical Intelligence — `historical`

- **Purpose:** record-level search across history with facets and a timeline.
- **Verdict: fixed.** The oversized-type problem is gone: the title uses `var(--type-h1-size)` (23px), body text runs 0.82–0.88rem with a 12–13px equivalent, and facets are compact. This was a named concern in the brief and **it no longer holds**.

### 2.9 Event Investigation — `event`

- **Purpose:** single-event evidence view — claims, confidence explanation, sources, location, evolution.
- **Verdict: the richest detail surface.** `ConfidenceExplanation` and `ClaimsPanel` distinguish reported from derived, which is exactly what an intelligence product must do.
- **Issue P2:** it is reached by selecting a marker or row and has no breadcrumb back to the originating list; the hash gives `#/event/123` and browser-back works, but in-app there is only `onBack`.

### 2.10 Reports · Providers · System · Evaluation — `operate`

- **Verdict: consistent, read-mostly.** All four follow the same Panel/Stat/Empty/ErrorState
  grammar. None offers a mutating control, which matches their backend.

### 2.11 Situations · Cases — link-only

- **Purpose:** Situation Intelligence (distinct events developing together, with audited analyst corrections: status, merge, split, notes) and Investigation Cases (analyst-owned references to events/situations/entities/claims, private to owner).
- **Verdict: these are the most significant *new* capability since the last audit** and the least discoverable surface in the product.

### 2.12 Detail routes

`country` (CountriesView with `initialSelection`), `weather-detail` (WeatherDashboard + CountryMiniMap). Both keep the rail and header.

### 2.13 Auth

`AuthLanding` with tests for whitespace errors and mobile layouts; a legitimate screen but outside the workspace shell.

---

## 3. Strengths

1. **Map-first is real, not aspirational.** 75% of width, full viewport height, docked panel.
2. **One palette module with a failing test.** `palette.test.jsx` reads `tokens.css` and fails on drift. This is stronger than documentation.
3. **Tokens are generated from design source.** `docs/design/emit-tokens.js` writes `frontend/src/styles/tokens.css` from `docs/design/src/theme.js`; the app declares "do not edit by hand".
4. **Honest empty and error states.** `Empty`, `ErrorState`, `Loading`, `SourceNote`, `UpdatedAt` exist as shared primitives and are used in every workspace.
5. **Severity is never colour-alone** in the badge — the band name is printed.
6. **The product states its own limits in copy** (coverage ≠ frequency; descriptive ≠ forecast).
7. **Accessibility scaffolding is real:** skip link, `#main-content` focus target, `aria-current` on nav, `role="tablist"` with roving keys in `MapDock`, `aria-expanded` on the dock collapse, reduced-motion media queries present in `geoint-layout.css`.

---

## 4. Findings

Priority: **P0** blocks a workflow · **P1** major usability/IA · **P2** noticeable polish ·
**P3** minor. "Kind" separates improving what exists from proposing something new.

| ID | P | Screen / component | Finding | Evidence | User impact | Recommendation | Kind |
| --- | --- | --- | --- | --- | --- | --- | --- |
| F-01 | **P0** | Design deliverable `00b` | The Figma page asserted the app has **no analytics route** and drew no Analytics screen. Both false. | `docs/design/src/screens/shellNav.js` §5 pre-fix | The design contradicted the product and told a reader a shipped feature does not exist | Corrected this pass: 17 routes, Analytics row added, tab strip documented | Correction |
| F-02 | **P1** | `situations`, `cases` | Two full workspaces are absent from the rail; reachable only via an Overview button. | `workspaceNav.js` (12 sections, no entries); `OverviewView.jsx:383,498` | Users will not find Situation Intelligence or Cases | Either promote to rail (needs the cap raised) or add a persistent entry point. **Open decision D-1** | Improvement |
| F-03 | **P1** | Event Investigation | No in-app breadcrumb; only `onBack`. Deep links skip the origin list. | `App.jsx:372-382` | Losing place after a country→event hop | Trail in the view head (see `INFORMATION_ARCHITECTURE.md` §5) | Improvement |
| F-04 | **P1** | Analytics vs Analyse tabs | The active Analyse page is indicated twice (rail + tab strip). | `AnalyseTabs.jsx`, `workspaceSections` | Duplicate "you are here" signals can disagree if one is missed | Keep the tab strip (it carries purpose text); let the rail show the group, not the page | Improvement |
| F-05 | **P2** | Events filters | 9px labels, below the 10.5px floor. | `events-dashboard.css:12` | Readability for the densest queue in the product | Raise to 10.5px; recover space from row padding, not label size | Improvement |
| F-06 | **P2** | Alerts rows | Row tone class communicates status by colour. | `AlertsView.jsx:171` `tone-${alert.status}` | Colour-blind users lose status at a glance | Add the existing status badge text to every row | Improvement |
| F-07 | **P2** | `sevUnassessed` | `#54697C` is 2.69:1 on `overlay` — below 3:1. Passes on canvas/panel/raised. | measured; `palette.jsx:39`, `tokens.css:97` | Unreadable where an unassessed chip sits on an overlay surface | Move to `#6A8199` (4.59:1 on panel) — already the value in the design source, drifted in tokens | Improvement |
| F-08 | **P2** | `workspaceNav.js:21` | Comment still advertises a `dashboard` section that no route renders. | file line 21 vs `App.jsx` switch | Misleads the next engineer and any audit | Delete the comment line | Code handoff |
| F-09 | **P2** | `weather-detail` | Has no hash of its own; serialises to `#/map?mode=weather`. | `workspaceNav.js` `navStateToHash` | A shared weather brief link does not reopen the brief | Acceptable if intentional; otherwise give it `#/weather/:id`. **Open decision D-2** | Open decision |
| F-10 | **P2** | Responsive coverage | Only the shell and map have defined sub-1440 behaviour with real breakpoints; the remaining workspaces rely on generic `max-width` rules. | `geoint-layout.css` has 1180/900/480; other sheets use ad-hoc 600/700/760/900 | Uneven behaviour below 1180 | Follow `RESPONSIVE_DESIGN_GUIDELINES.md` §3 module matrix | Improvement |
| F-11 | **P3** | Breakpoint sprawl | Ten distinct `max-width` values across stylesheets (480/560/600/700/760/768/780/860/900/980/1100/1180). | grep of `styles/**` | Inconsistent collapse points | Consolidate to the documented five (1400/1180/900/600/480) | Improvement |
| F-12 | **P3** | Historical `.hx-*` rem sizes | Mixes `rem` (0.85/0.88) with token px. | `historical-intelligence.css` | Token changes will not reach these | Bind to `--type-*` | Improvement |

**P0: 1 · P1: 3 · P2: 6 · P3: 2.**

---

## 5. Usability issues named in the brief — current status

The brief asks that five previously reported issues be re-verified rather than assumed.

| Named concern | Status on current `master` | Evidence |
| --- | --- | --- |
| Map occupies insufficient screen space | **Resolved.** Map is 75% of workspace width at 1440 and full height. | `geoint-layout.css:16`, `:21` |
| Map scrolling / overflow | **Resolved.** Grid is `minmax(0,1fr)` with `height: clamp(560px, 100dvh - 132px, 1040px)`; the dock scrolls internally (`max-height: calc(100dvh - 76px)`), the page does not. | same file |
| Event Queue components not fitting the viewport | **Resolved.** List caps at `min(58vh, 620px)` and paginates. | `events-dashboard.css:120-123` |
| Event Queue pagination / density | **Partly resolved.** Pagination exists (cursor-based, page counter). Density is now over-tight rather than over-loose — see F-05. | `EventsView.jsx:196-209` |
| Historical oversized typography | **Resolved.** Title at 23px via token, body 12–13px, compact facets. | `historical-intelligence.css:8` |
| Country indicator click → unclear detail | **Resolved.** Caption states the outcome, link is explicit, empty state instructs. | `CountriesView.jsx:253,331` |

This matters: five of the six named problems were fixed by the application team. A design brief
that repeated them would now be designing against a product that no longer exists.

---

## 6. Design inconsistencies

1. **Two type floors.** 10.5px is the documented floor; Events filters ship 9px (F-05).
2. **Two "current page" signals.** Rail active state and `aria-current` tab (F-04).
3. **Three navigation mechanisms** for one product: rail, Analyse tab strip, Overview buttons.
4. **Breakpoint sprawl** (F-11).
5. **Historical stylesheet escapes the token scale** (F-12).
6. **The design source and the app disagree on `sevUnassessed`** — `theme.js` says `#6A8199`, `tokens.css` ships `#54697C` (F-07). The generator would fix it; nobody has re-run it.

---

## 7. Accessibility observations

Verified by measurement:

- 65 token pairs measured; all severity/status text pairs clear 3:1 on canvas, panel and raised. The one exception is unassessed on overlay (2.69:1, F-07).
- `prefers-reduced-motion` blocks exist in `geoint-layout.css`.
- Focus is visible and tokenised (`--c-focus: #42C9FF`), and `01c` documents it.

Not verified: no axe run, no keyboard walkthrough, no screen-reader test — no browser was
available. These remain **unverified**, not "passed".

Structural concerns:

- `MapDock` has a correct `role="tablist"` contract; `AnalyseTabs` deliberately does not, and is correctly a `<nav>`.
- Status is colour-only in Alerts rows (F-06).

---

## 8. Priority recommendations

1. **Fix the design's factual errors first** (F-01) — done in this pass. A design that denies a shipped page is worse than no design.
2. **Resolve the discoverability of `situations` and `cases`** (F-02). This is the highest-value IA decision available and needs a product call (D-1).
3. **Add a breadcrumb trail** (F-03) — small, self-contained, removes a real navigation dead end.
4. **Correct `sevUnassessed` in tokens** (F-07) — a one-line change with a measured justification.
5. **Raise Events filter labels to the floor** (F-05).
6. **Then** responsive module work (F-10), and only then polish (F-11, F-12).

The order is deliberate: factual accuracy, then discoverability, then measured defects, then
breadth.
