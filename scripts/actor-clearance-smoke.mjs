import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const baseUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const browser = await launchChromium(chromium)

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })
  await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }))
  const errors = []
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(baseUrl, { waitUntil: 'networkidle' })
  await page.getByLabel('Your meadow name').fill('Actor Clearance QA')
  await page.getByRole('button', { name: /Enter the meadow/i }).click({ noWaitAfter: true })
  await page.waitForFunction(
    () => window.__virtualPetWorldScene?.debugState().externalProps.status === 'loaded',
    null,
    { timeout: 60000 },
  )
  const result = await page.evaluate(async () => {
    const scene = window.__virtualPetWorldScene
    scene.debugResetMotionCollisionAudit()
    await new Promise(resolve => setTimeout(resolve, 10000))
    const state = scene.debugState()
    const audit = scene.debugCollisionAudit()
    return {
      players: state.players.filter(player => player.visible).length,
      pets: state.pets.filter(pet => pet.visible).length,
      playerRadius: state.players.find(player => player.local)?.collisionRadius ?? 0,
      petRadius: state.pets.find(pet => pet.local)?.collisionRadius ?? 0,
      staticPenetrations: audit.staticPenetrations.length,
      dynamicPenetrations: audit.dynamicPenetrations.length,
      waypointPenetrations: audit.waypointPenetrations.length,
      boundsPenetrations: audit.boundsPenetrations.length,
      motion: audit.motion,
    }
  })
  if (result.playerRadius < 0.46 || result.petRadius < 0.66) {
    throw new Error(`Actor visual footprints are too small: ${JSON.stringify(result)}`)
  }
  if (result.staticPenetrations || result.dynamicPenetrations || result.waypointPenetrations || result.boundsPenetrations) {
    throw new Error(`Actor clearance audit found a penetration: ${JSON.stringify(result)}`)
  }
  if (!result.motion || result.motion.samples < 100 || result.motion.movingSamples < 40 || result.motion.penetrations.length) {
    throw new Error(`Continuous movement coverage failed: ${JSON.stringify(result.motion)}`)
  }
  if ((result.motion.minStaticClearance !== null && result.motion.minStaticClearance < -0.005) ||
    (result.motion.minDynamicClearance !== null && result.motion.minDynamicClearance < -0.005)) {
    throw new Error(`Continuous movement clearance failed: ${JSON.stringify(result.motion)}`)
  }
  if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)
  console.log(JSON.stringify({ ok: true, ...result }, null, 2))
} finally {
  await browser.close()
}
