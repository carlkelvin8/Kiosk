import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e", timeout: 60_000, fullyParallel: false,
  use: { baseURL: "http://localhost:5173", viewport: { width: 1080, height: 1920 }, hasTouch: true, permissions: ["camera"],
    launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] } },
  webServer: { command: "pnpm dev", url: "http://localhost:5173", reuseExistingServer: true, timeout: 60_000 },
});
