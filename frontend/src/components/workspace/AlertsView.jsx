import { useEffect, useState } from "react";

import {
  createAlertRule,
  deleteAlertRule,
  dismissAnomaly,
  getAlertRules,
  getAlerts,
  getAlertPreferences,
  updateAlertPreferences,
  getAnomalies,
  getAlertDiagnostics,
  previewAlertRule,
  patchAlertRule,
  snoozeAlert,
  muteAlertRule,
  getAlertChannels,
  getWebPushPublicKey,
  saveAlertChannel,
  testAlertChannel,
  updateAlertStatus,
} from "../../services/api.jsx";
import { formatDateTime } from "../../services/dateFormat.jsx";
import { formatNumber, severityColour } from "../../services/format.jsx";
import useApiResource from "../../hooks/useApiResource";
import { Badge, Empty, ErrorState, Explain, Loading, Panel, SourceNote, Toolbar } from "./primitives.jsx";

const STATUSES = ["new", "acknowledged", "resolved", "dismissed"];
const CHANNEL_FIELDS = {
  ntfy: [{ key: "topic_url", label: "Topic URL", type: "url", required: true }, { key: "token", label: "Access token", type: "password" }],
  telegram: [{ key: "bot_token", label: "Bot token", type: "password", required: true }, { key: "chat_id", label: "Chat ID", type: "text", required: true }],
  webhook: [{ key: "url", label: "HTTPS webhook URL", type: "url", required: true }, { key: "secret", label: "Bearer secret", type: "password" }],
  smtp: [{ key: "host", label: "SMTP host", type: "text", required: true }, { key: "port", label: "Port", type: "number", required: true }, { key: "from", label: "From address", type: "email", required: true }, { key: "to", label: "To address", type: "email", required: true }, { key: "username", label: "Username", type: "text" }, { key: "password", label: "Password", type: "password" }],
};
const CHANNEL_DEFAULTS = { ntfy: { topic_url: "", token: "" }, telegram: { bot_token: "", chat_id: "" }, webhook: { url: "", secret: "" }, smtp: { host: "", port: 587, from: "", to: "", username: "", password: "", starttls: true } };

const blankRule = {
  name: "", country_code: "", country_codes: [], category: "", subcategory: "",
  min_severity: "", min_confidence: "", min_importance: "", min_magnitude: "", keywords: "", exclude_keywords: "",
  latitude: "", longitude: "", radius_km: "", min_corroboration: "", min_source_tier: "",
  allow_low_tier_source: false, quiet_hours: "", event_state: "", entity: "",
};
const COUNTRY_OPTIONS = ["LK", "IN", "PK", "BD", "US", "GB", "UA", "RU", "IL", "PS", "IR", "CN", "JP", "KR", "TW", "TR", "SY", "LB", "YE", "SD", "ET", "NG", "SO", "MM", "TH", "ID", "PH", "AU", "FR", "DE", "PL", "BR", "MX", "CA", "EG", "ZA"];
const toRulePayload = (draft) => ({
  name: draft.name.trim(), country_code: draft.country_code || undefined, country_codes: draft.country_codes.length ? draft.country_codes : undefined,
  category: draft.category || undefined, subcategory: draft.subcategory || undefined,
  min_severity: draft.min_severity === "" ? undefined : Number(draft.min_severity),
  min_confidence: draft.min_confidence === "" ? undefined : Number(draft.min_confidence),
  min_importance: draft.min_importance === "" ? undefined : Number(draft.min_importance),
  min_magnitude: draft.min_magnitude === "" ? undefined : Number(draft.min_magnitude),
  keywords: draft.keywords || undefined, exclude_keywords: draft.exclude_keywords || undefined,
  latitude: draft.latitude === "" ? undefined : Number(draft.latitude), longitude: draft.longitude === "" ? undefined : Number(draft.longitude),
  radius_km: draft.radius_km === "" ? undefined : Number(draft.radius_km),
  min_corroboration: draft.min_corroboration === "" ? undefined : Number(draft.min_corroboration),
  min_source_tier: draft.min_source_tier === "" ? undefined : Number(draft.min_source_tier),
  allow_low_tier_source: Boolean(draft.allow_low_tier_source), quiet_hours: draft.quiet_hours === "" ? undefined : Number(draft.quiet_hours),
  event_state: draft.event_state || undefined, entity: draft.entity || undefined,
});

