import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const browser = await launchChromium(chromium)
const worldUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const base = new URL('/', worldUrl).href

async function enter(name, feed) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 } })
  if (feed) {
    await page.goto(base, { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: /Feed Momo/i }).last().click()
    await page.getByRole('button', { name: /Fresh fish/i }).click()
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}').fullness >= 80)
  }
  await page.goto(worldUrl, { waitUntil: 'domcontentloaded' })
  await page.getByLabel('Your meadow name').fill(name)
  await page.getByRole('button', { name: /Enter the meadow/i }).click()
  await page.waitForFunction(() => !!window.__virtualPetWorldScene, null, { timeout: 35000 })
  await page.getByTitle('Open map (M)').click()
  await page.getByRole('button', { name: 'Set destination to Fetch field' }).click()
  await page.getByRole('button', { name: 'Demo travel' }).click()
  return page
}

try {
  const first = await enter('Visit Tester', true)
  const second = await enter('Visit Partner', false)
  await second.bringToFront()
  await second.waitForTimeout(1000)
  await first.bringToFront()

  let approachDistance = Number.POSITIVE_INFINITY
  for (let attempt = 0; attempt < 12 && approachDistance > 4.5; attempt++) {
    approachDistance = await first.evaluate(() => {
      const scene = window.__virtualPetWorldScene
      const state = scene?.debugState()
      const local = state?.players.find(candidate => candidate.local)
      const remotePets = state?.pets.filter(pet => pet.remote) || []
      if (!scene || !local || !remotePets.length) return Number.POSITIVE_INFINITY
      const nearest = remotePets.reduce((best, pet) => {
        const distance = Math.hypot(pet.position.x - local.position.x, pet.position.z - local.position.z)
        return distance < best.distance ? { pet, distance } : best
      }, { pet: remotePets[0], distance: Number.POSITIVE_INFINITY })
      if (nearest.distance > 4.4) {
        scene.cameraYaw = Math.atan2(local.position.x - nearest.pet.position.x, local.position.z - nearest.pet.position.z)
      }
      return nearest.distance
    })
    if (approachDistance <= 4.5) break
    await first.keyboard.down('w')
    await first.waitForTimeout(500)
    await first.keyboard.up('w')
    await first.waitForTimeout(150)
  }
  await first.waitForFunction(() => {
    const scene = window.__virtualPetWorldScene?.debugState()
    const player = scene?.players.find(candidate => candidate.local)
    return !!player && scene.pets.some(pet => pet.remote && Math.hypot(pet.position.x - player.position.x, pet.position.z - player.position.z) < 4.8)
  }, null, { timeout: 15000 })
  await first.getByRole('button', { name: /Nearby/ }).first().click()
  await first.locator('aside').filter({ hasText: 'Nearby souls' }).getByRole('button').filter({ hasText: 'Momo' }).first().click()
  const selected = first.locator('aside').filter({ hasText: 'Nearby companion' })
  const visit = selected.getByRole('region', { name: 'Companion visit' })
  const invite = visit.getByRole('button', { name: 'Invite Momo', exact: true })
  const memories = () => first.evaluate(() => {
    const entries = JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}').memories || []
    return entries.filter(entry => entry.activity === 'Shared play in Sunny Meadow').length
  })
  const before = await memories()
  assert.equal(await selected.getByRole('button', { name: 'Play', exact: true }).count(), 0)
  await invite.click()
  await visit.getByRole('button', { name: 'Give some space' }).click()
  await visit.getByText(/carry on with their visit/).waitFor()
  assert.equal(await memories(), before)
  await visit.getByRole('button', { name: 'Back to the garden' }).click()
  await invite.click()
  await visit.getByRole('button', { name: 'Play together' }).click()
  await first.waitForFunction(() => {
    const pets = window.__virtualPetWorldScene.debugState().pets
    return pets.some(pet => pet.local && pet.action === 'play') && pets.some(pet => pet.remote && pet.action === 'play')
  }, null, { timeout: 5000 })
  assert.equal(await memories(), before + 1)
  await first.waitForFunction(() => {
    const pet = window.__virtualPetWorldScene.debugState().pets.find(candidate => candidate.local)
    return pet && pet.action !== 'play'
  }, null, { timeout: 8000 })
  await visit.getByRole('heading', { name: 'A moment to remember' }).waitFor()
  await first.setViewportSize({ width: 390, height: 660 })
  const panel = await selected.boundingBox()
  assert.ok(panel && panel.y + panel.height <= 660, 'The result panel should fit in a short viewport')
  await visit.getByRole('button', { name: 'View memories' }).click()
  await first.waitForURL('**/memories')
  await first.getByText('Shared play in Sunny Meadow', { exact: false }).first().waitFor({ timeout: 12000 })
  assert.equal(await memories(), before + 1)
  await first.getByText(/played together\. The activity is saved/).waitFor({ timeout: 12000 })
  console.log('PASS: both choices, paired play actions, resumed movement, compact result panel, and one memory reached from the result')
} finally {
  await browser.close()
}
