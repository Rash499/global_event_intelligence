import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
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
const created = { pages: [], frames: [], texts: 0, vectors: 0, shapes: 0, errors: [], paintStyles: [], textStyles: [], components: 0, variantSets: 0, sections: 0 };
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
  createPaintStyle() { const st = { id: `S:${created.paintStyles.length + 1}`, name: "", paints: [] }; created.paintStyles.push(st); return st; },
  getLocalTextStyles() { return created.textStyles; },
  createTextStyle() { const st = { id: `T:${created.textStyles.length + 1}`, name: "", fontName: null }; created.textStyles.push(st); return st; },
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

/**
 * Expected pages, in order. A page that the plugin fails to create must be a
 * loud failure, not a missing line in a log nobody diffs.
 */
const HERE = path.dirname(fileURLToPath(import.meta.url));
const STATS_PATH = path.join(HERE, "..", "design-stats.json");

const EXPECTED_PAGES = [
  "00b-shell-navigation Application Shell & Navigation",
  "00-project-overview Project Overview",
  "01-design-system Design System",
  "01b-foundations Foundations — Variables, Spacing, Themes",
  "01c-focus-motion Focus & Motion — Accessibility States",
  "02b-geoint-severity GEOINT Severity System",
  "02-current-desktop Current Application Desktop",
  "03-current-responsive Current Application Responsive",
  "02-states Current Application States",
  "02-geoint-states Current Application — GEOINT States",
  "09-archive-map Archive Workspace Reference",
  "09-archive-overview Archive Operations Overview",
  "09-archive-investigation Archive Event Investigation",
  "09-archive-login Archive Login",
  "04-current-components Current Application Components",
  "05-future-modules Future Design — Proposed Modules",
  "05-future-desktop Future Design Desktop",
  "06-future-responsive Future Design Responsive",
  "07-future-components Future Design Components",
  "06-operate-states Operate & Alerts — States",
  "08b-analyse-screens Analyse — Overview, Situations, Cases",
  "07b-viewports Viewport Matrix — Eight Sizes",
  "07-responsive Responsive Designs",
  "08-prototypes Interactive Prototypes",
  "09-specs Implementation Specs",
];

/** Duplicate page titles make the second one unreachable — always a bug. */
function findDuplicates(names) {
  const seen = new Set();
  const dupes = [];
  for (const n of names) {
    if (seen.has(n)) dupes.push(n);
    seen.add(n);
  }
  return dupes;
}

setTimeout(() => {
  console.log("pages:", created.pages.length, created.pages.map(p => p.name));
  console.log("text layers:", created.texts);
  console.log("vector layers:", created.vectors);
  console.log("rect/ellipse layers:", created.shapes);
  console.log("fonts loaded:", [...fontsLoaded].join(", "));
  console.log("paint styles:", created.paintStyles.length, "text styles:", created.textStyles.length);
  // `createComponent` fires once per VARIANT, and combineAsVariants groups them.
  // Printing both, named precisely, so "components" is never read as "sets".
  console.log("component variants:", created.components, "in sets:", created.variantSets);
  const total = created.frames.reduce((a, f) => a + f.children.length, 0);
  console.log("layers attached to screen frames:", total);
  if (!created.pages.length) FAIL("no pages created");

  const names = created.pages.map((p) => p.name);
  const missing = EXPECTED_PAGES.filter((n) => !names.includes(n));
  if (missing.length) FAIL(`missing pages: ${missing.join(", ")}`);
  const dupes = findDuplicates(names);
  if (dupes.length) FAIL(`duplicate page titles: ${dupes.join(", ")}`);
  console.log(`page coverage: ${EXPECTED_PAGES.length - missing.length}/${EXPECTED_PAGES.length} expected pages present, 0 duplicates`);
  if (created.texts < 300) FAIL(`only ${created.texts} text layers — expected 400+`);
  if (!created.vectors) FAIL("no vector layers");
  if (created.paintStyles.length < 20) FAIL(`only ${created.paintStyles.length} paint styles`);
  if (created.textStyles.length < 10) FAIL(`only ${created.textStyles.length} text styles`);
  if (!created.variantSets) FAIL("no component sets");
  if (created.errors.length) FAIL(`${created.errors.length} errors:\n  ${created.errors.slice(0, 8).join("\n  ")}`);
  console.log("errors: none");

  // Emit the authoritative statistics as JSON, so documentation can be checked
  // against the build instead of being copied by hand. Hand-copied counts are
  // exactly how 15,077 and 16,205 both ended up in the docs at once.
  const stats = {
    generatedAt: new Date().toISOString().slice(0, 10),
    pages: created.pages.length,
    pageNames: created.pages.map((p) => p.name),
    paintStyles: created.paintStyles.length,
    textStyles: created.textStyles.length,
    componentVariants: created.components,
    componentSets: created.variantSets,
    layers: total,
    textLayers: created.texts,
    vectorLayers: created.vectors,
    shapeLayers: created.shapes,
  };
  fs.mkdirSync(path.dirname(STATS_PATH), { recursive: true });
  fs.writeFileSync(STATS_PATH, `${JSON.stringify(stats, null, 2)}\n`, "utf8");
  console.log(`stats: ${STATS_PATH}`);

  console.log("\nOK");
}, 1500);
