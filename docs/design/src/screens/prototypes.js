/**
 * Page 8 — Interactive Prototypes.
 *
 * Two things live here:
 *  1. A diagram of the wired flows, so a reviewer can see the graph before
 *     clicking through it.
 *  2. Real entry points: each card is a hotspot into the frame it names, so
 *     Presentation mode can start from this page.
 *
 * The prototype itself is wired on page 2 (the nine workspace states). This
 * page documents it and provides a launch pad — it does not duplicate it.
 */
import { TOKENS as T } from "../theme.js";
import { g, rect, text, eyebrow, rule, icon, circle, path, line, section, hotspot, textWidth } from "../svgkit.js";
import { eventColumns } from "../workspace.js";

const FLOWS = [
  {
    n: "01",
    title: "Open the workspace",
    steps: ["App shell", "2.1 Default"],
    from: "2.1 Default",
    note: "Default state: nothing selected, panel explains how to read the map.",
  },
  {
    n: "02",
    title: "Select an event on the map",
    steps: ["2.1 Default", "2.2 Event selected"],
    from: "2.2 Event selected",
    note: "Marker click opens the callout; the panel fills with the event's intelligence.",
  },
  {
    n: "03",
    title: "Select an event from the list",
    steps: ["2.1 Default", "2.2 Event selected"],
    from: "2.2 Event selected",
    note: "Any list row is a 30px hit target; the map recentres on selection.",
  },
  {
    n: "04",
    title: "Open the intelligence panel",
    steps: ["2.2 Event selected", "2.8 Expanded panel"],
    from: "2.8 Expanded panel",
    note: "The expand control widens the panel to 460px and reveals the evidence trail.",
  },
  {
    n: "05",
    title: "Apply map filters",
    steps: ["2.1 Default", "2.3 Multiple filters"],
    from: "2.3 Multiple filters",
    note: "Five active filters, visible counts, and the map dims non-matching markers.",
  },
  {
    n: "06",
    title: "Reach an empty result",
    steps: ["2.3 Multiple filters", "2.4 Empty results"],
    from: "2.4 Empty results",
    note: "The query is echoed back with one way out; never a blank screen.",
  },
  {
    n: "07",
    title: "Change the timeline window",
    steps: ["2.1 Default", "2.9 Timeline focused"],
    from: "2.9 Timeline focused",
    note: "Dragging the handles re-filters the map and states the exact window.",
  },
  {
    n: "08",
    title: "Switch map layers",
    steps: ["2.1 Default", "2.3 Multiple filters"],
    from: "2.3 Multiple filters",
    note: "Layer panel opens over the map with real on/off state per layer.",
  },
  {
    n: "09",
    title: "Enter and exit fullscreen",
    steps: ["2.1 Default", "2.7 Fullscreen map", "2.1 Default"],
    from: "2.7 Fullscreen map",
    note: "Chrome collapses; toolbar, legend and selection survive. Esc restores.",
  },
  {
    n: "10",
    title: "Event → investigation",
    steps: ["2.2 Event selected", "3.1 Event Investigation"],
    from: "3.1 Event Investigation",
    note: "Cross-page: the panel's primary action opens the investigation screen.",
  },
  {
    n: "11",
    title: "Loading and error",
    steps: ["2.1 Default", "2.5 Initial loading", "2.6 Load error"],
    from: "2.6 Load error",
    note: "Both states keep the user's filters and name the failing service.",
  },
];

function flowCard(x, y, w, flow) {
  const h = 132;
  const parts = [
    rect(x, y, w, h, { rx: 10, fill: "#0A1421", stroke: T.colour.line, "stroke-width": 1 }),
    text(flow.n, x + 16, y + 24, { family: "IBM Plex Mono", size: 10, weight: 600, fill: T.colour.accent }),
    text(flow.title, x + 42, y + 24, { size: 12.5, weight: 600, fill: T.colour.textPrimary }),
  ];

  // Step chain
  let cx = x + 16;
  flow.steps.forEach((step, i) => {
    const sw = textWidth(step, { size: 9.5, weight: 500 }) + 16;
    parts.push(rect(cx, y + 38, sw, 22, { rx: 6, fill: i === 0 ? T.colour.panel : T.colour.accentSoft, stroke: i === 0 ? T.colour.line : "rgba(66,201,255,0.4)", "stroke-width": 1 }));
    parts.push(text(step, cx + 8, y + 52, { size: 9.5, weight: 500, fill: i === 0 ? T.colour.textSecondary : T.colour.accent }));
    cx += sw;
    if (i < flow.steps.length - 1) {
      parts.push(path(`M${cx + 4} ${y + 49}h8M${cx + 10} ${y + 46}l3 3-3 3`, { stroke: T.colour.textTertiary, "stroke-width": 1.2, fill: "none" }));
      cx += 18;
    }
  });

  // Note, wrapped to two lines
  const words = flow.note.split(" ");
  const lines = [];
  let line = "";
  for (const word of words) {
    const cand = line ? `${line} ${word}` : word;
    if (textWidth(cand, { size: 9.5 }) > w - 32 && line) {
      lines.push(line);
      line = word;
    } else line = cand;
  }
  if (line) lines.push(line);
  lines.slice(0, 2).forEach((ln, i) => parts.push(text(ln, x + 16, y + 82 + i * 14, { size: 9.5, fill: T.colour.textTertiary })));

  parts.push(rect(x + 16, y + h - 26, 1, 1, { fill: "none" }));
  parts.push(icon("arrowRight", x + w - 28, y + 18, { size: 13, colour: T.colour.accent }));
  parts.push(text("Start here", x + w - 46, y + h - 14, { size: 8.5, weight: 500, fill: T.colour.textTertiary, anchor: "end" }));
  return g({}, parts);
}

