/**
 * The three Analyse-group screens that had no faithful frame.
 *
 * Analytics Overview, Situations and Cases are all routable on the current
 * build. Analytics is a rail item and an Analyse tab; Situations and Cases are
 * routable but sit outside the rail (the rail is guard-capped at 12), reached
 * from buttons on Overview.
 *
 * Each screen is drawn at 1512x982, matching `02-current-desktop`, so the set
 * can be compared side by side with the other thirteen.
 */
import { C, APP, MONO } from "../appShell.js";
import { g, rect, text } from "../svgkit.js";
import {
  analyticsScreenFaithful, situationsScreenFaithful, casesScreenFaithful,
} from "./currentApp.js";

const W = 1620;
const PAD = 64;
const CAP = 46;
const SCALE = 0.74;

function screenFrame(x, y, { name, caption, route, view, node, note = null }) {
  const w = Math.round(APP.desktopW * SCALE);
  const h = Math.round(APP.desktopH * SCALE);
  return g({ name }, [
    text(route, x, y + 12, { family: MONO, size: 9, fill: C.accent }),
    text(name, x, y + 30, { size: 13, weight: 600, fill: C.textPrimary }),
    text(`${view} · ${caption}`, x, y + 44, { size: 9.5, fill: C.textTertiary }),
    rect(x - 1, y + CAP - 1, w + 2, h + 2, { rx: 3, fill: "none", stroke: C.lineStrong, "stroke-width": 1 }),
    g({ name: `${name} screen`, transform: `translate(${x} ${y + CAP}) scale(${SCALE})` }, [node]),
    ...(note ? [text(note, x, y + CAP + h + 20, { size: 9.5, fill: C.stateWarn })] : []),
  ]);
}

export function analyseScreensPage() {
  const parts = [];
  let y = 96;

  parts.push(text("08b · Analyse — Overview, Situations, Cases", PAD, y, { size: 30, weight: 600, ls: -0.4, fill: C.textPrimary }));
  parts.push(text("The three Analyse-group screens that had no faithful frame. All three are routable on the current build.",
    PAD, y + 28, { size: 12.5, fill: C.textSecondary }));
  parts.push(rect(PAD, y + 46, 96, 3, { rx: 1.5, fill: C.accent }));
  y += 92;

  parts.push(text("FAITHFUL RECREATION · 1512 × 982, drawn from each view's own JSX. Not a redesign.", PAD, y, {
    size: 9.5, weight: 500, fill: C.stateWarn,
  }));
  y += 34;

  const colW = Math.round(APP.desktopW * SCALE);

  // Row 1: Analytics + Situations
  parts.push(screenFrame(PAD, y, {
    name: "Analytics Overview",
    caption: "period-scoped aggregates, previous-window baseline",
    route: "case 「analytics」 · rail: Analyse › Analytics Overview",
    view: "AnalyticsOverviewView",
    node: analyticsScreenFaithful({}),
  }));
  parts.push(screenFrame(PAD + colW + 48, y, {
    name: "Situations",
    caption: "events developing together, linked not merged",
    route: "case 「situations」 · no rail entry; Overview › Open situations",
    view: "SituationsView",
    node: situationsScreenFaithful({}),
  }));
  y += CAP + Math.round(APP.desktopH * SCALE) + 64;

  // Row 2: Cases + the IA note
  parts.push(screenFrame(PAD, y, {
    name: "Investigation cases",
    caption: "analyst-owned references to live intelligence",
    route: "case 「cases」 · no rail entry; Overview › Open cases",
    view: "CasesView",
    node: casesScreenFaithful({}),
  }));

  const nx = PAD + colW + 48;
  let ny = y;
  parts.push(text("WHY THESE TWO HAVE NO RAIL ITEM", nx, ny + 12, { size: 9, weight: 600, ls: 1.4, fill: C.stateAi }));
  ny += 30;
  [
    "workspaceNav.test.js:32 asserts the rail holds at most 12 sections.",
    "There are exactly 12. Situations and cases are routable and appear in the hash router, but have no rail entry.",
    "Both are reached from a button inside an Overview panel — two clicks deep, from a page that is itself one click deep.",
    "They are the deepest analytical surfaces in the product: situations merge/split with audited corrections, cases hold live references. Being link-only is a navigation defect, not a statement of importance.",
  ].forEach((line, i) => {
    const ly = ny + i * 54;
    parts.push(rect(nx, ly - 8, 3, 40, { rx: 1.5, fill: C.stateAi }));
    parts.push(text(line, nx + 16, ly + 8, { size: 10, fill: C.textSecondary }));
  });
  ny += 4 * 54 + 16;

  parts.push(text("OPEN DECISION D-1", nx, ny, { size: 9, weight: 600, ls: 1.4, fill: C.stateWarn }));
  ny += 18;
  [
    "A  raise the cap to 14 and add both to the rail",
    "B  keep the cap, add a flyout group",
    "C  keep the cap, move both actions to the header",
  ].forEach((opt, i) => {
    parts.push(text(opt, nx + 8, ny + i * 20, { size: 10, fill: C.textTertiary }));
  });
  ny += 3 * 20 + 18;
  parts.push(text("The design does not choose. The rail is data-driven, so any of the three lands without a re-layout.",
    nx, ny, { size: 9.5, fill: C.textTertiary }));

  y += CAP + Math.round(APP.desktopH * SCALE) + 60;

  parts.push(text("These frames close the largest coverage gap in the file: 13 of 17 routes had a faithful screen, now 16. The weather brief remains the only route with no frame.",
    PAD, y, { size: 10, fill: C.textTertiary }));

  return g({ name: "Analyse screens" }, parts);
}
