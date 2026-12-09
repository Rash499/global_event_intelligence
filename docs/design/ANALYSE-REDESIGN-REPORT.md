# Analyse Section — Redesign Report

Phase 0 audit completed 2026-12-04 against `master` (post PR #90).
Implementation follows in the same PR; this document records the
assessment, the information architecture, and the decisions.

## Existing implementation assessment (verified in source)

| Destination | State | Verdict |
|---|---|---|
| Countries (`CountriesView.jsx`, 449 lines) | Country table with trend arrows, severity distribution, instability score with component breakdown, indicators, impact, 7-day activity lanes, recent events, method & limitations panel | **Complete.** Needs only Analyse secondary navigation for coherence; no rebuild, no map (per brief) |
| Entities (`EntitiesView.jsx`, 274 lines) | Search + type filter, mention table, detail with aliases/first/last seen, relationships with verification controls, keyboard-accessible relationship graph, linked events | **Solid core, thin analytics.** Add within-list type distribution and most-mentioned comparison (client-side from the existing list response, honestly labelled as listed-set coverage) |
| Historical Intelligence (`HistoricalIntelligenceDashboard.jsx`) | Full explorer on `/api/intelligence/explore`: presets/custom range, facets, chips, sorting, pagination, synchronized stats, trend with SR table, distributions, comparison | **Complete (recent redesign).** Polish only: visible peak-day caption on the trend; Analyse tabs |
| Overview (`OverviewView.jsx`, Monitor context) | All-stored-events operational summary: severity mix, convergence, early warning, situations | **Not** an Analyse page; must not be duplicated. Its aggregates have no selected reporting period |

## The genuine gap

There is no period-scoped analytical entry point: an analyst who
wants "what does the last 7 days of reporting look like, in one
screen, before I drill into the explorer?" must either open the
operational Overview (all-time, ops-focused) or the Historical
Explorer (record-level search tool). An **Analytics Overview** fed by
the explorer's own synchronized aggregate response fills exactly
that gap without a second statistics implementation.

## Data feasibility (verified response schemas)

One `GET /api/intelligence/explore` request (occurrence-time
canonical) returns, for a single window: `statistics.summary`
(events, articles, countries, major_events, average importance /
confidence, confidence coverage), `trend` (daily events+articles),
and `facets` (countries, categories, sources, actors). Everything
shares one WHERE clause, so KPIs and charts can never disagree.

One gap: no severity distribution in the summary. Smallest honest
fix — add `severity_bands` counts (canonical thresholds
8.5/6.5/4.5/2.5 + unassessed) to the explorer summary server-side,
with tests. No new endpoints, no client-side sampling.

## Final navigation structure

Rail unchanged (10 sections, 3 groups, guard tests untouched).
`analytics` becomes a routable page (precedent: `overview`,
`situations`) reachable through a new **Analyse secondary tab strip**
— Overview · Countries · Entities · Historical Intelligence — shown
on all four Analyse pages. Drill-downs reuse existing routes:
country rows → country detail, actors → Entities with selection,
category/source bars and KPI actions → Historical Intelligence.

## Design decisions

- Charts are hand-rolled SVG/div bars (existing pattern), no chart
  library: bundle budget from PR #89 stays intact.
- Severity always shown as colour **plus** label, value and share —
  never colour alone; severity, confidence and importance stay
  distinct fields everywhere.
- Reporting volume is labelled as reporting coverage, never as
  real-world incident frequency; occurrence time stated on the page.
- Missing values render as "—"; nothing is zero-filled or invented.
- Page is lazy-loaded; no map/globe code enters its chunk.

## Outcome (as implemented)

- `analytics` route live behind the Analyse tab strip; rail and its
  guard tests untouched (10 sections, 3 groups).
- Analytics Overview ships as a 7.1 kB raw / 2.8 kB gzip lazy chunk;
  eager bundle moved 126.4 → 127.2 kB gzip (budget script green).
- Countries and Historical Intelligence received navigation and
  readability polish only — their workflows, filters, synchronized
  statistics and pagination are byte-identical in behaviour, covered
  by their existing suites (321 frontend tests green).
- Entities gained the two data-supported analytics the audit found
  missing (type distribution, most-mentioned), computed from the
  existing list response with listed-set labelling.
- Full before/after evidence, file inventory and limitations:
  `docs/design/ANALYSE-IMPLEMENTATION-REPORT.md`.
