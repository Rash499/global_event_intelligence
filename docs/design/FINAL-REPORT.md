# FINAL REPORT — Global Event Intelligence, Figma Design Programme

**Date:** 2026-11-30
**Branch:** `arena/8a7ae3d4-global-event-intelligence`
**Scope:** Figma design project only. No application source was modified.

**Overall status: PARTIALLY COMPLETE.** Phases 1–3 and 5 are substantially done and
verified by the build's own test suite. Phase 4 (full module coverage) is partial, and
Phase 6 (responsive) is partial by design decision, not by omission. Two items are
genuinely BLOCKED by the environment; both are stated below rather than worked around.

---

## 1. Project inspected

`Rash499/global_event_intelligence` — React + Vite frontend, FastAPI backend, SQLite.
The design work lives entirely in `docs/design/` and builds into a self-contained Figma
plugin (`figma-plugin/code.js`, 5.0 MB, 24 pages, 21,861 layers).

The application was inspected through source only. **It was never run.** See item 12.

---

## 2. Pages delivered — **COMPLETE**

24 pages, all native and editable, all present with 0 duplicates:

| # | Page | What it is |
| --- | --- | --- |
| 00 | `00-project-overview` | Index and honest coverage statement |
| 01 | `01-design-system` | Palette, semantics, type, 10 component sets (49 variants) |
| 01b | `01b-foundations` | **New**: variables, tokens, spacing, radii, elevation, both themes, grids |
| 02 | `02-current-desktop` | 15 audited screens |
| 02 | `02-states` | Loading / empty / error in situ |
| 02 | `02-geoint-states` | Map selection, filters, fullscreen, timeline |
| 03 | `03-current-responsive` | Breakpoint behaviour |
| 04 | `04-current-components` | 34 components, real states only |
| 05 | `05-future-modules` | **New**: 3 proposed modules |
| 05–07 | `05/06/07-future-*` | Placeholders, intentionally empty |
| 07 | `07-responsive` | Responsive studies |
| 08 | `08-prototypes` | 24 frames, 62 hotspots |
| 09 | `09-specs` | Implementation specifications |
| 09 | `09-archive-*` | 4 superseded explorations |

The brief suggested seventeen pages. This file has 19, because the brief's structure has no
place for state coverage or for a foundations board. **Merging to hit seventeen would make the
file worse**, so it was adapted rather than forced — which is what the brief asked for.

---

## 3. Components — **COMPLETE (as documentation)**

49 variants in 10 component sets. Each card states which axes the code actually
implements, and flags axes that are a design decision rather than a real prop. Nothing
invented.

---

## 4. Variables and styles — **COMPLETE**

- **24 paint styles, 11 text styles** — real Figma styles.
- **21 primitives → 26 semantic tokens → component tokens**, published on `01b-foundations`.
- **Two themes.** Dark is the product default. Light is new and is a genuine second
  theme, not an inversion: severity hues are darkened until they clear 4.5:1 on light
  surfaces (`#FF9F45 → #A5460A`).
- **65 colour pairs measured** against WCAG 2.2 AA by `scripts/check-contrast.mjs`.
  **0 failures.** Two real failures were found and fixed during the audit.

> **Caveat, stated plainly:** Figma *variables* are a different mechanism from paint
> styles. The plugin creates **paint and text styles**, which is what the Figma plugin
> API supports reliably here. The three-tier variable model is documented on the
> foundations board so it can be created as native variables; **it is not yet native
> variables in the file.** Tokens are visible and bindable; they are not yet
> `figma.variables`.

---

## 5. Screens redesigned — **PARTIALLY COMPLETE**

**Current application: none redesigned.** The recreation is deliberately faithful — it
reproduces what exists, defects included, because redesigning it would destroy the
baseline the audit depends on.

**Proposed, on `05-future-modules` only:**

| Module | Status | The design decision it makes |
| --- | --- | --- |
| Situations | Proposed | A situation's severity is **the maximum of its linked events, never an average** — stated in the UI, not a tooltip |
| Cases | Proposed | Analyst notes are **structurally separate from evidence**; a note can never appear as evidence on an event |
| Analysis Assistant | Proposed | Every answer is either a **numbered citation** or a **dashed-border model reading**. The distinction is structural, not a disclaimer line |

**Full module coverage (Entities, Alerts, Historical, Reports, Providers, Evaluation,
System) is PARTIAL** — those exist as faithful recreations on `02-current-desktop`, but
have not been redesigned as proposals. That work is unstarted.

---

## 6. GEOINT improvements — **PARTIALLY COMPLETE (documented, not proposed)**

The map remains dominant by construction: canvas at `58dvh` with a 380px floor, a dock,
a toolbar with six toggles, and a timeline. It is never a dashboard widget.

**Documented, not yet designed:**

- **G-03.** The legend never states that severity is an **ordinal band, not a continuous
  quantity**. This is the cheapest high-impact GEOINT fix available.
- **G-02.** No layer stack — ordering and opacity are absent capabilities.
- **G-01 / C-01.** The map legend disagrees with the event markers on two of five
  colours. Root cause is an **application defect** (`MapView.jsx:974`), handed off below.

---

## 7. Prototype workflows — **COMPLETE for the happy path**

24 frames · **62 hotspots** · 3 cross-page links · **0 unresolved**, verified by
`scripts/check-prototype-graph.mjs`. Every hotspot targets a frame that exists.

