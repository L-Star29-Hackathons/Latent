import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'e2e',
  timeout: 30000,
  expect: { timeout: 4000 },
  use: { channel: process.env.LATENT_BROWSER ?? 'chrome', actionTimeout: 5000 },
  globalSetup: './e2e/server.ts',
  projects: [
    { name: 'desktop', use: { viewport: { width: 1366, height: 768 }, colorScheme: 'light' } },
    {
      name: 'mobile',
      use: {
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
        colorScheme: 'dark',
        reducedMotion: 'reduce',
      },
    },
  ],
})
