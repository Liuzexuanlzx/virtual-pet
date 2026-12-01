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

await pageA.waitForFunction(() => window.__virtualPetWorldScene?.debugState().remoteSessions.length === 1, null, { timeout: 8000 })
await pageB.waitForFunction(() => window.__virtualPetWorldScene?.debugState().remoteSessions.length === 1, null, { timeout: 8000 })
await pageA.waitForFunction(() => document.body.innerText.includes('18 online'), null, { timeout: 8000 })

const bodyA = await pageA.locator('body').innerText()
if (!bodyA.includes('18 online')) throw new Error('WebSocket clients did not see the expected shared world population.')

const remoteSamples = []
await pageB.bringToFront()
await pageB.waitForTimeout(150)
await pageB.keyboard.down('w')
for (let sample = 0; sample < 24; sample++) {
  await new Promise(resolve => setTimeout(resolve, 100))
  remoteSamples.push(await pageA.evaluate(() => {
    const remote = window.__virtualPetWorldScene.debugState().players.find(player => player.remote)
    return remote?.position ? { position: remote.position, at: performance.now() } : null
  }))
}
await pageB.keyboard.up('w')
const validSamples = remoteSamples.filter(Boolean)
if (validSamples.length !== remoteSamples.length) throw new Error('Remote player disappeared during interpolation sampling.')
let remoteTravel = 0
let maxRemoteStep = 0
let maxRemoteSpeed = 0
for (let index = 1; index < validSamples.length; index++) {
  const previous = validSamples[index - 1]
  const current = validSamples[index]
  const step = Math.hypot(current.position.x - previous.position.x, current.position.z - previous.position.z)
  const seconds = Math.max(0.001, (current.at - previous.at) / 1000)
  remoteTravel += step
  maxRemoteStep = Math.max(maxRemoteStep, step)
  maxRemoteSpeed = Math.max(maxRemoteSpeed, step / seconds)
}
if (remoteTravel < 0.2) throw new Error(`Remote player did not visibly move: ${remoteTravel}`)
if (maxRemoteSpeed > 10) throw new Error(`Remote interpolation exceeded the 10m/s smoothing envelope: ${maxRemoteSpeed.toFixed(2)}m/s.`)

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
if (!health.telemetry || health.telemetry.presenceDeltaOut < 1 || health.telemetry.fullPresenceOut < 1) {
  throw new Error(`Presence compression was not used: ${JSON.stringify(health.telemetry)}`)
}
console.log(JSON.stringify({
  ok: true,
  transport: 'websocket',
  contexts: 2,
  remoteTravel,
  maxRemoteStep,
  maxRemoteSpeed,
  fullPresenceOut: health.telemetry.fullPresenceOut,
  presenceDeltaOut: health.telemetry.presenceDeltaOut,
  bytesIn: health.telemetry.bytesIn,
  bytesOut: health.telemetry.bytesOut,
  outputDir,
}, null, 2))
await browserA.close()
await browserB.close()
