# Analyse Section — Implementation Report

Implemented 2026-12-04 on `arena/54ac7212-global-event-intelligence`.
Assessment and IA: `docs/design/ANALYSE-REDESIGN-REPORT.md`.

## New files

| File | Purpose |
|---|---|
| `frontend/src/components/workspace/AnalyticsOverviewView.jsx` | Period-scoped Analytics Overview (24H/7D/30D): KPI strip, daily trend, severity distribution, category/country/source bars, top actors, drill-downs |
| `frontend/src/components/workspace/AnalyseTabs.jsx` | Analyse secondary navigation (Overview · Countries · Entities · Historical Intelligence) |
| `frontend/src/components/workspace/HBars.jsx` | Shared labelled horizontal bars (colour + label + value + share) |
| `frontend/src/components/workspace/AnalyticsOverviewView.test.jsx` | 4 tests: synchronized KPIs/bands, period refetch, drill-downs, error state |
| `frontend/src/styles/analyse.css` | Tabs, KPI grid, bars, trend, responsive + reduced-motion rules on existing tokens |
| `docs/features/analytics-overview.md` | Feature documentation |

## Modified files

- `backend/app/intelligence/historical.py` — explorer summary gains
  `severity_bands` (canonical 8.5/6.5/4.5/2.5 thresholds + unassessed)
  over the same synchronized WHERE. No new endpoint.
- `backend/tests/test_historical_explorer.py` — band accounting test
  (bands sum to the window total; unassessed never folded into minimal).
- `frontend/src/navigation/workspaceNav.js` — `analytics` added to
  routable pages only; rail unchanged (10 sections / 3 groups).
- `frontend/src/App.jsx` — lazy `AnalyticsOverviewView` route;
  `onNavigate` passed to Countries/Entities/Historical.
- `CountriesView.jsx`, `EntitiesView.jsx`,
  `HistoricalIntelligenceDashboard.jsx` — Analyse tab strip added.
- `EntitiesView.jsx` — within-list type distribution chips (click to
  filter) and most-mentioned bars (click to select), labelled as
  listed-set reporting coverage.
- `HistoricalIntelligenceDashboard.jsx` — visible peak-day caption
  under the trend chart (chart, filters, sync behaviour untouched).
- `frontend/src/styles/index.css` — imports `analyse.css`.
- `frontend/e2e/smoke.spec.ts` — Analyse tabs + overview + drill-down
  browser test (15 tests total).

## Test results (executed)

- Backend: **432 passed**, Ruff clean.
- Frontend: **323 tests / 45 files passed** (after the addendum
  below); coverage 89.23% lines, 76.16% branches (gate 75
  untouched); `tsc -b` clean; Biome clean.
- `npm run perf:bundle`: eager JS 127.2 kB gzip (budget 250 kB);
  Analytics Overview is a 7.1 kB raw / 2.8 kB gzip lazy chunk with no
  map/globe code.
- Playwright: 15 specs listed; browser execution is CI (no browser in
  the sandbox).

## Remaining issues

- Source analytics uses distinct-events-covered per source from the
  explorer facets; no credibility scoring was created (by design).
- Analytics Overview period is preset-only (24H/7D/30D); arbitrary
  windows remain the Historical Explorer's job — deliberately not
  duplicated.

## Addendum — "complete all phases" follow-through

- **Phase 3 (Countries comparison):** the Countries indicator table
  now has a "Compare" checkbox column (up to 3 countries). With two
  or more ticked, a "Country comparison" panel shows event-volume
  bars and an exact-metrics table (events, mean/max severity,
  developing, 7d vs previous 7d) from the *same* already-fetched
  period summary — no extra request, same scope for every number.
  Null severities render "—", and the panel repeats the
  reporting-coverage caveat. Covered by
  `CountriesView comparison (Analyse Phase 3)` tests.
- **Phase 4 (Historical drill-down):** trend bars are now keyboard-
  and pointer-activatable; activating a day scopes the whole
  explorer (KPIs, facets, results) to that single day via the
  existing custom-range contract. Covered by
  `Historical trend drill-down (Analyse Phase 4)` tests.
- **Phase 5 (polish):** the shared `Stat` primitive accepts an
  optional `icon`, used by the six Analytics Overview KPIs
  (events, newspaper, countries, alerts, layers, shield icons from
  the existing shell icon set). No new icon dependency.
- **Phase 6 (QA):** all gates re-run after these changes (results
  below in the PR); thresholds untouched.
