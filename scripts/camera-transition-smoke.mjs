import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const baseUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const browser = await launchChromium(chromium)

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 })
  await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }))
  await page.goto(baseUrl, { waitUntil: 'networkidle' })
  await page.getByLabel('Your meadow name').fill('Camera Transition QA')
  await page.getByRole('button', { name: /Enter the meadow/i }).click({ noWaitAfter: true })
  await page.waitForFunction(
    () => window.__virtualPetWorldScene?.debugState().externalProps.status === 'loaded',
    null,
    { timeout: 45000 },
  )
  await page.waitForTimeout(800)

  const result = await page.evaluate(async () => {
    const scene = window.__virtualPetWorldScene
    const sampleFrames = async frames => {
      const values = []
      let previous = performance.now()
      for (let index = 0; index < frames; index++) {
        await new Promise(resolve => requestAnimationFrame(resolve))
        const now = performance.now()
        values.push(now - previous)
        previous = now
      }
      values.sort((a, b) => a - b)
      return {
        mean: values.reduce((sum, value) => sum + value, 0) / values.length,
        p95: values[Math.floor(values.length * 0.95)],
        max: values.at(-1),
      }
    }

    await sampleFrames(20)
    const ambientTrees = scene.ambientTreeBillboards
    const treeViewsBefore = ambientTrees?.geometry.getAttribute('instanceView')
      ? Float32Array.from(ambientTrees.geometry.getAttribute('instanceView').array)
      : null
    const thirdStarted = performance.now()
    scene.setViewMode('third')
    await new Promise(resolve => requestAnimationFrame(resolve))
    const thirdSwitchMs = performance.now() - thirdStarted
    const thirdFrames = await sampleFrames(30)
    const firstStarted = performance.now()
    scene.setViewMode('first')
    await new Promise(resolve => requestAnimationFrame(resolve))
    const firstSwitchMs = performance.now() - firstStarted
    const firstFrames = await sampleFrames(30)
    const quarterTurnFrames = []
    for (let turn = 0; turn < 4; turn++) {
      const turnStarted = performance.now()
      scene.cameraYaw += Math.PI / 2
      await new Promise(resolve => requestAnimationFrame(resolve))
      quarterTurnFrames.push(performance.now() - turnStarted)
    }
    const rotationFrames = await sampleFrames(30)
    const repeatedSwitchFrames = []
    for (let index = 0; index < 8; index++) {
      const mode = index % 2 === 0 ? 'third' : 'first'
      const started = performance.now()
      scene.setViewMode(mode)
      await new Promise(resolve => requestAnimationFrame(resolve))
      repeatedSwitchFrames.push(performance.now() - started)
      await new Promise(resolve => requestAnimationFrame(resolve))
    }
    const state = scene.debugState()
    const treeViewsAfter = ambientTrees?.geometry.getAttribute('instanceView')
      ? Float32Array.from(ambientTrees.geometry.getAttribute('instanceView').array)
      : null
    const maxArrayDrift = (left, right) => left && right
      ? left.reduce((max, value, index) => Math.max(max, Math.abs(value - right[index])), 0)
      : 0
    return {
      thirdSwitchMs,
      firstSwitchMs,
      quarterTurnFrames,
      thirdFrames,
      firstFrames,
      rotationFrames,
      repeatedSwitchFrames,
      treeViewDrift: maxArrayDrift(treeViewsBefore, treeViewsAfter),
      warmup: state.sceneWarmup,
    }
  })

  const budgetMs = process.env.CI === 'true' ? 180 : 80
  if (result.thirdSwitchMs > budgetMs || result.firstSwitchMs > budgetMs) {
    throw new Error(`Camera transition exceeded ${budgetMs}ms: ${JSON.stringify(result)}`)
  }
  if (Math.max(...result.quarterTurnFrames) > budgetMs) {
    throw new Error(`Quarter-turn exceeded ${budgetMs}ms: ${JSON.stringify(result)}`)
  }
  if (Math.max(...result.repeatedSwitchFrames) > budgetMs) {
    throw new Error(`Repeated view switch exceeded ${budgetMs}ms: ${JSON.stringify(result)}`)
  }
  const frameP95BudgetMs = process.env.CI === 'true' ? 180 : 70
  if (result.thirdFrames.p95 > frameP95BudgetMs || result.firstFrames.p95 > frameP95BudgetMs ||
    result.rotationFrames.p95 > frameP95BudgetMs) {
    throw new Error(`Camera transition frame p95 exceeded ${frameP95BudgetMs}ms: ${JSON.stringify(result)}`)
  }
  if (!result.warmup?.allZoneChunksVisible || result.warmup.passes < 2) {
    throw new Error(`Scene warmup was incomplete: ${JSON.stringify(result.warmup)}`)
  }
  if (result.treeViewDrift > 0.00001) {
    throw new Error(`Ambient trees changed atlas view during camera movement: ${JSON.stringify(result)}`)
  }
  console.log(JSON.stringify({ ok: true, budgetMs, ...result }, null, 2))
} finally {
  await browser.close()
}
