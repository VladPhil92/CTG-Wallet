import { test, expect } from '@playwright/test'

/**
 * Browser contract for the current CTG Wallet authentication boundary.
 *
 * The app intentionally renders WelcomeScreen until Privy has authenticated the
 * user. Home/portfolio assertions require an authenticated Privy fixture and
 * must not be faked with browser-local state: doing so would bypass the exact
 * identity boundary this repository is converging toward.
 */
test.describe('Unauthenticated wallet shell', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
  })

  test('loads the CTG Wallet welcome boundary', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'CTG Wallet' })).toBeVisible()
    await expect(page.getByText('Tu billetera cripto para el ecosistema CTG One en Polygon')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Comenzar' })).toBeVisible()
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

// Authenticated E2E needs a controlled Privy test identity. Keep these explicit
// rather than bypassing authentication with mocked financial state.
test.describe('Authenticated critical flows (fixture required)', () => {
  test.skip('renders canonical home and portfolio after trusted login', async () => {})
  test.skip('completes send transaction flow', async () => {})
  test.skip('completes swap transaction flow', async () => {})
  test.skip('completes off-ramp flow', async () => {})
  test.skip('handles PIN unlock flow', async () => {})
})
