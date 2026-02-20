import { test, expect } from '@playwright/test'

test.describe('HomeScreen', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
  })

  test('should load the home screen', async ({ page }) => {
    // Wait for app to load
    await page.waitForSelector('text=CTG Wallet', { timeout: 10000 })
    
    // Check main elements are present
    await expect(page.locator('text=CTG Wallet')).toBeVisible()
    await expect(page.locator('text=Portafolio Total')).toBeVisible()
  })

  test('should display quick action buttons', async ({ page }) => {
    await page.waitForSelector('text=CTG Wallet')
    
    // Verify quick action buttons
    await expect(page.locator('text=Enviar')).toBeVisible()
    await expect(page.locator('text=Recibir')).toBeVisible()
    await expect(page.locator('text=Swap')).toBeVisible()
    await expect(page.locator('text=A Banco')).toBeVisible()
  })

  test('should display asset list', async ({ page }) => {
    await page.waitForSelector('text=CTG Wallet')
    
    // Check "Mis Activos" section
    await expect(page.locator('text=Mis Activos')).toBeVisible()
  })

  test('should toggle balance visibility', async ({ page }) => {
    await page.waitForSelector('text=Portafolio Total')
    
    // Find the eye icon button (toggle visibility)
    const toggleButton = page.locator('button:has(svg)').first()
    
    // Click to hide balance
    await toggleButton.click()
    
    // Balance should be hidden (shown as dots)
    await expect(page.locator('text=••••••')).toBeVisible()
    
    // Click again to show balance
    await toggleButton.click()
    
    // Balance should be visible again (check for $ sign)
    await expect(page.locator('text=/\\$/')).toBeVisible()
  })

  test('should navigate between currencies', async ({ page }) => {
    await page.waitForSelector('text=Portafolio Total')
    
    // Find currency switcher button
    const currencyButton = page.locator('button:has-text("COP")')
    
    if (await currencyButton.isVisible()) {
      // Click to cycle through currencies
      await currencyButton.click()
      
      // Should change to next currency (USD, EUR, or MXN)
      // We check if button text changed
      const newText = await currencyButton.textContent()
      expect(newText).not.toBe('COP')
    }
  })
})

test.describe('Navigation', () => {
  test('should navigate to other screens via bottom nav', async ({ page }) => {
    await page.goto('/')
    await page.waitForSelector('text=CTG Wallet')
    
    // Portfolio tab
    const portfolioTab = page.locator('button[aria-label="Portfolio"], button:has-text("Portfolio")').first()
    if (await portfolioTab.isVisible()) {
      await portfolioTab.click()
      await page.waitForTimeout(500)
    }
    
    // Swap tab
    const swapTab = page.locator('button[aria-label="Swap"], button:has-text("Swap")').first()
    if (await swapTab.isVisible()) {
      await swapTab.click()
      await page.waitForTimeout(500)
    }
    
    // Back to home
    const homeTab = page.locator('button[aria-label="Home"], button:has-text("Home")').first()
    if (await homeTab.isVisible()) {
      await homeTab.click()
      await expect(page.locator('text=Portafolio Total')).toBeVisible()
    }
  })
})

// TODO: Add more E2E tests when features are production-ready
test.describe('Critical User Flows (TODO)', () => {
  test.skip('should complete send transaction flow', async ({ page }) => {
    // TODO: Implement when wallet management is ready
  })

  test.skip('should complete swap transaction flow', async ({ page }) => {
    // TODO: Implement when swap is production-ready
  })

  test.skip('should complete off-ramp flow', async ({ page }) => {
    // TODO: Implement when Transak is configured
  })

  test.skip('should handle PIN unlock flow', async ({ page }) => {
    // TODO: Implement when PIN flow is finalized
  })
})
