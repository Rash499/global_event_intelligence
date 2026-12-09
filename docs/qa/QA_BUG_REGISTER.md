# QA Bug Register — Global Event Intelligence

**Target:** clean `origin/master` snapshot `3eecf80b5eb598f77195616a82a658cfbae6218b` (user-selected). This register distinguishes reproducible application/configuration defects from measured product-quality risks, dependency advisories, and validation gaps. No fixes were applied. The separate dirty active worktree was not part of this audit.

## Summary

| ID | Priority / type | Status | Finding |
|---|---|---|---|
| SEC-01 | Medium · confirmed information disclosure | Open | Unauthenticated production `GET /api/system/status` returns database path and operational/security configuration. |
| SEC-02 | Medium · confirmed deployment/configuration weakness, exposure-dependent | Open | Docker Uvicorn trusts `X-Forwarded-For` from any peer; changing that header evades per-IP rate-limit buckets when the backend port is directly reachable. |
| UI-01 | Low product impact · CI release gate | Open | Mobile map height is 6.48 px below the explicit 35%-of-viewport assertion at 390×844; current exact-SHA CI is 15/16. |
| INT-01 | High risk for consequential/unattended use · measured quality gap, not a proven code defect | Open | Golden evaluation has material absolute misses despite a zero-delta dev baseline comparison. |
| DEP-01 | Medium upstream advisory · test tool included in backend image | Open | `pytest==8.4.2` is affected by GHSA-6w46-j5rx-g56g / CVE-2025-71176; fix reported at 9.0.3. |
| DEP-02 | Critical/moderate scanner findings · development/test dependencies | Open triage | Full npm tree has 2 critical and 5 moderate affected package nodes; production-only audit is clean. |
| COV-01 | QA measurement gap, not a product defect | Open | Backend branch coverage is not collected; frontend coverage applies only to an explicit source include set. |
| OPS-01 | Validation gap, not a confirmed deployment defect | Open | Docker, production ingress/TLS, backup/restore, real providers and external AI services were not exercised. |

## SEC-01 — Unauthenticated operational status disclosure

- **Severity:** Medium information disclosure.
- **Status:** Confirmed by a production-mode local smoke; unresolved.
- **Evidence:** In a fresh temporary SQLite database with `ENVIRONMENT=production`, an unauthenticated `GET /api/system/status` returned **200**. Response keys included `environment`, `database`, `scheduler`, `ai`, `security`, and `retention_days`; `database` included an absolute `path`, size, integrity, and migration metadata. `security` included CORS origins, demo-data state, and the SSRF private-host flag. No password or bearer token was observed. `/docs` and `/openapi.json` correctly returned **404** in the same probe.
- **Source:** `backend/app/api/intelligence.py:1500–1540`; the route has no user/admin dependency and returns the fields directly.
- **Impact:** A remote caller who can reach the API can learn environment and filesystem/configuration details useful for reconnaissance. This is not evidence of credential disclosure or database read access.
- **Reproduction:** Start the application with a new disposable `DATABASE_URL`, `ENVIRONMENT=production`, and `DEMO_DATA_ENABLED=false`; issue `GET /api/system/status` without `Authorization`. Do not use a real database.
- **Expected:** Detailed operational status is limited to an authorized operator, or a public endpoint returns only intentionally public liveness data and omits filesystem/configuration details.
- **Regression test:** Assert anonymous access to detailed status is denied (or that the response is sanitized), authenticated operator access remains functional, and `/api/health` still supports monitoring.

## SEC-02 — Spoofable forwarded IP defeats IP rate limiting

