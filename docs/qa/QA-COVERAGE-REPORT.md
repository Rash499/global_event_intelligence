# Coverage Report

## Results and thresholds

Coverage was measured against the active branch. The repository's CI gates passed, but the requested audit goals did not.

| Surface | Measured result | Requested goal | Status |
|---|---|---|---|
| Backend branch-aware total | **73.69%** | >=80% overall | Below goal |
| Backend line coverage | **76.77%** (7,070/9,209) | Supporting metric | Also below 80% lines; the branch-aware total is below the requested 80% goal |
| Backend branch coverage | **63.40%** (1,751/2,762; 479 partial branches) | Exercise security/data-integrity branches | Low; branch behavior remains materially uncovered |
| Frontend lines/statements, configured include set | **72.92%** (3,668/5,030) | >=75% overall | Below goal |
| Frontend branches | **79.59%** (983/1,235) | Supporting metric | The requested critical-workflow goal is 85%; no aggregate for that goal is configured |
| Frontend functions | **60.64%** (131/216) | Supporting metric | Low |

Backend used `pytest --cov=app --cov-branch`; the 73.69% value is the branch-aware combined total printed by pytest-cov. The XML reports separate line and branch rates. Frontend V8 coverage is limited to the `include` list in `frontend/vite.config.ts`; it is not a whole-repository percentage. Auth/session modules are tested but are not included in that measured set, so the percentage cannot be called a full frontend or full workflow score.

## Backend uncovered areas

Selected per-file `Cover` percentages from the branch-aware pytest table (combined line/branch coverage; not line-only rates):

- `app/api/interactions.py` 19%; `app/api/countries.py` 33%; `app/api/historical.py` 48%; `app/api/events.py` 61%.
- `app/weather/scoring.py` 13%; `app/weather/service.py` 14%; `app/weather/client.py` 27%.
- `app/scheduler/runner.py` 38%; `app/ingestion/providers/news.py` 41%; `app/ingestion/providers/structured.py` 51%.
- `app/rag/llm.py` 39%; `app/rag/vector_store.py` 56%; `app/rag/embeddings.py` 52%; `app/rag/indexer.py` 64%.
- Zero coverage in optional/unexercised modules includes `app/ai/ollama.py`, `app/ai/prompts.py`, `app/ai/schemas.py`, `app/processing/analyzer.py`, and standalone GDELT/Google News/RSS ingestion adapters. Live services were intentionally not called.

Some core logic is more thoroughly covered (for example, evaluation metrics 98%, migrations 95%, and evaluation engine 90% in the branch-aware report), but no aggregate core-logic score demonstrates the 90% goal.

## Frontend uncovered areas

Within the configured coverage set:

- 0% lines: `EntitiesView.jsx` (125 lines), `ProvidersView.jsx` (175), `ReportsView.jsx` (163), and `SystemView.jsx` (127).
- `EventInvestigation.jsx` 18.38%; `OverviewView.jsx` 69.64%; `AlertsView.jsx` 60.94% lines and 27.77% functions.
- Core map/event modules have better line coverage but still branch/function gaps: `MapView.jsx` 89.15% lines / 79.55% branches / 33.33% functions; `MapIntelPanel.jsx` 84.49% / 85.64% / 62.50%; `EventsView.jsx` 86.52% / 61.05% / 27.77%; `CountriesView.jsx` 98.45% / 73.00% / 85.71%; `EvaluationView.jsx` 84.17% / 66.66% / 55.55%.

The component tests do not substitute for full browser tests. Local E2E did not run because Chromium could not load `libnspr4.so`; CI passed the E2E smoke/accessibility job on the exact HEAD.

## Gates and measurement integrity

- Backend CI/test command uses `--cov-fail-under=70`; 73.69% branch-aware coverage passes that repository gate.
- Frontend config thresholds are lines 55%, statements 55%, functions 60%, branches 75%; observed values pass those configured gates.
- These lower repository gates do not satisfy the audit's 80% backend and 75% frontend goals. No tests were removed, assertions weakened, thresholds lowered, or coverage numbers manipulated.

## Recommended coverage priorities

1. Add focused tests for the unauthenticated system-status response and authorization/redaction policy.
2. Cover event interaction/country/history API branches and provider parsing/retry failure paths with mocks.
3. Add isolated weather service/scoring and scheduler lifecycle tests without live calls.
4. Add UI tests for Entities, Providers, Reports, System, and EventInvestigation error/empty/permission states.
5. Raise CI thresholds only after the measured gaps close; define an explicit critical-workflow coverage set before claiming 85% coverage.
