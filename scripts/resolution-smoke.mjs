import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const baseUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--ignore-gpu-blocklist', '--enable-webgl'],
})
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })
await context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }))
const page = await context.newPage()
const errors = []
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
page.on('pageerror', error => errors.push(error.message))
await page.goto(baseUrl, { waitUntil: 'networkidle' })
await page.getByLabel('Your meadow name').fill('Resolution QA')
await page.getByRole('button', { name: /Enter the meadow/i }).click()
await page.waitForFunction(() => !!window.__virtualPetWorldScene?.debugState().players.find(player => player.local)?.animated, null, { timeout: 20000 })
await page.waitForTimeout(600)
const early = await page.evaluate(() => window.__virtualPetWorldScene.debugState())
await page.waitForTimeout(8000)
const settled = await page.evaluate(() => window.__virtualPetWorldScene.debugState())
if (early.qualityCeiling < 1 || early.qualityCeiling > 1.5) throw new Error(`High-DPI quality ceiling is outside the 1.0-1.5 performance contract: ${early.qualityCeiling}`)
if (settled.renderPixelRatio > settled.qualityCeiling + 0.001) throw new Error('Render ratio exceeds the configured ceiling')
if (settled.fps < 45 && settled.resolutionScale > 0.95) {
  throw new Error(`Low FPS did not trigger adaptive resolution: fps=${settled.fps}, scale=${settled.resolutionScale}`)
}
if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)
console.log(JSON.stringify({
  ok: true,
  early: {
    fps: early.fps,
    qualityCeiling: early.qualityCeiling,
    resolutionScale: early.resolutionScale,
    renderPixelRatio: early.renderPixelRatio,
    renderSize: early.renderSize,
  },
  settled: {
    fps: settled.fps,
    frameTimeMs: settled.frameTimeMs,
    qualityCeiling: settled.qualityCeiling,
    resolutionScale: settled.resolutionScale,
    renderPixelRatio: settled.renderPixelRatio,
    renderSize: settled.renderSize,
  },
}, null, 2))
await browser.close()
