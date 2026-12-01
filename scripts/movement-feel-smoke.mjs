import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const worldUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const timeoutScale = process.env.CI === 'true' ? 3 : 1
const testTimeout = milliseconds => Math.round(milliseconds * timeoutScale)
const browser = await launchChromium(chromium)
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })
await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }))

try {
  await page.goto(worldUrl, { waitUntil: 'domcontentloaded' })
  await page.getByLabel('Your meadow name').fill('Movement Feel QA')
  await page.getByRole('button', { name: /Enter the meadow/i }).click()
  await page.waitForFunction(() => !!window.__virtualPetWorldScene, null, { timeout: testTimeout(45_000) })
  await page.waitForTimeout(600)

  await page.evaluate(() => window.__virtualPetWorldScene.debugPlaceLocal(0, 6))
  const tapBefore = await page.evaluate(() => window.__virtualPetWorldScene.debugState().jump.count)
  await page.keyboard.press('Space')
  await page.waitForFunction(() => { const jump = window.__virtualPetWorldScene.debugState().jump; return jump.grounded && jump.peak > 0 }, null, { timeout: testTimeout(5000) })
  const tapJump = await page.evaluate(() => window.__virtualPetWorldScene.debugState().jump)
  const tapPeak = tapJump.peak
  if (tapJump.landingCount < 1 || tapJump.landingImpact <= 0) {
    throw new Error(`Jump landing feedback was not recorded: ${JSON.stringify(tapJump)}`)
  }

  await page.evaluate(() => window.__virtualPetWorldScene.debugPlaceLocal(0, 6))
  const holdBefore = await page.evaluate(() => window.__virtualPetWorldScene.debugState().jump.count)
  await page.keyboard.down('Space')
  await page.waitForTimeout(360)
  await page.keyboard.up('Space')
  await page.waitForFunction(() => window.__virtualPetWorldScene.debugState().jump.grounded, null, { timeout: testTimeout(6000) })
  const holdPeak = await page.evaluate(() => window.__virtualPetWorldScene.debugState().jump.peak)
  const holdCount = await page.evaluate(() => window.__virtualPetWorldScene.debugState().jump.count)
  if (tapPeak < 0.8 || holdPeak <= tapPeak + 0.12 || holdCount !== holdBefore + 1 || tapBefore < 0) {
    throw new Error(`Variable jump height contract failed: ${JSON.stringify({ tapPeak, holdPeak, tapBefore, holdBefore, holdCount })}`)
  }

  await page.evaluate(() => window.__virtualPetWorldScene.debugPlaceLocal(0, 6))
  const bufferStart = await page.evaluate(() => window.__virtualPetWorldScene.debugState().jump.count)
  await page.keyboard.press('Space')
  await page.waitForFunction(() => {
    const state = window.__virtualPetWorldScene.debugState()
    const player = state.players.find(item => item.local)
    return !state.jump.grounded && state.jump.velocity < -1 && player.position.y < 0.2
  }, null, { timeout: testTimeout(5000) })
  await page.keyboard.press('Space')
  await page.waitForFunction(start => window.__virtualPetWorldScene.debugState().jump.count >= start + 2, bufferStart, { timeout: testTimeout(4000) })
  await page.waitForFunction(() => window.__virtualPetWorldScene.debugState().jump.grounded, null, { timeout: testTimeout(6000) })
  const bufferedCount = await page.evaluate(() => window.__virtualPetWorldScene.debugState().jump.count)

  const platform = await page.evaluate(() => window.__virtualPetWorldScene.debugPlaceLocal(39, 38))
  const platformState = await page.evaluate(() => { const state = window.__virtualPetWorldScene.debugState(); return { player: state.players.find(player => player.local), jump: state.jump } })
  if (Math.abs(platform.y - 0.84) > 0.08 || Math.abs(platformState.player.groundHeight - 0.84) > 0.08) {
    throw new Error(`Raised surface contact failed: ${JSON.stringify({ platform, platformState })}`)
  }

  const coyoteStart = await page.evaluate(() => window.__virtualPetWorldScene.debugState().jump.count)
  await page.keyboard.down('KeyS')
  await page.waitForFunction(() => {
    const state = window.__virtualPetWorldScene.debugState()
    const player = state.players.find(item => item.local)
    return !state.jump.grounded && state.jump.coyoteMs > 0 && player.groundHeight < 0.1
  }, null, { timeout: testTimeout(4000) })
  await page.keyboard.up('KeyS')
  await page.keyboard.press('Space')
  await page.waitForFunction(start => window.__virtualPetWorldScene.debugState().jump.count > start, coyoteStart, { timeout: testTimeout(2500) })
  const coyoteState = await page.evaluate(() => window.__virtualPetWorldScene.debugState().jump)
  await page.waitForFunction(() => window.__virtualPetWorldScene.debugState().jump.grounded, null, { timeout: testTimeout(6000) })

  console.log(JSON.stringify({
    ok: true,
    variableJump: { tapPeak, holdPeak, ratio: holdPeak / tapPeak, landingCount: tapJump.landingCount, landingImpact: tapJump.landingImpact },
    inputBuffer: { count: bufferedCount },
    raisedSurface: platform,
    coyoteTime: { count: coyoteState.count, activated: coyoteState.count > coyoteStart },
  }, null, 2))
} finally {
  await browser.close()
}
