# Security QA Report

**Target:** clean `origin/master` SHA `3eecf80b5eb598f77195616a82a658cfbae6218b`. **Disposition:** do not sign off for public exposure until the operational-status disclosure and forwarded-header trust are fixed or explicitly risk-accepted. This was a read-only review; no application changes were made.

## 1. Scope and limits

Reviewed the FastAPI auth/config/middleware, route registration/guards, SQLite lifecycle, SSRF fetch path, Docker/Compose configuration, current dependency manifests/lockfile, and relevant tests. Ran `pip-audit`, npm audit (production-only and full tree), Bandit, Ruff, `pip check`, a production-mode API smoke, and a local Uvicorn forwarded-IP/rate-limit probe. Security probes used a temporary SQLite database and synthetic traffic.

No credentials, production records, live external targets/providers, or real proxy were used. No DAST, penetration test, SAST taint proof, dedicated secret scanner, container image scan/build, production TLS/reverse-proxy test, or incident-response/restore drill was performed. Static scanner results are leads, not automatic exploit findings.

## 2. Confirmed issues

### SEC-01 — Unauthenticated `/api/system/status` exposes operations/configuration

In `ENVIRONMENT=production`, an unauthenticated `GET /api/system/status` returned **200**. The response includes database availability/integrity/migration/size information and an absolute database path, environment/version, scheduler state, AI feature flags, configured CORS origins, demo-data and SSRF settings, and retention days. The route at `backend/app/api/intelligence.py:1500–1540` has no user/admin dependency. No password/token was observed in the response. In the same production-mode probe `/docs` and `/openapi.json` returned **404**, confirming the production docs switch is active.

