import { useEffect } from "react";

export default function CriticalAlertToast({ alert, onDismiss, onOpen }) {
  useEffect(() => {
    if (!alert) return undefined;
    const timeout = window.setTimeout(onDismiss, 10000);
    return () => window.clearTimeout(timeout);
  }, [alert, onDismiss]);
  if (!alert) return null;
  return (
    <div className="event-alert alert-critical-toast" role="alert" aria-live="assertive">
      <span className="event-alert-indicator" aria-hidden="true" />
      <button type="button" className="ws-link" onClick={() => onOpen?.(alert.event_id)}>
        Critical alert: {alert.event_title || alert.title || "New event"}
      </button>
      <button type="button" aria-label="Dismiss critical alert notification" onClick={onDismiss}>×</button>
    </div>
  );
}
