import AxeBuilder from '@axe-core/playwright'
import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * Automated WCAG 2.1 A/AA audit of the public, unauthenticated shell.
 *
 * Scope: only surfaces reachable without a canonical identity. Authenticated
 * screens are covered separately in preview-screens.spec.ts, which renders them
 * with synthetic React Query data (never localStorage/Zustand financial state)
 * and proves layout/accessibility only, not balances or identity.
 *
 * Automated checks catch only part of WCAG. A passing run is not a conformance
 * claim; keyboard, screen-reader and device review remain part of release gate G.
 *
 * axe-core cannot decide colour contrast over a CSS gradient and reports those
 * nodes as "incomplete" instead of failing them. Treating that as a pass would
 * hide real defects, so incomplete contrast nodes are measured here from the
 * rendered pixels behind the text and must meet the WCAG AA ratio.
 */
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']
const BLOCKING_IMPACTS = new Set(['critical', 'serious'])

const linear = (channel: number) => {
  const s = channel / 255
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
}
const luminance = (r: number, g: number, b: number) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)

/** Worst-case contrast of an element's text against the pixels rendered behind it. */
async function measureContrast(page: Page, selector: string) {
  const locator = page.locator(selector).first()
  const style = await locator.evaluate(element => {
    const computed = getComputedStyle(element)
    return {
      color: (computed.color.match(/[\d.]+/g) ?? []).map(Number),
      size: parseFloat(computed.fontSize),
      weight: parseInt(computed.fontWeight, 10),
      text: (element.textContent ?? '').trim().slice(0, 40),
    }
  })
  // Hide every glyph so the screenshot contains only the background.
  const hide = await page.addStyleTag({ content: '* { color: transparent !important; text-shadow: none !important; }' })
  const screenshot = (await locator.screenshot()).toString('base64')
  await hide.evaluate(node => (node as Element).remove())

  // Decode in the browser so the test needs no image library.
  const pixels = await page.evaluate(async encoded => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${encoded}`)).blob())
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const context = canvas.getContext('2d')!
    context.drawImage(bitmap, 0, 0)
    return Array.from(context.getImageData(0, 0, bitmap.width, bitmap.height).data)
  }, screenshot)

  const [fr, fg, fb, fa = 1] = style.color
  let worst = Infinity
  for (let i = 0; i < pixels.length; i += 4) {
    const br = pixels[i]
    const bg = pixels[i + 1]
    const bb = pixels[i + 2]
    const tr = fr * fa + br * (1 - fa)
    const tg = fg * fa + bg * (1 - fa)
    const tb = fb * fa + bb * (1 - fa)
    worst = Math.min(worst, contrast(luminance(tr, tg, tb), luminance(br, bg, bb)))
  }
  const large = style.size >= 24 || (style.size >= 18.66 && style.weight >= 700)
  return { ratio: worst, required: large ? 3 : 4.5, label: `${selector} "${style.text}" ${style.size}px` }
}

async function audit(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()
  const blocking = results.violations
    .filter(v => v.impact && BLOCKING_IMPACTS.has(v.impact))
    .map(v => `${v.impact} ${v.id}: ${v.help} (${v.nodes.length} node(s)) ${v.helpUrl}`)
  const advisory = results.violations
    .filter(v => !v.impact || !BLOCKING_IMPACTS.has(v.impact))
    .map(v => `${v.impact} ${v.id}: ${v.help} (${v.nodes.length} node(s))`)

  // axe could not decide (gradient backgrounds): verify from rendered pixels.
  const contrastFailures: string[] = []
  for (const rule of results.incomplete.filter(item => item.id === 'color-contrast')) {
    for (const node of rule.nodes) {
      const measured = await measureContrast(page, node.target.join(' '))
      if (measured.ratio < measured.required) {
        contrastFailures.push(`contrast ${measured.ratio.toFixed(2)}:1 < ${measured.required}:1 — ${measured.label}`)
      }
    }
  }
  // Links inside text blocks must not rely on colour alone: require an underline.
  const colourOnlyLinks: string[] = []
  for (const rule of results.incomplete.filter(item => item.id === 'link-in-text-block')) {
    for (const node of rule.nodes) {
      const underlined = await page.locator(node.target.join(' ')).first()
        .evaluate(element => getComputedStyle(element).textDecorationLine.includes('underline'))
      if (!underlined) colourOnlyLinks.push(`link distinguished by colour only — ${node.target.join(' ')}`)
    }
  }
  return { blocking, advisory, contrastFailures, colourOnlyLinks, passes: results.passes.length }
}

const viewports = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'mobile', width: 390, height: 844 },
]

for (const viewport of viewports) {
  test.describe(`Accessibility — public shell (${viewport.name})`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } })

    test('welcome boundary meets WCAG 2.1 A/AA automated checks', async ({ page }, testInfo) => {
      await page.goto('/')
      await expect(page.getByRole('heading', { name: 'CTG Wallet' })).toBeVisible()

      const result = await audit(page)
      // Guard against a vacuous run: axe must actually have evaluated rules.
      expect(result.passes, 'axe evaluated no rules').toBeGreaterThan(5)
      if (result.advisory.length > 0) {
        await testInfo.attach('advisory-violations.json', {
          body: JSON.stringify(result.advisory, null, 2),
          contentType: 'application/json',
        })
      }
      expect(result.blocking).toEqual([])
      expect(result.contrastFailures).toEqual([])
      expect(result.colourOnlyLinks).toEqual([])
    })

    test('controls are keyboard reachable in order with a visible focus indicator', async ({ page }) => {
      await page.goto('/')
      await expect(page.getByRole('heading', { name: 'CTG Wallet' })).toBeVisible()

      const reached: string[] = []
      for (let i = 0; i < 4; i += 1) {
        await page.keyboard.press('Tab')
        reached.push(await page.evaluate(() => {
          const element = document.activeElement as HTMLElement
          const style = getComputedStyle(element)
          const hasIndicator = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0
          return `${element.tagName}:${(element.textContent ?? '').trim()}:${hasIndicator ? 'focus-ring' : 'NO-FOCUS-INDICATOR'}`
        }))
      }
      expect(reached).toEqual([
        'BUTTON:Iniciar sesión:focus-ring',
        'A:ctgone.com:focus-ring',
        'A:Términos de Servicio:focus-ring',
        'A:Política de Privacidad:focus-ring',
      ])
    })

    test('document declares language and title', async ({ page }) => {
      await page.goto('/')
      await expect(page.getByRole('heading', { name: 'CTG Wallet' })).toBeVisible()
      await expect(page.locator('html')).toHaveAttribute('lang', /^(es|en)/)
      await expect(page).toHaveTitle(/CTG/)
    })
  })
}
