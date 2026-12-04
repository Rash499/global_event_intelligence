# Independent Frontend Performance & Accessibility Audit

**Scope:** Merged PRs [#89](https://github.com/Rash499/global_event_intelligence/pull/89) and [#90](https://github.com/Rash499/global_event_intelligence/pull/90)<br>
**Audited baseline:** `46bdaec682f744f04908bc7a70ffc119024176c6`<br>
**Audited target:** `bbcedf41afddc1e769bfe2bfbf95a567046777d2` (PR #90 merge commit)<br>
**PR #89 merge commit:** `bdf4007a0b8787556503a95953d5c24340c27445`<br>
**Report status:** Independent, read-only audit; this report is the only repository file added for the audit.

## Executive summary

The target substantially reduces JavaScript downloaded eagerly for the map-first frontend: **635,425 B to 129,968 B gzip-compressed, a 79.55% reduction** using the same local build-and-measure method. Target unit/type/lint/build checks and the independently run backend suite passed. The new bounding-box map request was exercised with synthetic data and returned a smaller, bounded result as intended.

The evidence does **not** establish a reliable end-user runtime performance improvement or regression. Controlled browser timings came from HeadlessChrome with SwiftShader, varied materially between repeats, and sometimes reversed direction for map switches. Local isolated E2E had **12 passes and 2 failures**; a separate interaction test passed the details, historical/live, and bounded-map-query paths, but its timings were also affected by long tasks in the software-rendered browser. The target SHA's GitHub CI run is green.

The accessibility checks confirm several useful keyboard and form behaviors, but automated axe scans found repeated **serious color-contrast** violations in several populated workspace states. A DOM inspection also found two nested `<main>` landmarks sharing `id="main-content"` on the map route. These issues should be addressed before treating the frontend as accessibility-ready. **This report does not claim WCAG conformance.**

## Scope and method

The active checkout was at `404515304946a2360f24551019232b82ef0142f0`, older than the audited target. To avoid testing the wrong implementation, target and baseline builds/test copies were isolated under `/tmp`; the audit did not modify application source. Findings below refer to the exact target and baseline SHAs above.

| Area | Method and conditions |
|---|---|
| Frontend checks | Target archive: `npm ci`, generated API types, lint, TypeScript build, Vitest coverage, bundle budget, and production dependency audit. |
| Backend checks | Target archive: Ruff and pytest with coverage, using the shared temporary Python environment. |
| E2E | Target E2E suite run in isolation on separate frontend/backend ports and a dedicated SQLite database; additionally, a target-only runtime test exercised map and historical interactions against a production preview. |
| Automated accessibility | `@axe-core/playwright`, WCAG 2.0 A/AA, 2.1 A/AA, and 2.2 AA tags; authenticated workspace at 1280×800 plus command-palette and authentication states. Route scans waited for each route heading; the test used seeded/synthetic data. A second diagnostic scan inspected event investigation and the map DOM structure. |
| Runtime performance | Baseline and target production previews, the same synthetic 1,000-event fixture, HeadlessChrome `159.0.8154.6` with SwiftShader. Two samples per build were collected; these are not hardware-user benchmarks or robust statistical estimates. |
| API/data microbenchmarks | FastAPI `TestClient` and Vitest, synthetic factory events; local in-process results, not browser/network timings. |

The Playwright setup expected Chromium revision 1255, while the available browser builds reported HeadlessChrome 158 or 159. Runs were isolated from the active checkout's servers. This version mismatch and software rendering limit comparability with CI and real devices.

## Validation and CI

### Independent checks on target SHA

- Frontend: API type generation passed for **96 OpenAPI paths** with no generated-type drift; lint and `npx tsc -b` passed; Vitest passed **317 tests across 44 files**. Coverage was **88.52% statements/lines, 76.27% branches, and 72.63% functions**.
- `npm run perf:bundle` passed its **250 kB gzip eager-bundle budget**. The lazy Globe chunk still emits Vite's raw chunk-size warning; this is not a failure of the gzip budget.
- `npm audit --omit=dev --audit-level=high` found **zero production vulnerabilities**.
- Backend: Ruff passed; pytest passed **431 tests**, with **79.14% coverage**. One Starlette deprecation warning was emitted.
- GitHub CI run **47298007030** for target SHA `bbcedf4…` is completed and successful: Backend tests, Frontend checks, and E2E smoke and accessibility all passed. The check rollups shown for both merged PRs also completed successfully.

### Isolated local E2E

The isolated target suite enumerated 14 Chromium smoke tests and finished **12 passed / 2 failed**. Passing coverage included authentication/map/alerts access, country navigation and selection, scrolling, responsive layouts including 320 px overflow checks, dock tabs, the event bottom sheet, historical filters/KPIs, and keyboard skip-link/command-palette/Escape behavior.

The two failures were:

1. The event-details assertion timed out looking for **“Priority (ranking)”** even though the timeout context and a follow-up locator check showed the label visible; its displayed value was `—`. This is an inconsistent assertion/runtime result, not proof that the value was populated.
2. The **“Return to live”** control was visible and hit-tested at its own center, but Playwright could not establish click stability before timing out. A separate extended runtime interaction subsequently paused Historical and returned to Live successfully; that assertion took **18,972 ms**.

In a separate 1/1-passing target runtime test, the Events drawer displayed 30 rows; flat-map zoom issued a successful bounded `/api/map/events` request (`north=90`, `south=-38.5714`, `west=-180`, `east=77.1429`) returning 500 items; selecting Synthetic event 993 exposed the priority label; and Historical / Return to live controls worked. This test is functional evidence only, not a performance pass. The runtime observer recorded many long tasks in these software-rendered, interaction-heavy runs; root cause was not established.

## Performance results

### Eager JavaScript

Gzip sizes were computed the same way for both builds: sum JavaScript assets referenced by each built `dist/index.html`.

| Build | Eager JavaScript, gzip | Notes |
|---|---:|---|
| Baseline `46bdaec` | **635,425 B** (620.53 KiB) | Four eager chunks, including React, Three, and Globe code. |
| Target `bbcedf4` | **129,968 B** (126.92 KiB) | One eager entry chunk; Three/Globe remain lazy. |
| Change | **−79.55%** | A clear reduction in this measured eager transfer. |

The target preview also transferred `world.geojson` at **839,025 B** and the lazy Globe JavaScript at about **502,014 B** when those resources were used. Lazy loading reduces initial eager JS but does not make the Globe/data resources themselves small.

### API and map-data microbenchmarks

API figures are medians in milliseconds from one warmup plus five measured in-process `TestClient` requests per case. Full-window requests returned at most 2,000 rows at 5,000 and 10,000 input rows. The target-only Japan bounding box returned 10, 100, 500, and 1,000 rows respectively; the baseline has no bbox parameter.

| Synthetic rows | Baseline full window | Target full window | Target Japan bbox |
|---:|---:|---:|---:|
| 100 | 10.620 ms | 11.436 ms | 5.797 ms |
| 1,000 | 63.119 ms | 64.504 ms | 13.278 ms |
| 5,000 | 144.232 ms | 142.572 ms | 53.401 ms |
| 10,000 | 170.699 ms | 169.823 ms | 104.889 ms |

The bbox results demonstrate reduced result scope for the selected area. Full-window timing differences are small and do not establish a consistent improvement. These are not network or browser request timings.

A separate Vitest microbenchmark of `normalizeMapPoint` plus `clusterMapPoints` (five medians after warmup) was below 5 ms in every case:

| Rows | Baseline | Target |
|---:|---:|---:|
| 100 | 0.099 ms | 0.105 ms |
| 1,000 | 0.625 ms | 0.903 ms |
| 5,000 | 2.422 ms | 2.375 ms |
| 10,000 | 4.317 ms | 4.558 ms |

These small one-run differences are not robust evidence of a regression or improvement.

### Browser runtime: useful observations, not a stable comparison

Both builds displayed the same 1,000-event map summary: **1,000 events in view, 800 pins, 200 country dots, 0 unlocated**. One controlled run and one repeat varied substantially:

| Metric | Baseline, first / repeat | Target, first / repeat |
|---|---:|---:|
| Navigation start to map canvas | 17,833 / 19,031 ms | 14,482 / 14,275 ms |
| First Contentful Paint | 324 / 372 ms | 136 / 140 ms |
| Flat-map switch | 8,964 / 16,307 ms | 12,652 / 12,926 ms |
| Globe switch | 11,482 / 12,590 ms | 18,061 / 20,597 ms |

The first sample's `/api/map/events` Resource Timing was 180.5 ms baseline and 178 ms target; DOMContentLoaded was 264.2 ms and 62.4 ms respectively. These single-sample values are particularly sensitive to this browser/runtime and should not be read as causal product deltas.

Long-task observations also varied: first-run totals were 55 baseline / 59 target, with 47 / 52 tasks at or above 200 ms and maxima of 4,629 / 10,893 ms. On repeat, totals were 62 / 55, with maxima of 5,068 / 12,796 ms. The direction changes, very large stalls, SwiftShader renderer, browser-version mismatch, and differing interaction durations make these samples unsuitable for a stable hardware-performance comparison. No end-user performance conclusion is drawn from them.

## Accessibility findings

### Axe route/state sweep

The main automated sweep found only the `color-contrast` rule, with axe impact **serious**, in the captured route states. Counts below are flagged element instances per snapshot, not unique defects or components:

| Route/state | Flagged nodes |
|---|---:|
| Global Map | 1 |
| Command palette open | 1 |
| Events | 0 |
| Alerts & anomalies | 14 |
| Country indicators | 36 |
| Actors & entities | 4 |
| Historical Event Explorer | 13 |
| Reports | 0 |
| Provider health | 0 |
| System status | 0 |
| Evaluation | 0 |
| Sign-in form | 0 |
| Registration form with validation error | 0 |
| **Total across these snapshots** | **69** |

The recurring notification unread badge measured **3.76:1** (white `#ffffff` on red `#ef4444`) at 10 px. Other examples included muted text and form/table labels at **2.67–2.77:1**, alert controls/copy at **3.67:1** in one populated state, eyebrow/subtitle text at **4.10:1**, historical KPI labels at **4.36:1**, and a severity badge at **2.52:1**. These small-text examples fall below the usual **4.5:1** WCAG AA contrast threshold. The repeated dark-theme text, accent, and data-badge colors should be reviewed as shared design-system/component issues, not treated as 69 independent defects.

Counts were state-dependent. A follow-up diagnostic scan with less time for some page data to settle recorded fewer findings on Alerts and Historical; a separate Event investigation scan found six nodes in its captured state, including the shared badge and five empty-state/muted notes at 4.36:1. Therefore node totals are snapshots, not stable defect counts. The repeated contrast pattern is the consistent signal.

### DOM and keyboard checks

- On the map route, browser inspection returned **two `<main>` elements**, **two elements with `id="main-content"`**, and nested main landmarks (`main main` was present). The skip link points to `#main-content`. The outer target received focus in the keyboard check, but the duplicate ID and nested landmark make the target ambiguous and the map markup structurally invalid. `App.jsx` wraps the map in `PageFrame`, while `MapView` also renders its own `<main>`.
- Keyboard checks confirmed the first Tab reaches “Skip to main content”; Enter moves focus to the main target. Ctrl+K opened the named “Search and commands” dialog and Escape closed it. Notifications were exposed as a named region; Escape closed it and focus returned to the opener.
- Registration validation showed a `role="alert"` message and moved focus to the first invalid Name field. Sign-in and registration states had no axe violations in the captured scan.
- Axe reported **1–2 incomplete checks** per snapshot that require manual review. Automated results do not replace screen-reader or human review.

## Findings and recommended follow-up

1. **High — remediate shared contrast failures.** Raise small text and control-label contrast to at least 4.5:1 where applicable, including the unread badge, muted copy, labels/table headings, alert toggles, historical KPIs, and severity/data badges. Re-test default, active, selected, disabled, hover, and error states with deterministic populated fixtures.
2. **High — make the map's main landmark and bypass target unique.** Keep one `<main>` landmark per page and one unique `id="main-content"`; preserve the skip link's focusable target. Add a DOM-level regression check for duplicate IDs/nested main landmarks.
3. **Medium — stabilize browser interaction checks.** Investigate the two local E2E failures against the passing target CI run, particularly the event-priority assertion and click stability during Return to live. Keep waits based on rendered state and ensure expensive rendering does not make controls difficult to operate; do not infer the cause from the current traces alone.
4. **Medium — establish a reproducible runtime benchmark.** Pin the same Chromium revision and rendering mode, use repeated runs and report medians/percentiles, separate navigation, map readiness, flat/globe switching, and API timing, and record hardware/software-rendering details. Keep network and in-process API measurements distinct.
5. **Before accessibility sign-off — add manual assistive-technology checks.** Test the map, command palette, notifications, event investigation, tables, responsive/mobile navigation, and authentication with representative screen readers and keyboard-only use. Resolve axe incomplete items and document any remaining exceptions.

## Limitations and conclusion

This audit used Chromium automation in a sandbox, not NVDA, JAWS, VoiceOver, TalkBack, a physical mobile device, or user testing. No Lighthouse run, manual low-vision review, or hardware-controlled benchmark was performed. Some pages contain stateful data and loading/empty states; axe node counts changed across runs. The local Playwright browser did not match the repository's expected browser revision. The report consequently distinguishes reproducible bundle/API findings from noisy browser timing samples.

**Conclusion:** PRs #89 and #90 show a strong, measured eager-JavaScript reduction and the bbox flow works in the tested synthetic scenario. Current evidence is insufficient to assert a dependable real-device runtime improvement. Keyboard and authentication behaviors passed the checks described above, while serious contrast findings and the map's duplicate/nested main landmark remain open. Further remediation and manual assistive-technology validation are needed; no full WCAG conformance claim is made.
