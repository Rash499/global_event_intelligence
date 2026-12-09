# DESIGN_DECISIONS.md

**Decisions, the reasons behind them, what was rejected, and what still needs a product call.**

Cross-references: `DESIGN_AUDIT.md` for the findings these decisions respond to;
`FIGMA_IMPLEMENTATION_STATUS.md` for what was actually drawn.

---

## 1. Decisions taken

### DD-1 — Design against `origin/master`, not the local checkout

**Decision.** Re-establish the code baseline at `origin/master` (`3eecf80`) before any design
claim was made.

**Why.** The local checkout was `cf8b540` — fifty PRs stale. An earlier pass in this workspace
audited it and produced three claims that were simply false about the current product: that
there were 14 routes, that there was no URL routing, and that no analytics page existed. A
design that says a shipped feature does not exist is worse than no design.

**Consequence.** Three routes (`analytics`, `situations`, `cases`) enter the design for the
first time. Every document in this set is written from the current source.

**Rejected alternative.** Keeping the earlier findings and appending corrections. Rejected
because a document with a false claim and a footnote correcting it still misleads a reader who
stops at the claim.

---

### DD-2 — Recreate the shipped screens faithfully; do not redesign them

**Decision.** The Current Application pages (`02-current-desktop`, `02-states`,
`02-geoint-states`, `06-operate-states`) reproduce what ships. Improvements live in separate
proposal pages.

**Why.** The brief asks to improve rather than redesign blindly, and a faithful baseline is the
only thing that makes "improved" meaningful. It is also the only way a reviewer can diff
design against product.

**Consequence.** Improvements are separated, enumerable and individually approvable.

---

### DD-3 — Keep the 12-section rail cap

**Decision.** The design respects `workspaceNav.test.js:32` (`<= 12` sections). No 14- or
15-item rail is drawn.

**Why.** The cap is enforced by a test. Drawing against it produces a design that cannot ship,
and the Analyse tab strip and the Overview buttons exist precisely because the cap is real.

**Consequence.** Two workspaces have no rail entry. This is documented as **D-1**, not solved
by invention.

**Rejected alternative.** Merge two sections to free capacity. Rejected because every existing
grouping maps to a genuine user intent (see `INFORMATION_ARCHITECTURE.md` §2); collapsing two
would trade a discoverability problem for an IA problem.

---

### DD-4 — Draw the Analyse tab strip as a nav, not a tablist

**Decision.** The strip looks like tabs but is specified as `<nav>` + `aria-current="page"`.

**Why.** That is what the code does, and it is correct — these are page navigations that
replace the view, not panels within one view. A tablist contract would announce "tab 2 of 4"
and imply arrow-key roving that does not exist.

**Consequence.** The visual language of tabs is retained for familiarity while the semantics
stay honest.

---

### DD-5 — `situations` and `cases` are drawn as first-class screens

**Decision.** Both get full specifications even though neither has a rail entry.

**Why.** They are the deepest analytical surfaces in the product (situation merging with
audited corrections; owner-private cases of live references). Their absence from the rail is a
navigation defect, not evidence that they are secondary.

**Consequence.** Where they are drawn, the entry path is drawn with them, so the discoverability
gap is visible rather than hidden.

---

### DD-6 — No analytics page was invented; and none is now needed

The earlier pass refused to draw an Analytics Overview because no such route existed — the
correct call at the time. On the current build `AnalyticsOverviewView` exists, so the page is
specified from its actual behaviour: three periods, a previous-equal-window baseline, `—`
instead of `0` where no baseline exists, and a printed caveat that reporting volume is coverage
rather than incident frequency.

**The caveat is a design requirement, not decoration.** Removing it would make the page
misleading.

---

### DD-7 — Severity thresholds come from the classifier, never from design

**Decision.** 8.5 / 6.5 / 4.5 / 2.5 / 0.0 and `None → "unknown"`, citing
`backend/app/intelligence/severity.py:24`.

**Why.** An earlier version of the severity page used invented round numbers (7.0 / 5.0 / 3.0).
Those are plausible and wrong, and they would have relabelled thousands of stored events.

**Consequence.** Any artefact restating thresholds carries the citation.

---

### DD-8 — Colour tokens are generated, not documented by hand

