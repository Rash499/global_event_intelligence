# Global Event Intelligence — UI/UX QA Report

**Audit date:** 2026-12-01 (UTC)\
**Audited checkout:** `arena/7f336f59-global-event-intelligence` at `bfdc4e8f00a138603ed25cd71ae75d5eda4ef68f`\
**Release status:** **FAIL**\
**Scope:** rendered UI/UX, core interactions and forms, responsive behavior, keyboard/accessibility, frontend checks, and a local production-build performance sample.\
**Change policy:** audit only. No application, backend, schema, API, or test source was changed. No commit or push was made.

## Executive summary

The app rendered every requested workspace in the local QA environment, and several important workflows were exercised: valid registration and login, mobile navigation, event selection into a bottom sheet, event search and saved-view create/delete, alert-rule create/delete, and report generation with CSV download. Nine requested viewport sizes were measured. There was **no document/body horizontal overflow** at those sizes. The mobile navigation and selected-event sheet both worked after their transitions settled.

The audit nevertheless **fails the release gate**. It confirmed three high-priority issues: the global header can say **“Feeds OK” when the local provider summary reports zero healthy providers**, two mobile header buttons lose their accessible names, and the `aria-modal="true"` command palette lets keyboard focus escape; Escape then does not close it. Additional confirmed defects affect country-timeline keyboard access, password-toggle target size, whitespace-only registration names, and System diagnostics. The complete defect list, reproduction steps, evidence, source locations, and regression suggestions are in [`UI_UX_DEFECTS.md`](UI_UX_DEFECTS.md).

A separate, existing security/reliability report, [`QA_AUDIT_REPORT.md`](QA_AUDIT_REPORT.md), independently recommends **NO-GO** for a public or multi-account release. That report was not rerun as part of this UI/UX audit; its findings remain a separate release gate.

## Scope, environment, and limits

- **Data:** local SQLite E2E/test environment with `DEMO_DATA_ENABLED=true`. It returned demo records (including `[DEMO]` event titles), 36 events and 4 countries in the earlier workspace run. These are sample records, not evidence about real incidents, geographic truth, live collection, or production provider health. The displayed coordinates were not validated as real-world facts.
- **Browser:** Chromium `158.0.8127.0`, software SwiftShader WebGL. Playwright in this checkout expected Chromium `159.0.8154.6`; the mismatch and software renderer limit the interpretation of E2E timeouts and rendering timings.
- **Network:** local Vite/FastAPI services and local test data only. No credentialed or live provider collection, external AI service, production feed, or real user account was exercised.
- **Accessibility:** Axe-core `4.14.1` against WCAG 2.2 AA and best-practice tags, supplemented by keyboard interaction. This is **not** a complete WCAG conformance audit: color-contrast checks were incomplete on several dynamic surfaces, and no screen reader, Safari, VoiceOver, NVDA, or TalkBack session was available.
- **Performance:** three fresh production-preview browser contexts each at desktop `1366×768` and mobile `390×844`, local API proxy, no network throttling. The browser used software WebGL; results are a local sample, not a field benchmark or a low-end-device guarantee.
- **Generated evidence:** screenshots live in [`evidence/`](evidence/) and are included with this PR as QA artifacts.

## Release gate and scores

Scoring is for the **audited checkout above**, not merged PR #66. As a guide: 90+ means strong with only minor gaps; 75–89 means generally solid with notable issues; 60–74 means material quality gaps; below 60 means significant user/accessibility risk. Scores are evidence-based judgments, not automated test percentages.

| Dimension | Score | Basis |
|---|---:|---|
| Visual consistency | **72/100** | Consistent dark-navy/cyan identity, shared shell, and recognizable panel language. The older surfaces still use many independent color/type values and small text; the design-system proposal is only partly wired into this checkout. |
| Usability | **73/100** | Navigation, map selection, filtering, saved views, alert rules, and report export work in the tested paths. Misleading provider/scheduler wording and weak whitespace-name validation can undermine trust and recovery. |
| Functional correctness | **76/100** | All requested workspaces rendered; valid auth and several create/delete/export flows passed. System labels are demonstrably wrong, and the repository E2E suite ended with three timeouts rather than a clean pass. |
| Responsive design | **79/100** | Nine sizes measured with zero horizontal overflow; the mobile drawer and selected-event sheet worked. GEOINT intentionally uses a viewport-locked shell with an internally scrolling main region, so some canvas height sits below the fold. |
| Accessibility | **44/100** | Mobile accessible-name failures, command-palette focus escape, a non-sequentially-focusable horizontal timeline, and a 22px auth target. Contrast remained incomplete and no assistive-technology testing was performed. |
| Performance | **61/100** | Production-preview FCP was 220–252ms and the map canvas appeared in a median 822ms desktop / 737ms mobile sample. Initial JS/CSS decoded to about 2.32MB, with long tasks up to 539ms; one mobile canvas-ready run took 3.43s under software rendering. |
| Design-system adoption | **41/100** | The app imports a small spacing/radius/motion token layer, but most color/type usage remains literal and no app-owned font files or `@font-face` declarations were found. PR #66 is a separate, merged foundation change and was not in this checkout. |

