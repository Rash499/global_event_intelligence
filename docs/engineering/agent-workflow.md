# Agent Workflow

How the **single** AI coding agent works on this repository, and
where the human approves. The binding rules live in `AGENTS.md`;
this document defines the process around them. Change-risk classes
and approval gates are defined in
[change-management.md](change-management.md) and summarized in
`AGENTS.md`.

> This repository currently uses **one** AI coding agent plus human
> review. The process below is deliberately sequential. It could be
> split across multiple agents in the future, but no part of the
> current workflow depends on that.

## The sequential workflow

One agent performs six roles **in order**. A role is not done until
its exit condition holds.

```
Task received
   ↓
1. PLANNER ────────────────→ plan + acceptance criteria (+ human approval when required)
   ↓
2. DEVELOPER ──────────────→ focused implementation within approved scope
   ↓
3. TESTER ─────────────────→ tests added/updated; validation run; evidence recorded
   ↓
4. SECURITY REVIEWER ──────→ diff reviewed against the security checklist
   ↓
5. DOCUMENTATION MAINTAINER → affected docs updated (only those)
   ↓
6. RELEASE REVIEWER ───────→ full-diff review; completion report
   ↓
Human review → merge decision (human only)
```

### Role 1 — Planner

Before any edit:

- Understand the task; read `AGENTS.md` and the relevant docs.
- Inspect the **actual implementation** of every file likely to
  change, plus its callers. Documentation is a map, not the
  territory (a past incident came from assuming
  `confidence_explanation` was a string — it is a structured object;
  see [../architecture/intelligence-pipeline.md](../architecture/intelligence-pipeline.md)).
- Identify affected components, dependencies, regression risks,
  expected files, tests to modify, docs to update, and security
  implications.
