# FIGMA ACCESSIBILITY REVIEW

**Date:** 2026-11-30
**Target:** WCAG 2.2 Level AA
**Evidence base:** measured contrast, component state coverage, and design-screen inspection.
**Live board:** `01c-focus-motion`, `02b-geoint-severity`, `01b-foundations`.

---

## 0. What this review can and cannot claim

**Can claim:** every colour pair in the system has been measured; every interactive
component has the required states; focus and reduced-motion have been designed and drawn.

**Cannot claim:** that the product *passes* WCAG. Three things are missing and none can be
done here:

1. **No axe run.** `@axe-core/playwright` is installed, but no browser engine is available
   in this environment (Playwright CDN blocked, Debian mirrors unreachable, bundled
   Chromium missing `libnss3`).
2. **No screen-reader test.** ARIA correctness is designed, not verified.
3. **No keyboard test against the real DOM.** The designed tab order may not match what
   React actually produces.

Anyone reading this as "accessible" should read those three lines again.

---

## 1. Colour contrast — MEASURED

`scripts/check-contrast.mjs`, **65 pairs**, both themes, threshold 4.5:1 text / 3:1 non-text.

**Result: 0 failures.**

### Three real failures found and fixed

| Token | Was | Measured | Now | Measured |
| --- | --- | --- | --- | --- |
| `sevUnassessed` | `#54697C` | 3.25:1 on panel | `#6A8199` | **4.59:1** |
| `lineStrong` | `#24405A` | 1.72:1 on panel | `#416B90` | **3.29:1** |
| Light border | `#7C93AA` | 2.98:1 on canvas | `#758CA3` | **3.27:1** |

The `lineStrong` failure was the most consequential: at 1.72:1 the boundary of every
input, secondary button and card was effectively invisible. It passed a visual review
because a designer looking at a good monitor sees a border that a user on a dim screen
does not.

### Documented non-conformance

Two pairs deliberately do not meet the bar and are restricted rather than removed:

- **`lineSoft`** (2.23:1) — decorative panel rules only. Never the sole boundary of an
  interactive control.
- **Severity hue as the only cue** — never done. Every band is spelled out in text; the
  Unassessed marker is hollow.

---

## 2. Colour is never the only cue — PROVEN

The brief's absolute rule. This is how it is satisfied, at each surface:

| Surface | Redundancy |
| --- | --- |
| Map marker | Band label on hover/focus; Unassessed is a **hollow ring**, so "no score" differs from "low score" by shape |
| Map legend | Band name spelled out beside every dot |
| Event list | Severity column shows the word **and** the numeric score |
| Drawer | Colour bar **plus** the words "CRITICAL · SEVERITY 9.1" |
| Badge | Label text lives inside the badge |
| Chart | Series labelled directly; caption states what height and colour mean |

**The greyscale proof** on `02b-geoint-severity` §3 shows all six bands rendered in one
neutral. Each remains identifiable from its label and shape. That is the test; passing it
is what makes the claim "not colour alone" checkable rather than asserted.

---

## 3. Focus — DESIGNED, WAS MISSING ENTIRELY

**Finding A-04 (was High):** focus states existed in the component library but on **no
screen frame**, so nobody could see what keyboard focus looked like where it mattered.

### The ring

Two strokes: a **2px canvas-coloured gap**, then a **2px accent stroke**. The gap is what
keeps the ring visible when the control sits on the accent colour or on the map.

Drawn on four surfaces on `01c-focus-motion` §1: canvas, panel, an accent button, and the
map. It is visible on all four.

### Focus over the map

`01c-focus-motion` §2 draws six markers, one focused, with the ring scaled up so it is not
lost between neighbours, and annotates the announcement a screen reader would receive:

> "Critical, Rafah crossing. 24 events, 2 sources. Marker 1 of 6."

Annotated tab order: markers west-to-east (1–6), then toolbar (7), layer control (8),
timeline (9), open drawer (10). The map is one tab stop; markers are reachable inside it;
focus never escapes behind the map.

**Unverified:** that this order matches the app's actual DOM. It is a design target.

---

## 4. Reduced motion — DESIGNED, WAS UNDOCUMENTED

**Finding A-05 (was Medium).** Six animations, each with a static equivalent that keeps
the information:

| Animation | Normal | Reduced |
| --- | --- | --- |
| Drawer slide-in | translateX over 240ms | Appears at final position; role and label still announced |
| Modal fade + scale | opacity + scale over 180ms | Appears at full opacity; focus still enters the dialog |
| Map marker pulse | 2.4s infinite | **Removed; a static ring marks "new"** |
| Loading spinner | continuous rotation | Static indicator plus the label "Loading…" |
| Smart Animate | tweened position/size | Cut; both states render correctly |
| Timeline scrubber | eased playhead | Jumps directly to the scrubbed position |

The map pulse is the one that matters: it is the only animation that carries meaning
("this event is new"). Under reduced motion the meaning survives as a ring rather than
disappearing with the animation — which is the actual requirement, not merely having a
media query.

The pulse is drawn **both ways** on the same page, so the claim is inspectable.

---

## 5. Component state coverage — MEASURED

49 variants across 10 sets. Every focusable control has a Focus variant.

| Requirement | Coverage |
| --- | --- |
| Default | 10/10 sets |
| Hover | all pointer-interactive sets |
| Focus | **all 6 focusable sets** |
| Active/selected | buttons, chips, tabs, nav |
| Disabled | 8 sets |
| Loading | 2 buttons + empty-state |
| Error | Field/Input, State/Empty |
| Success | Field/Input |

A chip has no loading state and a badge is never focused — those `n/a` entries are
correct, not gaps.

---

## 6. Interactive targets

| Context | Minimum |
| --- | --- |
| Pointer (≥860px) | 32px |
| Touch (<860px) | **44px** |

On `07b-viewports` the map zoom controls switch from 32px to 44px at the tablet family,
and the phone bottom bar uses 44px cells. **Unverified** against the running app.

---

## 7. Form validation

`Field/Input` has Error and Success variants. Error uses `state/danger`, never
`sevCritical` — a validation failure is a process state, not an event severity, and
conflating them teaches the user the wrong thing about the colour.

The error state is colour **plus** a border change **plus** (in the specimen) a message.
Border alone is not sufficient.

---

## 8. Findings summary

| ID | Finding | Severity | Status |
| --- | --- | --- | --- |
| A-04 | Focus states absent from every screen frame | High | **Fixed** — `01c-focus-motion` |
| A-05 | No reduced-motion variant | Medium | **Fixed** — six animations |
| C-02 | `sevUnassessed` below text minimum | Medium | **Fixed** — `#6A8199` |
| C-03 | `lineStrong` boundary 1.72:1 | High | **Fixed** — `#416B90` |
| A-07 | Unassessed markers 2.87:1 in the app | **High** | **Handoff** (H-02) |
| A-08 | No axe run possible | Medium | **BLOCKED** |
| A-09 | Tab order over the map unverified | Medium | Open |
| A-10 | Archive pages look current | Low | Open |

---

## 9. What a developer should verify once a browser is available

```bash
cd frontend
npx playwright install chromium
npm run test:e2e
```

Then, specifically:

1. Run axe on the map, events, investigation and countries screens.
2. Tab through the map and compare the real order to the annotated order on
   `01c-focus-motion`.
3. Enable `prefers-reduced-motion: reduce` and confirm the pulse is replaced by the static
   ring, and the spinner still conveys loading.
4. Measure the rendered colour of an Unassessed marker — if it is `#4b5f73`, H-02 has not
   shipped.
