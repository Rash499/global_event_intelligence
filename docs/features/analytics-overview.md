# Analytics Overview

The Analyse section's entry point (`analytics` page, URL
`#/analytics`, reached from the Analyse tab strip on Countries,
Entities, Historical Intelligence and the Overview itself). It
answers "what does the selected period of reporting look like?"
before the analyst drills into records. Page hierarchy: header with
period selector → insight strip → KPI row → hero trend chart →
two-column panels; method & limitations are collapsed by default
(the coverage caveat also stays visible in the subtitle and panel
notes).

## Data model

Two `GET /api/intelligence/explore` requests per period selection
(24H / 7D / 30D, occurrence-time windows) with `page_size=1`: one for
the selected window and one for the equal-length immediately
previous window. Within each response, statistics, daily trend and
facets share a single WHERE clause, so KPIs and charts are
synchronized by construction; the previous window is used only for
change chips and the trend overlay.

- KPIs: reported events, articles in reporting, countries
  represented, major events (importance ≥ 8), most active category,
  events without a confidence score (never zero-filled). KPI cards
  show a change chip versus the previous window (state colour plus
  arrow/sign — never colour-only; "—" when there is no baseline,
  never 0) and, for volume KPIs, a sparkline from the trend.
- Insight strip: most-reported category, peak day, and major-event
  count computed client-side from the same response; each links to
  the Historical Explorer.
- Hero trend: daily bars with gridlines, date axis, on-chart peak
  label, hover/focus read-out, a toggleable dashed overlay of the
  previous period, and a screen-reader table. Bars activate to the
  Historical Explorer.
- Severity distribution uses the canonical bands (critical ≥ 8.5,
  high ≥ 6.5, moderate ≥ 4.5, low ≥ 2.5, minimal < 2.5) plus an
  explicit unassessed count from `statistics.summary.severity_bands`,
  shown as a stacked bar with values still printed in ranked rows.
- Distributions (ranked rows with rank, value, share and, for
  categories, change chips): categories, countries, sources
  (distinct events covered — not credibility), most-mentioned actors
  (reporting coverage — not importance).

## Drill-downs

Country bars open Country Intelligence for that country
(`#/country/{code}`); actor names open Entities with the actor
selected; category/source bars, insights and the page actions open
the Historical Explorer for record-level work.

## Integrity rules

Reporting volume is labelled as coverage, never incident frequency;
occurrence time is stated on the page; events without occurrence
time are excluded by the explorer rather than re-dated. No
predictive analytics; comparisons are limited to the real
previous-period figures described above, with missing baselines
shown as "—".
