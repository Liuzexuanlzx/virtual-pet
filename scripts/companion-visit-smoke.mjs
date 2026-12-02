import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const browser = await launchChromium(chromium)
const worldUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const base = new URL('/', worldUrl).href

async function enter() {
  const page = await browser.newPage({ viewport: { width: 1024, height: 720 } })
  await page.addInitScript(() => {
    const key = 'virtual-pet-v1'
    const state = JSON.parse(localStorage.getItem(key) || '{}')
    localStorage.setItem(key, JSON.stringify({ ...state, renderQuality: 'performance' }))
  })
  await page.goto(base, { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: /Feed Momo/i }).last().click()
  await page.getByRole('button', { name: /Fresh fish/i }).click()
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}').fullness >= 80)
  await page.goto(worldUrl, { waitUntil: 'domcontentloaded' })
  await page.getByLabel('Your meadow name').fill('Visit Tester')
  await page.getByRole('button', { name: /Enter the meadow/i }).click()
  await page.waitForFunction(() => !!window.__virtualPetWorldScene, null, { timeout: 35000 })
  await page.waitForFunction(() => document.querySelector('[data-testid="world-transport"]')?.textContent === 'websocket')
  await page.getByTitle('Open map (M)').click()
  await page.getByRole('button', { name: 'Set destination to Fetch field' }).click()
  await page.getByRole('button', { name: 'Demo travel' }).click()
  return page
}

const socketUrl = process.env.WORLD_WS_URL || 'ws://127.0.0.1:8787/world'
const partnerId = 'companion-visit-partner'
const activities = []
let partner
let heartbeat

try {
  const first = await enter()
  const position = await first.evaluate(() => window.__virtualPetWorldScene.debugState().players.find(player => player.local).position)
  const playerPosition = { ...position, x: position.x + 2 }
  const petPosition = { ...position, x: position.x + 1.5, z: position.z + 1 }
  partner = new WebSocket(socketUrl)
  await once(partner, 'open', { signal: AbortSignal.timeout(5000) })
  partner.on('message', raw => {
    const packet = JSON.parse(raw.toString())
    if (packet.type === 'interaction' && packet.interaction.targetId === `pet-${partnerId}`) {
      activities.push(packet.interaction.activity)
    }
  })
  function sendPartnerPresence() {
    partner.send(JSON.stringify({
      type: 'presence',
      presence: {
        sessionId: partnerId,
        player: { id: partnerId, name: 'Visit Partner', color: '#315f56', position: playerPosition, rotation: 0, zoneId: 'play', action: 'idle' },
        pet: {
          id: `pet-${partnerId}`, ownerId: partnerId, ownerName: 'Visit Partner',
          custom: { name: 'Momo', species: 'Chubby', color: '#e8e4de', accessory: 'Bow', accessoryPos: { x: 0.7, y: 0.9 }, size: 0.86, pronouns: 'they / them', traits: [50, 50, 50, 50], parts: {} },
          position: petPosition, rotation: 0, zoneId: 'play', mood: 'happy', action: 'idle', allowPetting: true,
        },
        weather: 'day',
        sentAt: Date.now(),
      },
    }))
  }
  sendPartnerPresence()
  heartbeat = setInterval(sendPartnerPresence, 750)
  await first.waitForFunction(() => window.__virtualPetWorldScene?.debugState().pets.some(pet => pet.remote))
  await first.getByRole('button', { name: /Nearby/ }).first().click()
  await first.locator('aside').filter({ hasText: 'Nearby souls' }).getByRole('button').filter({ hasText: 'Momo' }).first().click()
  const selected = first.locator('aside').filter({ hasText: 'Nearby companion' })
  const visit = selected.getByRole('region', { name: 'Companion visit' })
  const invite = visit.getByRole('button', { name: 'Invite Momo', exact: true })
  const progress = () => first.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}')
    return {
      friendship: state.bonds?.['Visit Partner'] ?? 0,
      memories: (state.memories || []).filter(entry => ['Play ball', 'Sing together'].includes(entry.activity)),
    }
  })
  const before = await progress()
  assert.equal(await selected.getByRole('button', { name: 'Play', exact: true }).count(), 0)
  await invite.click()
  await visit.getByRole('button', { name: 'Give some space' }).click()
  await visit.getByText(/carry on with their visit/).waitFor()
  assert.deepEqual(await progress(), before)
  await visit.getByRole('button', { name: 'Back to the garden' }).click()
  await invite.click()
  await visit.getByRole('button', { name: 'Offer a treat' }).click()
  await visit.getByText('Friendship · 5/100').waitFor()
  const afterTreat = { ...before, friendship: 5 }
  assert.deepEqual(await progress(), afterTreat)
  await visit.getByRole('button', { name: 'Invite again' }).click()
  await visit.getByRole('button', { name: 'Sing together' }).click()
  await first.waitForFunction(() => {
    const pets = window.__virtualPetWorldScene.debugState().pets
    return pets.some(pet => pet.local && pet.action === 'dance') && pets.some(pet => pet.remote && pet.action === 'dance')
  }, null, { timeout: 5000 })
  await visit.getByRole('button', { name: 'Cancel activity' }).click()
  await visit.getByText(/This activity was not saved/).waitFor()
  assert.deepEqual(await progress(), afterTreat)
  await visit.getByRole('button', { name: 'Back to the garden' }).click()
  await invite.click()
  assert.equal(await visit.getByRole('button', { name: 'Offer a treat' }).count(), 0)
  await visit.getByRole('button', { name: 'Play ball' }).click()
  await first.waitForFunction(() => {
    const pets = window.__virtualPetWorldScene.debugState().pets
    return pets.some(pet => pet.local && pet.action === 'play') && pets.some(pet => pet.remote && pet.action === 'play')
  }, null, { timeout: 5000 })
  assert.deepEqual(await progress(), afterTreat)
  await visit.getByRole('button', { name: 'Finish activity' }).click()
  await visit.getByRole('heading', { name: 'A moment to remember' }).waitFor()
  await visit.getByText('Friendship · 15/100').waitFor()
  assert.equal((await progress()).memories.length, before.memories.length + 1)
  const note = 'Both companions chased the ball.'
  await visit.getByRole('button', { name: 'Write in diary' }).click()
  await visit.getByLabel('Your diary note').fill(note)
  await visit.getByRole('button', { name: 'Save diary entry' }).click()
  await first.setViewportSize({ width: 390, height: 660 })
  const panel = await selected.boundingBox()
  assert.ok(panel && panel.y + panel.height <= 660, 'The result panel should fit in a short viewport')
  await visit.getByRole('button', { name: 'View memories' }).click()
  await first.waitForURL('**/memories')
  await first.getByText(note, { exact: false }).first().waitFor({ timeout: 12000 })
  const after = await progress()
  assert.equal(after.friendship, 15)
  assert.equal(after.memories.length, before.memories.length + 1)
  assert.equal(after.memories.at(-1).activity, 'Play ball')
  assert.deepEqual(activities, ['Sing together', 'Play ball'])
  console.log('PASS: first-visit choices, paired activity actions, cancellation, friendship, and diary')
} finally {
  clearInterval(heartbeat)
  partner?.close()
  await browser.close()
}
