import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const baseUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const screenshotPath = process.env.MEADOW_INTERACTION_SCREENSHOT || null
const browser = await launchChromium(chromium)

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 })
  await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }))
  const errors = []
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(baseUrl, { waitUntil: 'networkidle' })
  await page.getByLabel('Your meadow name').fill('Meadow Meet QA')
  await page.getByRole('button', { name: /Enter the meadow/i }).click({ noWaitAfter: true })
  await page.waitForFunction(
    () => window.__virtualPetWorldScene?.debugState().externalProps.status === 'loaded',
    null,
    { timeout: 60000 },
  )

  const target = await page.evaluate(() => {
    const scene = window.__virtualPetWorldScene
    const state = scene.debugState()
    const localPlayer = state.players.find(player => player.local)
    const pet = state.pets.find(candidate => candidate.visible && !candidate.local && !candidate.remote && candidate.joints?.meshes > 0 && candidate.allowPetting !== false)
    if (!localPlayer || !pet) return null
    const player = scene.players.get(scene.localPlayerId)
    const targetPet = scene.pets.get(pet.id)
    player.group.position.set(targetPet.group.position.x + 1.7, 0, targetPet.group.position.z + 0.5)
    player.target.copy(player.group.position)
    return { id: pet.id, name: pet.name }
  })
  if (!target) throw new Error('No interactive pet was available for the meadow meet test.')
  await page.waitForTimeout(900)

  const meetButton = page.getByTestId('world-meet-nearby-pet')
  await meetButton.waitFor({ state: 'visible', timeout: 8000 })
  if (!(await meetButton.innerText()).includes(target.name)) throw new Error(`Nearby pet prompt did not name ${target.name}.`)
  await meetButton.click()

  const meetSection = page.locator('section[aria-label="Meet in Sunny Meadow"]')
  await meetSection.waitFor({ state: 'visible', timeout: 5000 })
  await meetSection.getByRole('button', { name: `Say hello to ${target.name}` }).click()
  const offerTreat = meetSection.getByRole('button', { name: 'Offer a treat' })
  if (await offerTreat.count()) {
    await offerTreat.click()
    await meetSection.getByRole('button', { name: 'Invite again' }).click()
  }
  const playButton = meetSection.getByRole('button', { name: 'Play ball' })
  await playButton.waitFor({ state: 'visible', timeout: 5000 })
  await playButton.click()
  await page.waitForFunction(id => {
    const scene = window.__virtualPetWorldScene
    const state = scene.debugState()
    const localPet = state.pets.find(pet => pet.local)
    const otherPet = state.pets.find(pet => pet.id === id)
    return localPet?.action === 'play' && otherPet?.action === 'play'
  }, target.id, { timeout: 5000 })
  if (screenshotPath) await page.screenshot({ path: screenshotPath, fullPage: true, animations: 'disabled' })

  await page.goto(`${new URL(baseUrl).origin}/park-date`, { waitUntil: 'domcontentloaded' })
  await page.waitForURL('**/world?map=1', { timeout: 15000 })
  if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)
  console.log(JSON.stringify({ ok: true, target, sameMeadowInteraction: true, legacyParkRedirected: true, screenshot: screenshotPath }, null, 2))
} finally {
  await browser.close()
}
