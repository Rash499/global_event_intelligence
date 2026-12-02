# Layout reference notes

Date: 2026-11-30
Purpose: **arrangement patterns only**. No code, branding, copy, assets or data
were taken from either site, and none of their features are implemented here.

Both pages were fetched successfully and returned rendered content, not just a
shell. Where something was not observable, it is marked as such rather than
guessed.

---

## insidegeopolitics.com

**What was observable:** full page text including the tour copy, the right-hand
tab labels, the filter bar labels and the key-development card.

### Arrangement observed

| Region | What sits there |
| --- | --- |
| Top | A slim bar holding only the brand. No navigation rail, no sidebar. |
| Centre | The globe is the **entire canvas**. Nothing frames it; the page *is* the globe. |
| Right | A narrow tabbed panel docked over the canvas. Four tabs: `LATEST EVENTS`, `COUNTRY PROFILES`, `ARMED CONFLICTS`, `ORGS & ALLIANCES`. |
| Bottom | A tour strip ("Follow the tour") with positional ticks and a pause control. |
| Above the globe, conditionally | A filter bar that appears **only when a country is open**: `Armed conflict`, `Key partners`, `Key adversaries`, `Top importers`, `Top exporters`, `Foreign bases`, `Nuclear range`. |
| Inside the panel | Event entries are dense: flags, pair labels, a two-word classification ("Development", "Escalation"), one-sentence summary, relative time, source link. |
| Detail | Selecting an entry opens an in-panel detail with sections: *What happened*, *What it means*, *Likely Geopolitical Impact*, *Geopolitical power index*. |

### Patterns worth taking (arrangement only)

1. **Full-bleed map, no chrome around it.** The globe touches the edges of the
   usable area. There is no card, frame or border between the map and the
   viewport.
2. **One dock, many tabs.** The right panel is a single fixed-width region whose
   content swaps by tab. The panel never moves or resizes when the tab changes,
   so the map never reflows.
3. **Filters are conditional, not permanent.** The filter bar exists only while
   a country context is active. That keeps the default state uncluttered.
4. **Dense panel rows.** Each list row carries flag, entity pair, class, summary,
   age and source on two or three lines. No large cards.
5. **Detail opens in place.** Drill-down stays inside the dock; the map keeps
   its camera.

### Not observable

- Breakpoint behaviour, mobile layout, and whether the dock is resizable: the
  page did not expose these in the fetched content. Not assumed.

---

## worldmonitor.app/dashboard

**What was observable:** the dashboard's rendered text including panel titles,
the region selector, the 2D/3D control, news rows with credibility labels, the
AI insight sections and source attribution.

### Arrangement observed

| Region | What sits there |
| --- | --- |
| Top | Region selector (`Select Region` with Global / Americas / MENA / Europe / Asia / Latin America / Africa / Oceania), zoom control, and a `2D`/`3D` toggle. |
| Header strip | A `Global Situation` title with a **live UTC timestamp** beside it. |
| Right | A scrolling stack of independent panels, each with its own header and collapse affordance: `World News` (with a `19 NEW` counter and `LIVE` badge), `AI Insights`, `World Brief`. |
| Left/overlay | A `Focus` control with `+`/`▾` stepping (noted as "Main" grouping). |
| Rows | News rows carry publisher, a `CRED 77` credibility figure, a consolidation hint (`Single publisher` vs `15 sources`), a category tag (`ALERT Diplomatic`) and relative age. |
| Footer of panels | Explicit provenance: "Generated 10m ago · newest source 0.4h old", then a numbered source list. |

### Patterns worth taking (arrangement only)

1. **Map plus docked data panels, in one workspace.** Panels are docked columns,
   not separate routes; the map stays mounted behind them.
2. **Reserved skeleton slots.** The copy describes "skeleton slots so panels
   don't jump while loading". The observable effect is that panel regions have
   fixed dimensions independent of their content.
3. **Counts and freshness as first-class chrome.** `19 NEW`, `CRED 77`,
   `newest source 0.4h old` sit in the panel header/row, not hidden in a detail
   view.
4. **Country context opens without leaving the dashboard.** Stated in the page's
   own description ("Country deep-dives ... without leaving the dashboard").
5. **Stacked, individually collapsible panels** rather than one tabbed region.
   This differs from insidegeopolitics' single tabbed dock; both are valid.

### Not observable

- Exact panel widths, dock resize behaviour, and mobile presentation (the page
  notes "Desktop only" for one feature, implying separate mobile treatment).
  Not assumed.

---

## Synthesis — what this means for GEI

The two references agree on the core arrangement and differ on one axis:

| Decision | insidegeopolitics | worldmonitor | GEI choice |
| --- | --- | --- | --- |
| Dock | one tabbed panel | stacked collapsible panels | **tabbed dock** (GEI already has `MapIntelPanel` as one region; tabs are cheaper than a panel manager) |
| Map framing | full-bleed | full-bleed | **full-bleed** |
| Filters | conditional | always present in a control bar | **existing filters only, in the map toolbar** |
| Detail | in tray | in tray | **in dock**, with the existing "open full investigation" action |

Both references confirm the brief's premise: the current GEI layout spends
vertical and horizontal space on shell chrome that a map-first product should
give to the canvas. GEI's rail (64px) and the aside (332px) are not the problem;
the problem is that Overview, Historical and the legacy dashboard are separate
full-page routes competing with the map rather than dock content.
