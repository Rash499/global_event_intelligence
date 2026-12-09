# INFORMATION_ARCHITECTURE.md

**Global Event Intelligence — navigation, hierarchy, journeys**
Verified against `origin/master` @ `3eecf80`. Cross-references: `DESIGN_AUDIT.md` §1 for the
route table, `SCREEN_DESIGN_SPECIFICATIONS.md` for per-screen detail.

---

## 1. What the architecture actually is

Three navigation mechanisms coexist, and any redesign has to account for all three:

1. **The rail** — 12 sections in 3 groups. Hard-capped at 12 by `workspaceNav.test.js:32`.
2. **The Analyse tab strip** — four destinations, repeated on every Analyse page. Exists because the
   rail is full.
3. **Overview buttons** — the only entry to `situations` and `cases`.

Plus a fourth, implicit one: **selection**. Event, country and weather detail routes are
reached by picking a thing, not by navigating.

```
Global Event Intelligence
├── Monitor
│   ├── Global Map            map          ← default page, full-bleed
│   ├── Overview              overview
│   │   ├── → Situations      situations   (button, no rail entry)
│   │   └── → Cases           cases        (button, no rail entry)
│   ├── Events                events
│   └── Alerts                alerts
├── Analyse                   ── AnalyseTabs strip on all four ──
│   ├── Analytics Overview    analytics    (Overview · 24H/7D/30D)
│   ├── Countries             countries
│   ├── Entities              entities
│   └── Historical            historical
├── Operate
│   ├── Reports               reports
│   ├── Providers             providers
│   ├── System                system
│   └── Evaluation            evaluation
└── Detail (no rail entry, reached by selection)
    ├── Event Investigation   event/:id
    ├── Country               country/:code
    └── Weather brief         weather-detail  (hash: #/map?mode=weather)
```

---

## 2. Grouping rationale

| Group | Question it answers | Members |
| --- | --- | --- |
| **Monitor** | *What is happening now?* | map, overview, events, alerts |
| **Analyse** | *What does it mean, over time and place?* | analytics, countries, entities, historical |
| **Operate** | *Is the machine healthy?* | reports, providers, system, evaluation |

The grouping is sound and should be preserved. It maps to three distinct user intents rather
than to implementation modules, which is the correct test.

Two misfits:

- **`reports` sits in Operate** but is an analytical output, not operations. Defensible (reports are generated artefacts), but a user looking for "reports" will scan Analyse first.
- **`situations` and `cases` belong in Analyse conceptually** — they are the deepest analytical surfaces — but sit outside the rail entirely.

---

## 3. The 12-section cap is a design constraint, not a detail

The cap is asserted by a test. It is worth stating what it forces:

- Two of seventeen routes cannot be rail items.
- The Analyse group had to invent its own tab strip.
- Every future page either joins a group or becomes link-only.

**This is a real constraint the design must respect** — drawing a 15-item rail would be
designing something the code will reject.

Three honest options, for a product decision (see `DESIGN_DECISIONS.md` D-1):

| Option | Effect | Cost |
| --- | --- | --- |
| A. Raise the cap to 14 and add `situations`/`cases` | Both become first-class; tab strip still needed | Changes a guard test; rail grows 17% |
| B. Keep the cap; add a persistent "Workspace" group in the rail with a flyout for situations/cases | Preserves test; adds one level | New interaction pattern |
| C. Keep the cap; move the two entry buttons from an Overview panel into the header as permanent actions | Smallest change; still button-based | Two workspaces stay second-class |

**The design does not choose.** It documents all three and designs the rail so any of them can
land without a re-layout (every group's rows are data-driven from `workspaceSections`).

---

## 4. User journeys

### J-1 GEOINT exploration (primary)

```
map ──filter──▸ markers narrow ──click──▸ event/:id ──▸ related event ──▸ event/:id
                                          │
                                          └──country link──▸ country/:code
```
- Entry: default page. Zero clicks to value.
- Exit: browser-back (hash) or `onBack`.
- **Break:** `event → country → event` cannot return to the first event in-app (F-03).

### J-2 Period analysis

```
analytics (24H) ──change period──▸ 30D ──row drill──▸ historical / countries
```
- Entry: rail or Analyse tab.
- **Strength:** the baseline chip says "—" rather than 0 when no comparison window exists.
- **Break:** the drill destination is a different group with a different nav model.

### J-3 Country comparison

```
countries ──select row──▸ indicator breakdown ──▸ event list ──▸ event/:id
```
- Now explicit: table caption states the outcome, link is per row, empty state instructs.

### J-4 Situation / case investigation

```
overview ──"Open situations"──▸ situations ──merge/split/note──▸ member event
        └──"Open cases"──────▸ cases ──add item──▸ event/situation/entity/claim
```
- **Two clicks deep from a page that is itself one click deep**, with no rail presence.
  This is the weakest journey in the product (F-02).

### J-5 Alert triage

```
alerts (status=new) ──▸ row ──▸ related event
```
- Status filter carries counts in the eyebrow. Good.

### J-6 System administration

```
providers ──▸ system ──▸ evaluation
```
- All read-only. No journey through mutation exists, and none is proposed.

---

## 5. Navigation improvements (proposed)

Each is an **improvement to existing capability**, except where marked.

### N-1 View-head trail — P1

A single-line trail in the page head: `Global Map › Event 1284 › Japan`.

- Uses existing `WorkspaceHeader` eyebrow slot.
- Replaces the current back-only affordance.
- Fixes J-1's dead end without touching the reducer beyond a visited stack.
- Cost: small. No new route.

### N-2 One "you are here" signal per surface — P1

The rail currently highlights `analytics`/`countries`/`entities`/`historical` *and* the tab
strip highlights the same page. Keep both, but change what they mean:

- **Tab strip** = which Analyse page (page identity, carries purpose text).
- **Rail** = which group is current. The group label is the active item; member pages are not individually highlighted.

This removes the duplicate signal and makes the tab strip the sole page indicator inside
Analyse.

### N-3 Make the two link-only pages permanent — P1

See §3. Whichever option lands, the buttons should not live inside a content panel that can
scroll out of view.

### N-4 Hash parity for weather — P2

`weather-detail` has no hash of its own. Either accept it (a brief is transient) or give it
`#/weather/:id`. Currently a shared link silently lands on the map.

### N-5 Command palette as the escape hatch — P2 (already exists)

`CommandPalette` is mounted and keyboard-reachable. It is the natural answer to a capped rail:
the rail carries the 12 most-used, the palette carries all 17. Documentation should say so;
today the palette is undocumented as the completeness mechanism.

---

## 6. Screen relationships

- **Map is the hub.** 5 of 17 routes are reachable from it (event, country, weather, plus rail).
- **Overview is the only hub for `situations`/`cases`** — a single point of failure.
- **Analyse pages are peers**, linked only by the tab strip; there is no cross-link from
  Analytics to Countries beyond a drill action.
- **Operate pages are independent**, which is correct — they share no data.

---

## 7. Open decisions

| ID | Question | Blocks |
| --- | --- | --- |
| **D-1** | Which of the three options in §3 for `situations`/`cases`? | Any rail redesign |
| **D-2** | Is weather brief linking a supported use case? | Whether to add a hash |
| **D-3** | Should `reports` move from Operate to Analyse? | Group rebalance; low impact |

None of these is guessed at in the design. Where the rails are drawn, they are drawn as data,
so all three remain available.
