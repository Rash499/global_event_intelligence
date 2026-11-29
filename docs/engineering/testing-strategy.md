# Testing Strategy

Status: `IMPLEMENTED`. Principle (from `AGENTS.md`): every behaviour
change ships with tests at the layer it changed; nothing is
"verified" because it compiles.

## Suites at a glance

| Layer | Framework | Location | Command |
| --- | --- | --- | --- |
| Backend unit + API | pytest 8.4 | `backend/tests/` | `cd backend && .venv/bin/python -m pytest -q` |
| Backend lint | Ruff 0.14 | — | `python -m ruff check app tests scripts` |
| Frontend unit/component | Vitest 3.2 + Testing Library | colocated `*.test.jsx` | `cd frontend && npm run test` |
| Frontend lint | Biome 2.6 | — | `npm run lint` (`npx biome lint src`) |
| Frontend types | tsc 5.9 | — | `npm run typecheck` (`tsc -b`) |
| API contract sync | generator + git diff | `services/generatedApi.ts` | `npm run types:api` (CI diffs the result) |
| E2E + accessibility | Playwright 1.65 + axe | `frontend/e2e/smoke.spec.ts` | `npm run test:e2e` (backend on `127.0.0.1:8000`) |
| Production build | Vite | — | `npm run build` |

CI (`.github/workflows/ci.yml`) runs three jobs: **Backend tests**
(pytest + Ruff), **Frontend checks** (types:api sync, lint, tsc,
Vitest, build), **E2E smoke and accessibility**.

## Layer guidance

- **Backend** (`backend/tests/conftest.py` fixtures): tests run
  against **temporary migrated SQLite databases** — never the real
  `backend/data/events.db`. Provider HTTP and DNS are monkeypatched;
  no test may depend on live providers, Ollama, or the network.
  Relevant files: `test_security.py` (SSRF, auth, admin gating,
  rate limits), `test_foundation.py` (config guards, DB adoption,
  migration atomicity/idempotency), `test_providers_and_ingestion.py`
  (normalization, retries, circuit breaker, failure isolation),
  `test_intelligence.py` + `test_assessment.py` (dedupe/clustering,
  classification, scoring; `eval_dataset.json` regression fixtures),
  `test_rag.py` (embeddings, retrieval, citations, injection,
  Ollama-down), `test_api.py`, `test_historical.py`.
- **Frontend**: mock the API boundary (`services/api.jsx`) or the
  hook, render real components, and assert **user-visible states** —
  loading, confirmed-empty vs missing data, error + retry, stale-data
  gating, accessibility (jest-axe where relevant). Avoid asserting
  internal state or geometry that jsdom cannot measure honestly.
- **E2E**: real browser against a demo-seeded backend; reserve it
  for workflows unit tests cannot prove (real wheel/scroll
  behaviour, map rendering, mobile sheet, cross-page flows, axe on
  real pages). Keep geometry assertions to bounding boxes/overflow;
  expect the suite to take minutes, not seconds.

## Coverage reporting and thresholds

Coverage is measured in CI and locally with the same tooling; the
reports are uploaded as GitHub Actions artifacts (`backend-coverage`,
`frontend-coverage`, 14-day retention).

| Suite | Tool | Command | Baseline (2026-11) | Gate |
| --- | --- | --- | --- | --- |
| Backend | pytest-cov (`pytest-cov==7.1.0` in `backend/requirements.txt`) | `cd backend && .venv/bin/python -m pytest -q --cov=app --cov-report=term --cov-report=xml --cov-fail-under=70` | 75% lines | **fail under 70%** |
| Frontend | `@vitest/coverage-v8` (already a devDependency) | `cd frontend && npx vitest run --coverage` | 71% lines / 81% branches / 63% functions (over the `vite.config.ts` include set) | lines/statements **55%**, functions **60%**, branches **75%** (in `vite.config.ts`) |

Rules:

- Gates are set **below measured baselines** with margin for
  environment noise. They exist to catch significant regressions,
  not to chase a percentage.
- Raise gates gradually as coverage genuinely improves. **Never
  lower a gate silently** — a lowering needs justification in the PR
  (e.g. a large new module landed with its own test plan).
- Coverage is a floor, not a target: prioritize critical logic
  (intelligence pipeline, auth/SSRF, API validation) over inflating
  the number. Known-thin areas at baseline: `scheduler/runner.py`,
  `weather/scoring.py`, `rag/llm.py`, and the legacy unwired
  `processing/analyzer.py` (0% — it is not part of the pipeline; see
  `docs/architecture/backend-architecture.md`).

## Regression, performance and failure-handling suites

