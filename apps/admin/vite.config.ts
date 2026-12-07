import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { supabaseEnvCheck } from "../../vite.env-check";
export default defineConfig({
  plugins: [react(), supabaseEnvCheck(loadEnv)],
  envDir: "../..", // one .env at the repo root
  test: { environment: "jsdom", globals: true, setupFiles: ["./src/test-setup.ts"], css: false },
});
