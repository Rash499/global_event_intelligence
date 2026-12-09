# FIGMA_IMPLEMENTATION_STATUS.md

**What exists in the Figma file, what was changed, what is missing, and what is blocked.**

> **The single most important statement in this document: the Figma file has never been
> opened. No page, frame, component or variable has been verified inside Figma.**
>
> The connector exposes read-only tools only — there is no endpoint that creates a page, frame
> or variable, and none that returns node structure. `get_file` on `tmnFkmakdm4lkVvbLguWpb`
> returns a single empty page. Import is performed by the user running the plugin from
> `docs/design/figma-plugin/`.
>
> Everything below is verified against the **generated plugin** and its build output. That is a
> real, reproducible check — 25 pages execute clean against a mock Figma API — but it is **not**
> Figma verification, and this document does not claim it is.

---

## 1. Figma file

| Item | Value |
| --- | --- |
| File | Global Event Intelligence — `tmnFkmakdm4lkVvbLguWpb` |
| Access available to this agent | read-only connector; file reported as one empty page |
| Import mechanism | `docs/design/figma-plugin/` manifest + `code.js`, run by the user in Figma |
| Last import | **unknown to this agent.** Only the user can confirm it. |

Because access is read-only, "pages created or updated" below means *pages added to the
generator*, not pages confirmed present in the Figma document.

---

## 2. Page organisation — 25 pages

Verified by `design-stats.json` (written by the build) and `check-docs.mjs`.

| # | Page | Purpose | Status |
| --- | --- | --- | --- |
| 00b | Application Shell & Navigation | anatomy, 4 widths, 5 nav states, 17-route inventory, Analyse tabs, IA tree | **updated this pass** |
| 00 | Project Overview | index, coverage, what this file is not | present |
| 01 | Design System | paint/text styles, 10 component sets | present |
| 01b | Foundations | primitives → semantic tokens, spacing, radii, themes, grids | present |
| 01c | Focus & Motion | focus on 4 surfaces + over the map, 6 reduced-motion equivalents | present |
| 02b | GEOINT Severity System | 6 bands, one token across 5 surfaces, greyscale proof, drift table | present |
| 02 | Current Application Desktop | 13 screens at 1512×982 | **stale** — see §4 |
| 02-states | Current Application States | loading/empty/error in situ | present |
| 02-geoint-states | GEOINT States | 9 map states | present |
| 03 | Current Application Responsive | breakpoint behaviour | present |
| 04 | Current Application Components | 34 specimens | present |
| 05-future-modules | Proposed Modules | badged PROPOSED | present |
| 05/06/07-future-* | placeholders | intentionally empty per approval gate | present |
| 06 | Operate & Alerts — States | 5 workspaces × (default + 3 states) | **added earlier** |
| 07b | Viewport Matrix | 8 sizes | present |
| 07 | Responsive Designs | earlier exploration | present |
| 08 | Interactive Prototypes | 24 frames, 62 hotspots | present |
| 09 | Implementation Specs | grid, spacing, semantics, states, type | present |
| 09-archive-* × 4 | historical | superseded, marked historical | present |

**Totals:** 25 pages · 22,410 layers · 24 paint styles · 11 text styles · 49 variants in 10
component sets.

---

## 3. What was designed this pass

### 00b — Application Shell & Navigation (rewritten)

The page previously asserted that the app had **no analytics route** and that a `dashboard`
section was documented but unimplemented. The first was false; the second is now only half
true (the comment remains, the route is `analytics`).

Changes:
- Route inventory replaced with the real **17 routes**, transcribed from the `App.jsx` render switch.
- `analytics`, `situations`, `cases` added; `overview` reclassified from "not a rail item" to a Monitor rail item.
- New §7 documenting the **Analyse tab strip** and why it exists (the 12-section cap).
- §5 discrepancies rewritten to the five that are actually true, including the cap itself and `weather-detail`'s missing hash.
- Corrected the shell claim "no browser history" → the `#/…` hash router is described.
- Corrected "ten sections" → twelve.

