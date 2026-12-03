/**
 * GEI → Figma importer (template).
 *
 * build.js concatenates the generated screen data (`const GEI_SCREENS = …`)
 * onto this file to produce `figma-plugin/code.js`, which is what Figma loads.
 * That makes the plugin self-contained: import the manifest once, run it, and
 * the three screens appear as native, editable layers.
 *
 * Nothing here is rasterised: frames are frames, text is real text, shapes are
 * editable vectors.
 */

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const yieldToFigma = () => new Promise((resolve) => setTimeout(resolve, 0));

function parseColour(value) {
  if (!value || value === "none") return null;
  const v = String(value).trim();
  if (v.startsWith("rgba")) {
    const p = v.slice(5, -1).split(",").map((n) => parseFloat(n));
    return { r: p[0] / 255, g: p[1] / 255, b: p[2] / 255, a: p[3] === undefined ? 1 : p[3] };
  }
  if (v.startsWith("rgb")) {
    const p = v.slice(4, -1).split(",").map((n) => parseFloat(n) / 255);
    return { r: p[0], g: p[1], b: p[2], a: 1 };
  }
  let hex = v.replace("#", "");
  if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
  const int = parseInt(hex.slice(0, 6), 16);
  const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
  return { r: ((int >> 16) & 255) / 255, g: ((int >> 8) & 255) / 255, b: (int & 255) / 255, a };
}

function paint(hex, opacity) {
  const c = parseColour(hex);
  if (!c) return null;
  const alpha = (c.a === undefined ? 1 : c.a) * (opacity === undefined || opacity === null ? 1 : Number(opacity));
  if (alpha <= 0.002) return null;
  return { type: "SOLID", color: { r: c.r, g: c.g, b: c.b }, opacity: alpha };
}

function n(value, fallback) {
  const parsed = parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback === undefined ? 0 : fallback;
}

/** Approximate advance width — only used to resolve middle/end text anchors. */
function estimateWidth(str, size, letterSpacing) {
  let units = 0;
  for (const ch of String(str)) {
    if ("iljI.,:;'|!`".includes(ch)) units += 0.26;
    else if ("ftr()[]{}/\\-".includes(ch)) units += 0.38;
    else if ("mwMW".includes(ch)) units += 0.86;
    else if (ch === " ") units += 0.27;
    else if (ch >= "0" && ch <= "9") units += 0.58;
    else if (ch >= "A" && ch <= "Z") units += 0.66;
    else units += 0.53;
  }
  return units * size + Math.max(0, String(str).length - 1) * (letterSpacing || 0);
}

// ---------------------------------------------------------------------------
// Style binding
//
// Screens declare `style: "Text/Heading"` / `fillStyle: "Severity/Critical"`.
// Because the design-system page is built first, those styles already exist by
// the time the screens are imported — so layers are genuinely *linked* to the
// system rather than carrying a copied hex value.
// ---------------------------------------------------------------------------
let paintStyleIndex = null;
let textStyleIndex = null;

function indexStyles() {
  paintStyleIndex = {};
  textStyleIndex = {};
  for (const st of figma.getLocalPaintStyles()) paintStyleIndex[st.name] = st;
  for (const st of figma.getLocalTextStyles()) textStyleIndex[st.name] = st;
}

function textStyleFor(raw) {
  if (!raw.style) return null;
  return (textStyleIndex || {})[raw.style] || null;
}

/** Try to bind every paint this layer uses to a matching local paint style. */
function bindPaintStyles(el, raws) {
  if (!paintStyleIndex) return;
  for (const name of raws) {
    const style = paintStyleIndex[name];
    if (style) {
      try {
        el.fillStyleId = style.id;
        return true;
      } catch (err) {
        /* layer type does not support style binding */
      }
    }
  }
  return false;
}

function fontFor(raw) {
  const face = String(raw["font-family"] || "Inter");
  const family = face.indexOf("IBM Plex Mono") === 0 ? "IBM Plex Mono" : "Inter";
  const weight = Math.round(n(raw["font-weight"], 400));
  const style = weight >= 700 ? "Bold" : weight >= 600 ? "Semi Bold" : weight >= 500 ? "Medium" : "Regular";
  return { family, style };
}

