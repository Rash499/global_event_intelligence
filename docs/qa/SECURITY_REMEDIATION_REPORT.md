# Security Remediation Report

**Date:** 2026-12-03 · **Baseline:** `master@8a87d28` · **Branch:**
`arena/54ac7212-global-event-intelligence`

## Authorization (SEC-01, SEC-03) — verified fixed
- Alert rules and saved searches are owner-scoped on list/read/update/
  delete; shared rows are exactly `user_id IS NULL` (anonymous,
  single-operator) and that policy is documented in
  `docs/features/alerts.md`.
- Alerts inherit their rule's ownership: an alert from an owned rule is
  visible/mutable only by that owner; shared-rule and rule-less alerts
  follow the shared policy. Alert assignment (`POST /alerts/{id}/assign`)
  applies the same owner rule with 404 for other users' alerts (SEC-01
  convention).
- Executed: `tests/test_qa_fixes.py` (9 tests incl.
  `test_alert_rules_and_saved_searches_are_owner_scoped`,
  `test_alerts_inherit_rule_ownership`), `tests/test_security.py`,
  plus case-ownership tests (`test_analyst_intelligence.py`).

## Secret redaction (SEC-02) — verified fixed, strengthened
- `app/security/redaction.py::redact_secrets` scrubs configured
  credentials, credential-bearing URL segments and `api_key`-style
  parameters before provider errors are logged, persisted
  (`record_run`) or serialized (provider health API).
- New regression: `test_synthetic_secret_never_reaches_health_api`
  persists a FIRMS-style failure containing the exact marker
  `QA_SYNTHETIC_SECRET_DO_NOT_LEAK_12345` (no real credential used)
  and asserts its absence from `GET /api/providers`, alongside the
  pre-existing persistence/log assertions.
- **Rotation recommendation:** any real FIRMS (or other provider) key
  that was ever present in retained logs/DBs from before the redaction
  fix should be rotated by the operator. No real credential was
  accessed or rotated by this remediation.

## Session, headers, SSRF — verified by suite
`test_security.py` (passing) covers CSP/hardening headers, session
expiry/revocation, rate limiting, SSRF private-host and redirect
controls. Development-only surfaces stay gated (`ENVIRONMENT`
checks); demo-data seeding remains an explicit development flag whose
state is surfaced in System → Security posture.

## Dependency audit — executed 2026-12-03
- `npm audit --omit=dev`: **was 3 high** (vite 7.3.6, follow-redirects
  1.16.0 via axios, source-map-js 1.2.1) → **now 0 vulnerabilities**
  after lockfile-only `npm audit fix` (vite 7.3.8, follow-redirects
  1.16.3, source-map-js 1.3.0; installed versions verified from
  node_modules, full frontend suite + build re-run green). CI now
  enforces `npm audit --omit=dev --audit-level=high`.
- Remaining (dev-only, not shipped): vitest/tinypool criticals and
  moderate chain — fix requires vitest 5 (major). Accepted with this
  record; revisit at the next toolchain upgrade.
- Python (`pip-audit`, executed): **RESOLVED in Round 2 (PR #83)** —
  `fastapi==0.135.4` + `starlette==1.3.1` are pinned and the runtime
  audit is clean (416 backend tests pass; API contract diff is
  additive-only). Original finding, for the record: starlette
  0.47.3** (via FastAPI 0.116.1, pin `<0.48`); patched starlette
  (≥0.49.1 / ≥1.x) requires a FastAPI upgrade beyond the pinned
  framework. Not forced here (major-upgrade risk to the API
  contract); recommended follow-up: upgrade FastAPI to the first
  release permitting starlette ≥1.3.1 and re-run the full contract +
  E2E gates. `pip check`: no broken requirements. pip/setuptools/
  pytest advisories affect only the local venv/dev tooling.

## Remaining limitations
- No external penetration test; branch protection could not be
  verified (GitHub API 403 for this token) — repo admins should
  require the three CI checks on `master`.
- The Vite dev server in `docker-compose.yml` is a development
  service; it must not be exposed to untrusted networks as a
  production frontend (production serving is the backend + built
  static assets). Docker itself could not be executed in this
  sandbox.
