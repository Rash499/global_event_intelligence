/**
 * Build the design mockups: vector SVG (committed, editable) + PNG
 * (documentation previews).
 *
 *   cd docs/design && npm run build
 *
 * SVG is the source of truth that the Figma import plugin rasterises into
 * editable frames; PNG is generated from the same tree so the two can never
 * drift.
 */
import fs from "node:fs";
import path from "node:path";
import { render } from "./src/svgkit.js";
import { FONT_FILES } from "./src/theme.js";
import { mapScreen, MAP_W, MAP_H } from "./src/screens/map.js";
import { overviewScreen } from "./src/screens/overview.js";
import { investigationScreen } from "./src/screens/investigation.js";
import { loginScreenModern } from "./src/screens/login.js";
import { designSystemPage } from "./src/designSystemPage.js";

const ROOT = import.meta.dirname;
const SVG_DIR = path.join(ROOT, "svg");
const PNG_DIR = path.join(ROOT, "preview");
const JSON_DIR = path.join(ROOT, "json");
const FONT_DIR = process.env.GEI_FONT_DIR || path.join(ROOT, ".fonts");

const SCREENS = [
  { id: "00-design-system", name: "Design System", w: 1512, h: 2400, build: designSystemPage },
  { id: "01-map", name: "GEOINT Workspace", w: MAP_W, h: MAP_H, build: mapScreen },
  { id: "02-overview", name: "Operations Overview", w: MAP_W, h: MAP_H, build: overviewScreen },
  { id: "03-investigation", name: "Event Investigation", w: MAP_W, h: MAP_H, build: investigationScreen },
  { id: "04-login", name: "Login Modern", w: 1280, h: 860, build: loginScreenModern },
];

const FALLBACK_FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf";

let ResvgModule = null;
async function loadResvg() {
  if (ResvgModule) return ResvgModule;
  try {
    ResvgModule = (await import("@resvg/resvg-js")).Resvg;
  } catch (err) {
    ResvgModule = null;
  }
  return ResvgModule;
}

function fontFiles() {
  const files = [...FONT_FILES.map((f) => path.join(FONT_DIR, f)), FALLBACK_FONT];
  const missing = files.filter((f) => !fs.existsSync(f));
  if (missing.length) {
    throw new Error(
      `Missing font files in ${FONT_DIR}: ${missing.map((m) => path.basename(m)).join(", ")}\n` +
        "Run scripts/prepare-fonts.sh (converts the @fontsource woff2 files to ttf)."
    );
  }
  return files;
}

export function buildTree(screen) {
  const tree = screen.build();
  const doc = {
    tag: "svg",
    xmlns: "http://www.w3.org/2000/svg",
    width: screen.w,
    height: screen.h,
    viewBox: `0 0 ${screen.w} ${screen.h}`,
    children: tree.raw !== undefined ? [{ raw: tree.raw }] : tree.children,
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n${render(doc)}\n`;
}

async function main() {
  fs.mkdirSync(SVG_DIR, { recursive: true });
  fs.mkdirSync(JSON_DIR, { recursive: true });
  fs.mkdirSync(PNG_DIR, { recursive: true });

  const Resvg = await loadResvg();
  let fonts = null;
  if (Resvg) {
    try {
      fonts = fontFiles();
    } catch (err) {
      console.log(`! ${err.message}`);
      console.log("! PNG previews will be skipped (SVG + JSON, which feed Figma, are unaffected).");
    }
  } else {
    console.log("! @resvg/resvg-js not installed — skipping PNG previews.");
  }

  for (const screen of SCREENS) {
    const started = Date.now();
    const tree = screen.build();
    // A screen payload is either {children} (svgkit trees), {raw} (raw svg
    // string) or {nodes} (the design-system page, which also carries styles).
    const nodes = tree.raw !== undefined ? [{ raw: tree.raw }] : tree.children || tree.nodes || [];
    // The design-system screen also carries style and component payloads.
    const extras = {};
    for (const key of ["colourStyles", "textStyles", "components"]) {
      if (tree[key]) extras[key] = tree[key];
    }

    const doc = {
      tag: "svg",
      xmlns: "http://www.w3.org/2000/svg",
      width: screen.w,
      height: screen.h,
      viewBox: `0 0 ${screen.w} ${screen.h}`,
      children: nodes,
    };
    const svg = `<?xml version="1.0" encoding="UTF-8"?>\n${render(doc)}\n`;

    const base = `${screen.id}-${screen.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    const svgPath = path.join(SVG_DIR, `${base}.svg`);
    fs.writeFileSync(svgPath, svg, "utf8");

    fs.writeFileSync(
      path.join(JSON_DIR, `${screen.id}.json`),
      JSON.stringify({ id: screen.id, name: screen.name, width: screen.w, height: screen.h, nodes, ...extras }, null, 0),
      "utf8"
    );

    let pngNote = "png skipped";
    if (Resvg && fonts) {
      const resvg = new Resvg(svg, {
        font: { fontFiles: fonts, loadSystemFonts: false, defaultFontFamily: "Inter" },
        fitTo: { mode: "width", value: screen.w },
        background: "#050B14",
      });
      const png = resvg.render().asPng();
      fs.writeFileSync(path.join(PNG_DIR, `${base}.png`), png);
      pngNote = `png ${(png.length / 1024).toFixed(0)}kB`;
    }

    const layers = countNodes(nodes);
    console.log(
      `${screen.id.padEnd(16)} ${screen.w}x${screen.h}  ${String(layers).padStart(5)} layers  ` +
        `svg ${(svg.length / 1024).toFixed(0)}kB  ${pngNote}  ${Date.now() - started}ms`
    );
  }

  writePlugin();
}

/**
 * Assemble the self-contained Figma plugin: the template plus the generated
 * screen data. Figma loads code.js directly, so importing the manifest once is
 * the whole setup — there is nothing to paste.
 */
function writePlugin() {
  const templatePath = path.join(ROOT, "figma-plugin", "code.template.js");
  if (!fs.existsSync(templatePath)) {
    console.log("! figma-plugin/code.template.js missing — skipping plugin assembly");
    return;
  }
  const template = fs.readFileSync(templatePath, "utf8");
  const screens = SCREENS.map((screen) => {
    const data = JSON.parse(fs.readFileSync(path.join(JSON_DIR, `${screen.id}.json`), "utf8"));
    return data;
  });
  const payload = `const GEI_SCREENS = ${JSON.stringify(screens)};\n`;
  const out = `/* GENERATED by docs/design/build.js — do not edit.\n * Edit figma-plugin/code.template.js and rebuild.\n * ${screens.length} screens · ${screens.reduce((a, s) => a + (s.nodes ? s.nodes.length : 0), 0)} top-level layers\n */\n${payload}\n${template}`;
  fs.writeFileSync(path.join(ROOT, "figma-plugin", "code.js"), out, "utf8");
  console.log(`figma-plugin/code.js  ${(out.length / 1024).toFixed(0)}kB  (self-contained, ${screens.length} screens)`);
}

function countNodes(nodes) {
  let n = 0;
  const walk = (list) => {
    if (!Array.isArray(list)) return;
    for (const node of list) {
      if (!node || typeof node !== "object") continue;
      n += 1;
      if (node.children) walk(node.children);
    }
  };
  walk(nodes);
  return n;
}

if (import.meta.url === `file://${process.argv[1]}`) main();
