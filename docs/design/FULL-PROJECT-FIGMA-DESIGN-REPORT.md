# FULL-PROJECT FIGMA DESIGN REPORT

**Project:** Global Event Intelligence
**Date:** 2026-11-30
**Branch:** `arena/8a7ae3d4-global-event-intelligence` — commit `de59f52` at the time of inspection,
plus this phase's work
**Scope:** `docs/design/` only. No application file was modified.
**Authoritative figures:** `docs/design/design-stats.json`, written by the build, enforced by
`scripts/check-docs.mjs`.

---

## 0. The one section to read first

**The Figma file was not imported and no Figma screenshot exists in this report.**

The Figma connector exposes 24 tools, all read-only. There is no endpoint that creates a
page, frame, component or variable, and none that reads node structure. `get_file` on
`tmnFkmakdm4lkVvbLguWpb` returns a single empty page.

Everything below is verified against the **generated plugin and its build output**. That
is a real, reproducible verification — 24 pages execute against a mock Figma API without
error — but it is **not** the same as opening the file. Item 3 of the brief
("complete Figma import and visual verification") is **BLOCKED**, and the only step that
resolves it is you running the plugin.

No claim of Figma verification appears anywhere in this document.

---

## A. Repository inspection

| Item | Value |
| --- | --- |
| Branch inspected | `arena/8a7ae3d4-global-event-intelligence` |
| Head commit | `de59f52` |
| Base | `cf8b540` on `master` |
| Frontend | React 19 + Vite, hand-written CSS (17 stylesheets) |
| Backend | FastAPI + SQLite, `backend/app/api/intelligence.py` |
| Navigation | Hand-written reducer, **no URL routing** (`frontend/src/navigation/workspaceNav.js`) |

### Routes discovered — 14

Read from the render switch in `frontend/src/App.jsx`, not from documentation.

| `screen` | React view | Group | Rail label | Kind |
| --- | --- | --- | --- | --- |
| `map` | `MapView` | Monitor | Global Map | workspace |
| `events` | `EventsView` | Monitor | Events | workspace |
| `alerts` | `AlertsView` | Monitor | Alerts | workspace |
| `countries` | `CountriesView` | Analyse | Countries | workspace |
| `entities` | `EntitiesView` | Analyse | Entities | workspace |
| `historical` | `HistoricalIntelligenceDashboard` | Analyse | Historical Intelligence | workspace |
| `reports` | `ReportsView` | Operate | Reports | workspace |
| `providers` | `ProvidersView` | Operate | Providers | workspace |
| `system` | `SystemView` | Operate | System | workspace |
| `evaluation` | `EvaluationView` | Operate | Evaluation | workspace |
| `overview` | `OverviewView` | — | *not a rail item* | renderable, reached via the map dock |
| `event` | `EventInvestigation` | — | — | detail |
| `country` | `CountriesView` (initialSelection) | — | — | detail |
| `weather-detail` | `WeatherDashboard` | — | — | detail |

### Components inspected

`components/workspace/` (15 files) · `components/globe/` · `components/shell/` ·
`components/ui/` · `components/weather/` · `components/auth/` ·
`components/interactions/` · `services/palette.jsx`, `format.jsx`, `api.jsx` ·
`styles/tokens.css` + 16 further stylesheets.

### Documentation reviewed

`README.md`, `docs/design/*` (24 documents), `backend/app/api/intelligence.py` docstring,
`docs/architecture/`, `docs/engineering/`, `docs/features/`.

### Documentation vs implementation — one discrepancy found

`workspaceNav.js:21` documents a `dashboard` section: *"analytics dashboard (existing
feature, kept as-is)"*. **`App.jsx` has no `case "dashboard"`.** The feature described
does not exist — it is a dead comment, not a dead screen.

**Consequence for this design** (see §H): the brief's §3.3.A asks for an "Analytics
Overview" with a reporting-period selector. The application has no analytics workspace.
`OverviewView` renders `/dashboard/overview` and is a summary of the live picture, not a
reporting surface. Drawing a period-selector analytics dashboard would invent a
capability. **Overview is designed as what it is.**

---

## B. Existing application assessment

### Strengths

- **The map is genuinely the workspace.** Not a dashboard widget: a full-bleed canvas
  with a dock, a six-toggle toolbar, a legend and a timeline.
- **Real token infrastructure.** `tokens.css` is generated from `docs/design/src/theme.js`,
  and `palette.test.jsx` fails the build if `palette.jsx` drifts. That is better than most
  products of this size.
- **Honest empty and error states.** `errorState` and `emptyState` exist as real
  primitives and are used.
