import { test, expect } from '@playwright/test'

/**
 * Browser contract for the current CTG Wallet authentication boundary.
 *
 * The app intentionally renders the canonical CTG One sign-in surface until a
 * Supabase session exists. Portfolio assertions require a controlled canonical
 * identity fixture; browser-local state must never bypass the real identity
 * boundary this repository is converging toward.
 */
test.describe('Unauthenticated wallet shell', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
  })

  test('loads the CTG Wallet welcome boundary', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'CTG Wallet' })).toBeVisible()
    await expect(page.getByText('Tu billetera del ecosistema CTG One')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Iniciar sesión' })).toBeVisible()
  })

  test('does not expose authenticated portfolio content before login', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'CTG Wallet' })).toBeVisible()
    await expect(page.getByText('Portafolio Total')).toHaveCount(0)
    await expect(page.getByText('Mis Activos')).toHaveCount(0)
  })

  test('shows the public legal links required before authentication', async ({ page }) => {
    const terms = page.getByRole('link', { name: 'Términos de Servicio' })
    const privacy = page.getByRole('link', { name: 'Política de Privacidad' })

    await expect(terms).toBeVisible()
    await expect(terms).toHaveAttribute('href', 'https://ctgone.com/terms')
    await expect(privacy).toBeVisible()
    await expect(privacy).toHaveAttribute('href', 'https://ctgone.com/privacy')
  })
})

// Authenticated E2E needs a controlled canonical Supabase + Privy test identity.
// Keep these explicit rather than bypassing authentication with mocked financial state.
test.describe('Authenticated critical flows (fixture required)', () => {
  test.skip('renders canonical home and portfolio after trusted login', async () => {})
  test.skip('completes send transaction flow', async () => {})
  test.skip('completes swap transaction flow', async () => {})
  test.skip('completes off-ramp flow', async () => {})
  test.skip('handles PIN unlock flow', async () => {})
})