### 06 — Operate & Alerts States (added earlier this session)
Five workspaces plus Alerts, each with default at scale and loading/empty/error as 1:1 crops.
States are composed from the same `workspace.js` helpers the GEOINT gallery uses, so an error
state looks the same everywhere.

---

## 3b. Analyse screens page (added)

`08b-analyse-screens` now draws the three routes that had no faithful frame:
**Analytics Overview**, **Situations** and **Cases**, each at 1512×982 alongside the
navigation note explaining why the last two have no rail entry (the 12-section guard test)
and the three options in open decision D-1.

This raises route coverage from 13 of 17 to **16 of 17**. The weather brief remains the only
route with no frame.

---

## 4. Differences between Figma and the current application

These are the honest gaps between the design file and the product on `origin/master`.

| Design file | Application | Gap |
| --- | --- | --- |
| `02-current-desktop` has 13 screens; `08b` adds 3 | 17 routes | **1 missing:** `weather-detail`. `overview` is drawn but was classified differently (now a Monitor rail item). |
| Route inventory (before this pass) | 17 routes | Now corrected on `00b`, but `02` still lacks the screens |
| Analyse tab strip not drawn | Present on all four Analyse pages | Drawn on `00b` §7 only, not in situ |
| Situations / Cases flows absent | Full CRUD implemented | **Largest coverage gap** |
| Alerts drawn as list + rules | Matches | — |
| Severity page thresholds | Corrected to the backend classifier | Numeric ramps still exist in the app (`MapView`, `useWeatherPoints`, `country.css`) — drift documented, not fixed |
| `sevUnassessed` design value `#6A8199` | Ships `#54697C` | Token drift; design source is the correct one |

### Screens not yet covered at all

1. **Weather brief** (`weather-detail`) — no frame.
2. **Auth** — drawn on an archive page only; not part of the current set at full fidelity.

Coverage: **16 of 17 routes** have a faithful screen frame.

---

## 5. Outstanding design work

| # | Task | Priority | Blocked by |
| --- | --- | --- | --- |
| 1 | Draw the Weather brief as a faithful screen | **P1** | nothing |
| 2 | Analyse tab strip in situ on the four Analyse pages (currently drawn on `00b` §7 and inside the Analytics frame) | P2 | nothing |
| 3 | Extend component sets: IconButton, Select, Checkbox/Toggle, Table/Row, Pagination, Chart, Map control, Drawer, Modal, Tooltip, Toast, Skeleton | P2 | nothing |
| 4 | Per-module responsive frames for the 8 "Partial" modules | P2 | nothing |
| 5 | Breadcrumb trail frame (N-1) | P2 | D-1 reserved; trail itself is independent |
| 6 | States for Analyse modules (mirroring `06`) | P2 | 1 |
| 7 | Native `figma.variables` collection instead of documented three-tier model | P3 | plugin API availability unverified |
| 8 | Prototype: add the failure path (currently 1 inbound link) | P3 | nothing |

---

## 6. Blocked work

| Item | Blocked by | Who can unblock |
| --- | --- | --- |
| **Any verification that the file contains these 25 pages** | Read-only connector | User runs the plugin |
| Creating pages/components directly via API | No write endpoint | Nobody; import is the only path |
| Visual comparison of design vs running app (A-01) | No browser in this environment (Playwright CDN blocked, no system Chromium) | User's local machine |
| axe / screen-reader / keyboard verification | Same | User's local machine |

**This document will not upgrade "unverified" to "verified" until the user confirms an import
and the pages are seen.**

---

## 7. How to verify this file yourself

```
cd docs/design
npm install
npm run build        # regenerates svg/, json/, png/, figma-plugin/code.js
npm test             # contrast · overflow · plugin simulation · prototype · layout
```

Expected: `25/25 expected pages present, 0 duplicates`, `errors: none`, `unresolved links: 0`,
`problems: 0`, and a contrast run with no failures.

Then import `figma-plugin/manifest.json` in Figma (Plugins → Development → Import plugin from
manifest) and run it against the empty file. That step is the only one that turns this status
document's "generated" into "present".
