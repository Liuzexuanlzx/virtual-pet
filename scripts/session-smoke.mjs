import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const worldUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const timeoutScale = process.env.CI === 'true' ? 3 : 1
const testTimeout = milliseconds => Math.round(milliseconds * timeoutScale)
const browser = await launchChromium(chromium)
const context = await browser.newContext({ viewport: { width: 1280, height: 820 }, deviceScaleFactor: 1 })
await context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }))
const page = await context.newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })

try {
  await page.goto(worldUrl, { waitUntil: 'domcontentloaded' })
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('virtual-pet-world-') || key === 'virtual-pet-player-name') localStorage.removeItem(key)
    }
  })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByLabel('Your meadow name').fill('Session QA')
  await page.getByRole('button', { name: /Enter the meadow/i }).click()
  await page.waitForFunction(() => !!window.__virtualPetWorldScene, null, { timeout: testTimeout(45_000) })
  await page.evaluate(() => window.__virtualPetWorldScene.teleportToPoi('fetch-field'))
  await page.waitForFunction(() => window.__virtualPetWorldScene?.debugState().players.find(player => player.local)?.zoneId === 'play', null, { timeout: testTimeout(10_000) })
  await page.keyboard.press('KeyV')
  await page.waitForFunction(() => window.__virtualPetWorldScene?.debugState().viewMode === 'third', null, { timeout: testTimeout(5000) })
  await page.getByRole('button', { name: /Start fetch challenge/i }).click()
  await page.getByRole('button', { name: /Throw the shared ball/i }).waitFor({ state: 'visible', timeout: testTimeout(8000) })
  await page.waitForFunction(() => {
    const session = JSON.parse(localStorage.getItem('virtual-pet-world-session-v1') || 'null')
    return session?.activity?.active === true
  }, null, { timeout: testTimeout(5000) })
  const before = await page.evaluate(() => {
    const state = window.__virtualPetWorldScene.debugState()
    const player = state.players.find(item => item.local)
    return {
      player: player.position,
      zoneId: player.zoneId,
      viewMode: state.viewMode,
      session: JSON.parse(localStorage.getItem('virtual-pet-world-session-v1') || 'null'),
    }
  })
  if (!before.session || before.session.zoneId !== 'play' || before.session.viewMode !== 'third') throw new Error(`Session was not persisted: ${JSON.stringify(before)}`)

  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => !!window.__virtualPetWorldScene, null, { timeout: testTimeout(45_000) })
  await page.waitForFunction(() => document.querySelector('[data-testid="world-transport"]')?.textContent?.includes('websocket'), null, { timeout: testTimeout(20_000) })
  await page.getByRole('button', { name: /Throw the shared ball/i }).waitFor({ state: 'visible', timeout: testTimeout(10_000) })
  const after = await page.evaluate(() => {
    const state = window.__virtualPetWorldScene.debugState()
    const player = state.players.find(item => item.local)
    return {
      player: player.position,
      zoneId: player.zoneId,
      viewMode: state.viewMode,
      transport: document.querySelector('[data-testid="world-transport"]')?.textContent || '',
      entryVisible: Boolean(document.querySelector('input[aria-label="Your meadow name"]')),
      activityVisible: document.body.innerText.includes('Fetch challenge') || document.body.innerText.includes('Throw'),
    }
  })
  const restoredDistance = Math.hypot(after.player.x - before.player.x, after.player.z - before.player.z)
  if (after.entryVisible) throw new Error('Refresh returned to the entry screen instead of restoring the session.')
  if (after.zoneId !== before.zoneId || after.viewMode !== before.viewMode) throw new Error(`Session state changed after refresh: ${JSON.stringify({ before, after })}`)
  if (restoredDistance > 3) throw new Error(`Restored position drifted too far: ${restoredDistance}`)
  if (!after.activityVisible) throw new Error(`Active shared challenge was not restored after refresh: ${JSON.stringify({ before, after })}`)

  await context.setOffline(true)
  await page.waitForTimeout(2200)
  await context.setOffline(false)
  await page.waitForFunction(() => document.querySelector('[data-testid="world-transport"]')?.textContent?.includes('websocket'), null, { timeout: testTimeout(20_000) })
  const recovered = await page.evaluate(() => ({
    transport: document.querySelector('[data-testid="world-transport"]')?.textContent || '',
    local: window.__virtualPetWorldScene.debugState().players.find(item => item.local),
  }))
  if (!recovered.local || recovered.local.zoneId !== 'play') throw new Error(`Reconnect lost the active zone: ${JSON.stringify(recovered)}`)
  if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)
  console.log(JSON.stringify({
    ok: true,
    restoredAfterRefresh: true,
    restoredZone: after.zoneId,
    restoredViewMode: after.viewMode,
    restoredDistance: Number(restoredDistance.toFixed(2)),
    activityRestored: after.activityVisible,
    reconnectRecovered: recovered.transport,
  }, null, 2))
} finally {
  await browser.close()
}
