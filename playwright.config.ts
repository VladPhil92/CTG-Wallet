import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 120 * 1000,
    env: {
      ...process.env,
      // Verify only the public/unauthenticated boundary in generic CI. Real
      // authenticated Privy flows require a controlled test identity and must
      // never be simulated by seeding local financial state.
      VITE_E2E_PUBLIC_SHELL: 'true',
      // Renders real authenticated screens with synthetic data, only when the page
      // is opened with ?preview=<screen>. See src/preview and the a11y/preview specs.
      VITE_E2E_PREVIEW_SHELL: 'true',
    },
  },
})