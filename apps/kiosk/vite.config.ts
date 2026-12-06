import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import pkg from "./package.json" with { type: "json" };
export default defineConfig({
  plugins: [react()],
  envDir: "../..", // one .env at the repo root
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  test: { environment: "jsdom", globals: true, setupFiles: ["./src/test-setup.ts"], css: false, exclude: ["e2e/**", "node_modules/**"] },
});
