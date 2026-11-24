import { createRequire } from 'node:module'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const baseUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const homeUrl = baseUrl.replace(/\/world\/?$/, '/')
const outputDir = process.env.OUTPUT_DIR || '/tmp/virtual-pet-check'
await mkdir(outputDir, { recursive: true })

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--ignore-gpu-blocklist', '--enable-webgl'],
})
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 })
const errors = []

function watch(page, label) {
  page.on('console', message => {
    if (message.type() === 'error') errors.push(`${label} console: ${message.text()}`)
  })
  page.on('pageerror', error => errors.push(`${label} page: ${error.message}`))
}

async function enter(page, name) {
  if (!page.url().endsWith('/world')) await page.goto(baseUrl, { waitUntil: 'networkidle' })
  await page.getByLabel('Your meadow name').fill(name)
  await page.getByRole('button', { name: /Enter the meadow/i }).click()
  await page.locator('[data-testid="world-canvas"]').waitFor({ state: 'visible' })
  await page.waitForTimeout(2400)
}

const pageA = await context.newPage()
watch(pageA, 'A')
await pageA.goto(homeUrl, { waitUntil: 'networkidle' })
const homeText = await pageA.locator('body').innerText()
if (!/virtual pet/i.test(homeText)) throw new Error('Home route did not render Virtual Pet branding.')
await pageA.screenshot({ path: path.join(outputDir, '00-home.png'), fullPage: true })
const fullnessBefore = await pageA.evaluate(() => JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}').fullness)
await pageA.getByRole('button', { name: /Feed Momo/i }).click()
await pageA.getByRole('button', { name: /Fresh fish/i }).click()
await pageA.waitForTimeout(3300)
const fullnessAfter = await pageA.evaluate(() => JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}').fullness)
if (typeof fullnessBefore !== 'number' || typeof fullnessAfter !== 'number' || fullnessAfter <= fullnessBefore) {
  throw new Error(`Home feeding did not update fullness: ${fullnessBefore} -> ${fullnessAfter}`)
}
await pageA.goto(baseUrl, { waitUntil: 'networkidle' })
await pageA.screenshot({ path: path.join(outputDir, '01-entry.png'), fullPage: true })
await enter(pageA, 'Mia')
await pageA.waitForFunction(() => {
  const scene = window.__virtualPetWorldScene
  if (!scene) return false
  const state = scene.debugState()
  const player = state.players.find(item => item.local)
  const pet = state.pets.find(item => item.local)
  return !!player?.animated && player.clips.includes('Idle') && player.clips.includes('Walk') && !!pet?.animated && pet.clips.includes('Idle') && pet.accessory === true
}, null, { timeout: 10000 })
const carriedWellbeing = await pageA.evaluate(() => window.__virtualPetWorldScene.debugState().pets.find(pet => pet.local)?.wellbeing)
if (carriedWellbeing?.fullness !== fullnessAfter) throw new Error(`World did not receive Home fullness ${fullnessAfter}: ${JSON.stringify(carriedWellbeing)}`)
await pageA.screenshot({ path: path.join(outputDir, '02-world.png'), fullPage: true })
await pageA.keyboard.down('w')
await pageA.waitForTimeout(650)
await pageA.waitForFunction(() => {
  const state = window.__virtualPetWorldScene?.debugState()
  return state?.players.find(player => player.local)?.activeClip === 'Walk'
}, null, { timeout: 3000 })
await pageA.keyboard.up('w')
await pageA.waitForTimeout(250)

const pageB = await context.newPage()
watch(pageB, 'B')
await enter(pageB, 'Noah')
await pageA.waitForTimeout(1200)
const onlineText = await pageA.locator('body').innerText()
if (!onlineText.includes('14 online')) throw new Error(`Expected two live tabs to show 14 online. Body: ${onlineText.slice(0, 500)}`)

// Move one client to the activity hub, then interact with the closest companion.
await pageA.getByTitle('Open map (M)').click()
await pageA.getByRole('dialog', { name: 'Virtual Pet world map' }).waitFor({ state: 'visible' })
await pageA.screenshot({ path: path.join(outputDir, '03-map.png'), fullPage: true })
await pageA.getByRole('button', { name: 'Set destination to Fetch field' }).click()
await pageA.getByRole('button', { name: 'Demo travel' }).click()
await pageA.waitForTimeout(900)
await pageB.getByTitle('Open map (M)').click()
await pageB.getByRole('dialog', { name: 'Virtual Pet world map' }).waitFor({ state: 'visible' })
await pageB.getByRole('button', { name: 'Set destination to Fetch field' }).click()
await pageB.getByRole('button', { name: 'Demo travel' }).click()
await pageB.waitForTimeout(1200)
await pageA.bringToFront()
await pageA.waitForTimeout(1800)
await pageA.waitForFunction(() => {
  const scene = window.__virtualPetWorldScene
  if (!scene) return false
  const state = scene.debugState()
  const local = state.players.find(player => player.local)
  if (!local) return false
  return state.pets.some(pet => pet.remote && Math.hypot(pet.position.x - local.position.x, pet.position.z - local.position.z) < 4.8)
}, null, { timeout: 7000 })
await pageA.screenshot({ path: path.join(outputDir, '04-play-garden.png'), fullPage: true })

