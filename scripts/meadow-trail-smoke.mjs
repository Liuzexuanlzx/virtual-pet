import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const appUrl = process.env.APP_URL || 'http://127.0.0.1:3000'
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--ignore-gpu-blocklist', '--enable-webgl'],
})
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
const page = await context.newPage()
const errors = []
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
page.on('pageerror', error => errors.push(error.message))

async function enterWorld(name) {
  const input = page.getByLabel('Your meadow name')
  await input.waitFor({ state: 'visible', timeout: 30000 })
  await input.fill(name)
  await page.getByRole('button', { name: /Enter the meadow/i }).click()
  await page.waitForFunction(() => !!window.__virtualPetWorldScene, null, { timeout: 30000 })
  await page.getByTestId('meadow-trail').waitFor({ state: 'visible', timeout: 10000 })
}

async function travelViaMap(landmark, alreadySelected = false) {
  await page.getByTitle('Open map (M)').click()
  const dialog = page.getByRole('dialog', { name: 'Virtual Pet world map' })
  await dialog.waitFor({ state: 'visible' })
  if (!alreadySelected) {
    await dialog.locator('aside').getByRole('button', { name: new RegExp(landmark, 'i') }).first().click()
  }
  const travel = page.getByRole('button', { name: 'Demo travel' })
  await travel.waitFor({ state: 'visible' })
  await travel.click()
  await dialog.waitFor({ state: 'hidden' })
}

async function waitForStep(step) {
  await page.waitForFunction(expected => {
    const card = document.querySelector('[data-testid="meadow-trail"]')
    const trail = JSON.parse(localStorage.getItem('virtual-pet-meadow-trail-v1') || 'null')
    return card?.getAttribute('data-step') === String(expected) && trail?.step === expected
  }, step, { timeout: 15000 })
}

