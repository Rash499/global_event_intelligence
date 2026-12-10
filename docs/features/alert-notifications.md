

### Web Push setup from the workspace

Sign in and open Alerts → Notification channels → Web Push → **Enable Web Push on this browser**. Grant the browser notification permission. The app requests the public VAPID key from `GET /api/alerts/web-push/public-key`, creates a browser subscription through the registered service worker, and stores that subscription in the signed-in user's channel configuration. The VAPID private key is generated once and persisted server-side; it is not returned by the key endpoint or channel-list API. Use **Unsubscribe** to remove this browser subscription. Expired push endpoints returning HTTP 404/410 disable the channel. Push notification clicks navigate to the related event when the alert has an event ID, otherwise to the alerts view.

Channel configuration uses individual fields in the Alerts UI, including quiet-hours boundaries and the browser's IANA timezone by default. Quiet-hour deferred notifications are retried by the process-local scheduler; multiple deferred alerts currently result in separate sends rather than a grouped message.