- **Severity is spelled out**, not carried by hue alone, in the badge and list.

### Weaknesses

| Area | Finding | Evidence |
| --- | --- | --- |
| Colour consistency | The map legend hardcodes six hexes; four drift, and Unassessed fails 3:1 | `MapView.jsx:974` |
| Colour consistency | Weather layer keeps a fifth copy of the ramp | `useWeatherPoints.jsx:5-8` |
| Colour consistency | A stray severity hex in CSS | `country.css:227` |
| Wording | API says `"unknown"`; UI says `"Unassessed"` | `severity.py:99` |
| Navigation | No breadcrumb, no history — event→country→event is one-way | `workspaceNav.js` |
| Navigation | Rail width lives in `sessionStorage`; a reload changes layout silently | `MapView` shell |
| Accessibility | Focus states exist in components but on **no screen** | audit |
| Accessibility | No reduced-motion variant despite a 2.4s pulse and a spinner | audit |
| Documentation | `dashboard` documented but not implemented | `workspaceNav.js:21` |
| Responsive | 6 of 9 modules have no layout below desktop | this phase |
| Visualisation | Charts have no shared contract (title/units/empty/error) | audit |

Full detail: `PHASE-1-FIGMA-AUDIT.md`, `FIGMA_VISUAL_QA_REPORT.md`.

---

## C. Figma implementation

### Existing project reviewed

Attempted and **blocked**: read-only connector, empty file. The design source was reviewed
instead — 24 documents, the build, and 22 prior pages.

### Pages — 24, all present, 0 duplicates

| # | Page | Purpose |
| --- | --- | --- |
| 00b | Application Shell & Navigation | **new** — shell anatomy, 4 widths, 5 nav states, 14 routes, IA tree |
| 00 | Project Overview | index |
| 01 | Design System | 24 paint + 11 text styles, 10 component sets |
| 01b | Foundations | 21 primitives → 26 semantic tokens, spacing, radii, elevation, 2 themes, grids |
| 01c | Focus & Motion | focus on 4 surfaces + over the map, 6 states, 6 reduced-motion equivalents |
| 02b | GEOINT Severity System | 6 bands, one token across 5 surfaces, greyscale proof, measured drift |
| 02 | Current Application Desktop | **13 screens at 1512×982** — every route above |
| 02-states | Current Application States | loading / empty / error in situ |
| 02-geoint-states | GEOINT States | 9 map states incl. fullscreen and timeline |
| 03 | Current Application Responsive | breakpoint behaviour |
| 04 | Current Application Components | 34 specimens |
| 05-future-modules | Proposed Modules | Situations, Cases, Analysis Assistant — **badged PROPOSED** |
| 05/06/07-future-* | placeholders | intentionally empty per the approval gate |
| 06 | Operate & Alerts — States | **new** — 5 workspaces + Alerts, each default + 3 states |
| 07b | Viewport Matrix | 8 sizes, reflowed |
| 07 | Responsive Designs | earlier exploration |
| 08 | Interactive Prototypes | 24 frames, 62 hotspots |
| 09 | Implementation Specs | grid, spacing, semantics, states, type |
| 09-archive-* | 4 archives | superseded, marked historical |

**Frames:** 24 prototype frames plus 13 desktop screens plus 30 state crops.
**Components:** 10 sets, 49 variants.
**Variables and styles:** 24 paint styles, 11 text styles. The three-tier variable model
is documented on `01b`; it is **not yet native `figma.variables`** — see §I.

### Page-structure decision

The brief proposes a fourteen-page structure. This file uses a different one.

Two are new this phase and map directly onto the brief: `00b` (its page 2, shell) and
`06` (its pages 6 and 8, Operate and Alerts). The rest of the brief's per-workspace pages
are **not created as separate pages**, because:

- Every workspace is already recreated at full size on `02-current-desktop`.
- Re-drawing them per-page would be the duplication the brief itself warns against (§12).
- Splitting 13 screens one-per-page would also break the side-by-side comparison that
  makes inconsistency visible.

What was genuinely missing was not pages but **states**, which `06` supplies for Operate
and Alerts. Extending the same treatment to the Analyse group is the next task.

---

## D. Workspace-by-workspace improvements

