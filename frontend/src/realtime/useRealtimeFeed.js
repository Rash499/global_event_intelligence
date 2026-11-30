import { useEffect, useRef, useState } from "react";

import {
  getRealtimeNotifications,
  getRealtimeUpdates,
  realtimeSocketUrl,
} from "../services/api.jsx";
import { EVENT_MESSAGE_TYPES, RealtimeClient, payloadToEvent } from "./client.js";

/**
 * Shared real-time feed (Phase 5 §13).
 *
 * A single module-level RealtimeClient serves every consumer: the
 * header status/notification centre, the map, and the event feed all
 * subscribe to the same connection and the same merged state, so
 * they can never disagree. Live state is deliberately kept *beside*
 * each view's fetched data — views merge it over their own rows
 * (preserving their filters, scroll and historical mode) instead of
 * the socket owning the list.
 */

const NOTIFICATION_MIN_IMPORTANCE = 7;
const MAX_LIVE_EVENTS = 300;
const MAX_NOTIFICATIONS = 50;
const DISMISSED_KEY = "gei:dismissed-notifications";

const listeners = new Set();
let client = null;
let state = {
  status: "closed",
  liveEvents: [], // event rows, newest first
  withdrawnIds: [], // event ids withdrawn live (views filter these out)
  liveVersion: 0, // increments on every accepted live change
  lastArrival: null, // newest event_created seen live (drives alert toasts)
  notifications: [],
  unreadCount: 0,
  lastSeq: 0,
};

function readDismissed() {
  try {
    return new Set(JSON.parse(window.localStorage.getItem(DISMISSED_KEY) || "[]"));
  } catch {
    return new Set();
  }
}

function writeDismissed(ids) {
  try {
    window.localStorage.setItem(DISMISSED_KEY, JSON.stringify([...ids].slice(-200)));
  } catch {
    /* storage unavailable: dismissal stays in-memory */
  }
}

let dismissedIds = readDismissed();
const readIds = new Set();

function emit() {
  state = { ...state };
  for (const listener of listeners) listener(state);
}

function notificationFromEvent(event, messageType) {
  const importance = event.importance ?? 0;
  if (importance < NOTIFICATION_MIN_IMPORTANCE) return null;
  const kind =
    importance >= 9
      ? "critical_alert"
      : messageType === "event_importance_changed"
        ? "update"
        : messageType === "event_updated" || messageType === "cluster_updated"
          ? "verification_update"
          : "new_event";
  return {
    id: `event-${event.id}`,
    kind,
    event_id: event.id,
    title: event.title,
    category: event.category,
    country: event.country,
    country_code: event.country_code,
    importance,
    confidence: event.confidence,
    status: event.event_state,
    updated_at: event.updated_at,
  };
}

function applyMessage(message, { recovered = false } = {}) {
  if (!EVENT_MESSAGE_TYPES.has(message.type)) return;
  const event = payloadToEvent(message.payload);
  if (!event) return;

  // Alert toasts fire only for genuinely new events arriving live —
  // never for updates, and never for missed events replayed during
  // reconnection recovery (those are history, not news).
  if (message.type === "event_created" && !recovered) {
    state.lastArrival = { event, key: `${event.id}:${event.realtime_seq ?? ""}` };
  }

  if (message.type === "event_withdrawn") {
    state.liveEvents = state.liveEvents.filter((row) => row.id !== event.id);
    state.withdrawnIds = [event.id, ...state.withdrawnIds.filter((id) => id !== event.id)].slice(0, 100);
  } else {
    const existing = state.liveEvents.findIndex((row) => row.id === event.id);
    if (existing >= 0) {
      state.liveEvents = state.liveEvents.map((row, index) =>
        index === existing ? { ...row, ...event } : row
      );
    } else {
      state.liveEvents = [event, ...state.liveEvents].slice(0, MAX_LIVE_EVENTS);
    }
  }
  state.liveVersion += 1;
  state.lastSeq = Math.max(state.lastSeq, Number(message.sequence || 0));

  const notification = notificationFromEvent(event, message.type);
  if (notification && !dismissedIds.has(notification.id)) {
    state.notifications = [
      notification,
      ...state.notifications.filter((item) => item.id !== notification.id),
    ].slice(0, MAX_NOTIFICATIONS);
  }
  state.unreadCount = state.notifications.filter(
    (item) => !readIds.has(item.id) && !dismissedIds.has(item.id)
  ).length;
  emit();
}

function ensureClient() {
  if (client) return client;
  // Test environments opt out of real sockets; unit tests inject
  // their own client through createRealtimeClientForTests below.
  if (typeof window !== "undefined" && window.__GEI_DISABLE_REALTIME__) {
    return null;
  }
  client = new RealtimeClient({
    url: realtimeSocketUrl(),
    onMessage: applyMessage,
    onStatus: (status) => {
      state.status = status;
      emit();
    },
    fetchMissed:
      typeof getRealtimeUpdates === "function"
        ? (sinceSeq) => getRealtimeUpdates(sinceSeq)
        : null,
  });
  client.connect();
  // Seed the notification centre from persisted history so it is
  // useful before the first live message arrives.
  if (typeof getRealtimeNotifications === "function") {
    getRealtimeNotifications({ min_importance: NOTIFICATION_MIN_IMPORTANCE })
      .then((data) => {
        const seeded = (data?.notifications || []).filter(
          (item) => !dismissedIds.has(item.id)
        );
        if (seeded.length && state.notifications.length === 0) {
          state.notifications = seeded.slice(0, MAX_NOTIFICATIONS);
          state.unreadCount = seeded.filter((item) => !readIds.has(item.id)).length;
          emit();
        }
      })
      .catch(() => {
        /* history is best-effort; the live feed still works */
      });
  }
  return client;
}

export function getRealtimeClient() {
  return ensureClient();
}

/** Force a missed-update catch-up (e.g. returning to live mode). */
export async function resyncRealtime() {
  const active = ensureClient();
  if (active) await active.recoverMissed();
}

export function dismissNotification(id) {
  dismissedIds.add(id);
  writeDismissed(dismissedIds);
  state.notifications = state.notifications.filter((item) => item.id !== id);
  state.unreadCount = state.notifications.filter((item) => !readIds.has(item.id)).length;
  emit();
}

export function markNotificationsRead() {
  for (const item of state.notifications) readIds.add(item.id);
  state.unreadCount = 0;
  emit();
}

export function useRealtimeFeed() {
  const [snapshot, setSnapshot] = useState(state);
  const subscriberRef = useRef(null);

  useEffect(() => {
    ensureClient();
    const listener = (next) => setSnapshot(next);
    subscriberRef.current = listener;
    listeners.add(listener);
    setSnapshot(state);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  return snapshot;
}

/** Test seam: replace the singleton with an injected client. */
export function __setRealtimeClientForTests(testClient) {
  client = testClient;
}

/** Test seam: feed one protocol message through the shared state. */
export function __applyRealtimeMessageForTests(message, options) {
  applyMessage(message, options);
}

export function __resetRealtimeStateForTests() {
  state = {
    status: "closed",
    liveEvents: [],
    withdrawnIds: [],
    liveVersion: 0,
    lastArrival: null,
    notifications: [],
    unreadCount: 0,
    lastSeq: 0,
  };
  dismissedIds = new Set();
  readIds.clear();
}
