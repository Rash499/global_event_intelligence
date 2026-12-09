# DESIGN_SYSTEM.md

**The Global Event Intelligence design system, as shipped.**

> **Provenance warning.** These tokens are not a proposal — they are the *generated output* of
> `docs/design/src/theme.js` written into `frontend/src/styles/tokens.css` by `emit-tokens.js`,
> and the application's stylesheet says "do not edit by hand". Where this document and
> `tokens.css` disagree, `tokens.css` is correct and this document has a bug.
>
> A fuller historical reference exists in `DESIGN_SYSTEM_REFERENCE.md`. This file is the
> current, verified contract; that file is background.

---

## 1. Model: three colour domains that must not mix

The most important rule in the system, stated in `tokens.css` itself:

| Domain | Token prefix | Means | May be used for |
| --- | --- | --- | --- |
| **Severity** | `--sev-*`, `--c-sev-*` | *how bad the reported event is* | data, markers, badges for events |
| **State** | `--state-*`, `--c-state-*` | *process status* (ok / warn / danger / info / ai) | system health, API outcomes |
| **Accent** | `--c-accent*` | *interactive chrome* | buttons, focus, links, selection |

`--c-accent` must never encode data. `--sev-*` must never encode UI state. This separation is
why a green "success" toast cannot be confused with a low-severity event.

---

## 2. Colour

### 2.1 Surfaces and lines

| Token | Value | Role |
| --- | --- | --- |
| `--c-canvas` | `#050B14` | page background |
| `--c-panel` | `#0A1421` | default panel |
| `--c-raised` | `#101C2C` | raised row / hover fill |
| `--c-overlay` | `#16263A` | modal, drawer, popover |
| `--c-line` | `#16283A` | default border |
| `--c-line-strong` | `#24405A` | emphasised border, axis |
| `--c-line-soft` | *(proposed)* `#2E5170` | optional second border step |

### 2.2 Text

| Token | Value | Contrast on canvas | Use |
| --- | --- | --- | --- |
| `--c-text-primary` | `#E9F3FC` | 17.0:1 | headings, values |
| `--c-text-secondary` | `#A9BECE` | 9.4:1 | body, labels |
| `--c-text-tertiary` | `#7A92A5` | 5.6:1 | metadata, captions |
| `--c-text-inverse` | `#04121C` | — | on accent fills |

### 2.3 Severity — the data scale

| Band | Token | Value | Classifier |
| --- | --- | --- | --- |
| Critical | `--sev-critical` | `#FF5D73` | score ≥ 8.5 |
| High | `--sev-high` | `#FF9F45` | ≥ 6.5 |
| Moderate | `--sev-moderate` | `#F5D06B` | ≥ 4.5 |
| Low | `--sev-low` | `#4CC9F0` | ≥ 2.5 |
| Minimal | `--sev-minimal` | `#7C8FA3` | ≥ 0.0 |
| Unassessed | `--sev-unassessed` | `#54697C` **→ `#6A8199` proposed** | `None` → `"unknown"` |

Thresholds are the backend classifier (`backend/app/intelligence/severity.py:24`), not a
design choice. Do not restate them differently in any artefact.

**Measured contrast** (unassessed `#54697C`): canvas 3.47 · panel 3.25 · raised 3.01 ·
**overlay 2.69 (fails 3:1)**. `#6A8199` gives 4.90 / 4.59 / 4.29 / 3.83 — passes everywhere.
This is finding F-07 in `DESIGN_AUDIT.md`.

### 2.4 Process state

| Token | Value |
| --- | --- |
| `--state-ok` | `#57E0AE` |
| `--state-warn` | `#F5D06B` |
| `--state-danger` | `#FF5D73` |
| `--state-info` | `#4CC9F0` |
| `--state-ai` | `#8B7CFF` |

`--state-ai` marks machine-generated content and must not be reused decoratively.

### 2.5 Accent

`--c-accent #42C9FF` · `--c-accent-dim` · `--c-accent-soft` (tints for active rows).
`--c-focus #42C9FF` is the focus ring; it is the same hue as accent by intent.

---

## 3. Typography

Fonts: **Inter** (sans, 400/500/600/700) and **IBM Plex Mono** (numeric/mono, 400/500/600).
Both self-hosted (`frontend/public/fonts`), licences in `frontend/licenses/`.

| Role | Token | Size / line | Weight |
| --- | --- | --- | --- |
| Display | `--type-display-*` | 30 / 36 | 600 |
| Page title | `--type-h1-*` | 23 / 30 | 600 |
| Section | `--type-h2-*` | 16 / 23 | 600 |
| Subsection | `--type-h3-*` | 14 / 20 | 600 |
| Body | `--type-body-*` | 13 / 20 | 400 |
| Body small | `--type-body-sm-*` | 12 / 18 | 400 |
| Label | `--type-label-*` | 11 / 15 | 500 |