### Design-system baseline (this checkout)

`frontend/src/styles/index.css` imports `frontend/src/styles/tokens.css`, a limited spacing/radius/motion/elevation/z-index and effect-token layer; much of the color and type vocabulary remains in older stylesheets. No app-owned `@font-face` or font asset was found under `frontend/src` or `frontend/public`. The repo's [design-system proposal](../design/DESIGN-SYSTEM.md) is explicitly marked **PROPOSED** and reports 257 distinct hex values / 467 occurrences under its own scan. A separate quick regex scan of the **37 CSS files** under `frontend/src/styles` counted **245 distinct hex literals (487 occurrences)**, **45 distinct raw `font-size` values** (including `clamp()` and unitless `0`), **126 explicit numeric `px`/`rem`/`em` font-size declarations below 11 CSS px** (rem/em normalized at 16px; clamp expressions and unitless zero excluded), and **17 distinct explicit numeric `max-width` breakpoints**. That scan excludes literals in JSX/JS and other CSS syntaxes; its scope/regex differs from the proposal's and the counts are not directly comparable. These are source-structure indicators, not a visual score. PR #66's source audit uses a different scope again.

### Readiness decision

**FAIL — do not sign off this audited baseline for release.** Resolve the P1 findings in UIX-01 through UIX-03, fix the P2 diagnostic and form defects, then rerun accessibility and the failing browser scenarios against the intended merged commit. This is a UI/UX gate; the independent security/reliability NO-GO in `QA_AUDIT_REPORT.md` is an additional gate for a public or multi-account deployment.

## Verified findings at a glance

1. **P1 — “Feeds OK” with no healthy providers.** The local provider endpoint returned `idle: 10`, `disabled: 6`, and no healthy providers. The shell still rendered a green “Feeds OK” badge. This is not live-feed evidence; it is a mismatch between the shell summary and the test database status.
2. **P1 — two unnamed mobile header buttons.** At `390×844`, Axe reported critical `button-name` failures for `.navbar-brand` and `.navbar-search`; responsive CSS hides their only visible text while no accessible label remains.
3. **P1 — command palette focus escapes its modal.** Tab from the focused search input through the eleven commands moves focus to `BODY`. Pressing Escape there leaves the palette open. Escape closes it only while focus is still inside; close also leaves focus on `BODY`, not the invoking control.
4. **P2 — country activity timeline is not in sequential keyboard navigation.** The Japan country detail has a 361px viewport over 480px of horizontally scrollable content. Axe reports `scrollable-region-focusable`; the element has no `tabindex` attribute and `tabIndex === -1`.
5. **P2 — auth password visibility target is 52.5×22px.** Axe's WCAG 2.2 target-size rule reports the same serious violation on login and registration; its minimum target is 24×24px.
6. **P2 — whitespace-only display name is sent to the server.** Browser `required` accepts spaces, the client trims the value, and the server responds with `String should have at least 1 character` instead of a client-side field error.
7. **P2 — System migration objects stringify as `v[object Object]`.** The API correctly reports schema version 14 of 14 and `up_to_date: true`; the UI interpolates each migration object as a primitive string.
8. **P2 — provider jobs read “scheduled” while global scheduling is disabled.** In the local status response `scheduler.enabled` was false and every `next_run_at` was null, while 10 provider-eligible rows were labelled “scheduled”. Per-provider eligibility is not proof that the global runner is active.

The map's vertical extension below the first viewport is recorded as an intentional internal-scroll behavior, **not** as a global page-overflow defect. `shell.css` fixes the app shell to `100dvh` and makes `.app-main` the scroll container; the map workspace comment explicitly says the map owns the first screen and the page scrolls below it. See the viewport matrix for measurements.

## Workspace and workflow assessment