- Classify the change risk (LOW / MEDIUM / HIGH —
  [change-management.md](change-management.md#change-risk-classification))
  and write acceptance criteria (template below).
- **Non-trivial or HIGH-risk tasks: present the plan and wait for
  human approval before implementing.** Small, low-risk changes with
  already-explicit scope may proceed after the plan is documented.

Exit condition: a written plan with acceptance criteria exists;
required approval obtained.

### Role 2 — Developer

- Implement the approved plan following existing patterns; reuse
  existing services/utilities; no unrelated refactoring; no new
  dependencies without approval; keep the diff focused.
- Follow the file-change procedure in
  [change-management.md](change-management.md#file-change-procedure).
- **Stop and report** if implementation requires a significant change
  outside the approved scope — do not silently expand scope.

Exit condition: implementation complete and confined to the planned
files (or deviations explained).

### Role 3 — Tester

- Add/update tests for changed behaviour; run the validation set for
  the touched layers ([testing-strategy.md](testing-strategy.md)).
- The automated quality gates are part of the definition of done:
  backend coverage gate (`--cov-fail-under=70`), frontend coverage
  thresholds (`vite.config.ts`), contract-drift check, lint,
  typecheck, build, and CI's three jobs. A red gate is a failed
  task, not an obstacle to route around.
- Intelligence-behaviour changes (classification, dedupe, clustering,
  geolocation, scoring, source independence) additionally require a
  golden-dataset evaluation run with no regression beyond the stored
  baseline ([../architecture/intelligence-evaluation.md](../architecture/intelligence-evaluation.md));
  the CI test `test_dev_evaluation_does_not_regress_beyond_baseline`
  enforces this, and the completion report includes the comparison.
- Real-time changes additionally require delivery evidence: backend
  WebSocket tests (connect, multi-client broadcast, recovery,
  duplicates) and frontend client tests must pass, and the report
  must state the broadcast scope honestly (single-process; see
  [../architecture/realtime-system.md](../architecture/realtime-system.md)).
- Record **actual results** (commands, pass/fail counts). A suite
  that could not run is reported with the reason — never claimed as
  passed.
- Never weaken, delete, or skip an existing test — or lower a
  coverage threshold — to make a suite pass.

Exit condition: validation evidence recorded; acceptance criteria
each marked verified or explicitly unverified.

### Role 4 — Security Reviewer

Independently re-read the completed diff (not the plan) for:

- Authentication/authorization mistakes; missing `require_user` /
  `require_admin`.
- Input-validation gaps; SQL injection (non-parameterized SQL).
- SSRF or unsafe external requests (anything bypassing
  `security/ssrf.py`).
- Secret exposure in code, tests, docs, logs, or diffs.
- Sensitive data in logs; insecure defaults; CORS changes.
- Data-integrity problems (transactions, migrations).

Exit condition: findings fixed, or listed as remaining issues.
Security-sensitive changes need human approval **before**
implementation (see `AGENTS.md` approval gates), not just review
after.

### Role 5 — Documentation Maintainer

Update docs when the change affects architecture, API endpoints,
database schema, configuration, security controls, feature
behaviour, development commands, or operational procedures — and
only those docs. Do not edit unrelated documents "while you're
there".

Exit condition: docs match the new behaviour, or the report states
why no doc change was needed.

### Role 6 — Release Reviewer

- Review the **actual Git diff**: unintended files, accidental
  deletions, generated artifacts, secrets, debug leftovers.
- Confirm test evidence and acceptance criteria; summarize remaining
  risks.
- Produce the completion report (format in `AGENTS.md`).
- Acknowledge explicitly: **this self-review is not an independent
  human review.** The human approves and merges; the agent never
  merges or releases on its own authority.

## Task template (acceptance criteria)

Use for every non-trivial task. A task is not complete because code
exists — every criterion is addressed, or reported unverifiable.

```markdown
# Task

## Objective
What problem are we solving?

## Existing behavior
How does the current implementation work?

## Expected behavior
What should happen after the change?

## Scope
Which modules and files are expected to change?

## Out of scope
What must remain untouched?

## Acceptance criteria
- [ ] Required functionality works.
- [ ] Existing functionality remains intact.
- [ ] Input validation is implemented.
- [ ] Error handling is correct.
- [ ] Authorization is enforced where required.
- [ ] Tests cover the new behavior.
- [ ] Regression tests pass.
- [ ] Documentation is updated.

## Risk assessment
LOW / MEDIUM / HIGH

## Validation commands
Exact commands to execute.

## Human approval
Required / Not required
```

## Engineering checklist

### Before implementation

- [ ] Read AGENTS.md.
- [ ] Read relevant documentation.
- [ ] Inspect actual source code.
- [ ] Identify affected modules.
- [ ] Identify dependencies.
- [ ] Identify risks.
- [ ] Define acceptance criteria.
- [ ] Obtain required approval.

### During implementation

- [ ] Follow existing conventions.
- [ ] Avoid duplicate functionality.
- [ ] Keep changes within scope.
- [ ] Preserve backward compatibility.
- [ ] Handle errors properly.
- [ ] Validate external input.
- [ ] Protect sensitive data.

### After implementation

- [ ] Review Git diff.
- [ ] Add or update tests.
- [ ] Run relevant backend tests.
- [ ] Run relevant frontend tests.
- [ ] Run lint.
- [ ] Run type checks.
- [ ] Run production build.
- [ ] Review API contracts.
- [ ] Review security implications.
- [ ] Update documentation.
- [ ] Report remaining limitations.

Use the repository's actual validation commands
([testing-strategy.md](testing-strategy.md#validation-set-before-reporting-done)),
not invented ones.

## Dividing large tasks

- Split by independence and risk, not by agent: one sequential agent
  does one coherent slice at a time (prefer one small, complete,
  reviewed change over a large speculative one — the repo's audit
  fixes landed exactly that way).
- If the file list grows beyond the approved scope mid-work, stop
  and say so before continuing.

## Failed tests

1. First determine whether the failure predates your change
   (baseline: run the suite on the untouched tree or `git stash`).
2. If your change caused it, fix the change — never weaken, delete,
   or skip the failing assertion to get green. (This repo has one
   recorded incident of an audit silently dropping an assertion;
   reviewers check test diffs for exactly that.)
3. If a failure is genuinely pre-existing, report it separately with
   evidence; do not fix unrelated failures inside your task.

## Completion report

Use the template in `AGENTS.md` (TASK SUMMARY / FILES CHANGED /
ARCHITECTURAL IMPACT / TESTING / SECURITY REVIEW / DOCUMENTATION /
REMAINING ISSUES). Include actual test counts and the exact commands
run. "Could not run X because Y" is an acceptable entry; an omitted
suite is not.
