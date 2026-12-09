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
import { renderSvg } from "./src/svgkit.js";
import { FONT_FILES } from "./src/theme.js";
import { mapScreen, MAP_W, MAP_H } from "./src/screens/map.js";
import { overviewScreen } from "./src/screens/overview.js";
import { investigationScreen } from "./src/screens/investigation.js";
import { loginScreenModern } from "./src/screens/login.js";
import { designSystemScreen } from "./src/designSystemPage.js";
import { geointStatesPage, geointStatesBounds } from "./src/screens/geointStates.js";
import { responsivePage, RESPONSIVE_BOUNDS } from "./src/screens/responsive.js";
import { prototypesPage, PROTOTYPES_BOUNDS } from "./src/screens/prototypes.js";
import { situationsScreen, casesScreen, assistantScreen, proposalsPage } from "./src/screens/proposals.js";
import { foundationsPage, FOUNDATIONS_BOUNDS } from "./src/screens/foundations.js";
import { focusMotionPage } from "./src/screens/focusMotion.js";
import { viewportsPage } from "./src/screens/viewports.js";
import { geointSeverityPage } from "./src/screens/geointSeverity.js";
import { shellNavigationPage } from "./src/screens/shellNav.js";
import { operatePage } from "./src/screens/operate.js";
import { analyseScreensPage } from "./src/screens/analyseScreens.js";
import { specsPage, SPECS_BOUNDS } from "./src/screens/specs.js";
import {
  componentsPage, futurePlaceholderPage,
} from "./src/screens/components.js";
import {
  projectOverviewPage, OVERVIEW_BOUNDS, statesPage,
  desktopPage, responsivePage as appResponsivePage, prototypesPage as appPrototypesPage,
} from "./src/screens/appPages.js";

const ROOT = import.meta.dirname;
const SVG_DIR = path.join(ROOT, "svg");
const PNG_DIR = path.join(ROOT, "preview");
const JSON_DIR = path.join(ROOT, "json");
const FONT_DIR = process.env.GEI_FONT_DIR || path.join(ROOT, ".fonts");

const GEOINT = geointStatesBounds();

/**
 * Page order matches the brief's page list. Each entry becomes one Figma page.
 */
const SCREENS = [
  { id: "00b-shell-navigation", name: "Application Shell & Navigation", w: 1724, h: 3500, build: shellNavigationPage },
  { id: "00-project-overview", name: "Project Overview", w: OVERVIEW_BOUNDS.w, h: OVERVIEW_BOUNDS.h, build: projectOverviewPage },
  { id: "01-design-system", name: "Design System", w: 1512, h: 2400, build: designSystemScreen },
  { id: "01b-foundations", name: "Foundations — Variables, Spacing, Themes", w: FOUNDATIONS_BOUNDS.w, h: FOUNDATIONS_BOUNDS.h, build: foundationsPage },
  { id: "01c-focus-motion", name: "Focus & Motion — Accessibility States", w: 1576, h: 1760, build: focusMotionPage },
  { id: "02b-geoint-severity", name: "GEOINT Severity System", w: 1584, h: 1990, build: geointSeverityPage },
  { id: "02-current-desktop", name: "Current Application Desktop", w: 4808, h: 5964, build: () => desktopPage().node },
  { id: "02-states", name: "Current Application States", w: 3216, h: 1724, build: () => statesPage().node },
  { id: "02-geoint-states", name: "Current Application — GEOINT States", w: GEOINT.w, h: GEOINT.h, build: geointStatesPage },
  { id: "03-current-responsive", name: "Current Application Responsive", w: 2130, h: 2080, build: () => appResponsivePage().node },
  { id: "04-current-components", name: "Current Application Components", w: 1496, h: 2180, build: () => componentsPage().node },
  { id: "05-future-modules", name: "Future Design — Proposed Modules", w: 1640, h: 3496, build: proposalsPage },
  { id: "05-future-desktop", name: "Future Design Desktop", w: 1520, h: 640, build: () => futurePlaceholderPage({ id: "05", title: "Future Design: Desktop" }).node },
  { id: "06-future-responsive", name: "Future Design Responsive", w: 1520, h: 640, build: () => futurePlaceholderPage({ id: "06", title: "Future Design: Responsive" }).node },
  { id: "07-future-components", name: "Future Design Components", w: 1520, h: 640, build: () => futurePlaceholderPage({ id: "07", title: "Future Design: Components" }).node },
  { id: "06-operate-states", name: "Operate & Alerts — States", w: 3668, h: 3744, build: operatePage },
  { id: "08b-analyse-screens", name: "Analyse — Overview, Situations, Cases", w: 2356, h: 1900, build: analyseScreensPage },
  { id: "07b-viewports", name: "Viewport Matrix — Eight Sizes", w: 2340, h: 3990, build: viewportsPage },
  { id: "07-responsive", name: "Responsive Designs", w: RESPONSIVE_BOUNDS.w, h: RESPONSIVE_BOUNDS.h, build: responsivePage },
  { id: "08-prototypes", name: "Interactive Prototypes", w: PROTOTYPES_BOUNDS.w, h: PROTOTYPES_BOUNDS.h, build: prototypesPage },
  { id: "09-specs", name: "Implementation Specs", w: SPECS_BOUNDS.w, h: SPECS_BOUNDS.h, build: specsPage },
  { id: "09-archive-map", name: "Archive Workspace Reference", w: MAP_W, h: MAP_H, build: mapScreen },
  { id: "09-archive-overview", name: "Archive Operations Overview", w: MAP_W, h: MAP_H, build: overviewScreen },
  { id: "09-archive-investigation", name: "Archive Event Investigation", w: MAP_W, h: MAP_H, build: investigationScreen },
  { id: "09-archive-login", name: "Archive Login", w: 1280, h: 860, build: loginScreenModern },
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

export { SCREENS };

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
  return `<?xml version="1.0" encoding="UTF-8"?>\n${renderSvg(doc)}\n`;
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
    const svg = `<?xml version="1.0" encoding="UTF-8"?>\n${renderSvg(doc)}\n`;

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
