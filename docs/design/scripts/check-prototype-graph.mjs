/** Simulates the importer's name resolution against the real payload. */
import { geointStatesPage } from "../src/screens/geointStates.js";
import { desktopPage } from "../src/screens/appPages.js";

/** Frames that live on OTHER pages, by the name a hotspot targets. */
const CROSS_PAGE = new Set(["3.1 Event Investigation"]);

const page = geointStatesPage();
const sections = page.children.filter((n) => n.tag === "section");

// The importer names a section frame by its name, and resolves a hotspot by
// searching all node names. Model exactly that.
const names = new Map();
let dupes = 0;
const walk = (n, isTop) => {
  if (!n || typeof n !== "object") return;
  if (Array.isArray(n)) return n.forEach((c) => walk(c));
  if (n.tag === "section") {
    if (isTop) {
      if (names.has(n.name)) dupes += 1;
      names.set(n.name, n);
    }
    (n.children || []).forEach((c) => walk(c, false));
  } else if (n.children) n.children.forEach((c) => walk(c, false));
};
sections.forEach((s) => walk(s, true));

const hotspots = [];
// The faithful desktop page carries its own hotspots, one per audited flow.
const appPage = desktopPage();
for (const n of appPage.node.children) {
  if (n && n.kind === "hotspot") hotspots.push(n);
}
// Section frames on the faithful page are prototype targets too.
for (const n of appPage.node.children) {
  if (n && n.tag === "section") {
    if (names.has(n.name)) dupes += 1;
    names.set(n.name, n);
  }
}
const collect = (n) => {
  if (!n || typeof n !== "object") return;
  if (Array.isArray(n)) return n.forEach(collect);
  if (n.tag === "hotspot") hotspots.push(n);
  if (n.children) n.children.forEach(collect);
};
sections.forEach(collect);

const topNames = new Set([...names.keys()]);
const unresolved = hotspots.filter((h) => h.link && !topNames.has(h.link) && !CROSS_PAGE.has(h.link));
console.log("frames:", topNames.size, "| duplicate frame names:", dupes);
console.log("hotspots:", hotspots.length);
console.log("cross-page links:", hotspots.filter((h) => CROSS_PAGE.has(h.link)).length);
console.log("unresolved links:", unresolved.length);
if (dupes) console.log("FAIL: frame names must be unique");
if (unresolved.length) {
  unresolved.forEach((u) => console.log("  ->", u.name, "=>", u.link));
  process.exit(1);
}
const perFrame = {};
for (const h of hotspots) if (h.link) perFrame[h.link] = (perFrame[h.link] || 0) + 1;
console.log("inbound per frame:", Object.entries(perFrame).map(([k, v]) => `${k}:${v}`).join(" | "));
console.log(unresolved.length === 0 && dupes === 0 ? "OK" : "FAIL");
