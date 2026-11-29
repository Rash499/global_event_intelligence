# Agent Workflow

How AI coding agents work on this repository. The binding rules live
in `AGENTS.md`; this document defines the process around them.

## The workflow

```
Understand task
      ↓
Read AGENTS.md
      ↓
Inspect relevant documentation
      ↓
Inspect source code
      ↓
Identify dependencies and impact
      ↓
Prepare implementation plan
      ↓
Identify files to modify
      ↓
Implement changes
      ↓
Add/update tests
      ↓
Run validation
      ↓
Review security and regressions
      ↓
Update documentation
      ↓
Produce completion report
      ↓
Human review and approval
```

Notes on the stages that most often go wrong:

- **Inspect source code** means reading the actual implementation of
  every file you will touch *and its callers*. Documentation is a
  map, not the territory. Several past incidents came from trusting
  prose over code (e.g. assuming `confidence_explanation` was a
  string — it is a structured object; see
  [../architecture/intelligence-pipeline.md](../architecture/intelligence-pipeline.md)).
- **Identify files to modify** before editing. If the list grows
  beyond the task's scope mid-work, stop and say so.
- **Validation** is the full set from
  [testing-strategy.md](testing-strategy.md). If a suite cannot run
  in your environment (e.g. no Chromium for Playwright locally),
  state that explicitly and rely on CI — never claim it passed.

## Dividing large tasks

- Split by **independence**: investigation of separate subsystems
  can parallelize; changes to shared files cannot.
- Prefer one small, complete, reviewed change over a large
  speculative one. The repository's own history is the model: audit
  fixes (SSRF pinning, admin gating, migration atomicity) landed as
  isolated, tested corrections.

## Multiple agents

- Assign **file ownership** per agent before anyone edits; publish
  the ownership list in the task description. Two agents editing the
  same file concurrently *will* clobber each other (observed in this
  repo's history with parallel same-file edits).
- One **integration owner** reviews all work, checks for overlapping
  modifications and scope creep, runs the full validation suite, and
  is the only role that merges.
- Agents review each other's diffs against the actual code, not
  against summaries. A claim in a report ("tests pass", "route
  exists") must be re-verified by the reviewer when it is cheap to
  check.

## Failed tests

1. First determine whether the failure predates your change
   (baseline: run the suite on the untouched tree or `git stash`).
2. If your change caused it, fix the change — never weaken, delete,
   or skip the failing assertion to get green. (This repo has one
   recorded incident of an audit silently dropping an assertion;
   reviewers check test diffs for exactly that.)
3. If a failure is genuinely pre-existing, report it separately with
   evidence; do not fix unrelated failures inside your task.

## Human approval is mandatory for

- Any database schema change or new migration.
- Any API contract change (routes, response shapes) — the frontend
  contract file (`generatedApi.ts`) must regenerate cleanly.
- Any change to scoring weights, taxonomy, or aggregation semantics.
- Any security-boundary change (auth, SSRF, rate limits, production
  config guards).
- Any dependency addition/upgrade.
- Anything that deletes functionality or documentation.

## Completion report

Use the template in `AGENTS.md` (TASK SUMMARY / FILES CHANGED /
ARCHITECTURAL IMPACT / TESTING / SECURITY REVIEW / DOCUMENTATION /
REMAINING ISSUES). Include actual test counts and the exact commands
run. "Could not run X because Y" is an acceptable entry; an omitted
suite is not.
