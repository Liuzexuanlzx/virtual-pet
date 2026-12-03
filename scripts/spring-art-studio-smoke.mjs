import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const baseUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const screenshotPath = process.env.SPRING_STUDIO_SCREENSHOT || null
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

async function travelToStudio(page) {
  await page.getByTitle('Open map (M)').click({ force: true, noWaitAfter: true, timeout: testTimeout(30_000) })
  await page.getByRole('dialog', { name: 'Virtual Pet world map' }).waitFor({ state: 'visible', timeout: testTimeout(10000) })
  await page.getByRole('button', { name: 'Set destination to Spring Art Studio' }).click({ force: true, noWaitAfter: true, timeout: testTimeout(30_000) })
  await page.getByRole('button', { name: 'Demo travel' }).click({ force: true, noWaitAfter: true, timeout: testTimeout(30_000) })
  await page.waitForFunction(
    () => window.__virtualPetWorldScene.debugState().players.find(player => player.local)?.zoneId === 'spring-art-studio',
    null,
    { timeout: testTimeout(15000) },
  )
  await page.locator('[aria-label="Close world map"]').click().catch(() => page.keyboard.press('Escape'))
  await page.waitForTimeout(400)
}

try {
  const page = await enter('Studio Mia')
  await travelToStudio(page)
  await page.keyboard.press('v')
  await page.waitForTimeout(700)

  const state = await page.evaluate(() => {
    const scene = window.__virtualPetWorldScene.debugState()
    const local = scene.players.find(player => player.local)
    return {
      zoneId: local?.zoneId,
      position: local?.position,
      colliders: scene.colliders,
      poiRings: scene.environment.poiRings,
      springStudio: scene.environment.springStudio,
      seats: scene.seats.total,
      trees: scene.environment.trees.total,
      waterRipples: scene.environment.waterRipples,
      transport: document.querySelector('.world-shell')?.getAttribute('data-transport'),
    }
  })
  if (state.zoneId !== 'spring-art-studio') throw new Error(`Spring studio was not entered: ${JSON.stringify(state)}`)
  if (state.poiRings !== 27 || state.colliders < 270) throw new Error(`Spring studio world contracts are incomplete: ${JSON.stringify(state)}`)
  if (state.springStudio?.levels !== 3 || state.springStudio?.easels !== 1 || state.springStudio?.domeRibs !== 8) {
    throw new Error(`Spring studio landmark contract failed: ${JSON.stringify(state.springStudio)}`)
  }
  if (state.springStudio?.flowerInstances < 150 || state.springStudio?.groundPetals < 160) {
    throw new Error(`Spring studio detail instances are missing: ${JSON.stringify(state.springStudio)}`)
  }
  if (!state.seats || state.waterRipples < 4) throw new Error(`Spring studio furniture or water detail is missing: ${JSON.stringify(state)}`)
  if (state.transport !== 'websocket') throw new Error(`Spring studio transport failed: ${JSON.stringify(state)}`)
  if (screenshotPath) await page.screenshot({ path: screenshotPath, fullPage: true, animations: 'disabled', timeout: testTimeout(20000) })
  if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)

  console.log(JSON.stringify({ ok: true, state, screenshot: screenshotPath }, null, 2))
} finally {
  await browser.close()
}
