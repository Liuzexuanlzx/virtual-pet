import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const baseUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const screenshotPath = process.env.WINTER_HOT_SPRING_SCREENSHOT || null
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
  await page.waitForFunction(() => !!window.__virtualPetWorldScene, null, { timeout: testTimeout(45000) })
  return page
}

async function travelToSpring(page) {
  const mapButton = page.getByTitle('Open map (M)')
  await mapButton.waitFor({ state: 'visible', timeout: testTimeout(60000) })
  await mapButton.click({ force: true, noWaitAfter: true, timeout: testTimeout(30_000) })
  await page.getByRole('dialog', { name: 'Virtual Pet world map' }).waitFor({ state: 'visible', timeout: testTimeout(10000) })
  await page.getByRole('button', { name: 'Set destination to Winter Hot Spring' }).click({ force: true, noWaitAfter: true, timeout: testTimeout(30_000) })
  await page.getByRole('button', { name: 'Demo travel' }).click({ force: true, noWaitAfter: true, timeout: testTimeout(30_000) })
  await page.waitForFunction(
    () => window.__virtualPetWorldScene.debugState().players.find(player => player.local)?.zoneId === 'winter-hot-spring',
    null,
    { timeout: testTimeout(15000) },
  )
  await page.locator('[aria-label="Close world map"]').click().catch(() => page.keyboard.press('Escape'))
  await page.waitForTimeout(400)
}

try {
  const page = await enter('Winter Mia')
  await travelToSpring(page)
  await page.keyboard.press('v')
  const weatherButton = page.locator('button[title^="Weather:"]')
  for (let attempt = 0; attempt < 4; attempt++) {
    const title = await weatherButton.getAttribute('title')
    if (title?.includes('Lantern night')) break
    await weatherButton.click({ force: true, noWaitAfter: true, timeout: testTimeout(30_000) })
    await page.waitForTimeout(120)
  }
  await page.waitForTimeout(2500)
  await page.waitForFunction(
    () => document.querySelector('.world-shell')?.getAttribute('data-transport') === 'websocket',
    null,
    { timeout: testTimeout(15000) },
  )

  const state = await page.evaluate(() => {
    const scene = window.__virtualPetWorldScene.debugState()
    const local = scene.players.find(player => player.local)
    return {
      zoneId: local?.zoneId,
      position: local?.position,
      colliders: scene.colliders,
      poiRings: scene.environment.poiRings,
      winterHotSpring: scene.environment.winterHotSpring,
      winterSteamParticles: scene.environment.winterSteamParticles,
      winterSnowParticles: scene.environment.winterSnowParticles,
      seats: scene.seats.total,
      waterRipples: scene.environment.waterRipples,
      fps: scene.fps,
      frameTimeMs: scene.frameTimeMs,
      renderPixelRatio: scene.renderPixelRatio,
      transport: document.querySelector('.world-shell')?.getAttribute('data-transport'),
    }
  })
  if (state.zoneId !== 'winter-hot-spring') throw new Error(`Winter Hot Spring was not entered: ${JSON.stringify(state)}`)
  if (state.poiRings !== 27 || state.colliders < 360) throw new Error(`Winter world contracts are incomplete: ${JSON.stringify(state)}`)
  if (state.winterHotSpring?.springs !== 1 || state.winterHotSpring?.lanterns !== 4 || state.winterHotSpring?.snowDrifts !== 3) {
    throw new Error(`Winter scene landmark contract failed: ${JSON.stringify(state.winterHotSpring)}`)
  }
  if (state.winterSteamParticles !== 56 || state.winterSnowParticles !== 140) {
    throw new Error(`Winter particle contract failed: ${JSON.stringify(state)}`)
  }
  if (state.seats < 58 || state.waterRipples < 12) throw new Error(`Winter seating or water detail is missing: ${JSON.stringify(state)}`)
  if (screenshotPath) await page.screenshot({ path: screenshotPath, fullPage: true, animations: 'disabled', timeout: testTimeout(20000) })
  if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)

  console.log(JSON.stringify({ ok: true, state, screenshot: screenshotPath }, null, 2))
} finally {
  await browser.close()
}
