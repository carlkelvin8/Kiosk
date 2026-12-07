import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e", timeout: 60_000, fullyParallel: false,
  use: { baseURL: "http://localhost:5183", viewport: { width: 1080, height: 1920 }, hasTouch: true, permissions: ["camera"],
    launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] } },
  // Demo mode: empty Supabase env, so the test never depends on (or pays for) the live backend.
  webServer: { command: "pnpm dev --port 5183 --strictPort", url: "http://localhost:5183", reuseExistingServer: false, timeout: 60_000, env: { VITE_SUPABASE_URL: "", VITE_SUPABASE_ANON_KEY: "" } },
});
