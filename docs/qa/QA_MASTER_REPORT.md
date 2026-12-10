# QA Master Report — Global Event Intelligence

**Verdict: CONDITIONAL for isolated development and a human-reviewed demo; NO-GO for staging or production sign-off.** The clean `origin/master` snapshot passes its unit/lint/build checks, but the exact-SHA CI run is red on one responsive-map browser test, two security issues were reproduced, the intelligence evaluation has material absolute misses, and no production deployment or live provider run was validated.

## 1. Audit target and boundaries

- **Audited source:** fetched `origin/master` at `3eecf80b5eb598f77195616a82a658cfbae6218b`.
- **Scope decision:** the user selected `origin/master`, not the dirty active branch.
- **Audit date:** 2026-12-01 UTC (Arena session date). The sandbox logged evaluation/performance runs on 2026-12-09, and GitHub returned CI run timestamps on 2026-12-07. These timestamps are later than the Arena date; the discrepancy is retained rather than normalized. Confirm timeline and dependency-feed state against the release runner.
- **Isolation:** source was extracted to `/tmp/gei-master-qa-3eecf80`. Backend tests used isolated SQLite fixtures; the performance benchmark and production-mode security probes used disposable SQLite files under `/tmp`. Provider, Ollama, Qdrant, and production services were not contacted. Dependencies/build artifacts were installed/generated only in the scratch archive and temporary virtual environment.
- **Change control:** no application source, tests, configuration, dependencies, lockfiles, CI, database schemas, or project behavior were changed. Only these seven QA documents were added to the active worktree. At audit start that worktree already had 132 modified tracked paths and 271 untracked paths and differed from the audited snapshot across 379 paths; those changes were preserved and were not tested as part of this master audit.
- Existing QA documents are retained as historical material and refer to other SHAs. Their metrics are not carried forward here.

## 2. Results at a glance

| Area | Result on the audited snapshot | Assessment |
|---|---|---|
| Backend automated tests | **432 passed**, 1 warning, 56.46 s; Ruff, application import, and `pip check` passed. | Green. Coverage gate is 70%; measured line coverage is **79.15%**. Branch coverage was not collected. |
| Frontend automated tests | **338 passed in 48 files**, 70.11 s; Biome, TypeScript, OpenAPI type generation, production build, and bundle budget passed. | Green. Included-source coverage: 90.17% lines/statements, 76.19% branches, 75.89% functions. |
| Browser E2E / accessibility CI | GitHub run **47863585242**, exact SHA: backend and frontend jobs passed; **15/16** Chromium E2E cases passed. One mobile map-height assertion failed. | **CI is red.** The same failure appeared in four consecutive master runs. Local browser execution was unavailable. |
| Intelligence evaluation | Development **28/42 exact cases passed** (14 failed, 0 errors); held-out **4/8 passed** (4 failed, 0 errors). Dev metrics exactly matched the stored baseline. | No regression against baseline does **not** mean high absolute accuracy. Do not use as unreviewed consequential decision support. |
| Performance | 1,500-event isolated SQLite/Uvicorn benchmark: map p95 **80.27 ms**; paginated event list p95 **13.44 ms**; 10-worker event-list p95 **126.70 ms**, 100/100 responses successful. | Informative local microbenchmark only; not an SLA, load/soak test, or production capacity result. Browser Web Vitals were not measured. |
| Security | Production npm audit: **0 findings**. Full npm tree: 2 critical and 5 moderate dev-tool package findings. `pip-audit`: one unique medium pytest advisory. Two application/deployment issues were reproduced (public status detail; spoofable forwarded-IP rate-limit identity). | **Open release risks.** Static scanner findings are triage leads, not confirmed exploits. |
| Deployment / integrations | Docker/Podman unavailable; no container build, restore drill, production ingress/TLS validation, live provider collection, Ollama, or Qdrant service test. | Not validated. |

See [test execution](QA_TEST_EXECUTION.md), [coverage](QA_TEST_COVERAGE.md), [performance](QA_PERFORMANCE_REPORT.md), [security](QA_SECURITY_REPORT.md), [bug register](QA_BUG_REGISTER.md), and [remediation roadmap](QA_REMEDIATION_ROADMAP.md) for commands and evidence.

## 3. Implementation and functional scope inspected

The source describes a **local-first, single-node** application: FastAPI/Pydantic APIs, React/Vite workspace, SQLite with WAL and foreign keys, versioned migrations, optional in-process scheduling, and deterministic event enrichment. Scheduler and rate-limit state are process-local; the architecture does not claim multi-instance coordination or a distributed database.

The development OpenAPI snapshot contained **96 paths and 106 HTTP operations**. API groups include authentication, events/map, historical exploration, countries/entities, alerts/rules, provider/ingestion health, reports, realtime, cases/situations/claims, platform intelligence, weather, and health/system status. The frontend uses reducer-based hash navigation; the 12 primary navigation destinations cover map, overview, analytics, events, alerts, countries, entities, historical intelligence, reports, providers, system, and evaluation, with nested event/country/weather/situation/case surfaces.

