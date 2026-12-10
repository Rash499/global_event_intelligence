# Full Project QA Report — Global Event Intelligence

- **Required report path:** `docs/qa/FULL_PROJECT_QA_REPORT_2026-12-10.md`
- **Audited source:** `origin/master` at exact commit `7916e15c0463ce434dc4e02c34782e7964596c10` (merge PR #121)
- **Git tree:** `b3146f1d35d9cd6151b6197f244453f7745191fb`
- **Assessment:** **CONDITIONAL for isolated development / synthetic demos; NO-GO for public production sign-off**
- **Change control:** No application, test, dependency, migration, configuration, or lockfile code in the active checkout was changed. The requested QA report/evidence files are documentation-only deliverables.

> **Date consistency note:** The controlling audit-session date is **2026-12-01 UTC**. GitHub/sandbox artifacts report **2026-12-10** timestamps (including Actions run `48522834241` and local logs), which are future-dated relative to that date. The requested report filename is retained, and recorded artifact timestamps are preserved rather than silently normalized; the discrepancy is unresolved. The report uses the requested filename.

## 1. Executive summary

The exact-target backend, frontend, and GitHub CI checks are green: **472 backend tests passed**, **340 frontend tests passed**, and the exact-SHA GitHub workflow passed all three jobs, including its **17-test Chromium E2E/accessibility job**. Ruff, Python dependency consistency, compile checks, frontend lint/typecheck/build, generated API types, and the eager bundle budget passed. An isolated SQLite exercise applied migration versions 1–23, was idempotent on a second initialization, returned `integrity_check=ok` with no foreign-key violations, and completed 200/200 synthetic concurrent writes.

Those results are not production sign-off. The audit reproduced an unauthenticated production-mode system-status disclosure; the report exporter retained a synthetic `javascript:` source URL in inline HTML and formula-prefixed cells in report CSV; Docker's Uvicorn command trusts forwarded headers from `*`, allowing a caller-controlled XFF value to rotate synthetic rate-limit identity under that trust configuration; and npm/Python dependency audits reported unresolved development/test advisories. The first two export behaviors are confirmed unsafe output, but browser execution/spreadsheet interpretation was **not** tested, so they are recorded as high-priority candidates rather than confirmed exploits. The intelligence evaluation passed only **28/42** development cases and **4/8** held-out cases. No production container, deployed proxy, restore drill, local browser E2E, or human accessibility review was available.

**Release decision:** Keep public production, multi-account external exposure, and unattended/consequential intelligence use **blocked** pending the actions in §10. Use only with synthetic or appropriately controlled data, network isolation, and human review until then.

## 2. Target, isolation, and audit boundary

- The source was tested from a separate `git archive` snapshot at the exact target SHA, extracted to `/tmp/gei-fullqa-7916e15`; the dirty active checkout was not used as application test input.
- The exact target archive contains 708 tracked files. Its tar stream is 59,043,840 bytes with SHA-256 `3a9f2d551429599793085866b43ca0b0daf40f0d80784f69b68d8d44714d13d5` (the separately recorded extracted file payload was 58,627,817 bytes).
- The active checkout remains on `arena/7f336f59-global-event-intelligence`, HEAD `bfdc4e8f00a138603ed25cd71ae75d5eda4ef68f`, and was already dirty (133 tracked status entries, 278 untracked files before these deliverables). This audit preserved those changes and added only the requested report/evidence documents.
- Local API/database probes used disposable SQLite databases and synthetic records/credentials. No live provider, external AI, production database, or production network was contacted.
- Environment recorded by the runner: Debian 12, Python 3.11.2, Node 22.22.3, npm 10.9.8, SQLite 3.40.1, 2 CPUs and approximately 4 GB memory.

The report is an engineering QA audit, not a penetration test, formal WCAG conformance assessment, incident-truth validation, production deployment certification, or security guarantee.

## 3. Results at a glance

| Area | Exact-target result | Assessment |
|---|---|---|
| Backend | **472 passed**, 1 Starlette/httpx TestClient deprecation warning, 89.47 s; line coverage 79.28%, branch coverage 66.05%, combined coverage 76.22%. Ruff, `pip check`, and `compileall` passed. | Green in normal collection order. A reordered selection reproduced one scheduler test-isolation failure (40 passed / 1 failed); the test alone and full suite pass. |
| Frontend | **340 passed / 340** across 49 files; 88.92% lines/statements, 75.42% branches, 68.39% functions. Biome checked 188 files; typecheck and API type generation passed. | Green. Build/budget passes with a large lazy Globe chunk warning. |
| Exact-SHA CI | Run `48522834241`: Backend tests, Frontend checks, and E2E smoke/accessibility all success; 17 E2E tests. | Green CI. Branch-protection/required-check enforcement remains unknown (API 403). |
| API / database | OpenAPI 104 paths / 116 operations; target migration registry through v23; isolated DB integrity `ok`, no FK violations, second init no-op, 200/200 concurrent writes. | Selected in-process contracts and disposable SQLite verified; not a production DB or recovery drill. |
| Security | Anonymous production-mode status detail reproduced; synthetic unsafe report href and formula-prefix output reproduced; XFF identity rotation conditional on trust boundary. npm production audit 0; full npm 7 (2 critical, 5 moderate); pytest advisory present. | **Not cleared for public production.** Findings and exploitability limits are separated in the security evidence. |
| Intelligence quality | Dev **28/42** whole-case passes; holdout **4/8**; zero processing errors. | No absolute acceptance threshold; not evidence for unattended/consequential use. |
| Performance | 5,000 events × 50 alert rules: 5,000 alerts / 250,000 matches in 10.261 s. Map payload 796,906 decoded bytes → 26,133 gzip bytes. | Local synthetic microbenchmarks only; not an SLA or production capacity test. |
| Deployment / recovery | Compose frontend is Vite dev mode; Docker/Podman unavailable; no image build/start, production serving, ingress, restore, or rollback drill. | Not validated. |

Supporting results are in [`evidence/backend-results_7916e15.md`](evidence/backend-results_7916e15.md), [`evidence/frontend-results_7916e15.md`](evidence/frontend-results_7916e15.md), and the JSON evidence files linked below.

## 4. Backend, frontend, API, and database

### Backend

The full backend suite passed **472/472** in normal order. Coverage.py reports **79.28% line coverage**, **66.05% branch coverage**, and **76.22% combined line-plus-branch coverage**. The combined 76.22% value is not line coverage. Ruff, `pip check`, and `compileall` passed. OpenAPI generation produced **104 paths and 116 HTTP operations**; generated frontend API types had no drift.

Supplemental focused selections passed: 62 alert/security/report/status tests (82 deselected), 41 alert-channel/follow-up/situations tests, and 10 QA-fix regression tests. These selections overlap the full suite and are not additive test counts. One reordered provider/pipeline selection exposed a test-isolation issue: a previous scheduler test leaves module-global `runner._last_run['rss']` set, causing `test_manual_and_scheduled_cannot_overlap_either_direction` to fail its unrelated “key absent” assertion. That case passes alone, and the full suite passes in normal order. Treat it as a P3 test-order defect, not an established production scheduling failure.

### Frontend and CI accessibility

The frontend suite passed **340 tests across 49 files**. Biome lint checked 188 files; TypeScript build/typecheck and API type generation passed. The production build and bundle budget passed: eager entry **128.5 kB gzip** against a 250 kB budget. The lazy Globe chunk is **489.9 kB gzip** by the budget script, and Vite emits a large raw-chunk warning. Vite and the budget script report different raw/gzip accounting for this asset; those measurements are kept separate in [`evidence/frontend-results_7916e15.md`](evidence/frontend-results_7916e15.md).

The exact-target GitHub Actions run `48522834241` passed all three jobs, including 17 Chromium E2E/accessibility tests. The inspected CI axe configuration tags WCAG 2.0/2.1 A/AA and WCAG 2.2 AA, and gates critical/serious violations. This means the exercised automated checks passed; it is not full WCAG conformance. No local browser executable was present, and no screen-reader, keyboard-only human, low-vision, or physical mobile review was performed. An older contrast failure from SHA `dc11ca43…` remains a historical intermittent signal: the current target CI run did not reproduce it, but that does not prove every prior state or every contrast combination is fixed.

### API and SQLite

The generated OpenAPI schema contains **104 paths / 116 HTTP operations**. Selected production-mode `TestClient` contracts returned anonymous `/api/health` 200, anonymous `/api/system/status` 200, and `/docs` and `/openapi.json` 404. The current AI/RAG routes are `/api/ai/evidence` and `/api/ai/index`; retired `POST /api/ai/query` returns 404. However, `backend/app/reports/builder.py::_ai_section()` still tells report readers to use that retired endpoint, a current code-generated guidance defect.

On disposable SQLite, migrations 1–23 applied once; a second initialization was a no-op; integrity was `ok`; foreign-key check returned zero violations; and 200 writes across 8 threads succeeded. Unit tests cover migration rollback behavior, but no operational backup/restore or real schema-upgrade recovery drill was run. See [`evidence/api-db-contracts_7916e15.json`](evidence/api-db-contracts_7916e15.json).

## 5. Security findings and scanner triage

### Fresh findings / risks

1. **P2 — Anonymous system-status disclosure (confirmed).** Production-mode anonymous `GET /api/system/status` returned database path and operational/security configuration (migration/integrity/size, scheduler/AI, CORS, demo/SSRF settings, retention/version). No credential or bearer token was observed. Restrict detail to authorized users or redact it for production; preserve a minimal public liveness endpoint.
2. **P2 conditional — Forwarded-IP trust / rate-limit identity.** The exact-target Dockerfile enables Uvicorn proxy headers with `--forwarded-allow-ips *`; Compose publishes port 8000. In a synthetic trust-all proxy-header probe, caller-supplied XFF rotated rate-limit identity; a nonmatching trusted-host control did not. The actual production ingress, firewall, and header-overwrite policy are unknown. Restrict trusted proxy addresses and prevent direct untrusted backend access before public exposure.
3. **P1 candidate — Unsafe scheme in inline HTML report export.** Synthetic `javascript:alert(1)` article URL passed `normalize_article()` and appeared unchanged in an HTML export anchor. The response is `text/html` with `Content-Disposition: inline`. Attribute escaping is present but does not reject the URL scheme. The middleware CSP includes `script-src 'self' 'unsafe-inline'`; browser execution was **not** tested. This is a credible stored script-URL injection path, not a confirmed XSS exploit in this audit. Allowlist HTTP(S), render other values as plain text, and add a browser regression test before using this export publicly.
4. **P2 candidate — CSV formula cells.** Synthetic formula-prefixed event/source titles were preserved by the report CSV exporter. `csv.writer` handles CSV quoting, not spreadsheet formula neutralization. No spreadsheet application was launched; the separate evaluation-run CSV exporter was inspected but not formula-probed. Neutralize formula-leading values before analyst spreadsheet use.
5. **P2 — Dependency disposition.** `npm audit --omit=dev` found 0 production vulnerabilities. Full npm audit found 7 development/test findings (2 critical, 5 moderate; affected nodes include Vitest/tinypool and associated tooling; the reported remediation requires a Vitest 5 major). `pip-audit` found one unique advisory for `pytest==8.4.2`, `PYSEC-2026-1845` / `CVE-2025-71176` / `GHSA-6w46-j5rx-g56g`, with 9.0.3 reported fixed. The backend Dockerfile installs the complete requirements file, including pytest; no image inventory was generated. These scanner results are not proof of a remotely reachable exploit.
6. **P2 design risk — SPA bearer token in localStorage.** Target frontend stores `gei.auth.access_token` in `window.localStorage`; backend sessions are 30 days. No token theft or XSS exploit was demonstrated. Review persistence/lifetime and CSP against the intended deployment threat model.

### Bandit: complete triage of 85 results

Bandit 1.9.4 reported **85 findings**: 1 HIGH, 74 MEDIUM, 10 LOW. All were triaged against the exact target. The **71 B608** possible-SQL findings are dynamic query patterns using bound values, placeholder lists, constants, or allowlisted identifiers; no SQL injection was confirmed. The generic internal `select_events(where_clause, order_clause)` helper is the main future-misuse caveat; current application call sites pass fixed predicates or validated ordering, not raw client SQL.

Three B314 XML parse sites (and two overlapping B405 ElementTree import alerts) remain a defense-in-depth hardening lead: provider payloads are size-capped (4–16 MB), but no malicious entity-expansion test was run. B324 HIGH is MD5 used for non-security feature hashing in RAG embeddings, not credential/integrity hashing. B105 values are the literal auth scheme `bearer` and a masked secret marker. B311 is non-cryptographic retry/scheduler jitter. B110 suppresses cleanup-close exceptions. B112 is broad exception suppression in legacy RSS/Google News helpers with no current application/test call sites found; registered providers log failure states. No scanner finding is represented as a confirmed exploit. Full per-rule triage and file counts are in [`evidence/security-findings_7916e15.json`](evidence/security-findings_7916e15.json).

## 6. Performance and intelligence quality

### Performance

- Isolated alert benchmark: 5,000 synthetic events × 50 matching rules produced 5,000 alerts and 250,000 rule matches in **10.261 s**.
- Synthetic map response: 1,500/1,500 events returned (1,200 with coordinate precision, 300 country-only); **796,906 decoded bytes → 26,133 gzip bytes** (~30.49× compression).
- Eager frontend JS is **128.5 kB gzip** against a 250 kB budget; lazy Globe remains large at **489.9 kB gzip** by the budget tool and triggers Vite's raw chunk warning.
- No browser Web Vitals, physical-device timing, production API p95/p99, CDN, soak, or live-provider performance was measured. These are sandbox microbenchmarks, not SLAs. See [`evidence/performance-benchmarks_7916e15.json`](evidence/performance-benchmarks_7916e15.json).

### Intelligence evaluation

The deterministic `golden_dev` v1.1.0 run passed **28/42** whole-case checks (14 failed, 0 errors; 41 reviewed and 1 unreviewed). Classification accuracy was **0.7857**, macro-F1 **0.582**, dedup F1 **0.3333** (recall 0.20), clustering pairwise F1 **0.3636**, geography country accuracy **0.8529**, importance MAE **1.5714**, and confidence ECE **0.1373**. The 8-case held-out v1.0 set passed **4/8** (4 failed, 0 errors): accuracy **0.625**, macro-F1 **0.4545**, country accuracy **0.8333**, importance MAE **2.25**, and ECE **0.3357**.

Development metrics matching the checked-in baseline demonstrates non-regression only. The samples are small; the holdout is not large enough to support generalization claims. The evaluation CLI exits successfully when it completes even if cases fail, so exit code alone is not a quality gate. Keep human review for consequential decisions and define/meet absolute criteria on a larger reviewed set. See [`evidence/intelligence-evaluation_7916e15.json`](evidence/intelligence-evaluation_7916e15.json).

## 7. Prior findings — current status versus historical evidence

The audit revalidated **20** historical leads and explicitly separates old reports from fresh evidence. The 20-item set is constructed from the eight-entry `QA_DEFECT_REGISTER.md` (target `dc11ca43…`), UIX-01–09, and three older security/reliability regressions. The prior files span multiple SHAs; their claims are not carried forward as current results.

Current-target tests/source support the fixes for UIX-01–03, UIX-05–07, UIX-09, earlier alert ownership, provider-secret redaction, and scheduler task drain. UIX-04 and UIX-08 have source-level changes but lack direct keyboard/computed-target verification. The status disclosure, dependency disposition, localStorage design risk, evaluation-quality gap, and unvalidated deployment remain open; the test-order issue reproduces; branch protection is unverified; the historical contrast failure was not reproduced by current CI but is not proven permanently cleared. Each row and source boundary is in [`evidence/prior-findings_7916e15.md`](evidence/prior-findings_7916e15.md).

## 8. Documentation and product-surface drift

- Migration documentation is stale against target v23: `AGENTS.md` and `docs/architecture/system-overview.md` say versions 1–18; `docs/architecture/database-design.md` says 1–12.
- The report builder's `_ai_section()` points readers to removed `POST /api/ai/query`; current README, runbook, and architecture docs state conversational routes were removed and return 404.
- These are documentation/product-guidance findings only; this audit made no changes to documentation other than the requested QA deliverables.

## 9. Reliability, deployment, and verification gaps

The Dockerfile contains non-root and healthcheck directives, but neither was executed in a built image. It installs the full requirements file and trusts forwarded headers from any peer. Compose starts a Vite development server with a source bind mount and `npm install`; it is not evidence of a release frontend artifact. Docker and Podman were unavailable, so Compose schema validation, image build, container startup, proxy/TLS, origin/CORS, secrets, persistence, restart, and health behavior remain unverified.

A separate disposable SQLite probe was healthy, but that does not replace an operational backup/restore or corruption-recovery drill. No live provider, external AI/Qdrant, production DB, local browser E2E, human accessibility review, or external production perimeter was tested. The exact-target Actions run is green, but branch-protection settings could not be read (HTTP 403). See [`evidence/reliability-deployment_7916e15.json`](evidence/reliability-deployment_7916e15.json) and [`evidence/ci-accessibility_7916e15.json`](evidence/ci-accessibility_7916e15.json).

## 10. Release recommendation and required follow-up

**Do not sign off public production or multi-account deployment yet.** Prioritize:

1. Reject non-HTTP(S) source links in normalization and HTML output; neutralize spreadsheet formula-leading cells; add end-to-end export regression tests. Treat the `javascript:` output as a high-priority injection candidate until neutralized.
2. Restrict/redact production `/api/system/status` and verify only intended public liveness data remains.
3. Configure forwarded-header trust for explicit proxy peers, block direct untrusted backend access, and test the deployed ingress/rate-limit identity path.
4. Obtain dependency owner disposition; update or isolate test tooling from runtime image requirements; rerun production and full-tree audits.
5. Define absolute intelligence quality thresholds, adjudicate the unreviewed development case, expand the reviewed holdout, and retain human review for high-impact decisions.
6. Build/start the intended production artifact in a Docker-capable environment; validate health/readiness, proxy/TLS/origin, persistence, backup/restore, and rollback.
7. Complete human accessibility checks and directly verify country timeline keyboard use and password-toggle target size. Keep the intermittent historical contrast issue visible until stable evidence is available.
8. Fix the scheduler test's shared-state isolation and update migration/API documentation.

A trusted local development/synthetic demo may proceed conditionally with network isolation and human review, provided the unsafe report export is not treated as safe for untrusted content. Production approval remains blocked until the security, deployment, and intelligence-quality risks have explicit closure or owner-approved risk acceptance.

## Evidence index

- [`evidence/FULL_PROJECT_QA_MANIFEST_7916e15.json`](evidence/FULL_PROJECT_QA_MANIFEST_7916e15.json) — target/archive fingerprints and deliverable hashes.
- [`evidence/backend-results_7916e15.md`](evidence/backend-results_7916e15.md)
- [`evidence/frontend-results_7916e15.md`](evidence/frontend-results_7916e15.md)
- [`evidence/api-db-contracts_7916e15.json`](evidence/api-db-contracts_7916e15.json)
- [`evidence/security-findings_7916e15.json`](evidence/security-findings_7916e15.json)
- [`evidence/performance-benchmarks_7916e15.json`](evidence/performance-benchmarks_7916e15.json)
- [`evidence/intelligence-evaluation_7916e15.json`](evidence/intelligence-evaluation_7916e15.json)
- [`evidence/ci-accessibility_7916e15.json`](evidence/ci-accessibility_7916e15.json)
- [`evidence/prior-findings_7916e15.md`](evidence/prior-findings_7916e15.md)
- [`evidence/reliability-deployment_7916e15.json`](evidence/reliability-deployment_7916e15.json)

Raw execution logs and temporary databases remain under `/tmp/gei-fullqa-7916e15*`; the durable evidence summaries above preserve the decision-critical outputs.
