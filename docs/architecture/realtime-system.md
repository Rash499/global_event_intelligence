# Real-Time System (Phase 5)

How processed intelligence reaches the globe, feed and notification
centre in real time — and the guarantees (and honest limits) of that
delivery.

## Pipeline and publication lifecycle

```
collectors → normalization → intelligence processing → dedup/clustering
→ importance/confidence → persistence (commit) → sequence assignment
→ WebSocket publication → frontend shared state → globe/feed/panels
```

The rules that matter:

1. **Nothing is broadcast before it is processed and persisted.**
   Publication happens in `app/ingestion/service.py` strictly *after*
   the write transaction commits. Raw articles are never broadcast.
2. Inside the write transaction, each touched event gets the next
   global sequence from `realtime_state` (migration 14,
   `events.realtime_seq`). A published sequence therefore always
   refers to a committed row, and sequences are monotonic per
   database.
3. Changes are coalesced to **one message per event per cycle** and
   classified against the pre-recompute snapshot:
   `created`, `cluster_expanded` (article merged into an existing
   event), `updated` — refined to `event_importance_changed`,
   `event_status_changed`, or `event_location_corrected` when those
   specific fields moved.
4. Publication failures are counted (`publisher_metrics`) and logged;
   they never raise into ingestion.

## WebSocket protocol

Endpoint: `WS /api/realtime/ws` (through the Vite proxy in dev —
`ws: true` in `vite.config.ts`).

Every message is a versioned envelope:

```json
{
  "id": "unique-message-id",
  "type": "event_created",
  "schema_version": "1.0",
  "timestamp": "2026-11-29T00:00:00Z",
  "sequence": 123,
  "payload": { "event_id": 7, "event_sequence": 123, "title": "...", "...": "..." }
}
```

Types: `event_created`, `event_updated`, `event_importance_changed`,
`event_location_corrected`, `event_status_changed`,
`cluster_updated`, `event_withdrawn`, `system_health`, `heartbeat`,
plus client→server `ping`/`resume` and server replies
`pong`/`resume_ack`.

Payloads contain only the public event summary (title, category,
country, severity, importance, confidence, status, source counts,
timestamps, and coordinates **only when point-grade** — country-level
or unresolved locations always send `coordinates: null`; the client
never invents a position). No raw database documents, no internal
fields, no secrets.

### Connection lifecycle

* Server sends a `system_health` welcome with the connection id.
* Heartbeats flow both ways (server broadcast every 30s; client
  `ping` every 25s). A client silent for two intervals is probed,
  then dropped; a client receiving nothing for 75s reconnects.
* Reconnection uses exponential backoff (1s → 30s cap). On reconnect
  the client sends `resume`, then calls
  `GET /api/realtime/updates?since_seq=<last seen>` and applies the
  persisted messages in order — duplicates are suppressed by message
  id and by per-event sequence on both sides.
* **Scope honesty:** the hub (`app/realtime/hub.py`) is
  single-process. Broadcasts reach clients of *this* process only;
  multi-worker fan-out is not configured and is not claimed
  (`GET /api/realtime/health` says so in its payload).

## REST read models (all computed from stored records)

| Endpoint | Purpose |
| --- | --- |
| `GET /api/realtime/health` | connections, metrics, publisher counters, scope note |
| `GET /api/realtime/updates?since_seq=&limit=` | missed-update recovery, in sequence order |
| `GET /api/realtime/statistics` | active/critical/major/today, countries, categories, corroborated |
| `GET /api/realtime/heatmap?days=&category=&min_importance=` | weighted country heat (formula below) |
| `GET /api/realtime/notifications?min_importance=&limit=` | notification-worthy events (≥ threshold, deduped per event) |
| `GET /api/map/events?start=&end=` | historical window for the globe (overrides `days`) |

### Country heat formula

Per country, over **distinct events** in the window:

```
heat = Σ importance/10 × confidence × 0.5^(age_hours/48)
       × (1 + 0.1 × min(independent_sources, 5))
```

Each event counts once, so duplicated or syndicated reports can
never inflate a score; only *independent* corroboration adds weight.
The endpoint returns the formula text with the data.

## Frontend state management

* **One socket.** `src/realtime/client.js` (`RealtimeClient`) is the
  only connection; `src/realtime/useRealtimeFeed.js` holds a single
  module-level instance and shared state (status, live events,
  withdrawn ids, notifications, unread count). No component opens
  its own socket.
* Incoming messages are validated against the envelope and dropped
  if malformed; payloads are never trusted.
* Views merge live state over their own fetched data: the map
  replaces rows in place, prepends creations that pass the active
  filter context, and removes withdrawals; the event queue applies
  updates silently and collects *new* events behind a "show" pill so
  scroll and filters are never yanked. The header shows connection
  state and the notification centre. Country intelligence keeps its
  server-computed aggregates honest by debouncing a targeted API
  reload when live changes arrive — no client-side score estimates
  and no full page reload.
* **Historical mode** (map filter) fetches a stored `start`/`end`
  window using the selected as-of date and window length, then pauses
  live merging (held changes are counted, not applied). Playback,
  stepping and speed controls are intentionally omitted. Returning
  to Live runs missed-update recovery and refetches before live
  merging resumes.
* New arrivals get a short (~20s) arrival ring; nothing else
  animates continuously. Importance ≥ 7 keeps its established ring.

## Notifications

In-app only (no chatbot, no external push). Sources: live messages
and a history seed from `/api/realtime/notifications`, both filtered
to importance ≥ 7 and deduplicated per event. Separately, a short
toast alerts whenever a genuinely new event is published live
(`LiveEventToasts`): it names the event, opens it on click, and
auto-dismisses; replayed missed events after a reconnect never
toast. Collection (`POST /api/ingestion/run`, the Collect button)
is available to any signed-in user — not administrator-only — with
the single-run lock and rate limit unchanged. Kinds: `critical_alert`
(≥ 9), `new_event`, `update`, `verification_update`. Read/dismiss
state is stored locally (`localStorage`) because the platform has no
per-user notification accounts; dismissals persist across sessions
on that browser. Opening a notification opens the real event.

## Failure behaviour

* Collector/AI/database failures stay inside their existing guarded
  paths; the socket layer adds no new way to crash ingestion.
* Socket send failures disconnect only that client. Invalid client
  frames are ignored. Invalid coordinates and unresolved locations
  produce no markers, in payloads and in the UI alike.
* If the socket is down, the UI shows the state honestly
  (Connecting/Reconnecting/Live off) and the REST views keep working;
  recovery replays missed sequences instead of refetching everything.

## Performance notes

Measured locally (see `backend/tests/test_realtime.py`): statistics,
heatmap and updates over 5,000 stored events complete in well under
the 5s smoke bound (typically < 0.5s total). Frontend merging is
linear in the visible list; live prepends are capped (100 map, 300
state). Polling is used only as the recovery path, never as the
primary transport.

## Adding a new real-time event type

1. Add the type to the publisher's classification in
   `app/realtime/publisher.py` (keep payloads summary-only).
2. Add it to `EVENT_MESSAGE_TYPES` in `src/realtime/client.js` and
   handle it in `useRealtimeFeed`/`mergeLiveMessages`.
3. Bump `schema_version` only for breaking envelope changes; add
   tests on both sides (backend message shape, frontend validation).
4. Never publish before persistence, and never include raw rows.