The database migration registry contains **18 ordered migrations**. Tests exercise migration creation/idempotency/rollback and legacy adoption, foreign keys, retention, pagination, history filters, map bounds, and alert ownership. Authentication uses salted scrypt password hashes and opaque bearer tokens stored as SHA-256 digests, with 30-day expiry and logout revocation. Read endpoints are mixed public/optional-user; sensitive mutations and admin indexing are guarded. The production-mode probe confirmed `/docs` and `/openapi.json` return 404, but `/api/system/status` remains unauthenticated (SEC-01).

The provider registry contains **16 adapters**. Under fresh default settings, 10 are enabled/configured and 6 are disabled and/or require operator credentials/feeds/opt-in. Registration/configuration does not prove an upstream is reachable or healthy: **no live provider was called**. Offline tests patch provider reads and cover retry, circuit-breaker, normalisation, observation processing, attribution, concurrent-run coordination, and failure isolation.

Event intelligence includes deterministic taxonomy classification, deduplication/clustering, local-gazetteer geolocation, severity/importance/confidence scoring, entity and relationship extraction, historical aggregates, convergence, anomaly baselines, and alert gates. The measured evaluation is reported separately below; implementation presence and passing unit tests do not establish real-world truth or quality.

AI/RAG scope here is **internal processing/evidence retrieval only**. The source exposes authenticated `POST /api/ai/evidence` (deterministic keyword retrieval over stored events with article citations and abstention) and admin-only `POST /api/ai/index`. No chat route, chatbot component, or chat navigation is part of the audited product surface. No Ollama or Qdrant service was available or contacted.

## 4. Quality and release blockers

### Current CI failure

The exact-SHA GitHub Actions run completed backend and frontend jobs successfully, but E2E ended **15 passed / 1 failed**. At viewport **390×844**, the `.ws-map-canvas` measured **288.921875 px** high while the retained test requires more than **295.4 px** (35% of viewport height). The test failed at `frontend/e2e/smoke.spec.ts:230`. The failure repeated in four consecutive master CI runs. Keep the product assertion and fix the responsive layout; do not classify the small delta as a clean release gate. Details are in [UI-01](QA_BUG_REGISTER.md#ui-01--responsive-map-height-fails-the-current-browser-gate).

### Intelligence quality

The versioned development set has 42 cases (41 reviewed, 1 deliberately unreviewed), with 28 whole-case passes and 14 failures. Classification accuracy is **0.7857** (33/42), macro-F1 **0.582**, deduplication F1 **0.3333**, clustering pairwise F1 **0.3636**, country accuracy **0.8529**, importance MAE **1.5714**, and calibration ECE **0.1373**. The held-out set has 8 reviewed cases: 4 whole-case passes, classification accuracy **0.625**, macro-F1 **0.4545**, importance MAE **2.25**, and ECE **0.3357**. The dev baseline delta is zero because the evaluated code and baseline metrics match; this is a regression check, not an absolute acceptance threshold. Preserve the holdout and review its four failed cases without tuning labels against it.

### Security and dependency posture

The unauthenticated production-mode status route reveals operational details including the absolute database path, migration/integrity/size metadata, CORS origins, and security/runtime flags. Separately, the backend container trusts forwarded headers from `*`, while Compose maps port 8000; a local Uvicorn reproduction showed that changing `X-Forwarded-For` rotates the IP-based rate-limit identity. Both require resolution or documented risk acceptance before any public exposure. See [security findings](QA_SECURITY_REPORT.md).

`pip-audit` found one unique medium pytest advisory (`pytest==8.4.2`, fixed upstream at 9.0.3); the Dockerfile installs the complete requirements file, including test tools. The npm production tree was clean, but the full development/test tree contained two critical and five moderate advisory-bearing package nodes. Scanner output is not evidence of a remotely reachable exploit; triage and dependency separation/update are required.

## 5. Release decision by use

| Use | Decision | Conditions |
|---|---|---|
| Local development on a trusted machine | **Conditional** | Unit/build checks pass. Keep demo data explicit; do not expose the backend directly to untrusted networks. |
| Controlled demo with synthetic/public data and human review | **Conditional** | Fix or contain status/rate-limit exposure, and disclose the intelligence-quality and single-node limitations. The current E2E check remains red. |
| Staging or shared environment | **Not ready** | Resolve the public status disclosure and forwarded-header trust, obtain a green exact-SHA E2E run, and validate an actual container/ingress configuration. |
| Production or consequential/unattended intelligence use | **No-go** | Above gates plus dependency review, backup/restore validation, live-provider verification, human acceptance of evaluation quality, and real browser/accessibility/performance testing remain outstanding. |

No full WCAG conformance claim is made. Axe ran in two browser states and the Playwright suite includes keyboard/skip-link checks, but it filters axe results to serious/critical and has no manual screen-reader/AT evaluation. No DAST, penetration test, dedicated secret scan, or sustained load test was performed.

## 6. Timestamp and provenance note

The Arena date is 2026-12-01 UTC, but the isolated runner stamped evaluation/performance logs on 2026-12-09 and GitHub API reported the exact-SHA CI run created 2026-12-07. The fetched master SHA and run results are recorded exactly as returned; verify the environment clock and rerun release gates in the actual release pipeline rather than reconciling these dates silently.
