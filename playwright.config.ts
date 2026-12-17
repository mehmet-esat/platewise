import { defineConfig } from "@playwright/test";

// Sistemdeki Microsoft Edge kullanılır; Playwright tarayıcısı indirilmez.
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  workers: 2,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:5180/",
    channel: "msedge",
    locale: "tr-TR",
    timezoneId: "Europe/Istanbul",
    viewport: { width: 390, height: 844 },
  },
  webServer: { command: "npm run dev", url: "http://localhost:5180/", reuseExistingServer: true, timeout: 60_000 },
});
