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
  await page.getByLabel('Your meadow name').fill('Tree Stability QA')
  await page.getByRole('button', { name: /Enter the meadow/i }).click({ noWaitAfter: true })
  await page.waitForFunction(
    () => window.__virtualPetWorldScene?.debugState().externalProps.status === 'loaded',
    null,
    { timeout: 60000 },
  )
  await page.waitForTimeout(1000)

  const result = await page.evaluate(async () => {
    const scene = window.__virtualPetWorldScene
    const ambient = scene.ambientTreeBillboards
    if (!ambient) return { ambientTrees: 0, ambientViewDrift: Infinity, heroImpostors: 0, heroViewDrift: Infinity }
    const ambientViewsBefore = Array.from(ambient.geometry.getAttribute('instanceView').array)
    const snapshotHeroViews = () => scene.externalLods
      .filter(lod => lod.mid && Number(lod.mid.userData.viewIndex) >= 0)
      .map(lod => Number(lod.mid.userData.viewIndex))
    const heroViewsBefore = snapshotHeroViews()
    for (let turn = 0; turn < 12; turn++) {
      scene.cameraYaw += Math.PI / 6
      await new Promise(resolve => requestAnimationFrame(resolve))
      await new Promise(resolve => setTimeout(resolve, 120))
    }
    const ambientViewsAfter = Array.from(ambient.geometry.getAttribute('instanceView').array)
    const heroViewsAfter = snapshotHeroViews()
    const maxDrift = (left, right) => left.length === right.length
      ? left.reduce((max, value, index) => Math.max(max, Math.abs(value - right[index])), 0)
      : Infinity
    return {
      ambientTrees: ambient.count,
      ambientViews: ambient.geometry.getAttribute('instanceView').count,
      ambientViewDrift: maxDrift(ambientViewsBefore, ambientViewsAfter),
      heroImpostors: heroViewsBefore.length,
      heroViewDrift: maxDrift(heroViewsBefore, heroViewsAfter),
    }
  })

  if (result.ambientTrees < 80 || result.ambientViews !== result.ambientTrees) {
    throw new Error(`Ambient tree atlas coverage failed: ${JSON.stringify(result)}`)
  }
  if (result.ambientViewDrift > 0.00001) {
    throw new Error(`Ambient tree atlas view changed during camera movement: ${JSON.stringify(result)}`)
  }
  if (result.heroImpostors < 1 || result.heroViewDrift > 0.00001) {
    throw new Error(`Hero tree atlas view changed during camera movement: ${JSON.stringify(result)}`)
  }
  if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)
  console.log(JSON.stringify({ ok: true, ...result }, null, 2))
} finally {
  await browser.close()
}
