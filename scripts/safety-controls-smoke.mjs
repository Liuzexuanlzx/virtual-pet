import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const appUrl = process.env.APP_URL || 'http://127.0.0.1:3000'
const timeoutScale = process.env.CI === 'true' ? 3 : 1
const testTimeout = milliseconds => Math.round(milliseconds * timeoutScale)

const browser = await launchChromium(chromium)
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
const errors = []
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
page.on('pageerror', error => errors.push(error.message))

async function enterWorld(name) {
  await page.goto(`${appUrl}/world`, { waitUntil: 'domcontentloaded' })
  const nameInput = page.getByLabel('Your meadow name')
  try {
    await nameInput.waitFor({ state: 'visible', timeout: testTimeout(15_000) })
    await nameInput.fill(name)
    await page.getByRole('button', { name: /Enter the meadow/i }).click({ noWaitAfter: true })
  } catch {
    // A persisted session may enter the world directly without the entry form.
  }
  await page.waitForFunction(() => !!window.__virtualPetWorldScene, null, { timeout: testTimeout(30_000) })
  await page.waitForFunction(() => window.__virtualPetWorldScene.debugState().players.some(player => player.name === 'Aria'), null, { timeout: timeoutScale * 15000 })
  return page.evaluate(() => window.__virtualPetWorldScene.debugState().players.find(player => player.name === 'Aria')?.visible)
}

try {
  await page.goto(`${appUrl}/settings`, { waitUntil: 'domcontentloaded' })
  await page.evaluate(() => localStorage.setItem('virtual-pet-blocked-players', JSON.stringify(['Aria'])))
  await page.reload({ waitUntil: 'domcontentloaded' })
  const blockedSection = page.getByTestId('blocked-players-settings')
  await blockedSection.getByText('Aria', { exact: true }).waitFor({ state: 'visible' })

  const hiddenWhileBlocked = await enterWorld('Safety QA')
  if (hiddenWhileBlocked !== false) throw new Error(`Blocked resident remained visible: ${hiddenWhileBlocked}`)

  await page.goto(`${appUrl}/settings`, { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Unblock Aria' }).click({ noWaitAfter: true })
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('virtual-pet-blocked-players') || '[]'))
  if (stored.length !== 0) throw new Error(`Unblock did not clear shared safety storage: ${JSON.stringify(stored)}`)

  const visibleAfterUnblock = await enterWorld('Safety QA Two')
  if (visibleAfterUnblock !== true) throw new Error(`Unblocked resident did not return: ${visibleAfterUnblock}`)
  if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)

  console.log(JSON.stringify({ ok: true, hiddenWhileBlocked, visibleAfterUnblock, blockedStorageCleared: true }, null, 2))
} finally {
  await browser.close()
}
