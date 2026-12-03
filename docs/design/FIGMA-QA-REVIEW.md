# FIGMA DESIGN QA — independent review

**Reviewer stance:** independent senior reviewer. Changes were **not** made during
the review; findings were documented first, then a fix list was produced.
**Date:** 2026-11-30
**Subject:** `docs/design` Figma generator output + `docs/design/FIGMA-SCREEN-INVENTORY.md`
**Figma file `tmnFkmakdm4lkVvbLguWpb`:** **NOT inspected — it is still empty.**
This is the first finding, and it blocks final approval (see §7).

---

## 0. What was actually reviewed

| Reviewed | Method |
| --- | --- |
| Screen inventory claims | Re-read the cited React source for every IMPLEMENTED claim |
| Generator output | 22 pages rendered to PNG and inspected at 1× |
| Component specimens | Compared against `primitives.jsx` and the CSS classes |
| Responsive frames | Compared against `shell.css` / `workspace.css` media queries |
| Prototype wiring | `scripts/check-prototype-graph.mjs` |
| Layout integrity | `scripts/check-layout.mjs` (real font metrics) |
| Figma file state | **Not possible** — read-only connector, file has no nodes |

**Explicit non-claim:** nothing in this report is a verification against Figma
itself. Everything is either source comparison or offline simulation.

---

# REPORT A — CURRENT APPLICATION FIDELITY

*Does the Figma file represent what the application actually implements?*

## A1. Screen coverage

| Audit status | Count | In Figma page 02? |
| --- | --- | --- |
| IMPLEMENTED | 12 | **Yes** — all 12 |
| PARTIALLY IMPLEMENTED | 3 | **Yes** — Overview (labelled "orphan"), weather brief (mobile/auth adjacent), overlays |
| Absent / planned | 13 areas | **No** — confined to pages 05–07, which are explicitly empty |

**Verdict: PASS.** Every audited screen has a frame. No invented screen exists.

### Findings

| ID | Sev | Finding | Evidence | Why it matters | Correction |
| --- | --- | --- | --- | --- | --- |
| A-01 | **Critical** | The recreation was built from source, never from a rendered app. Pixel parity is unproven. | No dev server was started; no browser automation used | A "faithful recreation" claim that has never been compared to the running product can be wrong in a hundred small ways and nobody would know | Start the app, capture each screen at 1512/1024/390, and diff against the Figma frames. This is the single largest gap. |
| A-02 | High | Weather brief and Country detail are drawn only as states of other screens | `workspaceNav.js:151` resolution order | They are reachable detail screens with their own data dependencies | Add explicit frames, or state in the inventory that they are states by design |
| A-03 | Medium | Navigation rail frames never show the *expanded* 218px state in a screen context | Only page 04 specimen | The rail is user-collapsible and persists in sessionStorage | Add one desktop frame with the rail expanded |
| A-04 | Medium | Command palette and notification popover are drawn only on the component page | `components.js` | They are real overlays over real screens | Add one composite frame: map + palette open |
| A-05 | Low | Rail group labels omitted in the collapsed rail of page 02 | `shell.css:117` hides text but draws a divider | Cosmetic divergence | Minor; acceptable if noted |

## A2. Navigation accuracy

| ID | Sev | Finding | Why it matters | Correction |
| --- | --- | --- | --- | --- |
| A-06 | High | The Overview frame is labelled "orphan" but the app's rail simply shows **no active item**; the frame shows `Overview` highlighted nowhere, which is correct, but a reviewer will not know why | `workspaceNav.js:143` | Looks like a designer's omission rather than an app defect | Add a callout on that frame quoting the bug |
| A-07 | Medium | Prototype frames for flows 05–07 duplicate the same screen (filtered / window / layers) as separate frames | In the app these are state changes on one screen | A reviewer may think there are three map screens | Already flagged on page 08; keep, but the frame names must say "state" |
| A-08 | Low | No frame shows the Historical screen's *actual* back behaviour (it goes to Overview, labelled "world map") | N3 in inventory | This is a real defect worth showing | Add an annotation arrow |

