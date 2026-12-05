# Country Intelligence

Status: `IMPLEMENTED`.

## Purpose

Aggregate collected reporting per country into an analyst view:
how much is being reported, how severe, from how many independent
publishers, how it moves over time, and where the assessment is thin.

## User-facing functionality

- Country indicators list → per-country detail (clicking renders
  that country's data only; switching replaces, never stacks). The
  list has a client-side country search ("Search a country — e.g.
  'Japan'") and deep-links as `#/country/{code}?name=…`; the list
  itself is `#/countries`.
- **Country comparison**: tick up to three countries in the list to
  compare them in one panel on the same period's server-computed
  metrics (events, mean/max severity, developing, 7d vs previous
  7d) with a coverage caveat; null severities show "—".
- Risk header: stored events, articles, publishers, 24h/7d movement.
- **Severity distribution**: critical (≥ 8.5), high (≥ 6.5),
  moderate (≥ 4.5), low (≥ 2.5), minimal, and **unassessed** — the
  six bands sum to `total_events`; unassessed is never folded into
  "low".
- Weighted instability indicator with component and coverage detail,
  presented with a semicircle gauge of the existing 0–100 score
  alongside its printed stats (descriptive, not a forecast).
- The country's events (from the same filtered window as the map),
  top categories, highest severity, located vs country-level counts.
- Historical trend views per country.

## Implementation

- Frontend: `components/workspace/CountriesView.jsx` (selections
  normalized to canonical ISO codes; the page waits for data *for
  the selected code* before leaving the loading state).
- Backend: `GET /api/countries/{code}`, `.../intelligence`
  (`api/countries.py`), `GET /api/countries/{code}/risk` and
  `GET /api/countries` (`api/intelligence.py`), history under
  `/api/intelligence/countries/history`.

## Database and external dependencies

`events` + `articles` aggregation per `country_code`; digest
snapshots cache expensive aggregates
([../digest-cache.md](../digest-cache.md)). Methodology:
[../country-instability-score.md](../country-instability-score.md).

## Tests

`CountriesView.test.jsx` with real digest-shaped payloads; backend
risk/severity-distribution tests (`test_api.py`).

## Known limitations

- Country figures describe **collected reporting**, not real-world
  incidence; thin coverage is surfaced (publishers, unassessed
  counts) rather than smoothed over.
- Country-level events use display anchors for plotting; their dots
  are never incident locations.
