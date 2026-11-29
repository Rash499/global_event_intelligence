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
| Rate limiting | process-local per-identity budgets; stricter write buckets (ingestion/ai-index/seed); identity = client IP or `session:<sha256(token)>` for valid sessions — raw tokens never used/logged | `security/ratelimit.py`, `main.py` |
| Response hygiene | `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`; API errors are generic `{detail}` without internals | `main.py` middleware |
| SQL injection | parameterized queries everywhere; Pydantic-validated inputs at the boundary | `database/`, `api/` |
| CORS | explicit allowlist from `CORS_ORIGINS`; wildcard rejected in production | `main.py`, `config.py` |
| Secrets | configuration via environment only (`.env` git-ignored, `.env.example` placeholders); no secrets in code or logs | `config.py` |
| RAG trust boundary | retrieved article text is untrusted; injection attempts detected/flagged; citations validated against the DB, unknown references dropped; assistant never fabricates sources | `rag/` |
| Frontend session expiry | reload-time 401 clears the token (`AuthContext`); mid-session 401 (non-auth endpoints) clears it and dispatches `gei:session-expired` → signed-out UI | `services/api.jsx`, `components/auth/AuthContext.jsx` |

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
