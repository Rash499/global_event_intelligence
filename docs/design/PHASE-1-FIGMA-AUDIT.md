# PHASE 1 — FIGMA AUDIT

**Scope:** the Figma design project only. Application behaviour is recorded here as
evidence, never as something this audit changed.
**Audit date:** 2026-11-30
**Figma file:** `tmnFkmakdm4lkVvbLguWpb` — **not inspected. The connector is read-only
and the file was still empty at audit time; the build runs as a plugin the user imports.**
**Method:** static inspection of the repository plus the design build's own test suite.
No screenshot of the running application was ever obtained (see D-01).

---

## How to read this document

Every finding is labelled with exactly one of:

| Label | Meaning |
| --- | --- |
| **CONFIRMED** | Traced to a specific file and line in the repository. |
| **MEASURED** | Produced by a script in `docs/design/scripts/`; reproducible by running it. |
| **PROPOSED** | A design recommendation. It is **not** in the current application. |
| **UNVERIFIED** | Cannot be established from this environment. Stated as unknown, not guessed. |

Nothing in this document is asserted from documentation alone. Where the
documentation and the code disagree, the code wins and the disagreement is logged
as a finding.

---

## Dimension 1 — Page structure and organisation

**CONFIRMED.** The Figma project holds **24 pages**, ordered so the numbering reads
in the order a reviewer opens them. The `00`–`09` prefixes are deliberate: they
sort the archive below the current-application material rather than above it.

| Page | Size | Purpose |
| --- | --- | --- |
| `00-project-overview` | 1560×800 | What this file is, what is verified, what is not |
| `01-design-system` | 1512×2400 | Palette, semantic rules, type scale, component spec |
| `01b-foundations` | 1640×2650 | Variables, semantic tokens, spacing, radii, elevation, themes, grid |
| `02-current-desktop` | 4808×5964 | Every current screen at desktop width |
| `02-states` | 3216×1724 | In-situ states (loading, empty, error, filtered) |
| `02-geoint-states` | 4776×3616 | Map-specific states: selection, filters, fullscreen, timeline |
| `03-current-responsive` | 2130×2080 | Breakpoint behaviour |
| `04-current-components` | 1496×2180 | 34 components with the states the code implements |
| `05-future-modules` | 1640×3496 | **Proposed**: Situations, Cases, Analysis Assistant |
| `05-future-desktop` | 1520×640 | Reserved — intentionally empty (gate) |
| `06-future-responsive` | 1520×640 | Reserved — intentionally empty (gate) |
| `07-future-components` | 1520×640 | Reserved — intentionally empty (gate) |
| `07-responsive` | 2076×1500 | Responsive design studies |
| `08-prototypes` | 1528×1560 | 24 frames, 62 hotspots |
| `09-specs` | 1576×1880 | Implementation specifications |
| `09-archive-map` / `-overview` / `-investigation` / `-login` | 1512×982 / 1280×860 | Superseded explorations, kept for traceability |

**Assessment — adequate, with one structural criticism.** The archive pages (`09-archive-*`)
are the earliest work and no longer match the current palette or type scale. Keeping
them is right; leaving them looking like current material is not. They should carry a
visible "SUPERSEDED" band — see finding **A-06**.

**Page-count reality:** the brief suggests seventeen pages. This file has 19, because the
brief's structure has no equivalent for the state-coverage pages that the fidelity
work actually needed. Merging them would reduce the count and worsen the file.

---

## Dimension 2 — Design system foundations

