# Frontend verification — exact target `7916e15`

- **Full commit:** `7916e15c0463ce434dc4e02c34782e7964596c10`
- **Source under test:** isolated archive at `/tmp/gei-fullqa-7916e15/frontend`; the active checkout's frontend source was not imported.
- **Environment recorded by the runner:** Node 22.22.3, npm 10.9.8, Vitest 3.2.7.

## Results

| Check | Result | Notes |
|---|---|---|
| `npm ci` | **Pass** | Installed from the archived lockfile. |
| Biome lint | **Pass** | Checked 188 files; no fixes. |
| Full Vitest suite | **340 passed / 340**, 49 files; 86.49 s | Coverage: **88.92% statements/lines**, **75.42% branches**, **68.39% functions**. |
| TypeScript build/typecheck | **Pass** | `tsc -b` completed through the production build. |
| OpenAPI type generation | **Pass; no drift** | 104 paths; generated target API types match the committed file. |
| Production build | **Pass with Vite chunk warning** | 576 modules transformed. Vite reports the lazy Globe chunk above its 1,300 kB raw warning threshold. |
| Bundle budget | **Pass** | Eager JS **128.5 kB gzip** against a **250 kB** budget. Budget tool reports lazy Globe at **1,717.2 kB raw / 489.9 kB gzip**. |
| Prior-finding UI selection | **76 passed / 76**, 8 files; 15.28 s | Re-run across shell, command palette, countries, auth, system, providers, reports, and `EventInvestigation`. |
| Local Playwright execution | **Not run** | No local browser executable was available. `playwright --list` discovered 17 Chromium tests; this is inventory only, not execution. Exact-SHA GitHub E2E ran separately and passed. |

Vite's own production-build output reports Globe at **1,758.37 kB raw / 501.67 kB gzip**; the bundle-budget script uses a different asset/accounting method and reports **1,717.2 / 489.9 kB**. These figures are intentionally kept distinct. The lazy map chunk is large, although it is not part of the eager entry budget.

## Direct regression evidence relevant to prior findings

The 76-test selection includes regression assertions for:

- UIX-01: zero healthy providers does not display “Feeds OK”.
- UIX-02: mobile brand/search controls retain accessible names in the component DOM.
- UIX-03: command-palette Tab focus is contained and Escape closes from outside focus; source also restores focus on close, though the selection does not include a full assistive-technology audit.
- UIX-05: whitespace-only registration name is rejected, associated with the name field, and focused.
- UIX-06/UIX-07: migration objects render by version and eligible jobs are not called “scheduled” when the global scheduler is off.
- UIX-09: real `EventInvestigation` render exercises the confidence-explanation subtree implicated in the historical `ReferenceError`.

UIX-04 (country timeline keyboard focus) and UIX-08 (password-toggle target size) are supported by current source attributes/CSS, but their physical/computed browser behavior was not manually rechecked. See `prior-findings_7916e15.md` and `ci-accessibility_7916e15.json`.

## Raw evidence retained in the sandbox

- `/tmp/gei-fullqa-7916e15-frontend-vitest.log`
- `/tmp/gei-fullqa-7916e15-frontend-lint.log`
- `/tmp/gei-fullqa-7916e15-frontend-build-bundle.log`
- `/tmp/gei-fullqa-7916e15-playwright-list.log`
- `/tmp/gei-fullqa-7916e15-prior-ui.log`
