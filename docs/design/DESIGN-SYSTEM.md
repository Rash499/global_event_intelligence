# GEI design system

Status: `PROPOSED` — the token layer and the three screen designs in this
folder are a proposal for review. The app still runs on
`frontend/src/styles/app-shell.css`; nothing here has been merged into
`frontend/src` yet.

Source of truth: [`src/theme.js`](src/theme.js). The Figma file, the SVG
mockups and `tokens.css` are all generated from it, so they cannot drift.

---

## 1. Why this exists

The current UI is a competent dark-navy operations theme that grew view by
view. It works, but it is expensive to change:

| Symptom | Measured today | Target |
| --- | --- | --- |
| Hardcoded colours | **257 distinct hex values, 467 occurrences** | ~24 named roles |
| Colour tokens | 12 custom properties, defined in `app-shell.css`, not `tokens.css` | one generated token file |
| Near-duplicate mid-greys | **33 distinct values** for what is one text role | 1 |
| Near-duplicate navies/cyans | 141 distinct values in one hue family | 8 |
| Icon system | `shell/icons.jsx` (SVG) **and** Unicode glyphs (`◍ ◎ ≡ ⚠`) | one stroke set |
| Typographic scale | none — sizes set ad hoc per stylesheet | 12 named styles |

Direction (agreed): **evolve the existing dark-navy identity into a sharper
command-centre.** Keep the cyan/violet brand, tighten the surfaces, add
typographic rigour, and reserve colour strictly for meaning. No stack changes.

---

## 2. Colour

Four surfaces, three text roles, three colour *domains* that never mix.

### Surfaces

| Token | Value | Use |
| --- | --- | --- |
| `--c-canvas` | `#050B14` | app background, page behind panels |
| `--c-panel` | `#0A1421` | panel / card body |
| `--c-raised` | `#101C2C` | inset blocks, score strips, segmented controls |
| `--c-overlay` | `#16263A` | floating cards over the map |

### Lines and text

| Token | Value | Use |
| --- | --- | --- |
| `--c-line` | `#16283A` | default border, panel edge, rule |
| `--c-line-strong` | `#24405A` | floating containers over the canvas |
| `--c-text-primary` | `#E9F3FC` | titles, values |
| `--c-text-secondary` | `#A9BECE` | labels, list text |
| `--c-text-tertiary` | `#71889B` | hints, captions, units |
| `--c-text-inverse` | `#04121C` | text on a filled accent button |

### Three domains, one rule each

1. **Severity (`--sev-*`) means "how bad".** Nothing else uses these hues.
2. **State (`--state-*`) means "what the process is doing".** Separate hue
   space from severity so a green dot can never be misread as a low-severity
   event.
3. **Accent (`--c-accent`) is interactive chrome only.** Buttons, focus,
   selection, the active nav item. Never a data value.

### Contrast (WCAG 2.1, computed)

All pairs pass AA. Ratios vs. each surface:

| Foreground | canvas | panel | raised | row-hover |
| --- | --- | --- | --- | --- |
| `--c-text-primary` #E9F3FC | 17.56 | 16.47 | 15.26 | 14.68 |
| `--c-text-secondary` #A9BECE | 10.28 | 9.64 | 8.94 | 8.59 |
| `--c-text-tertiary` #71889B | 5.35 | 5.02 | 4.65 | 4.47 |
| `--c-accent` #42C9FF | 10.36 | 9.72 | 9.01 | 8.66 |

Severity and state hues on panel `#0A1421` (≥3.0 needed for UI, ≥4.5 for text):

| Band | Value | Ratio |
| --- | --- | --- |
| Critical | `#FF5D73` | 6.23 |
| High | `#FF9F45` | 9.07 |
| Moderate | `#F5D06B` | 12.44 |
| Low | `#4CC9F0` | 9.62 |
| Minimal | `#7C8FA3` | 5.56 |
| Unassessed | `#44586B` | — (never text) |

Unassessed is deliberately **below** the text threshold: "we have no severity"
must never look like a confident grey verdict, and it is only ever used as a
marker fill, never for a label.

> Note: the app currently ships `#ffd166` for moderate — 16 occurrences, the
> single most repeated literal in the codebase. `#F5D06B` is the same hue
> family, moved two steps brighter so it still passes AA on `--c-raised`.

---

## 3. Typography

Two families, both already in the product's intent:

- **Inter** — UI and prose. Loaded from `@fontsource/inter`; today the CSS
  references Inter but nothing loads it, so most users see the system fallback.
- **IBM Plex Mono** — every number the operator compares: scores, counts,
  coordinates, timestamps, time deltas. Tabular figures stop values from
  jittering as they update.

| Style | Size / line | Weight | Tracking | Use |
| --- | --- | --- | --- | --- |
| display | 30 / 36 | 600 | −0.4 | map title, hero metric |
| h1 | 23 / 30 | 600 | −0.3 | view title |
| h2 | 16 / 23 | 600 | −0.1 | panel title |
| h3 | 14 / 20 | 600 | 0 | sub-section |
| body | 13 / 20 | 400 | 0 | panel prose |
| bodySm | 12 / 18 | 400 | 0 | list secondary line |
| label | 11 / 15 | 500 | 0.2 | form labels, chips |
| eyebrow | 10 / 13 | 600 | **1.4** | section kicker (uppercase) |
| mono | 11 / 16 | 400 | 0.2 | IDs, coordinates, ages |
| metricLg | 30 / 34 | 600 | −0.8 | stat-tile value |

Rules:

- **One eyebrow per section**, uppercase, letter-spaced, tertiary colour. The
  current UI uses it well in `ws-panel`; extend it, don't replace it.
- **Numbers are mono.** Any value an analyst compares across rows is mono and
  right- or end-aligned.
