/**
 * Real-time connection manager (Phase 5).
 *
 * One shared WebSocket for the whole application: components never
 * open their own sockets. The client owns connection state,
 * heartbeat, reconnection with exponential backoff, duplicate
 * protection and missed-event recovery (on reconnect it asks the
 * injected `fetchMissed` for persisted changes after the last seen
 * sequence and replays them through the same handler, so ordering
 * and dedup rules apply identically).
 *
 * Incoming payloads are never trusted: every message must match the
 * versioned envelope and event payloads must carry a numeric
 * event_id, or they are dropped.
 */

export const REALTIME_SCHEMA_VERSION = "1.0";

export const EVENT_MESSAGE_TYPES = new Set([
  "event_created",
  "event_updated",
  "event_importance_changed",
  "event_location_corrected",
  "event_status_changed",
  "cluster_updated",
  "event_withdrawn",
]);

const MAX_SEEN_IDS = 512;
const MAX_SEEN_EVENT_SEQS = 512;

export function validateRealtimeMessage(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (typeof raw.type !== "string" || !raw.type) return null;
  if (raw.schema_version !== REALTIME_SCHEMA_VERSION) return null;
  if (!raw.payload || typeof raw.payload !== "object") return null;
  if (EVENT_MESSAGE_TYPES.has(raw.type)) {
    const eventId = Number(raw.payload.event_id);
    if (!Number.isFinite(eventId)) return null;
  }
  return raw;
}

/** Map a protocol payload onto the event-row shape the views use. */
export function payloadToEvent(payload) {
  if (!payload || typeof payload !== "object") return null;
  const eventId = Number(payload.event_id);
  if (!Number.isFinite(eventId)) return null;
  return {
    id: eventId,
    title: payload.title ?? null,
    summary: payload.summary ?? null,
    category: payload.category ?? null,
    country: payload.country ?? null,
    country_code: payload.country_code ?? null,
    severity: payload.severity ?? null,
    importance: payload.importance ?? null,
    importance_score: payload.importance ?? null,
    confidence: payload.confidence ?? null,
    event_state: payload.status ?? null,
    status: payload.status ?? null,
    source_count: payload.source_count ?? 0,
    independent_source_count: payload.independent_source_count ?? 0,
    location_precision: payload.location_precision ?? null,
    latitude: payload.coordinates?.lat ?? null,
    longitude: payload.coordinates?.lng ?? null,
    occurred_at: payload.occurred_at ?? null,
    updated_at: payload.updated_at ?? null,
    realtime_seq: payload.event_sequence ?? null,
  };
}

/**
 * Merge live protocol messages into a list of event rows.
 * Updates replace in place (scroll position and ordering survive),
 * creations prepend, withdrawals remove. Pure and idempotent:
 * applying the same message twice changes nothing.
 */
export function mergeLiveMessages(items, messages) {
  let rows = Array.isArray(items) ? [...items] : [];
  const indexById = new Map(rows.map((row, index) => [row.id, index]));
  for (const message of messages || []) {
    if (!message || !EVENT_MESSAGE_TYPES.has(message.type)) continue;
    const event = payloadToEvent(message.payload);
    if (!event) continue;
    if (message.type === "event_withdrawn") {
      rows = rows.filter((row) => row.id !== event.id);
      indexById.delete(event.id);
      continue;
    }
    const existingIndex = indexById.get(event.id);
    if (existingIndex != null && rows[existingIndex]) {
      rows[existingIndex] = { ...rows[existingIndex], ...event };
    } else if (message.type === "event_created" || existingIndex == null) {
      rows.unshift(event);
      for (const [id, index] of indexById) indexById.set(id, index + 1);
      indexById.set(event.id, 0);
    }
  }
  return rows;
}

export class RealtimeClient {
  constructor({
    url,
    onMessage,
    onStatus,
    fetchMissed,
    socketFactory,
    pingIntervalMs = 25000,
    staleAfterMs = 75000,
    baseDelayMs = 1000,
    maxDelayMs = 30000,
  } = {}) {
    this.url = url;
    this.onMessage = onMessage || (() => {});
    this.onStatus = onStatus || (() => {});
    this.fetchMissed = fetchMissed || null;
    this.socketFactory =
      socketFactory ||
      ((socketUrl) => {
        if (typeof WebSocket === "undefined") throw new Error("WebSocket unavailable");
        return new WebSocket(socketUrl);
      });
    this.pingIntervalMs = pingIntervalMs;
    this.staleAfterMs = staleAfterMs;
    this.baseDelayMs = baseDelayMs;
    this.maxDelayMs = maxDelayMs;

    this.status = "closed";
    this.socket = null;
    this.lastSeq = 0;
    this.attempt = 0;
    this.hasConnected = false;
    this.closedByUser = false;
    this.seenMessageIds = new Map();
    this.seenEventSeqs = new Map();
    this.timers = { reconnect: null, ping: null, stale: null };
  }

