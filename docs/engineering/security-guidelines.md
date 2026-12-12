# Security Guidelines

Status labels per control: what is **implemented today** vs.
recommendations. Source of truth: `backend/app/security/`,
`backend/app/api/auth.py`, `backend/app/config.py`, `backend/app/main.py`.

## Implemented protections

| Area | Implementation | Where |
| --- | --- | --- |
| Password storage | scrypt hashes; plaintext never stored | `api/auth.py` |
| Sessions | server-side rows; only SHA-256 token hashes stored; 30-day expiry; expired sessions rejected (401) | `auth_sessions`, `api/auth.py` |
| Authorization | `require_user` (401) for likes/comments; `require_admin` (401/403) for `POST /api/ingestion/run` and `POST /api/ai/index`; role is DB-provisioned (`users.role`, migration 12), registration cannot self-assign | `api/auth.py` |
| SSRF | the only article-URL fetcher validates scheme/host, resolves DNS and rejects loopback/private/link-local/reserved/multicast/CGNAT/documentation ranges incl. IPv4-mapped IPv6, **pins the socket to a validated IP** (Host + TLS SNI/cert identity preserved), revalidates every redirect hop, caps size/content-type/redirects/timeouts; errors never echo internal addresses | `security/ssrf.py` (`safe_fetch`) |
| Production config guards | startup rejects `ENVIRONMENT=production` with `DEMO_DATA_ENABLED`, wildcard CORS, or `SSRF_ALLOW_PRIVATE_HOSTS=true`; all environments reject non-sqlite `DATABASE_URL`, unknown `ENVIRONMENT`, non-positive rate-limit/timeout values, malformed `OLLAMA_URL`/`QDRANT_URL` | `config.py` validators |
| Rate limiting | process-local per-identity budgets; stricter write buckets (ingestion/ai-index/seed); identity = effective peer IP or `session:<sha256(token)>` for valid sessions — forwarded IP is honored only from configured proxy IPs/CIDRs; raw tokens never used/logged | `security/ratelimit.py`, `main.py`, Docker Uvicorn config |
| Response hygiene | `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`; API errors are generic `{detail}` without internals | `main.py` middleware |
| SQL injection | parameterized queries everywhere; Pydantic-validated inputs at the boundary | `database/`, `api/` |
| CORS | explicit allowlist from `CORS_ORIGINS`; wildcard rejected in production | `main.py`, `config.py` |
| Secrets | configuration via environment only (`.env` git-ignored, `.env.example` placeholders); no secrets in code or logs | `config.py` |
| RAG trust boundary | retrieved article text is untrusted; injection attempts detected/flagged; citations validated against the DB, unknown references dropped; assistant never fabricates sources | `rag/` |
| Frontend session expiry | reload-time 401 clears the token (`AuthContext`); mid-session 401 (non-auth endpoints) clears it and dispatches `gei:session-expired` → signed-out UI | `services/api.jsx`, `components/auth/AuthContext.jsx` |

## Reverse-proxy trust and network boundary

Uvicorn proxy-header processing is enabled in the backend container, but the
trusted peer list is supplied only by `TRUSTED_PROXY_IPS` (comma-separated
explicit IP addresses/CIDRs). Its default is empty, which means no peer is
trusted to provide `X-Forwarded-For` or `X-Forwarded-Proto`. Configuration is
validated at application startup; wildcards, hostnames, and malformed networks
are rejected. The local direct-run command uses `--no-proxy-headers`.

Compose exposes backend port 8000 only to its internal network (`expose`, not a
host `ports` mapping); the Vite development server reaches it at `backend:8000`.
For Compose, supply `TRUSTED_PROXY_IPS` through the shell environment or the
repository-root Compose `.env` file (Compose does not load `backend/.env`).
For a production reverse proxy, attach the ingress and backend to a private
network, set `TRUSTED_PROXY_IPS` to the ingress source IP/CIDR only, and configure
the proxy to discard caller-supplied forwarding headers and write its own
forwarded chain. Never use `*` or trust the entire Docker bridge network unless
all members are controlled ingress proxies. Keep the backend port blocked from
untrusted networks. Verify the actual ingress path and network ACL separately;
Compose configuration alone does not prove a deployed firewall boundary.

