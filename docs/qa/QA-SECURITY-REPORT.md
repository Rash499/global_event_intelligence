# Security QA Report

## Scope and method

Audited active branch `arena/7f336f59-global-event-intelligence` at `c7af159b092f31694ce5f84ba7ca1c6205433dd5`. Work included Python and npm dependency audits, Bandit, source inspection of auth/session handling, CORS/configuration, route guards, security middleware, and existing security tests. No penetration test or secret scanner was run; no credentials, production data, or live providers were used. Scanner results are leads, not proof of exploitability.

## Dependency audit findings

### npm

- `npm audit --json`: **11 affected packages: 3 critical, 3 high, 5 moderate**; command exited 1.
- `npm audit --omit=dev --audit-level=low --json`: **3 high, 0 critical**; command exited 1.
- Production-classified entries: `vite@7.3.6` (direct; declared in `dependencies`), `follow-redirects@1.16.0` (transitive), and `source-map-js@1.2.1` (transitive). npm reported fixes available.
- Full-tree critical findings include `vitest@3.2.7`, `tinypool@1.1.1`, and `cross-spawn@7.0.6`; these are development/test dependencies in the lockfile. Full-tree moderate findings include `@vitest/coverage-v8`, `@vitest/mocker`, `glob`, `minimatch`, and `test-exclude`.
- The `--omit=dev` result reflects manifest classification. Vite is a build/dev-server tool in this app; actual deployed runtime reachability depends on deployment packaging and has not been tested. The current Compose frontend runs Vite's development server, so do not treat the production-only audit classification as proof the server is not exposed.

### Python

`pip-audit -r requirements.txt --vulnerability-service pypi -f json` exited 1 with 14 rows across two packages. Duplicate aliases account for the row count; there are seven distinct advisory IDs:

- `pytest==8.4.2`: `PYSEC-2026-1845` (fix reported at 9.0.3; test dependency).
- `starlette==0.47.3`: `PYSEC-2026-1942` (0.49.1), `PYSEC-2026-161` (1.0.1), `PYSEC-2026-2281` and `PYSEC-2026-2280` (1.1.0), `PYSEC-2026-249` (1.3.1), `PYSEC-2026-248` (1.3.0).

`pip-audit` output did not assign severity. Starlette is a runtime dependency of the installed FastAPI 0.116.1 stack. Several advisory descriptions depend on use of specific Starlette features; source search found no direct `StaticFiles`, `FileResponse`, or `HTTPEndpoint` use, and only `request.url.path` in middleware, but the audit did not establish complete exploitability for every advisory. Resolve with a compatible framework/dependency review; do not update packages as part of this audit.

`pip check` passed; this checks dependency consistency, not security.

## Static scanner results

Bandit 1.9.4 reported **59 findings** (1 high, 49 medium, 9 low; 12 high-confidence, 43 medium-confidence, 4 low-confidence):

| Rule | Count | Triage |
|---|---:|---|
| B608 possible SQL injection | 46 | Representative sites inspected used parameterized values and/or generated `?` placeholders with fixed SQL expressions. Not all sites were taint-reviewed; no confirmed SQL injection established. |
| B324 weak MD5 | 1 high | `app/rag/embeddings.py` uses MD5 for deterministic signed feature hashing, not password/session/signature security. Treated as likely scanner false positive; no security exploit established. |
| B314 / B405 XML parser warnings | 5 combined | Requires parser/input-specific review; no exploit confirmed in this audit. |
| B110 / B112 exception handling | 4 combined | Review for swallowed failures; not independently demonstrated exploitable. |
| B311 pseudo-random | 2 | Review context; not confirmed security-sensitive randomness. |
| B105 hardcoded-password pattern | 1 | Literal is the bearer token type string, not a password or credential. |

A representative B608 pattern in `api/intelligence.py` interpolates a fixed SQL timestamp expression while user values are passed as parameters. This is not sufficient to close all scanner findings; review every flagged sink before accepting them.

## Confirmed finding: public operational status disclosure

**Finding `SEC-003`, Medium.** An unauthenticated production-mode `GET /api/system/status` returned 200 and exposed the absolute SQLite database path, database availability/integrity/migration/size details, CORS origins, demo-data and SSRF configuration, scheduler status, AI flags, and retention settings. `/openapi.json` also returned 200 in the same production-mode test. The route has no authentication dependency and serializes these fields directly. This is a confirmed information disclosure; there is no evidence that it exposes a password or bearer token.

Recommendation: require an appropriate operator/admin role for detailed operational status, redact environment-specific details, retain only minimal public liveness if needed, and decide whether production OpenAPI/docs should be enabled. Add unauthenticated/authorized regression tests. No code was changed.

## Existing controls observed

- Passwords are stored with salted `hashlib.scrypt`; opaque bearer tokens are generated with `secrets`, hashed with SHA-256 in the DB, expire after 30 days, and logout revokes the session.
- CORS uses configured origins and production config rejects wildcard origins; production config also rejects demo data and the private-host SSRF escape hatch.
- SSRF tests cover private ranges, mixed DNS, redirect revalidation, content type/size, timeout, and redirect limit.
- Rate-limit, expired-session, role/authorization, generic error response, and security-header tests are part of the backend suite. Headers observed include `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and `Referrer-Policy: no-referrer`.
- Frontend access tokens are kept in `localStorage`. This makes an active same-origin XSS more consequential; no XSS was demonstrated. Evaluate HttpOnly/Secure/SameSite session alternatives and deploy an appropriate CSP at the serving edge.
- Rate limiting and scheduler state are in-process. They are not a shared/distributed control across multiple backend workers.

## Limitations and disposition

No DAST, penetration test, real reverse proxy/TLS configuration, production deployment, browser exploit test, dedicated secret scanner, or live third-party provider call was run. Filename inspection found no `.env` or tracked key/certificate file in the checkout, but that is not a substitute for secret scanning. Do not classify Bandit or dependency-advisory counts as confirmed exploitable vulnerabilities without triage.

**Release disposition:** hold production approval pending triage/remediation or documented risk acceptance for the npm/Starlette findings, and resolution of `SEC-003`. See [Defect Register](QA-DEFECT-REGISTER.md) and [Release Readiness](QA-RELEASE-READINESS.md).
