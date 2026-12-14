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
| Compose topology inspection | Existing root `docker-compose.yml` starts Vite with `npm run dev`, bind-mounts source, and publishes port 5173. A separate reference production profile now builds a static Nginx frontend, keeps backend un-published, uses a named DB volume, and binds web traffic to loopback by default. | Production profile is only statically reviewed; not validated by `docker compose config`, image build, or runtime. TLS/reverse proxy remains host-managed and unverified. |

The older security report's SEC-003 reproduction describes the older audited target (`dc11ca43...`), not this current baseline: `/api/system/status` is now admin-protected, with authorization regression coverage. The historical report remains unchanged to preserve what was observed on its exact target.

## Follow-up work and current limits

A reference single-host production profile is now included in [`docker-compose.production.yml`](../../docker-compose.production.yml), with a static frontend image and host-TLS-proxy pattern documented in [`production-deployment.md`](../runbooks/production-deployment.md). It is a template rather than an environment-approved topology; operator-specific hostname, TLS issuer, host firewall, secret management, and trusted proxy details still require deployment-owner decisions.

1. CI now has a production-container job intended to run `docker compose config`, build both images, start the stack, and smoke-test the frontend/API proxy. Its result is pending on this PR; this sandbox still cannot run Docker. A passing CI job is still not a substitute for a staging deployment on the target host.
2. Verify persistent database storage through container recreation/restart; run and record an off-host backup/restore drill against representative non-production data, including RPO/RTO and retention.
3. Validate external TLS, browser auth and realtime flows, host firewall, logging/monitoring, restart/upgrade/rollback, and operational alerting in staging.
4. Review the separate open token-storage/threat-model concern (localStorage bearer token) against the deployment and client threat model.
5. The bundle guard passes with the lazy Globe chunk at 489.9 kB gzip under its 550 kB budget; Vite's raw-size warning remains. Reassess on deployed performance evidence rather than treating the raw warning alone as a release blocker.

Until those environment-dependent checks are evidenced, status remains **not production-verified**. This report makes no claim of production approval.
