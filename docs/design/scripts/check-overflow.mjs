/**
 * Frame overflow check.
 *
 * A page frame declares w/h in build.js. If the authored content is taller or
 * wider than that, Figma clips it — the layer exists, the reviewer never sees
 * it. That is exactly how the foundations page lost its grid and type sections
 * on first build. This walks every screen's tree and compares the real extent
 * against the declared frame, so the failure is loud instead of invisible.
 *
 * A small tolerance is allowed for deliberate bleed (a section may sit 1-2px
 * outside its frame on purpose), but nothing structural.
 */
import * as build from "../build.js";
import { SCREENS } from "../build.js";

const TOLERANCE = 2;

function extent(node, ox = 0, oy = 0) {
  if (!node || typeof node !== "object") return null;
  const x = ox + (typeof node.x === "number" ? node.x : 0);
  const y = oy + (typeof node.y === "number" ? node.y : 0);

  // `transform: translate(..) scale(..)` moves and shrinks a group's children
  // without moving the group itself. Ignoring the scale made every scaled
  // specimen look like it overflowed, so both parts are applied here.
  let tx = 0;
  let ty = 0;
  let sc = 1;
  if (typeof node.transform === "string") {
    const m = node.transform.match(/translate\(\s*(-?[\d.]+)[ ,]+(-?[\d.]+)/);
    if (m) { tx = parseFloat(m[1]); ty = parseFloat(m[2]); }
    const s = node.transform.match(/scale\(\s*(-?[\d.]+)/);
    if (s) sc = parseFloat(s[1]);
  }

  const w0 = typeof node.width === "number" ? node.width : typeof node.w === "number" ? node.w : 0;
  const h0 = typeof node.height === "number" ? node.height : typeof node.h === "number" ? node.h : 0;
  const w = w0 * sc;
  const h = h0 * sc;
  const cx = x + tx;
  const cy = y + ty;

  const box = { x1: cx, y1: cy, x2: cx + w, y2: cy + h };
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      const b = extent(child, cx, cy);
      if (b && sc !== 1) {
        // Children inherit the group's scale, measured from the group origin.
        b.x1 = cx + (b.x1 - cx) * sc; b.x2 = cx + (b.x2 - cx) * sc;
        b.y1 = cy + (b.y1 - cy) * sc; b.y2 = cy + (b.y2 - cy) * sc;
      }
      if (!b) continue;
      box.x1 = Math.min(box.x1, b.x1);
      box.y1 = Math.min(box.y1, b.y1);
      box.x2 = Math.max(box.x2, b.x2);
      box.y2 = Math.max(box.y2, b.y2);
    }
  }
  return box;
}

const problems = [];
const rows = [];

for (const screen of SCREENS) {
  const tree = screen.build();
  const nodes = tree.raw !== undefined ? [] : tree.children || tree.nodes || [];
  let maxX = 0;
  let maxY = 0;
  for (const n of nodes) {
    const b = extent(n);
    if (!b) continue;
    maxX = Math.max(maxX, b.x2);
    maxY = Math.max(maxY, b.y2);
  }
  rows.push({ id: screen.id, w: screen.w, h: screen.h, maxX: Math.round(maxX), maxY: Math.round(maxY) });

  if (maxY > screen.h + TOLERANCE) {
    problems.push(`${screen.id}: content is ${Math.round(maxY - screen.h)}px taller than the ${screen.h}px frame — the bottom is clipped`);
  }
  if (maxX > screen.w + TOLERANCE) {
    problems.push(`${screen.id}: content is ${Math.round(maxX - screen.w)}px wider than the ${screen.w}px frame — the right edge is clipped`);
  }
}

console.log(`frames checked: ${rows.length}`);
for (const r of rows) {
  const over = r.maxY > r.h + TOLERANCE ? `  OVER by ${r.maxY - r.h}px` : "";
  console.log(`  ${r.id.padEnd(26)} ${String(r.w).padStart(5)}x${String(r.h).padStart(5)}  content ${String(r.maxX).padStart(5)}x${String(r.maxY).padStart(5)}${over}`);
}

if (problems.length) {
  console.log("");
  for (const p of problems) console.log(`FAIL  ${p}`);
  process.exit(1);
}
console.log("\nOK — no frame clips its content");
