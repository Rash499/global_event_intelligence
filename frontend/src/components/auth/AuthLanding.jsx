import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";

// Lazy: the decorative landing globe must not pull the three/globe.gl
// stack into the initial bundle every signed-out visitor downloads.
const Globe = lazy(() => import("../Globe"));
import { useAuth } from "./AuthContext";
import { getEventHistory, getGlobalStatistics, getProviders } from "../../services/api.jsx";
import { formatNumber, severityBand } from "../../services/format.jsx";

function getRequestError(error) {
  const detail = error?.response?.data?.detail;
  if (Array.isArray(detail)) return detail.map((item) => item.msg).join(" ");
  if (typeof detail === "string") return detail;
  return "We could not connect to the intelligence service. Check that the backend is running.";
}

/** Count of stored events in the critical severity band (>= 8.5). */
export function countCritical(events) {
  if (!Array.isArray(events)) return 0;
  return events.filter((event) => severityBand(event.severity)?.key === "critical").length;
}

/**
 * The four credibility figures shown under the card.
 *
 * Every one is a real count from a public endpoint; when a source is
 * unavailable the figure renders as "—" rather than 0, so a failed request is
 * never mistaken for "nothing happening".
 */
export function buildStats({ statistics, providers, events }) {
  // Normalise "no data" to null so a missing source is explicit. Optional
  // chaining would leave `undefined` here, which is easy to lose track of.
  const toValue = (raw) => (raw === null || raw === undefined ? null : raw);
  const total = toValue(statistics?.total_events);
  const countries = toValue(statistics?.countries_with_events);
  const providerList = Array.isArray(providers) ? providers : [];
  const enabled = providerList.filter((provider) => provider?.enabled).length;
  const critical = Array.isArray(events) ? countCritical(events) : null;

  return [
    { key: "signals", label: "Signals tracked", value: total, tone: "default" },
    { key: "critical", label: "Critical now", value: critical, tone: "danger" },
    { key: "countries", label: "Countries", value: countries, tone: "default" },
    {
      key: "providers",
      label: "Providers",
      value: providerList.length ? enabled : null,
      suffix: providerList.length ? `/${providerList.length}` : "",
      tone: "ok",
    },
  ];
}

const renderStat = (value) =>
  value === null || value === undefined || Number.isNaN(Number(value)) ? "—" : formatNumber(value);

