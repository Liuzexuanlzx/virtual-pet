import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const worldUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const timeoutScale = process.env.CI === 'true' ? 3 : 1
const testTimeout = milliseconds => Math.round(milliseconds * timeoutScale)
const browser = await launchChromium(chromium)
const context = await browser.newContext({ viewport: { width: 1280, height: 820 }, deviceScaleFactor: 1 })
await context.addInitScript(() => {
  Object.defineProperty(navigator, 'webdriver', { get: () => false })
  Object.defineProperty(document, 'visibilityState', { get: () => 'visible' })
  Object.defineProperty(document, 'hidden', { get: () => false })
})
const page = await context.newPage()
await page.bringToFront()
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.on('console', message => {
  if (message.type() !== 'error') return
  const text = message.text()
  if (text.includes('ERR_INTERNET_DISCONNECTED') || text.includes('WebSocket connection to')) return
  errors.push(text)
})

try {
  await page.goto(worldUrl, { waitUntil: 'domcontentloaded' })
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('virtual-pet-world-') || key === 'virtual-pet-player-name') localStorage.removeItem(key)
    }
  })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByLabel('Your meadow name').fill('Session QA')
  await page.getByRole('button', { name: /Enter the meadow/i }).click({ noWaitAfter: true })
  await page.waitForFunction(() => !!window.__virtualPetWorldScene, null, { timeout: testTimeout(45_000) })
  await page.evaluate(() => window.__virtualPetWorldScene.teleportToPoi('fetch-field'))
  await page.waitForFunction(() => window.__virtualPetWorldScene?.debugState().players.find(player => player.local)?.zoneId === 'play', null, { timeout: testTimeout(10_000) })
  await page.getByRole('button', { name: 'Toggle camera view' }).evaluate(button => button.click())
  await page.waitForFunction(() => window.__virtualPetWorldScene?.debugState().viewMode === 'third', null, { timeout: testTimeout(5000) })
  await page.getByRole('button', { name: /Start fetch challenge/i }).evaluate(button => button.click())
  await page.waitForFunction(() => {
    const session = JSON.parse(localStorage.getItem('virtual-pet-world-session-v1') || 'null')
    return session?.activity?.active === true
  }, null, { timeout: testTimeout(5000) })
  const seatSetup = await page.evaluate(() => {
    const scene = window.__virtualPetWorldScene
    const seat = scene.environment.seats.find(candidate => candidate.id)
    if (!seat) return null
    scene.debugPlaceLocal(seat.position.x, seat.position.z)
    scene.toggleNearestSeat()
    return { seatId: seat.id, seatedId: scene.debugState().seats.seated?.id ?? null }
  })
  if (!seatSetup || seatSetup.seatedId !== seatSetup.seatId) throw new Error(`Could not establish a persisted seat fixture: ${JSON.stringify(seatSetup)}`)
  await page.evaluate(() => window.__virtualPetWorldScene.debugEmitSnapshot())
  await page.waitForTimeout(800)
  await page.evaluate(() => window.__virtualPetWorldScene.debugEmitSnapshot())
  try {
    await page.waitForFunction(id => {
      const session = JSON.parse(localStorage.getItem('virtual-pet-world-session-v1') || 'null')
      return session?.seatedSeatId === id
    }, seatSetup.seatId, { timeout: testTimeout(15_000) })
  } catch (error) {
    const diagnostic = await page.evaluate(() => ({
      session: JSON.parse(localStorage.getItem('virtual-pet-world-session-v1') || 'null'),
      state: window.__virtualPetWorldScene.debugState().seats,
      visibility: document.visibilityState,
      body: document.body.innerText.slice(0, 400),
    }))
    throw new Error(`${error.message} Seat persistence diagnostic: ${JSON.stringify(diagnostic)}`, { cause: error })
  }

  const before = await page.evaluate(() => {
    const state = window.__virtualPetWorldScene.debugState()
    const player = state.players.find(item => item.local)
    return {
      player: player.position,
      zoneId: player.zoneId,
      viewMode: state.viewMode,
      seatedId: state.seats.seated?.id ?? null,
      session: JSON.parse(localStorage.getItem('virtual-pet-world-session-v1') || 'null'),
    }
  })
  if (!before.session || before.session.zoneId !== before.zoneId || before.session.viewMode !== 'third' || before.seatedId !== seatSetup.seatId) throw new Error(`Session was not persisted: ${JSON.stringify(before)}`)

  await page.evaluate(() => {
    const session = JSON.parse(localStorage.getItem('virtual-pet-world-session-v1') || 'null')
    if (session?.activity) session.activity.endsAt = Date.now() + 10 * 60_000
    localStorage.setItem('virtual-pet-world-session-v1', JSON.stringify(session))
    localStorage.setItem('virtual-pet:world-first-restore-v1', '1')
  })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => !!window.__virtualPetWorldScene, null, { timeout: testTimeout(45_000) })
  await page.waitForFunction(() => document.querySelector('[data-testid="world-transport"]')?.textContent?.includes('websocket'), null, { timeout: testTimeout(20_000) })
  await page.evaluate(() => window.__virtualPetWorldScene.debugEmitSnapshot())
  await page.waitForTimeout(150)
  await page.evaluate(() => window.__virtualPetWorldScene.debugEmitSnapshot())
  await page.waitForFunction(id => window.__virtualPetWorldScene?.debugState().seats.seated?.id === id, seatSetup.seatId, { timeout: testTimeout(10_000) })
  const after = await page.evaluate(() => {
    const state = window.__virtualPetWorldScene.debugState()
    const player = state.players.find(item => item.local)
    return {
      player: player.position,
      zoneId: player.zoneId,
      viewMode: state.viewMode,
      seatedId: state.seats.seated?.id ?? null,
      transport: document.querySelector('[data-testid="world-transport"]')?.textContent || '',
      entryVisible: Boolean(document.querySelector('input[aria-label="Your meadow name"]')),
      session: JSON.parse(localStorage.getItem('virtual-pet-world-session-v1') || 'null'),
      activityVisible: Boolean(JSON.parse(localStorage.getItem('virtual-pet-world-session-v1') || 'null')?.activity?.active),
    }
  })
  const restoredDistance = Math.hypot(after.player.x - before.player.x, after.player.z - before.player.z)
  if (after.entryVisible) throw new Error('Refresh returned to the entry screen instead of restoring the session.')
  if (after.zoneId !== before.zoneId || after.viewMode !== before.viewMode || after.seatedId !== seatSetup.seatId) throw new Error(`Session state changed after refresh: ${JSON.stringify({ before, after })}`)
  if (restoredDistance > 3) throw new Error(`Restored position drifted too far: ${restoredDistance}`)
  const activityExpired = Boolean(before.session.activity?.active && Date.now() >= before.session.activity.endsAt)
  if (!after.activityVisible && !activityExpired) throw new Error(`Active shared challenge was not restored after refresh: ${JSON.stringify({ before, after, activityExpired })}`)

  await context.setOffline(true)
  await page.waitForTimeout(2200)
  await context.setOffline(false)
  await page.waitForFunction(() => document.querySelector('[data-testid="world-transport"]')?.textContent?.includes('websocket'), null, { timeout: testTimeout(20_000) })
  const recovered = await page.evaluate(() => ({
    transport: document.querySelector('[data-testid="world-transport"]')?.textContent || '',
    local: window.__virtualPetWorldScene.debugState().players.find(item => item.local),
  }))
  if (!recovered.local || recovered.local.zoneId !== before.zoneId) throw new Error(`Reconnect lost the active zone: ${JSON.stringify({ before, recovered })}`)
  if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)
  console.log(JSON.stringify({
    ok: true,
    restoredAfterRefresh: true,
    restoredZone: after.zoneId,
    restoredViewMode: after.viewMode,
    restoredDistance: Number(restoredDistance.toFixed(2)),
    activityRestored: after.activityVisible,
    activityExpired,
    seatedRestored: after.seatedId === seatSetup.seatId,
    reconnectRecovered: recovered.transport,
  }, null, 2))
} finally {
  await browser.close()
}