/**
 * Figma's vector path parser wants absolute M/L/C/Q segments and rejects
 * arcs and repeated Z. The build already flattens arcs, so this only has to
 * normalise point lists and drop duplicate consecutive vertices.
 */
/**
 * Convert SVG path data into the absolute M/L/C/Q/Z form `vectorPaths` expects.
 *
 * Figma rejects arcs and repeated Z, but the real trap is relative commands:
 * reading `l4 9` as an absolute point puts the vertex near the origin and
 * produces a shape nowhere near the artwork. Every command is resolved
 * against the current point here.
 */
function toVectorData(d) {
  const tokens = String(d).match(/[A-Za-z]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi) || [];
  const out = [];
  let i = 0;
  let cur = [0, 0];
  let start = [0, 0];
  let open = false;
  let cmd = null;
  const num = () => parseFloat(tokens[i++]);
  const f = (v) => {
    const r = Math.round(v * 100) / 100;
    return Number.isFinite(r) ? r : 0;
  };

  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) {
      cmd = tokens[i];
      i += 1;
    }
    if (!cmd) {
      i += 1;
      continue;
    }
    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();

    if (C === "Z") {
      if (open) {
        out.push("Z");
        open = false;
      }
      cur = [...start];
      cmd = null;
      continue;
    }

    if (C === "M" || C === "L") {
      const x = num();
      const y = num();
      const nx = rel ? cur[0] + x : x;
      const ny = rel ? cur[1] + y : y;
      out.push(`${C === "M" ? "M" : "L"}${f(nx)} ${f(ny)}`);
      cur = [nx, ny];
      if (C === "M") {
        start = [nx, ny];
        open = true;
        cmd = rel ? "l" : "L"; // implicit continuation becomes a line
      }
      continue;
    }

    if (C === "H" || C === "V") {
      const v = num();
      const nx = C === "H" ? (rel ? cur[0] + v : v) : cur[0];
      const ny = C === "V" ? (rel ? cur[1] + v : v) : cur[1];
      out.push(`L${f(nx)} ${f(ny)}`);
      cur = [nx, ny];
      continue;
    }

    if (C === "C" || C === "Q") {
      const arity = C === "C" ? 6 : 4;
      const nums = [];
      for (let k = 0; k < arity; k += 1) nums.push(num());
      const pts = [];
      for (let k = 0; k < arity; k += 2) {
        const nx = rel ? cur[0] + nums[k] : nums[k];
        const ny = rel ? cur[1] + nums[k + 1] : nums[k + 1];
        pts.push(`${f(nx)} ${f(ny)}`);
      }
      out.push(`${C}${pts.join(" ")}`);
      cur = [rel ? cur[0] + nums[arity - 2] : nums[arity - 2], rel ? cur[1] + nums[arity - 1] : nums[arity - 1]];
      continue;
    }

    // Arcs must never reach here; skip rather than emit garbage.
    if (C === "A") {
      for (let k = 0; k < 7; k += 1) num();
      continue;
    }
    i += 1;
  }
  return out.join("");
}

// ---------------------------------------------------------------------------
// Node builders
// ---------------------------------------------------------------------------
function loadFont(cache, family, style) {
  const key = `${family}|${style}`;
  if (cache[key]) return Promise.resolve(true);
  return figma
    .loadFontAsync({ family, style })
    .then(() => {
      cache[key] = true;
      return true;
    })
    .catch(() =>
      figma
        .loadFontAsync({ family: "Inter", style: "Regular" })
        .then(() => {
          cache["Inter|Regular"] = true;
          return false;
        })
        .catch(() => false)
    );
}

