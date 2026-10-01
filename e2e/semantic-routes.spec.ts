import { test, expect } from '@playwright/test'

const semanticPaths = [
  '/',
  '/portfolio',
  '/swap',
  '/withdraw',
  '/profile',
  '/send',
  '/receive',
  '/notifications',
  '/history',
  '/ecosystem',
  '/buy',
  '/security',
  '/price-alerts',
  '/bank-accounts',
]

test.describe('Semantic wallet deep links', () => {
  for (const pathname of semanticPaths) {
    test(`serves the protected wallet shell at ${pathname}`, async ({ page }) => {
      await page.goto(pathname)
      await expect(page).toHaveURL(new RegExp(`${pathname === '/' ? '/$' : `${pathname}$`}`))
      await expect(page.getByRole('heading', { name: 'CTG Wallet' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Iniciar sesión' })).toBeVisible()
    })
  }

  test('preserves semantic browser history before authentication', async ({ page }) => {
    await page.goto('/portfolio')
    await page.goto('/swap')
    await page.goBack()
    await expect(page).toHaveURL(/\/portfolio$/)
    await page.goForward()
    await expect(page).toHaveURL(/\/swap$/)
  })
})

// These remain explicit authenticated contracts until CI has a controlled
// canonical Supabase + Privy identity. They must never be implemented by
// seeding financial state or bypassing the real identity boundary.
test.describe('Authenticated semantic router contracts (fixture required)', () => {
  test.skip('restores the active semantic route after a real reload', async () => {})
  test.skip('maps in-app navigation to Back and Forward browser history', async () => {})
  test.skip('returns to the canonical home route on logout', async () => {})
  test.skip('does not reuse owner-scoped route state after account switch', async () => {})
})
