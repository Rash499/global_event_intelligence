import { useEffect, useMemo, useState } from "react";

import Globe from "../Globe";
import { useAuth } from "./AuthContext";
import { getEventHistory } from "../../services/api.jsx";
import { formatRelativeTime } from "../../services/dateFormat.jsx";
import { formatNumber, severityBand, severityColour } from "../../services/format.jsx";

function getRequestError(error) {
  const detail = error?.response?.data?.detail;
  if (Array.isArray(detail)) return detail.map((item) => item.msg).join(" ");
  if (typeof detail === "string") return detail;
  return "We could not connect to the intelligence service. Check that the backend is running.";
}

export const formatCategory = (category) =>
  category ? category.replaceAll("_", " ") : "uncategorised";

/**
 * Normalise confidence for display.
 *
 * The API stores a 0–1 score. Anything above 1 is assumed to already be a
 * percentage, matching the rule in EventCard. A missing value renders as
 * "unknown", never as 0% — an unassessed event is not a confirmed bad one.
 */
export function formatConfidence(value) {
  const number = Number(value);
  if (value === null || value === undefined || value === "" || !Number.isFinite(number)) {
    return "unknown";
  }
  const ratio = Math.abs(number) > 1 ? number / 100 : number;
  return `${Math.round(ratio * 100)}%`;
}

/** Top signals for the preview ledger: assessed, located, newest, most severe. */
export function selectTopSignals(events, limit = 3) {
  if (!Array.isArray(events)) return [];
  return events
    .filter((event) => event && severityBand(event.severity) !== null)
    .slice()
    .sort((a, b) => {
      const severity = Number(b.severity) - Number(a.severity);
      if (severity !== 0) return severity;
      return new Date(b.event_time || 0) - new Date(a.event_time || 0);
    })
    .slice(0, limit);
}