- **Severity:** Medium; deployment-exposure dependent.
- **Status:** Confirmed against the same Uvicorn proxy-header flags used by the backend Docker image.
- **Evidence:** `backend/Dockerfile:14–16` starts Uvicorn with `--proxy-headers --forwarded-allow-ips *`. `docker-compose.yml:4–5` publishes `8000:8000`. In an isolated local Uvicorn process with `API_RATE_LIMIT_PER_MINUTE=1` and those flags, unauthenticated requests to the same read path with `X-Forwarded-For: 198.51.100.10` and then `.11` both returned **200**; repeating each identity returned **429**. This demonstrates that the caller-controlled header selected the rate-limit identity in this configuration.
- **Source:** `backend/app/main.py:242–267` uses `request.client.host` when no valid bearer session exists; Docker trusts forwarded headers from every peer. The limiter is fixed-window and process-local.
- **Impact:** If the backend port is reachable directly by untrusted clients, callers can rotate a spoofed forwarded address to obtain fresh per-IP buckets. This weakens read and route-specific write throttles. A correctly configured trusted reverse proxy that overwrites forwarded headers and prevents direct backend access changes the exposure, but the repository configuration does not enforce that boundary.
- **Reproduction:** Use a disposable DB and the Docker Uvicorn flags; set a limit of 1/minute; send sequential requests with different `X-Forwarded-For` values. Do not send traffic to a live deployment.
- **Expected:** Only explicitly trusted proxy hops can supply the client identity, and direct untrusted peers cannot choose their own rate-limit key.
- **Regression test:** With the deployed proxy trust list, vary caller-supplied XFF while keeping the same direct peer; it must not create new identities. Also verify the intended trusted proxy path preserves the real client address.

## UI-01 — Responsive map height fails the current browser gate

