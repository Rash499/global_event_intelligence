# Analytics Overview

The Analyse section's entry point (`analytics` route, reached from
the Analyse tab strip on Countries, Entities, Historical Intelligence
and the Overview itself). It answers "what does the selected period
of reporting look like?" before the analyst drills into records.

## Data model

One `GET /api/intelligence/explore` request per period selection
(24H / 7D / 30D, occurrence-time windows) with `page_size=1`: the
response's statistics, daily trend and facets share a single WHERE
clause, so KPIs and charts are synchronized by construction.

- KPIs: reported events, articles in reporting, countries
  represented, major events (importance ≥ 8), most active category,
  events without a confidence score (never zero-filled).
- Severity distribution uses the canonical bands (critical ≥ 8.5,
  high ≥ 6.5, moderate ≥ 4.5, low ≥ 2.5, minimal < 2.5) plus an
  explicit unassessed count from `statistics.summary.severity_bands`.
- Distributions: categories, countries, sources (distinct events
  covered — not credibility), most-mentioned actors (reporting
  coverage — not importance).

## Drill-downs

Country bars open Country Intelligence for that country; actor names
open Entities with the actor selected; category/source bars and the
page actions open the Historical Explorer for record-level work.

## Integrity rules

Reporting volume is labelled as coverage, never incident frequency;
occurrence time is stated on the page; events without occurrence
time are excluded by the explorer rather than re-dated. No
predictive analytics, no invented comparisons.
