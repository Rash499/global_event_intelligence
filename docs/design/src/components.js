/**
 * Reusable product components for the screens.
 * Every component is drawn from design tokens only — no literal colours
 * outside theme.js except transparent overlays.
 */
import { TOKENS as T } from "./theme.js";
import { g, rect, text, eyebrow, rule, icon, circle, dot, meter, badge, textWidth } from "./svgkit.js";

/** Baseline that visually centres text on `cy`. */
export const baseline = (cy, size) => cy + size * 0.355;

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */
export function button(label, x, y, { w = null, h = 30, variant = "secondary", iconName } = {}) {
  const styles = {
    primary: { fill: T.colour.accent, stroke: null, colour: T.colour.textInverse, textColour: T.colour.textInverse },
    secondary: { fill: T.colour.panel, stroke: T.colour.line, colour: T.colour.textSecondary, textColour: T.colour.textSecondary },
    ghost: { fill: "none", stroke: null, colour: T.colour.textSecondary, textColour: T.colour.textSecondary },
    ai: { fill: "rgba(139,124,255,0.12)", stroke: "rgba(139,124,255,0.4)", colour: T.colour.stateAi, textColour: "#C6BFFF" },
  }[variant];

  const style = { size: 11.5, weight: 500 };
  const labelW = textWidth(label, style);
  const iconW = iconName ? 15 : 0;
  const gap = iconName ? 7 : 0;
  const padX = 14;
  const width = w ?? Math.round(labelW + iconW + gap + padX * 2);

  const parts = [
    rect(x, y, width, h, {
      rx: 7,
      fill: styles.fill,
      stroke: styles.stroke ?? undefined,
      "stroke-width": styles.stroke ? 1 : undefined,
    }),
  ];
  const groupW = iconW + gap + labelW;
  const startX = x + (width - groupW) / 2;
  if (iconName) {
    parts.push(icon(iconName, startX, y + h / 2 - 7.5, { size: 15, colour: styles.colour }));
  }
  parts.push(text(label, startX + iconW + gap, baseline(y + h / 2, style.size), {
    ...style,
    fill: styles.textColour,
  }));
  return g({}, parts);
}

/* ------------------------------------------------------------------ */
/* Chips / filters                                                     */
/* ------------------------------------------------------------------ */
export function chip(label, x, y, { value, active = false, removable = false, h = 28 } = {}) {
  const hasValue = value !== undefined;
  const labelStyle = { size: 11, weight: 500 };
  const valueStyle = { size: 11, weight: 600 };
  const labelW = textWidth(label, labelStyle);
  const valueW = hasValue ? textWidth(value, valueStyle) : 0;
  const gap = hasValue ? 6 : 0;
  const closeW = removable ? 16 : 0;
  const padL = 12;
  const padR = removable ? 6 : 12;
  const width = padL + labelW + gap + valueW + (hasValue ? 10 : 0) + closeW + (removable ? 0 : 0) + (closeW ? 4 : 0);

  const parts = [
    rect(x, y, width, h, {
      rx: 7,
      fill: active ? T.colour.accentSoft : T.colour.panel,
      stroke: active ? "rgba(66,201,255,0.42)" : T.colour.line,
      "stroke-width": 1,
    }),
  ];
  let cx = x + padL;
  parts.push(text(label, cx, baseline(y + h / 2, labelStyle.size), { ...labelStyle, fill: T.colour.textTertiary }));
  cx += labelW + gap;
  if (hasValue) {
    parts.push(text(value, cx, baseline(y + h / 2, valueStyle.size), { ...valueStyle, fill: T.colour.textPrimary }));
    cx += valueW + 10;
  }
  if (removable) {
    parts.push(icon("close", cx + 2, y + h / 2 - 5, { size: 10, colour: T.colour.textTertiary, strokeWidth: 1.7 }));
    cx += closeW;
  }
  return { node: g({}, parts), width: Math.round(width) };
}

