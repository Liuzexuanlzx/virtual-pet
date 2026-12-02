import { createRequire } from 'node:module'
import { mkdir } from 'node:fs/promises'
import { launchChromium, tempPath } from './browser-runtime.mjs'
import path from 'node:path'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const baseUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const screenshotDir = tempPath('virtual-pet-pet-adventure')
const screenshotPath = path.join(screenshotDir, 'failure.png')
await mkdir(screenshotDir, { recursive: true })

const browser = await launchChromium(chromium)
const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1 })
await context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }))
const page = await context.newPage()
const errors = []
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
page.on('pageerror', error => errors.push(error.message))

try {
  await page.goto(baseUrl, { waitUntil: 'networkidle' })
  await page.getByLabel('Your meadow name').fill('Roam Tester')
  await page.getByRole('button', { name: /Enter the meadow/i }).click()
  await page.waitForFunction(() => !!window.__virtualPetWorldScene?.debugState().pets.find(pet => pet.local), null, { timeout: 30000 })

  const initial = await page.evaluate(() => window.__virtualPetWorldScene.debugState().pets.find(pet => pet.local))
  if (initial.travelMode !== 'companion') throw new Error(`Pet did not start in companion mode: ${JSON.stringify(initial)}`)

  await page.getByTestId('world-pet-button').click()
  await page.getByTestId('pet-adventure-panel').waitFor({ state: 'visible' })
  await page.getByTestId('pet-mode-explore').click()
  await page.waitForFunction(() => {
    const state = window.__virtualPetWorldScene?.debugState()
    const pet = state?.pets.find(item => item.local)
    const player = state?.players.find(item => item.local)
    return pet?.travelMode === 'exploring' && player && Math.hypot(pet.position.x - player.position.x, pet.position.z - player.position.z) > 6
  }, null, { timeout: 15000 })

  const roamSamples = []
  for (let index = 0; index < 14; index++) {
    roamSamples.push(await page.evaluate(() => {
      const state = window.__virtualPetWorldScene.debugState()
      const pet = state.pets.find(item => item.local)
      const player = state.players.find(item => item.local)
      return {
        at: performance.now(),
        x: pet.position.x,
        z: pet.position.z,
        mode: pet.travelMode,
        staticClearance: pet.staticClearance,
        dynamicClearance: pet.dynamicClearance,
        distance: Math.hypot(pet.position.x - player.position.x, pet.position.z - player.position.z),
      }
    }))
    await page.waitForTimeout(350)
  }
  const maxSpeed = Math.max(...roamSamples.slice(2).map((sample, index) => {
    const previous = roamSamples[index]
    return Math.hypot(sample.x - previous.x, sample.z - previous.z) / Math.max(0.001, (sample.at - previous.at) / 1000)
  }))
  if (maxSpeed > 10.05) throw new Error(`Local pet exceeded the network movement envelope: ${maxSpeed.toFixed(2)} m/s`)
  const unsafe = roamSamples.filter(sample => (sample.staticClearance ?? 0) < -0.03 || (sample.dynamicClearance ?? 0) < -0.03)
  if (unsafe.length) throw new Error(`Exploring pet entered a collision body: ${JSON.stringify(unsafe)}`)
  const exploringDistance = roamSamples.at(-1).distance

  await page.getByTestId('world-bottom-pet').click()
  await page.getByTestId('pet-find').click()
  const map = page.getByRole('dialog', { name: 'Virtual Pet world map' })
  await map.waitFor({ state: 'visible' })
  if (!(await map.getByTitle('Your companion').count())) throw new Error('Find did not expose the pet marker on the world map.')
  const locatedPet = await page.evaluate(() => window.__virtualPetWorldScene.debugState().pets.find(pet => pet.local))
  if (locatedPet.locatorVisible !== true) throw new Error('Find did not create a visible in-world pet beacon.')
  await map.getByRole('button', { name: 'Close map' }).click()

  const beforeReturn = await page.evaluate(() => window.__virtualPetWorldScene.debugState().pets.find(pet => pet.local))
  await page.getByTestId('world-bottom-pet').click()
  await page.getByTestId('pet-mode-companion').click()
  const recallStart = await page.evaluate(() => window.__virtualPetWorldScene.debugState().pets.find(pet => pet.local))
  if (!recallStart.locatorVisible || recallStart.locatorUntil <= beforeReturn.locatorUntil) {
    throw new Error('Calling an exploring pet did not refresh its locator beacon.')
  }
  const recallTrace = await page.evaluate(() => new Promise(resolve => {
    const startedAt = performance.now()
    const samples = []
    const timer = window.setInterval(() => {
      const state = window.__virtualPetWorldScene?.debugState()
      const pet = state?.pets.find(item => item.local)
      const player = state?.players.find(item => item.local)
      if (!pet || !player) return
      samples.push({
        elapsed: Math.round(performance.now() - startedAt),
        mode: pet.travelMode,
        action: pet.action,
        x: pet.position.x,
        z: pet.position.z,
        distance: Math.hypot(pet.position.x - player.position.x, pet.position.z - player.position.z),
      })
      if ((pet.travelMode === 'companion' && samples.at(-1).distance < 5.3) || performance.now() - startedAt > 8000) {
        window.clearInterval(timer)
        resolve(samples)
      }
    }, 200)
  }))
  const returned = await page.evaluate(() => window.__virtualPetWorldScene.debugState().pets.find(pet => pet.local))
  if (returned.teleportCount !== beforeReturn.teleportCount) throw new Error(`Recall used a teleport fallback instead of running back: ${JSON.stringify({ beforeReturn, returned, recallTrace })}`)
  if (returned.travelMode !== 'companion') throw new Error(`Recall did not finish within eight seconds: ${JSON.stringify({ beforeReturn, returned, recallTrace })}`)
  if (returned.locatorVisible !== true) throw new Error('Recall beacon did not remain visible until the pet returned.')
  if (errors.length) throw new Error(`Browser errors: ${errors.join('\n')}`)

  console.log(JSON.stringify({
    ok: true,
    initialMode: initial.travelMode,
    exploringDistance: Number(exploringDistance.toFixed(2)),
    maxObservedSpeed: Number(maxSpeed.toFixed(2)),
    recallTeleportCount: returned.teleportCount,
    returnedMode: returned.travelMode,
    locatorVisibleAtFind: locatedPet.locatorVisible,
  }, null, 2))
} catch (error) {
  await page.screenshot({ path: screenshotPath, fullPage: true, animations: 'disabled' }).catch(() => undefined)
  console.error(`Pet adventure smoke failed. Screenshot: ${screenshotPath}`)
  throw error
} finally {
  await browser.close()
}
