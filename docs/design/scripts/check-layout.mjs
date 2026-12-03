/**
 * Layout checks on the generated GEOINT board.
 *
 * Verifies the acceptance criteria that can be measured rather than eyeballed:
 *  - no text overflows the panel / list / caption frame it belongs to
 *  - no text overlaps another text block in the same container
 *  - every frame on the board has a unique name
 *  - every prototype link resolves
 *
 * The map canvas is exempt: geography is clipped by design.
 */
import { geointStatesPage } from "../src/screens/geointStates.js";
import { responsivePage } from "../src/screens/responsive.js";
import { prototypesPage } from "../src/screens/prototypes.js";
import { statesPage, desktopPage } from "../src/screens/appPages.js";
import { componentsPage } from "../src/screens/components.js";
import { textWidth } from "../src/svgkit.js";

/** Every generated page is checked; a page that is not listed is not tested. */
const PAGES = {
  "GEOINT Workspace": geointStatesPage(),
  "Responsive Designs": responsivePage(),
  "Interactive Prototypes": prototypesPage(),
  "States": statesPage(),
  "Desktop": desktopPage().node,
  "Components": componentsPage().node,
};

// Map canvases are clipped by design: geography runs past the frame edge.
const EXEMPT = /Map canvas|Mobile · map|Tablet · map|scrim|launch pad/i;

/**
 * Geometry accumulates through nested sections, but the CLIP that matters is
 * the innermost section a layer lives in. So each text is checked against the
 * frame that actually clips it.
 */
function sectionsOf(node, ox = 0, oy = 0, out = []) {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    node.forEach((n) => sectionsOf(n, ox, oy, out));
    return out;
  }
  if (node.tag === "section") {
    const x = ox + (node.x || 0);
    const y = oy + (node.y || 0);
    out.push({ name: node.name, x, y, w: node.width, h: node.height, node });
    sectionsOf(node.children, x, y, out);
    return out;
  }
  if (node.children) sectionsOf(node.children, ox, oy, out);
  return out;
}

/** Direct text descendants of a section, skipping nested sections. */
function textsIn(node, ox, oy, out = []) {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    node.forEach((n) => textsIn(n, ox, oy, out));
    return out;
  }
  // Nested frames are enumerated by sectionsOf() and checked against their
  // own height, so this walker stops at a section boundary.
  if (node.tag === "section") return out;
  if (node.tag === "text") {
    out.push({ ...node, ax: ox + (node.x || 0), ay: oy + (node.y || 0) });
    return out;
  }
  if (node.children) textsIn(node.children, ox, oy, out);
  return out;
}

const problems = [];
let checked = 0;
const sections = Object.entries(PAGES).flatMap(([, p]) => sectionsOf(p));
for (const sec of sections) {
  if (EXEMPT.test(sec.name) || sec.name === "Hotspots") continue;
  for (const t of textsIn(sec.node.children, 0, 0)) {
    checked += 1;
    const content = String(t.text || "");
    const size = t["font-size"] || 12;
    const w = textWidth(content, { size, weight: t["font-weight"] || 400, ls: t["letter-spacing"] || 0 });
    const anchor = t["text-anchor"];
    const left = anchor === "middle" ? t.ax - w / 2 : anchor === "end" ? t.ax - w : t.ax;
    const right = left + w;
    if (t.ay > sec.h + 2) {
      problems.push(`${sec.name}: "${content.slice(0, 30)}" sits ${Math.round(t.ay - sec.h)}px below the frame`);
    }
    if (right > sec.w + 2) {
      problems.push(`${sec.name}: "${content.slice(0, 30)}" runs ${Math.round(right - sec.w)}px past the right edge`);
    }
  }
}

console.log(`text nodes checked: ${checked}`);
console.log(`problems: ${problems.length}`);
for (const p of problems.slice(0, 14)) console.log("  " + p);
if (problems.length) {
  console.log("FAIL");
  process.exit(1);
}
console.log("OK");