| Area | Observed result | Evidence / limits |
|---|---|---|
| Authentication | Valid registration and login both opened the map. Malformed email and short password were stopped by native validation. Whitespace-only name reached server validation. Sign-out was exercised with the correct account-menu selector. | [`26-auth-login-mobile-390x844.png`](evidence/26-auth-login-mobile-390x844.png), [`27-auth-register-mobile-390x844.png`](evidence/27-auth-register-mobile-390x844.png), [`28-auth-whitespace-error-mobile-390x844.png`](evidence/28-auth-whitespace-error-mobile-390x844.png). Temporary QA account only. |
| Shell and navigation | Desktop workspaces rendered. Mobile Sections drawer opened after its transition settled; selecting Events closed it and changed the view. | [`23-mobile-navigation-open-390x844.png`](evidence/23-mobile-navigation-open-390x844.png). No horizontal document overflow. |
| Overview | Rendered and inspected; Axe reported no violations in the workspace scan. | [`08-overview-dashboard.png`](evidence/08-overview-dashboard.png). No independent ground-truth validation of the demo statistics. |
| GEOINT | Map, filters, toolbar, timeline, globe/flat-map controls and event drawer rendered. Nine viewports were measured. A pointer-coordinate click on the first visible mobile event opened the fixed bottom sheet. | See all nine map screenshots below. Mobile sheet: [`24-mobile-selected-event-sheet-390x844.png`](evidence/24-mobile-selected-event-sheet-390x844.png). The standalone Playwright event scenario timed out in the environment, so that test itself is not marked as passing. |
| Events | Search for “flood” returned rows. A temporary saved view was created and deleted through the UI. | [`09-events-explorer.png`](evidence/09-events-explorer.png). Test account only. |
| Investigation | Opened from the demo event and inspected. The rendered page identified its assessment as sample/demo content and showed no stored articles. | [`04-event-investigation-desktop.png`](evidence/04-event-investigation-desktop.png). No claim about real source corroboration. |
| Countries | List and Japan detail rendered; country detail had the one serious horizontal-timeline keyboard finding. | [`10-countries-list.png`](evidence/10-countries-list.png), [`11-country-intelligence-japan.png`](evidence/11-country-intelligence-japan.png). |
| Entities | Rendered and inspected; no Axe violation in the desktop workspace scan. | [`12-entities.png`](evidence/12-entities.png). Entity quality was not compared with external ground truth. |
| Alerts | A disposable alert rule was created and deleted through the UI. No live alert quality claim was made. | [`13-alerts.png`](evidence/13-alerts.png). Cross-account alert ownership belongs to the separate security audit. |
| Historical Intelligence | Rendered and inspected. | [`16-historical-intelligence.png`](evidence/16-historical-intelligence.png). Replay precision and historical data truth were not independently benchmarked. |
| Reports | A global report was generated and its CSV export downloaded successfully. HTML export and AI narrative were not exercised. | [`17-reports.png`](evidence/17-reports.png). Report creation used local demo/test data. |
| Providers | Rendered; 10 providers were idle and 6 disabled in the local test configuration. No provider was run against an external service. | [`18-providers.png`](evidence/18-providers.png). These counts do not represent live production health. |
| System | Rendered and API status checked; the API migration state was current, while the migration list and scheduled-job badges were mislabelled in the UI. | [`19-system.png`](evidence/19-system.png). Scheduler was disabled in this QA configuration. |
| Evaluation | Rendered and inspected. A run was not attempted because an administrator session was not available/verified. | [`20-evaluation.png`](evidence/20-evaluation.png). Run, comparison, and exports remain unverified. |

## Responsive evidence

The sweep covered desktop, tablet, and mobile: `1920×1080`, `1600×900`, `1440×900`, `1366×768`, `1024×768`, `768×1024`, `430×932`, `390×844`, and `375×812`. `documentElement` and body horizontal overflow were zero throughout. The GEOINT map canvas remains inside the workspace width.

| Viewport | Map canvas bottom (CSS px) | Viewport bottom | Internal main-region overflow | Evidence |
|---|---:|---:|---:|---|
| 1920×1080 | 1141 | 1080 | 181px | [map-1920x1080](evidence/map-1920x1080.png) |
| 1600×900 | 1003 | 900 | 223px | [map-1600x900](evidence/map-1600x900.png) |
| 1440×900 | 1003 | 900 | 223px | [map-1440x900](evidence/map-1440x900.png) |
| 1366×768 | 871 | 768 | 223px | [map-1366x768](evidence/map-1366x768.png) |
| 1024×768 | 928 | 768 | 243px | [map-1024x768](evidence/map-1024x768.png) |
| 768×1024 | 922 | 1024 | 0px | [map-768x1024](evidence/map-768x1024.png) |
| 430×932 | 1074 | 932 | 224px | [map-430x932](evidence/map-430x932.png) |
| 390×844 | 1050 | 844 | 305px | [map-390x844](evidence/map-390x844.png) |
| 375×812 | 1031 | 812 | 318px | [map-375x812](evidence/map-375x812.png) |