export default function AuthLanding() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState("login");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [events, setEvents] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getEventHistory(1000)
      .then((data) => {
        if (active) setEvents(Array.isArray(data) ? data : []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const signals = useMemo(() => selectTopSignals(events, 3), [events]);

  const criticalCount = useMemo(
    () => events.filter((event) => severityBand(event.severity)?.key === "critical").length,
    [events]
  );

  const handleSubmit = async (submitEvent) => {
    submitEvent.preventDefault();
    if (submitting) return;

    setError("");
    setSubmitting(true);
    try {
      if (mode === "register") {
        await register({
          display_name: displayName.trim(),
          email: email.trim(),
          password,
        });
      } else {
        await login({ email: email.trim(), password });
      }
    } catch (requestError) {
      setError(getRequestError(requestError));
    } finally {
      setSubmitting(false);
    }
  };

  const handleModeChange = (nextMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setError("");
    setShowPassword(false);
  };

  return (
    <main className="auth-page">
      {/* ---------------------------------------------------------------- */}
      {/* Showcase                                                          */}
      {/* ---------------------------------------------------------------- */}
      <section className="auth-showcase" aria-labelledby="auth-title">
        <header className="auth-brand">
          <span className="auth-brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
              <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.4" opacity="0.95" />
              <ellipse cx="12" cy="12" rx="3.8" ry="9" stroke="currentColor" strokeWidth="1.1" opacity="0.55" />
              <path d="M3 12h18" stroke="currentColor" strokeWidth="1.1" opacity="0.55" />
              <circle cx="12" cy="12" r="2" fill="currentColor" />
            </svg>
          </span>
          <span className="auth-brand-text">GLOBAL EVENT INTELLIGENCE</span>
        </header>

        <div className="auth-copy">
          <p className="auth-eyebrow">A WORLD IN MOTION</p>
          <h1 id="auth-title">
            See the signals.
            <br />
            Understand the story.
          </h1>
          <p className="auth-description">
            A live view of major events, emerging risks, and the connections shaping today.
          </p>
        </div>

        <div className="auth-globe-stage" aria-label="Live global event map preview">
          <Globe
            mode="events"
            events={events}
            weather={[]}
            onSelectEvent={() => {}}
            onSelectWeather={() => {}}
            onSelectCountry={() => {}}
          />
          <div className="auth-globe-overlay" aria-hidden="true" />

          {signals.length > 0 && (
            <ul className="auth-signal-ledger" aria-label="Highest severity signals right now">
              {signals.map((event) => {
                const band = severityBand(event.severity);
                return (
                  <li key={event.id} className="auth-signal">
                    <span
                      className="auth-signal-bar"
                      style={{ background: severityColour(event.severity) }}
                      aria-hidden="true"
                    />
                    <span className="auth-signal-body">
                      <span className="auth-signal-top">
                        <span className="auth-signal-severity" style={{ color: severityColour(event.severity) }}>
                          {band ? band.label : "Unassessed"} {event.severity}
                        </span>
                        <span className="auth-signal-time">{formatRelativeTime(event.event_time)}</span>
                      </span>
                      <span className="auth-signal-title">{event.title || "Untitled event"}</span>
                      <span className="auth-signal-meta">
                        {event.country || "Global"} · {formatCategory(event.category)} ·{" "}
                        <span className="auth-signal-mono">conf {formatConfidence(event.confidence)}</span>
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="auth-map-caption">
          <span className="auth-live-dot" aria-hidden="true" />
          <span>GLOBAL EVENT MAP · LIVE</span>
          <span className="auth-caption-count">
            <span className="auth-caption-mono">{formatNumber(events.length)}</span> signals
            {criticalCount > 0 && (
              <>
                {" · "}
                <span className="auth-caption-critical">{criticalCount} critical</span>
              </>
            )}
          </span>
        </div>

        <footer className="auth-showcase-footer">
          <span>WORLDWIDE COVERAGE</span>
          <span>NEWS · WEATHER · CONTEXT</span>
        </footer>
      </section>

      {/* ---------------------------------------------------------------- */}
      {/* Access                                                            */}
      {/* ---------------------------------------------------------------- */}
      <section className="auth-access" aria-label="Account access">
        <div className="auth-form-wrap">
          <p className="auth-form-eyebrow">YOUR INTELLIGENCE DESK</p>
          <h2>{mode === "login" ? "Welcome back" : "Create your account"}</h2>
          <p className="auth-form-intro">
            {mode === "login"
              ? "Sign in to follow events and join the discussion."
              : "Register to like, comment, and follow the global feed."}
          </p>

          <div className="auth-mode-switch" role="tablist" aria-label="Account action">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={mode === "login" ? "active" : ""}
              onClick={() => handleModeChange("login")}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              className={mode === "register" ? "active" : ""}
              onClick={() => handleModeChange("register")}
            >
              Register
            </button>
          </div>

          <form className="auth-form" onSubmit={handleSubmit} noValidate={false}>
            {mode === "register" && (
              <label>
                <span>Name</span>
                <input
                  type="text"
                  autoComplete="name"
                  maxLength={60}
                  required
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  placeholder="Your name"
                />
              </label>
            )}

            <label>
              <span>Email</span>
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
              />
            </label>

            <label>
              <span>Password</span>
              <span className="auth-input-group">
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  minLength={mode === "register" ? 8 : undefined}
                  maxLength={128}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  onKeyUp={(event) => setCapsLock(event.getModifierState?.("CapsLock") || false)}
                  onBlur={() => setCapsLock(false)}
                  placeholder={mode === "register" ? "At least 8 characters" : "Your password"}
                  aria-describedby={mode === "register" ? "auth-password-hint" : undefined}
                />
                <button
                  type="button"
                  className="auth-password-toggle"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-pressed={showPassword}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </span>
              {mode === "register" && (
                <span id="auth-password-hint" className="auth-field-hint">
                  8 characters minimum. Passwords are hashed with scrypt on the server.
                </span>
              )}
              {capsLock && (
                <span className="auth-field-hint auth-field-warn" role="status">
                  Caps Lock is on.
                </span>
              )}
            </label>

            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}

            <button className="auth-submit" type="submit" disabled={submitting}>
              {submitting
                ? "Please wait..."
                : mode === "login"
                  ? "Sign in to the map"
                  : "Create account"}
              <span aria-hidden="true">→</span>
            </button>
          </form>

          <p className="auth-access-note">
            Sign in to open the event map and join discussions. Registered accounts are required to like or
            comment.
          </p>
        </div>

        <footer className="auth-access-footer">
          <span>GLOBAL EVENT INTELLIGENCE</span>
          <span>FASTAPI · SQLITE · LIVE SOURCES</span>
        </footer>
      </section>
    </main>
  );
}