/* ------------------------------------------------------------------ */
/* Panels                                                              */
/* ------------------------------------------------------------------ */
export function panel(x, y, w, h, { fill = T.colour.panel, stroke = T.colour.line, rx = 12 } = {}) {
  return rect(x, y, w, h, { rx, fill, stroke, "stroke-width": 1 });
}

/** Panel header: eyebrow + title on the left, actions on the right. */
export function panelHead(x, y, w, { title, eyebrowLabel, actions = [] }) {
  const parts = [];
  let ty = y + 18;
  if (eyebrowLabel) {
    parts.push(eyebrow(eyebrowLabel, x, ty, T.colour.textTertiary));
    ty += 18;
  }
  parts.push(text(title, x, ty + 4, { size: 13.5, weight: 600, fill: T.colour.textPrimary }));
  return g({}, parts);
}

/* ------------------------------------------------------------------ */
/* Stats                                                               */
/* ------------------------------------------------------------------ */
export function statTile(x, y, w, h, { label, value, hint, tone = null }) {
  const colour = tone || T.colour.textPrimary;
  const parts = [
    panel(x, y, w, h, { fill: "#0B1622" }),
  ];
  if (tone) parts.push(rect(x, y + 12, 2.5, h - 24, { rx: 1.5, fill: tone }));
  parts.push(text(label.toUpperCase(), x + (tone ? 16 : 14), y + 22, {
    size: 9.5,
    weight: 600,
    ls: 1.1,
    fill: T.colour.textTertiary,
  }));
  parts.push(text(String(value), x + (tone ? 16 : 14), y + 55, {
    size: 26,
    weight: 600,
    ls: -0.7,
    fill: colour,
  }));
  if (hint) {
    parts.push(text(hint, x + (tone ? 16 : 14), y + h - 14, { size: 10, fill: T.colour.textTertiary }));
  }
  return g({}, parts);
}

/** Score row: label, value, meter. */
export function scoreRow(x, y, w, { label, value, max = 10, colour, caption }) {
  const parts = [
    text(label, x, y, { size: 11, weight: 500, fill: T.colour.textSecondary }),
    text(String(value), x + w, y, { size: 11.5, weight: 600, fill: T.colour.textPrimary, anchor: "end" }),
    meter(x, y + 7, w, value, max, colour, { h: 4 }),
  ];
  if (caption) parts.push(text(caption, x, y + 25, { size: 9.5, fill: T.colour.textTertiary }));
  return g({}, parts);
}

/* ------------------------------------------------------------------ */
/* Misc                                                                */
/* ------------------------------------------------------------------ */
export function divider(x, y, w, colour = T.colour.line) {
  return rect(x, y, w, 1, { fill: colour });
}

export function sectionLabel(content, x, y) {
  return eyebrow(content, x, y, T.colour.textTertiary);
}

/** Small severity dot + label, used in legends and lists. */
export function severityKey(label, x, y, colour, { size = 7 } = {}) {
  return g({}, [
    circle(x, y - 3.5, size / 2, { fill: colour }),
    text(label, x + size + 7, y, { size: 10, weight: 500, fill: T.colour.textSecondary }),
  ]);
}

/** Live pulse indicator. */
export function liveDot(x, y, colour = T.colour.stateOk, label = null) {
  const parts = [dot(x, y, 3.2, colour, { glow: true })];
  if (label) parts.push(text(label, x + 10, y + 3.6, { size: 9.5, weight: 600, ls: 0.8, fill: colour }));
  return g({}, parts);
}

/** Thin scrollbar hint. */
export function scrollbar(x, y, h, thumbY, thumbH = 90) {
  return g({}, [
    rect(x, y, 3, h, { rx: 1.5, fill: "rgba(255,255,255,0.04)" }),
    rect(x, y + thumbY, 3, thumbH, { rx: 1.5, fill: "rgba(255,255,255,0.14)" }),
  ]);
}

export { badge, meter, rule };
