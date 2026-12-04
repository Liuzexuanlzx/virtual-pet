import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const baseUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const browser = await launchChromium(chromium)
const results = []
for (const mode of ['auto', 'detail', 'performance']) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  await context.addInitScript(quality => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false })
    localStorage.setItem('virtual-pet-v1', JSON.stringify({ version: 4, renderQuality: quality }))
  }, mode)
  const page = await context.newPage()
  const errors = []
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(baseUrl, { waitUntil: 'networkidle' })
  await page.getByLabel('Your meadow name').fill(`Quality ${mode}`)
  await page.getByRole('button', { name: /Enter the meadow/i }).click()
  await page.waitForFunction(() => !!window.__virtualPetWorldScene?.debugState().players.find(player => player.local)?.animated, null, { timeout: 30000 })
  await page.waitForTimeout(4500)
  const state = await page.evaluate(() => window.__virtualPetWorldScene.debugState())
  if (errors.length) throw new Error(`${mode} browser errors: ${errors.join('\n')}`)
  if (state.qualityMode !== mode) throw new Error(`${mode} mode was not applied: ${state.qualityMode}`)
  if (mode === 'performance') {
    if (state.environment.shadowMapSize > 512 || state.renderPixelRatio > 0.82 || state.postProcessing.bloom || state.postProcessing.sharpen) {
      throw new Error(`Performance mode exceeded its budget: ${JSON.stringify(state)}`)
    }
  }
  if (mode === 'detail' && (state.environment.shadowMapSize !== 1024 || state.resolutionScale < 0.72)) {
    throw new Error(`Detail mode did not preserve its minimum budget: ${JSON.stringify(state)}`)
  }
  if (mode === 'auto' && !state.postProcessing.qualityReduced && (!state.postProcessing.bloom || !state.postProcessing.sharpen)) {
    throw new Error(`Auto mode lost cinematic post-processing: ${JSON.stringify(state.postProcessing)}`)
  }
  results.push({ mode, qualityCeiling: state.qualityCeiling, resolutionScale: state.resolutionScale, renderPixelRatio: state.renderPixelRatio, shadowMapSize: state.environment.shadowMapSize, postProcessing: state.postProcessing })
  await context.close()
}
console.log(JSON.stringify({ ok: true, results }, null, 2))
await browser.close()
