# QA Remediation Report — Final

**Date:** 2026-12-03 · **Audited baseline:** `master@8a87d28`
(PRs #76–#80 merged) · **Remediation branch:**
`arena/54ac7212-global-event-intelligence`
**Tracker:** `QA_REMEDIATION_TRACKER.md` (23 findings)

## Executive summary
Every historical finding was re-verified against current source —
not assumed. The audit-era P1s (SEC-01 cross-account access, SEC-02
credential disclosure) and the REL-01 scheduler lifecycle defect had
already been remediated in earlier PRs; this pass **proved** that by
executing the pinning suites and strengthened SEC-02 with an
exact-marker health-API test. All eight UIX defects likewise carry
in-code fixes, re-verified here; UIX-06/07 are now pinned by a new
SystemView suite. This remediation itself fixed the three high npm
advisories (production audit now zero, CI-gated), eliminated the
EventInvestigation chunking defect, closed the Providers/Reports/
System component-coverage gap, and corrected the remaining
documentation drift. No P1 remains open.

## Changes made in this remediation
- **Dependencies:** lockfile-only `npm audit fix` (vite 7.3.8,
  follow-redirects 1.16.3, source-map-js 1.3.0); CI audit gate
  (`npm audit --omit=dev --audit-level=high`).
- **Performance:** `ConfidenceExplanation` extracted to its own
  module — build warning gone, EventInvestigation is a lazy
  13.5 kB chunk.
- **Tests (+15):** SystemView (UIX-06/07 ×3), ProvidersView (idle vs
  healthy, failure surfacing, run history, 409 handling), ReportsView
  (generate/export, stored list, failure), ClaimsPanel (empty/refused),
  GraphExplorePanel (empty/retry), Overview (evidence-search error),
  SEC-02 synthetic-marker health-API test. Note: the new suites
  initially pulled branch coverage under the 75% gate; it was
  restored by covering real component states — thresholds unchanged.
- **Docs:** README stale AI rows corrected; AI troubleshooting
  runbook rewritten to the current internal-RAG surface; AGENTS.md
  migration range corrected to 1–17; the six reports in `docs/qa/`.

## Results (all executed, none asserted without running)
- Backend: **415 passed**, Ruff clean, coverage **79%** (gate 70).
- Frontend: **279 passed / 41 files**, coverage statements 83.9 /
  branches 75.1 (gate 75) / functions 66.2 (gate 60), tsc/Biome/build
  clean, API types drift-free.
- Evaluation: **28/42**, zero baseline regressions (was 26/42 at
  audit; multilingual 0/2 → 2/2 from Phase 8).
- `npm audit --omit=dev`: **0 vulnerabilities**.
- Fresh database: migrations 1–17 apply cleanly.
- CI on this branch: Backend ✓ Frontend ✓ E2E+accessibility ✓
  (see PR; E2E is the browser evidence — no local browser exists in
  the sandbox).

## Remaining risks / blocked (explicit)
1. **Starlette advisory** via FastAPI 0.116 pin — patched starlette
   needs a framework upgrade; scheduled separately (documented in
   SECURITY_REMEDIATION_REPORT). Dev-only vitest/tinypool criticals
   likewise await a toolchain major.
2. **Docker/Compose execution** untested (no Docker in sandbox);
   branch protection unverifiable via this token (API 403).
3. **Dedup recall 0.33** is a deliberate precision-first stance;
   semantic matching is future work (INTELLIGENCE_EVALUATION_REPORT).
4. **WCAG 2.2 AA is not claimed**: automated axe (CI) passes;
   contrast/manual assistive-technology review remains open.
5. Single-operator alert-sharing policy is documented; revisit
   before any multi-tenant deployment.

## Release-readiness decision
**CONDITIONAL PASS.** No confirmed P1/P2 product defect remains
open and every mandatory gate that can run in this environment is
green. Conditions: (a) schedule the FastAPI/starlette upgrade;
(b) validate Docker/production serving in a Docker-capable
environment before using that path; (c) confirm required-branch-
protection settings in repo admin; (d) do not expose the Compose
Vite dev service publicly. A plain PASS is not issued because the
Docker path and full WCAG conformance remain unverified.