await pageA.getByRole('button', { name: /Nearby/ }).first().click()
const nearbyPanel = pageA.locator('aside').filter({ hasText: 'Nearby souls' })
const remotePet = nearbyPanel.getByRole('button').filter({ hasText: 'Momo' }).first()
if (!(await remotePet.count())) throw new Error('The remote player pet did not appear in the nearby list.')
await remotePet.click()
await pageA.waitForTimeout(350)
const selectedCard = pageA.locator('aside').filter({ hasText: 'Nearby companion' })
const selectedText = await selectedCard.innerText()
if (!selectedText.includes('Ready to say hello')) throw new Error(`Closest companion was not within interaction range: ${selectedText}`)
await pageA.screenshot({ path: path.join(outputDir, '05-selected.png'), fullPage: true })
await selectedCard.getByRole('button', { name: 'Pet', exact: true }).click()
await pageA.getByText(/You gently pet/i).first().waitFor({ state: 'visible' })
await pageA.waitForFunction(() => window.__virtualPetWorldScene?.debugState().players.find(player => player.local)?.activeClip === 'Pet', null, { timeout: 2500 })
await pageA.waitForTimeout(450)
await pageA.screenshot({ path: path.join(outputDir, '06-interaction.png'), fullPage: true })
await selectedCard.getByRole('button', { name: 'Close selection' }).click()

// Cross-tab world chat.
await pageA.getByRole('button', { name: /Open chat|^Chat$/i }).first().click()
await pageA.getByRole('button', { name: 'World', exact: true }).click()
await pageA.getByRole('button', { name: 'Hello!' }).click()
await pageB.getByRole('button', { name: /Open chat|^Chat$/i }).first().click()
await pageB.getByRole('button', { name: 'World', exact: true }).click()
await pageB.waitForTimeout(1000)
const chatTextB = await pageB.locator('body').innerText()
if (!chatTextB.includes('Mia') || !chatTextB.includes('Hello!')) throw new Error('Cross-tab world chat did not arrive in the second world tab.')
const speechState = await pageA.evaluate(() => window.__virtualPetWorldScene.debugState())
if (!speechState.speeches.length) throw new Error('The 3D speech bubble was not created for the speaking player.')
if (speechState.players.find(player => player.local)?.activeClip !== 'Speak') throw new Error('The Speak Blender animation did not activate for local chat.')
await pageB.screenshot({ path: path.join(outputDir, '07-chat.png'), fullPage: true })

// Cross-tab weather update.
await pageB.getByTitle(/Weather: Clear afternoon/).click()
await pageA.waitForTimeout(900)
const weatherTextA = await pageA.locator('body').innerText()
if (!weatherTextA.includes('Golden hour')) throw new Error('Weather change did not synchronize to the other world tab.')

// Shared fetch activity visible in both tabs.
await pageA.getByRole('button', { name: /Start fetch challenge/i }).click()
await pageB.waitForTimeout(900)
const activityTextB = await pageB.locator('body').innerText()
if (!activityTextB.includes('Fetch with friends')) throw new Error('Shared fetch challenge did not synchronize to tab B.')
await pageA.getByRole('button', { name: /Throw the shared ball/i }).click()
await pageA.waitForTimeout(450)
const activityTextA = await pageA.locator('body').innerText()
if (!activityTextA.includes('score 1')) throw new Error('Fetch challenge score did not update after throwing the ball.')
await pageA.screenshot({ path: path.join(outputDir, '08-activity.png'), fullPage: true })

if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)
console.log(JSON.stringify({
  ok: true,
  outputDir,
  screenshots: [
    '00-home.png',
    '01-entry.png',
    '02-world.png',
    '03-map.png',
    '04-play-garden.png',
    '05-selected.png',
    '06-interaction.png',
    '07-chat.png',
    '08-activity.png',
  ],
}, null, 2))
await browser.close()
