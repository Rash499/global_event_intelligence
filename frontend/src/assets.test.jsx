import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Self-hosted asset guard.
 *
 * Fonts are declared with plain @font-face in `styles/fonts.css` pointing at
 * files committed in `public/fonts/`. That is a deliberate choice: a
 * bare-specifier import (`@fontsource/inter/400.css`) is resolved by Vite at
 * transform time and is invisible to tsc, Biome and every existing test, so a
 * broken one can only ever surface when a human starts the dev server. That
 * happened twice in review, both times because the installed tree and the
 * lockfile had drifted.
 *
 * Nothing in the font path depends on node_modules, and these tests enforce
 * that: they check the declaration, the file it points at, and the bytes.
 */

const srcDir = resolve(import.meta.dirname);
const frontendDir = resolve(srcDir, "..");
const publicDir = resolve(frontendDir, "public");

const fontsCss = readFileSync(resolve(srcDir, "styles/fonts.css"), "utf8");
const mainSource = readFileSync(resolve(srcDir, "main.tsx"), "utf8");

/** Every `url(...)` a @font-face block points at. */
const fontUrls = [...fontsCss.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map((m) => m[1]);

/** `font-weight: N` inside the same stylesheet. */
const declaredWeights = [...fontsCss.matchAll(/font-weight:\s*(\d{3})/g)].map((m) => m[1]);

describe("font files", () => {
  it("declares at least the six faces the type scale uses", () => {
    // Guards the guard: if the regex stops matching, every test below would
    // pass vacuously on an empty list.
    expect(fontUrls.length).toBeGreaterThanOrEqual(6);
    expect(new Set(declaredWeights)).toEqual(new Set(["400", "500", "600", "700"]));
  });

  it("points every @font-face at a file that exists in public/", () => {
    const missing = fontUrls.filter((url) => {
      // Only absolute app-root URLs are meaningful here; a relative or
      // package-style URL would reintroduce the resolution problem.
      if (!url.startsWith("/")) return true;
      return !existsSync(resolve(publicDir, url.slice(1)));
    });
    expect(missing).toEqual([]);
  });

  it("serves real woff2 bytes, not empty or mis-copied files", () => {
    // woff2 magic number is "wOF2". A zero-byte or HTML placeholder file
    // would still pass an existence check and fail silently in the browser.
    const bad = fontUrls
      .map((url) => ({ url, path: resolve(publicDir, url.slice(1)) }))
      .filter(({ path }) => {
        const bytes = readFileSync(path);
        return bytes.length < 1024 || bytes.subarray(0, 4).toString("latin1") !== "wOF2";
      })
      .map(({ url }) => url);
    expect(bad).toEqual([]);
  });

  it("ships licences for the self-hosted faces", () => {
    // Both are OFL 1.1, which requires the licence to travel with the font.
    for (const name of ["OFL-Inter.txt", "OFL-IBM-Plex-Mono.txt"]) {
      const path = resolve(frontendDir, "licenses", name);
      expect(existsSync(path), `${name} missing`).toBe(true);
      expect(readFileSync(path, "utf8").toLowerCase()).toContain("open font license");
    }
  });
});

describe("font loading does not depend on node_modules", () => {
  it("imports no font package into the bundle", () => {
    // The failure mode this prevents: `import "@fontsource/inter/…"`.
    const pkgImports = [...mainSource.matchAll(/^import\s+"([^".][^"]*)";$/gm)].map((m) => m[1]).filter((spec) => !spec.startsWith("./"));
    expect(pkgImports).toEqual([]);
  });

  it("declares no font package in package.json", () => {
    const pkg = JSON.parse(readFileSync(resolve(frontendDir, "package.json"), "utf8"));
    const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
    expect(Object.keys(deps).filter((name) => name.startsWith("@fontsource/"))).toEqual([]);
  });

  it("wires fonts.css into the stylesheet entry before tokens", () => {
    const index = readFileSync(resolve(srcDir, "styles/index.css"), "utf8");
    const fontAt = index.indexOf('@import "./fonts.css"');
    const tokenAt = index.indexOf('@import "./tokens.css"');
    expect(fontAt).toBeGreaterThanOrEqual(0);
    expect(fontAt).toBeLessThan(tokenAt);
  });

  it("keeps the token font stacks matching the declared families", () => {
    // If --font-sans named something fonts.css does not declare, the browser
    // would silently fall back and the whole type scale would be wrong.
    const tokens = readFileSync(resolve(srcDir, "styles/tokens.css"), "utf8");
    expect(tokens).toMatch(/--font-sans:\s*Inter,/);
    expect(tokens).toMatch(/--font-mono:\s*"IBM Plex Mono",/);
  });
});
