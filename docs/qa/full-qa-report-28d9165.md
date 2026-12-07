# Full QA Report — Global Event Intelligence

**QA target:** `28d91651ccf2e4c615be5ab95ae4ee55ec9b0f8d` (`origin/master`, after PR #96)<br>
**QA scope:** latest master application and documentation state at the target SHA<br>
**QA performed from:** an isolated `git archive` under `/tmp`; no application source was edited<br>
**Active PR branch before this report:** `arena/7f336f59-global-event-intelligence`, HEAD `5624b321f15a32b83e56bed98136c1f8942a9b84`<br>
**Report status:** QA evidence and follow-up findings; not a WCAG conformance statement.

## Executive summary

The latest master target passed the backend unit/API suite, frontend unit suite, type/lint/build checks, production dependency audit, and the current master GitHub CI workflow. An independent route-level axe scan found **no axe violations in 17 checked UI states**. The bundle budget passed. A direct DOM check still found two nested `<main>` landmarks with the same `id="main-content"` on the map route; axe did not flag this structural issue.

The isolated local browser suite was **sensitive to timeout budgets**. With the repository's 60-second test / 10-second expectation defaults, **12 of 15 E2E tests passed and 3 timed out**. A diagnostic rerun with a 90-second test / 15-second expectation default passed 15 of 15. The browser was HeadlessChrome 158, not the Chromium revision expected by Playwright, and several map tests took minutes under SwiftShader. Treat the extended-timeout pass as evidence of timing sensitivity, not as a substitute for the default-timeout failures or CI.

**Overall QA conclusion:** unit, backend, build, dependency, and GitHub CI gates are green. Local E2E is not consistently green under the default budgets, and the map main-landmark/duplicate-ID issue remains. Screen-reader and human accessibility review was not performed.

## Target and environment

The active branch was 46 commits behind latest `origin/master` when the audit began. To test current application code without switching branches or changing the active worktree, the exact target SHA was exported to a temporary directory and tested there. Consequently, these results apply to **`28d9165`**, not to the older application source at active-branch HEAD `5624b32`.

- Frontend environment: Node **22.22.3**, npm **10.9.8**; `npm ci` installed 320 packages.
- Backend environment: Python **3.11.2**, pytest **8.4.2**, Ruff **0.14.10**.
- Browser: `/tmp/chromium`, HeadlessChrome **158.0.8127.0**, with SwiftShader. Playwright in the project expected Chromium revision 1255.
- E2E and route-audit services used separate local ports and dedicated temporary SQLite databases. Tests used demo/synthetic data; no live news, weather, provider, Ollama, or production database was used.
- Playwright test copies/configs used only in the temporary archive; no assertions or tracked tests were changed. For isolation, the temporary smoke-test API base was redirected from port 8000 to 8008.

## Validation results

| Layer | Command/check | Result |
|---|---|---|
| Backend lint | `python -m ruff check app tests scripts` | **Pass** — all checks passed. |
| Backend import | `python -c "from app.main import app; print('routes:', len(app.routes))"` | **Pass** — 111 routes loaded. |
| Backend tests + coverage | `python -m pytest -q -rf --cov=app --cov-report=term --cov-fail-under=70` | **432 passed**, 1 warning, **79.15%** coverage; 70% gate met. |
| Python dependency consistency | `python -m pip check` | **Pass** — no broken requirements. |
| Frontend install | `npm ci --no-audit --no-fund` | **Pass** — 320 packages installed. npm emitted an informational deprecation warning for `glob@10.5.0`. |
| Production npm audit | `npm audit --omit=dev --audit-level=high` | **Pass** — 0 production vulnerabilities. This was the production dependency audit, not a full dev-dependency audit. |
| API types | `npm run types:api` | **Pass** — 96 OpenAPI paths; generated file hash unchanged and matched the committed target file. |
| Frontend lint | `npm run lint` | **Pass** — Biome checked 171 source files; no fixes. |
| Frontend types | `npx tsc -b` | **Pass**. |
| Frontend unit tests + coverage | `npx vitest run --coverage` | **333 passed across 47 files**; 89.59% statements/lines, 76.27% branches, 73.52% functions. Configured coverage thresholds passed. |
| Production build | `npm run build` | **Pass** — Vite transformed 575 modules and produced the production build. Vite emitted a large-chunk warning for the lazy Globe bundle. |
| Bundle budget | `npm run perf:bundle` | **Pass** — eager-JS total 128.4 kB gzip against a 250 kB budget. Lazy Globe was reported at 1,717.3 kB raw / 490.0 kB gzip by the budget script. |
| E2E inventory | `npx playwright test --list` | **15 Chromium tests** discovered. |
| Latest master CI | [Run 47558613112](https://github.com/Rash499/global_event_intelligence/actions/runs/47558613112) on target SHA | **Success** — Backend tests, Frontend checks, and E2E smoke/accessibility jobs all completed successfully. |

Vite's build summary reports the eager entry at **418.86 kB raw / 131.44 kB gzip** and Globe at **1,758.52 kB raw / 501.72 kB gzip**. The budget script reports slightly different gzip figures because it uses its own asset accounting/compression report; each result passed its stated budget/check, but the two gzip numbers should not be mixed as if they were the same measurement.

## E2E results and limitations

The full 15-test suite exercises login and map/alerts access, country navigation and detail switching, map scrolling, event investigation, mobile layout and bottom sheet, responsive widths including 320 px, dock keyboard tabs, map collapse/expand, realtime notifications and historical/live controls, historical filters, skip-link/command-palette focus behavior, and Analyse tabs, URL history, and drill-down.

### Repository-default local timeout configuration

Command run in the isolated target archive with the project's default `timeout: 60_000` and `expect.timeout: 10_000` values:

```text
CI=1 npx playwright test --config playwright.fullqa.config.ts --workers=1
12 passed, 3 failed (9.2 minutes)
```

The three failures were:

1. **Map wheel scrolling:** the test hit its explicit 150-second limit. The log did not establish a product root cause.
2. **Event investigation:** timed out waiting for “Priority (ranking)” after the back-to-global-situation control had appeared.
3. **Realtime:** the Return to live click exceeded the test timeout; Playwright found the button visible/enabled/stable but the action did not complete within the available time.

### Timeout-sensitivity rerun

The same isolated suite and assertions were then run with a temporary global test timeout of 90 seconds and expectation timeout of 15 seconds:

```text
CI=1 npx playwright test --config playwright.fullqa.config.ts --workers=1
15 passed (9.6 minutes)
```

This rerun indicates the suite is timing-sensitive in this environment. It does not show why the three default-timeout failures occurred, and the longer waits are not evidence that real users receive acceptable interaction latency. The software-rendered browser, browser-revision mismatch, long test durations, and large map render load prevent attributing the timeouts solely to either product defects or test flakiness. The target SHA's official CI result is green, but the local default-timeout failures remain worth investigating.

## Automated accessibility results

A separate axe-core scan used the WCAG 2.0 A/AA, 2.1 A/AA, and 2.2 AA tags at 1280×800. It sampled **17 states**: Global Map, command palette, Events, Alerts, Countries, Entities, Historical, Reports, Providers, System, Evaluation, Analytics Overview, Japan country detail, Event investigation, Notifications overlay, Sign-in, and registration validation error.

- **Axe violations:** 0 in the captured states.
- **Axe incomplete/manual-review items:** 1–2 per state. These are not violations, but automation marked checks that require human review.
- This result means the axe rules produced no violations for these snapshots; it is **not** a claim of full WCAG conformance or complete accessibility.

The earlier independent report for SHA `bbcedf41afddc1e769bfe2bfbf95a567046777d2` recorded color-contrast violations. The current `28d9165` scan did not reproduce them in these seeded states. Treat those findings as SHA- and state-specific; the latest scan does not retroactively prove every prior state or every color combination compliant.

### Map landmark/skip-link DOM finding

A direct browser DOM check on the latest target returned:

```text
mainCount=2
mainContentIds=2
nestedMain=true
skipHref="#main-content"
```

The map route wraps `MapView` in `PageFrame`, whose wrapper renders a `<main id="main-content">`; `MapView` renders another `<main id="main-content">`. This leaves two nested main landmarks and a duplicate ID behind the skip-link target. The skip-link interaction is covered by E2E, but this duplicate/nested structure remains a separate accessibility-semantic issue and was not reported by axe in this scan.

No NVDA, JAWS, VoiceOver, TalkBack, physical mobile browser, keyboard-only human review, or manual low-vision review was available in this QA run.

## Findings and recommended actions

1. **Resolve the map landmark ambiguity.** Render one main landmark per page and keep a single unique `main-content` target. Add a regression check for duplicate IDs and nested `<main>` elements, then re-run keyboard and screen-reader checks.
2. **Investigate the three default-timeout E2E failures.** Re-run with the Playwright-pinned browser revision and representative CI hardware. Capture traces and action timings for map scrolling, event priority content, and Return to live; do not treat the 90/15 pass as a fix or silently raise CI budgets.
3. **Complete manual assistive-technology review.** Review the map, table/data controls, command palette, notifications, event detail, analytics, and authentication states; resolve the axe incomplete items and document any remaining exceptions.
4. **Keep bundle checks and lazy-load warning visible.** The eager budget passes, but the lazy Globe chunk remains very large and triggers Vite's raw-size warning. Assess it separately from eager startup payload and avoid interpreting gzip tool outputs from different accounting methods as equivalent.

## Conclusion

The backend, frontend unit/type/lint/build, production dependency audit, bundle budget, route-level axe snapshots, and latest master GitHub CI are green. The local E2E suite is **12/15 under the project's default timeouts** and **15/15 under extended diagnostic timeouts**, so browser interaction behavior is not considered fully settled. A nested/duplicate map main landmark remains an accessibility issue despite zero axe violations in the tested states. No source changes were made as part of this QA; this report records results for exact target `28d9165` and requires manual assistive-technology follow-up.
