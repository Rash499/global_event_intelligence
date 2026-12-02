# UI/UX QA Test Matrix

**Date:** 2026-12-01 UTC\
**Checkout:** `arena/7f336f59-global-event-intelligence` at `bfdc4e8f00a138603ed25cd71ae75d5eda4ef68f` (pre-merge baseline for PR #66)\
**Browser:** Chromium `158.0.8127.0`, software SwiftShader WebGL; the configured Playwright version expected `159.0.8154.6`\
**Data:** local E2E SQLite with demo data enabled. Demo records are sample UI data, not live intelligence/provider evidence.\
**Evidence:** rendered screenshots in [`evidence/`](evidence/); included with this PR.

### Result key

- **PASS:** the named check completed and its expected result was observed in this test.
- **FAIL:** a reproducible defect was observed.
- **PARTIAL:** some of the workflow was exercised, but the requested scope or automation did not complete cleanly.
- **NOT RUN / BLOCKED:** not exercised; the reason is stated. A blocked/unrun check is not a pass.

## Repository checks

| Check | Exact command / method | Result | Notes |
|---|---|---|---|
| Frontend dependency install | `cd frontend && npm ci --no-audit --no-fund` | **PASS** | Completed before checks. |
| Frontend lint | `cd frontend && npm run lint` | **PASS** | Biome linted 171 files. |
| Frontend typecheck | `cd frontend && npm run typecheck` | **PASS** | No type errors. |
| Frontend unit tests | `cd frontend && npm test` | **PASS** | 237 tests across 33 files. |
| Production build | `cd frontend && npm run build` | **PASS with warning** | Build completed; Vite warned `EventInvestigation.jsx` is both statically and dynamically imported. |
| Playwright E2E suite | `cd frontend && PATH="/home/user/global_event_intelligence/backend/.venv/bin:$PATH" LD_LIBRARY_PATH=/tmp/al2023/lib npm run test:e2e` | **PARTIAL — 7 passed, 3 timed out** | About 8.5 minutes. Chromium 158 was used against configured Chromium 159. See timeout cases below; do not report as a clean pass. |
| Custom browser page/network monitoring | Temporary Playwright harnesses in `/tmp/gei-ui-audit/` | **PASS for observed runs** | No page errors, console errors, failed requests, or HTTP ≥400 were recorded in the clean workspace/responsive and production-preview runs. This does not supersede the timed-out repository E2E cases. |

### Timed-out repository E2E cases

1. `geoint workspace: clicking an event shows full details with sources`
2. `mobile: selecting an event opens a bottom sheet, not a top panel`
3. `responsive sweep: no horizontal overflow and the map stays usable`

The traces show timeout/hang behavior in the software-rendered browser. A separate responsive sweep measured all nine sizes without horizontal overflow, and a separate pointer-coordinate click opened the event sheet. Those are independent observations; they do not alter the E2E suite result.

## Workspace and functional coverage

| Workspace / flow | Status | Action and result | Evidence / limits |
|---|---|---|---|
| Authentication — registration | **PARTIAL** | A valid temporary registration opened GEOINT. Whitespace-only display name passed browser `required`, was trimmed by the client, then received server error `String should have at least 1 character`. | [Register](evidence/27-auth-register-mobile-390x844.png), [whitespace error](evidence/28-auth-whitespace-error-mobile-390x844.png). No production identity/email flow. |
| Authentication — login/logout | **PASS for local test account** | Valid login opened the map; sign-out and re-login were exercised. Invalid email and a short registration password were blocked by native validation. | [Login](evidence/26-auth-login-mobile-390x844.png). Timing is not a production auth SLO. |
| Shell / workspace navigation | **PASS for exercised navigation** | Desktop workspace navigation rendered the requested views. At mobile width, the Sections control opened the rail after its CSS transition; choosing Events changed the heading and closed the drawer. | [Mobile drawer](evidence/23-mobile-navigation-open-390x844.png). The earlier x=-244 reading was captured mid-transition; the stable post-transition state was x=0. |
| Overview | **PASS — rendered** | Overview headline/cards inspected; no Axe violation in the desktop workspace scan. | [Overview](evidence/08-overview-dashboard.png). Sample data only. |
| GEOINT — base map and controls | **PARTIAL** | Globe/map surface, filters, map toolbar, timeline, and event drawer rendered. Filter window was changed and event rows loaded. Not every zoom/layer action was exhaustively tested. | [Map 1366×768](evidence/map-1366x768.png), [map controls](evidence/06-geoint-map-controls-popover.png), [flat map](evidence/07-geoint-flat-map.png). |
| GEOINT — selected event / mobile sheet | **PASS in separate direct-pointer interaction; repository E2E timed out** | A coordinate-based pointer click on the first visible event row at `390×844` opened the fixed bottom sheet; its rect was top 236, bottom 844, height 608 CSS px. | [Selected sheet](evidence/24-mobile-selected-event-sheet-390x844.png). Demo event, not live incident. |
| GEOINT — historical mode | **PARTIAL** | Historical/timeline view rendered and was inspected; replay accuracy and historical data semantics were not independently validated. | [Historical GEOINT](evidence/05-geoint-historical-timeline.png). |
| Events — search | **PASS for exercised path** | Searching title/summary for `flood` returned 9 rows. | [Events](evidence/09-events-explorer.png). Search precision beyond this sample was not benchmarked. |
| Events — saved view | **PASS for create/delete** | A temporary view was saved, appeared in the list, then was deleted. | Disposable QA account and local test DB only. |
| Investigation | **PASS — rendered from selected demo event** | Full investigation view opened; sample/demo labeling and empty source state were visible. | [Investigation](evidence/04-event-investigation-desktop.png). No independent source corroboration. |
| Countries — list | **PASS — rendered** | Countries list inspected; no Axe violation in desktop workspace scan. | [Countries](evidence/10-countries-list.png). |
| Countries — Japan detail | **FAIL — keyboard scroll region** | Detail rendered; timeline measured 361px client width / 480px scroll width, with no `tabindex` attribute and `tabIndex === -1`. Axe reported `scrollable-region-focusable`. | [Japan detail](evidence/11-country-intelligence-japan.png). This is a rendered accessibility failure, not a claim about country-risk truth. |
| Entities | **PASS — rendered** | Entities view inspected; no Axe violation in desktop workspace scan. | [Entities](evidence/12-entities.png). Entity accuracy not checked against external truth. |
| Alerts — rule form | **PASS for create/delete** | A disposable alert rule was filled, created, displayed, then deleted through the UI. | [Alerts](evidence/13-alerts.png). This did not retest alert ownership/security semantics. |
| Alerts — triggered status | **NOT RUN** | No alert was acknowledged/resolved/dismissed during this UI audit. | Alert ownership risk is covered separately in `QA_AUDIT_REPORT.md`. |
| Historical Intelligence | **PASS — rendered** | View and timeline visual structure inspected; no Axe violation in desktop workspace scan. | [Historical Intelligence](evidence/16-historical-intelligence.png). |
| Reports — generate and export | **PASS for global CSV path** | A local global report was generated; CSV download completed as `intelligence-report-2.csv`. | [Reports](evidence/17-reports.png). HTML, AI narrative, and every scope were not tested. |
| Providers | **PARTIAL — view only** | Provider page showed 10 idle and 6 disabled in the local configuration. No provider was run against the network or credentials. | [Providers](evidence/18-providers.png). These are not live-feed health results. |
| System | **FAIL — UI wording/data presentation** | API returned schema 14/14 and up-to-date, but applied migration objects render as `v[object Object]`; scheduler false/global disabled coexists with per-provider “scheduled” badges. | [System](evidence/19-system.png). See UIX-06/07. |
| Evaluation | **PARTIAL — view only** | Evaluation view rendered. A run was not attempted because an administrator session was not available/verified. | [Evaluation](evidence/20-evaluation.png). Run, comparisons, and exports remain unverified. |

## Form and data-entry coverage

| Form/control | Status | Result |
|---|---|---|
| Registration email/password | **PASS for native validation** | Malformed email and too-short registration password failed browser validation. |
| Registration display name | **FAIL** | Spaces-only value is browser-valid, client submits the trimmed empty string, and the server error is shown globally; see UIX-05. |
| Events search | **PASS for one query** | `flood` query returned rows. |
| Saved Events view | **PASS for create/delete** | Temporary saved view created and deleted. |
| Alert rule | **PASS for create/delete** | Temporary rule created and deleted using the visible form. |
| Report scope/period | **PASS for global, 7 days** | Report generated and CSV downloaded. Other scopes, HTML, and AI option not tested. |
| Provider manual collection | **NOT RUN** | External-provider collection was deliberately not triggered; no live provider status is claimed. |
| Evaluation run | **NOT RUN / role blocked** | Admin permission was not verified. |

## Responsive matrix

All measurements use CSS pixels and are from the clean GEOINT page. `body/document X overflow` was `0px` at every viewport; canvas width remained within the workspace. The main region scrolls internally by design. Map bottom beyond the viewport is not treated as body overflow or an instruction to add global scrolling.

| Width × height | Canvas bottom y | Viewport bottom y | `.app-main` scroll overflow | Body/document X overflow | Screenshot |
|---|---:|---:|---:|---:|---|
| 1920×1080 | 1141 | 1080 | 181px | 0px | [map-1920x1080](evidence/map-1920x1080.png) |
| 1600×900 | 1003 | 900 | 223px | 0px | [map-1600x900](evidence/map-1600x900.png) |
| 1440×900 | 1003 | 900 | 223px | 0px | [map-1440x900](evidence/map-1440x900.png) |
| 1366×768 | 871 | 768 | 223px | 0px | [map-1366x768](evidence/map-1366x768.png) |
| 1024×768 | 928 | 768 | 243px | 0px | [map-1024x768](evidence/map-1024x768.png) |
| 768×1024 | 922 | 1024 | 0px | 0px | [map-768x1024](evidence/map-768x1024.png) |
| 430×932 | 1074 | 932 | 224px | 0px | [map-430x932](evidence/map-430x932.png) |
| 390×844 | 1050 | 844 | 305px | 0px | [map-390x844](evidence/map-390x844.png) |
| 375×812 | 1031 | 812 | 318px | 0px | [map-375x812](evidence/map-375x812.png) |

**Responsive conclusion:** no horizontal overflow at the nine target sizes; the mobile drawer and selected-event sheet worked after transitions settled. At `1366×768`, the canvas extends 103px below the viewport; at `390×844`, 206px. This is reachable through the shell's internal `.app-main` scroller and is consistent with `shell.css` comments about the full-height GEOINT shell. The entire canvas is not above the fold on all viewports.

## Design-system adoption check

The repo's [design-system proposal](../design/DESIGN-SYSTEM.md) is explicitly marked `PROPOSED` and reports 257 distinct hex values / 467 occurrences under its own scan. A separate quick regex scan of the 37 CSS files under `frontend/src/styles` counted **245 distinct hex literals / 487 occurrences**, **45 distinct raw `font-size` values** (including `clamp()` and unitless `0`), **126 explicit numeric `px`/`rem`/`em` font-size declarations below 11 CSS px** (rem/em normalized at 16px; clamp expressions and unitless zero excluded), and **17 distinct explicit numeric `max-width` breakpoints**. The scan excludes JSX/JS values and other CSS color syntaxes; its scope/regex differs from the proposal's, so those counts are not directly comparable. In this checkout, `frontend/src/styles/index.css` imports `frontend/src/styles/tokens.css`, a limited spacing/radius/motion/elevation/z-index and effect-token layer, while many color roles remain in `app-shell.css`. No app-owned `@font-face` or font asset was found in `frontend/src` or `frontend/public`. These are source measurements, not rendered consistency/conformance tests. PR #66 reports metrics from a different/broader source scope again.

## Keyboard and WCAG 2.2 AA checks

| Test | Result | Detail |
|---|---|---|
| Desktop map sequential Tab path | **PASS for sampled controls** | Brand, search, provider status, account, rail, map filters, and Globe control were reached; visible focus styling was present on the sampled controls. | [Keyboard focus on Globe](evidence/25-keyboard-focus-map-1366x768.png) |
| Command palette opens / initial focus | **PASS** | Ctrl+K opens `role="dialog" aria-modal="true"`; initial focus is the Search query input. | [Palette](evidence/22-command-palette-keyboard.png) |
| Command palette Tab containment | **FAIL** | Input + eleven command buttons, then focus reaches `BODY` on the next Tab. |
| Command palette Escape | **FAIL after focus escapes; partial inside** | Escape closes while focus is inside; after focus lands on BODY, Escape leaves dialog open. Closing from inside leaves focus on BODY instead of returning to the trigger. | [Palette focus escape](evidence/29-command-palette-focus-escaped-1366x768.png) |
| Japan country timeline keyboard access | **FAIL** | Horizontal scroll region 361px visible / 480px content; not in sequential Tab order; Axe serious `scrollable-region-focusable`. |
| Login/register target size | **FAIL** | `.auth-password-toggle` measured 52.5×22px; Axe says minimum 24×24 and insufficient safe space. |
| Mobile accessible button names | **FAIL** | Mobile map and selected-sheet Axe scans each reported two critical `button-name` nodes: `.navbar-brand` and `.navbar-search`. |
| Full Axe status on mobile | **PARTIAL** | Mobile map: 38 passes, 2 critical violations; selected sheet: 39 passes, same 2 violations. `color-contrast` and `aria-prohibited-attr` had incomplete nodes, not passes. |
| Manual screen-reader review | **NOT RUN / unavailable in environment** | No NVDA, VoiceOver, TalkBack, or Safari test. No full WCAG conformance assertion. |

### Axe scan summary

Axe-core 4.14.1 with WCAG 2.0/2.1/2.2 A/AA plus best-practice tags:

- Auth login: 38 passes; 1 serious target-size violation; incomplete color-contrast 30 nodes, aria-prohibited-attr 1.
- Auth registration: 38 passes; 1 serious target-size violation; incomplete color-contrast 33 nodes, aria-prohibited-attr 1.
- Mobile map (`390×844`): 38 passes; 2 critical button-name violations; incomplete color-contrast 48, aria-prohibited-attr 3.
- Mobile selected-event sheet (`390×844`): 39 passes; same 2 critical button-name violations; incomplete color-contrast 50, aria-prohibited-attr 4.
- Desktop: zero violations on Overview, Events, Countries list, Entities, Alerts, Historical Intelligence, Reports, Providers, System, Evaluation; one serious `scrollable-region-focusable` on Japan country detail.

Incomplete checks are **not** WCAG passes, and no manual color-contrast conclusion is claimed.

## Performance sample

Production assets were served from local Vite Preview with the local test API; 3 fresh contexts per viewport, no network throttling. Chromium was software-rendered. “Map ready” means the map canvas DOM node was visible, not that the first complete globe frame or all markers were interactive.

| Metric | 1366×768 desktop | 390×844 mobile |
|---|---:|---:|
| First Contentful Paint | 240–252ms | 220–248ms |
| Final LCP observer values | 364–816ms | 308–644ms |
| Canvas visible | 764–1160ms; median 822ms | 704–3433ms; median 737ms |
| Initial JS/CSS transfer / decoded | 664,173 / 2,319,475 bytes | 664,173 / 2,319,475 bytes |
| Longest observed task | 539ms | 470ms |
| Browser/page/HTTP errors | 0 in the three runs | 0 in the three runs |

The one 3.43s mobile outlier is retained. No Lighthouse score, production CDN profile, low-end physical device, real network, field telemetry, or performance budget was supplied. Vite build warned that `EventInvestigation.jsx` is statically and dynamically imported.

## PR #66 verification boundary

PR #66 is merged remotely at `1086af112ed69f0816156f40464e53f0cb6267c3`, but this working tree is at its earlier base commit. GitHub lists **Backend tests**, **E2E smoke and accessibility**, and **Frontend checks** as passing for the PR. The PR description reports 262 Vitest tests / 35 files and source-based design metrics; those are not local results for this checkout.

Do not use the local screenshots/defects as proof of the merged PR's current rendered behavior. Re-run the high-risk checks against the merge commit (or current master) before closing findings. The PR's own description says it did not include rendered screenshots and left additional workspace-level ARIA and style migration work for follow-up.

## Evidence index

### Workspaces

- [GEOINT map, 1920×1080](evidence/01-geoint-map-1920x1080.png) · [selected event](evidence/02-geoint-selected-event-panel.png) · [selected country](evidence/03-geoint-selected-country-panel.png)
- [Investigation](evidence/04-event-investigation-desktop.png) · [GEOINT historical](evidence/05-geoint-historical-timeline.png) · [map controls](evidence/06-geoint-map-controls-popover.png) · [flat map](evidence/07-geoint-flat-map.png)
- [Overview](evidence/08-overview-dashboard.png) · [Events](evidence/09-events-explorer.png) · [Countries](evidence/10-countries-list.png) · [Japan detail](evidence/11-country-intelligence-japan.png)
- [Entities](evidence/12-entities.png) · [Alerts](evidence/13-alerts.png) · [Historical Intelligence](evidence/16-historical-intelligence.png) · [Reports](evidence/17-reports.png) · [Providers](evidence/18-providers.png) · [System](evidence/19-system.png) · [Evaluation](evidence/20-evaluation.png)
- [Command palette](evidence/22-command-palette-keyboard.png) · [mobile nav open](evidence/23-mobile-navigation-open-390x844.png) · [mobile event sheet](evidence/24-mobile-selected-event-sheet-390x844.png) · [keyboard map focus](evidence/25-keyboard-focus-map-1366x768.png) · [palette focus escape](evidence/29-command-palette-focus-escaped-1366x768.png)

The full nine viewport screenshots are linked in the responsive matrix above. `docs/qa/evidence/` contains generated test evidence; it was not committed.