- **Critical regression tests** live with their domains
  (`test_intelligence.py`, `test_assessment.py` + `eval_dataset.json`,
  `test_providers_and_ingestion.py`, `test_security.py`) — the
  intelligence pipeline (dedupe/clustering, classification, scoring
  ranges, honest geography) is the most heavily pinned area by design.
- **API validation / failure handling**: `test_api_validation.py`
  pins malformed JSON, wrong field types, oversized fields, invalid
  query types, inverted/unparseable date ranges, anonymous access to
  personal endpoints, 404s, and non-leaking error surfaces.
- **Performance smoke tests**: `backend/tests/test_performance.py`
  (1500 synthetic events through `/api/map/events` and `/api/events`
  with generous time tripwires) and
  `frontend/src/components/globe/mapDataPerformance.test.jsx`
  (5000-point normalize+cluster). Tripwires catch pathological
  regressions; they are not benchmarks.
- **Synthetic fixtures**: `backend/tests/factories.py`
  (deterministic events across categories/regions, located and
  country-only) and `frontend/src/test/factories.js` (`makeEvent`).
  Tests never depend on live providers, Ollama, or the network.

## CI quality gates (`.github/workflows/ci.yml`)

Three jobs gate every PR into `master` (names are the required
status checks — see [github-branch-protection.md](github-branch-protection.md)):

- **Backend tests**: Ruff → application import validation
  (`from app.main import app`) → pytest with the coverage gate.
- **Frontend checks**: API-contract regeneration drift check → Biome
  lint → `tsc -b` → Vitest with coverage gates → production build.
- **E2E smoke and accessibility**: Playwright + axe against a
  demo-seeded real backend.

The workflow runs with `permissions: contents: read`. Dependabot
(`.github/dependabot.yml`) opens weekly pip/npm/actions update PRs;
they merge only through the same gates plus human approval — nothing
auto-merges.

### When a gate fails

1. Read the failing job's annotations/summary first (CI writes
   failure summaries for pytest/vitest).
2. Reproduce locally with the exact command from the table above.
3. Fix the cause. Never disable a job, a test, or a coverage gate to
   get green — see the no-weakening rules below and in
   [change-management.md](change-management.md).

## Writing a new test

1. Find the neighbouring test file for the module you changed and
   copy its fixture/mocking pattern (do not invent a new harness).
2. Name the test for the behaviour (`test_production_rejects_...`,
   `it("renders the structured confidence_explanation object...")`).
3. For bug fixes: first reproduce — the new test should fail on the
   old code and pass on the new. State that in the PR.
4. Deterministic data only (factories/fixtures in
   `frontend/src/test/`, JSON fixtures in `backend/tests/`). No live
   services, no wall-clock-sensitive assertions without margin, no
   production database.
5. Run the affected suite, then the full validation set (below).

## Validation set (before reporting done)

```bash
cd backend && .venv/bin/python -m pytest -q && .venv/bin/ruff check app tests scripts
cd frontend && npm run test && npm run typecheck && npm run lint && npm run build
# E2E runs in CI; locally it needs a Chromium install and a seeded backend.
```

## Mandatory validation and test evidence

- **Validation is not optional.** No task is reported complete
  until the validation set for every touched layer has run, or the
  report explicitly states why a suite could not run (e.g. no local
  Chromium for Playwright). An omitted suite is a reporting failure.
- **Report evidence, not adjectives.** The completion report and PR
  carry the exact commands and the actual counts (passed/failed/
  skipped). "Tests pass" without numbers is not evidence.
- **Regression rule.** Behaviour changes ship with tests at the
  layer changed; bug fixes ship with a test that fails on the old
  code and passes on the new (state that in the PR). HIGH-risk
  changes (risk classes in
  [change-management.md](change-management.md#change-risk-classification))
  require the *full* validation set, not just the touched suite.
- **API contracts.** If routes or response shapes change,
  `npm run types:api` must regenerate `generatedApi.ts` with no
  uncommitted drift (CI enforces this with `git diff --exit-code`).
- **Never weaken tests to get green.** Do not delete, skip, or
  loosen an existing assertion to make a suite pass; do not disable
  a suite or a CI job. If an existing test appears wrong, that is a
  separate finding to report — changing it needs justification and
  human visibility in the diff. (This repo has one recorded incident
  of an audit silently dropping an assertion; test diffs are
  reviewed for exactly that.)

## Handling pre-existing failures

1. Establish the baseline first when a failure surprises you: run
   the same suite on the untouched tree (`git stash` or a clean
   checkout) and compare.
2. A failure your change caused is yours to fix — in the change,
   not in the test.
3. A genuinely pre-existing failure is reported separately with
   evidence (command, failing test, baseline result). Do not fix
   unrelated failures inside the current task, and do not let them
   silently ride along as "known failures" without naming them.
