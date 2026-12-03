import fs from "node:fs";
import vm from "node:vm";

/**
 * Headless smoke test for figma-plugin/code.js.
 *
 * Runs the generated plugin against a mock of the Figma plugin API and fails
 * if it produces invalid geometry, an unparsable vector path, an unknown font
 * face, or an import error notification — none of which Figma would tell you
 * about until you were already running the plugin in the file.
 *
 *   npm test
 */

const code = fs.readFileSync("figma-plugin/code.js", "utf8");
const created = { pages: [], frames: [], texts: 0, vectors: 0, shapes: 0, errors: [], paintStyles: [], textStyles: [], components: 0, variantSets: 0 };
const fontsLoaded = new Set();

function makeNode(type) {
  const node = {
    type,
    name: "",
    children: [],
    x: 0, y: 0, width: 0, height: 0,
    fills: [], strokes: [],
    opacity: 1,
    appendChild(child) { this.children.push(child); },
    constrain() { return true; },
    resize(w, h) { if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) created.errors.push(`bad resize ${w}x${h} on ${type}`); this.width = w; this.height = h; },
    loadAsync: async () => {},
  };
  return node;
}

const root = { children: [] };
const figma = {
  root,
  currentPage: null,
  notify(msg, opts) { if (/failed/i.test(msg)) created.errors.push("notify: " + msg); },
  closePlugin() {},
  createPage() {
    const p = makeNode("PAGE");
    root.children.push(p);
    created.pages.push(p);
    return p;
  },
  createFrame() { const f = makeNode("FRAME"); created.frames.push(f); return f; },
  createRectangle() { created.shapes++; return makeNode("RECTANGLE"); },
  createEllipse() { created.shapes++; return makeNode("ELLIPSE"); },
  createVector() {
    created.vectors++;
    const v = makeNode("VECTOR");
    Object.defineProperty(v, "vectorPaths", {
      set(paths) {
        const d = paths[0].data;
        if (/[Aa]/.test(d)) created.errors.push("arc command reached vectorPaths");
        if (!/^M/.test(d)) created.errors.push("vector path does not start with M: " + d.slice(0, 40));
        if (/NaN|undefined/.test(d)) created.errors.push("NaN in path: " + d.slice(0, 60));
      },
    });
    return v;
  },
  createText() {
    created.texts++;
    const t = makeNode("TEXT");
    Object.defineProperty(t, "characters", {
      set(v) { if (typeof v !== "string") created.errors.push("non-string characters"); t._chars = v; },
      get() { return t._chars; },
    });
    Object.defineProperty(t, "relativeTransform", { set(v) { t._rt = v; }, get() { return t._rt; }, configurable: true });
    return t;
  },
  loadFontAsync({ family, style }) {
    const known = ["Inter", "IBM Plex Mono"];
    if (!known.includes(family)) return Promise.reject(new Error("unknown family " + family));
    if (family === "Inter" && !["Regular", "Medium", "Semi Bold", "Bold"].includes(style)) return Promise.reject(new Error("bad style"));
    fontsLoaded.add(`${family}|${style}`);
    return Promise.resolve();
  },
  createVectorPaths: null,
  getLocalPaintStyles() { return created.paintStyles; },
  createPaintStyle() { const st = { name: "", paints: [] }; created.paintStyles.push(st); return st; },
  getLocalTextStyles() { return created.textStyles; },
  createTextStyle() { const st = { name: "", fontName: null }; created.textStyles.push(st); return st; },
  createComponent() { created.components += 1; return makeNode("COMPONENT"); },
  combineAsVariants(list, parent) {
    created.variantSets += 1;
    const set = makeNode("COMPONENT_SET");
    for (const c of list) set.appendChild(c);
    parent.appendChild(set);
    return set;
  },
};

// relativeTransform is needed on every node type
const origFrame = figma.createFrame;
figma.createFrame = () => { const f = origFrame(); let rt = [[1,0,0],[0,1,0]]; Object.defineProperty(f, "relativeTransform", { set(v){rt=v;}, get(){return rt;}, configurable: true }); return f; };

const ctx = { figma, console, setTimeout, Promise };
vm.createContext(ctx);
vm.runInContext(code, ctx, { filename: "code.js" });

const FAIL = (msg) => {
  console.error(`FAIL: ${msg}`);
  process.exit(1);
};

setTimeout(() => {
  console.log("pages:", created.pages.length, created.pages.map(p => p.name));
  console.log("text layers:", created.texts);
  console.log("vector layers:", created.vectors);
  console.log("rect/ellipse layers:", created.shapes);
  console.log("fonts loaded:", [...fontsLoaded].join(", "));
  console.log("paint styles:", created.paintStyles.length, "text styles:", created.textStyles.length);
  console.log("components:", created.components, "variant sets:", created.variantSets);
  const total = created.frames.reduce((a, f) => a + f.children.length, 0);
  console.log("layers attached to screen frames:", total);
  if (!created.pages.length) FAIL("no pages created");
  if (created.texts < 300) FAIL(`only ${created.texts} text layers — expected 400+`);
  if (!created.vectors) FAIL("no vector layers");
  if (created.paintStyles.length < 20) FAIL(`only ${created.paintStyles.length} paint styles`);
  if (created.textStyles.length < 10) FAIL(`only ${created.textStyles.length} text styles`);
  if (!created.variantSets) FAIL("no component sets");
  if (created.errors.length) FAIL(`${created.errors.length} errors:\n  ${created.errors.slice(0, 8).join("\n  ")}`);
  console.log("errors: none");
  console.log("\nOK");
}, 1500);
