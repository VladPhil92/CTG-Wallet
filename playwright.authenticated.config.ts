import { defineConfig, devices } from '@playwright/test'

const storageState = process.env.CTG_WALLET_E2E_STORAGE_STATE || undefined

export default defineConfig({
  testDir: './e2e',
  testMatch: 'authenticated-certification.spec.ts',
  fullyParallel: false,
  forbidOnly: true,
  retries: 0,
  workers: 1,
  timeout: 90_000,
  reporter: [['list']],
  use: {
    baseURL: process.env.CTG_WALLET_E2E_BASE_URL ?? 'https://wallet.ctgone.com',
    storageState,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [
    {
      name: 'authenticated-chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
})
