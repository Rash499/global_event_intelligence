# Frontend QA Report

## Target and evidence

Active checkout `arena/7f336f59-global-event-intelligence` at `c7af159b092f31694ce5f84ba7ca1c6205433dd5`. Frontend lockfile was used as present; no package or source change was made.

## Automated results

| Check | Result |
|---|---|
| `npm run lint` (Biome 2.6.9) | Pass; 171 files checked, no fixes applied. |
| `npx vitest run --coverage --coverage.reportsDirectory=/tmp/gei-active-frontend-coverage` | **237 passed / 33 files**; completed in 69.45 s. |
| `npm run build` | Pass; `tsc -b` and Vite production build completed. |
| API type generation | Successful rerun generated from 71 OpenAPI paths; byte comparison found no drift. An earlier invocation returned exit 1 despite printing a generation line; cause was not established, and the explicit-venv rerun passed. |
| GitHub CI | Exact-HEAD Frontend checks and E2E smoke/accessibility jobs succeeded in run [46940774965](https://github.com/Rash499/global_event_intelligence/actions/runs/46940774965). |
| Local Playwright | Blocked before UI assertions: missing `libnspr4.so` for Chromium; see [E2E Report](QA-END-TO-END-REPORT.md). |

## Coverage

The Vitest/V8 coverage include list is a configured subset of source files, not every frontend module. Within that measured set: **72.92% lines/statements (3,668/5,030), 79.59% branches (983/1,235), and 60.64% functions (131/216)**. Line coverage is below the requested 75% goal; a single critical-workflow aggregate at 85% is not configured.

Key measured modules:

- `MapView.jsx`: 89.15% lines, 79.55% branches.
- `MapIntelPanel.jsx`: 84.49% lines, 85.64% branches.
- `EventsView.jsx`: 86.52% lines, 61.05% branches.
- `CountriesView.jsx`: 98.45% lines, 73.00% branches.
- `EvaluationView.jsx`: 84.17% lines, 66.66% branches.
- `OverviewView.jsx`: 69.64% lines.
- `EventInvestigation.jsx`: 18.38% lines.
- **0% measured line coverage** in `EntitiesView.jsx` (125 lines), `ProvidersView.jsx` (175), `ReportsView.jsx` (163), and `SystemView.jsx` (127).

Auth/session UI tests exist, but `AuthContext` and `authSession.jsx` are not part of the configured V8 coverage include set; they cannot be counted in the percentage above. See [Coverage Report](QA-COVERAGE-REPORT.md).

## Build, assets, and code splitting

The build transformed 590 modules and succeeded. Representative emitted assets:

- `globe` chunk: **1,197.39 kB uncompressed / 359.65 kB gzip**.
- `three` chunk: **553.97 kB / 140.63 kB gzip**.
- main JS chunk: **416.79 kB / 130.81 kB gzip**.
- CSS: **139.45 kB / 27.39 kB gzip**.

Vite warned that `EventInvestigation.jsx` is dynamically imported by `App.jsx` but statically imported by `MapIntelPanel.jsx`; in that graph the dynamic import does not split it into its own chunk. No runtime bundle profile or real-browser performance measurement was made.

## Accessibility and interaction

- Frontend unit tests include `jest-axe` checks for selected components (CategoryFilter, WorkspaceShell, and UI primitives).
- The CI Playwright smoke performs an Axe scan on the tested alerts state and passed on the exact HEAD. This is a limited automated scan, not a complete WCAG audit.
- Local Playwright could not start its Chromium binary because the sandbox lacks `libnspr4.so`; no local visual, responsive, keyboard, pointer-target, or accessibility assertion was completed. No manual screen-reader/device test was performed.

## Security-adjacent frontend observations

- The app stores the bearer access token in `window.localStorage` under `gei.auth.access_token`; API requests attach it in the Authorization header and clear it on logout/401. This is a design tradeoff: an XSS execution context could read the token. No XSS was demonstrated; evaluate the token lifetime/storage threat model and production CSP separately.
- `npm audit --omit=dev --audit-level=low` found three high advisories in the production-classified dependency tree, including Vite. The current manifest declares Vite as a production dependency; runtime reachability in any future static deployment was not established. Full audit results are in [Security Report](QA-SECURITY-REPORT.md).

## Conclusion

Lint, unit tests, type generation, TypeScript build, production bundling, and exact-HEAD CI passed. Coverage misses the requested line target and several workspace screens are untested in the measured set. Local browser execution remains blocked by the runner, and dependency advisories plus bundle/code-splitting observations should remain visible before release.