try {
  await page.goto(`${appUrl}/world`, { waitUntil: 'networkidle' })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })
  await enterWorld('Trail Guest')

  const card = page.getByTestId('meadow-trail')
  if ((await card.getAttribute('data-step')) !== '0' || !(await card.innerText()).includes('Visit Wildflower Rise')) {
    throw new Error(`Meadow Trail did not start at Wildflower Rise: ${await card.innerText()}`)
  }
  await page.getByTestId('meadow-trail-waypoint').click()

  await travelViaMap('Wildflower Rise', true)
  await waitForStep(1)

  await travelViaMap('Great Oak')
  const seatSetup = await page.evaluate(() => {
    const scene = window.__virtualPetWorldScene
    const player = scene?.players.get(scene.localPlayerId)
    if (!scene || !player) return null
    const seat = [...scene.environment.seats]
      .sort((a, b) => Math.hypot(a.position.x - 20, a.position.z - 19) - Math.hypot(b.position.x - 20, b.position.z - 19))[0]
    if (!seat) return null
    player.group.position.set(seat.position.x, 0, seat.position.z + 1.1)
    player.target.copy(player.group.position)
    return seat.id
  })
  if (!seatSetup) throw new Error('Could not find a Great Oak seat in the live scene.')
  const sitButton = page.getByRole('button', { name: /Sit on/i })
  await sitButton.waitFor({ state: 'visible', timeout: 5000 })
  const sat = await page.evaluate(seatId => {
    const scene = window.__virtualPetWorldScene
    const player = scene.players.get(scene.localPlayerId)
    const seat = scene.environment.seats.find(candidate => candidate.id === seatId)
    if (!player || !seat) return false
    player.group.position.set(seat.position.x, 0, seat.position.z)
    player.target.copy(player.group.position)
    return scene.toggleNearestSeat()
  }, seatSetup)
  if (!sat) throw new Error('The live scene rejected the Great Oak seat interaction.')
  try {
    await waitForStep(2)
  } catch (error) {
    const diagnostics = await page.evaluate(() => {
      const scene = window.__virtualPetWorldScene
      const state = scene.debugState()
      return {
        zone: state.zoneId,
        seat: state.seats.seated,
        cardStep: document.querySelector('[data-testid="meadow-trail"]')?.getAttribute('data-step'),
        trail: JSON.parse(localStorage.getItem('virtual-pet-meadow-trail-v1') || 'null'),
      }
    })
    throw new Error(`Seat did not advance Meadow Trail: ${JSON.stringify(diagnostics)}`, { cause: error })
  }
  await page.getByRole('button', { name: /Stand up/i }).dispatchEvent('click')

  await travelViaMap('World map board')
  await page.evaluate(() => {
    const scene = window.__virtualPetWorldScene
    const player = scene?.players.get(scene.localPlayerId)
    if (!player) return
    player.seatedSeat = null
    player.group.position.set(1.2, 0, 7.2)
    player.target.copy(player.group.position)
  })
  try {
    await waitForStep(3)
  } catch (error) {
    const diagnostics = await page.evaluate(() => {
      const scene = window.__virtualPetWorldScene
      const local = scene.debugState().players.find(player => player.local)
      return {
        local,
        cardStep: document.querySelector('[data-testid="meadow-trail"]')?.getAttribute('data-step'),
        trail: JSON.parse(localStorage.getItem('virtual-pet-meadow-trail-v1') || 'null'),
      }
    })
    throw new Error(`Map-board return did not complete Meadow Trail: ${JSON.stringify(diagnostics)}`, { cause: error })
  }
  await page.getByTestId('meadow-trail-memory').waitFor({ state: 'visible' })
  await page.waitForFunction(() => {
    const trail = JSON.parse(localStorage.getItem('virtual-pet-meadow-trail-v1') || 'null')
    const saved = JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}')
    return saved.memories?.some(memory => memory.id === trail?.rewardMemoryId)
  }, null, { timeout: 5000 })

  const completed = await page.evaluate(() => {
    const trail = JSON.parse(localStorage.getItem('virtual-pet-meadow-trail-v1') || 'null')
    const saved = JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}')
    return {
      trail,
      memory: saved.memories?.find(memory => memory.id === trail?.rewardMemoryId) ?? null,
    }
  })
  if (completed.trail?.step !== 3 || completed.trail?.completedAt === null || !completed.trail?.rewardMemoryId) {
    throw new Error(`Meadow Trail completion was not persisted: ${JSON.stringify(completed)}`)
  }
  if (completed.memory?.activity !== 'Meadow Trail completed' || !completed.memory?.note?.includes('Great Oak')) {
    throw new Error(`Meadow Trail reward memory is missing: ${JSON.stringify(completed)}`)
  }

  await page.reload({ waitUntil: 'networkidle' })
  await enterWorld('Trail Guest')
  await card.waitFor({ state: 'visible' })
  if ((await card.getAttribute('data-step')) !== '3') throw new Error('Completed Meadow Trail did not survive reload.')
  await page.getByTestId('meadow-trail-memory').click()
  await page.getByText('The meadow, remembered.').waitFor({ state: 'visible', timeout: 5000 })

  await page.goto(`${appUrl}/world`, { waitUntil: 'networkidle' })
  await enterWorld('Trail Guest')
  await page.getByTestId('meadow-trail-restart').click()
  await page.waitForFunction(() => {
    const trail = JSON.parse(localStorage.getItem('virtual-pet-meadow-trail-v1') || 'null')
    return trail?.step === 0 && trail?.run === 2
  }, null, { timeout: 5000 })
  const restarted = await page.evaluate(() => {
    const trail = JSON.parse(localStorage.getItem('virtual-pet-meadow-trail-v1') || 'null')
    const saved = JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}')
    return { trail, memoryRetained: saved.memories?.some(memory => memory.activity === 'Meadow Trail completed') === true }
  })
  if (!restarted.memoryRetained) throw new Error('Restarting Meadow Trail removed its completed memory.')
  if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)

  console.log(JSON.stringify({
    ok: true,
    stepsCompleted: 3,
    completedStep: completed.trail.step,
    rewardMemoryId: completed.trail.rewardMemoryId,
    memoryVisibleAfterReload: true,
    restartStep: restarted.trail.step,
    restartRun: restarted.trail.run,
    memoryRetainedAfterRestart: true,
  }, null, 2))
} finally {
  await browser.close()
}