**Decision.** `docs/design/src/theme.js` is the source; `emit-tokens.js` writes
`frontend/src/styles/tokens.css`; the app declares it generated.

**Why.** Hand-maintained token documents drift. This one cannot without failing
`palette.test.jsx`.

**Consequence — and a caution.** Because the generator writes into `frontend/`, running
`npm run tokens` from this workspace modifies application source. During this pass it was run
once for verification and the change was reverted. **It must not be run as part of design
work** unless the intent is to ship the token change. This is recorded as a hazard.

---

### DD-9 — The map is not a card

**Decision.** The map workspace keeps a full-bleed canvas at ≥60% of workspace width at every
breakpoint, and the dock never overlays it above 900px.

**Why.** Measured at 1440: map 1016px (75%), dock 332px (24%). Anything that shrinks the map
column trades away the product's primary surface for panel space.

---

### DD-10 — States are composed, not redrawn

**Decision.** Loading / empty / error frames wrap the one faithful screen rather than being
separately drawn screens.

**Why.** A separately drawn error state drifts from the default within weeks. Composition
means a change to the base screen changes every state with it, and the states cannot disagree
with the product.

---

## 2. Patterns retained

1. **Three colour domains** (severity / state / accent) — genuinely good, and unusual at this size.
2. **Map-first shell with a docked panel** — correct for the product.
3. **`PageFrame`** — one landmark, one gutter.
4. **Shared primitives** (`Panel`, `Empty`, `ErrorState`, `Loading`, `SourceNote`, `UpdatedAt`) — the reason the Operate screens feel like one product.
5. **Printed severity band names** — accessibility and clarity at once.
6. **Product self-caveats** in copy (coverage ≠ frequency; descriptive ≠ forecast).
7. **The 12-item rail** — a deliberate constraint that forced the tab strip, and constraints like this age better than unbounded menus.

## 3. Patterns changed

| Pattern | Change | Reason |
| --- | --- | --- |
| Duplicate "you are here" (N-2) | Rail marks the group; tabs mark the page | Two signals can disagree |
| No breadcrumb (N-1) | Trail proposed in the view head | event→country→event dead end |
| Link-only workspaces (N-3) | Documented as a decision, not silently accepted | Discoverability |
| 9px filter labels | Raise to 10.5px floor | Readability |
| Alerts row tone | Add the text status badge | Colour-only status |
| Ten breakpoints | Consolidate to five | Inconsistent collapse |

## 4. Alternatives considered and rejected

| Alternative | Why rejected |
| --- | --- |
| Redesign the whole application | Destroys the baseline; brief asks to improve, not replace |
| A 14-item rail | Fails the guard test |
| Drawing `dashboard` because a comment mentions it | No such route exists |
| Inventing analytics before it shipped | Would have been fiction |
| A card-grid map workspace | The opposite of map-first; would undo the app's own fix |
| Colour-only severity to save space | Violates the never-colour-alone rule |
| Auto-generating tokens during design work | Writes into `frontend/`; out of scope |

---

## 5. Open decisions — require product input

| ID | Question | Options | Impact if unresolved |
| --- | --- | --- | --- |
| **D-1** | How should `situations` and `cases` be reachable? | A: raise cap to 14 · B: rail flyout group · C: permanent header actions | Two workspaces stay two clicks deep |
| **D-2** | Is a shareable weather-brief URL a real need? | yes → `#/weather/:id` · no → accept `#/map?mode=weather` | Shared brief links land on the map |
| **D-3** | Should `reports` move from Operate to Analyse? | move · keep | Low; grouping only |
| **D-4** | Is `sevUnassessed` `#6A8199` approved? | approve → run `npm run tokens` · reject → accept 2.69:1 on overlay | A measurable contrast failure stays |
| **D-5** | Do case delete and situation merge/split need confirmation dialogs? | yes (recommended) · no | Destructive actions without confirmation |

None of these is guessed at in the design. Where a decision is described, the affected frame is
drawn so any option can land without a re-layout.

---

## 6. Assumptions (stated so they can be challenged)

1. Desktop is the primary target; phone is triage.
2. `origin/master` @ `3eecf80` is the product being designed.
3. The 12-section cap is intentional, not incidental.
4. The three new routes are permanent, not experiments.
5. Severity thresholds are stable (they are under test on the backend).
6. Reporting volume ≠ incident frequency is a product position, not a copy accident.
