/**
 * Minimal, dependency-free SVG builder used to author the design screens.
 *
 * Every node is serialised in authoring order, so SVG output === Figma layer
 * order (first = bottom). Shapes are emitted as plain rects/paths with
 * explicit fills instead of CSS so the Figma import plugin can rebuild them
 * as editable frames and vectors.
 */

export function esc(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function attrs(map, skip = []) {
  return Object.entries(map)
    .filter(([k, v]) => v !== undefined && v !== null && v !== "" && !skip.includes(k))
    .map(([k, v]) => `${k}="${esc(v)}"`)
    .join(" ");
}

/** Serialise a node tree. */
let sectionSeq = 0;
export const sectionDefs = [];

/** Wrap rendered markup so section clip paths are emitted in <defs>. */
export function renderDocument(children) {
  sectionSeq = 0;
  sectionDefs.length = 0;
  const body = render(children);
  const defs = sectionDefs.join("");
  return defs ? `<defs>${defs}</defs>${body}` : body;
}

/**
 * Render a full SVG document. Sections emit clip paths, so the <defs> block
 * has to sit inside the <svg> element — rendering the body first and wrapping
 * afterwards is the only order that works.
 */
export function renderSvg(node) {
  sectionSeq = 0;
  sectionDefs.length = 0;
  const body = render(node.children);
  const { children, ...rest } = node;
  const a = attrs(rest);
  return `<svg ${a}>${sectionDefs.join("") ? `<defs>${sectionDefs.join("")}</defs>` : ""}${body}</svg>`;
}

export function render(node) {
  if (node === null || node === undefined || node === false) return "";
  if (Array.isArray(node)) return node.map(render).join("");
  if (node.raw !== undefined) return node.raw;
  // Hotspots are prototype-only: they carry no visual weight.
  if (node.tag === "hotspot") return "";
  if (node.tag === "section") {
    // Children carry SECTION-LOCAL coordinates; the group supplies the origin.
    // The clip matches Figma's clipsContent so nothing bleeds into a neighbour.
    const id = `sc${(sectionSeq += 1)}`;
    const t = `translate(${node.x} ${node.y})`;
    const cw = Number(node.width);
    const ch = Number(node.height);
    const canClip = node.clip !== false && Number.isFinite(cw) && Number.isFinite(ch) && cw > 0 && ch > 0;
    let attr = "";
    if (canClip) {
      sectionDefs.push(`<clipPath id="${id}"><rect x="0" y="0" width="${cw}" height="${ch}"/></clipPath>`);
      attr = ` clip-path="url(#${id})"`;
    }
    return `<g data-section="${esc(node.name)}" transform="${t}"${attr}>${render(node.children)}</g>`;
  }
  const { tag, children, text, ...rest } = node;
  const inner = text !== undefined ? esc(text) : render(children);
  const a = attrs(rest);
  if (inner === "") return `<${tag} ${a}/>`;
  return `<${tag} ${a}>${inner}</${tag}>`;
}

/**
 * Prototype hotspot. Invisible in the SVG render; the Figma importer turns it
 * into a transparent frame with a real reaction, so the prototype works.
 *   link  — target frame name ("2.2 Event selected")
 *   to    — target page name, so cross-page flows work too
 */
export const hotspot = (name, x, y, w, h, link, to = null, extras = {}) => ({
  tag: "hotspot",
  name,
  x,
  y,
  width: w,
  height: h,
  link,
  to,
  ...extras,
});

export const svg = (attrs, children) => ({ tag: "svg", ...attrs, children });

export const g = (attrs = {}, children = []) => ({ tag: "g", ...attrs, children });

export const rect = (x, y, width, height, extras = {}) => ({
  tag: "rect",
  x,
  y,
  width,
  height,
  ...extras,
});

export const path = (d, extras = {}) => ({ tag: "path", d, ...extras });

/**
 * Named container. In SVG it is a transparent <g>; in the Figma importer it
 * becomes a real nested FRAME with a name, so the design file stays
 * navigable instead of collapsing into one flat layer list.
 */
export const section = (name, x, y, w, h, children, extras = {}) => ({
  tag: "section",
  name,
  x,
  y,
  width: w,
  height: h,
  clip: true,
  ...extras,
  children,
});

export const circle = (cx, cy, r, extras = {}) => ({ tag: "circle", cx, cy, r, ...extras });

export const line = (x1, y1, x2, y2, extras = {}) => ({
  tag: "line",
  x1,
  y1,
  x2,
  y2,
  ...extras,
});

/**
 * Text helper. `style` is a design token; x/y is the baseline.
 * `anchor` maps to text-anchor, `family` to font-family.
 */
export function text(content, x, y, style, extras = {}) {
  const {
    family = "Inter, DejaVu Sans",
    size = 13,
    weight = 400,
    fill = "#E9F3FC",
    ls = 0,
    anchor = "start",
    opacity,
    ...rest
  } = { ...style, ...extras };
  return {
    tag: "text",
    x,
    y,
    "font-family": family,
    "font-size": size,
    "font-weight": weight,
    fill,
    "letter-spacing": ls === 0 ? undefined : ls,
    "text-anchor": anchor === "start" ? undefined : anchor,
    opacity,
    ...rest,
    text: content,
  };
}

/** Text wrapped into lines with an explicit line-height (no auto layout). */
export function paragraph(lines, x, y, style, extras = {}) {
  const { lh = 18 } = { ...style, ...extras };
  return lines.map((ln, i) => text(ln, x, y + i * lh, style, extras));
}

/** Rounded rectangle shorthand. */
export const panelRect = (x, y, w, h, fill, extras = {}) =>
  rect(x, y, w, h, { rx: 10, fill, ...extras });

/** Thin horizontal rule. */
export const rule = (x, y, w, colour = "#16283A") =>
  rect(x, y, w, 1, { fill: colour });

/** Uppercase eyebrow label. */
export function eyebrow(content, x, y, colour = "#71889B", extras = {}) {
  return text(content.toUpperCase(), x, y, {
    size: 10,
    weight: 600,
    ls: 1.4,
    fill: colour,
    ...extras,
  });
}

/**
 * Solid status dot with an optional outer glow ring.
 * Used for map markers and live indicators.
 */
export function dot(cx, cy, r, colour, { glow = false, opacity = 1 } = {}) {
  const parts = [];
  if (glow) {
    parts.push(circle(cx, cy, r * 2.6, { fill: colour, opacity: 0.1 }));
    parts.push(circle(cx, cy, r * 1.7, { fill: colour, opacity: 0.16 }));
  }
  parts.push(circle(cx, cy, r, { fill: colour, opacity }));
  return g({}, parts);
}

/** Pill badge. Returns a group sized to `w`. */
export function badge(label, x, y, { colour = "#A9BECE", w = 60, h = 18, filled = false } = {}) {
  return g({}, [
    rect(x, y, w, h, {
      rx: h / 2,
      fill: filled ? colour : "none",
      stroke: filled ? undefined : colour,
      "stroke-opacity": filled ? undefined : 0.45,
      "stroke-width": filled ? undefined : 1,
    }),
    text(label, x + w / 2, y + h / 2 + 3.6, {
      size: 9.5,
      weight: 600,
      ls: 0.5,
      fill: filled ? "#04121C" : colour,
      anchor: "middle",
    }),
  ]);
}

/** Horizontal progress/score meter. */
export function meter(x, y, w, value, max, colour, { h = 4, track = "#16283A" } = {}) {
  const pct = Math.max(0, Math.min(1, (Number(value) || 0) / max));
  return g({}, [
    rect(x, y, w, h, { rx: h / 2, fill: track }),
    rect(x, y, Math.max(1.5, w * pct), h, { rx: h / 2, fill: colour }),
  ]);
}

/** Stroke icon set — 1.5px strokes on a 16px box, matched to shell/icons.jsx. */
export const ICONS = {
  globe: (s = 1.5) => g({}, [
    circle(8, 8, 6.1, { fill: "none", stroke: "currentColor", "stroke-width": s }),
    { tag: "ellipse", cx: 8, cy: 8, rx: 2.6, ry: 6.1, fill: "none", stroke: "currentColor", "stroke-width": s },
    line(2, 8, 14, 8, { stroke: "currentColor", "stroke-width": s }),
  ]),
  grid: (s = 1.5) =>
    g({}, [
      rect(2.5, 2.5, 4.6, 4.6, { rx: 1, fill: "none", stroke: "currentColor", "stroke-width": s }),
      rect(8.9, 2.5, 4.6, 4.6, { rx: 1, fill: "none", stroke: "currentColor", "stroke-width": s }),
      rect(2.5, 8.9, 4.6, 4.6, { rx: 1, fill: "none", stroke: "currentColor", "stroke-width": s }),
      rect(8.9, 8.9, 4.6, 4.6, { rx: 1, fill: "none", stroke: "currentColor", "stroke-width": s }),
    ]),
  list: (s = 1.5) =>
    g({}, [
      line(2.5, 4.5, 13.5, 4.5, { stroke: "currentColor", "stroke-width": s }),
      line(2.5, 8, 13.5, 8, { stroke: "currentColor", "stroke-width": s }),
      line(2.5, 11.5, 13.5, 11.5, { stroke: "currentColor", "stroke-width": s }),
    ]),
  bell: (s = 1.5) =>
    g({}, [
      path("M8 2.4a4 4 0 0 1 4 4v2.5l1.2 2.2H2.8L4 8.9V6.4a4 4 0 0 1 4-4Z", {
        fill: "none",
        stroke: "currentColor",
        "stroke-width": s,
        "stroke-linejoin": "round",
      }),
      path("M6.6 13a1.5 1.5 0 0 0 2.8 0", { fill: "none", stroke: "currentColor", "stroke-width": s }),
    ]),
  flag: (s = 1.5) =>
    g({}, [
      line(3.6, 2.4, 3.6, 13.6, { stroke: "currentColor", "stroke-width": s }),
      path("M3.6 3.6h8.4l-1.9 2.9 1.9 2.9H3.6Z", {
        fill: "none",
        stroke: "currentColor",
        "stroke-width": s,
        "stroke-linejoin": "round",
      }),
    ]),
  nodes: (s = 1.5) =>
    g({}, [
      circle(8, 3.2, 1.8, { fill: "none", stroke: "currentColor", "stroke-width": s }),
      circle(3.4, 12.2, 1.8, { fill: "none", stroke: "currentColor", "stroke-width": s }),
      circle(12.6, 12.2, 1.8, { fill: "none", stroke: "currentColor", "stroke-width": s }),
      path("M8 5v2.4M6.9 9.2 4.2 10.7M9.1 9.2l2.7 1.5", { stroke: "currentColor", "stroke-width": s, fill: "none" }),
    ]),
  clock: (s = 1.5) =>
    g({}, [
      circle(8, 8, 6, { fill: "none", stroke: "currentColor", "stroke-width": s }),
      path("M8 4.6V8l2.4 1.6", { fill: "none", stroke: "currentColor", "stroke-width": s, "stroke-linecap": "round" }),
    ]),
  doc: (s = 1.5) =>
    g({}, [
      path("M3.6 2.4h5.6l3.2 3.2v8H3.6Z", {
        fill: "none",
        stroke: "currentColor",
        "stroke-width": s,
        "stroke-linejoin": "round",
      }),
      line(5.6, 8.4, 10.4, 8.4, { stroke: "currentColor", "stroke-width": s }),
      line(5.6, 11, 9, 11, { stroke: "currentColor", "stroke-width": s }),
    ]),
  check: (s = 1.5) =>
    path("M2.8 8.4 6.4 12l6.8-7.4", {
      fill: "none",
      stroke: "currentColor",
      "stroke-width": s,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
  plug: (s = 1.5) =>
    g({}, [
      path("M5 2.5v3.2M11 2.5v3.2M3.4 5.7h9.2v1.8A4.6 4.6 0 0 1 8 12.1a4.6 4.6 0 0 1-4.6-4.6Z", {
        fill: "none",
        stroke: "currentColor",
        "stroke-width": s,
        "stroke-linejoin": "round",
      }),
      line(8, 12.1, 8, 14, { stroke: "currentColor", "stroke-width": s }),
    ]),
  gear: (s = 1.5) =>
    g({}, [
      circle(8, 8, 2.4, { fill: "none", stroke: "currentColor", "stroke-width": s }),
      path("M8 1.8v1.6M8 12.6v1.6M1.8 8h1.6M12.6 8h1.6M3.6 3.6l1.1 1.1M11.3 11.3l1.1 1.1M12.4 3.6l-1.1 1.1M4.7 11.3l-1.1 1.1", {
        stroke: "currentColor",
        "stroke-width": s,
        "stroke-linecap": "round",
      }),
    ]),
  search: (s = 1.5) =>
    g({}, [
      circle(7.2, 7.2, 4.4, { fill: "none", stroke: "currentColor", "stroke-width": s }),
      line(10.6, 10.6, 13.6, 13.6, { stroke: "currentColor", "stroke-width": s, "stroke-linecap": "round" }),
    ]),
  layers: (s = 1.5) =>
    g({}, [
      path("M8 2.2 14 5.4 8 8.6 2 5.4Z", {
        fill: "none",
        stroke: "currentColor",
        "stroke-width": s,
        "stroke-linejoin": "round",
      }),
      path("M2 8.6 8 11.8l6-3.2M2 11.4 8 14.6l6-3.2", {
        fill: "none",
        stroke: "currentColor",
        "stroke-width": s,
        "stroke-linejoin": "round",
      }),
    ]),
  plus: (s = 1.5) =>
    g({}, [
      line(8, 3, 8, 13, { stroke: "currentColor", "stroke-width": s, "stroke-linecap": "round" }),
      line(3, 8, 13, 8, { stroke: "currentColor", "stroke-width": s, "stroke-linecap": "round" }),
    ]),
  minus: (s = 1.5) =>
    line(3, 8, 13, 8, { stroke: "currentColor", "stroke-width": s, "stroke-linecap": "round" }),
  reset: (s = 1.5) => ({ tag: "circle", cx: 8, cy: 8, r: 2.2, fill: "none", stroke: "currentColor", "stroke-width": s }),
  expand: (s = 1.5) =>
    path("M2.6 6V2.6H6M10 2.6h3.4V6M13.4 10v3.4H10M6 13.4H2.6V10", {
      fill: "none",
      stroke: "currentColor",
      "stroke-width": s,
      "stroke-linecap": "round",
    }),
  chevron: (s = 1.5) =>
    path("M4 6.4 8 10.2l4-3.8", {
      fill: "none",
      stroke: "currentColor",
      "stroke-width": s,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
  arrowRight: (s = 1.5) =>
    path("M2.8 8h10.4M9.4 4.2 13.2 8l-3.8 3.8", {
      fill: "none",
      stroke: "currentColor",
      "stroke-width": s,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
  close: (s = 1.5) =>
    path("M4 4l8 8M12 4l-8 8", { stroke: "currentColor", "stroke-width": s, "stroke-linecap": "round" }),
  external: (s = 1.5) =>
    path("M6.4 3.4H3.4v9.2h9.2V9.6M9.4 2.6h4v4M13.2 2.8 7 9", {
      fill: "none",
      stroke: "currentColor",
      "stroke-width": s,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
};

/**
 * Flatten every elliptical arc (`A`/`a`) into straight cubic Béziers.
 *
 * Figma's `vectorPaths` parser accepts M/L/C/Q/Z but not arcs, so an icon
 * containing an arc would silently fail to import. This converts arcs at
 * build time (endpoint parameterisation → centre parameterisation, sampled
 * into 90° segments) so both renderers agree.
 */
export function flattenArcs(d) {
  const tokens = String(d).match(/[A-Za-z]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi) || [];
  const out = [];
  let i = 0;
  let cur = [0, 0];
  let startPt = [0, 0];
  let cmd = null;
  const num = () => parseFloat(tokens[i++]);
  const isCmd = (t) => /[A-Za-z]/.test(t);
  const f = (n) => Math.round(n * 1000) / 1000;

  while (i < tokens.length) {
    const tok = tokens[i];
    if (isCmd(tok)) {
      cmd = tok;
      i += 1;
    }
    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();
    if (C === "Z") {
      out.push("Z");
      cur = [...startPt];
      continue;
    }
    if (C === "M" || C === "L") {
      const x = num();
      const y = num();
      const p = rel ? [cur[0] + x, cur[1] + y] : [x, y];
      out.push(`${C}${f(p[0])} ${f(p[1])}`);
      cur = p;
      if (C === "M") {
        startPt = [...p];
        cmd = rel ? "l" : "L";
      }
      continue;
    }
    if (C === "H" || C === "V") {
      const v = num();
      const p = C === "H" ? [rel ? cur[0] + v : v, cur[1]] : [cur[0], rel ? cur[1] + v : v];
      out.push(`L${f(p[0])} ${f(p[1])}`);
      cur = p;
      continue;
    }
    if (C === "C" || C === "S" || C === "Q") {
      const count = C === "C" ? 6 : 4;
      const nums = [];
      for (let k = 0; k < count; k += 1) nums.push(num());
      const pts = [];
      for (let k = 0; k < count; k += 2) {
        const px = rel ? cur[0] + nums[k] : nums[k];
        const py = rel ? cur[1] + nums[k + 1] : nums[k + 1];
        pts.push(`${f(px)} ${f(py)}`);
      }
      out.push(`${C}${pts.join(" ")}`);
      const last = [rel ? cur[0] + nums[count - 2] : nums[count - 2], rel ? cur[1] + nums[count - 1] : nums[count - 1]];
      cur = last;
      continue;
    }
    if (C === "A") {
      const rx = Math.abs(num());
      const ry = Math.abs(num());
      const phi = (num() * Math.PI) / 180;
      const largeArc = num();
      const sweep = num();
      const ex = num();
      const ey = num();
      const end = rel ? [cur[0] + ex, cur[1] + ey] : [ex, ey];
      const x0 = cur[0];
      const y0 = cur[1];
      const x1 = end[0];
      const y1 = end[1];

      // Endpoint → centre parameterisation (SVG spec, appendix F.6.5).
      const dx = (x0 - x1) / 2;
      const dy = (y0 - y1) / 2;
      const cos = Math.cos(phi);
      const sin = Math.sin(phi);
      const x1p = cos * dx + sin * dy;
      const y1p = -sin * dx + cos * dy;
      let rxs = rx * rx;
      let rys = ry * ry;
      const lambda = (x1p * x1p) / rxs + (y1p * y1p) / rys;
      if (lambda > 1) {
        const scale = Math.sqrt(lambda);
        rxs *= scale * scale;
        rys *= scale * scale;
      }
      const sign = largeArc === sweep ? -1 : 1;
      const numer = Math.max(0, rxs * rys - rxs * y1p * y1p - rys * x1p * x1p);
      const denom = rxs * y1p * y1p + rys * x1p * x1p;
      const coef = denom === 0 ? 0 : sign * Math.sqrt(numer / denom);
      // SVG F.6.5.2:  cx' = coef · (rx·y1')/ry ,  cy' = coef · −(ry·x1')/rx
      const axR = Math.sqrt(rxs);
      const ayR = Math.sqrt(rys);
      const cxp = (coef * (axR * y1p)) / ayR;
      const cyp = (coef * -(ayR * x1p)) / axR;
      const cx = cos * cxp - sin * cyp + (x0 + x1) / 2;
      const cy = sin * cxp + cos * cyp + (y0 + y1) / 2;

      const angleOf = (ux, uy, vx, vy) => {
        const dot = ux * vx + uy * vy;
        const len = Math.hypot(ux, uy) * Math.hypot(vx, vy);
        let a = Math.acos(Math.max(-1, Math.min(1, len === 0 ? 0 : dot / len)));
        if (ux * vy - uy * vx < 0) a = -a;
        return a;
      };
      const startAngle = angleOf(1, 0, (x1p - cxp) / axR, (y1p - cyp) / ayR);
      let delta = angleOf((x1p - cxp) / axR, (y1p - cyp) / ayR, (-x1p - cxp) / axR, (-y1p - cyp) / ayR);
      if (!sweep && delta > 0) delta -= 2 * Math.PI;
      if (sweep && delta < 0) delta += 2 * Math.PI;

      const segments = Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 2)));
      const step = delta / segments;
      const ax = axR;
      const ay = ayR;
      for (let seg = 0; seg < segments; seg += 1) {
        const t0 = startAngle + seg * step;
        const t1 = t0 + step;
        const k = (4 / 3) * Math.tan((t1 - t0) / 4);
        const point = (t) => {
          const pxp = ax * Math.cos(t);
          const pyp = ay * Math.sin(t);
          return [cos * pxp - sin * pyp + cx, sin * pxp + cos * pyp + cy];
        };
        const deriv = (t) => {
          const pxp = -ax * Math.sin(t);
          const pyp = ay * Math.cos(t);
          return [cos * pxp - sin * pyp, sin * pxp + cos * pyp];
        };
        const [sx, sy] = point(t0);
        const [ex2, ey2] = point(t1);
        const d0 = deriv(t0);
        const d1 = deriv(t1);
        out.push(
          `C${f(sx + k * d0[0])} ${f(sy + k * d0[1])} ${f(ex2 - k * d1[0])} ${f(ey2 - k * d1[1])} ${f(ex2)} ${f(ey2)}`
        );
      }
      cur = end;
      continue;
    }
    i += 1;
  }
  return out.join("");
}

/**
 * Transform a node tree: scale every coordinate and offset it, resolving
 * `currentColor` to a concrete colour. Keeping icons as real nodes (not raw
 * SVG) means the Figma importer can rebuild them as editable vectors.
 */
export function transformNodes(nodes, { scale = 1, dx = 0, dy = 0, colour = null } = {}) {
  const walk = (node) => {
    if (node === null || node === undefined || node === false) return node;
    if (Array.isArray(node)) return node.map(walk);
    const out = { ...node };

    for (const key of Object.keys(out)) {
      if (key === "children") continue;
      let value = out[key];
      if (value === "currentColor" && key !== "fill" && key !== "stroke") value = colour ?? value;
      if (colour && (key === "fill" || key === "stroke")) {
        if (value === "currentColor") value = colour;
      }
      if (typeof value === "number") {
        if (["x", "cx", "x1", "x2"].includes(key)) value = dx + value * scale;
        else if (["y", "cy", "y1", "y2"].includes(key)) value = dy + value * scale;
        else if (["r", "rx", "ry"].includes(key)) value = value * scale;
        else if (["width", "height"].includes(key)) value = value * scale;
        else if (["stroke-width", "font-size", "letter-spacing"].includes(key)) value = value * scale;
      }
      out[key] = value;
    }
    if (typeof out.d === "string") {
      out.d = scalePath(flattenArcs(out.d), scale, dx, dy);
    }
    if (out.children) out.children = out.children.map(walk);
    return out;
  };
  return nodes.map(walk);
}

/**
 * Scale + translate an SVG path by really evaluating it: relative commands
 * are resolved to absolute points first (this is the bug that drew stray
 * diagonal lines when only numbers were scaled), then every absolute
 * coordinate is mapped through `p -> p * scale + offset`.
 */
export function scalePath(d, scale, dx = 0, dy = 0) {
  const tokens = String(d).match(/[A-Za-z]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi) || [];
  const map = (x, y, rel, cur) => {
    const ax = rel ? cur[0] + x : x;
    const ay = rel ? cur[1] + y : y;
    return [dx + ax * scale, dy + ay * scale];
  };
  const r2 = (n) => Math.round(n * 100) / 100;
  const out = [];
  let i = 0;
  let cur = [0, 0];
  let startPt = [0, 0];
  let cmd = null;

  const readNums = (count) => {
    const nums = [];
    while (nums.length < count && i < tokens.length && !/[A-Za-z]/.test(tokens[i])) {
      nums.push(parseFloat(tokens[i]));
      i += 1;
    }
    return nums;
  };

  while (i < tokens.length) {
    const tok = tokens[i];
    if (/[A-Za-z]/.test(tok)) {
      cmd = tok;
      i += 1;
    }
    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();

    if (C === "Z") {
      out.push("Z");
      cur = [...startPt];
      continue;
    }

    if (C === "M" || C === "L" || C === "T") {
      while (i < tokens.length && !/[A-Za-z]/.test(tokens[i])) {
        const [x, y] = readNums(2);
        const p = map(x, y, rel, cur);
        out.push(`${C === "M" ? "M" : "L"}${r2(p[0])} ${r2(p[1])}`);
        cur = [rel ? cur[0] + x : x, rel ? cur[1] + y : y];
        if (C === "M") {
          startPt = [...cur];
          cmd = rel ? "l" : "L"; // implicit continuation becomes a line
          break;
        }
      }
      continue;
    }

    if (C === "H" || C === "V") {
      while (i < tokens.length && !/[A-Za-z]/.test(tokens[i])) {
        const [v] = readNums(1);
        const abs = C === "H" ? (rel ? cur[0] + v : v) : rel ? cur[1] + v : v;
        const p = C === "H" ? [dx + abs * scale, dy + cur[1] * scale] : [dx + cur[0] * scale, dy + abs * scale];
        out.push(`L${r2(p[0])} ${r2(p[1])}`);
        cur = C === "H" ? [abs, cur[1]] : [cur[0], abs];
      }
      continue;
    }

    if (C === "C" || C === "S" || C === "Q") {
      const count = C === "C" ? 6 : 4;
      while (i < tokens.length && !/[A-Za-z]/.test(tokens[i])) {
        const n = readNums(count);
        const pts = [];
        for (let k = 0; k < n.length; k += 2) {
          const p = map(n[k], n[k + 1], rel, cur);
          pts.push(`${r2(p[0])} ${r2(p[1])}`);
        }
        out.push(`${C}${pts.join(" ")}`);
        const last = n.slice(-2);
        cur = [rel ? cur[0] + last[0] : last[0], rel ? cur[1] + last[1] : last[1]];
      }
      continue;
    }

    if (C === "A") {
      while (i < tokens.length && !/[A-Za-z]/.test(tokens[i])) {
        const n = readNums(7);
        if (n.length < 7) break;
        const p = map(n[5], n[6], rel, cur);
        out.push(`A${r2(n[0] * scale)} ${r2(n[1] * scale)} ${n[2]} ${n[3]} ${n[4]} ${r2(p[0])} ${r2(p[1])}`);
        cur = [rel ? cur[0] + n[5] : n[5], rel ? cur[1] + n[6] : n[6]];
      }
      continue;
    }

    // Unknown command: skip a token to guarantee progress.
    i += 1;
  }
  return out.join("");
}

/** Place an icon at x/y with a size and colour. */
export function icon(name, x, y, { size = 16, colour = "#A9BECE", strokeWidth = 1.5 } = {}) {
  const body = ICONS[name]?.(strokeWidth);
  if (!body) return null;
  const scaled = transformNodes([body], { scale: size / 16, dx: x, dy: y, colour });
  return g({}, scaled);
}

/* ------------------------------------------------------------------ */
/* Text measurement — real font metrics, so layout maths is exact      */
/* ------------------------------------------------------------------ */
import METRICS from "./metrics.json" with { type: "json" };

const WEIGHT_NAMES = { 400: "Regular", 500: "Medium", 600: "SemiBold", 700: "Bold" };

function metricsFor(family, weight) {
  const fam = family.startsWith("IBM Plex Mono") ? "IBMPlexMono" : "Inter";
  return METRICS[`${fam}-${WEIGHT_NAMES[weight] || "Regular"}`] || METRICS["Inter-Regular"];
}

/**
 * Width of `content` in px for a given typographic style.
 * Counts the glyph advance widths and applies letter-spacing like SVG does.
 */
export function textWidth(content, { family = "Inter", size = 13, weight = 400, ls = 0 } = {}) {
  const table = metricsFor(family, weight);
  let units = 0;
  for (const ch of String(content)) {
    units += table[ch] ?? table[" "] ?? 0.5;
  }
  return units * size + Math.max(0, String(content).length - 1) * ls;
}