Canvas bottoms beyond the viewport mean the user must scroll within `.app-main`; the browser page itself remains viewport-locked. That behavior matches the documented shell design. Whether the entire map should fit above the fold is a product requirement to decide, not a reason to add global scrolling during this audit.

## Accessibility summary

Axe-core 4.14.1 was run with WCAG 2.0/2.1/2.2 A/AA and best-practice tags:

- Login and registration at `390×844`: **38 passes** each; one serious `target-size` violation on `.auth-password-toggle` per screen. Color contrast remained incomplete on 30 login and 33 registration nodes.
- Mobile map at `390×844`: **38 passes**, two critical `button-name` nodes (`.navbar-brand`, `.navbar-search`). Three `aria-prohibited-attr` and 48 color-contrast checks were incomplete.
- Selected-event mobile sheet at `390×844`: **39 passes**, the same two critical button-name nodes. Four `aria-prohibited-attr` and 50 color-contrast checks were incomplete.
- Desktop Overview, Events, Countries list, Entities, Alerts, Historical Intelligence, Reports, Providers, System, and Evaluation had no Axe violations in the workspace scan. Japan country detail had one serious `scrollable-region-focusable` finding.
- Sequential Tab navigation through the desktop shell, map filters, and Globe control showed a visible focus indicator. This does not offset the command-palette failure; the palette's focus escape and Escape behavior were directly reproduced.

**Conclusion:** WCAG 2.2 AA is **not demonstrated** and the audited baseline has confirmed accessibility failures. Manual contrast review and assistive-technology testing remain required.

## Performance sample

Measured against the built production assets through local Vite Preview and the local test API, using Chromium 158 with SwiftShader, without network throttling:

| Metric | Desktop 1366×768 (3 runs) | Mobile 390×844 (3 runs) |
|---|---:|---:|
| First Contentful Paint | 240–252ms | 220–248ms |
| LCP observer's final value | 364–816ms | 308–644ms |
| Map canvas element visible | 764–1160ms; median **822ms** | 704–3433ms; median **737ms** |
| Initial JavaScript/CSS | 664,173 bytes transferred; 2,319,475 bytes decoded | same asset payload |
| Longest observed main-thread task | **539ms** | **470ms** |

The single 3.43s mobile canvas-ready result is an outlier, but it is reported rather than discarded. “Canvas visible” means the DOM canvas exists and is visible; it does not mean every tile/marker has painted or that map interactions have completed. The initial page preloads the large globe/Three.js chunks. Build output also warns that `EventInvestigation.jsx` is statically and dynamically imported. These are optimization opportunities, not an independently established real-user latency SLO breach. No Lighthouse run, production CDN, throttled network, real mobile device, or field telemetry was available.

## Frontend checks and browser suite

The local frontend checks completed successfully on this checkout:

```text
npm run lint       PASS — Biome lint, 171 files
npm run typecheck  PASS
npm test           PASS — 237 tests, 33 files
npm run build      PASS — production build; warning: EventInvestigation.jsx is both statically and dynamically imported
```

The combined local Playwright E2E command was **not clean**:

```text
cd frontend && PATH="/home/user/global_event_intelligence/backend/.venv/bin:$PATH" \
LD_LIBRARY_PATH=/tmp/al2023/lib npm run test:e2e
7 passed, 3 timed out; approximately 8.5 minutes total
```

Timed-out cases were: selecting a GEOINT event to show full details/sources; selecting a mobile event to show the bottom sheet; and the nine-size responsive sweep. They ran in Chromium 158 rather than the configured Playwright 159. A separate responsive run measured the nine sizes with no horizontal overflow, and a separate mobile pointer-coordinate interaction opened the event sheet. Those observations mitigate the product inference but do **not** turn the timed-out repository tests into passes.

See [`UI_UX_TEST_MATRIX.md`](UI_UX_TEST_MATRIX.md) for the full pass/partial/blocked matrix and exact evidence mapping.

## PR #66 — separate assessment

