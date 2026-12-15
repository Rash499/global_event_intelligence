# Security verification report

> Historical target-specific findings. See [the 2026-12-15 security update](SECURITY_VERIFICATION_UPDATE_2026-12-15.md) for current status of SEC-003 and SEC-004.

**Target:** `dc11ca43ae71dfcf13aee8d9f291759ec974b9ce` (exact extracted `origin/master` baseline, merge PR #84). **Disposition: FAIL for public production security sign-off until the open P2 information disclosure is addressed or risk-accepted.** No application or dependency changes were made.

## Scope and method

- Full backend suite: 416 passed; focused `test_security.py`, `test_qa_fixes.py`, and `test_foundation.py`: 87 passed.
- Isolated API/auth smoke: 60/60 checks, 48 read routes, synthetic account and synthetic provider failure.
- Separate `ENVIRONMENT=production` TestClient probe against a fresh temporary SQLite file.
- `npm audit` for production-classified and full frontend trees; `pip-audit` against `backend/requirements.txt`; `pip check`.
- Read-only code/config review for auth/session, authorization, SSRF, CORS, Docker/package install, CI permissions, and browser token storage.
- High-confidence credential-pattern scan over readable files in the extracted snapshot. No live credentials, provider calls, production data, or live SSRF targets were used.

This is not a penetration test, full source-to-sink SAST, comprehensive secrets/history scan, threat model, or production network test.

## Verified controls

| Control | Evidence / result | Limits |
|---|---|---|
| Authentication lifecycle | Synthetic registration/login/current-user pass; logout returns 204 and revoked token returns 401. Expired sessions are rejected. | No external identity provider, MFA, password-reset or account-recovery flow was tested. |
| Role/ownership enforcement | Regression tests exercise owner-scoped alert rules/saved searches, alert inheritance, cross-account denial, admin-only AI indexing, anonymous 401 and non-admin 403. The focused suite passed. | This does not establish every endpoint's authorization correctness or intended multi-tenant policy. |
| Manual ingestion authorization | Anonymous `/api/ingestion/run` returns 401; the existing tests specify that any signed-in user (not only admins) may trigger collection. | This is a product policy, not a claim that ingestion is admin-restricted. |
| Sessions | Tokens are hashed in `auth_sessions`; expiry and logout revocation are exercised. | Token storage/lifetime threat model remains open (see SEC-004). |
| Rate limits | Backend regression tests exercise write-route limits, safe 429 responses, remaining-budget headers and unthrottled health. | Limiter state is process-local; it does not coordinate across workers/replicas. Deployment is described as single-node/SQLite; multi-worker behavior was not validated. |
| SSRF | `test_security.py` uses mocked DNS/network responses to exercise scheme/host checks, blocked internal/link-local/metadata destinations, redirect re-validation, response caps/timeouts and generic errors. | No live controlled target or external network request was used; test coverage is not a cloud-metadata penetration test. |
| Provider-secret redaction | Synthetic credential fixtures are checked in logs/persisted provider errors/API output; 60-check smoke found the synthetic marker absent from provider, history, status, ingestion and health responses. | The source scan was limited to selected high-confidence token patterns; no dedicated secret scanner/history scan ran. |
| Production docs exposure | `/docs` and `/openapi.json` return 404 in production mode; minimal `/api/health` returns 200. | Detailed `/api/system/status` remains publicly accessible. |

## Finding SEC-003 — unauthenticated production system-status disclosure

**Priority:** P2 (moderate, bounded operational-information disclosure). **Status:** Confirmed open on this exact baseline.

**Reproduction:** Configure `ENVIRONMENT=production`, a fresh temporary `DATABASE_URL`, `DEMO_DATA_ENABLED=false`, `SCHEDULER_ENABLED=false`, `RAG_INDEX_ON_STARTUP=false`, `OLLAMA_ENABLED=false`, and a synthetic non-wildcard CORS origin. Start `TestClient(app)` and issue `GET /api/system/status` with no Authorization header.

**Actual:** HTTP 200; response includes the absolute SQLite `database.path`, database integrity/migration/size, scheduler/AI state, `security.cors_origins`, demo/SSRF flags, retention settings and version. The response has no auth dependency. In this probe, `/docs` and `/openapi.json` both returned 404 and `/api/health` returned 200. No secret/token was present, but the path and operational/security configuration were exposed.

**Expected:** Public health is minimal; detailed operational/configuration status is authenticated/authorized or safely redacted in production.

**Impact/limits:** The evidence confirms configuration/path disclosure, not credential theft, database access or an exploit. Severity remains P2, consistent with the bounded impact, but public production release should not treat it as cleared.

**Evidence:** [`evidence/security-production-status-dc11ca43.json`](evidence/security-production-status-dc11ca43.json). No code change was applied.

## Finding SEC-004 — browser bearer token stored in localStorage

**Priority:** P2 design/threat-model risk. **Status:** Open; no exploit demonstrated.

Source inspection of `frontend/src/services/authSession.jsx` confirms the SPA stores `gei.auth.access_token` in `window.localStorage`. Any same-origin script execution can read this bearer token. The backend session has a 30-day expiry. This audit did not find or demonstrate XSS, evaluate CSP effectiveness across the full application, or compare a cookie/refresh-token design. Review token lifetime and the XSS/CSRF model before public multi-user use; no auth redesign was made.

## Dependency and supply-chain findings

- `npm audit --omit=dev --audit-level=high`: **0 production-classified findings**.
- Full `npm audit`: **7 findings**: 2 critical and 5 moderate, all in the lockfile's test/development dependency tree. The critical findings include `vitest` and `tinypool`; moderate findings include `@vitest/coverage-v8`, `@vitest/mocker`, `glob`, `minimatch`, and `test-exclude`. No dependency changes were authorized or made.
- `pip-audit` on `backend/requirements.txt`: one distinct advisory for `pytest==8.4.2`, `CVE-2025-71176` / `GHSA-6w46-j5rx-g56g`; the report lists pytest 9.0.3 as fixed. The application runtime packages in the report had no findings; `pip check` passed.
- Important packaging nuance: `backend/Dockerfile` runs `pip install -r requirements.txt`, and that file includes its `# Testing` packages. Thus pytest is physically installed in the built backend image unless the packaging changes; its exploitability in the deployment is not established. The production-classified npm audit is clean, but a full dependency image inventory was not generated.
- The production npm audit is part of frontend CI. A full dev-tree audit and `pip-audit` are not CI gates in the inspected workflow. The CI job log also emitted an action-runtime deprecation warning for checkout/setup actions (Node.js 20 forced to Node.js 24 on the runner).

Raw audit JSON: [`evidence/npm-audit-production-dc11ca43.json`](evidence/npm-audit-production-dc11ca43.json), [`evidence/npm-audit-full-tree-dc11ca43.json`](evidence/npm-audit-full-tree-dc11ca43.json), [`evidence/pip-audit-dc11ca43.json`](evidence/pip-audit-dc11ca43.json), and [`evidence/pip-check-dc11ca43.log`](evidence/pip-check-dc11ca43.txt).

## Historical security regressions rechecked

Several previously reported problems are not reproduced on this baseline and have regression coverage: alert-rule/saved-search/alert ownership boundaries; synthetic provider credential redaction; scheduler child-task draining on shutdown; and production OpenAPI/docs disablement. These are not counted as current open defects. The detailed system-status route is the remaining confirmed disclosure.

## Secret scanning, source analysis and untested security areas

- A limited high-confidence pattern scan over readable snapshot files found **0 matches** for private keys and selected AWS/GitHub/OpenAI/Slack credential formats. This is not comprehensive, does not scan full Git history, and cannot prove absence of secrets.
- Ruff/Biome and dependency audit ran; **no full Bandit, Semgrep, CodeQL, dynamic fuzzing, penetration test, or complete taint analysis** was run for this baseline.
- No production reverse proxy, TLS, DNS, firewall, secret manager, or actual deployment was available. CORS origin behavior was tested at unit/configuration level, not through a production browser/network path.
- No live public/private address probing was performed for SSRF; only controlled unit fixtures were used.

## Release disposition

Do not treat the baseline as security-cleared for public production until SEC-003 is restricted/redacted or explicitly accepted and the token/dependency risks are reviewed for the intended deployment. The audit made no remediation changes. The current defect list is maintained in [`QA_DEFECT_REGISTER.md`](QA_DEFECT_REGISTER.md).