| Workspace | Route | Status | What changed |
| --- | --- | --- | --- |
| **Application shell** | all | **designed** | New `00b`: anatomy, 4 widths, 5 nav states, full route inventory, IA tree, 3 documented shell rules |
| **GEOINT / Global Map** | `map` | **designed** | 9 states on `02-geoint-states`; severity system on `02b`; focus over the map on `01c` |
| **Events** | `events` | **recreated + 3 states** | `02-current-desktop`, `02-states` |
| **Alerts** | `alerts` | **recreated + 3 states** | `06` |
| **Overview** | `overview` | **recreated** | `02-current-desktop` |
| **Countries** | `countries` | **recreated** | `02-current-desktop` |
| **Entities** | `entities` | **recreated** | `02-current-desktop` |
| **Historical Intelligence** | `historical` | **recreated** | `02-current-desktop` |
| **Event Investigation** | `event` | **recreated** | `02-current-desktop`; 3 hotspots in |
| **Reports** | `reports` | **recreated + 3 states** | `06` |
| **Providers** | `providers` | **recreated + 3 states** | `06` |
| **System** | `system` | **recreated + 3 states** | `06` |
| **Evaluation** | `evaluation` | **recreated + 3 states** | `06` |
| **Weather brief** | `weather-detail` | **not designed** | detail route; no frame |

**"Recreated"** means faithful at full size — deliberately not redesigned, because a
redesign would destroy the baseline the audit depends on. **"Designed"** means a genuine
improvement. **"Not designed"** is stated rather than hidden.

---

## E. Responsive decisions

Four widths required; eight delivered on `07b-viewports`.

| Family | Width | Shell |
| --- | --- | --- |
| full | ≥1400 | 218px labelled rail, 340px docked drawer |
| compact | 1180–1399 | 218px rail, 300px drawer |
| rail-collapsed | 860–1179 | 68px icon rail, drawer overlays the map |
| tablet | 560–859 | bottom bar, map above a sheet |
| phone | <560 | map is the page, sheet from the bottom |

Two floors, enforced on the page: **type never below 10.5px**, **touch targets never below
44px below 860px**.

**The key decision:** the drawer overlays rather than squeezes the map below 1180. At the
width where a docked drawer would leave the map too narrow to analyse, it floats instead.

**Unverified:** no breakpoint has been rendered in a browser. Derived from CSS.

---

## F. Design system

- **Colour:** 21 primitives (the only hexes), 26 semantic tokens, component tokens.
  Three domains — accent (chrome), severity (data), state (process) — never mixed.
- **Typography:** Inter + IBM Plex Mono, 8 steps, 10.5px floor.
- **Spacing:** 4pt scale, 10 steps.
- **Radii:** 4 / 8 / 12 / 16 / 999. **Elevation:** 3 steps.
- **Themes:** dark (default) and light, both measured.
- **Contrast:** 65 pairs, WCAG 2.2 AA, **0 failures.**
- **Component variants:** 49 across 10 sets. Every focusable control has Focus; every
  pointer control has Hover; fields add Error and Success.

Full detail: `DESIGN_SYSTEM_REFERENCE.md`, `FIGMA_COMPONENT_INVENTORY.md`.

---

## G. Design-to-code mapping

| Figma page | Route(s) | React |
| --- | --- | --- |
| `00b` | all | `App.jsx` switch, `workspaceNav.js`, `PageFrame`, `WorkspaceHeader`, `NavigationRail` |
| `02-current-desktop` | all 14 | the 13 view components |
| `02-geoint-states` | `map` | `MapView`, `mapToolbar`, `legend`, `layerPanel` |
| `02b` | `map` | `severityColour()`, `palette.jsx` |
| `01c` | all | focus/motion across the shell |
| `06` | `alerts`, `reports`, `providers`, `system`, `evaluation` | the five views + `emptyState`/`errorState`/`loadingState` |
| `07b` | all | breakpoints in `app-shell.css` |

Per-screen detail: `DESIGN_TO_DEVELOPMENT_HANDOFF.md`.

---

## H. Proposed enhancements — separated

### 1. Already supported, only drawn differently

| Enhancement | Where |
| --- | --- |
| Severity palette bound to tokens instead of six literals | `02b` |
| Focus rings on screen frames | `01c` |
| Reduced-motion equivalents | `01c` |
| Loading / empty / error for Operate + Alerts | `06` |
| All eight viewport sizes | `07b` |
| Nav states incl. Focus and Disabled | `00b` |

### 2. UI/UX improvements using existing functionality

| Proposal | Rationale | Cost |
| --- | --- | --- |
| Trail in the view head | No back navigation exists today | medium |
| Persist rail width + show the toggle | Width changes silently on reload | small |
| State the legend's ordinal nature | Severity is a band, not a continuum | small |
| One shared severity module | Four files hold their own copy | small |
| SUPERSEDED band on archive pages | They still look current | trivial |

### 3. Requires future development — **not drawn as current**

