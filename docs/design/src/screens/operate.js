/**
 * Operate workspace and Alerts, at full fidelity, with states.
 *
 * The brief asks for one page per workspace (its pages 6, 8). Those workspaces
 * are already recreated at 1512x982 on `02-current-desktop`; re-drawing them
 * here would be exactly the duplication the brief warns against in §12.
 *
 * What is genuinely missing is STATE COVERAGE per workspace: every screenshot
 * on the desktop page is a happy path. This page adds, for the Operate group
 * and Alerts, the loading, empty and error states that the components support
 * but no frame had ever shown for these six screens.
 *
 * All frames are faithful recreations of existing views. Nothing here is a
 * redesign and nothing here is proposed functionality.
 */
import { C, APP, MONO } from "../appShell.js";
import { g, rect, text, section } from "../svgkit.js";
import { TOKENS as T } from "../theme.js";
import {
  providersScreenFaithful, reportsScreenFaithful, systemScreenFaithful,
  evaluationScreenFaithful, alertsScreenFaithful,
} from "./currentApp.js";
import { stateOverlay, loadingOverlay, errorOverlay } from "../workspace.js";

const W = 64 + Math.round(1512 * 0.5) + 32 + 3 * (620 + 32) + 64;
const PAD = 64;
const CAP = 52;
const SCALE = 0.5;
/** States are shown as a 1:1 crop of the centre, where the overlay actually sits. */
const CROP_W = 620;
const CROP_H = 260;
/**
 * The overlays centre at roughly y=490-510 on a 982 tall screen. Cropping tight
 * around that avoids showing a populated list behind an "empty" message, which
 * would misrepresent what the app actually renders.
 */
const CROP_CY = 370;
const CROP_CX = 300;

/**
 * The region the overlay covers, in screen coordinates. It is painted opaque
 * before the overlay is drawn: in the real app an empty or failed list has no
 * rows, so leaving populated rows visible behind the message would be a lie
 * about what the product renders.
 */
const MASK = { x: 90, y: 250, w: 760, h: 520 };

/** The overlay alone, drawn at screen coordinates, so it can be composited. */
function overlayFor(state) {
  const f = APP.desktopW;
  const h = APP.desktopH;
  if (state === "loading") return loadingOverlay(f, h);
  if (state === "error") return errorOverlay(f, h);
  if (state === "empty") {
    return stateOverlay(0, 120, f, h - 200, "empty", {
      title: "Nothing to show for this filter",
      body: ["The query returned no records.", "Widen the range or clear a filter."],
      action: "Clear filters",
    });
  }
  return g({}, []);
}

/**
 * A whole screen, scaled to fit the board.
 */
function screenFrame(x, y, { name, caption, route, state, node }) {
  const w = Math.round(1512 * SCALE);
  const h = Math.round(982 * SCALE);
  const tagW = 118;
  return {
    tag: "section",
    name,
    x,
    y,
    w,
    h: h + CAP,
    children: [
      text(route, 0, 12, { family: MONO, size: 9, fill: C.accent }),
      text(name, 0, 30, { size: 13, weight: 600, fill: C.textPrimary }),
      text(caption, 0, 44, { size: 9.5, fill: C.textTertiary }),
      rect(w - tagW, 4, tagW, 18, { rx: 4, fill: state.bg, stroke: state.fg, "stroke-width": 1 }),
      text(state.label, w - tagW / 2, 17, { size: 7.5, weight: 700, ls: 0.7, fill: state.fg, anchor: "middle" }),
      g({ name: `${name} screen`, transform: `translate(0 ${CAP}) scale(${SCALE})` }, [node]),
    ],
  };
}

/**
 * A 1:1 crop of a screen, positioned so the state overlay is in frame.
 *
 * Scale is the honest way to show a whole screen; it is the wrong way to show a
 * 14px label, which would render at 7px. The overlays are centred, so a crop of
 * the centre shows them at true size.
 */
function cropFrame(x, y, { name, caption, state, node, stateNode }) {
  const cx = CROP_CX;
  const cy = CROP_CY;
  const tagW = 118;
  return {
    tag: "section",
    name,
    x,
    y,
    w: CROP_W,
    h: CROP_H + CAP,
    children: [
      rect(-1, CAP - 1, CROP_W + 2, CROP_H + 2, { rx: 3, fill: "none", stroke: C.lineStrong, "stroke-width": 1 }),
      text("1:1 CROP", 0, 12, { family: MONO, size: 9, fill: C.textTertiary }),
      text(caption, 0, 30, { size: 12, weight: 600, fill: C.textPrimary }),
      rect(CROP_W - tagW, 4, tagW, 18, { rx: 4, fill: state.bg, stroke: state.fg, "stroke-width": 1 }),
      text(state.label, CROP_W - tagW / 2, 17, { size: 7.5, weight: 700, ls: 0.7, fill: state.fg, anchor: "middle" }),
      // `section` emits a real clip path, so the crop is genuinely bounded.
      section(`${name} crop`, 0, CAP, CROP_W, CROP_H, [
        g({ name: "screen offset", transform: `translate(${-cx} ${-cy})` }, [node]),
        // Mask the list body, then redraw the state at true size on top of it.
        rect(MASK.x, MASK.y, MASK.w, MASK.h, { fill: C.panel }),
        g({ name: "state", transform: `translate(${-cx} ${-cy})` }, [stateNode]),
      ]),
    ],
  };
}

const STATE_TAG = {
  default: { label: "DEFAULT", fg: C.textSecondary, bg: "rgba(169,190,206,0.08)" },
  loading: { label: "LOADING", fg: C.stateInfo, bg: "rgba(76,201,240,0.10)" },
  empty: { label: "EMPTY", fg: C.stateWarn, bg: "rgba(245,208,107,0.08)" },
  error: { label: "ERROR", fg: C.stateDanger, bg: "rgba(255,93,115,0.08)" },
};