async function buildText(raw, alpha, fontCache) {
  const content = raw.text;
  if (content === undefined || content === null || content === "") return null;
  const { family, style } = fontFor(raw);
  const loaded = await loadFont(fontCache, family, style);
  const el = figma.createText();
  el.name = String(content).slice(0, 42);
  el.fontName = loaded ? { family, style } : { family: "Inter", style: "Regular" };
  el.characters = String(content);
  el.fontSize = n(raw["font-size"], 13);
  const fill = paint(raw.fill);
  el.fills = fill ? [fill] : [{ type: "SOLID", color: { r: 1, g: 1, b: 1 } }];
  // Link to the design-system text style when the screen declares one.
  const ts = textStyleFor(raw);
  if (ts) {
    try {
      el.textStyleId = ts.id;
    } catch (err) {
      /* not available on this node */
    }
  }
  const wantPaint = raw.fillStyle ? [raw.fillStyle] : [];
  if (wantPaint.length) bindPaintStyles(el, wantPaint);
  const ls = n(raw["letter-spacing"], 0);
  if (ls) {
    try {
      el.letterSpacing = { unit: "PIXELS", value: ls };
    } catch (err) {
      /* older API */
    }
  }
  el.textAutoResize = "WIDTH_AND_HEIGHT";

  const width = estimateWidth(content, n(raw["font-size"], 13), ls);
  const anchor = raw["text-anchor"] || "start";
  const offset = anchor === "middle" ? width / 2 : anchor === "end" ? width : 0;
  el.x = n(raw.x) - offset;
  // SVG anchors text on the baseline; Figma anchors the text box at the top.
  el.y = n(raw.y) - n(raw["font-size"], 13) * 0.78;
  el.opacity = alpha;
  return el;
}

function buildShape(raw, alpha) {
  const tag = raw.tag;

  if (tag === "rect") {
    const w = Math.max(1, n(raw.width));
    const h = Math.max(1, n(raw.height));
    const rx = n(raw.rx, 0);
    const fill = paint(raw.fill);
    const stroke = paint(raw.stroke);
    if (rx > 0 && Math.min(w, h) / 2 >= rx) {
      const el = figma.createRectangle();
      el.name = "Rect";
      el.x = n(raw.x);
      el.y = n(raw.y);
      el.resize(w, h);
      el.cornerRadius = rx;
      el.fills = fill ? [fill] : [];
      el.strokes = stroke ? [stroke] : [];
      if (stroke) el.strokeWeight = n(raw["stroke-width"], 1);
      el.opacity = alpha;
      if (raw.fillStyle) bindPaintStyles(el, [raw.fillStyle]);
      return el;
    }
    // Non-uniform radius: approximate with a frame so nothing is lost.
    const frame = figma.createFrame();
    frame.name = "Rect";
    frame.x = n(raw.x);
    frame.y = n(raw.y);
    frame.resize(w, h);
    frame.fills = fill ? [fill] : [];
    frame.strokes = stroke ? [stroke] : [];
    if (stroke) {
      frame.strokeWeight = n(raw["stroke-width"], 1);
      frame.strokeAlign = "INSIDE";
    }
    frame.cornerRadius = Math.min(rx, Math.min(w, h) / 2);
    frame.clipsContent = false;
    frame.opacity = alpha;
    return frame;
  }

  if (tag === "circle" || tag === "ellipse") {
    const rx = tag === "circle" ? n(raw.r) : n(raw.rx);
    const ry = tag === "circle" ? n(raw.r) : n(raw.ry);
    const el = figma.createEllipse();
    el.name = "Ellipse";
    el.x = n(raw.cx) - rx;
    el.y = n(raw.cy) - ry;
    el.resize(Math.max(1, rx * 2), Math.max(1, ry * 2));
    const fill = paint(raw.fill);
    const stroke = paint(raw.stroke);
    el.fills = fill ? [fill] : [];
    el.strokes = stroke ? [stroke] : [];
    if (stroke) el.strokeWeight = n(raw["stroke-width"], 1);
    el.opacity = alpha;
    if (raw.fillStyle) bindPaintStyles(el, [raw.fillStyle]);
    return el;
  }

  if (tag === "line") {
    const x1 = n(raw.x1);
    const y1 = n(raw.y1);
    const x2 = n(raw.x2);
    const y2 = n(raw.y2);
    const len = Math.hypot(x2 - x1, y2 - y1);
    const weight = Math.max(1, n(raw["stroke-width"], 1));
    const el = figma.createRectangle();
    el.name = "Rule";
    el.resize(Math.max(1, len), weight);
    const angle = Math.atan2(y2 - y1, x2 - x1);
    el.relativeTransform = [
      [Math.cos(angle), -Math.sin(angle), x1],
      [Math.sin(angle), Math.cos(angle), y1],
    ];
    const fill = paint(raw.stroke);
    el.fills = fill ? [fill] : [];
    el.opacity = alpha;
    return el;
  }

  if (tag === "path") {
    const data = toVectorData(raw.d);
    if (!data) return null;
    const fill = paint(raw.fill);
    const stroke = paint(raw.stroke);
    if (!fill && !stroke) return null;
    try {
      const el = figma.createVector();
      el.name = "Shape";
      el.vectorPaths = [{ windingRule: "EVENODD", data }];
      el.fills = fill ? [fill] : [];
      el.strokes = stroke ? [stroke] : [];
      if (stroke) el.strokeWeight = n(raw["stroke-width"], 1);
      el.opacity = alpha;
      return el;
    } catch (err) {
      return null;
    }
  }

  return null;
}

