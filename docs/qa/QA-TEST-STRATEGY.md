# QA Test Strategy

## Target, date, and environment

- **Target:** active checkout `arena/7f336f59-global-event-intelligence` at `c7af159b092f31694ce5f84ba7ca1c6205433dd5`; source tree was not changed during the audit.
- **Session date supplied by Arena:** 2026-12-01 UTC. Runner/container output reported 2026-12-03T09:22–09:31Z; GitHub reports the exact-HEAD workflow created at 2026-12-02T18:29:35Z. This discrepancy is recorded as a clock/date limitation; raw timestamps are quoted where available.
- **Local environment:** Linux x86_64, kernel `6.1.158+`, glibc 2.36, Python 3.11.2, Node 22.22.3, npm 10.9.8, two reported CPUs. Backend virtualenv versions included FastAPI 0.116.1, Starlette 0.47.3, pytest 8.4.2, Uvicorn 0.35.0, HTTPX 0.28.1, and Ruff 0.14.10. Frontend lockfile included Vite 7.3.6, Vitest 3.2.7, Biome 2.6.9, and Playwright 1.65.1.
- **CI evidence:** GitHub Actions run [46940774965](https://github.com/Rash499/global_event_intelligence/actions/runs/46940774965), head SHA `c7af159b092f31694ce5f84ba7ca1c6205433dd5`, all three jobs successful.

## Evidence categories

1. **Automated tests:** backend pytest suite; frontend Vitest suite; Ruff/Biome/typecheck/build; targeted CI evidence.
2. **Scripted manual checks:** isolated FastAPI `TestClient` API/auth/CORS smoke; fresh SQLite integrity/migration checks; deterministic evaluation CLI; Uvicorn/HTTPX microbenchmark.
3. **Source/configuration inspection:** route and provider inventory, Docker/Compose and CI configuration, authentication/session storage, security middleware, Radon, Bandit, dependency audits, and import-graph scan.
4. **Blocked or unavailable:** local Playwright execution could not launch Chromium because `libnspr4.so` was unavailable; Docker and Docker Compose are not installed; no live provider, Ollama, production, cross-browser, or real deployment testing was performed.

## Isolation and safety

- Backend pytest fixtures create throwaway SQLite databases through the migration runner. Manual API and performance checks used temporary SQLite files under `/tmp`; the performance dataset was 1,500 deterministic synthetic events.
- E2E was attempted from a temporary archive of the active HEAD so the Playwright config's `backend/data/e2e.db` could not touch the checkout's existing ignored `backend/data/` contents.
- Provider fixtures are deterministic/offline. `SCHEDULER_ENABLED=false`, `OLLAMA_ENABLED=false`, and `RAG_ENABLED=false` were used for local API/performance runs. No public provider services were repeatedly called.
- Evaluation ran without `--persist` or `--write-baseline`; JSON records were written only to `/tmp`.
- No application behavior, dependency version, production database, or release/deployment workflow was changed.

## Exit criteria used

The requested targets are goals, not permission to alter measurements: backend >=80% overall and >=90% core logic; frontend >=75% overall and >=85% critical workflows. Actual backend branch-aware total was 73.69%; actual configured frontend coverage was 72.92% lines/statements. Both repository CI coverage gates passed, but those gates are lower than the requested audit goals. No single frontend “critical workflow” coverage aggregate is configured, and some critical screens are outside or at zero in the measured file set.

Release criteria also require distinguishing test success from quality. The dev evaluation baseline gate passed with zero regression, while absolute dev/holdout pass counts were 16/24 and 4/8. This is not treated as a quality sign-off.

## Limits

- Local Playwright's ten cases were unable to reach browser assertions, despite the exact-HEAD CI E2E smoke/accessibility job passing.
- No live data-provider contract validation, adversarial penetration test, secret-scanner run, production database migration, database restore, Docker image build, Compose schema/runtime check, or sustained/high-concurrency load test was performed.
- Temporary scanner reports and coverage JSON/XML are runner scratch files (under `/tmp`); the outcomes and material excerpts are summarized in the QA reports rather than committed as raw artifacts.
- Historical archive results for `master` SHA `a4beae65ddb5bcda84fba4d031594541a04c6635` are explicitly excluded from active-branch results; see [Executive Summary](QA-EXECUTIVE-SUMMARY.md).
