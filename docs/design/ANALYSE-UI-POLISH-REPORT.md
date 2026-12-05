# Analyse UI Polish — Implementation Report

Visual/UX polish of the four Analyse pages (Analytics Overview,
Countries, Entities, Historical Intelligence), guided by
`GEI_Analyse_UI_Real_References.pdf` (layout/hierarchy ideas only; no
code, assets, or branding copied). No data, API, scoring, taxonomy,
or navigation-structure changes.

## What changed

1. **KPI cards (`Stat`)** — optional change chip versus the previous
   equal-length period (state-info colour, arrow + signed % so colour
   is never the only encoding; "— vs previous period" when there is
   no baseline, never 0) and an SVG sparkline from trend data. The
   Analytics Overview now makes one additional synchronized
   `/api/intelligence/explore` request for the previous window (no
   API change) to supply baselines.
2. **Hero trend chart** — full-width panel with gridlines and value
   ticks, three-date axis, on-chart peak label, hover/focus read-out
   (date, events, articles), toggleable dashed previous-period
   overlay with legend, bars activate to Historical Intelligence.
   Keyboard-focusable bars live in a `group` (not `img`) SVG; the
   screen-reader table remains.
3. **`HBars`** — rank numbers, value + share, optional change chips,
   chevron on clickable rows, clear hover/focus-visible states.
4. **Card grid** — hero chart above a two-column panel grid, one idea
   per card; severity gains a stacked visual bar with values still
   printed in the rows beneath (never colour-only).
5. **Insight strip** — most-reported category, peak day, and
   major-event count computed client-side from the same explore
     response, each linking to the explorer; coverage-honest wording.
6. **Analyse tabs** — purpose line under each label ("Period
   snapshot", "Compare risk", "Who is involved", "Search records");
   nav/`aria-current` semantics unchanged.
7. **Countries** — semicircle gauge for the existing instability
   score next to its printed stats; a client-side country search
   (`Search a country — e.g. "Japan"`) with an example-led empty
   state; panel headers and dark intelligence styling unchanged.
8. **Historical Intelligence** — a shared legend strip states that
   bar length is the count under the page filters and that every
   chart shares the same range/search/filters. Filter behaviour,
   sorting, pagination, and synchronized stats are untouched.
9. **Search guidance** — Entities placeholder now reads "Search an
   actor or organisation — e.g. "Dock Workers Union"" with matching
   empty-state text; Countries gained the equivalent above.
10. **Layout hierarchy** — Overview header → period selector →
    insights → KPI row → hero trend → two-column panels; method &
    limitations collapsed by default in a `<details>` element (the
    coverage caveat also remains visible in the subtitle and panel
    notes). Analyse CSS applies a shared 8px-based spacing rhythm.
11. **Polish** — Analytics loading uses the existing `Skeleton`
    component; bar-fill transitions already respect
    `prefers-reduced-motion`; body text in `analyse.css` is ≥12px.
12. **Responsive** — grids collapse at 900px/768px; KPI cards go
    two-up and bars reflow at ≤520px (375px); wide tables scroll
    inside `.ws-table-wrap` (unchanged primitive).

## Deliberately not changed

- No backend, API contract, scoring weight, or taxonomy changes.
- No chart library and no new dependencies; hand-rolled SVG only.
- Severity colours used for severity only; change chips use state
  colours plus arrows/signs. Volume changes are direction-encoded,
  not good/bad colour-encoded, because reporting volume is coverage.
- Donut chart: a stacked bar was chosen instead — identical
  information with printed values adjacent and no angle-judgement
  accessibility cost.
- The branch used is the session's tracked branch
  (`arena/54ac7212-global-event-intelligence`), not
  `feature/analyse-ui-polish`, because this workspace is pinned to
  one branch per session.

## Verification (executed)

- `npm run lint` — clean (171 files).
- `npx tsc -b` — clean.
- `npx vitest run` — **330 tests / 47 files passed** (7 new tests:
  HBars, AnalyseTabs, Analytics insights/chips/overlay, Countries
  gauge/search, Entities placeholder, Historical legend), executed
  locally after each commit.
- `npm run build` — succeeds; `npm run perf:bundle` — eager JS
  127.5 kB gzip (budget 250 kB).
- jest-axe over the Analytics Overview (temporary probe, removed):
  zero violations, including `nested-interactive` for the new
  focusable trend bars.

## Not run here

- **Screenshots at 375/768/1440px and Playwright execution**: this
  sandbox has no browser (no Chromium/Playwright binaries), so
  browser evidence comes from CI's E2E/axe job on the PR. A Vite
  preview server was started on port 5180 for manual inspection.
  Responsive behaviour is covered by the CSS breakpoints above and
  CI's 320px Playwright sweep, not by local screenshots.
