# GitHub Branch Protection for `master`

Status: `NOT IMPLEMENTED` (manual configuration required).
This document describes what to configure in GitHub repository
settings. **Nothing in this repository's code can enforce these
settings**, and no agent should claim protection is active until a
human has configured and verified it in the GitHub UI.

## Current state (checked during Phase 2 governance work)

- **Repository rulesets:** the GitHub API returns an empty list —
  no rulesets are configured.
- **Classic branch protection for `master`:** could not be read
  through the available GitHub integration (HTTP 403, "Resource not
  accessible by integration"). Its state is therefore
  **unverified** — treat it as not configured until a human checks
  Settings → Branches.
- Consequence: today, the merge rules in
  [change-management.md](change-management.md) (PR required, CI
  green, human merges) are enforced by **process**, not by GitHub.

## Recommended configuration (manual steps)

In the GitHub UI: **Settings → Branches → Add classic branch
protection rule**, branch name pattern `master`:

1. ✅ **Require a pull request before merging**
2. ✅ **Require status checks to pass before merging**, with these
   required checks (exact names from `.github/workflows/ci.yml`
   job `name:` fields):
   - `Backend tests`
   - `Frontend checks`
   - `E2E smoke and accessibility`
3. ✅ **Require conversation resolution before merging**
4. ✅ **Require branches to be up to date before merging** (where
   practical; note CI also runs on `arena/**` pushes and `master`,
   and outdated-branch merges are the main source of surprise
   breakage)
5. ✅ **Block force pushes**
6. ✅ **Restrict deletions** (branch deletion protection)
7. **Do not allow bypassing the above settings** — except as
   discussed under solo-maintainer limitations below.

### About "Require approvals" (solo-maintainer reality)

GitHub will not let a user approve their own pull request. This
project is maintained by one human plus an AI coding agent, so
requiring ≥1 approval has a hard limitation:

- The agent opens PRs; the maintainer reviewing and merging them
  **is** the human review — but GitHub cannot record that as an
  "approval" from a second person.
- Requiring 1 approval with no second reviewer means every PR can
  only merge via an administrator bypass. That trains everyone to
  bypass, which is worse than not requiring it.
- **Recommended for this project:** leave "Required approvals" at
  **0**, and rely on (a) required PR, (b) the three required status
  checks, (c) conversation resolution, and (d) the process rule
  that the agent never merges. The human's merge click is the
  approval.
- If a second human reviewer joins, raise required approvals to 1
  at that point — the setting then means what it says.
- The agent's self-review is **never** a substitute: the agent must
  not approve PRs as if it were an independent reviewer.

### Also enable (Settings → Code security and analysis)

- ✅ **Secret scanning** and **Push protection** — GitHub-native,
  no workflow code needed. These are the repository's secret-scanning
  control; no third-party scanner action is used.
- ✅ **Dependabot alerts** (the version-update PRs are already
  configured in `.github/dependabot.yml`).

### CODEOWNERS

`.github/CODEOWNERS` is intentionally **not** created. With a single
maintainer it would name the person who already reviews everything,
adds no enforcement by itself, and — combined with a future
"Require review from Code Owners" setting — could block the
maintainer from merging their own reviewed PRs. Revisit if the
project gains multiple maintainers with distinct areas.

## After configuring (human checklist)

- [ ] Open a throwaway PR and confirm merging is blocked until all
      three checks pass.
- [ ] Confirm secret scanning + push protection are on (push a
      throwaway branch containing a fake key pattern in a test
      commit and confirm GitHub blocks/flags it — then delete the
      branch; never use a real credential for this).
- [ ] Confirm force-push to `master` is rejected.
- [ ] Confirm a PR with unresolved conversations cannot merge.
- [ ] Update this document's status line to `IMPLEMENTED` with the
      date and who verified it.