**Risk:** operational reconnaissance and path/config disclosure, not proof of database or credential access. Require an operator role for detailed status or expose a minimal public liveness response; add anonymous/authorized regression tests. Reproduction details are in [SEC-01](QA_BUG_REGISTER.md#sec-01--unauthenticated-operational-status-disclosure).

### SEC-02 — wildcard trusted-proxy configuration allows XFF rate-limit identity rotation

`backend/Dockerfile` starts Uvicorn with `--proxy-headers --forwarded-allow-ips *`; `docker-compose.yml` publishes `8000:8000`. The API rate-limit middleware uses `request.client.host` as the identity for callers without a valid bearer session. In an isolated Uvicorn run using those flags and a one-request/minute limit, changing `X-Forwarded-For` from `198.51.100.10` to `.11` made both first requests return **200**; repeats for either same address returned **429**. This confirms the header is trusted as the rate-limit key in this configuration.

**Risk:** if the backend port is directly reachable by untrusted callers, they can rotate an arbitrary forwarded identity to evade IP-based read and route-specific write buckets. A reverse proxy that overwrites XFF and blocks direct backend access can reduce exposure, but neither boundary is enforced by the published Compose port. Pin trusted proxy CIDRs or disable proxy-header trust on direct-access deployments, restrict network reachability, and test both trusted and untrusted paths.

## 3. Dependency audit

### JavaScript / npm

| Audit | Result | Interpretation |
|---|---|---|
| `npm audit --omit=dev --audit-level=high` | **0 vulnerabilities**, exit 0. | Production-classified dependency tree is clean at the scan. |
| Full `npm audit --json` | **7 affected package nodes: 2 critical, 5 moderate**, exit 1. | All findings are development/test tools in `devDependencies`; this is not a count of shipped browser-runtime vulnerabilities. |

Affected package nodes are direct `vitest` (resolved 3.2.7; npm severity critical), direct `@vitest/coverage-v8` (moderate), and transitive `tinypool` (critical), `@vitest/mocker`, `glob`, `minimatch`, and `test-exclude` (moderate). npm reports a fix path through Vitest **5.1.2**, a semver-major update; review individual advisories and compatibility before updating. CI installs development tools to run tests, so these findings remain relevant to CI/developer workstations.

### Python / pip

`pip-audit -r requirements.txt --vulnerability-service pypi --format=json` exited 1 and printed two duplicate rows for one unique advisory in `pytest==8.4.2`: **PYSEC-2026-1845 / GHSA-6w46-j5rx-g56g / CVE-2025-71176**. GitHub advisory metadata reports **medium** severity and first fixed version **9.0.3**. The description concerns Unix pytest temporary-directory handling and a local-user DoS/possible privilege issue; the scan does not prove a remotely reachable application exploit. `backend/requirements.txt` includes pytest with runtime packages, and the backend Dockerfile installs the entire file, so the package is present in the image unless packaging is separated. No pip-audit advisory was reported for the pinned FastAPI 0.135.4 / Starlette 1.3.1 stack in this scan. `pip check` passed (dependency consistency only).

### Static Bandit scan

Bandit 1.9.4 reported **79** findings: 1 high, 69 medium, 9 low; confidence counts were 12 high, 61 medium, 6 low.

| Rule | Count | Review status |
|---|---:|---|
| B324 MD5 | 1 high | `app/rag/embeddings.py` uses MD5 for deterministic feature hashing. This is not password/session/signature hashing; likely a security-context false positive, not automatically closed without documented intent. |
| B608 possible SQL construction | 66 medium | Representative fixed fragments/parameterized values were observed, but all flagged call sites were not taint-reviewed. No confirmed SQL injection established. |
| B314 XML parsing | 3 medium | `ElementTree.fromstring` on provider XML; source/input bounds and parser behavior need targeted review. No exploit demonstrated. |
| B405 XML parser imports | 2 medium | Related scanner leads; not proof of entity-expansion/XXE exploitability. |
| B110/B112 exception handling | 4 combined low | 2 each; code-path review required before deciding whether swallowed failures conceal unsafe state. |
| B311 pseudo-random | 2 low | Context review required; no security-sensitive use confirmed here. |
| B105 password pattern | 1 low | Literal is the HTTP bearer token type string, not a credential. |

Bandit exited nonzero because findings were emitted. The scan is not a semantic SQL taint analysis and does not establish exploitability. Do not blanket-suppress; review reachable untrusted-input paths and add focused tests where appropriate.

## 4. Existing controls observed

- Passwords use salted `hashlib.scrypt`; session tokens use `secrets`, only a SHA-256 token digest is stored, sessions expire after 30 days, and logout revokes them.
- `require_user` and `require_admin` are used for protected mutations/admin indexing; backend tests cover expired sessions, role checks, and owner-scoped alert/search records. `POST /api/ai/index` is admin-only; evidence retrieval requires a signed-in user.
- Production configuration rejects demo data, wildcard CORS, and `SSRF_ALLOW_PRIVATE_HOSTS`; production disables Swagger/OpenAPI routes.
- Security headers observed in the production smoke included `nosniff`, `DENY`, `no-referrer`, CSP, Permissions-Policy, and HSTS.
- The SSRF fetcher accepts only HTTP(S), rejects credentials and blocked/private/reserved destinations, resolves DNS and checks all addresses, pins the connection to a validated address, manually revalidates every redirect, bounds time/body/redirects, and limits content types. The SSRF tests cover private/mixed DNS, IPv4-mapped IPv6, DNS failure, redirect revalidation, oversize bodies, content types, and timeout behavior. These tests are mocked/offline; no external URL was fetched.
- Rate limiting is fixed-window and process-local; default read budget is 240/minute, with stricter route buckets. This is not shared across workers and relies on correctly trusted client identity.
- The frontend stores bearer tokens in `localStorage`, which increases impact if a same-origin XSS occurs. No XSS was demonstrated in this audit; no production frontend hosting/CSP test was run.

## 5. Additional security observations and release constraints

- Some reads/system/provider/report surfaces are public or optional-user by design; review each data classification before deployment. This audit does not assert that public event data is private.
- The application is intentionally single-node; process-local scheduler/rate-limit state is not a distributed security control.
- The backend Dockerfile uses a non-root `app` user and a healthcheck. The Compose frontend starts Vite’s development server (`npm install && npm run dev`) and is not a production deployment recipe. Docker/Compose were unavailable, so this configuration was inspected but not executed.
- CI runs production-only npm audit and does not run Bandit or pip-audit. The current full development dependency tree therefore has findings that do not fail the production-only npm step; Python advisory scanning is also not a CI gate.

## 6. Security disposition

Before public deployment: address SEC-01 and SEC-02; remove or isolate test dependencies from the runtime image or update pytest; triage the full npm development tree; perform a real deployment/proxy test and a dedicated secret/dependency/container scan. Preserve the distinction between scanner leads and confirmed vulnerabilities. No security fix, dependency update, suppression, or configuration change was applied. See the [bug register](QA_BUG_REGISTER.md) and [remediation roadmap](QA_REMEDIATION_ROADMAP.md).