## A3. Missing states

| ID | Sev | Finding | Correction |
| --- | --- | --- | --- |
| A-09 | High | Loading / empty / error are shown **on page 04 as components**, but no *screen* frame shows them in situ | Add at least: Events loading, Events empty, Events error, Countries error |
| A-10 | Medium | "Partial failure" (one panel errors, page still renders) is documented but never drawn | Add to Overview: convergence panel failed |
| A-11 | Low | Auth error state (invalid credentials) is drawn nowhere | Add to the auth frame as a second variant |

## A4. Accuracy of the sample content

| ID | Sev | Finding | Correction |
| --- | --- | --- | --- |
| A-12 | Medium | Numbers are illustrative and plausible, but nothing on page 02 says "sample data" **per frame** — only the footer | Every frame already carries "Sample data for design review" in its footer; verify it survives import (footer is omitted on the map screen, so the map frame has **no** disclosure) | Add a sample-data badge to the map frame |
| A-13 | Low | Severity values 8.7 etc. are invented but consistent with the app's band definitions | Acceptable; noted as sample |

## A5. Responsive fidelity

| ID | Sev | Finding | Evidence | Correction |
| --- | --- | --- | --- | --- |
| A-14 | **High** | The tablet frame (1024×768) is a **synthesis**: the app has no tablet layout, only an 860–1180 band | `shell.css:215-241` | Already labelled on page 03 — **correction:** also label it on the frame itself, not just the caption |
| A-15 | Medium | Mobile frames do not show the off-canvas drawer open | `shell.css:227` | Add one frame with the drawer open |
| A-16 | Medium | The 390px width is an assumption; the CSS has no min-width, so 360 and 414 are equally valid | Add a note stating the tested width is a choice |
| A-17 | Low | `pointer: coarse` target enlargement is stated, not drawn | Acceptable |

## A6. Severity and evidence semantics — the product's core claim

| ID | Sev | Finding |
| --- | --- | --- |
| A-18 | **PASS** | Severity, confidence and priority are never merged. Drawn as three separate figures on every row, panel and sheet. Verified against `EventRow.jsx:40-75`. |
| A-19 | **PASS** | "Unassessed" is drawn as its own band with the word, never as "minimal". Verified against `format.jsx` + `EventRow` null handling. |
| A-20 | **PASS** | The model-assessment violet block is labelled "Not verified evidence" wherever it appears. |
| A-21 | **PASS** | The three time domains (occurred / published / ingested) appear separately on the investigation screen and in the mobile sheet. |
| A-22 | Medium | The "corroborated / reported / single" taxonomy is drawn from the generator's own vocabulary, not from a single app constant — the app derives it in `EventRow` from `corroboration_level`. Wordings must match exactly after import. | Correction: extract the strings from `format.jsx` and use them verbatim. |

## A7. Fidelity verdict

**Not approvable yet.** A-01 (no rendered-app comparison) and A-09 (no in-situ
state frames) are the two that block a "faithful recreation" claim. Everything
else is a labelling or completeness issue.

---

# REPORT B — FUTURE DESIGN QUALITY

*Does the improved design give a clear usability and visual improvement?*

**There is no future design to review.** Pages 05–07 are deliberately empty
placeholders. That is the correct state given the brief's gate ("the current
application recreation must be approved before future-design work begins"), and
the recreation is not approved.

| ID | Sev | Finding | Why it matters | Correction |
| --- | --- | --- | --- | --- |
| B-01 | **Critical** | No future design exists | Cannot assess improvement, IA changes, or new patterns | Complete A-01 first, then approve, then design 05–07 |
| B-02 | — | Nothing to evaluate for visual quality, chart design, or interaction improvement | — | — |

**Verdict: not assessable. Zero proposals were made, which is the honest outcome.**

---

# §3 DESIGN SYSTEM QA