/**
 * Translate absolute path data. The generator already flattens relative
 * commands, so only M/L/C/Q/Z remain and every coordinate is absolute.
 */
function shiftPath(d, dx, dy) {
  const tokens = String(d).match(/[A-Za-z]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi) || [];
  const r = (v) => Math.round(v * 100) / 100;
  const out = [];
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];
    if (/[A-Za-z]/.test(t)) {
      const cmd = t.toUpperCase();
      i += 1;
      if (cmd === "Z") {
        out.push("Z");
        continue;
      }
      const arity = cmd === "C" ? 6 : cmd === "Q" ? 4 : 2;
      const pts = [];
      for (let k = 0; k < arity; k += 2) {
        pts.push(`${r(parseFloat(tokens[i + k]) + dx)} ${r(parseFloat(tokens[i + k + 1]) + dy)}`);
      }
      out.push(`${cmd}${pts.join(" ")}`);
      i += arity;
      continue;
    }
    i += 1;
  }
  return out.join("");
}

/** Deep-copy a node list, translating every absolute coordinate by (dx, dy). */
function shiftNodes(nodes, dx, dy) {
  const walk = (node) => {
    if (node === null || node === undefined) return node;
    if (Array.isArray(node)) return node.map(walk);
    if (typeof node !== "object") return node;
    const out = {};
    for (const key of Object.keys(node)) out[key] = node[key];
    const X = ["x", "x1", "x2", "cx"];
    const Y = ["y", "y1", "y2", "cy"];
    for (const key of X) if (typeof out[key] === "number") out[key] += dx;
    for (const key of Y) if (typeof out[key] === "number") out[key] += dy;
    if (Array.isArray(node.children)) out.children = node.children.map(walk);
    if (typeof out.d === "string") out.d = shiftPath(out.d, dx, dy);
    return out;
  };
  return nodes.map(walk);
}

async function importTree(nodes, parent, inherited, fontCache, stats) {
  for (const raw of nodes) {
    if (!raw || typeof raw !== "object") continue;
    const alpha = inherited * n(raw.opacity, 1);

    if (raw.tag === "g") {
      await importTree(raw.children || [], parent, alpha, fontCache, stats);
      continue;
    }

    // A prototype hotspot: recorded now, resolved into a reaction once every
    // page exists (a reaction needs the target node's id).
    if (raw.tag === "hotspot") {
      const hx = n(raw.x);
      const hy = n(raw.y);
      const node = figma.createFrame();
      node.name = `→ ${raw.name || "hotspot"}`;
      node.resize(Math.max(1, n(raw.width, 1)), Math.max(1, n(raw.height, 1)));
      node.x = hx;
      node.y = hy;
      node.fills = [];
      node.strokes = [];
      node.clipsContent = false;
      parent.appendChild(node);
      HOTSPOTS.push({ node, link: raw.link, to: raw.to, page: figma.currentPage.name });
      stats.count += 1;
      continue;
    }

    // A named section becomes a real nested FRAME: children keep their
    // absolute coordinates, so the frame is offset to the section origin and
    // every child is translated into frame-local space.
    if (raw.tag === "section") {
      const fr = figma.createFrame();
      fr.name = raw.name || "Section";
      fr.resize(Math.max(1, n(raw.width, 1)), Math.max(1, n(raw.height, 1)));
      fr.x = n(raw.x);
      fr.y = n(raw.y);
      fr.fills = [];
      fr.clipsContent = raw.clip !== false;
      fr.opacity = alpha;
      parent.appendChild(fr);
      const inner = { count: 0 };
      // Section children are already in section-local space.
      await importTree(raw.children || [], fr, 1, fontCache, inner);
      stats.count += inner.count;
      stats.count += 1;
      stats.sections = (stats.sections || 0) + 1;
      if (stats.count % 300 === 0) {
        figma.notify(`Importing… ${stats.count} layers`, { timeout: 900 });
        await yieldToFigma();
      }
      continue;
    }

    const el = raw.tag === "text" ? await buildText(raw, alpha, fontCache) : buildShape(raw, alpha);
    if (!el) continue;
    parent.appendChild(el);
    stats.count += 1;
    // Unique, human-readable names: a layer called "Shape" is unfindable, and
    // the prototype resolves targets by name.
    if (!el.name || el.name === "Shape" || el.name === "Rect" || el.name === "Ellipse" || el.name === "Rule") {
      el.name = `${el.name || "Layer"} ${stats.count}`;
    }
    if (stats.count % 300 === 0) {
      figma.notify(`Importing… ${stats.count} layers`, { timeout: 900 });
      await yieldToFigma();
    }
  }
}

