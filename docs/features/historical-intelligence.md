# Historical Intelligence — Phase 0 Assessment & Design Direction

Assessment date: 2026-12-03. Scope per the master brief: Historical Event
Explorer, date filtering (24H / 7D / 30D / Custom only), combined filters,
full-text search, sorting, pagination, synchronized statistics, modern
UI/UX within the existing design system. Multi-year/decade exploration,
historical map replay, actor networks and an AI research assistant are
explicitly **out of scope** for this round.

## 1. Existing functionality (verified in source)

Backend (`backend/app/api/historical.py`, `backend/app/intelligence/historical.py`):

- `GET /api/intelligence/history` — summary statistics + top events by
  importance for a start/end range, optional single `country`/`category`.
- `GET /api/intelligence/trends` — daily event/article aggregates.
- `GET /api/intelligence/categories/history`, `/countries/history`.
- `POST /api/intelligence/compare` — period A/B comparison with deltas.
- `GET /events/{id}/timeline|related|sources` — article timeline, related
  events (geo/temporal, 14-day window), source diversity, casualty-claim
  conflict detection, reporting momentum. All deterministic, tested
  (`backend/tests/test_historical.py`, 7 tests).
- Frontend (`HistoricalIntelligenceDashboard.jsx`, 115 lines): 24H/7D/30D
  quick ranges, six KPI tiles, top-12 importance bars, period comparison
  card, category and country lists. One combined request pair per range
  change; statistics and events already share the same range.

## 2. Existing UI/UX structure

Standalone full-page view (lazy-loaded from `App.jsx`), custom CSS in
`frontend/src/styles/historical-intelligence.css` (single-line minified):
gradient/glass cards, cyan glow accents — visually divergent from the
workspace design system (`ws-*` components, tokens in
`styles/tokens.css`, `PALETTE` severity semantics). No search, no filters,
no sorting, no pagination, no event-detail navigation, no loading
skeleton, thin responsive rules (900px/560px breakpoints).

## 3. Backend architecture

FastAPI router prefix `/api/intelligence`; parameterized SQL throughout;
dates validated via `parse_timestamp` with 422s; `start < end` enforced.
`historical_stats()` already accepts `region_codes` (unused by the API).
The rest of the platform (`api/events.py`) has the mature patterns to
reuse: keyset cursor pagination, whitelisted sorts, `occurred_at`-based
range filtering, LIKE search, provider filtering.

## 4. Database structure

Single SQLite DB, migrations 1–17. `events` carries `event_time` (legacy
primary), `occurred_at` + `occurred_at_precision` (migration 003,
backfilled), `created_at`, `updated_at`, `article_count`, `importance`,
`severity`, `confidence`, `provider_keys`, `data_sources`. Articles link
via `event_articles`; actors via `entities` + `event_entity_mentions`.
Indexes exist on `event_time`, country+time, category+time, severity,
priority — **not** on `occurred_at`, the column the rest of the app now
treats as canonical.

## 5. Existing filtering/search capabilities

Historical API: range + single country + single category only; ordering
fixed to importance; no search; no pagination (limit only); statistics
and events computed from the same predicates. `/api/events` (live queue)
has richer filtering but a different contract and "recent events"
semantics — not a substitute for the historical explorer.

## 6. Identified issues

1. **Timestamp semantics (correctness, brief §4.3/§14):** historical
   queries filter on `COALESCE(event_time, created_at)` — falling back
   to *ingestion* time when occurrence time is missing, while the rest of
   the app uses `COALESCE(occurred_at, event_time)`. Events can appear in
   the wrong historical window. Missing occurrence timestamps must be
   excluded transparently, never silently replaced by ingestion time.
2. **Averages fabricate precision:** `AVG(confidence)` with
   `COALESCE(...,0)` presents missing scores as 0 in stats; the rest of
   the product renders missing as "not assessed".
3. No custom date range, search, multi-select filters, sorting options,
   or pagination; results capped at top-12 bars in the UI.
4. Statistics only partially synchronized: trends/categories/countries
   endpoints ignore the country/category filters the history endpoint
   accepts.
5. `history` endpoint returns unbounded-ish event lists ordered only by
   importance; no total counts, so the UI cannot paginate honestly.