  setStatus(status) {
    if (this.status === status) return;
    this.status = status;
    try {
      this.onStatus(status);
    } catch {
      /* a broken observer must not break the connection */
    }
  }

  connect() {
    if (this.socket || this.status === "connecting" || this.status === "live") return;
    this.closedByUser = false;
    this.setStatus(this.hasConnected ? "reconnecting" : "connecting");
    let socket;
    try {
      socket = this.socketFactory(this.url);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.socket = socket;
    socket.onopen = () => this.handleOpen();
    socket.onmessage = (event) => this.handleRaw(event?.data);
    socket.onerror = () => {
      try {
        socket.close();
      } catch {
        /* already closing */
      }
    };
    socket.onclose = () => this.handleClose();
  }

  async handleOpen() {
    const reconnected = this.hasConnected;
    this.hasConnected = true;
    this.attempt = 0;
    this.setStatus("live");
    this.armHeartbeat();
    if (reconnected) {
      this.send({ type: "resume", last_seq: this.lastSeq });
      await this.recoverMissed();
    }
  }

  async recoverMissed() {
    if (!this.fetchMissed) return;
    try {
      const result = await this.fetchMissed(this.lastSeq);
      const messages = Array.isArray(result?.messages) ? result.messages : [];
      for (const message of messages) this.deliver(message, { recovered: true });
      if (Number.isFinite(result?.latest_seq)) {
        this.lastSeq = Math.max(this.lastSeq, result.latest_seq);
      }
    } catch {
      /* recovery is best-effort; live delivery continues regardless */
    }
  }

  handleRaw(data) {
    let parsed = data;
    if (typeof data === "string") {
      try {
        parsed = JSON.parse(data);
      } catch {
        return; // unparseable frames are dropped, never trusted
      }
    }
    this.deliver(parsed);
  }

  deliver(raw, { recovered = false } = {}) {
    const message = validateRealtimeMessage(raw);
    if (!message) return false;
    if (message.id) {
      if (this.seenMessageIds.has(message.id)) return false;
      this.remember(this.seenMessageIds, message.id);
    }
    if (EVENT_MESSAGE_TYPES.has(message.type)) {
      const eventId = Number(message.payload.event_id);
      const seq = Number(message.sequence ?? message.payload.event_sequence ?? 0);
      if (seq > 0) {
        const lastForEvent = this.seenEventSeqs.get(eventId) || 0;
        if (seq <= lastForEvent) return false; // duplicate or stale
        this.remember(this.seenEventSeqs, eventId, seq);
        this.lastSeq = Math.max(this.lastSeq, seq);
      }
    }
    this.armStaleTimer();
    try {
      this.onMessage(message, { recovered });
    } catch {
      /* a broken consumer must not break the connection */
    }
    return true;
  }

  remember(map, key, value = true) {
    map.set(key, value);
    const cap = map === this.seenMessageIds ? MAX_SEEN_IDS : MAX_SEEN_EVENT_SEQS;
    while (map.size > cap) map.delete(map.keys().next().value);
  }

  send(payload) {
    if (!this.socket || this.socket.readyState !== 1) return false;
    try {
      this.socket.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  armHeartbeat() {
    this.clearTimer("ping");
    this.timers.ping = setInterval(() => {
      if (!this.send({ type: "ping" })) return;
    }, this.pingIntervalMs);
    this.armStaleTimer();
  }

  armStaleTimer() {
    this.clearTimer("stale");
    this.timers.stale = setTimeout(() => {
      // No traffic for too long: the socket is presumed dead.
      try {
        this.socket?.close();
      } catch {
        /* already closing */
      }
    }, this.staleAfterMs);
  }

  handleClose() {
    this.socket = null;
    this.clearTimer("ping");
    this.clearTimer("stale");
    if (this.closedByUser) {
      this.setStatus("closed");
      return;
    }
    this.setStatus("reconnecting");
    this.scheduleReconnect();
  }

  scheduleReconnect() {
    if (this.closedByUser) return;
    this.clearTimer("reconnect");
    const delay = Math.min(this.maxDelayMs, this.baseDelayMs * 2 ** this.attempt);
    this.attempt += 1;
    this.timers.reconnect = setTimeout(() => this.connect(), delay);
  }

  clearTimer(name) {
    if (this.timers[name]) {
      clearTimeout(this.timers[name]);
      clearInterval(this.timers[name]);
      this.timers[name] = null;
    }
  }

  close() {
    this.closedByUser = true;
    for (const name of Object.keys(this.timers)) this.clearTimer(name);
    try {
      this.socket?.close();
    } catch {
      /* already closing */
    }
    this.socket = null;
    this.setStatus("closed");
  }
}
