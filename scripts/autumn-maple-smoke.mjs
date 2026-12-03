import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const baseUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const screenshotPath = process.env.AUTUMN_MAPLE_SCREENSHOT || null
const timeoutScale = process.env.CI === 'true' ? 3 : 1
const testTimeout = milliseconds => Math.round(milliseconds * timeoutScale)
const browser = await launchChromium(chromium)
const errors = []

async function enter(name) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 })
  await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }))
  page.on('console', message => {
    if (message.type() === 'error' && !message.text().includes('Failed to load resource')) errors.push(message.text())
  })
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' })
  const nameInput = page.getByLabel('Your meadow name')
  await nameInput.waitFor({ state: 'visible', timeout: testTimeout(30000) })
  await nameInput.fill(name)
  await page.getByRole('button', { name: /Enter the meadow/i }).click({ noWaitAfter: true })
  await page.waitForFunction(() => !!window.__virtualPetWorldScene, null, { timeout: testTimeout(30000) })
  return page
}

async function travelToIsland(page) {
  const mapButton = page.getByTitle('Open map (M)')
  await mapButton.waitFor({ state: 'visible', timeout: testTimeout(60000) })
  await mapButton.click({ force: true, noWaitAfter: true, timeout: testTimeout(30_000) })
  await page.getByRole('dialog', { name: 'Virtual Pet world map' }).waitFor({ state: 'visible', timeout: testTimeout(10000) })
  await page.getByRole('button', { name: 'Set destination to Autumn Maple Island' }).click({ force: true, noWaitAfter: true, timeout: testTimeout(30_000) })
  await page.getByRole('button', { name: 'Demo travel' }).click({ force: true, noWaitAfter: true, timeout: testTimeout(30_000) })
  await page.waitForFunction(
    () => window.__virtualPetWorldScene.debugState().players.find(player => player.local)?.zoneId === 'autumn-maple-island',
    null,
    { timeout: testTimeout(15000) },
  )
  await page.locator('[aria-label="Close world map"]').click().catch(() => page.keyboard.press('Escape'))
  await page.waitForTimeout(400)
}

try {
  const page = await enter('Maple Mia')
  await travelToIsland(page)
  await page.keyboard.press('v')
  const weatherButton = page.locator('button[title^="Weather:"]')
  for (let attempt = 0; attempt < 4; attempt++) {
    const title = await weatherButton.getAttribute('title')
    if (title?.includes('Clear afternoon')) break
    await weatherButton.click({ force: true, noWaitAfter: true, timeout: testTimeout(30_000) })
    await page.waitForTimeout(120)
  }
  await page.waitForTimeout(700)

  const state = await page.evaluate(() => {
    const scene = window.__virtualPetWorldScene.debugState()
    const local = scene.players.find(player => player.local)
    return {
      zoneId: local?.zoneId,
      position: local?.position,
      colliders: scene.colliders,
      poiRings: scene.environment.poiRings,
      autumnMaple: scene.environment.autumnMaple,
      seats: scene.seats.total,
      waterRipples: scene.environment.waterRipples,
      transport: document.querySelector('.world-shell')?.getAttribute('data-transport'),
    }
  })
  if (state.zoneId !== 'autumn-maple-island') throw new Error(`Autumn Maple Island was not entered: ${JSON.stringify(state)}`)
  if (state.poiRings !== 27 || state.colliders < 300) throw new Error(`Autumn island world contracts are incomplete: ${JSON.stringify(state)}`)
  if (state.autumnMaple?.pavilions !== 2 || state.autumnMaple?.pavilionTiers !== 3 || state.autumnMaple?.mapleTrees < 5) {
    throw new Error(`Autumn pavilion or maple contract failed: ${JSON.stringify(state.autumnMaple)}`)
  }
  if (state.autumnMaple?.groundLeaves < 220 || state.autumnMaple?.lanterns < 6 || state.autumnMaple?.lakeColliders < 28) {
    throw new Error(`Autumn detail or lake collision contract failed: ${JSON.stringify(state.autumnMaple)}`)
  }
  if (state.seats < 56 || state.waterRipples < 12) throw new Error(`Autumn seating or water detail is missing: ${JSON.stringify(state)}`)
  if (state.transport !== 'websocket') throw new Error(`Autumn transport failed: ${JSON.stringify(state)}`)
  if (screenshotPath) await page.screenshot({ path: screenshotPath, fullPage: true, animations: 'disabled', timeout: testTimeout(20000) })
  if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)

  console.log(JSON.stringify({ ok: true, state, screenshot: screenshotPath }, null, 2))
} finally {
  await browser.close()
}