6. Events are not clickable — no path to the existing EventInvestigation.
7. UI styling diverges from the product design system (gradients, glow),
   the exact aesthetic the brief says to avoid.

## 7. Reusable components

`primitives.jsx` (Panel, Badge, Meter, Loading, ErrorState, Empty),
`useApiResource`, `services/format.jsx` (`SEVERITY_BANDS`, formatters),
`services/palette.jsx`, workspace filter/chip patterns in `EventsView`,
keyset pagination + sort whitelist in `api/events.py`, continent mapping
`COUNTRY_CONTINENTS` in `backend/app/rag/countries.py`, taxonomy
categories via `/api/events` taxonomy usage in EventsView.

## 8. Data limitations

- Retention is 365 days by default (README): "historical" here means the
  retained collected record, not a long-term archive. The UI must not
  imply deeper coverage than exists.
- No geographic *region* taxonomy beyond continent mapping (reused as
  "region"); no conflict-type classification exists → per brief §5.4 the
  conflict filter is **not** implemented (no invented classifications).
- `importance` is the existing headline score; `severity` also exists.
  The explorer filters/sorts on importance (existing semantics) and
  confidence; missing confidence is excluded from confidence filtering,
  never treated as zero.
- Source data: article `source` names via `event_articles`, provider keys
  on events. Source filter uses article-source attribution.

## 9. PDF reference analysis

Supplied PDF: *Historical Intelligence – Feature Research & Improvement
Strategy* (21 pages, text + hyperlink references; **no embedded raster
images** — pages render text-only). Its UI "references" are:

- `images.openai.com/static-rsc-4/...` generated mockup links (~30).
  **Inspected: attempted retrieval 2026-12-03 — unreachable from this
  environment (no response); recorded as a limitation per brief §10.1.**
  The PDF itself captions its layout concepts "conceptual, not an
  existing screenshot" and "Illustrative".
- Product/data references (ACLED, UCDP, GDELT, Esri time-travel,
  Histography, ICEWS explorer, network visualizers) — useful as pattern
  evidence (timeline-first exploration, actor networks, period
  comparison), not as layouts to copy.