**Floor: 10.5px.** One violation exists in the shipped app — Events filter labels at 9px
(`events-dashboard.css:12`, finding F-05). No new design may go below the floor.

Numeric data uses mono with tabular figures. Never set a KPI value in the display size; 30px
is for page-level titles only.

---

## 4. Spacing, radii, elevation

- **Scale:** 4 / 8 / 12 / 16 / 24 / 32 / 48 (`--space-1..7`). 4pt base, no off-scale values.
- **Radii:** 6 (`sm`) / 10 (`md`) / 14 (`lg`) / 999 (`pill`). Note these differ from the older
  `DESIGN_SYSTEM_REFERENCE.md` (4/8/12/16) — the shipped values are authoritative.
- **Elevation:** borders do the work. Shadows are reserved for overlays; no decorative glow.

---

## 5. Layout rules

| Region | Size |
| --- | --- |
| Header | 52px |
| Rail collapsed / expanded | 68 / 218px (232px at ≤1180) |
| Map dock | `minmax(300px, 332px)` |
| Page gutter | owned by `.app-page` via `PageFrame` |
| GEOINT canvas | `clamp(560px, 100dvh - 132px, 1040px)` |

Every non-map route renders inside `PageFrame` → one `<main id="main-content">`. The map route
opts out because it is full-bleed. **No workspace may draw its own header or rail.**

---

## 6. Breakpoints

Documented target set (see `RESPONSIVE_DESIGN_GUIDELINES.md`):

| Name | Range | Behaviour |
| --- | --- | --- |
| Desktop | ≥1400 | 218px rail, docked 300–332px dock |
| Laptop | 1180–1399 | 232px rail, narrower dock (272–296px) |
| Compact | 900–1179 | 68px icon rail |
| Tablet | 600–899 | single column, map above the fold |
| Phone | <600 (design at 390) | map is the page, sheet from bottom |

The app currently uses ten different `max-width` values (F-11). The five above are the
recommended consolidation.

---

## 7. Components

Ten sets / 49 variants are drawn in the Figma source (`FIGMA_COMPONENT_INVENTORY.md` is the
detailed inventory). The contract each must meet:

| Component | Required states |
| --- | --- |
| Button (primary / secondary) | default, hover, focus, active, disabled, loading |
| Icon button | default, hover, focus, disabled |
| Input / search / select | default, hover, focus, filled, error, disabled |
| Checkbox / radio / toggle | off, on, focus, disabled, error |
| Filter chip | default, hover, selected, focus |
| Tab / nav item | default, hover, active, focus, disabled |
| Severity badge | six bands, each with text |
| Status badge | ok / warn / danger / info / ai |
| Table row | default, hover, selected, focus |
| KPI tile | value, delta-up, delta-down, no-baseline |
| Empty / loading / error state | each, with action slot |
| Panel, drawer, modal, tooltip, popover, toast | per feedback group |
| Chart container | title, units, legend, loading, empty, error |
| Map control | default, hover, focus, pressed, disabled |

**Non-negotiable:** severity and status are never conveyed by hue alone. Every badge prints its
band name; every marker carries shape or size difference as well as colour.

---

## 8. Interaction states

| State | Visual contract |
| --- | --- |
| Default | surface + `--c-line` border |
| Hover | `--c-raised` fill; no border change |
| Focus | 2px `--c-focus` ring, 2px offset, on **both** keyboard and pointer arrival |
| Active / selected | `--c-accent-soft` fill + 2px accent left bar |
| Disabled | 45% opacity, `cursor: not-allowed`, no hover |
| Loading | skeleton in `--c-line` tones, never a spinner-only region |
| Error | `--state-danger` border + icon + message text |
| Success | `--state-ok` border + icon + message text |

Focus must never be removed without a replacement. `01c-focus-motion` draws all of these.

---

## 9. Accessibility standards

- Body text ≥ 4.5:1; large text and non-text UI ≥ 3:1.
- Minimum hit target 44×44 below 900px; 32×32 above.
- Every icon-only control has an accessible name.
- Motion: all animation is ≤200ms and short-travel, and every animated element has a
  `prefers-reduced-motion` counterpart.
- Status is text + colour, never colour alone.
- See `ACCESSIBILITY_GUIDELINES.md` for the full test procedure.

---

## 10. Known drift

| Item | Shipped | Design source | Action |
| --- | --- | --- | --- |
| `sevUnassessed` | `#54697C` | `#6A8199` | Run `npm run tokens` in `docs/design` (F-07) |
| `lineSoft` | absent | `#2E5170` | Add only if a second border step is genuinely needed |
| Radii | 6/10/14/999 | older docs say 4/8/12/16 | Older doc is stale; shipped values win |
