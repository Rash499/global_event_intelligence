/**
 * Focus and motion page.
 *
 * Two of the audit's High/Medium accessibility gaps live here:
 *
 *   A-04  Focus states existed in the component library but on no screen frame,
 *         so a reviewer could never see what keyboard focus looks like where it
 *         actually matters — over the map.
 *   A-05  No reduced-motion variant, though the app animates pulses, a spinner
 *         and panel transitions.
 *
 * This page draws both, at screen scale, and states the rule for each. It is the
 * page a developer opens when the question is "what happens when I press Tab?"
 * or "what happens under prefers-reduced-motion?".
 *
 * Everything here describes behaviour the CURRENT application either has or must
 * adopt. Nothing on this page claims a feature the app does not support.
 */
import {
  C, APP, MONO,
  text, rect, rule, circle, path, g, textWidth,
} from "../appShell.js";
import { TOKENS as T } from "../theme.js";

const W = 1640;
const PAD = 64;
const COL = W - PAD * 2;

/* ------------------------------------------------------------------ */
/* Focus                                                               */
/* ------------------------------------------------------------------ */

/**
 * A focus ring is drawn as two strokes: a canvas-coloured gap then the accent.
 * The gap is what makes the ring legible on any background — a single accent
 * stroke disappears where the accent is already the fill.
 */
function focusRing(x, y, w, h, { rx = 6 } = {}) {
  return g({ name: "Focus ring" }, [
    rect(x - 3, y - 3, w + 6, h + 6, { rx: rx + 3, fill: "none", stroke: C.canvas, "stroke-width": 2 }),
    rect(x - 1, y - 1, w + 2, h + 2, { rx: rx + 1, fill: "none", stroke: C.focus, "stroke-width": 2 }),
  ]);
}

