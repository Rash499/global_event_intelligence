import { useEffect, useRef, useState } from "react";

import {
  dismissNotification,
  markNotificationsRead,
  useRealtimeFeed,
} from "../../realtime/useRealtimeFeed";
import { Icon } from "./icons.jsx";

const STATUS_LABELS = {
  live: "Live",
  connecting: "Connecting",
  reconnecting: "Reconnecting",
  closed: "Live off",
  offline: "Offline",
};

const KIND_LABELS = {
  critical_alert: "Critical alert",
  new_event: "New event",
  update: "Update",
  verification_update: "Verification update",
};

/**
 * Header live indicator + notification centre (Phase 5 §6, §16).
 *
 * Status reflects the single shared WebSocket. Notifications are
 * meaningful events only (importance >= 7, deduplicated per event,
 * seeded from persisted history); read/dismiss state is local to
 * this browser because the platform has no per-user notification
 * accounts. Opening one navigates to the real event.
 */
export default function LiveStatus({ onOpenEvent }) {
  const feed = useRealtimeFeed();
  const [open, setOpen] = useState(false);
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (panelRef.current && !panelRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open ]);

  const toggle = () => {
    setOpen((value) => {
      if (!value) markNotificationsRead();
      return !value;
    });
  };

  const status = feed.status || "closed";
  const label = STATUS_LABELS[status] || "Live off";

  return (
    <div className="live-status" ref={panelRef}>
      <span className={`live-status-dot tone-${status}`} aria-hidden="true" />
      <span className="live-status-label">
        <span className="sr-only">Real-time feed: </span>
        {label}
      </span>
      <button
        type="button"
        className="live-status-bell"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={toggle}
        title="Notifications"
      >
        <Icon name="alerts" size={17} />
        <span className="sr-only">Notifications</span>
        {feed.unreadCount > 0 && (
          <span className="live-status-badge">{feed.unreadCount}</span>
        )}
      </button>
      {open && (
        <div className="live-status-panel" role="region" aria-label="Notifications">
          <div className="live-status-panel-head">
            <strong>Notifications</strong>
            <span>{feed.notifications.length} recent</span>
          </div>
          {feed.notifications.length === 0 ? (
            <p className="live-status-empty">
              No significant events yet. Critical and major events will appear here.
            </p>
          ) : (
            <ul className="live-status-list">
              {feed.notifications.map((item) => (
                <li key={item.id} className="live-status-item">
                  <button
                    type="button"
                    className="live-status-open"
                    onClick={() => {
                      setOpen(false);
                      onOpenEvent?.(item.event_id);
                    }}
                  >
                    <span className={`live-status-kind kind-${item.kind}`}>
                      {KIND_LABELS[item.kind] || "Event"}
                    </span>
                    <span className="live-status-title">{item.title}</span>
                    <span className="live-status-meta">
                      {item.country || item.country_code || "Unknown location"} · importance{" "}
                      {item.importance ?? "—"}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="live-status-dismiss"
                    aria-label={`Dismiss ${item.title}`}
                    onClick={() => dismissNotification(item.id)}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