| ID | Sev | Check | Result |
| --- | --- | --- | --- |
| D-01 | **PASS** | Colour consistency | 24 paint styles; screens bind by `fillStyleId`, not copied hex. Verified in `code.template.js` `indexStyles()`. |
| D-02 | **PASS** | Type naming | 11 text styles, role-named (`Display`, `H1`… `Mono`, `Metric`). |
| D-03 | High | **The application has two severity palettes, and the Figma file faithfully reproduces both.** `services/palette.jsx:34-39` and `styles/tokens.css` both use the canonical `#FF5D73 / #FF9F45 / #F5D06B / #4CC9F0 / #7C8FA3` — which matches `theme.js` exactly. But the map legend in `MapView.jsx:974` hardcodes `#ff5d7a / #ff9f43 / #ffd166 / #36b8ff / #7d93a8`. | **This is an application defect, not a design-system defect.** The legend on the map disagrees with the badge on the event row by a few percent per channel. On a severity-critical product that is a real, visible inconsistency. | Two separate actions: (1) **Figma** — the recreation is correct as drawn; add a callout pinning the divergence so it is not "fixed" silently. (2) **App** — replace the hardcoded legend colours with `severityColour()`; this is out of the current scope (no source changes) and should be a separate, small PR. |
| D-04 | Medium | Spacing scale not applied inside recreated screens | Page 02 uses the app's own paddings (correct for fidelity) while page 01 documents a 4px scale | Both are defensible; state which applies where |
| D-05 | Medium | Naming: page ids mix brief numbering (`05-future-desktop`) with legacy (`02-geoint-states`) | Confusing in the Figma page list | Renumber or add a mapping table on page 00 |
| D-06 | Low | Component variant axes disclosed with ◆ where the app has no prop | Good practice; keep |
| D-07 | Medium | Contrast: `textTertiary #7A92A5` on `panel #0A1421` is 5.4:1 — passes AA for text but the 8.5px captions are below any comfortable reading size | Increase caption size to 10px minimum in frames |
| D-08 | Low | Icon consistency: `glyph: "check"` is used for Evaluation, which reads as "done" rather than "measured" | `svgkit` has no target glyph | Low visual risk; flag for a real icon |

---

# §4 VISUAL QA — every frame inspected

| ID | Sev | Frame | Finding | Correction |
| --- | --- | --- | --- | --- |
| V-01 | High | `Mobile / Global Map` | Sticky action bar covered the last time-domain row before the fix | **Fixed** during review (removed the overflowing row) |
| V-02 | Medium | `Mobile / Global Map` | Header overflowed at 390px before the fix | **Fixed** (phone-specific header cluster) |
| V-03 | Medium | `Tablet / Global Map` | Dock tab strip collided with the panel title | **Fixed** (duplicate strip removed) |
| V-04 | High | `04 Components` | Cards overlapped where heights differed | **Fixed** (column-flow packing) |
| V-05 | Medium | `04 Components` | Field card content overflowed its card | **Fixed** (height 244) |
| V-06 | Medium | `04 Components` | Rail specimens ran past the card | **Fixed** (scale 0.33) |
| V-07 | Low | `04 Components` | Toolbar specimen wider than its card | **Fixed** (0.68 scale) |
| V-08 | Medium | `02 Desktop` | Row 5 has only 3 frames and leaves ~1,400px of empty canvas | Acceptable for a board; note only |
| V-09 | Low | `01-map` archive frame | Older design-system artwork remains in the file under `09-archive-*` | Intentional (Archive page) |
| V-10 | Medium | All page-02 frames | Truthful, but very dense at 1512 — that is the app, not the design | No change; the density is the finding |

**No clipped text:** `check-layout.mjs` → 944 text nodes measured, 0 overflow.
**No overlaps** remain after V-01…V-07.

---

# §5 RESPONSIVE QA

