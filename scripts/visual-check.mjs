import { createRequire } from 'node:module'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')

const url = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const outputDir = process.env.OUTPUT_DIR || '/tmp/virtual-pet-check'
await mkdir(outputDir, { recursive: true })

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--ignore-gpu-blocklist', '--enable-webgl'],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 })
const errors = []
page.on('console', message => {
  if (message.type() === 'error') errors.push(`console: ${message.text()}`)
})
page.on('pageerror', error => errors.push(`page: ${error.message}`))

await page.goto(url, { waitUntil: 'networkidle' })
await page.screenshot({ path: path.join(outputDir, 'entry.png'), fullPage: true })

const entryText = await page.locator('body').innerText()
if (!entryText.includes('Virtual Pet') || !entryText.includes('Sunny Meadow')) {
  throw new Error('World entry screen did not render expected branding.')
}

const nameInput = page.getByLabel('Your meadow name')
await nameInput.fill('Mia')
await page.getByRole('button', { name: /Enter the meadow/i }).click()
await page.locator('[data-testid="world-canvas"]').waitFor({ state: 'visible' })
await page.waitForTimeout(4500)
await page.screenshot({ path: path.join(outputDir, 'world.png'), fullPage: true })

const bodyText = await page.locator('body').innerText()
if (!bodyText.includes('Sunny Meadow') || !bodyText.includes('online')) {
  throw new Error('World HUD did not render online state.')
}

if (errors.length) {
  throw new Error(`Browser errors:\n${errors.join('\n')}`)
}

console.log(JSON.stringify({ ok: true, outputDir, screenshots: ['entry.png', 'world.png'] }, null, 2))
await browser.close()