- **Severity:** Low observed UI delta; current CI release gate is blocked.
- **Status:** Confirmed in GitHub Actions on the exact target SHA; repeated in four consecutive master runs.
- **Evidence:** Run [47863585242](https://github.com/Rash499/global_event_intelligence/actions/runs/47863585242) reports 15 passed and 1 failed. At **390×844**, `.ws-map-canvas` height was **288.921875 px**, while `frontend/e2e/smoke.spec.ts:230` asserts `> 0.35 × 844 = 295.4 px`. The failure is repeated in runs `47860197376`, `47861151351`, and `47862291077` at the same viewport/assertion. The measured deficit is about **6.48 px**; the evidence does not show the map is otherwise unusable or horizontally overflowing.
- **Impact:** CI is red, and the mobile map does not meet its current minimum-height contract. Fifteen other browser scenarios passed in the latest run.
- **Expected:** The map reaches the existing height threshold while remaining within the viewport and without overflow.
- **Regression test:** Keep the 35% criterion; correct layout sizing and preserve the nine-size responsive sweep. Require 16/16 E2E cases to pass on Chromium CI.
- **Local limitation:** No browser binary was installed in this runner, so this failure was not independently rerun locally.

## INT-01 — Absolute intelligence quality remains below safe autonomous-use evidence

- **Type / severity:** Measured quality risk; high if outputs drive consequential or unattended decisions. This is not a claim that every prediction is wrong or a root-caused code defect.
- **Status:** Reproduced with the versioned deterministic evaluation runner.
- **Evidence:** `golden_dev` v1.1.0: 42 cases, 41 reviewed and 1 deliberately unreviewed; **28 passed / 14 failed / 0 errors**. Classification accuracy is 33/42 (0.7857), macro-F1 0.582, dedup F1 0.3333, clustering pairwise F1 0.3636, country accuracy 0.8529, importance MAE 1.5714, ECE 0.1373. `golden_holdout` v1.0.0: 8 reviewed cases; **4 passed / 4 failed / 0 errors**, classification accuracy 5/8 (0.625), macro-F1 0.4545, importance MAE 2.25, ECE 0.3357. The stored development baseline comparison returned zero delta on every reported metric.
- **Examples:** dev-008 classifies a flood as `severe_weather` rather than `natural_disaster`; dev-004 misses Vanuatu geography; dev-013 assigns Singapore where ground truth is unresolved; dev-012 assigns Sri Lanka/transportation instead of Japan/economic; held-out hold-004 misses country-only US geography. The unreviewed dev-021 label is also a failed case and must remain visibly unreviewed.
- **Impact:** Baseline non-regression is not an accuracy/fitness certificate. Do not rely on this engine without human review for high-impact decisions.
- **Reproduction:** From backend, run `python scripts/run_evaluation.py --dataset dev --compare-baseline` and `python scripts/run_evaluation.py --dataset holdout`. Both commands exit 0 while reporting the case misses; exit 0 means the evaluation ran, not that all cases passed.
- **Regression / data governance:** Keep the holdout untouched during tuning. Label corrections require human review, dataset versioning and a changelog entry. Acceptance thresholds are a product decision, not to be manufactured by weakening the baseline.

## DEP-01 — Test dependency advisory is present in the backend image

- **Severity:** Medium upstream GHSA severity; deployment exploitability not established.
- **Status:** `pip-audit` finding; no dependency changes made.
- **Evidence:** `backend/requirements.txt` pins `pytest==8.4.2`; `pip-audit -r requirements.txt` reported two duplicate rows for one unique advisory: `PYSEC-2026-1845`, `GHSA-6w46-j5rx-g56g`, `CVE-2025-71176`. GitHub advisory metadata labels it **medium**, describes vulnerable Unix pytest temporary-directory handling, and reports **9.0.3** as the first patched version. `backend/Dockerfile:3–4` installs the entire requirements file, so the test runner is present in the built image even though the service does not invoke pytest at request time.
- **Impact:** Increases production image contents and local multi-user test-run risk. It is not evidence of a remotely reachable application endpoint exploit.
- **Regression / acceptance:** Separate runtime from development/test requirements or update to a compatible patched version; rebuild and audit the actual runtime image and run the full test suite. No fix was applied during this read-only audit.

## DEP-02 — Development/test npm dependency advisory nodes

- **Severity:** npm reports 2 critical and 5 moderate affected package nodes in the full dependency tree; these are development/test packages, not findings in the production-only tree.
- **Status:** Confirmed scanner output; triage/update required.
- **Evidence:** `npm audit --omit=dev --audit-level=high` reports 0 vulnerabilities. Full `npm audit --json` reports 7 affected package nodes: critical `vitest` (direct, installed 3.2.7) and `tinypool`; moderate `@vitest/coverage-v8`, `@vitest/mocker`, `glob`, `minimatch`, and `test-exclude`. The reported fix path is Vitest 5.1.2, a semver-major change.
- **Impact:** Development/CI test tooling carries advisories; do not misstate this as 2 critical vulnerabilities in the shipped browser bundle. The CI workflow runs these tools on pull-request code, so maintainers should still review the test-runner threat model.
- **Regression / acceptance:** Review the individual advisories and upgrade only with compatibility testing; retain all coverage thresholds and ensure test/build/typecheck jobs still pass. Production audit remains required.

## COV-01 / OPS-01 — Validation gaps (not confirmed product defects)

- Backend line coverage is 79.15%, but the coverage XML reports zero branch opportunities because branch coverage is not enabled. The frontend’s 90.17% line figure covers only the paths listed in `vite.config.ts`, not every frontend file. These are measurement limits; do not infer untested code is defective.
- Docker/Podman, a production reverse proxy, TLS, persistent-volume behavior, backup/restore, and real upstream services were not available. These items remain **not validated**, not failed.
- No local browser executable was available. The E2E suite was collected (16 tests) but local UI assertions were not run.

## Scanner-only leads — not confirmed exploitable bugs

Bandit reported 79 findings: 1 high, 69 medium, 9 low. Its high `B324` is MD5 in deterministic feature hashing (`app/rag/embeddings.py`), not password/session/signature code. It also reported 66 `B608` possible SQL-construction findings and XML/parser warnings. Representative SQL code uses fixed SQL fragments and bound values, but not all flagged sinks received a complete taint review. Do not label these as confirmed SQL injection or XML exploits without targeted review/reproduction. Details are in [Security Report](QA_SECURITY_REPORT.md).

## No-fix disposition

This is a read-only QA register. No source, tests, configuration, dependencies, thresholds, datasets, or project behavior were changed. See [Remediation Roadmap](QA_REMEDIATION_ROADMAP.md) for ordered acceptance criteria.
