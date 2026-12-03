# FIGMA BUILD — delivery report

**Date:** 2026-11-30 · **Branch:** `arena/8a7ae3d4-global-event-intelligence`
**Scope:** `docs/design/` only. `git status` confirms **0 files changed outside it**.
**Figma file:** `tmnFkmakdm4lkVvbLguWpb` — still one empty page. **Not imported.**

---

## 0. Read this before anything else

Your connected Figma app exposes 24 tools. All are read-only (`get_file`,
`get_styles`, `post_comment`, webhooks). Figma's REST API has no endpoint that
creates nodes, so **no agent in this session can put anything into that file.**

I did not write "verified in Figma" anywhere, because it would be false.

What I did instead: audited the code, built 22 pages of native layers,
built the importer, and proved the importer works by running it headlessly.
Everything below is either source-verified or simulator-verified, and every
claim says which.

---

## 1. The audit (`FIGMA-SCREEN-INVENTORY.md`)

| Metric | Result |
| --- | --- |
| Screens inspected | **15** |
| IMPLEMENTED | **12** |
| PARTIALLY IMPLEMENTED | **3** (Overview, weather brief, overlays) |
| BROKEN | **0** |
| Planned / absent areas | **13** |
| Reusable components | **34** (18 primitives, 8 shell, 8 map) |
| Workflows documented | **11, all functional** |
| Files inspected | 34 frontend files + the 66-endpoint route table |

The app turns out to have **no URL routing** — navigation is a reducer over a
page key (`workspaceNav.js`). That changed several design assumptions, so the
inventory leads with it.

Real defects found (all logged, none fixed — audit only):

| ID | Severity | Defect |
| --- | --- | --- |
| H1 | High | No deep links, no browser back; reload always returns to the map |
| H2 | High | Overview is an orphan: no rail entry, reachable only from Historical's back button |
| H3 | High | That back button says "Back to world map" but navigates to Overview |
| M2 | Medium | Historical uses its own `historical-*` CSS, not the `ws-panel` system |
| — | High | **New in QA:** `MapView.jsx:974` hardcodes severity hexes for the map legend instead of calling `severityColour()`, so the legend and the badges beside it disagree |

That last one is worth a sentence: the app has a canonical palette in
`palette.jsx`, mirrored by `tokens.css` and guarded by a drift test — and the
map legend bypasses it with six literals. The recreation draws the legend as the
app draws it, and flags the divergence rather than silently correcting it.
**The fix belongs in a small app PR, not in Figma.**

---

## 2. Pages generated (19, all native and editable)

| # | Page | Frames | Layers |
| --- | --- | --- | --- |
| 1 | **00 Project Overview** | 1 | 92 |
| 2 | **01 Design System** | 1 board + 10 component sets | 149 |
| 3 | **02 Current Application Desktop** | **15** | 3,883 |
| 4 | **02 States in situ** | 4 | 745 |
| 5 | 02 GEOINT States (earlier exploration) | 9 | 7,242 |
| 6 | **03 Current Application Responsive** | 5 | 1,277 |
| 7 | **04 Current Application Components** | 19 | 737 |
| 8–10 | **05 / 06 / 07 Future Design** | 0 — deliberately empty | 16 each |
| 11 | 07 Responsive Designs (earlier) | 5 | 1,473 |
| 12 | 08 Interactive Prototypes | 11 flow cards | 207 |
| 13 | 09 Implementation Specs | 1 | 295 |
| 14–17 | 09 Archive | 4 | superseded mockups |

**Totals:** 24 paint styles · 11 text styles · 49 variants in 10 component sets ·
**17,742 layers** · `code.js` 5.0 MB.

The 15 desktop frames are the 12 implemented screens plus the two partial ones
(Overview labelled "orphan", fullscreen map) plus auth. Each carries a caption
with its source file and audit status.

---

## 3. Component library

49 variants across 10 sets, all bound to the design-system styles by name, so
editing `Severity/Critical` updates every screen.

Button (4) · Badge/Severity (6) · Badge/State (4) · Chip/Filter (3) ·
Segmented · Field/Input (3) · Panel · Stat/Metric (4) · Meter/Bar list ·
Table · Empty · Error · Loading · Fact row · Explain · Header · Rail ·
Live status · Command palette · Map toolbar · Event row · Marker/Cluster.

Where a variant axis is a Figma modelling choice rather than a React prop
(the app uses CSS classes and `aria-pressed`), the card marks it with **◆** and
says so. I did not invent component APIs the app does not have.

---

## 4. Prototypes

**62 hotspots, 0 unresolved, 0 duplicate frame names.**

Ten new hotspots sit on the *faithful* frames, so the flows now target the
recreated screens rather than last week's artwork:

sign in → map · select marker → event selected · open investigation ·
fullscreen in/out · rail → countries · investigation → entities ·
events row → investigation · country → event · alerts → reports.

All are real `ON_CLICK → NAVIGATE` reactions with a 250 ms dissolve, created by
the importer after every page exists, so cross-page targets resolve by name.

---

## 5. Responsive

Recreated from the actual media queries, not scaled down.