Usable patterns from the PDF: explorer-first IA, timeline as a primary
visual, period comparison with absolute + delta figures, source
provenance on every record, explicit "reporting density ≠ real-world
intensity" honesty, phase labels marked as analytical interpretation.
Not followed: decade/century exploration, historical border rendering,
map replay, conflict-phase auto-labelling, AI assistant, new data
providers (all outside this round's scope or unsupported by data).

## 10. Independent UI/UX research

- Filter UX for large datasets (WhatIfDesign filter-pattern research;
  Baymard applied-filter findings): visible applied-filter overview
  (chips) with per-chip removal and Clear All; batch Apply for
  expensive multi-control changes; instant apply for cheap toggles;
  empty states that name the active conditions. [1]
- B2B dashboard practice (Moburst SaaS dashboard guide): one global
  filter scope applied consistently to every widget ("why doesn't this
  number match" failures come from mixed scopes); per-widget loading
  instead of page blanking; saved views. [2]
- Data-viz accessibility (Texas DTI style guide; WCAG 2.2 AA): charts
  need text/table alternatives, ≥4.5:1 text contrast, no meaning by
  colour alone, chronological axes, KPI cards before visuals. [3]

[1]: https://whatifdesign.co/feeds/blog/filter-ux
[2]: https://digital.moburst.com/b2b-saas-dashboard-design-grid-charts-and-filters
[3]: https://www.tdi.texas.gov/styleguide/style-guide-for-data-visualization-tools.html

## 11. Design decision (brief §10.3)

- **Page composition — C (new, inside the existing design system):**
  header + persistent filter bar (quick ranges, search, sort) →
  active-filter chips → KPI row → trend + distributions row → event
  results (cards) with pagination. Rebuilt on `ws-*` primitives and
  tokens instead of the gradient/glass historical CSS.
- **Date control — A+B:** keep the proven 24H/7D/30D segmented control,
  add Custom with start/end pickers, Apply/Reset, and validation
  (end ≥ start, no auto-apply of incomplete ranges).
- **Filters — B:** adapt EventsView patterns: searchable country
  multi-select from returned facets, category multi-select, continent
  region multi-select, actor search (entity mentions), source
  multi-select, min-importance, min-confidence. All backend-enforced.
- **Charts — B:** keep daily trend + category/country distributions,
  redrawn as SVG bars with `<title>` tooltips, text summaries and
  screen-reader tables; period comparison retained with honest deltas.
- **Results — C:** scannable event cards (title, date, country,
  category, importance, confidence, reporting volume, sources) with
  missing values shown as "not assessed"/"unresolved", click-through to
  the existing EventInvestigation.

## 12. Proposed implementation plan

Phase 1 (backend): occurrence-timestamp canonicalization
(`COALESCE(occurred_at, event_time)`, missing → excluded + counted),
`GET /api/intelligence/explore` (combined filters, full-text search,
5 whitelisted sorts × direction, keyset pagination, totals, facets),
shared filter predicates for stats/trends so every widget uses the same
scope, `occurred_at` index (migration 18), boundary/timezone tests.
Phase 2 (frontend): redesigned dashboard on design-system primitives,
filter bar + chips, custom range validation, KPI/chart sync, event
cards, pagination, states, responsive + keyboard support.
Phase 3: integration tests end-to-end (filters ↔ stats ↔ pages),
event-detail navigation. Phase 4: live visual QA at desktop/tablet/
mobile via the dev server, performance before/after on a 1,500-event
seed, full gates, docs.

## Implementation record (2026-12-03)

Phase 1 (backend, commit `76a2262` + expression-index follow-up):
`GET /api/intelligence/explore` accepts `start`, `end` (required,
validated, start < end), `search`, `countries`, `regions` (continent
names from the existing country→continent mapping), `categories`,
`actors` (entity ids), `sources` (article source names),
`min_importance`, `min_confidence`, `sort` (event_date, importance,
confidence, reporting_volume, recently_updated), `direction`, `page`,
`page_size`. One shared predicate builder drives items, total,
statistics, daily trend and facets — synchronization by construction.
Pagination is `LIMIT ? OFFSET ?` with a separate `COUNT(*)` total and
a stable `ORDER BY (sort expr, id)` (not keyset/cursor pagination;
the `/api/events` live queue is the cursor-paginated one).
Historical filtering uses occurrence time
(`COALESCE(occurred_at, event_time)`); ingestion time is never a
fallback, and the response reports `events_without_occurrence_time`.
Legacy history/trends/categories/countries endpoints were moved to the
same occurrence semantics. Migration 18 adds `occurred_at` indexes and
an expression index on `julianday(COALESCE(occurred_at, event_time))`
(EXPLAIN QUERY PLAN: the range predicate now SEARCHes it). Rollback:
drop the indexes; no data is touched.

Phase 2 (frontend, commit `8f195fb`): dashboard rewritten on tokens +
workspace primitives — preset/custom date controls with validation,
search, facet filters with counts, chips + Clear all, synchronized
KPIs (missing confidence = "not assessed" with coverage hint), SVG
trend with screen-reader table, category/country distributions,
period comparison gated to its supported scope, event cards with
provenance, pagination, honest empty/error states, click-through to
EventInvestigation (`App.jsx` passes `onOpenEvent`).

Phase 3/4 QA: 10 backend API tests (boundaries, occurrence vs
ingestion, combined filters, actor/article search, confidence
semantics, sorting incl. nulls-last, stable pagination, stats sync),
7 frontend component tests, 1 Playwright E2E (filters/KPIs/axe).
Performance on a 1,500-event in-process seed: explore median 9.1 ms
vs legacy `/history` 7.7 ms, while returning statistics, trend,
facets and a result page in one response (~13 KB). Visual QA via the
live dev preview (5174 → API 8001, seeded demo data) plus CI
Playwright/axe; no local browser is available in the sandbox, so
pixel-level screenshots are CI-side evidence only.

Deferred (per brief scope): multi-year/decade exploration, historical
map/timeline replay, conflict analysis workspace, actor network,
reports/AI assistant, new data providers (UCDP/ACLED), conflict-type
filter (no reliable classification exists — not invented).