| Proposal | Why it is not in this file |
| --- | --- |
| Situations, Cases, AI Assistant | Drawn, but on `05-future-modules`, every frame badged **PROPOSED · NOT IN THE CURRENT APPLICATION** |
| Analytics Overview with period selector | No analytics route exists |
| Layer ordering / opacity | Absent capability |
| Re-run control on Evaluation | Not implemented |
| Provider create/disable | Configured server-side; the screen reports only |

---

## I. Design QA

### Completed

| Check | Result |
| --- | --- |
| Contrast, both themes | 65 pairs, **0 failures** |
| Frame overflow | 24 frames, **0 clipping** |
| Page coverage | **24/24**, 0 duplicates |
| Prototype graph | 62 hotspots, **0 unresolved** |
| Text layout | 2,185 nodes, **0 problems** |
| Documentation consistency | **0 stale figures** |
| Build execution | 24 pages, 21,861 layers, **0 errors** |

### Issues found and resolved this phase

| ID | Issue | Fix |
| --- | --- | --- |
| VQ-10 | Mobile shell overran the page width | Boards packed 2×2 |
| VQ-11 | Arrow glyphs rendered as tofu | ASCII text |
| VQ-12 | IA tree clipped at the page edge | Trunk length derived, spacing corrected |
| VQ-13 | State "crops" were not clipped | `section` with a real clip path |
| VQ-14 | Empty state showed populated rows behind it | Mask + redraw |
| VQ-15 | Severity thresholds invented (7.0/5.0/3.0) | Corrected to the backend's 8.5/6.5/4.5/2.5/0.0 |
| VQ-16 | `appShell.js` claimed a drifted palette was the app's | Corrected; `SEV` now binds to tokens |

VQ-15 is the one worth dwelling on: I wrote plausible round numbers that would have
relabelled thousands of events. The backend was the source of truth and I had not checked
it first.

### Outstanding

| ID | Issue | Severity |
| --- | --- | --- |
| A-01 | Recreation never compared to a running app | **High — BLOCKED** |
| A-08 | No axe run | Medium — BLOCKED |
| C-01 | Map legend drift in the app | **High — handoff** |
| R-02 | 6 of 9 modules lack responsive layouts | Medium |
| P-01 | Prototype failure path thin (1 inbound link) | Medium |
| D-07 | Weather brief route not designed | Medium |
| A-06 | Archive pages look current | Low |

### Known limitations

1. **No Figma verification.** Read-only connector, empty file.
2. **No browser.** Playwright CDN `ECONNRESET`, Debian mirrors unreachable, bundled
   Chromium missing `libnss3`.
3. **No axe run, no screen-reader test, no keyboard test.**
4. **All responsive behaviour is derived**, never observed.

---

## Verdict

| Brief requirement | Status |
| --- | --- |
| Full repository inspected | **COMPLETE** |
| All routes inventoried | **COMPLETE** — 14, from `App.jsx` |
| Existing Figma project inspected | **BLOCKED** |
| All major workspaces have high-fidelity designs | **COMPLETE** — 13 of 14 routes; weather brief outstanding |
| GEOINT has a large, usable map | **COMPLETE** |
| All Analyse destinations designed | **COMPLETE** (recreated) |
| Monitor / Operate / Investigation / Alerts / Reports / Providers / System / Evaluation | **COMPLETE** (recreated; states added for Operate + Alerts) |
| Additional features accounted for | **COMPLETE** — `overview` and the `dashboard` phantom documented |
| Shared components reusable | **COMPLETE** — 49 variants, 10 sets |
| Design tokens consistent | **COMPLETE**, enforced by a gate |
| Responsive designs | **PARTIALLY COMPLETE** — shell 8/8, modules 3/9 |
| Interactive prototypes | **PARTIALLY COMPLETE** — graph verified, not clicked |
| Loading / empty / error states | **PARTIALLY COMPLETE** — Operate + Alerts done; Analyse outstanding |
| Accessibility reviewed | **COMPLETE** for what is measurable; axe BLOCKED |
| Design-to-code mapping | **COMPLETE** |
| Enhancements separated from existing | **COMPLETE** |
| Design QA | **COMPLETE** — 7 issues found, 7 fixed |
| This report | **COMPLETE** |

**Overall: PARTIALLY COMPLETE.**

Every workspace in the application is represented by a faithful high-fidelity frame, the
shell and navigation are now designed rather than implied, and every figure quoted here is
generated by the build. Two things are not done and are named rather than smoothed: Figma
import (blocked by tooling) and per-module responsive and state coverage for the Analyse
group (a genuine piece of unstarted work).