// ---------------------------------------------------------------------------
// Prototype wiring
//
// Hotspots are imported as invisible frames. After every page exists, each one
// gets a real reaction pointing at its target frame — so the prototype in the
// file is navigable, not a set of pictures.
// ---------------------------------------------------------------------------
const HOTSPOTS = [];

/** Prototype viewport presets, by page. */
const DEVICE_FOR = (name) => {
  if (/Responsive|Mobile/.test(name)) return { type: "PRESET", preset: "iPhone 14 Pro" };
  if (/Tablet/.test(name)) return { type: "PRESET", preset: "iPad Pro 11" };
  return { type: "PRESET", preset: "Desktop" };
};

function wirePrototype() {
  let wired = 0;
  let unresolved = 0;
  for (const h of HOTSPOTS) {
    if (!h.link) continue;
    const page = figma.root.children.find((p) => h.to && p.name === h.to);
    const scope = page ? page.children : figma.currentPage.children;
    let scopeNodes = scope;
    if (page) {
      // find the frame on that page
      const all = [];
      const walk = (list) => {
        for (const node of list) {
          all.push(node);
          if (node.children) walk(node.children);
        }
      };
      walk(page.children);
      scopeNodes = all;
    } else {
      const all = [];
      const walk = (list) => {
        for (const node of list) {
          all.push(node);
          if (node.children) walk(node.children);
        }
      };
      for (const p of figma.root.children) walk(p.children);
      scopeNodes = all;
    }

    const target = scopeNodes.find((node) => node.name === h.link);
    if (!target) {
      unresolved += 1;
      continue;
    }
    try {
      h.node.reactions = [
        {
          trigger: { type: "ON_CLICK" },
          actions: [
            {
              type: "NODE",
              destinationId: target.id,
              navigation: "NAVIGATE",
              transition: { type: "DISSOLVE", easing: { type: "EASE_OUT" }, duration: 0.25 },
              preserveScrollPosition: false,
            },
          ],
        },
      ];
      wired += 1;
    } catch (err) {
      unresolved += 1;
    }
  }
  return { wired, unresolved };
}

// ---------------------------------------------------------------------------
// Entry
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Design-system styles and components
//
// Created as real Figma objects: paint styles, text styles and COMPONENT SETS
// with variants. A reviewer can instance a button and switch State=Hover.
// ---------------------------------------------------------------------------

function ensurePaintStyle(name, hex) {
  const existing = figma.getLocalPaintStyles().find((st) => st.name === name);
  const style = existing || figma.createPaintStyle();
  style.name = name;
  const p = paint(hex);
  style.paints = p ? [p] : [];
  return style;
}

