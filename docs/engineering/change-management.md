# Change Management

Documents the practices this repository actually uses (from its Git
history), with recommendations marked `PROPOSED`.

## Branching

- Work happens on short-lived task branches merged into `master`
  via pull requests (observed: feature branches named for the task,
  e.g. `reliability-security-audit`, and agent session branches
  `arena/<id>-global-event-intelligence`).
- Never commit directly to `master`; never force-push shared
  branches; never rewrite published history.
- One task = one branch = one PR where practical. Mixed-scope PRs
  slow review and have repeatedly hidden small regressions.

## Commits and pull requests

- Commit messages: imperative, scoped prefix where the repo's
  history uses one (`fix(map):`, `feat(map):`, `test(e2e):`,
  `SEC-03:`, `audit:`), with a body explaining *why* and how it was
  verified. Reference the issue/audit ID when there is one.
- PR descriptions include: summary, root cause (for fixes), what was
  deliberately **not** changed, and actual validation results.
- Every PR must pass all three CI jobs (Backend tests, Frontend
  checks, E2E smoke and accessibility) before merge. Merge commits
  are the repo's convention.

## Review requirements

- Reviewer checks: scope (no unrelated files), test diff (no
  weakened/deleted assertions), compatibility (API shapes, DB,
  existing workflows), and docs updated where behaviour changed.
- **Red flags from actual incidents** (worth one careful look each):
  - A test removed or softened "to make CI pass".
  - A value coerced to 0/`"low"` when it is actually missing
    (severity/importance/confidence must stay honest).
  - An object-typed backend field rendered directly in JSX.
  - A new URL fetch that bypasses `security/ssrf.py`.
  - A "fix" asserted from geometry/unit tests where the real claim
    is interaction (wheel, scroll, touch) — those need the
    browser-level E2E.

## Database migrations

- Additive, ordered, one transaction per migration; never edit an
  applied migration; never reset/recreate databases to make a
  change work. Migration changes require explicit human approval
  and tests against a copy of the prior schema (see the legacy
  adoption test in `test_foundation.py`).

## API compatibility

- The frontend contract (`services/generatedApi.ts`) is generated
  from OpenAPI; CI fails if it drifts. Route/response changes must
  land with the regenerated contract and frontend updates in the
  same PR.
- Prefer additive changes; renaming/removing routes or fields is a
  breaking change and needs an explicit migration note.

## Dependencies

- Pinned requirements (`backend/requirements.txt`,
  `frontend/package.json` + lockfile). No drive-by upgrades; a
  dependency change needs a reason in the PR.

## Release validation & rollback

- Before merge: full validation set
  ([testing-strategy.md](testing-strategy.md)). E2E is the only
  real-browser gate (Playwright in CI).
- Rollback = revert the merge commit. Because migrations are
  additive and transactional, code rollback does not require DB
  rollback; document any exception in the PR.
