# DESIGN SYSTEM REFERENCE

**Date:** 2026-11-30
**Source:** `docs/design/src/theme.js` — one file, from which `frontend/src/styles/tokens.css`
is generated and from which every page on this board is drawn.
**Live board:** page `01b-foundations` in the Figma file.

This document is the text equivalent of that board. If the two disagree, the board and
`theme.js` win.

---

## 1. Token hierarchy

Three tiers. A component binds only to tier 2 or 3.

```
TIER 1  PRIMITIVE      colour/map/critical          holds the only hex values
   │
   ▼
TIER 2  SEMANTIC       color/map-severity-critical  names a role, points at a primitive
   │
   ▼
TIER 3  COMPONENT      map/marker-fill               bound per component property
```

**The rule:** a primitive hex must appear in exactly one file. If a screen or component
needs a colour, it asks for a semantic token. This is what stops the drift documented in
`DESIGN_TO_DEVELOPMENT_HANDOFF.md`, where four application files each kept their own
severity hexes.

---

## 2. Primitives — 21 colour variables

Grouped by scope. Scope is recorded because it constrains use: a `map` primitive is
legal for data, a `chrome` primitive is never legal for data.

| Variable | Value | Scope | Use |
| --- | --- | --- | --- |
| `colour/canvas` | `#050B14` | background | Page background |
| `colour/panel` | `#0A1421` | surface | Panels, cards, drawers |
| `colour/raised` | `#101C2C` | surface | Inputs, chips, table heads |
| `colour/overlay` | `#16283A` | surface | Popovers, tooltips, sheets |
| `colour/line` | `#16283A` | border | Hairline dividers |
| `colour/line-strong` | `#416B90` | border | Control boundaries (≥3:1) |
| `colour/line-soft` | `#2E5170` | border | Decorative rules only |
| `colour/text-primary` | `#E9F3FC` | text | Body, headings |
| `colour/text-secondary` | `#A9BECE` | text | Labels, secondary values |
| `colour/text-tertiary` | `#7A92A5` | text | Meta, units, timestamps |
| `colour/accent` | `#42C9FF` | chrome | Interactive chrome only |
| `colour/map/critical` | `#FF5D73` | map | Severity 1 |
| `colour/map/high` | `#FF9F45` | map | Severity 2 |
| `colour/map/moderate` | `#F5D06B` | map | Severity 3 |
| `colour/map/low` | `#4CC9F0` | map | Severity 4 |
| `colour/map/minimal` | `#7C8FA3` | map | Severity 5 |
| `colour/map/unassessed` | `#6A8199` | map | No severity reported |
| `colour/state/ok` | `#57E0AE` | process | Feed healthy |
| `colour/state/warn` | `#F5D06B` | process | Degraded |
| `colour/state/danger` | `#FF5D73` | process | Failed |
| `colour/state/info` | `#4CC9F0` | process | Neutral information |
| `colour/state/ai` | `#8B7CFF` | process | Model-generated content |

---

## 3. Semantic tokens — 26

| Token | Points at | Meaning |
| --- | --- | --- |
| `color/background` | `colour/canvas` | Page background |
| `color/surface` | `colour/panel` | Default panel fill |
| `color/surface-raised` | `colour/raised` | Input and chip fill |
| `color/surface-overlay` | `colour/overlay` | Floating layer fill |
| `color/text` | `colour/text-primary` | Primary text |
| `color/text-muted` | `colour/text-secondary` | Secondary text |
| `color/text-subtle` | `colour/text-tertiary` | Tertiary text |
| `color/border` | `colour/line` | Hairline divider |
| `color/border-strong` | `colour/line-strong` | Control boundary (3:1) |
| `color/primary` | `colour/accent` | Actions, links, selection |
| `color/success` | `colour/state/ok` | Success |
| `color/warning` | `colour/state/warn` | Warning |
| `color/danger` | `colour/state/danger` | Error |
| `color/info` | `colour/state/info` | Information |
| `color/ai` | `colour/state/ai` | Generated content |
| `color/map-severity-critical` | `colour/map/critical` | Map severity 1 |
| `color/map-severity-high` | `colour/map/high` | Map severity 2 |
| `color/map-severity-moderate` | `colour/map/moderate` | Map severity 3 |
| `color/map-severity-low` | `colour/map/low` | Map severity 4 |
| `color/map-severity-minimal` | `colour/map/minimal` | Map severity 5 |
| `color/map-severity-unassessed` | `colour/map/unassessed` | Unscored events |
| `chart/series-1` | `color/primary` | First series |
| `chart/series-2` | `color/map-severity-high` | Second series |
| `chart/series-3` | `color/map-severity-low` | Third series |
| `chart/grid` | `color/border` | Gridlines, axis rules |
| `chart/axis-label` | `color/text-subtle` | Tick labels |

---

## 4. The three colour domains and their one rule each

This is the most important part of the system and the easiest to get wrong.

| Domain | Example | Its only job | Never used for |
| --- | --- | --- | --- |
| **Accent** | `#42C9FF` | Interactive chrome | Encoding data |
| **Severity** | `#FF5D73` … | How bad a reported event is | UI state |
| **State** | `#57E0AE`, `#F5D06B`, `#8B7CFF` | Process health, generated content | Event severity |

A green "Healthy" badge and a green severity marker are never the same colour family.
That separation is what lets an analyst read a screen without confusing "the feed is
working" with "nothing bad is happening".

**`state/ai`** (`#8B7CFF`) exists so model-generated text is never mistaken for cited
evidence. It appears on the Analysis Assistant proposal and nowhere else.

---

## 5. Typography

Inter for interface; IBM Plex Mono for anything that must align — coordinates, counts,
identifiers, timestamps.