- Never below 10px for anything a user must read; 8.5px is reserved for
  column headers and unit suffixes in dense tables.

---

## 4. Space, radius, layout

- **Space**: 4 / 8 / 12 / 16 / 24 / 32 / 48. Panel padding is 16–18; section
  gap 16; card gap 12.
- **Radius**: 6 (chips, small controls), 10 (panels, buttons), 14 (floating
  cards), pill for badges.
- **Layout**: header 56 (was 52), rail 64 collapsed / 216 expanded (was 68 /
  218), intelligence panel 360 (unchanged), gutter 20–24.

### The five layout invariants the mockups follow

1. The rail starts **below** the header (a shared corner makes the brand read
   as part of the rail).
2. The intelligence panel spans the full height under the header, with its own
   footer; the map column never draws underneath it.
3. The events drawer sits below the timeline and ends where the panel footer
   begins.
4. Every map column has an explicit width; nothing is positioned by estimate.
   Text widths are measured from real font metrics (`textWidth()` in
   `src/svgkit.js`), which is also what makes the Figma import align.
5. Nothing overlaps a section boundary. If a list needs more rows than the
   panel holds, show fewer rows and an explicit "5 of 14 shown" — never clip.

---

## 5. Component rules

| Component | Rule |
| --- | --- |
| `Stat` tile | eyebrow label (9.5/600/1.1), value (26/600), hint (10). Optional 2.5px severity bar on the left edge only when the stat *is* a severity count. |
| `Badge` | 18px pill, outline by default, filled only for severity. Never a filled badge for a non-severity tone. |
| `Meter` | 3–4px track, radius = half height, one fill colour. Never a gradient — gradients imply a scale the data may not have. |
| `Explain` | Collapsed by default. The intelligence panel keeps a single "How this was scored" disclosure, never two. |
| `Chip` | Dashed border when the filter is at its default value, solid accent tint when actively filtering. |
| Empty / error / partial | Three distinct visuals. An empty result is never rendered as zeros; an unavailable provider is never rendered as an empty list. |
| Icons | 16px box, 1.5px stroke, round caps/joins, `currentColor`. Single set in `shell/icons.jsx`; **remove the Unicode glyph fallbacks from `workspaceNav.js`**. |

---

## 6. Migration plan (proposal — not applied)

Four low-risk steps, each independently shippable:

1. **Add the token file.** Drop `tokens.css` into `frontend/src/styles/`
   as `tokens.css` (it is a superset of today's file) and import it first in
   `index.css`. Existing names keep working — alias the old ones:
   `--cyan: var(--c-accent)` etc. *UI-only, LOW risk.*
2. **Kill the icon glyphs.** Make `navigationRail` accept an SVG component
   instead of `icon: "◍"`. `shell/icons.jsx` already has the set. *LOW.*
3. **Migrate one surface at a time**, highest-value first: `workspace.css`
   (42 literals) → `auth.css` (43) → `weather/*` (80). Swap literals for
   tokens; no layout changes. Capture screenshots before/after.
4. **Delete the legacy shell** (`Header`, `Footer`, `GlobalEventDashboard`,
   `EventList`, `StatsBar`) once the `NEEDS VERIFICATION` note in
   `docs/architecture/frontend-architecture.md` is resolved. *MEDIUM — needs
   human approval.*

Steps 1–3 are LOW risk under `docs/engineering/change-management.md`. Step 4
removes functionality and requires explicit approval per `AGENTS.md`.

---

## 7. Regenerating

```bash
cd docs/design
npm install                 # @resvg/resvg-js
npm run fonts               # optional: PNG previews only
npm run build               # svg/ + json/ + figma-plugin/code.js (+ preview/)
npm test                    # headless smoke test of the Figma plugin
npm run tokens              # tokens.css
```

`src/theme.js` is the only file to edit for a token change.

---

## 12. Faithful recreation vs. this design system

Two different things now live in this repo, and they must not be confused.

| | This design system | The faithful recreation |
| --- | --- | --- |
| Purpose | The product's intended design language | A copy of what the app renders today |
| Source | `src/theme.js` | `FIGMA-SCREEN-INVENTORY.md`, read from React + CSS |
| Files | `src/chrome.js`, `src/components.js`, `src/screens/{map,overview,investigation,login}.js` | `src/appShell.js`, `src/screens/{currentApp,appPages,components}.js` |
| Pages | `01-design-system`, `02-geoint-states`, `07-responsive` | `02-current-desktop`, `02-states`, `03-current-responsive`, `04-current-components` |
| Severity palette | `#FF5D73 …` (canonical) | Same values — the app's `palette.jsx` and `tokens.css` agree |
| Geometry | Header 56, rail 64/216 | Header **52**, rail **68/218**, drawer 232, sheet 72dvh |

### The one place they disagree

`MapView.jsx:974` hardcodes its own severity hexes in the map legend
(`#ff5d7a`, `#ff9f43`, `#ffd166`, `#36b8ff`, `#7d93a8`) instead of calling
`severityColour()`. Every badge elsewhere in the app uses the canonical values,
so the legend and the badge next to it are a few percent apart.

The recreation draws the legend as the app draws it. That is correct for a
faithful copy and wrong for the product. **The fix belongs in the application,
not in Figma** — replace those six literals with `severityColour()` — and is
recorded here rather than applied silently.

### Token values are shared, not duplicated

`src/theme.js` generates `tokens.css`, which the frontend imports first, and
`services/palette.jsx` mirrors for Three.js. `palette.test.jsx` fails the build
if they drift. The Figma paint styles are built from the same file. So a
severity colour changed in `theme.js` propagates to the app and to Figma in one
edit — the recreation inheriting those styles is not a coincidence.