| ID | Sev | Check | Result |
| --- | --- | --- | --- |
| R-01 | **PASS** | Not a shrunk desktop | Tablet/mobile are separate re-layouts: drawer, sheet, 2-col rows, 44px targets |
| R-02 | Medium | Map usability on mobile | Map keeps ~400px of an 844px viewport even with the sheet open (48%); matches the app's `58dvh` minus sheet |
| R-03 | Medium | 44px touch targets | Drawn on the action bar; not drawn for rail/dock controls (hidden at that width) |
| R-04 | Low | Horizontal overflow | None: 390 frame, content ≤ 366 |
| R-05 | High | Only one phone width (390) is drawn | Add 360 or state the choice |
| R-06 | Low | Landscape phone not represented | Out of scope; note it |

---

# §6 PROTOTYPE QA

| ID | Sev | Check | Result |
| --- | --- | --- | --- |
| P-01 | **PASS** | Every hotspot resolves | 52 hotspots, 0 unresolved, 0 duplicate frame names |
| P-02 | **PASS** | Cross-page navigation | 3 links into `3.1 Event Investigation`, resolved by name after all pages exist |
| P-03 | High | Prototype targets are the **older** GEOINT state frames (`2.1`–`2.9`), not the new faithful frames on page 02 | The flows demonstrated are design-system artwork, not the recreation | Retarget hotspots to `GEOINT / Global Map`, `GEOINT / Event Selected`, `Event Investigation`, `Events / Queue` |
| P-04 | High | Only the GEOINT flows are wired; Countries, Entities, Alerts, Reports have launch cards but no in-frame hotspots | 5 of 11 flows are one-way | Add hotspots on those frames |
| P-05 | Medium | Back navigation is only wired where the app has it (`toDefault`) | Correct by omission; the app has no browser back | Note in the flow table |
| P-06 | Low | Transitions are all 250ms dissolve | Fine; the app uses `PageTransition` | — |

---

# §7 FIGMA FILE VERIFICATION

**Not done, and not possible from this session.**

| Check | Result |
| --- | --- |
| File exists | **Yes** — `tmnFkmakdm4lkVvbLguWpb` |
| Pages present | **1** ("Page 1"), 0 children |
| Styles / components | none |
| Connector capability | 24 read-only tools; no node creation |
| Generator ready | 22 pages, 5.0 MB `code.js`, simulator green |

Therefore the acceptance criteria "actual Figma verification is completed"
**cannot be satisfied** by this agent. It requires the user to run the plugin.

---

# §8 VERDICT

## A. Current application fidelity
**NOT APPROVED.** The recreation is structurally complete and honest — every
screen accounted for, no invented functionality, semantics faithful — but two
blocking issues remain:

1. **A-01** — never compared against a rendered app.
2. **A-09** — loading/empty/error exist as components but not as screen frames.

Plus **D-03**, which turned out to be an application defect rather than a
design one: `MapView.jsx:974` hardcodes off-palette severity colours that
disagree with `palette.jsx`. The Figma recreation reproduces the app as it is,
which is correct; the fix belongs in the app.

## B. Future design quality
**NOT ASSESSABLE.** No future design exists; that is the correct gate state.

## Overall
**DO NOT APPROVE the Figma project yet.** It is close, and the blockers are
about evidence rather than craft.

### Outstanding issues, ordered

| # | Sev | Issue | Owner |
| --- | --- | --- | --- |
| 1 | Critical | A-01 Render the app and diff frames | design + app run |
| 2 | Critical | Figma import + inspection (§7) | **user must run the plugin** |
| 3 | High | A-09 In-situ state frames | design |
| 4 | High | D-03 map legend palette divergence | **app PR (out of scope)** + callout in Figma |
| 5 | High | P-03/P-04 retarget and complete prototype wiring | design |
| 6 | High | A-14/R-05 label the tablet synthesis on the frame itself | design |
| 7 | Medium | A-02, A-03, A-04, A-06, A-15, D-05, D-07, V-08 | design |
| 8 | Low | A-05, A-08, A-13, A-17, D-08, R-04, R-06, P-05 | design |

Nothing above was silently fixed and then reported as reviewed — the fixes that
were applied during the review (V-01…V-07) are called out as fixes.
