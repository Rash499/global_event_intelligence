self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data?.text() || "New event alert" };
  }
  const title = payload.title || "Global Event Intelligence";
  const severity = Number(payload.severity || 0);
  const options = {
    body: payload.body || "A monitored event has been updated.",
    tag: payload.topic || (payload.event_id ? `event-${payload.event_id}` : "event-alert"),
    renotify: severity >= 8.5,
    data: { url: payload.url || "/#/alerts" },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/#/alerts", self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
    const existing = clients.find((client) => client.url.startsWith(self.location.origin));
    if (existing) {
      existing.navigate(target);
      return existing.focus();
    }
    return self.clients.openWindow(target);
  }));
});
