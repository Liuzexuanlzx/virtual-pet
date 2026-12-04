import { createRequire } from 'node:module'
import { launchChromium, tempPath } from './browser-runtime.mjs'
import { mkdir } from 'node:fs/promises'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const worldUrl = process.env.WORLD_URL || 'http://127.0.0.1:3011/world'
const outputDir = process.env.OUTPUT_DIR || tempPath('virtual-pet-audio-check')
await mkdir(outputDir, { recursive: true })

const browser = await launchChromium(chromium)
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })
await context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }))
const page = await context.newPage()
const errors = []
page.on('console', message => { if (message.type() === 'error' && !message.text().includes('Failed to load resource')) errors.push(message.text()) })
page.on('pageerror', error => errors.push(error.message))

try {
  await page.goto(worldUrl, { waitUntil: 'networkidle' })
  const nameInput = page.getByLabel('Your meadow name')
  await nameInput.waitFor({ state: 'visible', timeout: 20000 })
  await nameInput.fill('Audio Check')
  await page.getByRole('button', { name: /Enter the meadow/i }).click({ noWaitAfter: true })
  await page.waitForFunction(() => Boolean(window.__virtualPetWorldAudio), null, { timeout: 45000 })
  await page.waitForFunction(() => window.__virtualPetWorldAudio?.debugState().lastCue === 'enter', null, { timeout: 5000 })
  const initial = await page.evaluate(() => window.__virtualPetWorldAudio?.debugState())

  const weatherButton = page.locator('button[title^="Weather:"]').first()
  for (let attempt = 0; attempt < 4; attempt++) {
    const state = await page.evaluate(() => window.__virtualPetWorldAudio?.debugState())
    if (state?.rainActive) break
    await weatherButton.click()
    await page.waitForTimeout(350)
  }
  await page.waitForFunction(() => window.__virtualPetWorldAudio?.debugState().rainActive === true, null, { timeout: 5000 })
  const rainy = await page.evaluate(() => window.__virtualPetWorldAudio?.debugState())

  await page.getByTestId('world-canvas').focus()
  await page.keyboard.down('w')
  await page.waitForFunction(() => window.__virtualPetWorldAudio?.debugState().motion.moving === true, null, { timeout: 5000 })
  const moving = await page.evaluate(() => window.__virtualPetWorldAudio?.debugState())
  await page.keyboard.up('w')
  await page.waitForFunction(() => window.__virtualPetWorldAudio?.debugState().motion.moving === false, null, { timeout: 5000 })

  const waterDropsBefore = await page.evaluate(() => window.__virtualPetWorldAudio?.debugState().waterDropCount || 0)
  await page.evaluate(() => window.__virtualPetWorldAudio?.setWaterProximity(0.82, -0.45))
  const nearWater = await page.evaluate(() => window.__virtualPetWorldAudio?.debugState())
  await page.waitForFunction(previous => (window.__virtualPetWorldAudio?.debugState().waterDropCount || 0) > previous, waterDropsBefore, { timeout: 3000 })
  const waterDetail = await page.evaluate(() => window.__virtualPetWorldAudio?.debugState())

  const cueBefore = await page.evaluate(() => window.__virtualPetWorldAudio?.debugState().cueCount || 0)
  await page.evaluate(() => window.__virtualPetWorldAudio?.playCue('pet', 'Fox'))
  const petCue = await page.evaluate(() => window.__virtualPetWorldAudio?.debugState())
  if (!petCue || petCue.lastCue !== 'pet' || petCue.cueCount <= cueBefore) throw new Error(`Pet cue did not register: ${JSON.stringify(petCue)}`)

  const muteButton = page.locator('button[aria-label="Mute meadow ambience"]')
  await muteButton.click()
  await page.waitForFunction(() => window.__virtualPetWorldAudio?.debugState().muted === true, null, { timeout: 5000 })
  const muted = await page.evaluate(() => window.__virtualPetWorldAudio?.debugState())
  await page.locator('button[aria-label="Turn on meadow ambience"]').click()
  await page.waitForFunction(() => window.__virtualPetWorldAudio?.debugState().muted === false, null, { timeout: 5000 })

  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForFunction(() => Boolean(window.__virtualPetWorldAudio), null, { timeout: 30000 })
  await page.keyboard.press('Shift')
  await page.waitForFunction(() => window.__virtualPetWorldAudio?.debugState().contextState === 'running', null, { timeout: 5000 })
  const restored = await page.evaluate(() => window.__virtualPetWorldAudio?.debugState())

  if (!initial || initial.lastCue !== 'enter') throw new Error(`Enter cue missing: ${JSON.stringify(initial)}`)
  if (!initial.started || initial.contextState !== 'running') throw new Error(`AudioContext did not start: ${JSON.stringify(initial)}`)
  if (!rainy?.rainActive) throw new Error(`Rain layer did not activate: ${JSON.stringify(rainy)}`)
  if (!moving?.motion.moving || !moving.motion.surface) throw new Error(`Walking motion did not register: ${JSON.stringify(moving)}`)
  if (!nearWater || nearWater.waterLevel < 0.8 || Math.abs(nearWater.waterPan + 0.45) > 0.01) throw new Error(`Water proximity/pan did not update: ${JSON.stringify(nearWater)}`)
  if (!muted?.muted) throw new Error(`Mute state did not register: ${JSON.stringify(muted)}`)
  if (!restored?.started || restored.lastCue !== 'enter') throw new Error(`Restored world audio did not initialize: ${JSON.stringify(restored)}`)
  if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)

  console.log(JSON.stringify({
    ok: true,
    initialCue: initial.lastCue,
    contextState: initial.contextState,
    weather: rainy.weather,
    rainActive: rainy.rainActive,
    moving: moving.motion,
    footstepSurface: moving.motion.surface,
    waterLevel: nearWater.waterLevel,
    waterPan: nearWater.waterPan,
    waterDropCount: waterDetail?.waterDropCount ?? nearWater.waterDropCount,
    petCue: petCue.lastCue,
    muted: muted.muted,
    restoredContextState: restored.contextState,
    outputDir,
  }, null, 2))
} finally {
  await browser.close()
}
