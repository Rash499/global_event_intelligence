# Functional Test Report

## Scope and evidence classification

Functional coverage was assessed against the current active branch, not against the older `master` archive or a presumed feature list. Implemented feature areas below were identified from current API routers, frontend navigation/components, provider registry, and automated tests. Source inspection confirms implementation surfaces; only the listed automated tests and scripted API smoke establish execution evidence. No manual browser session was completed locally.

**Target:** branch `arena/7f336f59-global-event-intelligence`, HEAD `c7af159b092f31694ce5f84ba7ca1c6205433dd5`.

## Source-verified feature surface

- API routers cover authentication, health, historical events, events, countries, statistics, ingestion, interactions, AI/RAG, intelligence, evaluation, realtime, and weather.
- Runtime/OpenAPI inventory: **81 runtime route entries**, **71 OpenAPI paths**, **76 HTTP operations** (GET 56, POST 16, DELETE 3, PUT 1), plus WebSocket `/api/realtime/ws`.
- Frontend navigation/source includes Overview, Map, Events, Alerts, Countries, Entities, Providers, Reports, System, and Evaluation views; auth/session, event details/interactions, realtime updates, and a map workspace are also present.
- The provider registry instantiates **16 provider adapters**; 10 are enabled/configured under the inspected default environment. The actual enabled set is documented in [Data Pipeline Report](QA-DATA-PIPELINE-REPORT.md).

This inventory is not a claim that every route/view/provider was manually exercised.

## Scripted API and session smoke

A temporary SQLite database was created in a `TemporaryDirectory`; `ENVIRONMENT=development`, demo seeding, scheduler, RAG, and Ollama were disabled. No live provider calls were made.

| Scenario | Expected | Observed | Result |
|---|---|---|---|
| `GET /api/health` | 200/healthy | 200, `status=ok` | Pass |
| `GET /api/providers` | Provider inventory | 200, 16 items | Pass |
| `GET /api/events` on empty DB | Valid empty envelope | 200, count 0 | Pass |
| `GET /api/system/status` | Operational status | 200 | Pass functionally; security disclosure tracked separately |
| `GET /openapi.json` | Development schema | 200 | Pass |
| CORS preflight to `/api/events` from `http://localhost:5173` | Allowed configured origin | 200, matching allow-origin | Pass |
| Unauthenticated `GET /api/auth/me` | Reject | 401 | Pass |
| Synthetic account registration | Create account/session | 201 | Pass |
| Login with correct password | Return bearer session | 200 | Pass |
| Authenticated `GET /api/auth/me` | Return current account | 200 | Pass |
| Login with incorrect password | Reject | 401 | Pass |
| Logout with valid bearer token | Revoke session | 204 | Pass |
| `GET /api/auth/me` after logout | Reject revoked session | 401 | Pass |

The smoke used a synthetic account and temporary password only. The password and token were not persisted in this report.

A separate production-mode reproduction used a temporary DB and no Authorization header: `GET /api/system/status` returned 200 with `database.path`, `security.cors_origins`, and other operational settings; `/openapi.json` also returned 200. This is a confirmed information-disclosure finding, not a functional test failure; see `SEC-003` in [Defect Register](QA-DEFECT-REGISTER.md).

## Automated functional evidence

- Backend suite: **371 passed** across 16 modules. API pagination/filtering, health/provider status, authentication/role checks, event workflows, migrations, intelligence calculations, ingestion and provider normalization, RAG, realtime, and validation are covered by existing tests.
- Frontend suite: **237 passed across 33 files**. Workspace shell/navigation, map and map panel, country selection, events, alerts, auth UI, API services, evaluation view, and realtime client tests are represented.
- Generated API types: active FastAPI schema produced 71 paths and no committed-file drift on the successful type-generation rerun.
- Exact-HEAD GitHub CI run [46940774965](https://github.com/Rash499/global_event_intelligence/actions/runs/46940774965) passed backend, frontend, and E2E smoke/accessibility jobs.

## Not verified or blocked

- Local Playwright: 10 cases were collected, but all aborted before their first product assertion because Chromium could not load `libnspr4.so`. Do not classify these as 10 application defects. See [E2E Report](QA-END-TO-END-REPORT.md).
- No manual click-through, mobile device, Safari/Firefox, or screen-reader evaluation was performed.
- No live provider ingestion, external API contract, real credentials, Ollama/LLM service, production data, or production persistence was tested.
- Passing API smoke does not validate every OpenAPI operation or every frontend route.

## Conclusion

Core API, auth/session revocation, CORS, schema generation, and unit-level frontend workflows passed the checks run. The primary functional limitation is lack of local browser execution; this is partially mitigated by exact-HEAD CI success, not replaced by it. Intelligence output quality failures are tracked separately in [Intelligence Evaluation](QA-INTELLIGENCE-EVALUATION.md).