**Known limitation (P-01):** 28 hotspots converge on one frame (event selection), and
**no prototype path reaches a failure state**. A reviewer cannot click to the error or
empty screens. The unhappy path is designed but not wired.

---

## 8. Responsive — **PARTIALLY COMPLETE**

**Covered:** 1440×900, 1024×768, 390×844, plus phone-specific layouts for map, events
and investigation. Real reflow, not scaling: the shell swaps to a phone branch below
480, the rail becomes a bottom bar, panels become sheets with `max-height: 72dvh`.

**Not covered:** **1366×768** and **430×932**, both explicitly requested. They are
PROPOSED additions.

**UNVERIFIED:** no breakpoint has been observed in a running browser. All responsive
claims are derived from CSS and rendered from design source. Marked unverified
throughout rather than presented as tested.

---

## 9. Accessibility findings — **MEASURED, with real gaps**

**Fixed this phase:**

- Severity colour `sevUnassessed` `#54697C` → `#6A8199` (3.25:1 → 4.59:1).
- Boundary colour `lineStrong` `#24405A` → `#416B90` (1.72:1 → 3.29:1, clearing SC 1.4.11).
- Light-theme border `#7C93AA` → `#758CA3` (2.98:1 → 3.27:1).

**Open:**

- **A-04 (High).** Focus states exist in the component library but appear on **no
  screen frame**. No screen shows keyboard focus over the map — the highest-risk surface.
- **A-05.** No reduced-motion variant, though the app animates pulses and a spinner.
- **Preserved correctly:** colour is never the only cue for severity. Every band is
  spelled out beside its mark; single-source events use a hollow ring.

**BLOCKED:** no automated axe run. `@axe-core/playwright` is installed, but no browser
engine is available (see item 12).

---

## 10. Remaining issues

| ID | Issue | Severity | Owner |
| --- | --- | --- | --- |
| C-01 / G-01 | Map legend hardcodes 2 wrong severity colours | **High** | Development (handoff) |
| A-04 | Focus states absent from all screen frames | **High** | Design — next phase |
| A-01 | Recreation never compared to a running app | **High** | **BLOCKED** — environment |
| P-01 | No failure-state prototype path | Medium | Design |
| V-01 | Charts have no shared contract | Medium | Design |
| D-04 / D-05 | Token corrections not yet in the app | Medium | Development (handoff) |
| A-05 | No reduced-motion variant | Medium | Design |
| R-01 | 1366 and 430 not covered | Low | Design |
| A-02 | Two chrome kits in the build | Low | Tooling |
| A-06 | Archive pages look current | Low | Design |

---

## 11. Handoff requirements

1. **`MapView.jsx:974`** — replace the hardcoded `#ff5d7a #ff9f43 #ffd166 #36b8ff #7d93a8`
   with the token values `#FF5D73 #FF9F45 #F5D06B #4CC9F0 #7C8FA3`. **This is the
   single highest-value fix in the programme** and it is one line.
2. **`sevUnassessed`** → `#6A8199` in `theme.js`, `tokens.css`, `palette.jsx`.
3. **`lineStrong`** → `#416B90`; add `lineSoft` `#2E5170` for decorative rules only.
4. **`lineStrong` is now a semantic boundary colour.** Any border that is the sole
   boundary of an interactive control must use it, not `line`.
5. **Severity is ordinal, not continuous** — no gradients, no interpolation between bands.
6. **Figma variables** are documented but not yet native; creating them is a manual step
   in the file.
7. **Re-run `npm test` in `docs/design/`** after any token change — 5 gates now enforce
   contrast, overflow, page coverage, prototype integrity and text layout.

---

## 12. Confirmation: no application code modified

**Confirmed.** `git status` shows every changed file under `docs/design/`. No file in
`frontend/`, `backend/`, `services/`, `ai/`, or any configuration was modified. The two
application defects found (`MapView.jsx:974` legend palette, token drift) were
**documented and handed off, not fixed** — fixing them would have exceeded scope.

**Two caveats that must not be buried:**

1. **The Figma file was never opened.** The connector exposes 24 tools, all read-only;
   there is no endpoint that reads or writes node structure. This file's contents are
   established as **source and build output**. Whether the Figma file matches is settled
   only when **you** run the plugin. Nothing here should be read as Figma verification.
2. **The running application was never observed — A-01 remains open.** Playwright is
   installed with its binaries, but no browser engine is available in this environment:
   - `npx playwright install chromium` → `ECONNRESET` from `cdn.playwright.dev`
   - `apt-get install libnss3` → packages unreachable (Debian mirrors blocked)
   - Bundled Lambda Chromium → cannot load, `libnss3`/`libnspr4` absent
   - Electron download → blocked

   So the fidelity verdict rests on source comparison, not visual comparison. On a
   machine with a browser, `npx playwright install chromium && npm run test:e2e` would
   close it. **That is the one thing I could not do, and I am not going to describe it
   as done.**

---

## Verification

```
$ cd docs/design && npm test

colour pairs checked: 65
OK — every shipped pair clears its threshold

frames checked: 19
OK — no frame clips its content

page coverage: 24/24 expected pages present, 0 duplicates
24 paint styles, 11 text styles, 49 variants in 10 component sets, 21,861 frame layers
errors: none

frames: 24 | hotspots: 62 | cross-page: 3 | unresolved: 0
text nodes: 2,185 | problems: 0
```

Five gates. All green. Every number above is reproducible from this repository.