PR [#66](https://github.com/Rash499/global_event_intelligence/pull/66) is **merged** to `master` at `1086af112ed69f0816156f40464e53f0cb6267c3` (2026-12-01 17:32:28 UTC). GitHub reports these three named status checks as passing: **Backend tests**, **E2E smoke and accessibility**, and **Frontend checks**. The PR description reports 262 Vitest tests (35 files), lint, typecheck, build, and a source-derived design audit.

The current audit checkout is still at `bfdc4e8…`, the PR's pre-merge baseline; it does not contain merge commit `1086af1…`. Therefore, the rendered findings and scores above are **not assertions about the merged PR**. PR #66 is a foundation-only design-system adoption: generated color/spacing aliases, self-hosted Inter/IBM Plex Mono, a shared JS palette, focus/reduced-motion/touch-target layers, icon mapping, and tests. It does not restyle the twelve workspaces; its own description leaves further literal migration, ARIA work, breakpoint consolidation, and component splitting on the roadmap. The PR description explicitly notes it had no rendered screenshots and that its workspace reviews were source-based.

**Decision:** PR #66's green remote checks are useful, but they do not close the locally reproduced defects. Re-run the critical mobile-header, command-palette, System, and provider-health cases against the merged commit before claiming the merged app passes. The global touch-target/focus layer could change some measured behavior; this audit does not assume it did or did not.

## 12 decision answers

The available task brief retained the request for 12 decision answers but not an exact verbatim list. These are explicit reconstructed decisions covering the requested scope; they are not presented as quotations.

1. **Can a user create an account and sign in? — YES, in the local test environment.** Valid registration and valid login both opened the map. This does not test production identity or email delivery.
2. **Do the shell and requested workspace routes render? — YES, with scope limits.** Overview, GEOINT, Events, Investigation, Countries, Entities, Alerts, Historical Intelligence, Reports, Providers, System, and Evaluation were rendered/inspected; the data is local/demo.
3. **Does a user reach an event detail from GEOINT on mobile? — YES, in the direct pointer test.** A coordinate-based pointer click on the first visible list row opened the fixed bottom sheet. The repository's corresponding E2E test still timed out in this browser environment.
4. **Do search and saved-view workflows work? — YES for the exercised Events path.** A “flood” search returned rows; a disposable view was saved and deleted. Other workspace search/filter permutations were not exhaustively covered.
5. **Do alert-rule and report workflows work? — YES for exercised paths.** A disposable alert rule was created/deleted; a report was generated and CSV downloaded. HTML and AI-assisted report variants remain untested.
6. **Is responsive behavior acceptable across the requested sizes? — MOSTLY, with an internal-scroll tradeoff.** Nine sizes had no horizontal overflow; the mobile drawer and event sheet worked. Map content extends below the visible viewport but scrolls inside the intended full-height shell.
7. **Does the audited baseline meet WCAG 2.2 AA? — NO.** Automated failures are confirmed and contrast remains incomplete; no complete conformance claim is possible.
8. **Is keyboard operation complete? — NO.** Map controls showed visible focus, but modal focus escapes, Escape fails after escape, focus is not restored, and the country activity timeline is not in the sequential Tab order.
9. **Can “Feeds OK” be trusted as a healthy-feed statement? — NO.** The local API reported zero healthy providers and 10 idle/6 disabled while the header showed green “Feeds OK”. No real provider health was tested.
10. **Are System migration and scheduling labels reliable? — NO.** Migration objects stringify as `[object Object]`; provider-eligible jobs say “scheduled” although the global scheduler is disabled and `next_run_at` is null.
11. **Is production performance proven acceptable? — PARTIALLY.** Local production-preview timings and asset sizes were measured, but the software renderer, long tasks, mobile outlier, and lack of field/device/network tests prevent a production performance sign-off.
12. **Is this audited baseline release-ready? — NO.** The UI/UX status is **FAIL**; the separate security/reliability report is an additional NO-GO for public or multi-account release.

## Additional project-wide QA follow-up

The subsequent cross-project regression, API-contract, isolated startup/auth smoke, coverage, and configuration checks are recorded separately in [`PROJECT_QA_FOLLOWUP_REPORT.md`](PROJECT_QA_FOLLOWUP_REPORT.md). That follow-up does **not** change this report's UI/UX FAIL decision or mark any rendered UI finding fixed; its local application-source snapshot remains `bfdc4e8`. GitHub CI for PR #68 reported success for backend, frontend, and E2E jobs, but those remote checks and this local follow-up are recorded as separate evidence.
