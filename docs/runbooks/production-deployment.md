# Single-host production deployment (reference topology)

This is a deployment template, not a production sign-off. It assumes one Docker host, a host-managed TLS reverse proxy, one SQLite-backed API replica, and outbound internet access from the backend for public data providers. It does not provide certificate issuance/renewal, secret-manager integration, off-host backups, high availability, or a hardened host firewall.

## Topology

- `docker-compose.production.yml` builds the backend and the frontend static artifact.
- `frontend/Dockerfile` uses `npm ci` and `npm run build`, then serves the compiled SPA with Nginx. It does not run Vite's dev server.
- Frontend Nginx proxies `/api/` and `/api/realtime/ws` to the backend over the Compose bridge network. The browser uses same-origin relative API URLs.
- Only the frontend is published, by default on `127.0.0.1:8080`. The host TLS reverse proxy should route the selected HTTPS hostname to that loopback address and support WebSocket upgrades. The backend has no host-published port.
- SQLite data uses the named `gei_data` volume. The Compose network is not marked `internal`, because ingestion requires outbound provider access.

## Configure and start

Use a protected, untracked `.env.production` in the repository root (never commit secrets):

```dotenv
PUBLIC_ORIGIN=https://gei.example.org
GEI_HTTP_BIND=127.0.0.1
GEI_HTTP_PORT=8080
GEI_DOCKER_SUBNET=172.30.240.0/24
GEI_BACKEND_IP=172.30.240.2
GEI_FRONTEND_IP=172.30.240.3
SCHEDULER_ENABLED=false
```

Replace the example origin with the exact browser-visible HTTPS origin. Check that the example Docker subnet does not overlap any host, VPN, or other container network; choose a non-overlapping subnet and assign the backend/frontend addresses inside it if needed. The backend trusts only the configured frontend container IP for forwarded-header handling. Configure the host TLS proxy to overwrite (not trust client-supplied) `X-Forwarded-For` with the actual client address and set `X-Forwarded-Proto: https`. Keep scheduler execution disabled until provider policy, request budgets, and monitoring are reviewed; enable it only when intended. The sample does not configure provider credentials or external secrets. Restrict the env file (for example, owner read/write only) and provision secrets through the organization's approved secret-management process if needed.

Before start, install Docker Engine and the Compose plugin on the target host, review the host firewall, and ensure the TLS reverse proxy has a valid certificate and renewal plan. [`examples/gei-host-nginx.conf`](examples/gei-host-nginx.conf) is a sample host-level Nginx TLS proxy: replace the example domain and certificate paths, confirm HSTS is appropriate for the domain, and configure certificate issuance/renewal separately. The proxy overwrites client-supplied forwarding headers and supports WebSocket upgrades; the frontend container then forwards these to the API over the trusted fixed container IP. Validate the final host configuration with `nginx -t` and a real staging browser before public traffic. Then:

```sh
docker compose --env-file .env.production -f docker-compose.production.yml config
docker compose --env-file .env.production -f docker-compose.production.yml build
docker compose --env-file .env.production -f docker-compose.production.yml up -d
docker compose --env-file .env.production -f docker-compose.production.yml ps
```

Do not publish the backend port or expose port 8080 directly to the public internet. The app's `TRUSTED_PROXY_IPS` remains empty by default; do not enable forwarded-header trust without establishing the exact proxy peer addresses and testing the configuration.

## Smoke and persistence checks

From the host, verify the local frontend and the public HTTPS URL:

```sh
curl --fail http://127.0.0.1:8080/
curl --fail https://gei.example.org/api/health
```

Use a browser to verify login, an authenticated application workflow, and the realtime connection. Confirm `/docs` and `/openapi.json` are not served by the API. Inspect `docker compose ... ps` and container health before considering the service ready.

For persistence, create a disposable test account or non-sensitive test record, recreate containers without deleting volumes, and confirm it remains. Never run `down -v` against the production data volume. Before upgrades or maintenance, use [`scripts/backup-production-db.sh`](../../scripts/backup-production-db.sh) with an approved `BACKUP_DESTINATION` to create, validate, and transfer a snapshot; periodically restore it into a separate disposable volume. Follow [`database-recovery.md`](database-recovery.md); define and record remote retention, RPO, and RTO with the service owner. CI exercises the helper against a disposable local destination, not a real off-host store.

## Upgrade, rollback, and operations

- Pin and review image base versions/digests through the normal update process; rebuild and scan images before release.
- Back up the database off-host before schema-changing upgrades. Verify the backup, deploy the candidate, inspect health and logs, and retain the prior image for rollback. A code rollback may not reverse a schema migration; restore only under the recovery procedure.
- The Compose profile enables `no-new-privileges` and caps each container's local JSON log at three 10 MB files. This is bounded local retention, not centralized logging or alerting. Configure host-level monitoring for disk space, database-volume capacity, container restarts, health failures, and TLS certificate expiry. Route logs to the approved protected log sink; establish alert ownership and an incident runbook.
- Test restart, host reboot, backup restoration, and the rollback path in staging before production. This repository template does not itself schedule or verify backups, provide monitoring, or automate rollback.

## Staging acceptance

Before treating a staging deployment as release evidence, complete [`staging-acceptance-checklist.md`](staging-acceptance-checklist.md) on the intended host and retain the evidence in the approved access-controlled location. A blank or blocked checklist is not a pass; CI validation is not a substitute for staging sign-off.

## Validation status

The production Compose profile and both images were built and started in GitHub Actions run [49480081902](https://github.com/Rash499/global_event_intelligence/actions/runs/49480081902). CI checked frontend/API health, WebSocket upgrade, hidden/protected endpoints, SQLite persistence across backend recreation, and a local backup/restore integrity probe. Docker/Compose/Nginx are unavailable in the local development environment, and the CI runner is disposable. Host TLS, the actual external reverse proxy, off-host backup/restore, monitoring, and a real staging deployment remain unverified and are required before production sign-off. See the [current deployment-readiness update](../qa/DEPLOYMENT_READINESS_UPDATE_2026-12-14.md).