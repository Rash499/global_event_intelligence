# Situation Intelligence (Phase 2)

A **situation** groups DISTINCT events that are developing together —
the research report's governing example: demonstrations in a city,
transport disruption in the same region, a government emergency
announcement, protests in nearby cities, connectivity loss and police
deployments should surface as **one developing situation**, not six
unrelated events. Events are *linked, never merged*: each keeps its
own identity, sources, scores and investigation page.

## Lifecycle

`emerging → developing → escalating / stabilizing → monitoring →
resolved`. Status suggestions are explainable (`status_reason`):
silence is **monitoring, never resolved** — a drop in coverage is not
evidence of resolution. Analyst-set `monitoring`/`resolved` are never
overridden by re-discovery.

## Discovery

`POST /api/situations/discover` (signed-in) groups the last N days of
events (default 14) using:

- the explainable event matcher (`compare_events`: same/related/
  similar decisions with per-signal evidence), and
- a shared-actor rule (same actor, same country, within 7 days) that
  links across categories — the six-events pattern.

Groups are unioned transitively; groups overlapping an existing
situation update it and record `new_events`, `geographic_expansion`
and `new_actors` history entries. Re-runs are idempotent. Every
member stores its link relationship, confidence and reason.

## Analyst corrections (all audited in `situation_history`)

Create manually, attach/detach events, change status, merge (source
is archived via `merged_into_id`), split a proper subset into a new
situation, and add notes. Mutations require `require_user`; reads are
public like other intelligence reads.

## API

`GET /api/situations` (status/country/q filters) ·
`GET /api/situations/{id}` (events, actors, timeline, source
coverage, geographic extent incl. bbox, notes, history) ·
`POST /api/situations/discover` · `POST /api/situations` ·
`PATCH /api/situations/{id}` · `POST /api/situations/{id}/events` ·
`POST /api/situations/{id}/merge` · `POST /api/situations/{id}/split` ·
`POST /api/situations/{id}/notes`

## Frontend

**Situations** view (routable page; entry point is the Overview “Situations” panel — the navigation rail is deliberately capped at 10 destinations / 3 groups on master, so Phase 2 adds no rail item): discovery, status filter,
timeline, related events with link reasons, related actors, source
coverage, geographic extent, audited analyst actions and notes.
Member events open in Event Investigation; "View events on map"
jumps to the map workspace.

## Limitations / next

No automatic situation *summarisation by LLM* (summaries are
structured and evidence-linked by construction); situation polygons
are country lists + event bbox, not admin boundaries (Phase 5);
situation-based alerts arrive with Phase 10 watchlists.
