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
- Frontend: **321 tests / 45 files passed**; coverage 89.15% lines,
  76.09% branches (gate 75 untouched); `tsc -b` clean; Biome clean.
- `npm run perf:bundle`: eager JS 127.2 kB gzip (budget 250 kB);
  Analytics Overview is a 7.1 kB raw / 2.8 kB gzip lazy chunk with no
  map/globe code.
- Playwright: 15 specs listed; browser execution is CI (no browser in
  the sandbox).

## Remaining issues

- Country comparison beyond the existing indicator table was not
  added: the brief allowed it only with accurate comparable metrics,
  and the existing per-country summary already provides the honest
  comparable set (events, max/mean severity, developing, 7d trend).
- Source analytics uses distinct-events-covered per source from the
  explorer facets; no credibility scoring was created (by design).
- Analytics Overview period is preset-only (24H/7D/30D); arbitrary
  windows remain the Historical Explorer's job — deliberately not
  duplicated.
