# Full Project QA and Production-Readiness Report

**Assessment date:** 2026-12-12 UTC (latest execution/checks through 2026-12-13 local UTC+05:30)  
**Audited checkout:** `94ba19c14921c5478d254695c6d7052c8701b1c9` (PR #144 merge)  
**Disposition:** **NO-GO for production or unattended/consequential use. CONDITIONAL PASS for isolated development/demo use with human review.**  
**Scope:** six sequential remediation workstreams; this report consolidates what was actually changed, measured, and left open. It is not a certification, penetration test, production load test, or operational SLO sign-off.

## Executive summary

The repository has received focused hardening across reverse-proxy trust, dependency separation, authenticated real-RAG integration coverage, evaluation provenance, and Globe performance safeguards. PRs #139, #140, #141, #143, and #144 are merged. Current local backend and frontend suites pass; the latest PR's GitHub CI also passed backend, frontend, Windows SQLite, and browser E2E/accessibility checks.

The results do **not** establish production readiness. In particular, measured intelligence quality remains weak on small test data (28/42 dev cases and 4/8 held-out cases passed); the held-out sample is too small for broad generalization claims. No Docker/Compose image or persistent deployment was built or run in this environment, no local Playwright browser binary was available, no production reverse proxy/TLS topology was exercised, and no sustained/concurrent production-like workload was measured. Set production SLOs, review the intelligence acceptance bar, establish deployment/backup operations, and validate on the intended staging topology before release.

## Scope and merged workstreams

| Workstream | Change / evidence | Disposition |
|---|---|---|
| 1. Reverse-proxy trust and forwarded-header security | PR #139, merge `eca1fa3bb6aeeffa6beafeb1933d7703f5ff35cd`. Proxy trust is restricted to explicitly configured IPs/CIDRs; empty default disables trusting forwarding peers. Regression tests and CI passed. | Merged; configure exact trusted ingress peer CIDRs in deployment and test the real ingress path. |
| 2. Runtime/dev dependency separation and container security | PR #140, merge `a1283d28e4a6fd34c2de6741bc8264011207e462`. `backend/requirements.txt` is runtime-only; test/lint packages layer from `requirements-dev.txt`. Docker installs runtime requirements; image uses a non-root account, persistent `/app/data`, and a healthcheck. | Merged; image itself could not be built here (Docker/Podman unavailable). |
| 3. Authenticated API-to-real-RAG integration | PR #141, merge `fcdb452ecc0f2572d6da9105b6b1b5905de04768`. Real API, hashing indexer, SQLite retrieval, evidence hydration, and citation validation exercised against disposable SQLite data; only the optional LLM transport is controlled. Retrieved records are explicitly untrusted content in the prompt contract. | Merged; six added tests; no external model/vector service needed. |
| 4. Reproducible intelligence evaluation | PR #143, merge `061ed4d946f3534d0cb6b98ab0f3922421aa5a40`. Canonical SHA-256 of the complete dataset payload appears in run records/CLI and round-trips through persisted run detail. No label, baseline, threshold, or holdout changes. | Merged; stable/changed-input and API persistence tested. |
| 5. Globe/frontend performance | PR #144, merge `94ba19c14921c5478d254695c6d7052c8701b1c9`. Marker-cylinder radial resolution changed 20 → 10; bundle script now guards both eager JS and the lazy Globe chunk. | Merged; no FPS/GPU improvement claimed because browser profiling was unavailable locally. |

All five PRs were merged only after the user requested/confirmed each merge. For each, the four GitHub check types (backend, frontend, Windows SQLite migration/retention, E2E/accessibility) reported success. Check-run listings contained duplicate entries because both PR and branch workflows ran; all listed results were successful.

## Current validation on the audited checkout

### Locally executed

| Check | Result |
|---|---|
| Backend test suite | **540 passed**, 1 Starlette/httpx TestClient deprecation warning, 77.38 s. |
| Backend Ruff | Passed. |
| Backend `pip check` | No broken requirements. |
| Frontend Vitest | **350 passed**, 51 files, 81.09 s. One test emits an existing invalid-nesting warning (`div` inside `p`) and deliberately logs a simulated `Error: down`; neither caused a test failure. |
| Frontend Biome lint | Passed; 192 files checked. |
| Frontend TypeScript typecheck | Passed. |
| Frontend production build | Passed (578 modules). Vite still reports the intentionally lazy Globe raw chunk is above its 1,300 kB warning threshold. |
| Frontend `perf:bundle` | Passed: eager JavaScript 128.6 KiB gzip (250 KiB budget); one lazy Globe chunk 489.9 KiB gzip / 1,717.2 KiB raw (550 KiB gzip budget). |
| Dev intelligence evaluation | Run `eval-20261212T185228Z-9dfca353`, `golden_dev` v1.1.0, SHA-256 `3a4e90aa183741b67925fa18cb4827ec91ad6d607a02545e7fbf94e46af01e37`: 42 cases, 28 pass, 14 fail, 0 errors. Baseline deltas were 0.0 for all compared metrics. |
| Held-out intelligence evaluation | Run `eval-20261212T185228Z-7609c956`, `golden_holdout` v1.0.0, SHA-256 `a3fab697bdd1742b428267fa7ea58d6994dd84824020eb05c3d0aa9f07cb351c`: 8 cases, 4 pass, 4 fail, 0 errors. Run was for measurement only; no tuning against holdout. |
| Production-mode Uvicorn smoke | Passed against a temporary SQLite DB: `/api/health` returned 200; `/docs` and `/openapi.json` returned 404; anonymous `/api/system/status` returned 401. Process and temporary DB were cleaned up. This is a local single-process smoke, not a deployed environment test. |
| Production npm audit | `npm audit --omit=dev --audit-level=high`: **found 0 vulnerabilities**. This covers the production-classified frontend dependency tree only. |
| Local browser E2E attempt | **Not executed successfully:** all 18 Playwright tests failed before test bodies because the expected Chromium headless-shell executable is not installed. This is an environment/tooling limitation, not 18 product assertion failures. The corresponding GitHub CI E2E/accessibility jobs passed on PR #144. |
| Docker/Compose | Not run: neither `docker` nor `podman` is installed. No container build, Compose schema validation, container healthcheck execution, persistence/restart, or deploy smoke is claimed. |
| YAML parse | Not verified in this final environment: PyYAML and Ruby YAML parser were unavailable, and Node `js-yaml` was not installed at repository root. The GitHub workflows themselves ran successfully; that is not a Docker Compose schema check. |
| Python dependency audit | `pip-audit` was not installed in the active venv, so no new audit ran in this final pass. A prior Workstream 2 audit of the runtime requirements reported no known vulnerabilities; rerun `pip-audit -r backend/requirements.txt` in the release pipeline/staging prep and preserve its output. |

### Intelligence results and interpretation

| Metric | Dev, 42 cases | Holdout, 8 cases |
|---|---:|---:|
| Overall evaluator cases passed / failed / errors | 28 / 14 / 0 | 4 / 4 / 0 |
| Classification accuracy | 0.7857 | 0.6250 |
| Classification macro-F1 | 0.5820 | 0.4545 |
| Deduplication F1 | 0.3333 (precision 1.0, recall 0.2) | 0.0 (only one negative pair; no positive-pair evidence) |
| Clustering pairwise F1 / ARI | 0.3636 / 0.3604 | 0.0 / 1.0 (eight singleton clusters; not evidence of duplicate-detection quality) |
| Geography country accuracy / unresolved accuracy | 0.8529 / 0.8750 | 0.8333 / 1.0000 |
| Importance MAE / Spearman | 1.5714 / 0.5192 | 2.25 / −0.1494 |
| Confidence ECE | 0.1373 | 0.3357 |
| Source verification | 5/5 scenarios | 1/1 scenario |

The dev baseline comparison is **non-regression only**. Zero deltas do not mean the absolute quality is acceptable. The holdout is only eight cases; its metric estimates are highly unstable, and dedup/clustering measures in particular lack positive examples. Do not infer production-quality generalization. The larger dev set still shows recall and classification/geography failure patterns. Keep human review, communicate data coverage/uncertainty, and prohibit automated consequential decisions based only on these outputs until product owners define and meet a reviewed acceptance bar on a substantially larger, representative holdout.

Known current examples from the reproducible evaluation include missed/incorrect category assignments (dev-008/014/021/026/032/036/037/038), geography misses or false resolutions (dev-004/013/023/024/029; dev-012 also category/geography), and four missed positive duplicate pairs on dev. Held-out errors include three category mismatches and a missing US country-only location. See `docs/qa/INTELLIGENCE_EVALUATION_REPORT.md` for case-level detail and limitations; that report records its own exact-SHA provenance, while the fresh run IDs/hashes above are from this checkout.

## Security, operations, and release gates

### Verified improvements / controls

- Forwarded headers are not trusted from arbitrary peers; configure the exact proxy IP/CIDRs at the deployment boundary. An empty allowlist deliberately disables proxy trust.
- Production and development requirements are separated. Runtime image no longer needs the dev/test tool layer. A previous Workstream 2 runtime `pip-audit` run reported no known vulnerabilities; current `pip check` is clean. Re-run the vulnerability audit in release automation because this report's active environment lacked `pip-audit`.
- Production startup smoke confirms docs/OpenAPI are disabled and the public health response is minimal. Detailed `/api/system/status` is admin-protected (anonymous request returned 401).
- Database runbook describes WAL-aware SQLite Online Backup API, backup validation, restore steps, migration locking, and retention behavior. Backend tests exercise backup/recovery and database integrity protections on temporary data.
- The container source specifies a non-root app user, data volume, and `/api/health` Docker healthcheck, but those container properties are source inspection only until the image is built and executed.
- Frontend production npm audit is clean at the stated threshold. This does not audit Python packages, dev-only npm tools, base images, or the deployed artifact.

### Explicitly open before production sign-off

1. **Intelligence acceptance:** owners must set per-category recall/precision, duplicate-recall/false-merge, location-precision, calibration, and importance-ranking thresholds. Expand and independently review a representative held-out corpus across categories, geography, languages, and positive duplicate pairs. Keep holdout independent; adjudicate the one unreviewed dev label.
2. **Deployment artifact:** build the actual backend image and production frontend artifact in a Docker-capable environment. Validate non-root runtime, startup/migrations, healthcheck, persistent volume, restart behavior, reverse-proxy/CORS/TLS configuration, allowed origins, and static frontend serving. Root `docker-compose.yml` starts Vite dev mode and is for local development, not production deployment.
3. **Operational recovery:** configure scheduled, access-controlled, off-host backups and retention; define RPO/RTO; execute a restore drill on a representative copy and verify integrity, foreign keys, migrations, event/article counts, health, and authenticated workflows. The application does not provide scheduled/off-site backup rotation or encryption at rest.
4. **Observability and SLOs:** define service availability/latency, ingestion freshness and failure, queue/scheduler, database size/backup age, and RAG/provider health objectives. Configure external log/metric/alert handling and secret injection/rotation; verify logs do not disclose credentials or sensitive paths under the actual topology.
5. **Performance/load:** set representative data volumes, browsers/devices, concurrency, and latency/memory targets. Run browser traces (map startup, pan/zoom frames, long tasks, memory) and sustained API/load/SQLite contention tests. Existing local synthetic tests and bundle budgets are tripwires, not capacity claims.
6. **Dependency supply chain:** rerun Python runtime audit, production npm audit, full dev audit and image/SBOM scan at release time; review actionable advisories and record disposition. Current local `npm audit --omit=dev` returned zero; the prior runtime Python audit is not a substitute for a fresh release scan.
7. **Authentication policy:** registration/session/account-recovery, token storage/lifetime, rate-limit behavior behind the target proxy, and any multi-worker/multi-replica model require product/security review. The documented deployment model is single-process FastAPI + SQLite; process-local limits/scheduler assumptions should not be carried into a scaled topology without redesign/validation.
8. **Browser QA:** install a supported Playwright Chromium in the local/staging browser environment when reproducing; the latest GitHub CI E2E passed, but this local run could not launch. Repeat map visual and responsive checks after the marker geometry adjustment on representative devices.

## Performance interpretation

- Initial/eager JS is 128.6 KiB gzip and the lazy Globe asset is 489.9 KiB gzip. It remains out of initial preload; the new bundle budget prevents unreviewed gzip growth above 550 KiB.
- The marker resolution change reduces configured radial segments from 20 to 10. The 5,000-event normalization+clustering test completed in roughly 18–23 ms in this sandbox's jsdom runs; this excludes WebGL rendering and should not be compared directly with browser frame times.
- Vite continues to warn that the Globe file exceeds the configured 1,300 kB raw chunk advisory; its lazy loading and gzip budget are both verified, but a future dependency/chunk reduction may still be worthwhile.
- Existing API performance evidence is synthetic in-process TestClient/SQLite with small sample counts. It is not representative production network, concurrency, or tail-latency evidence. No SLO was supplied, so no pass/fail latency claim is made.

## Recommended release decision

- **Local development:** PASS with standard precautions and isolated disposable test databases.
- **Controlled demo:** CONDITIONAL PASS with synthetic or appropriately authorized data, human review, and explicit caveats about intelligence uncertainty.
- **Staging:** NOT READY until the intended image/static serving and ingress are deployed and operational/security checks above are run.
- **Production/public or consequential use:** **NO-GO** pending quality acceptance criteria and larger validated holdout, deployment/restore/observability validation, fresh supply-chain evidence, and production-like browser/load testing.

## Reproduction commands

```bash
# Backend tests and lint
cd backend
.venv/bin/pytest -q
.venv/bin/ruff check app tests scripts
.venv/bin/python scripts/run_evaluation.py --compare-baseline
.venv/bin/python scripts/run_evaluation.py --dataset holdout

# Frontend tests, quality gates, and bundle measurement
cd ../frontend
npm test
npm run lint
npm run typecheck
npm run build
npm run perf:bundle
npm audit --omit=dev --audit-level=high

# Browser E2E requires Chromium and a test backend; CI installs Chromium.
npm run test:e2e
```

This report is a snapshot, not a claim that all local limitations are resolved. Record later exact-SHA runs and changed data/deployment assumptions in follow-up evidence rather than silently updating the measurements here.
