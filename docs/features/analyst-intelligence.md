# Actor, Claim and Case Intelligence (Phases 3, 4, 9)

## Phase 3 — Relationships with verification states
Every extracted relationship starts **inferred**; an analyst can mark
it **confirmed** or **disputed** (`PATCH /api/entity-relationships/{id}`,
signed-in). `GET /api/entities/{id}/graph` returns the one-hop graph
(nodes/edges with confidence, evidence text, verification state,
temporal validity). The Entities view renders it as a deterministic
SVG graph — solid edge = confirmed, dashed = inferred, dotted =
disputed — and each relationship row carries its state with an
analyst select. No relationship is created without stored evidence.

## Phase 4 — Claim-level verification
Quantified claims (deaths, injuries, displaced, magnitude) are
extracted from event-linked articles only where a number is
grammatically bound to its measure, each with its exact passage
(`POST /api/events/{id}/claims/extract`, idempotent). Cross-article
agreement produces a *suggestion* (corroborated / disputed /
unverified); the analyst's recorded state
(`PATCH /api/claims/{id}`) is authoritative and is never overwritten
by the suggestion. Claim state, source reliability and event
confidence are separate fields throughout. Event Investigation
shows claims, passages, publishers, suggestions and state controls.

## Phase 9 — Investigation cases
Owner-scoped cases (`/api/cases`, sign-in required; another user's
case returns 404 — the SEC-01 rule) referencing events, situations,
entities and claims by id. Items hydrate to live titles/status, so
cases never go stale. Cases view (Overview entry point): create,
close/reopen, delete, add/remove items, open member events.