| Step | Size | Weight | Tracking | Use |
| --- | --- | --- | --- | --- |
| `display` | 30 | 600 | −0.4 | Screen titles |
| `h1` | 21 | 600 | −0.3 | Drawer and panel titles |
| `h2` | 15 | 600 | −0.1 | Section headings |
| `body` | 12 | 400 | 0 | Default body |
| `body-sm` | 10.5 | 400 | 0 | Dense table cells |
| `label` | 9.5 | 500 | 0 | Field and column labels |
| `eyebrow` | 9 | 600 | +1.4 | Overline headings, uppercase |
| `mono` | 10 | 400 | 0 | Coordinates, counts, ids |

**Minimum body size is 10.5px.** Anything below 10px is either an uppercase eyebrow or a
unit label, never a sentence. This rule is what separates reflow from shrinking on the
viewport matrix.

---

## 6. Spacing — a 4pt scale

| Token | Value |
| --- | --- |
| `space/0` | 0 |
| `space/1` | 4 |
| `space/2` | 8 |
| `space/3` | 12 |
| `space/4` | 16 |
| `space/5` | 20 |
| `space/6` | 24 |
| `space/8` | 32 |
| `space/10` | 40 |
| `space/12` | 48 |

**Usage:** panel padding `space/4`; dense table rows `space/3`; section gaps `space/6`;
screen gutters `space/5` at 1440+, `space/3` below 860. Never below 12.

---

## 7. Radii and elevation

| Token | Value | Use |
| --- | --- | --- |
| `radius/sm` | 4 | Swatches, tiny chips |
| `radius/md` | 8 | Inputs, buttons, cards |
| `radius/lg` | 12 | Panels |
| `radius/xl` | 16 | Sheets, modals |
| `radius/pill` | 999 | Filter chips |

| Token | Spec | Use |
| --- | --- | --- |
| `elevation/0` | flat | Table rows, list items — separated by rules |
| `elevation/1` | `rgba(0,0,0,.32) 0 2px 8px` | Cards, stat tiles |
| `elevation/2` | `rgba(0,0,0,.48) 0 12px 32px` | Drawers, popovers, sheets |

**Elevation is used sparingly on purpose.** A dark console separates layers with borders
and surface steps; heavy shadows read as mud. Three steps is the whole scale.

---

## 8. Grids

| Breakpoint | Columns | Gutter | Margin |
| --- | --- | --- | --- |
| 1920×1080 | 12 | 24 | 64 |
| 1440×900 | 12 | 20 | 48 |
| 1366×768 | 12 | 16 | 32 |
| 1024×768 | 8 | 16 | 24 |
| 768×1024 | 8 | 16 | 24 |
| 430 / 390 / 375 | 4 | 0 | 16 |

The map breaks the grid by design. It is the workspace, not a card.

---

## 9. Layout families

Derived from the application's own breakpoints (1400 / 1180 / 860 / 560):

| Family | Width | Shell |
| --- | --- | --- |
| `full` | ≥1400 | 218px labelled rail, docked 340px drawer |
| `compact` | 1180–1399 | 218px rail, 300px drawer, dock meta hidden |
| `rail-collapsed` | 860–1179 | 68px icon rail, drawer overlays the map |
| `tablet` | 560–859 | Bottom bar, map above a sheet |
| `phone` | <560 | Map is the page, sheet from the bottom |

---

## 10. Both themes

Dark is the default. Light is a genuine second theme, not an inversion: severity hues are
darkened until they clear 4.5:1 on light surfaces.

| Token | Dark | Light |
| --- | --- | --- |
| `color/background` | `#050B14` | `#F6F8FA` |
| `color/surface` | `#0A1421` | `#FFFFFF` |
| `color/surface-raised` | `#101C2C` | `#EEF2F6` |
| `color/text` | `#E9F3FC` | `#0C1722` |
| `color/text-muted` | `#A9BECE` | `#3D4E5F` |
| `color/border-strong` | `#416B90` | `#758CA3` |
| `color/primary` | `#42C9FF` | `#0B6FA4` |
| severity critical | `#FF5D73` | `#B01B32` |
| severity high | `#FF9F45` | `#A5460A` |
| severity moderate | `#F5D06B` | `#7A5A00` |
| severity low | `#4CC9F0` | `#0A6491` |
| severity minimal | `#7C8FA3` | `#4A5C6E` |
| severity unassessed | `#6A8199` | `#5A6B7C` |

A theme switch changes the token's *target*, never its *name*.

---

## 11. Contrast — measured, not assumed

`scripts/check-contrast.mjs` checks **65 foreground/background pairs** across both themes.

Thresholds: **4.5:1** normal text (SC 1.4.3), **3:1** large text and non-text UI
(SC 1.4.11).

Current result: **0 failures.** Tightest margins:

| Pair | Ratio | Required |
| --- | --- | --- |
| `sevUnassessed` text on panel | 4.59:1 | 4.5 |
| `lineStrong` on panel | 3.29:1 | 3.0 |
| `lineStrong` on canvas | 3.50:1 | 3.0 |

Two pairs are **documented as non-conforming and therefore restricted**, rather than
quietly dropped:

- `lineSoft` (2.23:1) — decorative panel rules only; never the sole boundary of a control.
- severity hue as the only cue — never done; every band is spelled out and Unassessed is
  hollow.

---

## 12. What this system does not cover

- **Figma variables are documented, not native.** The plugin creates paint and text
  styles. The three-tier model is on `01b-foundations` so it can be created as native
  variables; it is not yet `figma.variables`.
- **No component-level motion tokens.** Durations are specified on `01c-focus-motion`
  but not tokenised.
- **No dark/light switch in the product.** The light theme exists in the design system
  and has never shipped.
