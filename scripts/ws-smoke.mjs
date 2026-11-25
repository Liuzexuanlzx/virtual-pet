import { createRequire } from 'node:module'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const baseUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const outputDir = process.env.OUTPUT_DIR || '/tmp/virtual-pet-ws-check'
await mkdir(outputDir, { recursive: true })

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--ignore-gpu-blocklist', '--enable-webgl'],
})
const contextA = await browser.newContext({ viewport: { width: 1280, height: 900 } })
const contextB = await browser.newContext({ viewport: { width: 1280, height: 900 } })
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
  await page.getByRole('button', { name: /Enter the meadow/i }).click()
  await page.locator('[data-testid="world-canvas"]').waitFor({ state: 'visible' })
  await page.waitForFunction(() => document.querySelector('[data-testid="world-transport"]')?.textContent === 'websocket', null, { timeout: 30000 })
  await page.waitForFunction(() => !!window.__virtualPetWorldScene, null, { timeout: 30000 })
  await page.waitForTimeout(1000)
  return page
}

const pageA = await enter(contextA, 'Mia', 'A')
const pageB = await enter(contextB, 'Noah', 'B')

for (const [page, label] of [[pageA, 'A'], [pageB, 'B']]) {
  const mode = await page.locator('[data-testid="world-view-mode"]').textContent()
  if (mode !== 'first') throw new Error(`${label} did not enter in first-person mode: ${mode}`)
  const view = await page.evaluate(() => window.__virtualPetWorldScene.debugState())
  const local = view.players.find(player => player.local)
  if (!view.firstPersonView || local?.avatarVisible !== false || local?.fallbackVisible !== false) {
    throw new Error(`${label} first-person avatar/viewmodel state is incorrect.`)
  }
}

await pageA.waitForFunction(() => window.__virtualPetWorldScene?.debugState().remoteSessions.length === 1, null, { timeout: 8000 })
await pageB.waitForFunction(() => window.__virtualPetWorldScene?.debugState().remoteSessions.length === 1, null, { timeout: 8000 })

const bodyA = await pageA.locator('body').innerText()
if (!bodyA.includes('18 online')) throw new Error('WebSocket clients did not see the expected shared world population.')

await pageA.getByRole('button', { name: /Open chat|^Chat$/i }).first().click()
await pageA.getByRole('button', { name: 'World', exact: true }).click()
await pageA.getByRole('button', { name: 'Hello!' }).click()
await pageB.getByRole('button', { name: /Open chat|^Chat$/i }).first().click()
await pageB.getByRole('button', { name: 'World', exact: true }).click()
await pageB.waitForTimeout(1000)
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
console.log(JSON.stringify({ ok: true, transport: 'websocket', contexts: 2, outputDir }, null, 2))
await browser.close()
