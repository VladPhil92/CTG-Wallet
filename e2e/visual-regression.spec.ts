import { test, expect } from '@playwright/test'

/**
 * Visual regression for the public welcome screen and the five main screens.
 *
 * The main screens are rendered by the preview shell with SYNTHETIC data (see
 * src/preview), so these baselines prove layout and styling only, never balances
 * or identity. Real authenticated flows are not simulated with seeded local
 * financial state. Baselines are Linux/Chromium renders; regenerate them
 * deliberately with `npm run test:visual:update` and review the image diff in
 * the pull request. An unexplained diff is a regression, not noise to accept.
 */
const viewports = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'mobile', width: 390, height: 844 },
]

for (const viewport of viewports) {
  test.describe(`Visual — public shell (${viewport.name})`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } })

    test('welcome screen matches the approved baseline', async ({ page }) => {
      await page.goto('/')
      await page.getByRole('button', { name: /iniciar sesión/i }).waitFor()
      await page.evaluate(() => document.fonts.ready)
      await expect(page).toHaveScreenshot(`welcome-${viewport.name}.png`, {
        animations: 'disabled',
        caret: 'hide',
        threshold: 0.1,
        maxDiffPixels: 50,
      })
    })
  })
}

const previewScreens = ['home', 'portfolio', 'swap', 'offramp', 'profile'] as const

for (const viewport of viewports) {
  test.describe(`Visual — main screens, synthetic data (${viewport.name})`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } })

    for (const screen of previewScreens) {
      test(`${screen} matches the approved baseline`, async ({ page }) => {
        await page.goto(`/?preview=${screen}`)
        await page.locator(`[data-preview-screen="${screen}"]`).waitFor()
        await page.evaluate(() => document.fonts.ready)
        await expect(page).toHaveScreenshot(`${screen}-${viewport.name}.png`, {
          animations: 'disabled',
          caret: 'hide',
          threshold: 0.1,
          maxDiffPixels: 50,
        })
      })
    }
  })
}
