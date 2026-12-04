/**
 * Bundle budget check (frontend performance Phase 2/4).
 *
 * Asserts from the production build output that:
 *  - the 3D globe stack (three / globe.gl) is NOT in the initial
 *    preload set of dist/index.html and stays in its own lazy chunks;
 *  - total eagerly-loaded JS stays under the measured budget.
 *
 * Baseline (2026-12-03): initial JS 2,181 kB raw / 635 kB gzip when
 * the globe stack was preloaded; after lazy map surfaces the budget
 * below is set from the measured after-build with headroom.
 * Run: npm run perf:bundle (builds first unless dist exists with --skip-build).
 */
import { execSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.join(root, "..");
const distDir = path.join(frontendDir, "dist");
const assetsDir = path.join(distDir, "assets");

const BUDGETS = {
  // Eagerly loaded by index.html (entry + modulepreload). Measured
  // after lazy map surfaces; raise only with a recorded reason.
  eagerJsGzipKb: 250,
};

const skipBuild = process.argv.includes("--skip-build");
if (!skipBuild || !existsSync(distDir)) {
  execSync("npm run build", { cwd: frontendDir, stdio: "inherit" });
}

const html = readFileSync(path.join(distDir, "index.html"), "utf8");
const eagerRefs = [...html.matchAll(/(?:src|href)="\/assets\/([^"]+\.js)"/g)].map((m) => m[1]);

function sizeOf(name) {
  const file = path.join(assetsDir, name);
  const raw = statSync(file).size;
  const gzip = gzipSync(readFileSync(file)).length;
  return { name, rawKb: raw / 1024, gzipKb: gzip / 1024 };
}

const eager = [...new Set(eagerRefs)].map(sizeOf);
const eagerGzipKb = eager.reduce((sum, chunk) => sum + chunk.gzipKb, 0);
const failures = [];

for (const chunk of eager) {
  if (/^(three|globe)-/.test(chunk.name)) {
    failures.push(`${chunk.name} is eagerly loaded (${chunk.gzipKb.toFixed(1)} kB gzip) — the 3D stack must stay lazy`);
  }
}
if (eagerGzipKb > BUDGETS.eagerJsGzipKb) {
  failures.push(`eager JS ${eagerGzipKb.toFixed(1)} kB gzip exceeds budget ${BUDGETS.eagerJsGzipKb} kB`);
}

const allChunks = readdirSync(assetsDir)
  .filter((name) => name.endsWith(".js"))
  .map(sizeOf)
  .sort((a, b) => b.rawKb - a.rawKb);

console.log("Bundle report (kB):");
for (const chunk of allChunks) {
  const tag = eager.some((e) => e.name === chunk.name) ? "eager" : "lazy ";
  console.log(`  [${tag}] ${chunk.name.padEnd(42)} raw ${chunk.rawKb.toFixed(1).padStart(8)}  gzip ${chunk.gzipKb.toFixed(1).padStart(7)}`);
}
console.log(`Eager JS total: ${eagerGzipKb.toFixed(1)} kB gzip (budget ${BUDGETS.eagerJsGzipKb} kB)`);

if (failures.length) {
  console.error(`\nBundle budget FAILED:\n${failures.map((f) => ` - ${f}`).join("\n")}`);
  process.exit(1);
}
console.log("Bundle budget: OK");
