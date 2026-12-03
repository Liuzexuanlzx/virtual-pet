import { createRequire } from 'node:module'
import { launchChromium, tempPath } from './browser-runtime.mjs'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const baseUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const healthUrl = process.env.WORLD_HEALTH_URL || 'http://127.0.0.1:8787/health'
const outputDir = process.env.OUTPUT_DIR || tempPath('virtual-pet-ws-check')
const timeoutScale = process.env.CI === 'true' ? 3 : 1
const testTimeout = milliseconds => Math.round(milliseconds * timeoutScale)
await mkdir(outputDir, { recursive: true })

const browserA = await launchChromium(chromium)
const browserB = await launchChromium(chromium)
const contextA = await browserA.newContext({ viewport: { width: 1280, height: 900 } })
const contextB = await browserB.newContext({ viewport: { width: 1280, height: 900 } })
const errors = []

async function enter(context, name, label) {
  const page = await context.newPage()
  page.on('console', message => {
    if (message.type() === 'error') errors.push(`${label} console: ${message.text()}`)
  })
  page.on('pageerror', error => errors.push(`${label} page: ${error.message}`))
  await page.goto(baseUrl, { waitUntil: 'networkidle' })
  const nameInput = page.getByLabel('Your meadow name')
  try {
    await nameInput.waitFor({ state: 'visible', timeout: 30000 })
  } catch (error) {
    console.error(`${label} entry failure:`, (await page.locator('body').innerText().catch(() => '')).slice(0, 1000))
    console.error(`${label} browser errors:`, errors)
    await page.screenshot({ path: path.join(outputDir, `failure-${label}.png`), timeout: 15000 }).catch(() => undefined)
    throw error
  }
  await nameInput.fill(name)
  await page.getByRole('button', { name: /Enter the meadow/i }).evaluate(button => button.click())
  await page.waitForURL('**/world', { timeout: testTimeout(30_000) })
  await page.locator('[data-testid="world-canvas"]').waitFor({ state: 'visible', timeout: testTimeout(30_000) })
  await page.waitForFunction(() => document.querySelector('.world-shell')?.getAttribute('data-transport') === 'websocket', null, { timeout: testTimeout(30_000) })
  await page.waitForFunction(() => !!window.__virtualPetWorldScene, null, { timeout: testTimeout(30_000) })
  await page.waitForTimeout(1000)
  return page
}

const pageA = await enter(contextA, 'Mia', 'A')
const pageB = await enter(contextB, 'Noah', 'B')

for (const [page, label] of [[pageA, 'A'], [pageB, 'B']]) {
  const view = await page.evaluate(() => window.__virtualPetWorldScene.debugState())
  const local = view.players.find(player => player.local)
  if (view.viewMode !== 'first') throw new Error(`${label} did not enter in first-person mode: ${view.viewMode}`)
  if (!view.firstPersonView || local?.avatarVisible !== false || local?.fallbackVisible !== false) {
    throw new Error(`${label} first-person avatar/viewmodel state is incorrect.`)
  }
}

try {
  await pageA.waitForFunction(() => window.__virtualPetWorldScene?.debugState().remoteSessions.length === 1, null, { timeout: 8000 })
  await pageB.waitForFunction(() => window.__virtualPetWorldScene?.debugState().remoteSessions.length === 1, null, { timeout: 8000 })
} catch (error) {
  const [stateA, stateB, health] = await Promise.all([
    pageA.evaluate(() => window.__virtualPetWorldScene.debugState()),
    pageB.evaluate(() => window.__virtualPetWorldScene.debugState()),
    fetch(healthUrl).then(response => response.json()),
  ])
  throw new Error(`${error.message} Presence diagnostic: ${JSON.stringify({
    a: { sessions: stateA.remoteSessions, local: stateA.players.find(player => player.local), all: stateA.players.map(player => player.id) },
    b: { sessions: stateB.remoteSessions, local: stateB.players.find(player => player.local), all: stateB.players.map(player => player.id) },
    health: { clients: health.clients, players: health.players, telemetry: health.telemetry },
  })}`, { cause: error })
}
await pageA.getByRole('button', { name: /Open chat|^Chat$/i }).first().click()
await pageA.getByRole('button', { name: 'World', exact: true }).click()
await pageA.getByRole('button', { name: 'Hello!' }).click()
await pageB.getByRole('button', { name: /Open chat|^Chat$/i }).first().click()
await pageB.getByRole('button', { name: 'World', exact: true }).click()
await pageB.waitForFunction(() => document.body.innerText.includes('Mia') && document.body.innerText.includes('Hello!'), null, { timeout: 8000 })
const chatB = await pageB.locator('body').innerText()
if (!chatB.includes('Mia') || !chatB.includes('Hello!')) throw new Error('Chat did not cross two isolated browser contexts through the world server.')

// Rich player/pet emotes replicate through presence.
await pageA.keyboard.press('Digit4')
await pageB.waitForFunction(() => {
  const state = window.__virtualPetWorldScene?.debugState()
  const player = state?.players.find(item => item.remote)
  const pet = state?.pets.find(item => item.remote)
  return player?.action === 'point' && player.activeClip === 'Point' && pet?.action === 'point' && pet.activeClip === 'Beg'
}, null, { timeout: 10000 })

await pageA.keyboard.press('Digit5')
await pageB.waitForFunction(() => {
  const state = window.__virtualPetWorldScene?.debugState()
  const player = state?.players.find(item => item.remote)
  const pet = state?.pets.find(item => item.remote)
  return player?.action === 'throw' && player.activeClip === 'Throw' && pet?.action === 'throw' && pet.activeClip === 'Run'
}, null, { timeout: 10000 })

await pageA.keyboard.press('Digit6')
await pageB.waitForFunction(() => {
  const state = window.__virtualPetWorldScene?.debugState()
  const player = state?.players.find(item => item.remote)
  const pet = state?.pets.find(item => item.remote)
  return player?.action === 'cheer' && player.activeClip === 'Cheer' && pet?.action === 'trick' && pet.activeClip === 'Spin'
}, null, { timeout: 10000 })

await pageA.keyboard.press('Digit3')
await pageB.waitForFunction(() => {
  const state = window.__virtualPetWorldScene?.debugState()
  return state?.players.some(player => player.remote && player.action === 'dance' && player.activeClip === 'Dance') &&
    state?.pets.some(pet => pet.remote && pet.action === 'dance' && pet.activeClip === 'Dance')
}, null, { timeout: 10000 })

await pageA.bringToFront()
await pageA.screenshot({ path: path.join(outputDir, 'websocket-world.png'), fullPage: true })
if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)
const health = await fetch(healthUrl).then(response => response.json())
if (health.players < 2) throw new Error(`WebSocket population did not reach two clients: ${JSON.stringify(health)}`)
if (!health.telemetry || health.telemetry.presenceDeltaOut < 1 || health.telemetry.fullPresenceOut < 1) {
  throw new Error(`Presence compression was not used: ${JSON.stringify(health.telemetry)}`)
}
console.log(JSON.stringify({
  ok: true,
  transport: 'websocket',
  contexts: 2,
  fullPresenceOut: health.telemetry.fullPresenceOut,
  presenceDeltaOut: health.telemetry.presenceDeltaOut,
  bytesIn: health.telemetry.bytesIn,
  bytesOut: health.telemetry.bytesOut,
  outputDir,
}, null, 2))
await browserA.close()
await browserB.close()