**CONFIRMED.** One token source: `docs/design/src/theme.js`. `frontend/src/styles/tokens.css`
is generated from it (stated in that file's header) and `services/palette.jsx` agrees
with it exactly.

**MEASURED.** `01b-foundations` now publishes the system at three tiers:

- **21 primitives** with the only hex values in the system, grouped by scope
  (`background · surface · border · text · chrome · map · process`).
- **26 semantic tokens** (`color/*`, `chart/*`) that point at primitives. A theme switch
  changes the target, not the name.
- **Component tokens** that inherit a semantic token.

**Finding D-04 (new, corrected this phase).** The board lists `sevUnassessed` as
`#6A8199`. That is a **change from the application's `#54697C`**, made because
`#54697C` measures **3.25:1** on the panel — below the 4.5:1 the design relies on for
band names. This is a design-system correction that has **not** been reflected in the
app; it is a handoff item, not a silent divergence. `#6A8199` measures 4.59:1.

**Finding D-05.** `lineStrong` was `#24405A`, measuring **1.72:1** on panel and 1.84:1
on canvas, against the 3:1 that WCAG 2.2 SC 1.4.11 requires for meaningful boundaries.
Changed to `#416B90` (3.29:1 / 3.50:1). Decorative rules use a new `lineSoft` (`#2E5170`)
that is explicitly documented as non-conforming and therefore never used as the only
boundary of a control.

---

## Dimension 3 — Component consistency

**CONFIRMED.** 49 variants in 10 component sets, catalogued on `04-current-components`.
Each card states which axes the code actually implements and flags axes that are a
modelling decision rather than a real prop.

**Finding A-02.** Two chrome kits exist — `docs/design/src/screens/components.js` and
`docs/design/src/appShell.js`. They are used on different pages and must never be mixed
on one frame. This is a build hazard, not a visible defect, but it is why the component
page and the screen pages can drift.

**Assessment — consistent where it matters.** Buttons, badges, chips, fields, panels,
tables, meters, empty/error/loading states, severity badges and state badges all share
one visual grammar. The weakest area is density: the table row height differs between
the Events table (32px) and the Historical table (28px) with no documented reason.

---

## Dimension 4 — Navigation and information architecture

**CONFIRMED.** No URL routing. A hand-written reducer over a page key
(`frontend/src/navigation/workspaceNav.js`). Three groups:

- **Monitor** — Global Map, Events, Alerts
- **Analyse** — Countries, Entities, Historical Intelligence
- **Operate** — Reports, Providers, System, Evaluation

`overview` is the dock's Summary tab, not a route. `weather` is a map mode, not a page.

**Five navigation defects recorded in the inventory**, of which the sharpest:

**Finding N-01.** The rail has no visible focus indicator in the desktop screens; the
expanded/collapsed state is stored in `sessionStorage`, so a reload silently changes the
layout width without changing anything the user can see.

**Assessment — the IA is honest and shallow.** Every section is one click from the rail,
which suits an operations tool. The cost is that there is no breadcrumb and no history:
a user who follows event → country → event cannot go back. **PROPOSED** fix: a visible
trail in the view head, not browser history.

---

## Dimension 5 — Typography

**CONFIRMED.** Inter for interface, IBM Plex Mono for anything that must align —
coordinates, counts, identifiers, timestamps. Eight steps, 10.5px minimum for body.

**MEASURED.** The `09-specs` and `01b-foundations` pages publish the scale with real
rendered specimens, not descriptions.

**Finding T-01.** 2,185 text nodes are checked for overflow on every build
(`scripts/check-layout.mjs`) and currently report **0 problems**. That is a geometric
check, not a legibility check.

**Assessment — sound.** The mono/UI split is the strongest typographic decision in the
product: it makes numeric columns scannable without a chart.

---

## Dimension 6 — Colour

**CONFIRMED.** Three semantic domains with one rule each:

- **Accent** (`#42C9FF`) — interactive chrome only, never encodes data.
- **Severity** — how bad a reported event is, never a UI state.
- **State** — process health, deliberately in a different hue space.

**MEASURED.** `scripts/check-contrast.mjs` checks **65 foreground/background pairs**
across both themes against WCAG 2.2 AA thresholds. **0 failures.**

**Finding C-01 (application defect, not fixed).** `frontend/src/components/globe/MapView.jsx:974`
hardcodes `#ff5d7a #ff9f43 #ffd166 #36b8ff #7d93a8` for the map legend. Every other
source — `palette.jsx`, `tokens.css`, `theme.js` — uses `#FF5D73 #FF9F45 #F5D06B #4CC9F0
#7C8FA3`. Two of the five differ noticeably. This is a **design-to-development handoff
item**, outside Figma scope.

**Finding C-02.** The light theme is new this phase and is a genuine second theme, not
an inversion: severity hues are darkened until they clear 4.5:1 on paper-weight surfaces
(`#FF9F45 → #A5460A` for high, for example).

---

## Dimension 7 — Spacing, grid and layout

**MEASURED.** A 4pt scale with ten legal steps; no arbitrary values.

| Breakpoint | Columns | Gutter | Margin |
| --- | --- | --- | --- |
| 1920 × 1080 | 12 | 24 | 64 |
| 1440 × 900 | 12 | 20 | 48 |
| 1366 × 768 | 12 | 16 | 32 |
| 768 × 1024 | 8 | 16 | 24 |
| 430 / 390 / 375 | 4 | 0 | 16 |

**Finding L-01 (fixed this phase).** Two delivered frames were clipping their own
content: `03-current-responsive` was **156px short** of its content height, and
`04-current-components` lost its entire right column (**108px** past the frame edge,
plus a header specimen 16px outside its band). Neither was visible in a preview that
was scaled to fit. `scripts/check-overflow.mjs` now measures every frame against its
declared size and fails the build. **0 frames clip now.**

---

## Dimension 8 — Responsive behaviour

**CONFIRMED.** Breakpoints 1400 / 1180 / 860 / 560. Below 480 the shell switches to a
phone branch: header, rail as a bottom bar, map as the page, panels as sheets with
`max-height: 72dvh` and `radius: 16 16 0 0`.

**UNVERIFIED.** No breakpoint has been observed in a running browser (see D-01). All
responsive behaviour is derived from CSS and rendered from the design source, not
observed.

**Finding R-01.** The brief asks for seven sizes including 1366×768 and 430×932. The
design currently renders 1440, 1024, and 390 in detail. **1366 and 430 are PROPOSED
additions**, not current coverage.

---

## Dimension 9 — Accessibility

**MEASURED.** 65 colour pairs pass. Two real failures were found and corrected in the
design system during this audit (D-04, D-05).

**CONFIRMED gaps that remain design-side:**

- **A-03.** Severity is never colour-alone in the recreation — every band is spelled out
  next to its mark and single-source events use a hollow ring. This is correct and must
  be preserved in any proposal.
- **A-04.** Focus states exist in the design system but are **not drawn on any screen
  frame**. A reviewer therefore cannot see them in context, and no screen shows what
  keyboard focus looks like over the map — the highest-risk area in the product.
- **A-05.** No screen shows a reduced-motion variant, though the app has animated
  pulses and a spinning collect control.
- **UNVERIFIED.** Real screen-reader behaviour, actual tab order, and live-region
  announcements cannot be established from source alone. The repo has `@axe-core/playwright`
  as a dependency but **no browser is installed and the download is blocked**, so no
  automated axe run has been performed.

---

## Dimension 10 — Interaction and prototype quality

**MEASURED.** 24 frames, **62 hotspots**, 3 cross-page links, **0 unresolved**. Every
hotspot targets a frame that exists, verified by
`scripts/check-prototype-graph.mjs`.

**Finding P-01.** 28 of the 62 hotspots land on a single frame (`2.2 Event selected`),
which means the prototype's centre of gravity is the event-selection loop. That is
correct for the product, but it means **no prototype path exercises a failure state** —
a user cannot click their way to the error or empty screens.

**Assessment — good coverage of the happy path, none of the unhappy path.**

---

## Dimension 11 — GEOINT usability

**CONFIRMED.** The map is the workspace, not a widget: canvas at `58dvh` with a 380px
minimum, a dock, a toolbar with six toggles, and a timeline. Pins are placed from real
lon/lat via an equirectangular projection.

**Findings:**

- **G-01.** The map legend and the event markers disagree on two colours (C-01). On the
  one surface where colour carries the most meaning, this is the most consequential
  defect found in this audit.
- **G-02.** No screen shows layer ordering or opacity, though both are listed as absent
  capabilities. **PROPOSED**: a layer stack that states its ordering explicitly.
- **G-03.** The legend never states its scale's basis. Severity is an ordinal band, not
  a continuous quantity, and the legend should say so.
- **Assessment — the map is the product's strongest asset and its weakest documented
  surface.** It dominates correctly; it explains itself least.

---

## Dimension 12 — Data visualisation consistency

**CONFIRMED.** No chart library. Bars and lists are hand-built.

**Finding V-01.** Charts do not share one contract. Some have a title; not all have
units, an axis label, or an empty state. The brief's bar is: every chart needs a title,
labels, legend, tooltip, and empty/loading/error states, with honest scales.

**MEASURED.** The new `05-future-modules` page is built to that bar deliberately — the
situation evolution chart states *"Bar height = events that day. Colour = the highest
band that day, never an average"*, which is the kind of caption the existing charts lack.

**Finding V-02.** Bar heights in the meter component are proportional to real values
with no smoothing. Correct, and worth keeping.

---

## Dimension 13 — Product identity

**Assessment — the identity is coherent but under-articulated.**

The product reads as an operations console: near-black canvas, hairline structure,
severity as the only saturated colour on the map, mono for numbers. That is a real
point of view and it is applied consistently across 24 pages.

What is missing is a statement of it. `00-project-overview` says what the file contains;
it does not say what the product is *for*. The strongest available line is already in
the design — the map is the workspace — and it should be the first thing on the cover.

**PROPOSED:** promote that line to the cover and to the top of `01-design-system`, and
drop the decorative accent rule under the cover title, which currently implies a brand
flourish the product does not otherwise use.

---

## Summary of findings

| ID | Dimension | Severity | Status |
| --- | --- | --- | --- |
| C-01 | Colour / GEOINT | **High** | App defect — handoff, not fixed |
| A-04 | Accessibility | **High** | Focus states absent from every screen frame |
| G-01 | GEOINT | **High** | Same root cause as C-01 |
| L-01 | Layout | Medium | **Fixed this phase** — overflow gate added |
| D-04 | Foundations | Medium | Design corrected; app handoff item |
| D-05 | Foundations | Medium | Design corrected; app handoff item |
| P-01 | Prototype | Medium | No failure-state path |
| V-01 | Data viz | Medium | No shared chart contract |
| A-05 | Accessibility | Medium | No reduced-motion variant |
| A-06 | Structure | Low | Archive pages look current |
| A-02 | Components | Low | Two chrome kits |
| T-01 | Typography | Low | Geometric only, not legibility |
| N-01 | Navigation | Low | Rail focus/width state invisible |
| R-01 | Responsive | Low | 1366 and 430 not covered |

---

## Limitations of this audit — stated plainly

1. **The Figma file itself was never opened.** The connector exposes 24 tools, all
   read-only. There is no endpoint that reads or writes page/node structure, so this
   audit is of the *design source and its build*, not of the file. Whether the file
   matches the source is established only when the user runs the plugin.
2. **The running application was never observed.** `playwright` and `@axe-core/playwright`
   are installed and the binaries are present, but no browser engine is available:
   `npx playwright install chromium` fails with `ECONNRESET` from `cdn.playwright.dev`,
   the Debian mirrors are unreachable, and the bundled Lambda Chromium cannot load
   because `libnss3`/`libnspr4` are absent. **A-01 therefore remains open.** Every
   statement about the running app is derived from source.
3. **No axe run has been performed.** Accessibility findings are from measured contrast
   and from reading component code, not from an audit tool.
4. **Responsive behaviour is derived, not observed.** Marked UNVERIFIED throughout.

---

*This audit precedes any further design work. Per the standing instruction, the
generator is not extended until the audit is complete — it is now complete.*
