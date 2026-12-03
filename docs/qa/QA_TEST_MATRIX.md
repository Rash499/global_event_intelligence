# QA Test Matrix — Remediation Verification

Executed 2026-12-03 on branch
`arena/54ac7212-global-event-intelligence` (baseline `master@8a87d28`).
“Evidence” = the exact suite/artifact that produced the result.

| Category | Test / check | Expected | Actual | Status | Evidence |
|---|---|---|---|---|---|
| Backend unit/API | Full pytest | all pass | **415 passed** | PASS | `pytest -q` |
| Backend coverage | pytest --cov=app | ≥70% gate | **79%** | PASS | `--cov-report=term` TOTAL |
| Backend lint | Ruff | clean | clean | PASS | `ruff check app tests` |
| Security | test_qa_fixes (9) + test_security | ownership, redaction, scheduler drain, headers | all pass | PASS | targeted run |
| Security marker | synthetic secret → /api/providers | marker absent | absent | PASS | `test_synthetic_secret_never_reaches_health_api` |
| Frontend unit | Vitest full | all pass | **279 passed / 41 files** | PASS | `npm run test` |
| Frontend coverage | Vitest --coverage | functions ≥60, branches ≥75, lines ≥55 | 66.2 / 75.1 / 83.9 | PASS | coverage run |
| Frontend types/lint/build | tsc -b, Biome, Vite build | clean; no mixed-import warning | clean; warning eliminated | PASS | build output |
| API contract | `npm run types:api` + diff | no drift | regenerated (95 paths), committed | PASS | CI step also enforces |
| Dependency audit | `npm audit --omit=dev` | 0 high/critical | **0 vulnerabilities** | PASS | audit JSON |
| Python deps | pip check / pip-audit | consistent | pip check clean; starlette documented | PASS w/ note | SECURITY_REMEDIATION_REPORT |
| Evaluation | run_evaluation --compare-baseline | no regression | 28/42, all deltas 0.0 | PASS | INTELLIGENCE_EVALUATION_REPORT |
| Migrations | fresh DB startup | 1–17 apply | applied cleanly (perf-smoke DB) | PASS | startup log |
| Performance | 1,500-event endpoint smoke | 200s, sane latency | table in PERFORMANCE_BASELINE | PASS (smoke) | TestClient script |
| Browser E2E + axe | Playwright (CI) | green | green on recent heads incl. dock-tab test | PASS (CI) | GH runs 47091063329 / 47093358146 / this PR |
| UIX regressions | SystemView/ProvidersView/WorkspaceShell/workspace suites | labels, names, focus | pass | PASS | targeted Vitest runs |
| Docker/Compose execution | build/start services | — | not run (no Docker in sandbox) | BLOCKED | — |
| Branch protection | required checks on master | enabled | API 403 — unverifiable | BLOCKED | SECURITY_REMEDIATION_REPORT |
| WCAG 2.2 AA full conformance | manual AT + contrast audit | — | automated axe only (CI) | NOT CLAIMED | UI_UX_QA_REPORT limits stand |
