import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const worldUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const timeoutScale = process.env.CI === 'true' ? 3 : 1
const testTimeout = milliseconds => Math.round(milliseconds * timeoutScale)
const browser = await launchChromium(chromium)
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })
await page.addInitScript(() => {
  Object.defineProperty(navigator, 'webdriver', { get: () => false })
  Object.defineProperty(document, 'visibilityState', { get: () => 'visible' })
  Object.defineProperty(document, 'hidden', { get: () => false })
})
await page.bringToFront()

async function advance(steps) {
  return page.evaluate(count => window.__virtualPetWorldScene.debugAdvanceMovement(count), steps)
}

try {
  await page.goto(worldUrl, { waitUntil: 'domcontentloaded' })
  await page.getByLabel('Your meadow name').fill('Movement Feel QA')
  await page.getByRole('button', { name: /Enter the meadow/i }).click({ noWaitAfter: true })
  await page.waitForFunction(() => !!window.__virtualPetWorldScene, null, { timeout: testTimeout(45_000) })
  await page.waitForTimeout(300)
  await page.locator('[data-testid="world-canvas"]').focus()

  await page.evaluate(() => window.__virtualPetWorldScene.debugPlaceLocal(0, 6))
  const tapBefore = await page.evaluate(() => window.__virtualPetWorldScene.debugState().jump.count)
  await page.keyboard.press('Space')
  await advance(120)
  const tapJump = await page.evaluate(() => window.__virtualPetWorldScene.debugState().jump)
  const tapPeak = tapJump.peak
  if (tapJump.count !== tapBefore + 1 || tapJump.landingCount < 1 || tapJump.landingImpact <= 0) {
    throw new Error(`Tap jump or landing feedback failed: ${JSON.stringify({ tapBefore, tapJump })}`)
  }

  const holdResult = await page.evaluate(() => {
    const scene = window.__virtualPetWorldScene
    scene.debugPlaceLocal(0, 6)
    const before = scene.debugState().jump.count
    const accepted = scene.requestJump()
    scene.debugAdvanceMovement(22)
    scene.jumpHeld = false
    scene.debugAdvanceMovement(100)
    return { before, accepted, state: scene.debugState().jump }
  })
  const holdBefore = holdResult.before
  const holdState = holdResult.state
  const holdPeak = holdState.peak
  if (!holdResult.accepted || holdState.count !== holdBefore + 1 || holdState.peak <= tapPeak + 0.12 || !holdState.grounded) {
    throw new Error(`Variable jump height contract failed: ${JSON.stringify({ tapPeak, holdResult })}`)
  }

  await page.evaluate(() => window.__virtualPetWorldScene.debugPlaceLocal(0, 6))
  const bufferStart = await page.evaluate(() => window.__virtualPetWorldScene.debugState().jump.count)
  await page.keyboard.press('Space')
  await advance(20)
  const bufferRequest = await page.evaluate(() => {
    const scene = window.__virtualPetWorldScene
    const accepted = scene.requestJump()
    return { accepted, bufferMs: scene.debugState().jump.bufferMs }
  })
  await advance(140)
  const bufferedState = await page.evaluate(() => window.__virtualPetWorldScene.debugState().jump)
  if (!bufferRequest.accepted || bufferRequest.bufferMs <= 0 || bufferedState.count < bufferStart + 1 || !bufferedState.grounded) {
    throw new Error(`Input buffer contract failed: ${JSON.stringify({ bufferStart, bufferRequest, bufferedState })}`)
  }

  const platform = await page.evaluate(() => window.__virtualPetWorldScene.debugPlaceLocal(39, 38))
  const platformState = await page.evaluate(() => {
    const state = window.__virtualPetWorldScene.debugState()
    return { player: state.players.find(player => player.local), jump: state.jump }
  })
  if (Math.abs(platform.y - 0.84) > 0.08 || Math.abs(platformState.player.groundHeight - 0.84) > 0.08) {
    throw new Error(`Raised surface contact failed: ${JSON.stringify({ platform, platformState })}`)
  }

  const coyoteStart = await page.evaluate(() => window.__virtualPetWorldScene.debugState().jump.count)
  await page.keyboard.down('KeyS')
  const coyoteResult = await page.evaluate(() => {
    const scene = window.__virtualPetWorldScene
    let probe = scene.debugState().jump
    for (let index = 0; index < 90; index++) {
      scene.debugAdvanceMovement(1)
      const state = scene.debugState()
      const player = state.players.find(candidate => candidate.local)
      probe = state.jump
      if (!state.jump.grounded && state.jump.coyoteMs > 0 && player.groundHeight < 0.1) break
    }
    scene.requestJump()
    scene.debugAdvanceMovement(6)
    return { probe, state: scene.debugState().jump }
  })
  await page.keyboard.up('KeyS')
  const coyoteProbe = coyoteResult.probe
  const coyoteState = coyoteResult.state
  if (!coyoteProbe.coyoteMs || coyoteState.count <= coyoteStart) {
    throw new Error(`Coyote Time contract failed: ${JSON.stringify({ coyoteStart, coyoteProbe, coyoteState })}`)
  }

  console.log(JSON.stringify({
    ok: true,
    variableJump: { tapPeak, holdPeak, ratio: holdPeak / tapPeak, landingCount: tapJump.landingCount, landingImpact: tapJump.landingImpact },
    inputBuffer: { accepted: bufferRequest.accepted, bufferMs: bufferRequest.bufferMs, count: bufferedState.count },
    raisedSurface: platform,
    coyoteTime: { count: coyoteState.count, activated: coyoteState.count > coyoteStart },
  }, null, 2))
} finally {
  await browser.close()
}