function ensureTextStyle(name, family, size, lineHeight, weight, letterSpacing) {
  const existing = figma.getLocalTextStyles().find((st) => st.name === name);
  const style = existing || figma.createTextStyle();
  style.name = name;
  style.fontName = { family: family === "mono" ? "IBM Plex Mono" : "Inter", style: weight >= 600 ? "Semi Bold" : weight >= 500 ? "Medium" : "Regular" };
  style.fontSize = size;
  style.lineHeight = { unit: "PIXELS", value: lineHeight };
  style.letterSpacing = { unit: "PIXELS", value: letterSpacing || 0 };
  return style;
}

async function buildComponentSet(spec, fontCache, parent) {
  const comps = [];
  for (const variant of spec.variants) {
    const comp = figma.createComponent();
    comp.name = variant.name;
    comp.resize(spec.width, spec.height);
    comp.cornerRadius = spec.name.startsWith("Badge") || spec.name.startsWith("Chip") ? 999 : 8;
    const bg = paint(variant.bg);
    comp.fills = bg ? [bg] : [];
    if (variant.border) {
      const b = paint(variant.border);
      comp.strokes = b ? [b] : [];
      comp.strokeWeight = 1;
      comp.strokeAlign = "INSIDE";
    }
    if (variant.focus) {
      comp.strokes = [paint("#EAF6FF")];
      comp.strokeWeight = 2;
      comp.strokeAlign = "OUTSIDE";
    }

    const label = figma.createText();
    comp.appendChild(label);
    const fam = spec.name.startsWith("Stat") || spec.name.startsWith("Button/Secondary") ? "Inter" : "Inter";
    await loadFontFor(fam, variant.colour, fontCache);
    label.fontName = { family: fam, style: "Medium" };
    label.characters = variant.label;
    label.fontSize = spec.name.startsWith("Stat") ? 11 : spec.name.startsWith("Badge") ? 10 : 12;
    label.letterSpacing = spec.name.startsWith("Stat") ? { unit: "PIXELS", value: 1.2 } : { unit: "PIXELS", value: 0 };
    label.constrain("CENTER", "CENTER") || null;
    label.layoutAlign = "INHERIT";
    label.x = 12;
    label.y = (spec.height - label.fontSize * 1.4) / 2;
    const lp = paint(variant.colour);
    label.fills = lp ? [lp] : [];

    if (spec.name === "Stat/Tile") {
      // Two-line stat: eyebrow label + mono value.
      label.characters = variant.label;
      label.fontSize = 9;
      label.letterSpacing = { unit: "PIXELS", value: 1.2 };
      label.y = 12;
      const value = figma.createText();
      comp.appendChild(value);
      await loadFontFor("IBM Plex Mono", variant.colour, fontCache);
      value.fontName = { family: "IBM Plex Mono", style: "SemiBold" };
      value.characters = variant.value;
      value.fontSize = 26;
      value.letterSpacing = { unit: "PIXELS", value: -0.8 };
      value.x = 12;
      value.y = 34;
      const vp = paint(variant.colour);
      value.fills = vp ? [vp] : [];
    }

    if (spec.name === "State/Empty") {
      label.fontSize = 12;
      label.x = 16;
      label.y = 20;
    }

    comps.push(comp);
  }

  const set = figma.combineAsVariants(comps, parent);
  set.name = spec.name;
  return set;
}

async function loadFontFor(family, colour, cache) {
  const key = family;
  if (cache[key]) return;
  try {
    await figma.loadFontAsync({ family, style: "Regular" });
    await figma.loadFontAsync({ family, style: "Medium" });
    await figma.loadFontAsync({ family, style: "SemiBold" });
  } catch (e) {
    /* fall back to whatever the file resolves */
  }
  cache[key] = true;
}

