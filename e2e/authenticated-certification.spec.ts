import { expect, test, type Page } from '@playwright/test'

const storageState = process.env.CTG_WALLET_E2E_STORAGE_STATE
const pin = process.env.CTG_WALLET_E2E_PIN
const fixtureReady = Boolean(storageState && pin && /^\d{4}$/.test(pin))

async function unlockIfNeeded(page: Page) {
  if (!pin) return
  const prompt = page.getByText('Bienvenido de vuelta', { exact: true })
  const visible = await prompt.isVisible({ timeout: 2_500 }).catch(() => false)
  if (!visible) return

  for (const digit of pin) {
    await page.getByRole('button', { name: digit, exact: true }).click()
  }
  await expect(prompt).toBeHidden({ timeout: 15_000 })
}

async function expectNoRuntimeCrash(page: Page) {
  await expect(page.getByText('Algo salió mal', { exact: true })).toHaveCount(0)
  await expect(page.getByText('No se pudo cargar esta pantalla', { exact: true })).toHaveCount(0)
}

async function expectFullyCertifiedWallet(page: Page) {
  await expect(page.locator('[data-ctg-wallet-identity-readonly="true"]')).toHaveCount(0)
  await expect(page.getByText('CTG One canonical', { exact: true })).toBeVisible({ timeout: 20_000 })
  await expectNoRuntimeCrash(page)
}

test.describe('Authenticated production identity + navigation certification', () => {
  test.skip(
    !fixtureReady,
    'Requires CTG_WALLET_E2E_STORAGE_STATE and a 4-digit CTG_WALLET_E2E_PIN from a controlled real CTG One + Privy test identity.',
  )

  test('preserves the verified principal and /profile route through a real reload', async ({ page }) => {
    await page.goto('/profile', { waitUntil: 'domcontentloaded' })
    await unlockIfNeeded(page)

    await expect(page).toHaveURL(/\/profile(?:[?#].*)?$/)
    await expect(page.getByRole('heading', { name: 'Perfil', exact: true })).toBeVisible({ timeout: 20_000 })
    await expectFullyCertifiedWallet(page)

    const before = await page.evaluate(() => {
      const raw = window.sessionStorage.getItem('ctg.wallet.navigation.v2')
      if (!raw) return null
      const record = JSON.parse(raw) as Record<string, unknown>
      return {
        version: record.version,
        screen: record.screen,
        ownerBound: typeof record.ownerId === 'string' && record.ownerId.length > 0,
      }
    })
    expect(before).toEqual({
      version: 'ctg-wallet-navigation-v2',
      screen: 'profile',
      ownerBound: true,
    })

    await page.reload({ waitUntil: 'domcontentloaded' })
    await unlockIfNeeded(page)

    await expect(page).toHaveURL(/\/profile(?:[?#].*)?$/)
    await expect(page.getByRole('heading', { name: 'Perfil', exact: true })).toBeVisible({ timeout: 20_000 })
    await expectFullyCertifiedWallet(page)
  })

  test('maps authenticated in-app navigation to browser Back and Forward without identity drift', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await unlockIfNeeded(page)
    await expectNoRuntimeCrash(page)

    await page.getByRole('button', { name: /portafolio/i }).click()
    await expect(page).toHaveURL(/\/portfolio(?:[?#].*)?$/)
    await expectNoRuntimeCrash(page)

    await page.getByRole('button', { name: /swap/i }).click()
    await expect(page).toHaveURL(/\/swap(?:[?#].*)?$/)
    await expectNoRuntimeCrash(page)

    await page.goBack({ waitUntil: 'domcontentloaded' })
    await expect(page).toHaveURL(/\/portfolio(?:[?#].*)?$/)
    await expectNoRuntimeCrash(page)

    await page.goForward({ waitUntil: 'domcontentloaded' })
    await expect(page).toHaveURL(/\/swap(?:[?#].*)?$/)
    await expectNoRuntimeCrash(page)

    const routeRecord = await page.evaluate(() => {
      const raw = window.sessionStorage.getItem('ctg.wallet.navigation.v2')
      if (!raw) return null
      const record = JSON.parse(raw) as Record<string, unknown>
      return {
        version: record.version,
        screen: record.screen,
        ownerBound: typeof record.ownerId === 'string' && record.ownerId.length > 0,
      }
    })
    expect(routeRecord).toEqual({
      version: 'ctg-wallet-navigation-v2',
      screen: 'swap',
      ownerBound: true,
    })
  })
})