function decodeVapidKey(value) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(padded + "=".repeat((4 - padded.length % 4) % 4));
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

export default function AlertsView({ onSelectEvent }) {
  const [status, setStatus] = useState("new");
  const [cursor, setCursor] = useState(null);
  const [alertSearch, setAlertSearch] = useState("");
  const [alertCountry, setAlertCountry] = useState("");
  const [alertCategory, setAlertCategory] = useState("");
  const alerts = useApiResource(() => getAlerts({ status, cursor: cursor || undefined, q: alertSearch || undefined,
    country: alertCountry || undefined, category: alertCategory || undefined, limit: 50 }),
  [status, cursor, alertSearch, alertCountry, alertCategory]);
  const preferences = useApiResource(() => getAlertPreferences(), []);
  const rules = useApiResource(() => getAlertRules(), []);
  const anomalies = useApiResource(() => getAnomalies(), []);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [draft, setDraft] = useState(blankRule);
  const [editingRuleId, setEditingRuleId] = useState(null);
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const diagnostics = useApiResource(() => getAlertDiagnostics(), []);
  const channels = useApiResource(() => getAlertChannels(), []);
  const [channelDraft, setChannelDraft] = useState({ channel: "ntfy", config: CHANNEL_DEFAULTS.ntfy, enabled: true, quiet_start: "", quiet_end: "", timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" });

  const mutateAlert = async (id, next) => {
    setBusy(id);
    setError("");
    setSuccess("");
    try {
      await updateAlertStatus(id, next);
      await alerts.reload();
      setSuccess(`Alert ${next}.`);
    } catch (caught) {
      setError(caught?.response?.data?.detail || "Updating the alert failed.");
    } finally {
      setBusy(null);
    }
  };

  const snooze = async (id) => {
    setBusy(id);
    try {
      await snoozeAlert(id, new Date(Date.now() + 60 * 60 * 1000).toISOString());
      await alerts.reload();
      setSuccess("Alert snoozed for one hour.");
    } catch (caught) {
      setError(caught?.response?.data?.detail || "Snoozing the alert failed.");
    } finally {
      setBusy(null);
    }
  };

  const editRule = (rule) => {
    setDraft({ ...blankRule, ...rule,
      country_code: rule.country_code || "", country_codes: Array.isArray(rule.country_codes) ? rule.country_codes : (typeof rule.country_codes === "string" ? JSON.parse(rule.country_codes || "[]") : []),
      min_severity: rule.min_severity == null ? "" : String(rule.min_severity), min_confidence: rule.min_confidence == null ? "" : String(rule.min_confidence),
      min_importance: rule.min_importance == null ? "" : String(rule.min_importance), min_magnitude: rule.min_magnitude == null ? "" : String(rule.min_magnitude),
      latitude: rule.latitude == null ? "" : String(rule.latitude), longitude: rule.longitude == null ? "" : String(rule.longitude),
      radius_km: rule.radius_km == null ? "" : String(rule.radius_km), min_corroboration: rule.min_corroboration == null ? "" : String(rule.min_corroboration),
      min_source_tier: rule.min_source_tier == null ? "" : String(rule.min_source_tier), quiet_hours: rule.quiet_hours == null ? "" : String(rule.quiet_hours),
    });
    setEditingRuleId(rule.id);
  };

  const toggleRule = async (rule) => {
    setBusy(`rule-${rule.id}`);
    try {
      await patchAlertRule(rule.id, { enabled: !rule.enabled });
      await rules.reload();
    } catch (caught) {
      setError(caught?.response?.data?.detail || "Updating the rule failed.");
    } finally {
      setBusy(null);
    }
  };

  const muteRule = async (id) => {
    setBusy(`rule-${id}`);
    try {
      await muteAlertRule(id, new Date(Date.now() + 60 * 60 * 1000).toISOString());
      setSuccess("Rule muted for one hour.");
    } catch (caught) {
      setError(caught?.response?.data?.detail || "Muting the rule failed.");
    } finally {
      setBusy(null);
    }
  };

  const removeRule = async (id) => {
    setBusy(`rule-${id}`);
    try {
      await deleteAlertRule(id);
      await rules.reload();
    } catch (caught) {
      setError(caught?.response?.data?.detail || "Deleting the rule failed.");
    } finally {
      setBusy(null);
    }
  };

  const addRule = async () => {
    if (draft.name.trim().length < 2) {
      setError("A rule needs a name of at least 2 characters.");
      return;
    }
    setBusy("rule-new");
    setError("");
    try {
      const payload = toRulePayload(draft);
      if (payload.country_code) payload.country_code = payload.country_code.toUpperCase();
      if (payload.country_codes) payload.country_codes = payload.country_codes.map((code) => code.toUpperCase());
      if (editingRuleId) await patchAlertRule(editingRuleId, payload);
      else await createAlertRule(payload);
      setDraft(blankRule);
      setEditingRuleId(null);
      await rules.reload();
    } catch (caught) {
      setError(caught?.response?.data?.detail || "Creating the rule failed.");
    } finally {
      setBusy(null);
    }
  };

  const changeSensitivity = async (sensitivity) => {
    setBusy("sensitivity");
    setError("");
    try {
      await updateAlertPreferences(sensitivity);
      await preferences.reload();
    } catch (caught) {
      setError(caught?.response?.data?.detail || "Updating alert sensitivity failed. Sign in to save this setting.");
    } finally {
      setBusy(null);
    }
  };

  useEffect(() => {
    if (draft.name.trim().length < 2) {
      setPreview(null);
      return undefined;
    }
    const timer = setTimeout(async () => {
      setPreviewLoading(true);
      try {
        const result = await previewAlertRule(toRulePayload(draft));
        setPreview(result);
      } catch {
        setPreview(null);
      } finally {
        setPreviewLoading(false);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [draft]);

  const saveChannel = async () => {
    setBusy("channel");
    try {
      for (const field of CHANNEL_FIELDS[channelDraft.channel] || []) {
        if (field.required && !String(channelDraft.config[field.key] || "").trim()) throw new Error(`${field.label} is required.`);
      }
      if (channelDraft.channel === "webhook" && !String(channelDraft.config.url || "").startsWith("https://")) throw new Error("Webhook URL must use HTTPS.");
      await saveAlertChannel(channelDraft);
      await channels.reload();
      setSuccess("Notification channel saved.");
    } catch (caught) {
      setError(caught?.response?.data?.detail || caught?.message || "Save a valid notification channel configuration.");
    } finally {
      setBusy(null);
    }
  };

  const enableWebPush = async () => {
    setBusy("web-push");
    setError("");
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        throw new Error("Web Push is not supported in this browser.");
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error(permission === "denied" ? "Notification permission was denied. Change it in browser settings to enable Web Push." : "Notification permission was not granted.");
      const registration = await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        const { public_key: publicKey } = await getWebPushPublicKey();
        subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeVapidKey(publicKey) });
      }
      await saveAlertChannel({ channel: "web_push", enabled: true, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", config: { subscription: subscription.toJSON() } });
      await channels.reload();
      setSuccess("Web Push notifications enabled for this browser.");
    } catch (caught) {
      setError(caught?.response?.data?.detail || caught?.message || "Could not enable Web Push.");
    } finally {
      setBusy(null);
    }
  };

  const disableWebPush = async (channel) => {
    setBusy("web-push");
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) await subscription.unsubscribe();
      await saveAlertChannel({ channel: "web_push", enabled: false, timezone: channel.timezone || "UTC", config: { subscription: null, vapid_private_key: "••••••" } });
      await channels.reload();
      setSuccess("Web Push notifications disabled for this browser.");
    } catch (caught) {
      setError(caught?.response?.data?.detail || caught?.message || "Could not disable Web Push.");
    } finally {
      setBusy(null);
    }
  };

  const testChannel = async (id) => {
    setBusy(`channel-${id}`);
    try {
      await testAlertChannel(id);
      setSuccess("Test notification sent.");
    } catch (caught) {
      setError(caught?.response?.data?.detail || "Test notification failed.");
    } finally {
      setBusy(null);
    }
  };

  const dismiss = async (id) => {
    setBusy(`anomaly-${id}`);
    try {
      await dismissAnomaly(id);
      await anomalies.reload();
    } catch (caught) {
      setError(caught?.response?.data?.detail || "Dismissing the anomaly failed.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="ws-view ws-alerts">
      <header className="ws-view-head">
        <div className="ws-title-block">
          <p className="eyebrow">ALERT CENTRE</p>
          <h1>Alerts & anomalies</h1>
          <p className="ws-subtitle">
            Rules evaluate stored events during collection. Anomalies compare the last period against a trailing
            baseline — both are signals to review, not confirmed incidents.
          </p>
        </div>
      </header>

      {error && <p className="ws-error-text" role="alert">{error}</p>}
      {success && <p className="ws-source-note tone-ok" role="status" aria-live="polite">{success}</p>}

      <Panel title="Alert sensitivity" eyebrow="ACCOUNT SETTING">
        <p className="ws-muted ws-small">Noise controls suppress repeats, stale events, low-importance items and sustained or fading stories.</p>
        <div className="ws-segmented" role="group" aria-label="Alert severity sensitivity">
          {[ ["critical_and_high", "Critical and high"], ["critical_only", "Critical only"] ].map(([value, label]) => (
            <button key={value} type="button" aria-pressed={(preferences.data?.sensitivity || "critical_and_high") === value} onClick={() => changeSensitivity(value)} disabled={busy === "sensitivity"}>{label}</button>
          ))}
        </div>
      </Panel>

      <div className="ws-grid-main-aside">
        <Panel title="Notification channels" eyebrow="OPTIONAL DELIVERY">
          <p className="ws-muted ws-small">Secret values are masked in channel responses. Web Push can be enrolled directly from this browser.</p>
          <div className="ws-form-grid">
            <label className="ws-field"><span>Channel type</span><select value={channelDraft.channel} onChange={(event) => setChannelDraft({ ...channelDraft, channel: event.target.value, config: CHANNEL_DEFAULTS[event.target.value] || {}, quiet_start: "", quiet_end: "" })}>
              {["ntfy", "telegram", "webhook", "web_push", "smtp"].map((name) => <option key={name} value={name}>{name}</option>)}
            </select></label>
            {channelDraft.channel === "web_push" ? <button type="button" className="ws-button" onClick={enableWebPush} disabled={busy === "web-push"}>Enable Web Push on this browser</button> : <>
              {(CHANNEL_FIELDS[channelDraft.channel] || []).map((field) => <label key={field.key} className="ws-field"><span>{field.label}</span><input type={field.type} required={field.required} value={channelDraft.config[field.key] ?? ""} onChange={(event) => setChannelDraft({ ...channelDraft, config: { ...channelDraft.config, [field.key]: field.type === "number" ? Number(event.target.value) : event.target.value } })} /></label>)}
              {channelDraft.channel === "smtp" && <label className="ws-field"><input type="checkbox" checked={Boolean(channelDraft.config.starttls)} onChange={(event) => setChannelDraft({ ...channelDraft, config: { ...channelDraft.config, starttls: event.target.checked } })} /><span>Use STARTTLS</span></label>}
              <label className="ws-field"><span>Quiet hours start</span><input type="time" value={channelDraft.quiet_start} onChange={(event) => setChannelDraft({ ...channelDraft, quiet_start: event.target.value })} /></label>
              <label className="ws-field"><span>Quiet hours end</span><input type="time" value={channelDraft.quiet_end} onChange={(event) => setChannelDraft({ ...channelDraft, quiet_end: event.target.value })} /></label>
              <label className="ws-field"><span>Timezone</span><input type="text" value={channelDraft.timezone} required onChange={(event) => setChannelDraft({ ...channelDraft, timezone: event.target.value })} /></label>
              <button type="button" className="ws-button" onClick={saveChannel} disabled={busy === "channel"}>Save channel</button>
            </>}
          </div>
          {channels.error ? <p className="ws-muted ws-small">Sign in to manage external channels.</p> : (channels.data?.items || []).map((channel) => <div key={channel.id} className="ws-alert-meta">
            <span>{channel.channel} · {channel.enabled ? "enabled" : "disabled"}</span>
            <button type="button" className="ws-button" onClick={() => testChannel(channel.id)} disabled={busy === `channel-${channel.id}`}>Send test</button>
            {channel.channel === "web_push" && channel.enabled && <button type="button" className="ws-button ws-button-quiet" onClick={() => disableWebPush(channel)} disabled={busy === "web-push"}>Unsubscribe</button>}
          </div>)}
        </Panel>
        <Panel title="Evaluation diagnostics" eyebrow="RECENT RUNS">
          {diagnostics.error ? <p className="ws-muted ws-small">Diagnostics unavailable.</p> : (diagnostics.data?.items || []).slice(0, 5).map((run) => <p key={run.id} className="ws-muted ws-small">
            {formatDateTime(run.started_at)} · {run.events_considered} events · {run.created} created · {run.updated} updated
          </p>)}
        </Panel>
      </div>

      <div className="ws-grid-main-aside">
        <Panel
          title="Triggered alerts"
          eyebrow={alerts.data?.by_status ? Object.entries(alerts.data.by_status).map(([key, value]) => `${value} ${key}`).join(" · ") : undefined}
          actions={
            <div className="ws-segmented ws-segmented-small" role="group" aria-label="Filter alerts by status">
              {STATUSES.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={status === option}
                  className={status === option ? "is-active" : ""}
                  onClick={() => { setStatus(option); setCursor(null); }}
                >
                  {option}
                </button>
              ))}
            </div>
          }
        >
          <div className="ws-form-grid" role="search" aria-label="Filter alerts">
            <label className="ws-field"><span>Search alerts</span><input value={alertSearch} onChange={(event) => { setAlertSearch(event.target.value); setCursor(null); }} /></label>
            <label className="ws-field"><span>Country</span><input maxLength={3} value={alertCountry} onChange={(event) => { setAlertCountry(event.target.value.toUpperCase()); setCursor(null); }} /></label>
            <label className="ws-field"><span>Category</span><input value={alertCategory} onChange={(event) => { setAlertCategory(event.target.value); setCursor(null); }} /></label>
          </div>
          {alerts.error ? (
            <ErrorState error={alerts.error} onRetry={alerts.reload} />
          ) : alerts.loading && !alerts.data ? (
            <Loading label="Loading alerts" />
          ) : (alerts.data?.items || []).length === 0 ? (
            <Empty title={`No ${status} alerts`}>
              Alerts appear when a stored event matches an enabled rule. Create a rule below, or check another status
              filter.
            </Empty>
          ) : (
            <ul className="ws-alert-list">
              {alerts.data.items.map((alert) => (
                <li key={alert.id} className={`tone-${alert.status}`}>
                  <div className="ws-alert-head">
                    <Badge tone={alert.status === "new" ? "danger" : "muted"}>{alert.status}</Badge>
                    <button
                      type="button"
                      className="ws-link"
                      onClick={() => alert.event_id && onSelectEvent?.({ id: alert.event_id })}
                    >
                      {alert.event_title || alert.title || `Alert #${alert.id}`}
                    </button>
                    {alert.event_severity != null && (
                      <Badge colour={severityColour(alert.event_severity)}>
                        severity {formatNumber(alert.event_severity, 1)}
                      </Badge>
                    )}
                  </div>
                  <div className="ws-alert-meta">
                    {alert.rule_name && <span>rule: {alert.rule_name}</span>}
                    {alert.occurrence_count > 1 && <Badge tone="warn">×{alert.occurrence_count} occurrences</Badge>}
                    {alert.peak_severity != null && <span>peak severity {formatNumber(alert.peak_severity, 1)}</span>}
                    {alert.matched_rules?.length > 0 && <span>matched rules: {alert.matched_rules.map((rule) => rule.name).join(", ")}</span>}
                    {alert.last_updated_at && <span>updated {formatDateTime(alert.last_updated_at)}</span>}
                    {alert.country_code && <span>{alert.country_code}</span>}
                    <span>{alert.triggered_at ? formatDateTime(alert.triggered_at) : "time unknown"}</span>
                  </div>
                  {alert.evidence && (
                    <Explain summary="Rule evidence">
                      <pre className="ws-pre">{JSON.stringify(alert.evidence, null, 2)}</pre>
                    </Explain>
                  )}
                  {alert.source_links?.length > 0 && <ul aria-label="Alert sources" className="ws-alert-sources">{alert.source_links.map((source, index) => <li key={`${source.url}-${index}`}><a href={source.url} target="_blank" rel="noreferrer">{source.title || source.publisher || source.url}</a></li>)}</ul>}
                  {((alert.updates?.length ? alert.updates : alert.evidence?.timeline) || []).length > 0 && (
                    <ol className="ws-alert-timeline" aria-label="Alert update timeline">
                      {(alert.updates?.length ? alert.updates : alert.evidence.timeline).map((entry, index) => <li key={`${entry.occurred_at || entry.at}-${index}`}>
                        <time>{(entry.occurred_at || entry.at) ? formatDateTime(entry.occurred_at || entry.at) : "time unknown"}</time> · {entry.trigger || (entry.triggers || []).join(", ")}
                      </li>)}
                    </ol>
                  )}
                  <div className="ws-alert-actions">
                    {alert.status !== "acknowledged" && (
                      <button type="button" className="ws-button" disabled={busy === alert.id} onClick={() => mutateAlert(alert.id, "acknowledged")}>
                        Acknowledge
                      </button>
                    )}
                    <button type="button" className="ws-button" disabled={busy === alert.id} onClick={() => snooze(alert.id)}>Snooze 1h</button>
                    {alert.status !== "resolved" && (
                      <button type="button" className="ws-button" disabled={busy === alert.id} onClick={() => mutateAlert(alert.id, "resolved")}>
                        Resolve
                      </button>
                    )}
                    {alert.status !== "dismissed" && (
                      <button type="button" className="ws-button ws-button-quiet" disabled={busy === alert.id} onClick={() => mutateAlert(alert.id, "dismissed")}>
                        Dismiss
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {alerts.data?.next_cursor && (
            <button type="button" className="ws-button" onClick={() => setCursor(alerts.data.next_cursor)} disabled={alerts.loading}>
              Load more alerts
            </button>
          )}
        </Panel>

        <div className="ws-stack">
          <Panel title="Detection rules" eyebrow="WHAT RAISES AN ALERT">
            {rules.error ? (
              <ErrorState error={rules.error} onRetry={rules.reload} />
            ) : (rules.data?.items || []).length === 0 ? (
              <p className="ws-muted ws-small">No rules configured. Without rules, no alerts will be raised.</p>
            ) : (
              <ul className="ws-rule-list">
                {rules.data.items.map((rule) => (
                  <li key={rule.id}>
                    <div>
                      <strong>{rule.name}</strong>
                      <div className="ws-muted ws-small">
                        {[
                          rule.country_code && `country ${rule.country_code}`,
                          rule.category && `category ${rule.category}`,
                          rule.subcategory && `subcategory ${rule.subcategory}`,
                          rule.min_severity != null && `severity ≥ ${rule.min_severity}`,
                          rule.min_confidence != null && `confidence ≥ ${rule.min_confidence}`,
                          rule.keywords && `keywords “${rule.keywords}”`,
                        ]
                          .filter(Boolean)
                          .join(" · ") || "no conditions — matches everything"}
                      </div>
                      <div className="ws-muted ws-small">{rule.stats?.fired ?? 0} fired · {rule.stats?.acknowledged ?? 0} acknowledged · {rule.stats?.dismissed ?? 0} dismissed · {rule.stats?.resolved ?? 0} resolved · precision {rule.stats?.precision == null ? "—" : `${Math.round(rule.stats.precision * 100)}%`}</div>
                      {rule.stats?.noisy && <p className="ws-error-text" role="status" aria-live="polite">Noisy rule — consider tightening (more than 70% dismissed across at least 10 alerts).</p>}
                    </div>
                    <div className="ws-alert-actions">
                      <button type="button" className="ws-button" onClick={() => editRule(rule)}>Edit</button>
                      <button type="button" className="ws-button" onClick={() => toggleRule(rule)} disabled={busy === `rule-${rule.id}`}>{rule.enabled ? "Disable" : "Enable"}</button>
                      <button type="button" className="ws-button" onClick={() => muteRule(rule.id)} disabled={busy === `rule-${rule.id}`}>Mute 1h</button>
                      <button type="button" className="ws-icon-button" onClick={() => removeRule(rule.id)} disabled={busy === `rule-${rule.id}`} aria-label={`Delete ${rule.name}`}>×</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="ws-form-grid">
              <label className="ws-field"><span>Name</span><input required minLength={2} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Severe events in Japan" /></label>
              <label className="ws-field ws-field-narrow"><span>Country code (legacy)</span><input maxLength={2} value={draft.country_code} onChange={(event) => setDraft({ ...draft, country_code: event.target.value.toUpperCase() })} placeholder="JP" /></label>
              <label className="ws-field"><span>Countries (multi-select)</span><select multiple value={draft.country_codes} onChange={(event) => setDraft({ ...draft, country_codes: Array.from(event.target.selectedOptions, (option) => option.value) })} aria-label="Countries multi-select">{COUNTRY_OPTIONS.map((code) => <option key={code} value={code}>{code}</option>)}</select></label>
              <label className="ws-field"><span>Category</span><input value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })} placeholder="natural_disaster" /></label>
              <label className="ws-field"><span>Subcategory</span><input value={draft.subcategory} onChange={(event) => setDraft({ ...draft, subcategory: event.target.value })} /></label>
              <label className="ws-field"><span>Event state</span><input value={draft.event_state} onChange={(event) => setDraft({ ...draft, event_state: event.target.value })} /></label>
              <label className="ws-field"><span>Entity name</span><input value={draft.entity} onChange={(event) => setDraft({ ...draft, entity: event.target.value })} /></label>
              <label className="ws-field"><span>Keywords (comma-separated)</span><input value={draft.keywords} onChange={(event) => setDraft({ ...draft, keywords: event.target.value })} placeholder="evacuation, tsunami" /></label>
              <label className="ws-field"><span>Exclude keywords</span><input value={draft.exclude_keywords} onChange={(event) => setDraft({ ...draft, exclude_keywords: event.target.value })} /></label>
              <label className="ws-field"><span>Minimum severity</span><input type="number" min="0" max="10" step="0.5" value={draft.min_severity} onChange={(event) => setDraft({ ...draft, min_severity: event.target.value })} /></label>
              <label className="ws-field"><span>Minimum confidence</span><input type="number" min="0" max="1" step="0.05" value={draft.min_confidence} onChange={(event) => setDraft({ ...draft, min_confidence: event.target.value })} /></label>
              <label className="ws-field"><span>Minimum importance</span><input type="number" min="0" max="100" value={draft.min_importance} onChange={(event) => setDraft({ ...draft, min_importance: event.target.value })} /></label>
              <label className="ws-field"><span>Minimum magnitude</span><input type="number" min="0" max="10" value={draft.min_magnitude} onChange={(event) => setDraft({ ...draft, min_magnitude: event.target.value })} /></label>
              <label className="ws-field"><span>Minimum corroboration</span><input type="number" min="1" value={draft.min_corroboration} onChange={(event) => setDraft({ ...draft, min_corroboration: event.target.value })} /></label>
              <label className="ws-field"><span>Maximum source tier</span><select value={draft.min_source_tier} onChange={(event) => setDraft({ ...draft, min_source_tier: event.target.value })}><option value="">Any tier</option><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4</option></select></label>
              <label className="ws-field"><span>Radius center latitude</span><input type="number" min="-90" max="90" step="any" value={draft.latitude} onChange={(event) => setDraft({ ...draft, latitude: event.target.value })} /></label>
              <label className="ws-field"><span>Radius center longitude</span><input type="number" min="-180" max="180" step="any" value={draft.longitude} onChange={(event) => setDraft({ ...draft, longitude: event.target.value })} /></label>
              <label className="ws-field"><span>Radius (km)</span><input type="number" min="0.1" max="20000" step="any" value={draft.radius_km} onChange={(event) => setDraft({ ...draft, radius_km: event.target.value })} /></label>
              <label className="ws-field"><span>Rule quiet hours</span><input type="number" min="0" max="720" value={draft.quiet_hours} onChange={(event) => setDraft({ ...draft, quiet_hours: event.target.value })} /></label>
              <label className="ws-field"><input type="checkbox" checked={draft.allow_low_tier_source} onChange={(event) => setDraft({ ...draft, allow_low_tier_source: event.target.checked })} /><span>Allow low-tier sources</span></label>
              <button type="button" className="ws-button" onClick={addRule} disabled={busy === "rule-new"}>
                {editingRuleId ? "Save rule" : "Add rule"}
              </button>
              {editingRuleId && <button type="button" className="ws-button ws-button-quiet" onClick={() => { setEditingRuleId(null); setDraft(blankRule); }}>Cancel edit</button>}
            </div>
            <div className="ws-muted ws-small" role="status" aria-live="polite">
              {previewLoading ? "Previewing matching events…" : preview ? `Live preview: would have matched ${preview.would_match} events in the last 7 days; ${preview.would_pass_noise_gates} pass alert gates.` : "Enter a rule name to preview the last 7 days."}
            </div>
          </Panel>

          <Panel title="Anomalies" eyebrow="DEVIATIONS FROM BASELINE">
            {anomalies.error ? (
              <ErrorState error={anomalies.error} onRetry={anomalies.reload} />
            ) : (anomalies.data?.items || []).length === 0 ? (
              <p className="ws-muted ws-small">
                No anomaly currently exceeds the detection threshold. Detection needs at least 3 observed and 3
                baseline events per dimension, so a sparse database cannot produce anomalies — that is a coverage
                limit, not a quiet world.
              </p>
            ) : (
              <ul className="ws-anomaly-list">
                {anomalies.data.items.map((anomaly) => (
                  <li key={anomaly.id}>
                    <div className="ws-alert-head">
                      <Badge tone="warn">{String(anomaly.dimension || "").replace(/_/g, " ")}</Badge>
                      <strong>{String(anomaly.key || "").replace(/_/g, " ")}</strong>
                      <span className="ws-muted">
                        {formatNumber(anomaly.observed)} vs {formatNumber(anomaly.baseline, 1)} baseline
                        {anomaly.deviation ? ` · ${formatNumber(anomaly.deviation, 1)}σ` : ""}
                      </span>
                      <button type="button" className="ws-icon-button" onClick={() => dismiss(anomaly.id)} disabled={busy === `anomaly-${anomaly.id}`} aria-label="Dismiss anomaly">
                        ×
                      </button>
                    </div>
                    {anomaly.explanation && <p className="ws-muted ws-small">{anomaly.explanation}</p>}
                    {Array.isArray(anomaly.limitations) && anomaly.limitations.length > 0 && (
                      <Explain summary="Limitations">
                        <ul className="ws-bullets">
                          {anomaly.limitations.map((limitation) => (
                            <li key={limitation}>{limitation}</li>
                          ))}
                        </ul>
                      </Explain>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <SourceNote>
              Detected: {formatNumber(anomalies.data?.newly_detected ?? 0)} new in the latest evaluation,{" "}
              {formatNumber(anomalies.data?.count ?? 0)} stored.
            </SourceNote>
          </Panel>
        </div>
      </div>
    </div>
  );
}
