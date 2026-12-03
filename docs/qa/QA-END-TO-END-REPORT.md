# End-to-End QA Report

## Target and CI evidence

The active target is `arena/7f336f59-global-event-intelligence` at `c7af159b092f31694ce5f84ba7ca1c6205433dd5`. GitHub Actions run [46940774965](https://github.com/Rash499/global_event_intelligence/actions/runs/46940774965) reports success for **Backend tests**, **Frontend checks**, and **E2E smoke and accessibility** on that exact SHA. The E2E job installed Chromium and completed its configured demo-data smoke/accessibility step successfully. Per-test CI logs/counts were not retrieved in this audit; the job-level result is the evidence claimed.

## Local active-source attempt

Command: `npm run test:e2e -- --workers=1 --reporter=list` from a temporary `git archive HEAD` copy. Workspace `node_modules` and backend venv were linked into that temporary tree. Its configured SQLite `backend/data/e2e.db` was therefore isolated from the checkout. Ten Playwright cases were collected.

**Observed:** all ten cases aborted at browser launch. Chromium's headless binary exited 127 because `libnspr4.so` could not be loaded. No test reached a page, login, interaction, layout, realtime, or Axe assertion. Therefore the local result is **blocked / inconclusive**, not ten confirmed application failures.

The browser cache lacked the required shared runtime dependency. Playwright's browser-list command also reported a missing `.links` directory. The E2E run log was captured temporarily at `/tmp/gei-active-e2e.log`; it is not committed. The temporary test copy and traces were removed after the attempt.

## Intended E2E flows in source

The active Playwright file defines ten flows covering login/map/alerts plus Axe scan, country navigation and selection, page scrolling over the map, event details/sources, mobile panel and bottom-sheet states, responsive overflow/map usability, map/panel sizing, and realtime/historical controls. Source inspection confirms these tests exist; local execution did not verify them.

## Accessibility evidence and limits

- Frontend unit suites include `jest-axe` checks for selected component states.
- The CI E2E smoke/accessibility job passed on the exact HEAD; its configured smoke performs an Axe scan on the tested alerts state with WCAG 2.0/2.1 A/AA tags.
- This is not a full WCAG audit, not a manual keyboard/screen-reader review, and not a substitute for local browser results in this environment.
- No Safari, Firefox, physical mobile device, or manual visual inspection was performed.

## Follow-up

Run the exact active-branch Playwright suite in a container/runner with Chromium's system libraries installed. Preserve browser version compatibility, collect per-test results, inspect traces only for actual assertion failures, and repeat on the release artifact. Do not infer that the old archive's browser failures describe this active branch.
