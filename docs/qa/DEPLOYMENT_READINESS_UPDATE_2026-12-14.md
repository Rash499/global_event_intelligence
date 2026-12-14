# Deployment-readiness update — 2026-12-14

**Repository baseline:** `505221e4843d628fc446572cd120bca8cb9c0b35` (PR #152 merge).  
**Disposition:** Local/synthetic checks pass; production deployment remains **not verified**. This update supplements, rather than rewrites, the historical target-specific findings in [`DEPLOYMENT_VERIFICATION_REPORT.md`](DEPLOYMENT_VERIFICATION_REPORT.md).

## Checks completed on the current baseline

| Check | Result | Scope / limitation |
|---|---|---|
| Production-mode FastAPI smoke with a disposable SQLite DB | PASS: startup applied migrations 1–25; `/api/health` 200; `/docs` and `/openapi.json` 404; anonymous `/api/system/status` 401; clean TestClient shutdown. | Synthetic local process only; not a container or deployed service. Temporary database and pre-migration backup were removed. |
| Detailed system-status authorization | Current route requires admin. Regression test checks anonymous 401, authenticated non-admin 403, and admin 200. | Does not establish the security of every operational endpoint. |
| Backend test suite | 548 passed; one Starlette/httpx TestClient deprecation warning. | Test suite evidence; not production traffic or provider integration. |
| Frontend production build and bundle budget | PASS: 578 modules; eager JS 128.6 kB gzip (250 kB budget); lazy Globe 489.9 kB gzip (550 kB budget). The Globe chunk is 1,758.37 kB raw and Vite still emits its size warning. | Budget checks confirm lazy loading and compressed-size guardrails, not serving, ingress, or browser performance under deployment conditions. |
| Docker / Compose | NOT RUN: neither `docker` nor `docker-compose` is installed in this environment. | No image build, Compose schema check, container healthcheck, restart, volume, or cross-service test. |
| Compose topology inspection | Confirms Compose starts Vite with `npm run dev`, bind-mounts source, and publishes port 5173. | This is a development/demo stack, not a production frontend artifact or TLS/reverse-proxy topology. |

The older security report's SEC-003 reproduction describes the older audited target (`dc11ca43...`), not this current baseline: `/api/system/status` is now admin-protected, with authorization regression coverage. The historical report remains unchanged to preserve what was observed on its exact target.

## Still required before production sign-off

1. Select and document the actual deployment topology, hostnames, ingress/reverse proxy, TLS issuer, allowed origins, trusted proxy addresses, and secret-management mechanism.
2. In a Docker-capable environment, run `docker compose config`, build images, start the production-intended artifact, and record health/readiness and service-to-service smoke results. Do not treat the current development Compose frontend as production.
3. Verify persistent database storage through container recreation and restart; run and record an off-host backup/restore drill against a representative non-production database, including RPO/RTO and retention.
4. Validate external TLS, browser CORS/auth flows, logging/monitoring, restart/upgrade/rollback, and operational alerting in staging.
5. Review the separate open token-storage/threat-model concern (localStorage bearer token) against the selected deployment and client threat model.
6. Resolve the Globe chunk warning based on measured deployed performance (or document an accepted budget); the current build remains functional but emits the warning.

Until those environment-dependent checks are evidenced, status remains **not production-verified**. This report makes no claim of production approval.