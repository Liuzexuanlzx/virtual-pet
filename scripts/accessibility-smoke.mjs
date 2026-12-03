import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const baseUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const timeoutScale = process.env.CI === 'true' ? 3 : 1
const browser = await launchChromium(chromium)
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 })
await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }))

try {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' })
  await page.getByLabel('Your meadow name').waitFor({ state: 'visible', timeout: 30_000 * timeoutScale })
  await page.getByLabel('Your meadow name').fill('Accessibility QA')
  await page.getByRole('button', { name: /Enter the meadow/i }).evaluate(button => button.click())
  await page.waitForFunction(() => !!window.__virtualPetWorldScene, null, { timeout: 45_000 * timeoutScale, polling: 100 })

  const mapButton = page.getByTitle('Open map (M)')
  await mapButton.waitFor({ state: 'visible', timeout: 15_000 * timeoutScale })
  await mapButton.evaluate(button => { button.focus(); button.click() })
  const mapDialog = page.getByRole('dialog', { name: 'Virtual Pet world map' })
  await mapDialog.waitFor({ state: 'visible', timeout: 10_000 * timeoutScale })
  const mapFocus = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))
  if (mapFocus !== 'Close map') throw new Error(`Map focus did not enter the dialog: ${mapFocus}`)
  await page.keyboard.press('Escape')
  await mapDialog.waitFor({ state: 'hidden', timeout: 10_000 * timeoutScale })
  const restoredFocus = await page.evaluate(() => document.activeElement?.getAttribute('title'))
  if (restoredFocus !== 'Open map (M)') throw new Error(`Map focus was not restored: ${restoredFocus}`)

  const chatButton = page.getByTitle('Chat (C)')
  await chatButton.evaluate(button => { button.focus(); button.click() })
  await page.getByRole('textbox', { name: 'Chat message', exact: true }).waitFor({ state: 'visible', timeout: 10_000 * timeoutScale })
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Chat message', null, { timeout: 5000 * timeoutScale })
  const chatAudit = await page.evaluate(() => {
    const log = document.querySelector('[role="log"][aria-label="Meadow chat messages"]')
    return {
      live: log?.getAttribute('aria-live'),
      input: document.querySelector('input[aria-label="Chat message"]') !== null,
      focusedInput: document.activeElement?.getAttribute('aria-label'),
    }
  })
  if (chatAudit.live !== 'polite' || !chatAudit.input || chatAudit.focusedInput !== 'Chat message') {
    throw new Error(`Chat accessibility contract failed: ${JSON.stringify(chatAudit)}`)
  }

  console.log(JSON.stringify({ ok: true, mapFocus, restoredFocus, chatAudit }, null, 2))
} finally {
  await browser.close()
}
