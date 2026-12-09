# UI/UX audit and redesign — phase 1 report

**Date:** 2026-11-30
**Scope:** `frontend/src` (React 19 + Vite), no backend changes.
**Status:** Phase 1 complete; Phase 2 (design system) delivered in this PR; Phases 3–7 planned, see "Roadmap".

This is an audit of the application **as it actually is**, measured from the
source, not an assessment of a mockup. Every number below was produced by
running a script over the tree.

---

## 1. What the application already does well

An honest audit has to start here, because the brief asks for a redesign of a
working product and several items on its wish list already exist and work.

| Brief requirement | Status in the code |
| --- | --- |
| Collapsible nav rail with groups | **Exists.** `shell/NavigationRail.jsx`: `Monitor / Analyse / Intelligence / Operate`, collapses to 64px, remembers state in `sessionStorage`, `title` tooltips, `aria-current="page"`, alert badge. |
| Mobile navigation drawer | **Exists.** `is-mobile-open` + `onToggleMobileNav` wired through `App.jsx`. |
| Header with search, collect, provider health, alerts, account menu | **Exists.** `shell/WorkspaceHeader.jsx`. |
| ⌘/Ctrl+K command palette | **Exists.** `workspace/CommandPalette.jsx`. |
| Reducer-based navigation | **Exists.** `navigation/workspaceNav.js`, 143 lines, unit-tested. |
| Chart/table/empty/error/loading primitives | **Exists.** `workspace/primitives.jsx`: `Panel, Stat, Badge, Meter, Explain, Breakdown, Empty, ErrorState, Loading, DataTable, Toolbar, SourceNote, UpdatedAt`. |
| Error boundary per view | **Exists.** `ui/ViewErrorBoundary.jsx`, keyed by screen in `App.jsx`. |
| Skeletons and page transitions | **Exists.** `ui/Skeleton.jsx`, `ui/PageTransition.jsx`. |
| Documented design tokens and a design system | **Specified but not applied.** `docs/design/DESIGN-SYSTEM.md` + generated `tokens.css` exist, and the doc's own migration plan says *"nothing imports it yet"*. |

So the gap is **not** "the app has no design system". The gap is that the
system was designed and then never connected. That reframes Phase 2 from
"invent an identity" to "land the identity that was already chosen".

---

## 2. Measured findings

### 2.1 Colour

| Metric | Measured | Target |
| --- | --- | --- |
| Distinct hardcoded hex values in `src/styles` | **255** | ~24 named roles |
| Total hex occurrences in CSS | **500** | 0 outside `tokens.css` |
| Colour custom properties defined in the app | **16** | 45 |
| Where they were defined | `app-shell.css`, mid-file `:root` | `tokens.css` |
| Severity colour defined in **both** CSS and JS | yes, **and they disagreed** | one source |

The drift was real and user-visible: `services/format.jsx` painted critical
events `#ff5d7a`, while `docs/design/src/theme.js` specified `#FF5D73`. The same
event therefore had a slightly different red in a badge (CSS) and on the globe
marker (JS inline style). Neither file was individually wrong.

**Fixed in this PR** — see §4.

### 2.2 Typography

| Metric | Measured | Target |
| --- | --- | --- |
| Distinct font sizes in use | **26** (8px → 40px) | 11 named styles |
| Declarations below 11px | **126** | 0 for body text |
| Smallest size in use | **8px** | 10px floor |
| Font families named in CSS | Inter, IBM Plex Mono | same |
| Font families actually **loaded** | **none** | both |

The last row was the significant one. `globals.css` set
`font-family: Inter, ui-sans-serif, system-ui…`, and **nothing in the bundle
ever loaded Inter**. Every user has been reading the system fallback, so the
typographic hierarchy the design system specifies (Inter at 400/500/600,
tracking −0.4 on display) was never actually rendered. `@fontsource/inter` was
present in `node_modules` only as a transitive dependency.

**Fixed in this PR** — see §4.

### 2.3 Breakpoints and responsive behaviour

| Metric | Measured |
| --- | --- |
| Distinct `max-width` breakpoints | **30** (`420, 440, 500, 560, 640, 650, 660, 700, 760, 780, 800, 850, 860, 900, 980, 1000, 1050, 1080, 1180, 1200, 1400, 1500, 1800, 1900` …) |
| Stylesheets with **no** media query at all | **19 of 37** |
| Fixed `min-width` ≥ 130px inside flexible layouts | 7 |

