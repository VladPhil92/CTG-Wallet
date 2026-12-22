import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

/**
 * Authenticated screens rendered with SYNTHETIC data (src/preview, enabled only by
 * VITE_E2E_PREVIEW_SHELL in test builds and removed from production bundles).
 *
 * This is a layout/accessibility harness, not financial evidence: the numbers are
 * invented and live only in React Query memory. It proves the real screens render
 * and meet WCAG 2.1 A/AA for critical and serious issues; it says nothing about
 * balances, identity or money movement, which stay covered by the canonical tests.
 */
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']
const BLOCKING_IMPACTS = new Set(['critical', 'serious'])

const SCREENS = [
  { id: 'home', ready: 'Mis activos' },
  { id: 'portfolio', ready: 'Portafolio' },
  { id: 'swap', ready: 'Swap' },
  { id: 'offramp', ready: 'Retirar' },
  { id: 'profile', ready: 'Perfil' },
] as const

// Screens reached from the main ones. `send` is excluded: it needs a Privy provider and is
// the financial surface whose execution stays gated.
const SECONDARY_SCREENS = [
  { id: 'receive', ready: 'Recibir' },
  { id: 'history', ready: 'Actividad CTG One' },
  { id: 'notifications', ready: 'Notificaciones' },
  { id: 'security', ready: 'Seguridad' },
  { id: 'alerts', ready: 'Alertas de precio' },
  { id: 'ecosystem', ready: 'Ecosistema CTG One' },
  { id: 'fiataccounts', ready: 'Saldos y equivalencias' },
  { id: 'buy', ready: 'Comprar / Recargar' },
] as const

test.describe('Authenticated screens with synthetic data', () => {
  for (const screen of [...SCREENS, ...SECONDARY_SCREENS]) {
    test(`${screen.id}: renders and has no critical or serious WCAG issues`, async ({ page }) => {
      const pageErrors: string[] = []
      page.on('pageerror', error => pageErrors.push(String(error)))

      await page.goto(`/?preview=${screen.id}`)
      await expect(page.getByText(screen.ready, { exact: false }).first()).toBeVisible()
      await expect(page.getByRole('navigation', { name: 'Navegación de billetera' })).toBeVisible()

      const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()
      const blocking = results.violations.filter(v => BLOCKING_IMPACTS.has(v.impact ?? ''))
      expect(
        blocking.map(v => `${v.id} (${v.impact}): ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`),
      ).toEqual([])
      expect(pageErrors).toEqual([])
    })
  }

  test('the synthetic balance never claims to be real money', async ({ page }) => {
    await page.goto('/?preview=home')
    await expect(page.getByText('Mis activos')).toBeVisible()
    // Preview fixtures expose no money-movement capability.
    await expect(page.getByRole('button', { name: 'Recargar' })).toBeDisabled()
  })

  test('profile: signing out needs an explicit confirmation and is accessible', async ({ page }) => {
    await page.goto('/?preview=profile')
    await page.getByRole('button', { name: 'Cerrar sesión' }).click()

    const dialog = page.getByRole('alertdialog', { name: '¿Cerrar sesión?' })
    await expect(dialog).toBeVisible()
    // Safe default: focus lands on Cancel, never on the destructive action.
    await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused()
    await expect(dialog).toContainText('todos tus dispositivos')
    await expect(dialog).toContainText('Tus fondos no se mueven')

    const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()
    const blocking = results.violations.filter(v => BLOCKING_IMPACTS.has(v.impact ?? ''))
    expect(blocking.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])

    await dialog.getByRole('button', { name: 'Cancelar' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible()
  })
})
