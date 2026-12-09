import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { supabaseEnvCheck } from "../../vite.env-check";
import pkg from "./package.json" with { type: "json" };
export default defineConfig({
  plugins: [react(), supabaseEnvCheck(loadEnv)],
  envDir: "../..", // one .env at the repo root
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: { rollupOptions: { input: ["index.html", "photo.html"] } }, // photo.html: what the QR code opens on a phone
  test: { environment: "jsdom", globals: true, setupFiles: ["./src/test-setup.ts"], css: false, exclude: ["e2e/**", "node_modules/**"] },
});
