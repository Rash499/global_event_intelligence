# Change Management

Documents the practices this repository actually uses (from its Git
history) plus the single-agent governance adopted for future work
(branch naming, risk classification, approval gates — each marked
where it is new rather than observed).

## Branching

- Work happens on short-lived task branches merged into `master`
  via pull requests. Never work directly on `master` for normal
  development.
- Branch naming for new branches (existing branches are never
  renamed or rewritten):

  ```text
  feature/<short-description>    new functionality
  fix/<short-description>        bug fixes
  security/<short-description>   security corrections
  docs/<short-description>       documentation only
  test/<short-description>       test-only changes
  refactor/<short-description>   behaviour-preserving restructuring
  ```

  Historical names in this repo (`reliability-security-audit`,
  `arena/<id>-global-event-intelligence` agent session branches)
  predate this convention and stay as they are.
- One task = one branch = one PR where practical. Mixed-scope PRs
  slow review and have repeatedly hidden small regressions.
- Never force-push shared branches unless explicitly approved;
  never rewrite published history; keep commits logically organized.

## Change-risk classification

Every task is classified before implementation. When in doubt,
classify higher.

### LOW RISK

Examples: documentation corrections, UI text changes, small isolated
styling fixes, non-sensitive component improvements.

Requirements: focused diff; relevant tests; standard validation
([testing-strategy.md](testing-strategy.md)).

### MEDIUM RISK

Examples: new API functionality, new frontend workflows, provider
integration changes, changes to event processing, changes to
application state management.

Requirements: implementation plan; regression tests; API
compatibility review; security review; documentation updates; human
review before merging.

### HIGH RISK

Examples: database schema changes or migrations; authentication or
authorization changes; SSRF or network-security boundary changes;
changes to intelligence scoring formulas, classification taxonomy,
or deduplication/clustering semantics; production configuration
changes; dependency upgrades affecting critical infrastructure;
removal of existing functionality.

Requirements: detailed implementation plan; **explicit human
approval before implementation**; backup and rollback
considerations where applicable; additional tests; security review;
full regression validation; human review before merging.

## Human approval gates

The agent may independently: inspect code, analyze architecture,
create implementation plans, make approved low-risk changes, add
tests, run validation, update documentation, and prepare pull
requests.

The agent must obtain human approval **before**:

1. Database schema modifications.
2. Creating or changing database migrations.
3. Changing authentication or authorization.
4. Changing SSRF or network security boundaries.
5. Changing event scoring or classification logic.
6. Changing external provider contracts.
7. Introducing dependencies.
8. Removing existing functionality.
9. Changing production deployment configuration.
10. Performing destructive database operations.

The agent must **never**:

- Delete production data or reset a real database.
- Expose secrets.
- Force-push shared branches without explicit approval.
- Merge a pull request without explicit permission.
- Publish a release without explicit permission.
- Disable security checks to make CI pass.

## Commits and pull requests

- Commit messages: imperative, scoped prefix where the repo's
  history uses one (`fix(map):`, `feat(map):`, `test(e2e):`,
  `SEC-03:`, `audit:`), with a body explaining *why* and how it was
  verified. Reference the issue/audit ID when there is one.
- Every PR must pass all three CI jobs (Backend tests, Frontend
  checks, E2E smoke and accessibility) before merge. Merge commits
  are the repo's convention.
- `.github/pull_request_template.md` structures every PR
  description. It must cover:

  1. Problem description.
  2. Implementation summary.
  3. Files and modules changed.
  4. Architecture impact.
  5. Database/API impact.
  6. Security considerations.
  7. Testing performed (actual results, not "tests pass").
  8. Screenshots where UI changes are involved.
  9. Documentation changes.
  10. Known limitations.

  Plus, from this repo's own practice: root cause (for fixes) and
  what was deliberately **not** changed.

## File-change procedure

Logical ownership (responsibility boundaries, not restrictions —
the single agent works across modules but must know whose
conventions it is inside):

| Area | Responsibility |
| --- | --- |
| `backend/app/api/` | API routes, request validation, authorization |
| `backend/app/database/` | SQLite access, migrations, data integrity |
| `backend/app/ingestion/` | External providers and collection |
| `backend/app/intelligence/` | Classification, deduplication, clustering, scoring |
| `backend/app/rag/` | Embeddings, indexing, retrieval, AI responses |
| `backend/app/alerts/` | Alert evaluation and preferences |
| `backend/app/reports/` | Report generation and exports |
| `backend/app/weather/` | Weather integrations |
| `frontend/src/` | UI, state, navigation, API integration |
| `backend/tests/` | Backend test coverage |
| `frontend/src/**/*.test.*` | Frontend tests |
| `frontend/e2e/` | End-to-end tests |
| `docs/` | Technical documentation |
| `.github/` | CI workflows and repository automation |

Before editing:

1. Identify the issue.
2. Locate the implementation.
3. Inspect its callers and dependencies.
4. Identify the smallest safe change.
5. List the expected files.
6. Identify tests that need modification.
7. Identify documentation that needs updating.

If additional files become necessary, explain why. The agent must
not silently expand the change scope.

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

## Release validation, rollback & release governance

- Before merge: full validation set
  ([testing-strategy.md](testing-strategy.md)). E2E is the only
  real-browser gate (Playwright in CI).
- **Merging and releasing require explicit human approval.** The
  agent prepares the PR and the completion report; the human merges.
  There is no release automation in this repository today, and the
  agent must not publish releases.
- Rollback = revert the merge commit. Because migrations are
  additive and transactional, code rollback does not require DB
  rollback; document any exception in the PR. For HIGH-risk changes,
  record the backup/rollback consideration in the plan *before*
  implementation (see
  [../runbooks/database-recovery.md](../runbooks/database-recovery.md)).
- Repository-side enforcement of these rules (branch protection) is
  a manual GitHub setting — see
  [github-branch-protection.md](github-branch-protection.md). Until
  it is configured, these rules are enforced by process, not by
  GitHub.
