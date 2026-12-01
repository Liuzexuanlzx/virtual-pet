import { createRequire } from 'node:module'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const worldUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const minutes = Math.max(0.1, Number(process.env.SOAK_MINUTES || 30))
const durationMs = minutes * 60_000
const sampleEveryMs = Math.max(5_000, Number(process.env.SOAK_SAMPLE_SECONDS || 30) * 1000)
const reconnectEveryMs = Math.max(30_000, Number(process.env.SOAK_RECONNECT_SECONDS || 180) * 1000)
const outputDir = path.resolve(process.env.OUTPUT_DIR || path.join(root, 'outputs/soak'))
await mkdir(outputDir, { recursive: true })

const browser = await launchChromium(chromium)
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })
await context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }))
const page = await context.newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })

await page.goto(worldUrl, { waitUntil: 'domcontentloaded' })
await page.getByLabel('Your meadow name').fill('Soak QA')
await page.getByRole('button', { name: /Enter the meadow/i }).click()
await page.waitForFunction(() => !!window.__virtualPetWorldScene, null, { timeout: 45_000 })
await page.waitForTimeout(4000)

const startedAt = Date.now()
const samples = []
let lastReconnectAt = Date.now()
let reconnects = 0
let transportRecovered = true

async function sample() {
  const value = await page.evaluate(() => {
    const state = window.__virtualPetWorldScene?.debugState?.()
    const memory = performance.memory ? {
      used: performance.memory.usedJSHeapSize,
      total: performance.memory.totalJSHeapSize,
      limit: performance.memory.jsHeapSizeLimit,
    } : null
    const transport = document.querySelector('[data-testid="world-transport"]')?.textContent || ''
    return { fps: state?.fps ?? 0, frameMs: state?.frameTimeMs ?? 0, memory, transport, players: state?.players?.length ?? 0, pets: state?.pets?.length ?? 0 }
  })
  samples.push({ elapsedSeconds: Math.round((Date.now() - startedAt) / 1000), ...value })
}

await sample()
await page.keyboard.down('KeyW')
await page.waitForTimeout(250)
await page.keyboard.up('KeyW')
while (Date.now() - startedAt < durationMs) {
  const remaining = durationMs - (Date.now() - startedAt)
  await page.waitForTimeout(Math.min(sampleEveryMs, remaining))
  if (Date.now() - startedAt >= durationMs) break
  if (Date.now() - lastReconnectAt >= reconnectEveryMs && durationMs > 60_000) {
    lastReconnectAt = Date.now()
    await context.setOffline(true)
    await page.waitForTimeout(2500)
    await context.setOffline(false)
    try {
      await page.waitForFunction(() => document.querySelector('[data-testid="world-transport"]')?.textContent?.includes('websocket'), null, { timeout: 20_000 })
      reconnects += 1
    } catch {
      transportRecovered = false
    }
  }
  await page.keyboard.press('KeyW')
  await sample()
}

const baseline = samples[0]
const last = samples[samples.length - 1]
const heapGrowth = baseline.memory && last.memory ? last.memory.used - baseline.memory.used : null
const heapGrowthRatio = baseline.memory && last.memory && baseline.memory.used > 0 ? heapGrowth / baseline.memory.used : null
const fpsFloor = Math.min(...samples.slice(1).map(item => item.fps))
const fpsDropRatio = baseline.fps > 0 ? Math.max(0, 1 - fpsFloor / baseline.fps) : 0
const report = {
  ok: errors.length === 0 && transportRecovered && fpsDropRatio <= 0.6 && (heapGrowth === null || heapGrowth < 160 * 1024 * 1024),
  requestedMinutes: minutes,
  elapsedSeconds: Math.round((Date.now() - startedAt) / 1000),
  reconnects,
  transportRecovered,
  fps: { baseline: baseline.fps, floor: fpsFloor, final: last.fps, dropRatio: fpsDropRatio },
  heap: baseline.memory ? { baseline: baseline.memory.used, final: last.memory.used, growth: heapGrowth, growthRatio: heapGrowthRatio } : null,
  samples,
  errors,
  generatedAt: new Date().toISOString(),
}
const reportPath = path.join(outputDir, `soak-${Date.now()}.json`)
await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`)
await browser.close()
if (!report.ok) throw new Error(`Soak failed. See ${reportPath}`)
console.log(JSON.stringify({ ...report, reportPath, samples: samples.length }, null, 2))