30 breakpoints for one app is not a scale, it is accumulated accident — each
surface was tuned in isolation. The 19 stylesheets with no media query are
mostly older dashboard surfaces (`components/header.css`, `stats.css`,
`panels-events.css`, all of `weather/*`), meaning tablet and phone behaviour
there depends entirely on the two newer `responsive.css` files.

Genuine overflow risks found: `.navbar-brand { min-width: 235px }`,
`.ws-lane-row { min-width: 480px }`, `.history-table { min-width: 760px }`.

### 2.4 Accessibility

| Metric | Measured | Assessment |
| --- | --- | --- |
| `:focus-visible` rules | **34**, concentrated in 8 files | gaps remain |
| Global focus floor | **absent** | any control without a bespoke rule fell back to the UA outline or nothing |
| `prefers-reduced-motion` blocks | 9 across 6 files | present but per-file |
| Global reduced-motion switch | **absent** | an animated component in an uncovered file ignores the preference |
| Touch-target floor (WCAG 2.2 SC 2.5.8) | **absent** | rail/header icon buttons sit near 24px |
| Nav icons | **was broken** — `evaluation` had no glyph and no SVG, so the rail rendered the *Overview* icon twice | fixed |
| Contrast of the token text roles | **2 failures** on the overlay surface | fixed |

### 2.5 State coverage per workspace

`E` = empty state, `R` = error state, `L` = loading, `A` = aria/role usage.
Counts are occurrences, and are a proxy for care, not proof of correctness.

| View | Lines | E | R | L | A | Note |
| --- | --- | --- | --- | --- | --- | --- |
| `MapView` | 1085 | 4 | 7 | 9 | 23 | the strongest surface; largest file in the app |
| `CountriesView` | 411 | 5 | 5 | 5 | 5 | |
| `EventsView` | 391 | 3 | 5 | 8 | 5 | |
| `EventInvestigation` | 375 | 6 | 3 | 5 | **0** | no `role`/`aria` at all — biggest a11y gap |
| `EvaluationView` | 337 | 5 | 11 | 7 | 2 | |
| `AlertsView` | 330 | 3 | 9 | 3 | 7 | |
| `OverviewView` | 269 | 11 | 7 | 3 | **1** | good empty states, thin semantics |
| `ProvidersView` | 217 | 3 | 13 | 5 | 2 | |
| `ReportsView` | 193 | 2 | 5 | 3 | **1** | |
| `SystemView` | 161 | 2 | 4 | 2 | **0** | |
| `EntitiesView` | 157 | 4 | 5 | 5 | **0** | |

Three views carry rich state handling but essentially no semantics. That is
cheap to improve and high value for screen-reader users.

### 2.6 File-size hotspots

`MapView.jsx` 1085, `map/MapIntelPanel.jsx` 781, `workspace.css` 1321 (370
selectors), `app-shell.css` 756, `weather/CountryMiniMap.jsx` 708. The two CSS
files hold 2,077 lines and a large share of the 500 hex literals.

---

## 3. Per-workspace assessment

### 3.1 Overview (`OverviewView`)

- **Layout:** summary stats → priority events → coverage panels. Correct
  information order already.
- **Problems:** `ws-*` class vocabulary diverges from the older
  `dashboard/*` vocabulary; 1 aria attribute across 269 lines; the "11 empty
  states" are handled ad hoc per panel rather than through the shared `Empty`.
- **Recommendation:** adopt `primitives.jsx` consistently; add landmark roles.

### 3.2 GEOINT (`MapView` + `map/MapIntelPanel`)

- **Layout:** globe/flat switch, layered controls, intel panel, replay timeline.
- **Strengths:** location-precision honesty (`isPlottable`, `LOCATION_PRECISION`)
  is implemented and tested; clustering, heatmap, rings, country polygons are
  all separate hooks.
- **Problems:** 1085 lines in one component; §2 typographic size sprawl is
  worst here; the intel panel is fixed-width with no resize.
- **Recommendation:** split by panel, not by feature. Do **not** touch the
  geographic honesty rules — they are correct.

### 3.3 Events (`EventsView`) and Investigation (`EventInvestigation`)

- **Problems:** `EventInvestigation` has zero ARIA; the time-semantics
  distinction (event / observation / publication / ingestion) exists in data
  but is not labelled as such in the UI.
- **Recommendation:** semantic headings + definition lists for the four
  timestamps. This is the highest-value accessibility fix in the app.

### 3.4 Countries, Entities, Alerts, Historical, Reports, Providers, System, Evaluation

- **Common problem:** three of them (`Entities`, `System`, `EventInvestigation`)
  have no semantics; `Reports` and `Providers` have one or two.
