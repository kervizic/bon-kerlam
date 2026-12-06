import { defineConfig, devices } from "@playwright/test";

/**
 * Smoke e2e en mode démo, sur le build de production servi sous /react/
 * (vite preview). Navigateurs : ceux de Playwright 1.59.1 (chromium 1217).
 */
const PORT = 4180;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}/react/`,
    // Locale et fuseau d'un iPhone français : heures en 24 h dans les champs natifs.
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    launchOptions: { args: ["--lang=fr-FR"] },
    trace: "retain-on-failure",
  },
  projects: [
    { name: "bureau", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 },
    },
  ],
  webServer: {
    // Build de TEST (démo interne), distinct du build de production servi sous /react/.
    command: `npx vite build --mode demo --outDir dist-demo --emptyOutDir >/dev/null && npx vite preview --mode demo --outDir dist-demo --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/react/`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
