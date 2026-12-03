import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const worldUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const timeoutScale = process.env.CI === 'true' ? 3 : 1
const testTimeout = milliseconds => Math.round(milliseconds * timeoutScale)
const browser = await launchChromium(chromium)
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
await context.addInitScript(() => {
  const getContext = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (type, ...args) {
    if (String(type).startsWith('webgl')) return null
    return getContext.call(this, type, ...args)
  }
})
const page = await context.newPage()
const browserErrors = []
page.on('console', message => {
  if (message.type() === 'error') browserErrors.push(`console: ${message.text()}`)
})
page.on('pageerror', error => browserErrors.push(`page: ${error.message}`))

async function enterWorld() {
  await page.goto(worldUrl, { waitUntil: 'domcontentloaded' })
  const nameInput = page.getByLabel('Your meadow name')
  try {
    await nameInput.waitFor({ state: 'visible', timeout: testTimeout(15_000) })
    await nameInput.fill('Coach Guest')
    await page.getByRole('button', { name: /Enter the meadow/i }).click({ noWaitAfter: true })
  } catch {
    // A completed tour persists the world session, so a later visit may open directly.
  }
  try {
    await page.locator('canvas').first().waitFor({ state: 'attached', timeout: testTimeout(30_000) })
  } catch (error) {
    const body = (await page.locator('body').innerText().catch(() => '')).slice(0, 1200)
    throw new Error(`World did not become ready. Body: ${body}\nBrowser errors: ${browserErrors.join('\n') || 'none'}\n${error.message}`, { cause: error })
  }
}

async function waitForCoachStep(step) {
  try {
    await page.waitForFunction(expected => {
      const coach = document.querySelector('[data-testid="world-coach"]')
      return coach?.getAttribute('data-step') === expected
    }, step, { timeout: testTimeout(30_000), polling: 100 })
  } catch (error) {
    const body = (await page.locator('body').innerText().catch(() => '')).slice(0, 1200)
    throw new Error(`Controls tour did not reach ${step}. Body: ${body}\nBrowser errors: ${browserErrors.join('\n') || 'none'}\n${error.message}`, { cause: error })
  }
}

try {
  await enterWorld()
  await waitForCoachStep('move')

  await page.keyboard.down('w')
  await page.waitForTimeout(350)
  await page.keyboard.up('w')
  await waitForCoachStep('camera')

  await page.keyboard.press('v')
  await waitForCoachStep('map')

  await page.keyboard.press('m')
  await waitForCoachStep('interact')
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Finish tour' }).click()
  await page.getByTestId('world-coach').waitFor({ state: 'detached' })

  const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem('virtual-pet-world-coach-v1') || '{}'))
  if (persisted.completed?.length !== 4 || persisted.skipped !== false) {
    throw new Error(`Controls tour did not persist completion: ${JSON.stringify(persisted)}`)
  }

  await enterWorld()
  await page.waitForTimeout(800)
  if (await page.getByTestId('world-coach').count()) throw new Error('Completed controls tour reappeared after reload.')

  await page.getByTitle('Help').click()
  const restart = page.getByTestId('world-coach-restart')
  await restart.waitFor({ state: 'visible' })
  if (!/Replay controls tour/i.test(await restart.innerText())) throw new Error('Help did not offer a replay action.')
  await restart.click()
  await waitForCoachStep('move')

  await page.getByRole('button', { name: 'Skip controls tour' }).click()
  await page.getByTestId('world-coach').waitFor({ state: 'detached' })
  await page.getByTitle('Help').click()
  await page.getByTestId('world-coach-restart').waitFor({ state: 'visible' })
  if (!/Resume controls tour/i.test(await page.getByTestId('world-coach-restart').innerText())) {
    throw new Error('A skipped controls tour could not be resumed from Help.')
  }

  console.log(JSON.stringify({ ok: true, persisted: true, resumable: true, skippable: true }, null, 2))
} finally {
  await browser.close()
}
