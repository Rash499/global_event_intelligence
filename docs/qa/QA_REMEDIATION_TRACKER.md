# QA Remediation Tracker

**Audit baseline:** `master` at `8a87d28` (PRs #76–#80 merged).
**Remediation branch:** `arena/54ac7212-global-event-intelligence`.
**Date:** 2026-12-03. Historical sources: `QA_AUDIT_REPORT.md`,
`UI_UX_QA_REPORT.md` / `UI_UX_DEFECTS.md`, `PROJECT_QA_FOLLOWUP_REPORT.md`,
`POST_MERGE_QA_REPORT.md` (audit-era code `bfdc4e8` / `769c70f`).

Status key: FIXED = fix present **and** regression test executed in this
remediation; FIXED- PRIOR = remediated before this pass, re-verified here by
running the pinning tests; NOT REPRODUCIBLE = current behaviour does not
reproduce; PARTIALLY FIXED; BLOCKED; DOCUMENTED = accepted with rationale.

| ID | Sev | Finding | Status | Evidence (executed) | Action |
|---|---|---|---|---|---|
| SEC-01 | P1 | Cross-account read/delete of alert rules & saved searches | FIXED- PRIOR | `test_qa_fixes.py::test_alert_rules_and_saved_searches_are_owner_scoped` passes; owner predicates in `api/intelligence.py` list/delete | None |
| SEC-02 | P1 | FIRMS credential in logs, persisted errors, public health API | FIXED- PRIOR + strengthened | `test_redact_secrets_*`, `test_provider_error_persistence_is_redacted` pass; **new** `test_synthetic_secret_never_reaches_health_api` asserts the exact marker `QA_SYNTHETIC_SECRET_DO_NOT_LEAK_12345` absent from `/api/providers` | Rotation recommendation recorded in SECURITY_REMEDIATION_REPORT |
| SEC-03 | P1* | Alert inbox/status global; ownership contract undefined | FIXED- PRIOR (contract defined) | Alerts inherit rule ownership (shared `user_id NULL` = shared; owned = owner-only); `test_alerts_inherit_rule_ownership` passes; contract documented in `docs/features/alerts.md:20,53` and `api/intelligence.py:1213` | None |
| REL-01 | P2 | Scheduler child tasks not drained at shutdown | FIXED- PRIOR | `test_scheduler_jobs_are_tracked_and_drained` passes; tasks tracked in `scheduler/runner.py` (`_job_tasks`, bounded `cancel_running_jobs`) | None |
| UIX-01 | P1 | “Feeds OK” with zero healthy providers | FIXED- PRIOR | `WorkspaceHeader.jsx` requires `healthy > 0` for OK (comment cites UIX-01); `WorkspaceShell.test.jsx` passes (31 shell/workspace tests run) | None |
| UIX-02 | P1 | Mobile brand/search buttons unnamed | FIXED- PRIOR | Visually-hidden name text (no divergent aria-labels); `WorkspaceShell.test.jsx` passes; CI E2E axe scans green | None |
| UIX-03 | P1 | Command palette focus escapes modal; Escape unreliable; no focus return | FIXED- PRIOR | `workspace.test.jsx` “CommandPalette focus containment (QA UIX-03)” passes | None |
| UIX-04 | P2 | Country timeline not keyboard-focusable | FIXED- PRIOR | `CountriesView.jsx:18` `tabIndex={0} role="region" aria-label="Seven-day activity timeline"`; `CountriesView.test.jsx` passes | None |
| UIX-05 | P2 | Whitespace-only display name reached server | FIXED- PRIOR | `AuthLanding.jsx:97-99` client trim-guard + field error; `AuthLanding.test.jsx` in green suite; backend validation retained | None |
| UIX-06 | P2 | Migrations render `v[object Object]` | FIXED- PRIOR + pinned | `SystemView.jsx:57` renders `entry.version`; **new** `SystemView.test.jsx` uses object fixtures and asserts no `[object Object]` | None |
| UIX-07 | P2 | Jobs labelled “scheduled” while scheduler disabled | FIXED- PRIOR + pinned | `SystemView.jsx:85-88` “scheduler off” badge; **new** test asserts no “scheduled” label when disabled | None |
| UIX-08 | P2 | Password toggle 22px target | FIXED- PRIOR | `auth.css:328-336` min 24×24 with WCAG comment; auth suites green | None |
| DEP-01 | P2 | 3 high npm advisories (vite, follow-redirects, source-map-js) | **FIXED HERE** | `npm audit fix`: vite 7.3.6→7.3.8, follow-redirects 1.16.0→1.16.3, source-map-js 1.2.1→1.3.0 (installed versions read from node_modules); `npm audit --omit=dev` now **0 vulnerabilities**; CI gate added (`.github/workflows/ci.yml`) | None |
| DEP-02 | — | Dev-only criticals (vitest, tinypool) + pip-audit starlette via FastAPI pin | DOCUMENTED (accepted) | Fix requires majors (vitest 5 / FastAPI permitting starlette ≥0.49.1/1.x); out of “no unnecessary majors” bound. Paths in SECURITY_REMEDIATION_REPORT | Schedule framework upgrade separately |
| PERF-01 | P3 | `EventInvestigation.jsx` static+dynamic import defeats lazy chunk; 1.2MB globe chunk | **FIXED HERE** (warning) | `ConfidenceExplanation` extracted to its own module; build warning gone; investigation is its own 13.5 kB chunk; globe chunk unchanged (lazy, map-only) | Device budgets still open (PERF-RISK-01) |
| QA-FU-03 | P2 | Providers/Reports/System views at 0% test coverage | **PARTIALLY FIXED HERE** | **New** `SystemView.test.jsx`, `ProvidersView.test.jsx`, `ReportsView.test.jsx` (4 tests, real-shaped fixtures); EntitiesView covered in earlier phases. Frontend functions coverage 63.04% ≥ 60 gate | Continue component coverage opportunistically |
| DOC-01 | P3 | Docs advertise removed `/api/ai/query|status|suggestions` | **FIXED HERE** | README §8.4 already correct; stale rows removed (README §8.3), `docs/runbooks/ai-troubleshooting.md` rewritten to internal-RAG reality; 404 contract pinned by `test_rag.py` | None |
| DOC-02 | P3 | AGENTS.md migration range “1–12” (actual 17) | **FIXED HERE** | `AGENTS.md` now “1–17 … registry is authoritative” | None |
| DOC-03 | P3 | Runbook claimed no Docker/Compose exists | FIXED- PRIOR | `docs/runbooks/local-development.md:13` describes compose accurately | Docker execution BLOCKED (no Docker in sandbox) |
| E2E-01 | P2 | Playwright timeouts (event details, mobile sheet, responsive sweep; post-merge Intel-tab hit target) | NOT REPRODUCIBLE (CI) | Local browser unavailable (blocked egress); GitHub E2E green on every recent head incl. the dock-tab test (runs `47091063329`, `47093358146`, and this PR's run) | Keep CI E2E as gate |
| SCOPE-01 | P3 | `watchlists` table without CRUD/UI | DOCUMENTED | Superseded in product: alert watchlists delivered as `alert_rules.situation_id` + quiet periods (Phase 10, migration 17); schema table is legacy | Product decision if standalone watchlists return |
| INT-01 | P2 | Evaluation 26/42; dedup recall 0.33; multilingual gaps | PARTIALLY FIXED (earlier phases) / documented | Now **28/42**, accuracy 0.786, macro-F1 0.582, multilingual 2/2, geo country acc 0.853; dedup precision 1.0 retained deliberately — see INTELLIGENCE_EVALUATION_REPORT | Dedup recall needs semantic matching; do not loosen deterministic matcher |
| CI-01 | P3 | Merge-SHA CI run cancelled; no audit gate; branch protection unverifiable | PARTIALLY FIXED | Audit gate added; later merge SHAs have green runs; branch protection API returns 403 to this token → cannot verify (BLOCKED) | Repo admin to enable/confirm protection |

\* SEC-03 was “scope-dependent P1 if per-user” in the audit; the contract is
now defined and enforced, closing the ambiguity the audit flagged.

## Round 2 re-baseline (2026-12-03, PR #83)

Re-verified after PR #81 (design assets) and PR #82 (QA remediation)
landed on `master` (`622de76`). Backend 415 passed pre-change; 416 after.

| ID | Sev | Finding | Status | Evidence (executed) | Action |
|---|---|---|---|---|---|
| MAP-02 (new) | P2 | Map legend swatches (hardcoded hexes) drifted from the canonical severity palette markers paint | **FIXED HERE** | `MapView.jsx` legend derived from `SEVERITY_BANDS`/`PALETTE`; new `MapView.test.jsx` pins legend dot colours to the canonical palette order | None |
| DEP-02a | P2 | Starlette 0.47.3 advisories via FastAPI 0.116 `<0.48` pin | **FIXED HERE** | `fastapi==0.135.4` + `starlette==1.3.1` pinned; pip-audit on the pinned runtime set is clean (remaining pip-audit rows are venv tooling only: pip/pytest/setuptools); full backend 416 passed; generated API types diff is additive-only (`ValidationError.input/ctx` optional) | None |
| PERF-02 (new) | P3 | Map marker payload ~796 KB uncompressed at 1,500 events | **FIXED HERE** | `GZipMiddleware` (min 1 KB) added; `test_large_json_responses_are_gzip_compressed` passes. Measured: 795,722 B decoded → 27,161 B gzip (29×) on synthetic factory data — ratio will be lower on real text; response schema unchanged | None |
| QA-FU-03b | P2 | Frontend branch coverage 75.08% vs the ~80% aspiration | PARTIALLY FIXED HERE | **76.00%** branches (statements/lines 85.31%, functions 71.47%); new interaction tests: Situations note/split/map-navigation, Entities verification + `EntityGraphSvg` dash encoding, EventsView sort/state/chips/pagination/saved-view lifecycle. 287 tests / 41 files | Continue toward 80% with interaction tests; never lower the 75% gate |
| MAP-01 | P3 | Viewport-aware map loading not implemented | DOCUMENTED (re-checked) | No in-repo finding justifies a viewport contract change; payload is compressed (PERF-02) and counts/limits already bound the response | Revisit if measured device timing shows need |

## Post-merge hotfix (2026-12-03)

| ID | Sev | Finding | Status | Evidence (executed) | Action |
|---|---|---|---|---|---|
| UIX-09 (new) | P1 | `EventInvestigation` crashed at runtime: `ReferenceError: ConfidenceExplanation is not defined` — the PERF-FU-01 extraction left only a re-export (`export { default as ConfidenceExplanation } from "./ConfidenceExplanation.jsx"`), which creates no local binding for the JSX use at line 179. Tests missed it: `workspace.test.jsx` imported the named export (works) but never rendered `EventInvestigation` | **FIXED** | New `EventInvestigation.test.jsx` reproduces the exact crash pre-fix (stack at :179) and passes post-fix; full frontend 288 passed, `tsc -b`, lint, production build clean. Also swept `src/` for other re-export-without-binding instances — only `Globe.jsx` passthrough (safe) remains | None |