Uvicorn consumes only the standard `X-Forwarded-For` and
`X-Forwarded-Proto` headers when the immediate peer is trusted. `X-Real-IP` and
the standardized `Forwarded` header are not used for rate-limit identity.

## Security-sensitive changes: classification and approval

A change is **security-sensitive** (and therefore HIGH risk in the
classification in
[change-management.md](change-management.md#change-risk-classification))
if it touches any of:

- Authentication, session handling, or authorization
  (`api/auth.py`, `require_user`/`require_admin`, `users.role`).
- The SSRF boundary (`security/ssrf.py`) or any new outbound fetch
  of user/provider-supplied URLs.
- Rate limiting, CORS, security headers, or middleware order
  (`main.py`).
- Production configuration guards or any default that weakens a
  protection (`config.py`, e.g. `SSRF_ALLOW_PRIVATE_HOSTS`,
  `DEMO_DATA_ENABLED`).
- Secret handling, credential storage, or logging of sensitive data.
- The RAG trust boundary (retrieved-content handling, citation
  validation).
- Dependencies with network, parsing, or crypto surface.

Security-sensitive changes require **explicit human approval before
implementation** — not just review afterwards — plus:

- A written plan naming the boundary being changed and why.
- Regression tests demonstrating the protection still holds
  (negative tests: the forbidden thing is still forbidden).
- A security review of the final diff by the agent acting as
  Security Reviewer ([agent-workflow.md](agent-workflow.md)),
  explicitly acknowledged as self-review, not independent review.
- Documentation updates in this file if a control changes.

## Secret handling requirements

- Secrets come only from environment/configuration
  (`backend/.env`, git-ignored). Never commit a real credential —
  not in code, tests, fixtures, docs, screenshots, or commit
  messages. `backend/.env.example` carries placeholders only.
- Never log secrets, tokens, or full credential-bearing URLs. Rate
  limiting already identifies sessions by `session:<sha256(token)>`
  — follow that pattern; raw tokens never appear in logs.
- If a secret is ever exposed in a diff or commit, stop: report it
  immediately so the credential can be rotated. Rewriting history
  requires explicit human approval (never force-push silently).

## Security review expectations (every change)

Before reporting completion, the diff is re-read for:
authentication/authorization gaps; unvalidated input;
non-parameterized SQL; fetches bypassing `security/ssrf.py`;
secrets or sensitive data in code/logs/docs; insecure new defaults;
CORS/middleware changes; integrity risks (missing transactions,
migration edits). Findings are fixed or reported as remaining
issues — never silently accepted.

## Rules for contributors

1. Never fetch an article/provider-supplied URL except through
   `security/ssrf.py`. Never call `validate_url` and then fetch with
   a general HTTP client (that reintroduces DNS-rebinding TOCTOU).
2. New expensive or destructive endpoints default to `require_user`;
   administrative ones to `require_admin`. Do not invent parallel
   auth mechanisms or email allowlists.
3. Keep new settings behind `config.py` validators: nonsense values
   must fail at startup with the variable named, never at request
   time.
4. No secrets in code, tests, docs, or logs. Sanitized placeholders
   only (`backend/.env.example`).
5. Provider content is untrusted input — validate/normalize before
   storage; escape on render (React does this by default; never
   `dangerouslySetInnerHTML` with provider text).
6. When in doubt, favour the honest state (unavailable/unassessed)
   over a plausible-looking fabrication — this is also a security
   property (no invented sources/citations).

## Known limitations / recommendations (`NEEDS VERIFICATION` before acting)

- The rate limiter and scheduler are **process-local**: budgets reset
  on restart and do not coordinate across instances (fine for the
  single-node target deployment).
- Alert rules / saved searches accept anonymous callers and store
  `user_id = NULL` (shared). Any future multi-tenant use must revisit
  ownership semantics.
- No CSRF tokens: the API is bearer-token based (no cookie session),
  so classic CSRF does not apply; do not add cookie auth without
  adding CSRF protection.
- `SSRF_ALLOW_PRIVATE_HOSTS` remains available for isolated
  development sandboxes only — production now hard-rejects it (see
  config guards above).
