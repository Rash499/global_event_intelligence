# Event Investigation

Status: `IMPLEMENTED`.

## Purpose

Take one event from "a dot on the map" to a full, source-backed
investigation: what happened, when, where exactly, how severe, how
well corroborated, who is involved, how it evolved, and what it
relates to.

## User-facing functionality

- Header: title, category, credibility badge (provenance indicator,
  explicitly not a truth judgement), location + precision.
- Metrics: severity, importance, priority (ranking), confidence —
  kept distinct everywhere; missing values show as "—"/unassessed.
- Confidence explanation rendered field-by-field
  (`ConfidenceExplanation`): summary, corroboration level,
  independent vs syndicated publisher counts, limitations,
  event-state reason.
- Summary and labelled AI assessment (model output, not ground truth).
- Timeline of changes; related events; entities mentioned.
- Sources: every reporting article with publisher, dates, tier,
  state-affiliation flags and `image_url` images (broken/absent
  images degrade silently, never broken-image placeholders).
- Likes and comments (signed-in users).

## Implementation

- Frontend: `components/workspace/EventInvestigation.jsx` +
  `components/event-details/` (`EventHeader`, `EventMetrics`,
  `EventLocation`, `EventEvolution`, `EventSources`). The map's
  intelligence panel reuses the same explanation component.
- Backend: `GET /api/events/{event_id}` (detail incl. `sources[]`,
  `timeline[]`, `relationships[]`, `entities[]`),
  `GET /api/intelligence/events/{event_id}/timeline|related|sources`,
  `GET /api/events/{event_id}/image` (SSRF-guarded image discovery),
  likes/comments in `api/interactions.py`.
- Detail is always gated on identity (`detail.id === selected.id`)
  so a previous event's data can never render under a new selection.

## Database and external dependencies

`events`, `event_articles`, `articles`, `event_timeline`,
`event_relationships`, `entities`, `event_entity_mentions`,
`event_likes`, `event_comments`. Provider metadata (tier, propaganda
risk, state affiliation) as catalogued — credibility ranks source
metadata and independent corroboration only
([../scoring-and-source-credibility.md](../scoring-and-source-credibility.md)).

## Tests

`MapIntelPanel.test.jsx` (incl. structured-explanation regression),
`EventCard`/`EventList` suites, backend API detail tests, E2E
map-click → full-details.

## Known limitations

- Investigation depth is bounded by collected reporting: events with
  no recorded sources say so explicitly (distinct from "source list
  not included").
- `ai_assessment` exists only where the optional AI path produced it.
