/**
 * Documentation consistency check.
 *
 * The docs had 15,077 layers, 16,205 layers and 1,133 layers all presented as
 * current at the same time, because every count was copied by hand and never
 * re-read. Hand-copied numbers rot silently.
 *
 * This reads design-stats.json — written by the build — and fails if any markdown
 * document disagrees with it, or if a giant layer-count constant appears that is
 * not the authoritative one.
 *
 * Run: node scripts/check-docs.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "..");
const STATS = JSON.parse(fs.readFileSync(path.join(ROOT, "design-stats.json"), "utf8"));

const fmt = (n) => n.toLocaleString("en-US");

/** Which claim in a doc maps to which authoritative field. */
const CLAIMS = [
  { field: "pages", phrase: "pages", re: /\b(\d+)\s+pages\b/g },
  { field: "layers", phrase: "layers", re: /\b([\d,]{4,})\s+(?:editable\s+)?layers\b/g },
  { field: "paintStyles", phrase: "paint styles", re: /\b(\d+)\s+paint\s+styles\b/g },
  { field: "textStyles", phrase: "text styles", re: /\b(\d+)\s+text\s+styles\b/g },
];

/** Docs that must agree, and docs that are historical and therefore exempt. */
const DOCS = fs
  .readdirSync(ROOT)
  .filter((f) => f.endsWith(".md"))
  .concat(["figma-plugin/README.md"]);

/**
 * A doc may describe history — "the earlier 3-page output was 1,133 layers" is a
 * true statement about the past, not a stale current figure. Those lines are
 * skipped, but only when they say so.
 */
const HISTORICAL = /\b(earlier|previous|previously|originally|formerly|historical|superseded|was|used to|at the time|first build|no longer)\b/i;

const problems = [];
const checked = [];

for (const doc of DOCS) {
  const file = path.join(ROOT, doc);
  if (!fs.existsSync(file)) continue;
  const text = fs.readFileSync(file, "utf8");
  // A document may declare itself a historical record. This is an explicit,
  // greppable marker rather than a guess, so an exemption is always reviewable.
  if (/<!--\s*docs-check:\s*historical/.test(text)) {
    console.log(`  ${doc} — historical record, figures exempt`);
    continue;
  }
  const lines = text.split("\n");
  let hits = 0;

  lines.forEach((line, i) => {
    if (HISTORICAL.test(line)) return;
    for (const { field, phrase, re } of CLAIMS) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(line)) !== null) {
        const raw = m[1].replace(/,/g, "");
        const claimed = Number(raw);
        // Ignore small numbers that are obviously prose (e.g. "three pages"),
        // and the page-count word in ordinary sentences like "all 19 pages".
        if (field === "pages" && claimed > 40) continue;
        if (field === "layers" && claimed < 100) continue;
        const actual = STATS[field];
        if (claimed !== actual) {
          problems.push(`${doc}:${i + 1}  claims ${fmt(claimed)} ${phrase}, build says ${fmt(actual)}\n    ${line.trim().slice(0, 120)}`);
        }
        hits += 1;
      }
    }
  });
  if (hits) checked.push(`${doc} (${hits} claim${hits === 1 ? "" : "s"})`);
}

console.log(`authoritative stats: ${STATS.pages} pages · ${fmt(STATS.layers)} layers · ${STATS.paintStyles} paint / ${STATS.textStyles} text styles · ${STATS.componentSets} component sets (${STATS.componentVariants} variants)`);
console.log(`source: design-stats.json (written by scripts/simulate-figma-plugin.mjs)`);
console.log(`documents with claims checked: ${checked.length}`);
for (const c of checked) console.log(`  ${c}`);

if (problems.length) {
  console.log("");
  for (const p of problems) console.log(`FAIL  ${p}`);
  console.log(`\n${problems.length} stale figure(s). Update the doc, or mark the line as historical.`);
  process.exit(1);
}
console.log("\nOK — every current figure matches the build");
