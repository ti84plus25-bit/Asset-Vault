import { defineConfig, devices } from '@playwright/test'

const base = process.env.BASE_PATH ?? '/asset-vault/'

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:4173${base}`,
    acceptDownloads: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      // Android-telefoon, maar met de afgesproken ontwerpbreedte van 375 px.
      name: 'android-375',
      use: { ...devices['Pixel 7'], viewport: { width: 375, height: 812 } },
    },
  ],
  webServer: {
    // Test de echte productiebuild (met CSP en service worker): eerst `npm run build`.
    command: 'npm run preview',
    url: `http://localhost:4173${base}`,
    reuseExistingServer: !process.env.CI,
  },
})
