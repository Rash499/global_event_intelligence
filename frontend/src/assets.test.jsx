import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Self-hosted asset guard.
 *
 * These imports are not resolvable by TypeScript, so nothing in the normal
 * typecheck/lint/test path protects them — a wrong path only surfaces when
 * Vite tries to transform `main.tsx`, which is to say when a human runs the
 * dev server. That is how `Failed to resolve import
 * "@fontsource/inter/400.css"` reached a reviewer once already.
 *
 * This test reads `main.tsx`, extracts the bare-specifier imports that are not
 * relative, and resolves each against the installed tree.
 */
const srcDir = resolve(import.meta.dirname);
const mainSource = readFileSync(resolve(srcDir, "main.tsx"), "utf8");

/** `import "@scope/pkg/file.css";` → "@scope/pkg/file.css" */
const bareImports = [...mainSource.matchAll(/^import\s+"([^".][^"]*)";$/gm)].map((m) => m[1]);

describe("main.tsx module imports", () => {
  it("finds the bare-specifier imports it is meant to check", () => {
    // Guards the guard: a regex that silently matches nothing would make
    // every assertion below vacuously true.
    expect(bareImports.length).toBeGreaterThanOrEqual(6);
  });

  it("resolves every bare import against node_modules", () => {
    const missing = bareImports.filter((spec) => !existsSync(resolve(srcDir, "../node_modules", spec)));
    expect(missing).toEqual([]);
  });

  it("declares the font packages it imports", () => {
    const pkg = JSON.parse(readFileSync(resolve(srcDir, "../package.json"), "utf8"));
    const declared = new Set([...Object.keys(pkg.dependencies || {}), ...Object.keys(pkg.devDependencies || {})]);
    const imported = [...new Set(bareImports.map((spec) => spec.split("/").slice(0, spec.startsWith("@") ? 2 : 1).join("/")))];
    const undeclared = imported.filter((name) => !declared.has(name));

    // An undeclared bare import can still resolve locally as a transitive
    // dependency, then fail under `npm ci`. That was the exact failure mode
    // for @fontsource before it was added to package.json.
    expect(undeclared).toEqual([]);
  });

  it("imports latin subsets, not full multi-script indexes", () => {
    // The full index pulls cyrillic/greek/vietnamese woff2 for every weight:
    // 38 files / ~1.4MB instead of 6 files / 288KB, for zero rendered gain.
    const fullIndexFonts = bareImports.filter((spec) => /^@fontsource\/[a-z-]+\/\d{3}\.css$/.test(spec));
    expect(fullIndexFonts).toEqual([]);
  });
});