export default function AuthLanding() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState("login");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [events, setEvents] = useState([]);
  const [statistics, setStatistics] = useState(null);
  const [providers, setProviders] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  // Field-level validation (A11Y-05): errors are announced, tied to
  // their input via aria-describedby/aria-invalid, and focus moves to
  // the first invalid field instead of staying on the submit button.
  const [fieldErrors, setFieldErrors] = useState({});
  const nameInputRef = useRef(null);
  const emailInputRef = useRef(null);

  useEffect(() => {
    let active = true;
    // Independent public reads: one failing must not blank the others.
    getEventHistory(1000)
      .then((data) => active && setEvents(Array.isArray(data) ? data : []))
      .catch(() => {});
    getGlobalStatistics()
      .then((data) => active && setStatistics(data || null))
      .catch(() => {});
    getProviders()
      .then((data) => active && setProviders(data?.items || data || []))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const stats = useMemo(
    () => buildStats({ statistics, providers, events }),
    [statistics, providers, events]
  );

  const handleSubmit = async (submitEvent) => {
    submitEvent.preventDefault();
    if (submitting) return;

    setError("");
    // Client-side validation (QA UIX-05): a whitespace-only name is
    // empty after trimming; say so here instead of surfacing a raw
    // server validation message. A11Y-05: errors belong to their
    // fields and focus goes to the first problem.
    const nextFieldErrors = {};
    if (mode === "register" && !displayName.trim()) {
      nextFieldErrors.displayName = "Please enter your name.";
    }
    if (!email.trim()) {
      nextFieldErrors.email = "Please enter your email address.";
    }
    setFieldErrors(nextFieldErrors);
    if (nextFieldErrors.displayName) {
      nameInputRef.current?.focus();
      return;
    }
    if (nextFieldErrors.email) {
      emailInputRef.current?.focus();
      return;
    }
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

  const isRegister = mode === "register";

  return (
    <main id="main-content" tabIndex={-1} className="auth-page">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      {/* ---------------- top bar ---------------- */}
      <header className="auth-top">
        <div className="auth-brand">
          <span className="auth-brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
              <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.4" />
              <ellipse cx="12" cy="12" rx="3.8" ry="9" stroke="currentColor" strokeWidth="1.05" opacity="0.55" />
              <path d="M3 12h18" stroke="currentColor" strokeWidth="1.05" opacity="0.55" />
              <circle cx="12" cy="12" r="2" fill="currentColor" />
            </svg>
          </span>
          <span className="auth-brand-text">
            GLOBAL EVENT
            <br />
            INTELLIGENCE
          </span>
        </div>

        <p className="auth-status" aria-label="Collection status">
          <span className="auth-status-dot" aria-hidden="true" />
          {providers
            ? `${providers.filter((provider) => provider?.enabled).length} / ${providers.length} providers enabled`
            : "Checking providers…"}
        </p>
      </header>

      {/* ---------------- hero ---------------- */}
      <section className="auth-hero">
        <h1 id="auth-title">
          See the signals.
          <br />
          <span>Understand the story.</span>
        </h1>
        <p>
          Live global events, emerging risks and the connections between them — one workspace for
          analysts.
        </p>
      </section>

      {/* ---------------- stage: globe + card ---------------- */}
      <div className="auth-stage">
        <div className="auth-globe" aria-hidden="true">
          <Suspense fallback={null}>
            <Globe
              mode="events"
              events={events}
              weather={[]}
              onSelectEvent={() => {}}
              onSelectWeather={() => {}}
              onSelectCountry={() => {}}
            />
          </Suspense>
        </div>

        <section className="auth-card" aria-labelledby="auth-title">
          <p className="auth-card-eyebrow">YOUR INTELLIGENCE DESK</p>
          <h2>{isRegister ? "Create your account" : "Sign in"}</h2>
          <p className="auth-card-intro">
            {isRegister
              ? "Register to like, comment and follow the global feed."
              : "Follow events and join the discussion."}
          </p>

          {/* A two-state toggle, not a tab pattern (A11Y-04): no
              tabpanels or arrow-key contract exists, so the honest
              semantics are toggle buttons. */}
          <div className="auth-mode-switch" role="group" aria-label="Account action">
            <button
              type="button"
              aria-pressed={!isRegister}
              className={!isRegister ? "active" : ""}
              onClick={() => handleModeChange("login")}
            >
              Sign in
            </button>
            <button
              type="button"
              aria-pressed={isRegister}
              className={isRegister ? "active" : ""}
              onClick={() => handleModeChange("register")}
            >
              Register
            </button>
          </div>

          {/* noValidate: validation is custom (A11Y-05); native bubbles
              would suppress the submit event and bypass field errors. */}
          <form className="auth-form" noValidate onSubmit={handleSubmit}>
            {isRegister && (
              <>
              <label>
                <span>Name</span>
                <span className="auth-input-group">
                  <span className="auth-input-icon" aria-hidden="true">
                    <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.4">
                      <circle cx="8" cy="5.4" r="2.8" />
                      <path d="M2.6 14a5.4 5.4 0 0 1 10.8 0" strokeLinecap="round" />
                    </svg>
                  </span>
                  <input
                    ref={nameInputRef}
                    type="text"
                    autoComplete="name"
                    maxLength={60}
                    required
                    value={displayName}
                    aria-invalid={Boolean(fieldErrors.displayName)}
                    aria-describedby={fieldErrors.displayName ? "auth-error-name" : undefined}
                    onChange={(event) => {
                      setDisplayName(event.target.value);
                      setFieldErrors((current) => ({ ...current, displayName: undefined }));
                    }}
                    placeholder="Your name"
                  />
                </span>
              </label>
              {fieldErrors.displayName && (
                <span id="auth-error-name" className="auth-field-hint auth-field-warn" role="alert">
                  {fieldErrors.displayName}
                </span>
              )}
              </>
            )}

            <label>
              <span>Email</span>
              <span className="auth-input-group">
                <span className="auth-input-icon" aria-hidden="true">
                  <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.4">
                    <rect x="1.8" y="3.4" width="12.4" height="9.2" rx="2" />
                    <path d="m2.4 4.6 5.6 4 5.6-4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                <input
                  ref={emailInputRef}
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={fieldErrors.email ? "auth-error-email" : undefined}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setFieldErrors((current) => ({ ...current, email: undefined }));
                  }}
                  placeholder="you@example.com"
                />
              </span>
            </label>
            {fieldErrors.email && (
              <span id="auth-error-email" className="auth-field-hint auth-field-warn" role="alert">
                {fieldErrors.email}
              </span>
            )}

            <label>
              <span>Password</span>
              <span className="auth-input-group">
                <span className="auth-input-icon" aria-hidden="true">
                  <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.4">
                    <rect x="2.4" y="7" width="11.2" height="7" rx="2" />
                    <path d="M5.2 7V5.2a2.8 2.8 0 0 1 5.6 0V7" strokeLinecap="round" />
                  </svg>
                </span>
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete={isRegister ? "new-password" : "current-password"}
                  minLength={isRegister ? 8 : undefined}
                  maxLength={128}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  onKeyUp={(event) => setCapsLock(event.getModifierState?.("CapsLock") || false)}
                  onBlur={() => setCapsLock(false)}
                  placeholder={isRegister ? "At least 8 characters" : "Your password"}
                  aria-describedby={isRegister ? "auth-password-hint" : undefined}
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
              {isRegister && (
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
              <span className="auth-submit-label">
                {submitting ? "Please wait…" : isRegister ? "Create account" : "Sign in to the map"}
              </span>
              <span className="auth-submit-arrow" aria-hidden="true">
                <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9">
                  <path d="M2.6 8h10.4M9.2 4.2 13 8l-3.8 3.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            </button>
          </form>

          <p className="auth-card-note">Accounts are required to like or comment on events.</p>
        </section>
      </div>

      {/* ---------------- credibility figures ---------------- */}
      <dl className="auth-stats" aria-label="Collection figures">
        {stats.map((item) => (
          <div key={item.key} className={`auth-stat tone-${item.tone}`}>
            <dd>
              {renderStat(item.value)}
              {item.value !== null && item.value !== undefined && item.suffix ? (
                <span className="auth-stat-suffix">{item.suffix}</span>
              ) : null}
            </dd>
            <dt>{item.label}</dt>
          </div>
        ))}
      </dl>

      <footer className="auth-footer">
        <span>GLOBAL EVENT INTELLIGENCE</span>
        <span>NEWS · WEATHER · CONTEXT</span>
        <span>FASTAPI · SQLITE · LIVE SOURCES</span>
      </footer>
    </main>
  );
}
