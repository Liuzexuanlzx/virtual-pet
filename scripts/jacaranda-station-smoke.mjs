import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const baseUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const screenshotPath = process.env.STATION_SCREENSHOT || null
const timeoutScale = process.env.CI === 'true' ? 3 : 1
const testTimeout = milliseconds => Math.round(milliseconds * timeoutScale)
const browser = await launchChromium(chromium)
const errors = []

async function enter(name) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 })
  await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }))
  page.on('console', message => {
    if (message.type() === 'error' && !message.text().includes('Failed to load resource')) errors.push(`${name}: ${message.text()}`)
  })
  page.on('pageerror', error => errors.push(`${name}: ${error.message}`))
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' })
  const nameInput = page.getByLabel('Your meadow name')
  await nameInput.waitFor({ state: 'visible', timeout: testTimeout(30000) })
  await nameInput.fill(name)
  await page.getByRole('button', { name: /Enter the meadow/i }).click({ noWaitAfter: true })
  await page.waitForFunction(() => !!window.__virtualPetWorldScene, null, { timeout: testTimeout(30000) })
  return page
}

async function travelToStation(page) {
  await page.getByTitle('Open map (M)').click({ force: true, noWaitAfter: true, timeout: testTimeout(30_000) })
  await page.getByRole('dialog', { name: 'Virtual Pet world map' }).waitFor({ state: 'visible', timeout: testTimeout(10000) })
  await page.getByRole('button', { name: 'Set destination to Jacaranda Station' }).click({ force: true, noWaitAfter: true, timeout: testTimeout(30_000) })
  await page.getByRole('button', { name: 'Demo travel' }).click({ force: true, noWaitAfter: true, timeout: testTimeout(30_000) })
  await page.waitForFunction(
    () => window.__virtualPetWorldScene.debugState().players.find(player => player.local)?.zoneId === 'jacaranda-station',
    null,
    { timeout: testTimeout(15000) },
  )
  await page.locator('[aria-label="Close world map"]').click().catch(() => page.keyboard.press('Escape'))
  await page.waitForTimeout(400)
}

try {
  const pageA = await enter('Station Mia')
  const pageB = process.env.CI === 'true' ? null : await enter('Station Noah')
  await travelToStation(pageA)
  if (pageB) {
    await travelToStation(pageB)
    await pageA.bringToFront()
    await pageA.waitForFunction(() => window.__virtualPetWorldScene.debugState().remoteSessions.length === 1, null, { timeout: testTimeout(10000) })
  }
  await pageA.keyboard.press('v')
  await pageA.waitForTimeout(700)

  const state = await pageA.evaluate(() => {
    const scene = window.__virtualPetWorldScene.debugState()
    const local = scene.players.find(player => player.local)
    return {
      zoneId: local?.zoneId,
      position: local?.position,
      colliders: scene.colliders,
      poiRings: scene.environment.poiRings,
      transport: document.querySelector('.world-shell')?.getAttribute('data-transport'),
      remoteSessions: scene.remoteSessions.length,
      trees: scene.environment.trees.total,
    }
  })
  if (state.zoneId !== 'jacaranda-station') throw new Error(`Station zone was not entered: ${JSON.stringify(state)}`)
  if (state.poiRings !== 27 || state.colliders < 265) throw new Error(`Station contracts are incomplete: ${JSON.stringify(state)}`)
  if (state.transport !== 'websocket') throw new Error(`Station transport failed: ${JSON.stringify(state)}`)
  if (pageB && state.remoteSessions !== 1) throw new Error(`Station multiplayer presence failed: ${JSON.stringify(state)}`)
  if (screenshotPath) await pageA.screenshot({ path: screenshotPath, fullPage: true, animations: 'disabled', timeout: testTimeout(20000) })
  if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)

  console.log(JSON.stringify({ ok: true, state, screenshot: screenshotPath }, null, 2))
} finally {
  await browser.close()
}