- **Common problem:** each defines its own spacing and colour literals.
- **Recommendation:** migrate per view to tokens; add landmarks; keep all
  existing state handling.

---

## 4. What this PR changes

Deliberately foundation-only, because the audit says the foundation is the
blocker. Everything below is UI-layer and reversible.

1. **`tokens.css` adopted** — the generated file now lives in
   `frontend/src/styles/` and is imported first. It is generated from
   `docs/design/src/theme.js` by `docs/design/emit-tokens.js`, so the mockups,
   the Figma import and the app cannot drift.
2. **Compatibility aliases** — the 16 legacy names (`--cyan`, `--muted`,
   `--danger`, `--line`, `--shadow` …) are now aliases of the new roles inside
   the generated file. This is the step the migration plan described but never
   did. 8 stylesheets keep working unchanged; the duplicated `:root` block in
   `app-shell.css` is gone.
3. **Inter and IBM Plex Mono actually load** — `@fontsource/inter` and
   `@fontsource/ibm-plex-mono` added at 400/500/600/700 and imported in
   `main.tsx`. 38 woff2 files in the build. This alone changes how the whole
   product reads.
4. **One palette in JS** — new `services/palette.jsx`. `format.jsx` now derives
   every severity, confidence and priority colour from it instead of 16
   literals.
5. **Contrast repaired at the source** — `--c-text-tertiary` `#71889B → #7A92A5`
   (was 4.15 on the overlay surface, under the 4.5 floor) and
   `--sev-unassessed` `#44586B → #54697C` (was 2.68, under the 3.0 graphical
   floor). Fixed in `theme.js`, regenerated, so all four surfaces pass.
6. **Global focus layer** — one `:focus-visible` floor for every interactive
   element, minus-two offset inside clipped rows, and `:focus:not(:focus-visible)`
   so no ring is removed without a replacement.
7. **Global reduced-motion switch** — `1ms` rather than `0` so
   `transitionend` still fires and JS state machines do not stall.
8. **Touch-target floor** under `pointer: coarse`.
9. **Nav icon fixes** — added an `evaluation` glyph and mapping (it was
   rendering the Overview icon, so two rail items looked identical), removed
   the dead Unicode glyph field from the nav model.

### New tests (25)

| File | Tests | Guards |
| --- | --- | --- |
| `services/palette.test.jsx` | 7 | JS palette ↔ generated `tokens.css`, all six severity roles, all five state roles, text/surface roles, legacy aliases, "unassessed is never a severity" |
| `navigation/workspaceNav.test.jsx` | 18 | unique ids and labels, every section has a real icon, **no two sections share an icon**, no legacy glyph field, reducer clearing rules, unknown-page fallback, weather→map, derive active/screen |

Three existing tests were re-pointed from hardcoded hex to `PALETTE` after the
severity values were unified. The behavioural assertions are unchanged and one
was strengthened: the unassessed-pin test now also asserts the colour is *not*
any of the five severity colours, rather than matching one literal.

---

## 5. Roadmap for Phases 3–7

Ordered by value per unit of risk. Each is a separate PR; none is required for
this one to be useful.

| # | Work | Risk | Why in this order |
| --- | --- | --- | --- |
| 1 | `app-shell.css` + `workspace.css` hex → tokens | LOW | kills ~100 literals; the two biggest files |
| 2 | `weather/*` hex → tokens | LOW | 80 literals, self-contained |
| 3 | ARIA for `EventInvestigation`, `EntitiesView`, `SystemView` | LOW | 0 semantics today; pure addition |
| 4 | Establish a 4-step breakpoint scale; fold 30 → 4 | MEDIUM | changes layout at untested widths; needs visual review |
| 5 | Split `MapView` into panels | MEDIUM | large refactor of the most valuable surface |
| 6 | Type scale migration (26 sizes → 11) | MEDIUM | visually significant; needs before/after capture |

The one thing I would **not** do is restyle every workspace at once. This repo
has no visual regression testing, and #3 and #4 already showed that a layout
can be correct in code and wrong on screen.

---

## 6. Limitations of this audit

- **No rendered screenshots.** There is no browser in this environment
  (Playwright's Chromium download fails). Everything above is measured from
  source, which is reliable for counts, duplication, contrast maths and
  semantics, and *unreliable* for "does it look right at 768px".
- Occurrence counts of `aria-`/`role=` are a proxy. A view can pass a11y with
  few attributes and fail with many.
- The per-workspace assessments in §3 are from reading the components and their
  stylesheets, not from exercising them against live data.
