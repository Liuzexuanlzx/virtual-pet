import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const appUrl = process.env.APP_URL || 'http://127.0.0.1:3000'
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' })
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
const page = await context.newPage()
const errors = []
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
page.on('pageerror', error => errors.push(error.message))

await page.goto(appUrl, { waitUntil: 'networkidle' })
await page.evaluate(() => localStorage.clear())
await page.reload({ waitUntil: 'networkidle' })
const guide = page.getByTestId('first-session-guide')
await guide.waitFor({ state: 'visible' })
const initialGuideText = await guide.innerText()
if (!initialGuideText.toLowerCase().includes('0/4 complete')) throw new Error(`First-session guide did not start at 0/4: ${initialGuideText}`)

await guide.getByRole('button', { name: /Feed Momo/i }).click()
await page.getByRole('button', { name: /Fresh fish/i }).click()
await page.waitForFunction(() => JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}').onboarding?.fed === true, null, { timeout: 12000 })

await guide.getByRole('link', { name: /Enter the meadow/i }).click()
await page.getByLabel('Your meadow name').waitFor({ state: 'visible' })
await page.getByLabel('Your meadow name').fill('Admin')
await page.getByRole('button', { name: /Enter the meadow/i }).click()
await page.getByText(/reserved for official staff/i).waitFor({ state: 'visible' })
if (!(await page.getByLabel('Your meadow name').isVisible())) throw new Error('Reserved nickname incorrectly entered the world.')
await page.getByLabel('Your meadow name').fill('First Day Guest')
await page.getByRole('button', { name: /Enter the meadow/i }).click()
await page.waitForFunction(() => !!window.__virtualPetWorldScene, null, { timeout: 30000 })
await page.waitForFunction(() => {
  const saved = JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}')
  return saved.onboarding?.enteredWorld === true && saved.onboarding?.discovered === true
}, null, { timeout: 10000 })
await page.keyboard.press('Digit1')
await page.waitForFunction(() => {
  const saved = JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}')
  return saved.onboarding?.social === true && Number.isFinite(saved.onboarding?.completedAt)
}, null, { timeout: 5000 })
const final = await page.evaluate(() => JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}').onboarding)
await page.goto(appUrl, { waitUntil: 'networkidle' })
if (await page.getByTestId('first-session-guide').count()) throw new Error('Completed first-session guide remained visible.')
if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)
console.log(JSON.stringify({ ok: true, steps: final, guideHiddenAfterCompletion: true }, null, 2))
await browser.close()
