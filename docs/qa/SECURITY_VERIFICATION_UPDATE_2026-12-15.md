# Security verification update — 2026-12-15

**Baseline:** `16907d051b42fdd0e7d6ccb343527839fe4683ec` (PR #154 merge). This update supplements the historical, target-specific [`SECURITY_VERIFICATION_REPORT.md`](SECURITY_VERIFICATION_REPORT.md); it does not rewrite the findings for that older commit.

## SEC-003 — detailed system-status disclosure

**Current status: remediated in code, regression-tested.** `/api/system/status` is protected by `require_admin`. The focused regression test verifies anonymous access returns 401, an authenticated non-admin returns 403, an admin succeeds, and the minimal public health endpoint remains available. Reproduction against the older audited baseline (`dc11ca43...`) remains valid for that historical target only.

Validation on this baseline: `backend/.venv/bin/pytest -q tests/test_api.py::test_system_status_requires_admin_and_retains_public_health` — passed.

## SEC-004 — browser bearer-token persistence

**Current status: localStorage persistence mitigated; JavaScript-accessible bearer-token risk remains.** Commit `67a0628` changed the SPA's token storage from `localStorage` to `sessionStorage`, scoped to the current tab's browser session. The token is no longer intentionally persisted across independent browser sessions. The API still stores only a SHA-256 token hash and validates expiry/revocation server-side.

The storage change does **not** protect a token from malicious same-origin JavaScript: XSS can still read `sessionStorage` and make authenticated requests. The backend session lifetime remains 30 days, so an exfiltrated, non-revoked token may remain valid until expiry. `sessionStorage` behavior can also vary under browser session restoration; it is not a substitute for server-side expiry and revocation.

Validation on this baseline:

- `frontend/src/services/authSession.test.jsx`: verifies the token is in `sessionStorage`, absent from `localStorage`, and removed on clear (2 tests passed).
- `backend/.venv/bin/pytest -q tests/test_security.py::test_expired_session_is_rejected_on_admin_routes` — passed.

A stronger protection against JavaScript exfiltration requires an architectural decision (for example, an HttpOnly cookie or backend-for-frontend session) and a deliberate CSRF, same-site, domain, local-development, logout, and cross-tab design. This update does not change that architecture or recommend treating token exposure as solved.

## Remaining security/deployment evidence

- Review session lifetime and the XSS/content-security policy threat model against the intended public deployment.
- Validate TLS, ingress headers, and browser authentication through the real staging hostname and reverse proxy.
- The CI container restore test is a disposable local-volume drill, not an off-host backup-control test or production recovery exercise.

No production security sign-off is implied by these focused tests.