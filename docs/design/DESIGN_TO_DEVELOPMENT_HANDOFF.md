# DESIGN → DEVELOPMENT HANDOFF

**Date:** 2026-11-30
**Audience:** whoever maintains `frontend/` and `backend/`.
**Scope note:** none of these were fixed. Every item below is an application change, and
the design brief forbids me from touching application code. They are recorded with exact
file, line, current value and required value so each is a small, unambiguous change.

---

## Priority 1 — the map legend disagreeing with the map

### H-01 · Six hardcoded hexes in the map legend

**File:** `frontend/src/components/globe/MapView.jsx:974`
**Problem:** the legend renders six literal colours that bypass the token system. Four of
them differ visibly from the palette every marker uses.

Measured against the map canvas `#071120`:

| Band | Token (correct) | App today | Max channel delta | Contrast on map |
| --- | --- | --- | --- | --- |
| Critical | `#FF5D73` | `#ff5d7a` | 7 | 6.36 → 6.39 |
| High | `#FF9F45` | `#ff9f43` | 2 | 9.28 → 9.27 |
| Moderate | `#F5D06B` | `#ffd166` | 10 | 12.72 → 13.12 |
| Low | `#4CC9F0` | `#36b8ff` | 22 | 9.84 → **8.52** |
| Minimal | `#7C8FA3` | `#7d93a8` | 5 | 5.69 → 5.96 |
| Unassessed | `#6A8199` | `#4b5f73` | 38 | 4.70 → **2.87** |

**Why this matters:** the legend is the key to the map. If the key's swatch is not the
marker's colour, the analyst is reading a legend that lies. Low and Moderate are the two
that shift enough to notice side by side.

**Required:** replace the six literals with token lookups. One line, six substitutions.

---

### H-02 · Unassessed fails contrast outright

**Files:** `MapView.jsx:974`, `useWeatherPoints.jsx:5-8`, `CountryMiniMap.jsx:30-34`
**Problem:** `#4b5f73` measures **2.87:1** against the map canvas. WCAG 2.2 SC 1.4.11
requires **3:1** for a graphical object needed to understand content.

**Why this matters:** unassessed markers are the events *nobody has scored yet* — often
the newest or least-processed ones. On a dark screen at low brightness they are very
nearly invisible. They are also the population an analyst most needs to triage.

**Required:** `#6A8199` (4.70:1). This is a design-system value, not a preference.

---

### H-03 · The weather layer keeps a fifth copy of the ramp

**File:** `frontend/src/components/globe/useWeatherPoints.jsx:5-8`
**Problem:** the weather severity ramp is defined inline rather than derived from the
severity palette.

**Required:** import the shared ramp. If the weather layer is deliberately a different
ramp (it encodes a different quantity), say so in a comment and move it to a named export
so it stops looking like drift.

---

### H-04 · A stray severity hex in CSS

**File:** `frontend/src/styles/dashboard/country.css:227`
**Problem:** `--stat-accent: #ff5d7a` — the same wrong red, in CSS this time.

**Required:** `var(--sev-critical)` or the literal `#FF5D73`.

---

## Priority 2 — one word for one concept

### H-05 · API says `"unknown"`, UI says `"Unassessed"`

**File:** `backend/app/intelligence/severity.py:99`

```python
def severity_label(score: float | None) -> str:
    if score is None:
        return "unknown"
```

**Problem:** the interface calls this state **Unassessed** and explains it explicitly
("Unassessed means no severity was recorded for the event. It is not low." —
`CountriesView.jsx:283`). The API's wire value is `"unknown"`.

**Why this matters:** two words for one concept means every new client has to learn the
mapping, and any client that doesn't will render "unknown" next to a hollow marker and
leave the user guessing whether the event is unscored or the request failed.

**Required — pick one, deliberately:**

- **Option A (preferred):** change the wire value to `"unassessed"` and keep the UI text.
  Cleaner, but it is a contract change — check every consumer.
- **Option B:** keep `"unknown"` on the wire and map it explicitly in one place in the
  frontend, with a comment naming the mismatch.

Do not do both silently.

---

## Priority 3 — token corrections in the app

### H-06 · `sevUnassessed` value

`#54697C` → `#6A8199` in `theme.js`, `tokens.css`, `palette.jsx`.
3.25:1 → 4.59:1. The design system already uses the new value.

### H-07 · `lineStrong` value, and a new `lineSoft`

`#24405A` → `#416B90` (1.72:1 → 3.29:1, clearing SC 1.4.11).

Add `lineSoft: #2E5170` for **decorative rules only** — documented as non-conforming so
nobody reaches for it as a control boundary.

**Consequence to check:** every border that is the *sole* boundary of an interactive
control must move to `lineStrong`. Borders that are purely decorative should move to
`lineSoft`, not stay on the old value, or they will now look too heavy.

### H-08 · Light-theme border

`#7C93AA` → `#758CA3` (2.98:1 → 3.27:1). Only relevant if the light theme ships.

---

## Priority 4 — structural suggestions, not defects

### H-09 · Four call sites should share one palette module

Once H-01 through H-04 are fixed, four files will still each hold their own copy of the
ramp. The durable fix is a single module exporting the six bands, imported everywhere.

`frontend/src/services/palette.jsx` already exists and already matches the tokens. It is
the natural home.

### H-10 · `severity_label` thresholds are duplicated

`backend/app/intelligence/severity.py:24` defines the cut-offs (8.5 / 6.5 / 4.5 / 2.5 /
0.0). The frontend re-implements the same thresholds to colour a marker.

**Risk:** change the backend cut-offs and the map colours silently disagree with the
labels. The design's `BANDS` array mirrors the backend exactly and is annotated as doing
so — but it is a mirror, not a source.

**Suggestion:** expose the thresholds in the events payload, or generate the frontend
constants from the backend.

---

## What the design side has already done

These are complete and need no development action:

| Done | Where |
| --- | --- |
| Single severity palette defined, six bands matching backend cut-offs | `02b-geoint-severity`, `src/theme.js` |
| Colour never the only cue — band spelled out, Unassessed hollow | all severity surfaces |
| 65 contrast pairs measured across both themes | `scripts/check-contrast.mjs` |
| Focus rings specified on four surfaces and over the map | `01c-focus-motion` |
| Reduced-motion equivalents for six animations | `01c-focus-motion` |
| Eight viewports, reflowed from the app's real breakpoints | `07b-viewports` |
| Token hierarchy in three tiers with documented names | `01b-foundations` |
| 49 component variants covering all six states | `04-current-components` |

---

## Verification you can run

```bash
cd docs/design
npm test
```

Six gates: contrast (65 pairs), overflow (22 frames), page coverage (22/22), prototype
graph (62 hotspots), text layout (2,185 nodes), documentation consistency. All must pass.

If a token value changes in `src/theme.js`, `check-contrast.mjs` will fail the build if
the new value drops below its threshold. That is the point.
