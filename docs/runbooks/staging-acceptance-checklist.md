# Staging deployment acceptance checklist

Use this checklist on the intended staging host before any production release. It is an evidence worksheet, not a claim that staging or production has been tested. Record the date, operator, release commit/image digests, host/environment identifier, and links to protected evidence. Do not include credentials, tokens, personal data, or raw secrets in the evidence.

## Release and environment record

| Field | Value |
|---|---|
| Validation date / operator | |
| Candidate Git commit | |
| Backend and frontend image digests | |
| Staging hostname / host identifier | |
| Approved change or deployment ticket | |
| Evidence location (access-controlled) | |

## Preflight

- [ ] Review `docker-compose.production.yml` and the staging `.env.production`; verify the public origin, fixed subnet/IPs, loopback bind, and absence of a published backend port.
- [ ] Confirm the chosen Docker subnet does not overlap host, VPN, or other container networks.
- [ ] Confirm secret handling, file permissions, host firewall rules, DNS, TLS certificate chain/expiry, and renewal ownership.
- [ ] Validate the host proxy configuration (`nginx -t` when using the provided Nginx example); verify forwarded headers are overwritten and WebSocket upgrades are enabled.
- [ ] Run Compose config validation, build the candidate images, and record immutable image digests.
- [ ] Confirm an approved backup destination and retention policy are configured; do not treat a local destination or CI run as off-host evidence.

## Deployment and application checks

- [ ] Deploy with the production Compose profile and confirm all services are healthy; verify backend is not publicly reachable and only the intended TLS ingress is exposed.
- [ ] Check the local frontend and public HTTPS health endpoints; record status and response time.
- [ ] Verify the certificate chain, hostname, expiry, HTTP-to-HTTPS behavior, and absence of mixed-content errors from a browser outside the host.
- [ ] Verify login, logout, session expiry, an authenticated representative workflow, authorization boundaries, and expected error handling.
- [ ] Verify the realtime WebSocket connects through the public TLS proxy and remains functional after reconnect.
- [ ] Confirm API docs and OpenAPI routes are not exposed, and anonymous access to protected system status is rejected.
- [ ] Inspect container health, restart counts, logs, host disk, and database-volume capacity; verify logs contain no secrets.
- [ ] Verify provider connectivity and scheduler behavior match the approved configuration; keep scheduling disabled unless explicitly reviewed and monitored.

## Persistence, backup, and recovery

- [ ] Create a clearly disposable, non-sensitive staging record; recreate the application containers without removing the named data volume and verify persistence.
- [ ] Run `scripts/backup-production-db.sh` with the approved remote `BACKUP_DESTINATION`; verify the snapshot and checksum exist at the remote destination and record the result without exposing database contents.
- [ ] Restore the backup into a separate disposable volume/environment using `docs/runbooks/database-recovery.md`; run integrity and foreign-key checks and verify application startup.
- [ ] Record measured backup duration, restore duration, observed data-loss window, and compare with owner-approved RPO/RTO and retention requirements.
- [ ] Verify backup access controls, encryption at rest/in transit, retention expiry, and deletion behavior with the storage owner.

## Operations and release decision

- [ ] Verify centralized log delivery, monitoring, alert routing/ownership, disk and volume thresholds, container health/restart alerts, and TLS expiry alerts.
- [ ] Exercise host restart/reboot behavior and confirm services recover without manual intervention.
- [ ] Exercise the documented upgrade and rollback path on staging. Confirm the prior image is available and understand whether the migration is backward-compatible; do not assume code rollback reverses schema changes.
- [ ] Record open defects, exceptions, and compensating controls; assign owners and due dates.
- [ ] Obtain explicit service-owner and operations/security sign-off before production use.

## Results

| Check area | PASS / FAIL / BLOCKED | Evidence reference | Finding / owner |
|---|---|---|---|
| Preflight / ingress | | | |
| Health / auth / realtime | | | |
| Persistence / backup / restore | | | |
| Monitoring / restart / rollback | | | |
| Final owner decision | | | |

A blocked or unperformed check is not a pass. This worksheet does not replace incident, security, privacy, or change-management procedures. Current repository CI validates disposable infrastructure only; it does not satisfy any host-specific item above or confer production approval.
