import { useEffect, useRef, useState } from "react";

import { useRealtimeFeed } from "../../realtime/useRealtimeFeed";

const MAX_TOASTS = 3;
const AUTO_DISMISS_MS = 8000;

/**
 * "New event" alert toasts (Phase 5 follow-up).
 *
 * Whenever a genuinely new event is published live, a short toast
 * appears (title, country, importance). Clicking it opens the event;
 * it dismisses itself after a few seconds. Replayed missed events
 * after a reconnect never toast — the feed only marks live
 * `event_created` arrivals. This complements, and does not replace,
 * the notification centre in the header.
 */
export default function LiveEventToasts({ onOpenEvent }) {
  const feed = useRealtimeFeed();
  const [toasts, setToasts] = useState([]);
  const shownKeys = useRef(new Set());
  const timers = useRef(new Map());
  // Toasts the user is interacting with: auto-dismiss pauses while a
  // toast is hovered or holds keyboard focus (A11Y-02 — an element
  // must never be removed from under the user's focus or pointer).
  const pausedKeys = useRef(new Set());

  const scheduleDismiss = (key) => {
    const existing = timers.current.get(key);
    if (existing) window.clearTimeout(existing);
    const timer = window.setTimeout(() => {
      timers.current.delete(key);
      if (pausedKeys.current.has(key)) return; // safety net; pause clears timers too
      setToasts((current) => current.filter((toast) => toast.key !== key));
    }, AUTO_DISMISS_MS);
    timers.current.set(key, timer);
  };

  useEffect(() => {
    const arrival = feed.lastArrival;
    if (!arrival || shownKeys.current.has(arrival.key)) return;
    shownKeys.current.add(arrival.key);
    setToasts((current) => [arrival, ...current].slice(0, MAX_TOASTS));
    scheduleDismiss(arrival.key);
  }, [feed.lastArrival]);

  useEffect(
    () => () => {
      for (const timer of timers.current.values()) window.clearTimeout(timer);
      timers.current.clear();
    },
    []
  );

  if (!toasts.length) return null;

  const dismiss = (key) => {
    const timer = timers.current.get(key);
    if (timer) window.clearTimeout(timer);
    timers.current.delete(key);
    pausedKeys.current.delete(key);
    setToasts((current) => current.filter((toast) => toast.key !== key));
  };

  const pauseDismiss = (key) => {
    pausedKeys.current.add(key);
    const timer = timers.current.get(key);
    if (timer) window.clearTimeout(timer);
    timers.current.delete(key);
  };

  const resumeDismiss = (key) => {
    pausedKeys.current.delete(key);
    scheduleDismiss(key);
  };

  return (
    <div className="live-event-toasts">
      {toasts.map(({ key, event }) => (
        <div
          key={key}
          className="live-event-toast"
          role="status"
          aria-live="polite"
          onMouseEnter={() => pauseDismiss(key)}
          onMouseLeave={() => resumeDismiss(key)}
          onFocus={() => pauseDismiss(key)}
          onBlur={(blurEvent) => {
            if (!blurEvent.currentTarget.contains(blurEvent.relatedTarget)) resumeDismiss(key);
          }}
        >
          <span className="event-alert-indicator" aria-hidden="true" />
          <button
            type="button"
            className="live-event-open"
            onClick={() => {
              dismiss(key);
              onOpenEvent?.(event.id);
            }}
          >
            <strong>New event</strong>
            <span className="live-event-title">{event.title || "Untitled event"}</span>
            <span className="live-event-meta">
              {event.country || event.country_code || "Location unresolved"}
              {event.importance != null ? ` · importance ${event.importance}` : ""}
            </span>
          </button>
          <button
            type="button"
            className="live-event-dismiss"
            aria-label={`Dismiss alert for ${event.title || "new event"}`}
            onClick={() => dismiss(key)}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