async function buildDesignSystemPage(screen, fontCache) {
  const page = figma.createPage();
  page.name = `${screen.id} ${screen.name}`;
  await page.loadAsync();
  figma.currentPage = page;

  // Paint styles
  for (const [name, hex] of screen.colourStyles) ensurePaintStyle(name, hex);

  // Text styles
  for (const row of screen.textStyles) ensureTextStyle(...row);

  // Component sets, laid out on the canvas below the reference boards
  const board = figma.createFrame();
  board.name = "Component library";
  board.resize(screen.width - 128, 900);
  board.x = 64;
  board.y = screen.height + 80;
  board.fills = [];
  page.appendChild(board);

  let x = 0;
  let y = 0;
  let rowHeight = 0;
  for (const spec of screen.components) {
    const set = await buildComponentSet(spec, fontCache, board);
    const width = spec.width * spec.variants.length + 16 * (spec.variants.length - 1);
    if (x + width > board.width) {
      x = 0;
      y += rowHeight + 56;
      rowHeight = 0;
    }
    set.x = x;
    set.y = y;
    x += width + 48;
    rowHeight = Math.max(rowHeight, spec.height);
    await yieldToFigma();
  }

  // Reference boards (colour, type, semantics) drawn as a frame
  const frame = figma.createFrame();
  frame.name = "Design System · reference";
  frame.resize(screen.width, screen.height);
  frame.x = 0;
  frame.y = 0;
  frame.clipsContent = true;
  const bg = paint("#050B14");
  frame.fills = bg ? [bg] : [];
  page.appendChild(frame);
  const stats = { count: 0 };
  await importTree(screen.nodes, frame, 1, fontCache, stats);
  return stats.count;
}

async function main() {
  const fontCache = {};
  const stats = { count: 0, sections: 0 };
  const firstPageName = GEI_SCREENS[0].id;

  for (const screen of GEI_SCREENS) {
    if (screen.components) {
      // Design system: styles + component sets, not a flat screen.
      await buildDesignSystemPage(screen, fontCache);
      // Styles exist from here on, so the screens below can bind to them.
      indexStyles();
      await yieldToFigma();
    }
    if (screen.components) {
      // Already handled above; the remaining screens are flat surfaces.
    } else {
    const page = figma.createPage();
    page.name = `${screen.id} ${screen.name}`;
    await page.loadAsync();
    figma.currentPage = page;

    // Multi-frame pages (the nine workspace states) are laid out by the
    // screen itself; a single-frame page needs one container.
    const multi = screen.nodes.some((nd) => nd && nd.tag === "section" && nd.y > 0);
    const frame = figma.createFrame();
    frame.name = multi ? `${screen.id} · ${screen.name}` : `${screen.name}`;
    frame.resize(screen.width, screen.height);
    frame.x = 0;
    frame.y = 0;
    // A page-sized container must not clip: it would cut off every frame that
    // sits below the fold of a tall board.
    frame.clipsContent = !multi;
    const bg = paint("#050B14");
    frame.fills = bg ? [bg] : [];
    page.appendChild(frame);

    await importTree(screen.nodes, frame, 1, fontCache, stats);

    // Prototype viewport for the page, so Presentation mode frames the board.
    try {
      if (screen.prototypeDevice) {
        page.prototypeDevice = screen.prototypeDevice;
      } else if (multi) {
        page.prototypeDevice = { type: "PRESET", preset: "Desktop" };
      }
    } catch (err) {
      /* older API */
    }

    figma.notify(`${screen.name}: ${screen.nodes.length} top-level layers`, { timeout: 1200 });
    await yieldToFigma();
    }
  }

  figma.currentPage = figma.root.children.find((p) => p.name.indexOf(firstPageName) === 0) || figma.currentPage;

  // Single-frame pages need a name a hotspot can target. The importer names
  // them by page title; map those to the prototype keys used on page 2.
  const PAGE_KEYS = { "03-investigation": "3.1 Event Investigation" };
  for (const screen of GEI_SCREENS) {
    if (screen.components) continue;
    const page = figma.root.children.find((p) => p.name === `${screen.id} ${screen.name}`);
    if (page && page.children.length === 1 && PAGE_KEYS[screen.id]) {
      page.children[0].name = PAGE_KEYS[screen.id];
    }
  }

  const proto = wirePrototype();
  figma.notify(
    `Done — ${stats.count} editable layers, ${stats.sections} sections, ${GEI_SCREENS.length} pages. ` +
      `Prototype: ${proto.wired} links wired${proto.unresolved ? `, ${proto.unresolved} unresolved` : ""}.`,
    { timeout: 8000 }
  );
  figma.closePlugin();
}

main().catch((err) => {
  figma.notify(`Import failed: ${err && err.message ? err.message : err}`, { error: true, timeout: 9000 });
  figma.closePlugin();
});