export function prototypesPage() {
  const parts = [];

  parts.push(text("8 · Interactive Prototypes", 64, 78, { size: 30, weight: 600, ls: -0.4, fill: T.colour.textPrimary }));
  parts.push(text("Eleven flows. Each card is a launch point — click it in Presentation mode to start the flow at its target.", 64, 106, { size: 13, fill: T.colour.textSecondary }));
  parts.push(rect(64, 126, 96, 3, { rx: 1.5, fill: T.colour.accent }));

  parts.push(rect(64, 148, 1400, 62, { rx: 10, fill: "rgba(66,201,255,0.06)", stroke: "rgba(66,201,255,0.24)", "stroke-width": 1 }));
  parts.push(icon("arrowRight", 84, 168, { size: 16, colour: T.colour.accent }));
  parts.push(text("How to use this page", 110, 175, { size: 11.5, weight: 600, fill: T.colour.accent }));
  parts.push(text("Open Presentation (▶). Click any card to jump to its target frame. From there, every marker, list row, chip, toolbar control and panel action is a working link.", 110, 194, { size: 10, fill: T.colour.textSecondary }));

  const COLS = 3;
  const CW = 460;
  const GAP = 24;
  FLOWS.forEach((flow, i) => {
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    const x = 64 + col * (CW + GAP);
    const y = 240 + row * (132 + GAP);
    parts.push(flowCard(x, y, CW, flow));
  });

  const rows = Math.ceil(FLOWS.length / COLS);
  const listEnd = 240 + rows * (132 + GAP);

  // Wire inventory: what is actually connected, so nothing is claimed
  parts.push(rect(64, listEnd + 24, 1400, 250, { rx: 12, fill: "#0A1421", stroke: T.colour.line, "stroke-width": 1 }));
  parts.push(text("Wired interactions", 88, listEnd + 54, { size: 14, weight: 600, fill: T.colour.textPrimary }));
  parts.push(text("Every link below exists as a Figma reaction on an invisible hotspot frame.", 88, listEnd + 74, { size: 10, fill: T.colour.textTertiary }));

  const wires = [
    ["Map marker", "2.2 Event selected", "49 hotspots across 9 frames"],
    ["Event list row (×4)", "2.2 Event selected", "row-level hit area, 30px"],
    ["Panel expand / collapse", "2.8 Expanded panel · 2.1 Default", "panel width is a parameter"],
    ["Filter chip row", "2.3 Multiple filters", "applies the five-filter state"],
    ["Timeline strip", "2.9 Timeline focused", "focus + playback state"],
    ["Fullscreen control", "2.7 Fullscreen map", "enter; Esc-equivalent returns"],
    ["Retry / simulate failure", "2.5 Loading · 2.6 Load error", "state coverage"],
    ["Card on this page", "target frame", "11 launch points"],
  ];
  wires.forEach((w, i) => {
    const y = listEnd + 100 + i * 18;
    parts.push(text(w[0], 88, y, { size: 10, weight: 500, fill: T.colour.textSecondary }));
    parts.push(text(w[1], 400, y, { size: 10, fill: T.colour.accent }));
    parts.push(text(w[2], 760, y, { size: 9.5, fill: T.colour.textTertiary }));
  });

  // Hotspots live inside one named section so the importer creates them as a
  // single hidden frame group rather than 11 loose layers.
  parts.push(section("Prototype launch pad", 0, 0, PROTOTYPES_BOUNDS.w, PROTOTYPES_BOUNDS.h, prototypesHotspots()));
  return g({}, parts);
}

export function prototypesHotspots() {
  const out = [];
  const COLS = 3;
  const CW = 460;
  const GAP = 24;
  FLOWS.forEach((flow, i) => {
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    const x = 64 + col * (CW + GAP);
    const y = 240 + row * (132 + GAP);
    out.push(hotspot(`Flow ${flow.n} · ${flow.title}`, x, y, CW, 132, flow.from));
  });
  return out;
}

export const PROTOTYPES_BOUNDS = { w: 1528, h: 1560 };
