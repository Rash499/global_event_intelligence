# FIGMA VISUAL QA REPORT

**Date:** 2026-11-30
**Reviewer stance:** independent. This reviews the work as a reviewer would, not as its
author. Where the design fails, it says so.
**Scope:** all 25 pages, 10 component sets, 62 prototype hotspots.

---

## 0. What this review inspected

Not the Figma file — the connector is read-only and the file is empty (see
`FIGMA_COMPLETION_REPORT.md` §4). This inspects the **generated design source and its
rendered output** at 1×.

That distinction limits what can be concluded. Layout, hierarchy, spacing, type and colour
are all inspectable. Auto Layout behaviour, prototype clicking and variable resolution
inside Figma are **not** — those require the file.

---

## 1. Verdict

| Area | Verdict |
| --- | --- |
| Visual hierarchy | **PASS** |
| Alignment and spacing | **PASS** (after two fixes, below) |
| Typography | **PASS** |
| Colour and contrast | **PASS** — 65 pairs measured, 0 failures |
| Component reuse | **PASS** — 49 variants, 10 sets |
| Navigation clarity | **PASS** |
| Information density | **PASS with reservations** |
| Responsive behaviour | **PARTIAL** — shell covered at 8 sizes, 6 of 9 modules uncovered |
| Prototype interactions | **PARTIAL** — graph verified, failure path thin |
| Accessibility | **PARTIAL** — focus/motion/contrast done; axe blocked |

**Overall: the design is in good shape; three areas are genuinely incomplete and are named
below rather than smoothed over.**

---

## 2. Defects found in this review, and their fixes

These were found by inspecting renders at 1×, not by assuming.

### VQ-01 · Foundations page clipped its own bottom third — FIXED
The frame declared 1,740px; content ran to 2,608px. Sections 6–8 (radii, elevation, grid,
type) existed as layers but were cut off and invisible.
**Fix:** frame height corrected. **Prevented by:** new `check-overflow.mjs`.

### VQ-02 · Responsive page short by 156px — FIXED
`03-current-responsive` clipped its bottom row.
**Fix:** height corrected.

### VQ-03 · Components page lost its right column — FIXED
`04-current-components` was 108px wider than its frame; the entire third column was
outside the canvas, plus a header specimen 16px outside its band.
**Fix:** width derived from the grid; band width from the scaled header.
**This had shipped and been reported as complete.** That is the most important finding in
this review: a frame existing is not a frame being visible.

### VQ-04 · Toast glyphs — FIXED
`→ × — ▸` render as tofu in the bundled DejaVu fallback. All such strings replaced with
ASCII in the new pages.

### VQ-05 · Situations chart overlapping its caption — FIXED
Bar chart base sat 100px below the panel body origin; the caption collided with the axis.
**Fix:** chart tied to `bodyY`.

### VQ-06 · Cases lifecycle panel — FIXED
`appPanel().bodyY` is already absolute; adding it to a relative offset pushed the stepper
116px down inside a 108px panel.

### VQ-07 · Assistant page dead space — FIXED
Two-column layout left ~40% of the frame empty. Restructured to three columns with a
provenance panel.

### VQ-08 · Viewport boards in one narrow strip — FIXED
Eight boards stacked in a single column, leaving a third of the page empty.
**Fix:** two-column packing, shortest-column-first.

### VQ-09 · Focus demo card filled with accent — FIXED
A demo intended to show a focus ring on an accent button rendered as a solid accent block,
because the card background and control fill were both accent.

**Nine defects. Three of them (VQ-01, VQ-02, VQ-03) were in material already reported as
complete.** The lesson is recorded in the gate, not just in this report.

---

## 3. Page-by-page notes

| Page | Assessment |
| --- | --- |
| `00-project-overview` | Clear about what the file is and is not. **Weakness:** does not state what the product is *for*. The strongest line available — "the map is the workspace" — belongs here. |
| `01-design-system` | Complete. Palette, semantics, type, component spec. |
| `01b-foundations` | Strongest page in the file. Three-tier tokens, both themes, measured contrast. |
| `01c-focus-motion` | Directly answers two audit gaps. The map focus annotation is the most useful artefact for a developer. |
| `02-current-desktop` | 15 screens, faithful. Deliberately not redesigned. |
| `02-states` | States in situ, which is what the audit asked for. |
| `02b-geoint-severity` | The page the product needed. Drift table is precise and checkable. |
| `02-geoint-states` | Good map-state coverage. |
| `03-current-responsive` | Correct now that VQ-02 is fixed. |
| `04-current-components` | 34 specimens, real states only. Honest about axes the code lacks. |
| `05-future-modules` | Clearly separated and badged. Does not leak into the recreation. |
| `05/06/07-future-*` | Intentionally empty. Correct per the approval gate. |
| `07b-viewports` | Eight real layouts plus a spec table. Best handoff artefact in the file. |
| `07-responsive` | Earlier exploration; now partly redundant with `07b`. |
| `08-prototypes` | Flow index with 62 launch hotspots. |
| `09-specs` | Implementation specifications. |
| `09-archive-*` | Superseded but still look current. **A-06 remains open.** |

---

## 4. Findings still open

### P-01 · The failure path is thin — Medium
28 of 62 hotspots land on `2.2 Event selected`; the error state has one inbound link and
the empty state two. A reviewer cannot click their way into a failure.
**Recommendation:** add a "simulate failure" branch from the event drawer and one from the
provider health card, so the error and empty states are reachable by interaction.

### V-01 · Charts have no shared contract — Medium
Charts do not consistently carry title, units, axis label, empty state and error state.
The new Situation chart on `05-future-modules` is built to the full bar deliberately —
"Bar height = events that day. Colour = the highest band that day, never an average" —
and is the model for the others.

### R-02 · Six of nine modules lack responsive layouts — Medium
Shell is covered at all eight sizes. Countries, Entities, Alerts, Reports and Overview
exist only at desktop width. See `RESPONSIVE_DESIGN_MATRIX.md` §5.

### A-06 · Archive pages look current — Low
They are superseded but carry no visual marker. **Recommendation:** a "SUPERSEDED" band on
each.

### A-02 · Two chrome kits — Low
`components.js` and `appShell.js` both provide shell chrome and must not be mixed on one
frame. A build hazard rather than a visible defect.

### D-06 · Overview does not state the product's purpose — Low
Cover page issue noted in §3.

---

## 5. Information density

**PASS with reservations.** The desktop screens carry a lot — header, rail, map, toolbar,
legend, drawer, timeline — which is correct for an operations console where the user is
watching rather than reading.

The reservation: the **drawer** at 340px packs severity, confidence, sources, priority,
related events and actions. At 300px (compact) this is tight. The viewport matrix shows
the drawer holding 6 rows instead of 8, which is honest, but the information hierarchy
inside the drawer has not been tested with real content length.

---

## 6. Consistency

**PASS.** One visual grammar across 25 pages: same card radius, same eyebrow treatment,
same severity marks, same mono-for-numbers rule, same three colour domains.

The inconsistency that did exist — a component page using `#ff5d7a` in its own specimen
(`components.js:195`) while the tokens say `#FF5D73` — was found by reading the code during
this review. It is in the design source, not the app, so it is fixed here rather than
handed off.

---

## 7. What would change this verdict

1. **Running the plugin in Figma** — turns 25 pages from "generated" into "present", and
   lets Auto Layout and variant resolution be inspected.
2. **A browser** — enables axe, real keyboard testing, and the fidelity comparison that
   finding A-01 has blocked since the beginning.
3. **A click-through of the prototype in presentation mode.**

Until those happen, this report describes the design source with evidence, and says so at
the top.
