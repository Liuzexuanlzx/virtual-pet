import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const baseUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const screenshotPath = process.env.SAKURA_WATERSIDE_SCREENSHOT || null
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

async function travelToRoom(page) {
  const mapButton = page.getByTitle('Open map (M)')
  await mapButton.waitFor({ state: 'visible', timeout: testTimeout(60000) })
  await mapButton.click({ force: true, noWaitAfter: true, timeout: testTimeout(30_000) })
  await page.getByRole('dialog', { name: 'Virtual Pet world map' }).waitFor({ state: 'visible', timeout: testTimeout(10000) })
  await page.getByRole('button', { name: 'Set destination to Sakura Waterside Room' }).click({ force: true, noWaitAfter: true, timeout: testTimeout(30_000) })
  await page.getByRole('button', { name: 'Demo travel' }).click({ force: true, noWaitAfter: true, timeout: testTimeout(30_000) })
  await page.waitForFunction(
    () => window.__virtualPetWorldScene.debugState().players.find(player => player.local)?.zoneId === 'sakura-waterside-room',
    null,
    { timeout: testTimeout(15000) },
  )
  await page.locator('[aria-label="Close world map"]').click().catch(() => page.keyboard.press('Escape'))
  await page.waitForTimeout(400)
}

try {
  const page = await enter('Sakura Mia')
  await travelToRoom(page)
  await page.keyboard.press('v')
  const weatherButton = page.locator('button[title^="Weather:"]')
  for (let attempt = 0; attempt < 4; attempt++) {
    const title = await weatherButton.getAttribute('title')
    if (title?.includes('Clear afternoon')) break
    await weatherButton.click({ force: true, noWaitAfter: true, timeout: testTimeout(30_000) })
    await page.waitForTimeout(120)
  }
  await page.waitForTimeout(2500)

  const state = await page.evaluate(() => {
    const scene = window.__virtualPetWorldScene.debugState()
    const local = scene.players.find(player => player.local)
    return {
      zoneId: local?.zoneId,
      position: local?.position,
      colliders: scene.colliders,
      poiRings: scene.environment.poiRings,
      sakuraWaterside: scene.environment.sakuraWaterside,
      sakuraPetalParticles: scene.environment.sakuraPetalParticles,
      seats: scene.seats.total,
      waterRipples: scene.environment.waterRipples,
      fps: scene.fps,
      frameTimeMs: scene.frameTimeMs,
      renderPixelRatio: scene.renderPixelRatio,
      transport: document.querySelector('.world-shell')?.getAttribute('data-transport'),
    }
  })
  if (state.zoneId !== 'sakura-waterside-room') throw new Error(`Sakura Waterside Room was not entered: ${JSON.stringify(state)}`)
  if (state.poiRings !== 27 || state.colliders < 390) throw new Error(`Sakura world contracts are incomplete: ${JSON.stringify(state)}`)
  if (state.sakuraWaterside?.house !== 1 || state.sakuraWaterside?.sakuraTrees !== 4 || state.sakuraWaterside?.lanterns !== 2) {
    throw new Error(`Sakura scene landmark contract failed: ${JSON.stringify(state.sakuraWaterside)}`)
  }
  if (state.sakuraWaterside?.blossomInstances < 300 || state.sakuraPetalParticles !== 80 || state.sakuraWaterside?.streamColliders < 13) {
    throw new Error(`Sakura blossom or stream detail contract failed: ${JSON.stringify(state.sakuraWaterside)}`)
  }
  if (state.seats < 60 || state.waterRipples < 12) throw new Error(`Sakura seating or water detail is missing: ${JSON.stringify(state)}`)
  if (state.transport !== 'websocket') throw new Error(`Sakura transport failed: ${JSON.stringify(state)}`)
  if (screenshotPath) await page.screenshot({ path: screenshotPath, fullPage: true, animations: 'disabled', timeout: testTimeout(20000) })
  if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)

  console.log(JSON.stringify({ ok: true, state, screenshot: screenshotPath }, null, 2))
} finally {
  await browser.close()
}
