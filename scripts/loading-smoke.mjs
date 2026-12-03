import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const worldUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const timeoutScale = process.env.CI === 'true' ? 3 : 1
const testTimeout = milliseconds => Math.round(milliseconds * timeoutScale)
const browser = await launchChromium(chromium)
const page = await browser.newPage({ viewport: { width: 1280, height: 820 }, deviceScaleFactor: 1 })
await page.addInitScript(() => {
  Object.defineProperty(navigator, 'webdriver', { get: () => false })
  const originalGetContext = HTMLCanvasElement.prototype.getContext
  window.__allowVirtualPetWebGL = false
  HTMLCanvasElement.prototype.getContext = function getContext(type, ...args) {
    if (!window.__allowVirtualPetWebGL && String(type).startsWith('webgl')) return null
    return originalGetContext.call(this, type, ...args)
  }
})

try {
  await page.goto(worldUrl, { waitUntil: 'domcontentloaded' })
  await page.getByLabel('Your meadow name').fill('Loading QA')
  await page.getByRole('button', { name: /Enter the meadow/i }).click()
  const failure = page.getByTestId('world-load-failure')
  await failure.waitFor({ state: 'visible', timeout: testTimeout(15_000) })
  const retry = page.getByRole('button', { name: 'Try again' })
  if (!(await retry.isVisible())) throw new Error('The loading failure state is missing a retry action.')
  await page.evaluate(() => { window.__allowVirtualPetWebGL = true })
  await retry.click()
  await page.waitForFunction(() => !!window.__virtualPetWorldScene, null, { timeout: testTimeout(45_000), polling: 100 })
  try {
    await page.waitForFunction(() => {
      const failure = document.querySelector('[data-testid="world-load-failure"]')
      if (!failure) return true
      const style = getComputedStyle(failure)
      const rect = failure.getBoundingClientRect()
      return style.display === 'none' || style.visibility === 'hidden' || rect.width === 0 || rect.height === 0
    }, null, { timeout: testTimeout(10_000), polling: 100 })
  } catch (error) {
    const diagnostic = await page.evaluate(() => {
      const failure = document.querySelector('[data-testid="world-load-failure"]')
      const rect = failure?.getBoundingClientRect()
      const style = failure ? getComputedStyle(failure) : null
      return {
        body: document.body.innerText.slice(0, 1200),
        failure: failure && style ? {
          hidden: failure.hidden,
          display: style.display,
          visibility: style.visibility,
          opacity: style.opacity,
          rect: { x: rect?.x, y: rect?.y, width: rect?.width, height: rect?.height },
          text: failure.textContent?.slice(0, 200),
        } : null,
        scene: window.__virtualPetWorldScene?.debugState?.() ?? null,
      }
    }).catch(() => null)
    console.error('Retry recovery diagnostic:', JSON.stringify(diagnostic))
    throw error
  }
  console.log(JSON.stringify({ ok: true, failureShown: true, retryRecovered: true }, null, 2))
} finally {
  await browser.close()
}
