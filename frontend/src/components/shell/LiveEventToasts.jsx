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

  useEffect(() => {
    const arrival = feed.lastArrival;
    if (!arrival || shownKeys.current.has(arrival.key)) return;
    shownKeys.current.add(arrival.key);
    setToasts((current) => [arrival, ...current].slice(0, MAX_TOASTS));
    const timer = window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.key !== arrival.key));
      timers.current.delete(arrival.key);
    }, AUTO_DISMISS_MS);
    timers.current.set(arrival.key, timer);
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
    setToasts((current) => current.filter((toast) => toast.key !== key));
  };

  return (
    <div className="live-event-toasts">
      {toasts.map(({ key, event }) => (
        <div key={key} className="live-event-toast" role="alert" aria-live="assertive">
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