/**
 * Wrap a faithful screen with a state overlay.
 *
 * The overlay helpers come from workspace.js, which is the same code the GEOINT
 * state gallery uses — so an error state here looks like an error state there.
 */
function withState(node, state) {
  if (state === "default") return node;
  const kids = node.children ? [...node.children] : [];
  const f = APP.desktopW;
  const h = APP.desktopH;
  if (state === "loading") kids.push(loadingOverlay(f, h));
  else if (state === "error") kids.push(errorOverlay(f, h));
  else if (state === "empty") {
    kids.push(stateOverlay(0, 120, f, h - 200, "empty", {
      title: "Nothing to show for this filter",
      body: ["The query returned no records.", "Widen the range or clear a filter."],
      action: "Clear filters",
    }));
  }
  return g({ name: node.name }, kids);
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export function operatePage() {
  const parts = [];
  let y = 96;

  parts.push(text("06 · Operate & Alerts — States", PAD, y, { size: 30, weight: 600, ls: -0.4, fill: C.textPrimary }));
  parts.push(text("Five Operate workspaces and Alerts, each shown in the states the components support but no frame had displayed for these screens.",
    PAD, y + 28, { size: 12.5, fill: C.textSecondary }));
  parts.push(rect(PAD, y + 46, 96, 3, { rx: 1.5, fill: C.accent }));
  y += 90;

  parts.push(text("FAITHFUL RECREATION · the default views are on 02-current-desktop at full size. These frames add the states.", PAD, y, {
    size: 9.5, weight: 500, fill: C.stateWarn,
  }));
  y += 34;

  const modules = [
    {
      route: "case 「reports」", name: "Reports", view: "ReportsView",
      caption: "Generated intelligence reports + export",
      build: reportsScreenFaithful,
    },
    {
      route: "case 「providers」", name: "Providers", view: "ProvidersView",
      caption: "Provider health and collection runs. Reports, does not create.",
      build: providersScreenFaithful,
    },
    {
      route: "case 「system」", name: "System", view: "SystemView",
      caption: "System status, configuration and data quality",
      build: systemScreenFaithful,
    },
    {
      route: "case 「evaluation」", name: "Evaluation", view: "EvaluationView",
      caption: "Classification, deduplication and scoring evaluation",
      build: evaluationScreenFaithful,
    },
    {
      route: "case 「alerts」", name: "Alerts", view: "AlertsView",
      caption: "Alert centre — rules and triggered alerts",
      build: alertsScreenFaithful,
    },
  ];

  const GAP = 32;

  for (const mod of modules) {
    const base = mod.build({});
    parts.push(text(mod.name.toUpperCase(), PAD, y, { size: 9, weight: 600, ls: 1.4, fill: C.textSecondary }));
    parts.push(text(`${mod.route} · ${mod.view}`, PAD + 150, y, { size: 9.5, fill: C.textTertiary }));
    y += 22;

    // Default: the whole screen, small enough to read as a layout.
    parts.push(screenFrame(PAD, y, {
      name: `${mod.name} / default`,
      caption: `${mod.caption}`,
      route: mod.route,
      state: STATE_TAG.default,
      node: base,
    }));

    // States: three 1:1 crops beside it, at the size the overlay really renders.
    ["loading", "empty", "error"].forEach((state, i) => {
      const x = PAD + Math.round(1512 * SCALE) + GAP + i * (CROP_W + GAP);
      parts.push(cropFrame(x, y, {
        name: `${mod.name} / ${state}`,
        caption: `${state[0].toUpperCase()}${state.slice(1)} state · list region`,
        state: STATE_TAG[state],
        node: base,
        stateNode: overlayFor(state),
      }));
    });

    const rowH = Math.max(Math.round(982 * SCALE), CROP_H) + CAP;
    y += rowH + 52;
  }

  parts.push(text("Each state above is produced by wrapping the one faithful screen — not by redrawing it with different content. A change to ReportsView changes all four frames.",
    PAD, y, { size: 9.5, fill: C.textTertiary }));
  y += 46;

  /* What the app supports, stated once rather than implied by pixels. */
  parts.push(text("SUPPORTED ACTIONS ON THESE SCREENS", PAD, y, { size: 9, weight: 600, ls: 1.4, fill: C.textSecondary }));
  y += 26;
  [
    ["Reports", "view, open, export where the view exposes it. No report authoring — reports are assembled from stored events."],
    ["Providers", "view health and runs. Configured server-side; this screen reports and does not create or disable."],
    ["System", "view status, config and data quality. No restart or mutation control."],
    ["Evaluation", "view results and comparisons. No re-run control."],
    ["Alerts", "view, acknowledge where the view exposes it, navigate to the related event."],
  ].forEach(([name, what], i) => {
    const ry = y + i * 26;
    parts.push(text(name, PAD, ry, { size: 9.5, weight: 600, fill: C.textSecondary }));
    parts.push(text(what, PAD + 130, ry, { size: 9.5, fill: C.textTertiary }));
  });
  y += 5 * 26 + 36;

  parts.push(rect(PAD, y, W - PAD * 2, 48, { rx: 8, fill: "rgba(139,124,255,0.06)", stroke: "rgba(139,124,255,0.30)", "stroke-width": 1 }));
  parts.push(text("No destructive or mutating control is drawn on these screens, because none exists in the application. Where the brief asks for confirmation dialogs, this design adds none — there is nothing to confirm.",
    PAD + 16, y + 29, { size: 10, fill: C.textSecondary }));
  y += 76;

  return g({ name: "Operate and Alerts states" }, parts);
}
