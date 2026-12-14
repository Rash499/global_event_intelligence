/// <reference types="vitest/config" />
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const API_TARGET = process.env.VITE_API_PROXY_TARGET || "http://127.0.0.1:8000";

export default defineConfig({
  plugins: [react()],
  server: {
    // Bind all interfaces so the sandbox preview proxy can reach the dev server.
    host: "0.0.0.0",
    port: Number(process.env.PORT) || 5173,
    strictPort: false,
    // Preview hosts are proxied under a dynamic domain, so the allowlist is
    // permissive here. Production builds are served statically and do not use
    // the dev server.
    allowedHosts: true,
    proxy: {
      // The app calls relative /api URLs; Vite forwards them to FastAPI. This
      // keeps the browser from ever calling localhost directly, which would
      // break inside the preview environment.
      "/api": {
        target: API_TARGET,
        changeOrigin: true,
        // WebSocket proxying is required for the Phase 5 realtime
        // socket (/api/realtime/ws); without it the dev/preview
        // socket cannot reach FastAPI.
        ws: true,
      },
    },
  },
  preview: {
    host: "0.0.0.0",
    port: Number(process.env.PORT) || 4173,
    allowedHosts: true,
  },
  build: {
    // No manualChunks (frontend performance Phase 2): the old object
    // form forced three/globe.gl into named chunks, and Rollup placed a
    // shared CJS-interop helper in the globe chunk that the entry then
    // imported statically — modulepreloading 1.7 MB of 3D stack for
    // every visitor, including the signed-out landing page. Lazy
    // React.lazy boundaries (MapView surfaces, AuthLanding globe) now
    // define the split; Rollup's automatic chunking keeps the 3D stack
    // in the lazy closure where it belongs.
    chunkSizeWarningLimit: 1300,
  },
  test: {
    environment: "jsdom",
    globals: false,
    setupFiles: ["./src/test/setup.ts"],
    css: false,
    include: ["src/**/*.test.{js,jsx,ts,tsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "json-summary", "json"],
      // Anti-regression gates, set below the measured baseline
      // (2026-11: lines 62%, branches 82%, functions 69%) with margin
      // for environment noise. Raise gradually; never lower silently.
      // See docs/engineering/testing-strategy.md.
      thresholds: {
        lines: 55,
        statements: 55,
        functions: 60,
        branches: 75,
      },
      include: [
        "src/hooks/**",
        "src/navigation/**",
        "src/components/ui/**",
        "src/components/Navbar.jsx",
        "src/components/StatsBar.jsx",
        "src/components/EventList.jsx",
        "src/components/CategoryFilter.jsx",
        "src/components/AlertToast.jsx",
        "src/components/workspace/**",
        "src/services/format.jsx",
      ],
    },
  },
});
