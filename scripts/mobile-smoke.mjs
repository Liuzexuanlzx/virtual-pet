import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const baseUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const screenshotPath = process.env.MOBILE_SCREENSHOT || null
const hudScreenshotPath = process.env.MOBILE_HUD_SCREENSHOT || null
const timeoutScale = process.env.CI === 'true' ? 3 : 1
const testTimeout = milliseconds => Math.round(milliseconds * timeoutScale)
const browser = await launchChromium(chromium)
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  screen: { width: 390, height: 844 },
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true,
})
const page = await context.newPage()
const errors = []
page.on('console', message => {
  if (message.type() === 'error' && !message.text().includes('Failed to load resource')) errors.push(message.text())
})
page.on('pageerror', error => errors.push(error.message))

try {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' })
  const nameInput = page.getByLabel('Your meadow name')
  await nameInput.waitFor({ state: 'visible', timeout: testTimeout(30000) })
  await nameInput.fill('Mobile QA')
  await page.getByRole('button', { name: /Enter the meadow/i }).evaluate(button => button.click())
  await page.waitForURL('**/world', { timeout: testTimeout(30000) })
  await page.waitForFunction(
    () => !!window.__virtualPetWorldScene?.debugState().players.find(player => player.local),
    null,
    { timeout: testTimeout(45000) },
  )
  await page.bringToFront()
  await page.waitForTimeout(500)

  const initial = await page.evaluate(() => {
    const player = window.__virtualPetWorldScene.debugState().players.find(item => item.local)
    return { x: player.position.x, z: player.position.z }
  })
  const forward = page.getByRole('button', { name: 'Forward' })
  await forward.waitFor({ state: 'visible', timeout: testTimeout(10000) })
  const forwardBox = await page.evaluate(() => {
    const button = document.querySelector('button[aria-label="Forward"]')
    if (!button) return null
    const rect = button.getBoundingClientRect()
    return { width: rect.width, height: rect.height }
  })
  if (!forwardBox) throw new Error('The forward touch control is not visible.')
  await page.evaluate(() => document.querySelector('button[aria-label="Forward"]')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, pointerType: 'touch', isPrimary: true })))
  try {
    await page.waitForFunction(({ x, z }) => {
      const player = window.__virtualPetWorldScene?.debugState().players.find(item => item.local)
      return !!player && Math.hypot(player.position.x - x, player.position.z - z) > 0.05
    }, initial, { timeout: testTimeout(12000) })
  } finally {
    await page.evaluate(() => document.querySelector('button[aria-label="Forward"]')?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1, pointerType: 'touch', isPrimary: true })))
  }
  await page.waitForTimeout(150)
  const movementState = await page.evaluate(({ x, z }) => {
    const scene = window.__virtualPetWorldScene
    const player = scene.debugState().players.find(item => item.local)
    return {
      moved: Math.hypot(player.position.x - x, player.position.z - z),
      position: player.position,
      action: player.action,
      keys: [...scene.keys],
      visibility: document.visibilityState,
      fps: scene.debugState().fps,
    }
  }, initial)
  const moved = movementState.moved

  const jumpButton = page.getByRole('button', { name: 'Jump' })
  if (!(await jumpButton.isVisible())) throw new Error('The mobile Jump control is not visible.')
  const jumpsBefore = await page.evaluate(() => window.__virtualPetWorldScene.debugState().jump.count)
  await jumpButton.evaluate(button => button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 2, pointerType: 'touch', isPrimary: true })))
  const jumpStarted = await page.evaluate(() => {
    const scene = window.__virtualPetWorldScene
    scene.debugAdvanceMovement(3)
    const state = scene.debugState()
    const player = state.players.find(item => item.local)
    return { jump: state.jump, player }
  })
  await jumpButton.evaluate(button => button.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 2, pointerType: 'touch', isPrimary: true })))
  const jumpLanded = await page.evaluate(() => {
    const scene = window.__virtualPetWorldScene
    scene.debugAdvanceMovement(140)
    const state = scene.debugState()
    const player = state.players.find(item => item.local)
    return { jump: state.jump, player }
  })
  const jumpState = jumpLanded.jump
  if (hudScreenshotPath) await page.screenshot({ path: hudScreenshotPath, fullPage: true, animations: 'disabled', timeout: testTimeout(20000) })

  await page.getByTestId('world-mobile-tools-button').evaluate(button => button.click())
  await page.getByTestId('world-mobile-tools').waitFor({ state: 'visible', timeout: testTimeout(3000) })
  await page.locator('.world-shell[data-transport="websocket"]').waitFor({ state: 'visible', timeout: testTimeout(10000) })
  const metrics = await page.evaluate(() => {
    const rect = selector => {
      const element = document.querySelector(selector)
      if (!element) return null
      const box = element.getBoundingClientRect()
      return { left: box.left, top: box.top, right: box.right, bottom: box.bottom, width: box.width, height: box.height }
    }
    const buttonSizes = [...document.querySelectorAll('[data-testid="world-mobile-movement"] button')]
      .map(button => button.getBoundingClientRect())
      .map(box => ({ width: box.width, height: box.height }))
    const toolCount = document.querySelectorAll('[data-testid="world-mobile-tools"] [data-testid^="world-tool-"]').length
    return {
      viewport: [innerWidth, innerHeight],
      scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
      header: rect('header'),
      movement: rect('[data-testid="world-mobile-movement"]'),
      utilities: rect('[data-testid="world-mobile-utilities"]'),
      tools: rect('[data-testid="world-mobile-tools"]'),
      buttonSizes,
      toolCount,
      transport: document.querySelector('.world-shell')?.getAttribute('data-transport') || document.querySelector('[data-testid="world-transport"]')?.textContent?.replace('World connection: ', '').trim() || '',
      quality: (() => {
        const state = window.__virtualPetWorldScene.debugState()
        return {
          qualityMode: state.qualityMode,
          renderPixelRatio: state.renderPixelRatio,
          shadowMapSize: state.environment.shadowMapSize,
          bloom: state.postProcessing.bloom,
          sharpen: state.postProcessing.sharpen,
        }
      })(),
    }
  })
  if (screenshotPath) await page.screenshot({ path: screenshotPath, fullPage: true, animations: 'disabled', timeout: testTimeout(20000) })

  if (moved < 0.05) throw new Error(`The touch movement control did not move the player: ${JSON.stringify(movementState)}`)
  if (jumpStarted.jump.count !== jumpsBefore + 1 || jumpStarted.player.position.y <= 0.15 || jumpState.peak < 0.8 || !jumpState.grounded) {
    throw new Error(`Mobile jump did not complete a full arc: ${JSON.stringify({ jumpsBefore, jumpStarted, jumpLanded })}`)
  }
  if (Math.abs(metrics.scroll[0] - metrics.viewport[0]) > 1) throw new Error(`Mobile page overflows horizontally: ${JSON.stringify(metrics.scroll)}`)
  if (!metrics.header || metrics.header.height > 112) throw new Error(`Mobile header is too tall: ${JSON.stringify(metrics.header)}`)
  if (!metrics.buttonSizes.length || metrics.buttonSizes.some(box => box.width < 44 || box.height < 44)) {
    throw new Error(`Movement controls are below the 44px touch target: ${JSON.stringify(metrics.buttonSizes)}`)
  }
  if (metrics.toolCount !== 7) throw new Error(`Expected seven mobile world tools, got ${metrics.toolCount}`)
  if (metrics.transport !== 'websocket') throw new Error(`Mobile client did not reach the WebSocket world server: ${metrics.transport}`)
  if (!metrics.tools || metrics.tools.left < 0 || metrics.tools.right > metrics.viewport[0] + 1) {
    throw new Error(`Mobile tool panel is outside the viewport: ${JSON.stringify(metrics.tools)}`)
  }
  if (metrics.quality.renderPixelRatio > 1.25 || metrics.quality.shadowMapSize > 512 || metrics.quality.bloom || metrics.quality.sharpen) {
    throw new Error(`Mobile rendering budget was not applied: ${JSON.stringify(metrics.quality)}`)
  }
  await page.getByTestId('world-tool-pet').click()
  const petPanel = page.getByTestId('pet-adventure-panel')
  await petPanel.waitFor({ state: 'visible', timeout: testTimeout(3000) })
  const petPanelBounds = await petPanel.evaluate(element => {
    const box = element.getBoundingClientRect()
    return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, viewport: [innerWidth, innerHeight] }
  })
  if (petPanelBounds.left < 0 || petPanelBounds.right > petPanelBounds.viewport[0] + 1 || petPanelBounds.top < 0 || petPanelBounds.bottom > petPanelBounds.viewport[1] + 1) {
    throw new Error(`Mobile pet adventure panel is outside the viewport: ${JSON.stringify(petPanelBounds)}`)
  }
  await petPanel.getByRole('button', { name: 'Close pet adventure controls' }).click()
  if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)

  console.log(JSON.stringify({
    ok: true,
    viewport: metrics.viewport,
    headerHeight: metrics.header.height,
    movementDelta: Number(moved.toFixed(3)),
    jumpPeak: Number(jumpState.peak.toFixed(3)),
    jumpCount: jumpState.count,
    toolCount: metrics.toolCount,
    transport: metrics.transport,
    render: metrics.quality,
    screenshot: screenshotPath,
    hudScreenshot: hudScreenshotPath,
  }, null, 2))
} finally {
  await context.close()
  await browser.close()
}