| | Tablet 1024×768 | Phone 390×844 |
| --- | --- | --- |
| Rail | 68px strip | off-canvas 232px drawer |
| Panel | overlays the canvas | bottom sheet, 72dvh, 16px top radius |
| Map | full-width canvas | ~400px of 844 (58dvh rule) |
| Header | compact | drops to burger + live + alerts + avatar |
| Event rows | — | two columns, three scores wrapping beneath |

**Labelled honestly:** the app has **no tablet layout**. 860–1180px is desktop
with an overlay panel, so the tablet frame is a synthesis of that band and says
so on the frame.

---

## 6. Test results

`npm test` in `docs/design` — three gates:

| Gate | Result |
| --- | --- |
| `simulate-figma-plugin.mjs` — runs `code.js` against a mock Figma API | **PASS.** 22 pages, **22/22 expected present, 0 duplicates**, 17,742 layers, 24 paint + 11 text styles, 10 component sets (49 variants), **0 errors** |
| `check-prototype-graph.mjs` | **PASS.** 24 frames, 62 hotspots, 3 cross-page links, **0 unresolved** |
| `check-layout.mjs` — real font metrics vs clipping frame | **PASS.** **2,185 text nodes, 0 problems** |

I extended the simulator this round: it now asserts page coverage and duplicate
titles (a duplicate title silently makes a page unreachable — that bit me, twice).

**Not tested, and cannot be from here:** how it looks inside Figma. Font
substitution, style binding and prototype playback are only confirmable after
import.

---

## 7. QA review (`FIGMA-QA-REVIEW.md`)

Two separate verdicts, as asked.

**A — Current application fidelity: NOT APPROVED.**
Structurally complete and honest, but two blockers:

1. **Nothing was ever compared against a rendered app.** No dev server was
   started; pixel parity is unproven. This is the single largest caveat in the
   whole deliverable.
2. State frames — now partly fixed (4 added), still missing per-screen coverage.

**B — Future design quality: NOT ASSESSABLE.**
Pages 05–07 are deliberately empty. That is the correct state given your own
gate ("the recreation must be approved before future-design work begins") — and
the recreation is not approved.

**Overall: do not approve yet.** The blockers are about evidence, not craft.

Seven visual defects were found *and fixed* during the review (mobile action
bar overlap, phone header overflow, tablet dock collision, component-card
overlaps, field overflow, rail specimen overflow, toolbar width). They are
listed as fixes, not reported as clean.

---

## 8. Files changed

**100 files, all under `docs/design/`.**

Created: `FIGMA-SCREEN-INVENTORY.md` · `FIGMA-QA-REVIEW.md` ·
`FIGMA-BUILD-REPORT.md` (this file) · `src/appShell.js` ·
`src/screens/currentApp.js` · `src/screens/appPages.js` ·
`src/screens/components.js` · `src/screens/specs.js`.

Modified: `build.js` (19-page manifest, reordered to the brief's numbering) ·
`figma-plugin/code.template.js` (page naming, cross-page resolution) ·
`scripts/{simulate-figma-plugin,check-prototype-graph,check-layout}.mjs` ·
`README.md` · `DESIGN-SYSTEM.md` · `figma-plugin/README.md`.

Regenerated: `svg/` · `json/` · `preview/` · `figma-plugin/code.js`.

**No commits, no PRs, as instructed** — though the work sits uncommitted on the
branch. Say the word if you want it committed.

---

## 9. Exact import steps

```bash
cd docs/design
node build.js        # already built — code.js is 5.0 MB, 22 pages
npm test             # optional: all three gates should print OK
```

1. Open `https://www.figma.com/file/tmnFkmakdm4lkVvbLguWpb/global_event_intelligence`
2. **Plugins → Development → Import plugin from manifest…**
3. Choose `docs/design/figma-plugin/manifest.json`
4. **Plugins → Development → GEI Design Import**
5. Wait ~1–2 min (15k layers). Pages appear in order, 00 → 09.
6. **Delete the old "Page 1"** — the plugin is idempotent for styles and
   components but *creates* pages, so a second run duplicates frames.

Then check, in this order: fonts (Inter + IBM Plex Mono should be the only two
families), `Severity/Critical` bound to the badges, and Presentation mode from
page 08 for the flows.

---

## 10. Outstanding work

| # | Severity | Item | Who |
| --- | --- | --- | --- |
| 1 | **Critical** | Start the app, capture all screens, diff against the frames | design + a running app |
| 2 | **Critical** | Run the plugin and inspect the result | **you** |
| 3 | High | Per-screen loading/empty/error frames (4 exist, 15 screens) | design |
| 4 | High | Replace the map legend's hardcoded severity hexes with `severityColour()` | **app PR, separate** |
| 5 | Medium | Frames for weather brief and country detail as standalone screens | design |
| 6 | Medium | Rail-expanded, drawer-open, palette-over-map composites | design |
| 7 | Medium | 360px phone width, or state 390 as the tested width | design |
| 8 | Low | Renumber legacy page ids into the 00–09 scheme | design |

Items 3–8 are ordinary refinement. Items 1 and 2 are the ones that decide
whether this is a faithful recreation or a well-informed guess. Right now it is
the second, and the file says so on its own first page.