/** A numbered step chip, used in the tab-order walkthrough. */
function stepChip(x, y, n) {
  return g({ name: `Tab step ${n}` }, [
    circle(x, y, 8, { fill: C.accent }),
    text(String(n), x, y + 3.5, { size: 9, weight: 700, fill: C.textInverse, anchor: "middle" }),
  ]);
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export function focusMotionPage() {
  const parts = [];
  let y = 96;

  parts.push(text("01c · Focus & Motion", PAD, y, { size: 30, weight: 600, ls: -0.4, fill: C.textPrimary }));
  parts.push(text("What keyboard focus looks like where it actually matters, and what happens under prefers-reduced-motion. Both were missing from every screen frame.",
    PAD, y + 28, { size: 12.5, fill: C.textSecondary }));
  parts.push(rect(PAD, y + 46, 96, 3, { rx: 1.5, fill: C.accent }));
  y += 96;

  /* ---------------- 1. The ring rule ---------------- */
  parts.push(text("1 · THE FOCUS RING", PAD, y, { size: 9, weight: 600, ls: 1.4, fill: C.textSecondary }));
  parts.push(text("Two strokes: a 2px canvas-coloured gap, then a 2px accent stroke. The gap is what keeps the ring visible on any surface.",
    PAD, y + 16, { size: 10.5, fill: C.textTertiary }));
  y += 48;

  // [label, card background, control fill, label colour]
  const ringDemos = [
    ["On canvas", C.canvas, C.raised, C.textPrimary],
    ["On panel", C.panel, C.raised, C.textPrimary],
    ["On an accent button", C.raised, C.accent, C.textInverse],
    ["On the map", "#071120", "rgba(66,201,255,0.16)", C.textPrimary],
  ];
  ringDemos.forEach(([label, bg, fill, fg], i) => {
    const x = PAD + i * 380;
    parts.push(rect(x, y, 340, 84, { rx: 10, fill: bg, stroke: C.line, "stroke-width": 1 }));
    parts.push(rect(x + 24, y + 28, 120, 28, { rx: 6, fill }));
    parts.push(text("Investigate", x + 84, y + 46, { size: 10.5, fill: fg, anchor: "middle" }));
    parts.push(focusRing(x + 24, y + 28, 120, 28));
    parts.push(text(label, x + 24, y + 76, { size: 9, fill: C.textTertiary }));
  });
  y += 108;

  parts.push(rect(PAD, y, COL, 40, { rx: 8, fill: "rgba(66,201,255,0.06)", stroke: "rgba(66,201,255,0.30)", "stroke-width": 1 }));
  parts.push(text("Never remove the outline without a replacement. `outline: none` alone fails SC 2.4.7 and 2.4.13 — the ring above is the replacement.",
    PAD + 14, y + 25, { size: 10.5, fill: C.textSecondary }));
  y += 68;

  /* ---------------- 2. Focus over the map ---------------- */
  parts.push(text("2 · FOCUS OVER THE MAP — THE HIGHEST-RISK SURFACE", PAD, y, { size: 9, weight: 600, ls: 1.4, fill: C.textSecondary }));
  parts.push(text("Markers are individually focusable. Tab reaches them in reading order; arrow keys move between markers without leaving the map.",
    PAD, y + 16, { size: 10.5, fill: C.textTertiary }));
  y += 48;

  const mapX = PAD;
  const mapW = 900;
  const mapH = 300;
  parts.push(rect(mapX, y, mapW, mapH, { rx: 10, fill: "#071120", stroke: C.line, "stroke-width": 1 }));
  // Minimal landmass suggestion — graticule only, no invented geography.
  for (let i = 1; i < 6; i += 1) parts.push(rect(mapX, y + i * (mapH / 6), mapW, 1, { fill: "rgba(36,64,90,0.35)" }));
  for (let i = 1; i < 9; i += 1) parts.push(rect(mapX + i * (mapW / 9), y, 1, mapH, { fill: "rgba(36,64,90,0.35)" }));

  const markers = [
    { x: 180, y: 90, sev: "critical", n: 1, focused: true },
    { x: 340, y: 140, sev: "high", n: 2 },
    { x: 520, y: 100, sev: "moderate", n: 3 },
    { x: 660, y: 190, sev: "low", n: 4 },
    { x: 760, y: 110, sev: "unassessed", n: 5 },
    { x: 420, y: 220, sev: null, n: 6, single: true },
  ];
  const sevColour = {
    critical: C.sevCritical, high: C.sevHigh, moderate: C.sevModerate,
    low: C.sevLow, unassessed: C.sevUnassessed,
  };
  markers.forEach((m) => {
    const cx = mapX + m.x;
    const cy = y + m.y;
    const colour = m.sev ? sevColour[m.sev] : C.textSecondary;
    if (m.focused) {
      // The ring scales up on the map so it is not lost between markers.
      parts.push(circle(cx, cy, 15, { fill: "none", stroke: C.canvas, "stroke-width": 3 }));
      parts.push(circle(cx, cy, 13, { fill: "none", stroke: C.focus, "stroke-width": 2.5 }));
    }
    if (m.single) {
      // Single-source events are hollow — shape carries meaning too.
      parts.push(circle(cx, cy, 5, { fill: "none", stroke: colour, "stroke-width": 2 }));
    } else {
      parts.push(circle(cx, cy, 5.5, { fill: colour }));
    }
    parts.push(stepChip(cx + 16, cy - 14, m.n));
  });

  // The focused marker's accessible announcement, shown as the annotation.
  parts.push(rect(mapX + 16, y + mapH - 58, 420, 42, { rx: 8, fill: "rgba(10,20,33,0.92)", stroke: C.lineStrong, "stroke-width": 1 }));
  parts.push(text("ANNOUNCED", mapX + 30, y + mapH - 42, { size: 7.5, weight: 600, ls: 1, fill: C.textTertiary }));
  parts.push(text("\"Critical, Rafah crossing. 24 events, 2 sources. Marker 1 of 6.\"", mapX + 30, y + mapH - 26, { size: 10, fill: C.textPrimary }));

  // Annotation column
  const ax = mapX + mapW + 24;
  parts.push(text("TAB ORDER", ax, y + 10, { size: 8.5, weight: 600, ls: 1, fill: C.textTertiary }));
  [
    ["1-6", "Markers, west to east, then south to north"],
    ["7", "Map toolbar (6 toggles, each a stop)"],
    ["8", "Layer control"],
    ["9", "Timeline scrubber"],
    ["10", "Event drawer, when open"],
  ].forEach(([n, what], i) => {
    const ry = y + 34 + i * 34;
    parts.push(text(n, ax, ry, { family: MONO, size: 9.5, fill: C.accent }));
    parts.push(text(what, ax + 30, ry, { size: 9.5, fill: C.textSecondary }));
  });
  parts.push(rule(ax, y + 216, COL - mapW - 24, C.line));
  parts.push(text("The map is one tab stop, then markers are reachable inside it. Focus never escapes to a hidden element behind the map.",
    ax, y + 238, { size: 9, fill: C.textTertiary }));
  y += mapH + 40;

  /* ---------------- 3. Interaction states on a screen ---------------- */
  parts.push(text("3 · STATES IN CONTEXT", PAD, y, { size: 9, weight: 600, ls: 1.4, fill: C.textSecondary }));
  parts.push(text("The same control, five ways, on the surface it really sits on. Specimens alone never showed this.",
    PAD, y + 16, { size: 10.5, fill: C.textTertiary }));
  y += 48;

  const rows = [
    ["Default", "Resting state. Border is lineStrong so it clears 3:1.", {}, C.textSecondary],
    ["Hover", "Raised fill. Pointer users only — never the sole affordance.", { bg: C.raised }, C.textPrimary],
    ["Focus", "Ring, not a colour change. Visible for keyboard users.", { ring: true }, C.textPrimary],
    ["Pressed", "Overlay fill plus a 1px inset edge.", { bg: C.overlay }, C.textPrimary],
    ["Disabled", "45% opacity plus a not-allowed cursor. Never used for loading.", { disabled: true }, C.textTertiary],
    ["Loading", "Label swaps, control keeps its width, spinner replaces the icon.", { loading: true }, C.textTertiary],
  ];
  rows.forEach(([label, note, opts, colour], i) => {
    const ry = y + i * 46;
    parts.push(rect(PAD, ry, COL, 38, { rx: 6, fill: i % 2 === 0 ? "rgba(255,255,255,0.02)" : "transparent" }));
    parts.push(text(label, PAD + 14, ry + 24, { size: 10.5, weight: 600, fill: C.textSecondary }));
    const bx = PAD + 130;
    const bw = 150;
    parts.push(rect(bx, ry + 5, bw, 28, {
      rx: 6,
      fill: opts.bg || "transparent",
      stroke: opts.disabled ? C.line : C.lineStrong,
      "stroke-width": 1,
      opacity: opts.disabled ? 0.45 : 1,
    }));
    if (opts.loading) {
      parts.push(circle(bx + 18, ry + 19, 6, { fill: "none", stroke: C.accent, "stroke-width": 2 }));
      parts.push(text("Loading…", bx + 32, ry + 23, { size: 10.5, fill: colour }));
    } else {
      parts.push(text("Add to report", bx + bw / 2, ry + 23, { size: 10.5, fill: colour, anchor: "middle" }));
    }
    if (opts.ring) parts.push(focusRing(bx, ry + 5, bw, 28));
    parts.push(text(note, PAD + 300, ry + 23, { size: 9.5, fill: C.textTertiary }));
  });
  y += rows.length * 46 + 32;

  /* ---------------- 4. Reduced motion ---------------- */
  parts.push(text("4 · REDUCED MOTION", PAD, y, { size: 9, weight: 600, ls: 1.4, fill: C.textSecondary }));
  parts.push(text("Under prefers-reduced-motion every transition below resolves to an instant state change. Meaning is never carried by the animation.",
    PAD, y + 16, { size: 10.5, fill: C.textTertiary }));
  y += 48;

  const motion = [
    ["Drawer slide-in", "translateX(-100%) to 0 over 240ms, cubic-bezier(.2,.8,.2,1)", "Appears at final position. No slide. Drawer still announces its role and label."],
    ["Modal fade + scale", "opacity 0 to 1, scale .96 to 1 over 180ms", "Appears at full opacity and scale. Focus still moves into the dialog."],
    ["Map marker pulse", "2.4s infinite opacity/radius pulse on new critical events", "Removed entirely. The 'new' state becomes a static ring, so it is still visible."],
    ["Loading spinner", "Continuous rotation", "Replaced by a static three-dot indicator plus the label 'Loading…'. Never a frozen spinner."],
    ["Smart Animate between states", "Auto-animated position and size", "Cut. Both states render correctly; only the tween is dropped."],
    ["Timeline scrubber trail", "Animated playhead easing", "Playhead jumps directly to the scrubbed position."],
  ];

  motion.forEach(([name, normal, reduced], i) => {
    const ry = y + i * 54;
    if (i % 2 === 0) parts.push(rect(PAD, ry - 6, COL, 48, { rx: 6, fill: "rgba(255,255,255,0.02)" }));
    parts.push(text(name, PAD + 14, ry + 12, { size: 10.5, weight: 600, fill: C.textPrimary }));
    parts.push(text("NORMAL", PAD + 300, ry + 8, { size: 7.5, weight: 600, ls: 0.9, fill: C.textTertiary }));
    parts.push(text(normal, PAD + 300, ry + 22, { size: 9, fill: C.textTertiary }));
    parts.push(text("REDUCED", PAD + 800, ry + 8, { size: 7.5, weight: 600, ls: 0.9, fill: C.stateOk }));
    parts.push(text(reduced, PAD + 800, ry + 22, { size: 9, fill: C.textSecondary }));
  });
  y += motion.length * 54 + 32;

  /* The pulse, drawn both ways, because "removed entirely" is a claim. */
  const dy = y;
  parts.push(rect(PAD, dy, COL, 130, { rx: 10, fill: C.panel, stroke: C.line, "stroke-width": 1 }));
  parts.push(text("THE PULSE, DRAWN BOTH WAYS", PAD + 18, dy + 24, { size: 8.5, weight: 600, ls: 1, fill: C.textTertiary }));

  // Normal: three frames of the pulse.
  ["t=0", "t=0.8s", "t=1.6s"].forEach((label, i) => {
    const cx = PAD + 90 + i * 90;
    const cy = dy + 74;
    const r = [6, 10, 13][i];
    const o = [0.55, 0.3, 0.12][i];
    parts.push(circle(cx, cy, r, { fill: "none", stroke: C.sevCritical, "stroke-width": 1.5, opacity: o }));
    parts.push(circle(cx, cy, 5.5, { fill: C.sevCritical }));
    parts.push(text(label, cx, cy + 32, { size: 8, fill: C.textTertiary, anchor: "middle" }));
  });
  parts.push(text("animated: 2.4s infinite", PAD + 30, dy + 112, { size: 8.5, fill: C.textTertiary }));

  parts.push(rect(PAD + 400, dy + 44, 1, 56, { fill: C.line }));

  // Reduced: the static ring.
  const rx2 = PAD + 520;
  parts.push(circle(rx2, dy + 74, 11, { fill: "none", stroke: C.sevCritical, "stroke-width": 2 }));
  parts.push(circle(rx2, dy + 74, 5.5, { fill: C.sevCritical }));
  parts.push(text("static ring", rx2, dy + 106, { size: 8, fill: C.textTertiary, anchor: "middle" }));
  parts.push(text("reduced: no animation, the ring still marks 'new'", PAD + 580, dy + 112, { size: 8.5, fill: C.textTertiary }));

  y = dy + 160;

  parts.push(text("Every animation above has a static equivalent, so a user who never sees motion still gets the information. That is the test, not the presence of a media query.",
    PAD, y, { size: 9.5, fill: C.textTertiary }));
  y += 64;

  return g({ name: "Focus and motion page" }, parts);
}


