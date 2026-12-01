import { createRequire } from 'node:module'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium, firefox, webkit, devices } = require('playwright-core')
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const appUrl = process.env.DEVICE_ACCEPTANCE_URL || process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const evidencePath = process.env.DEVICE_EVIDENCE_PATH || ''
const outputDir = path.resolve(process.env.OUTPUT_DIR || path.join(root, 'outputs/device-acceptance'))
await mkdir(outputDir, { recursive: true })

if (evidencePath) {
  const evidence = JSON.parse(await readFile(path.resolve(evidencePath), 'utf8'))
  const devicesSeen = new Set((evidence.devices || []).map(item => item.browser))
  const required = ['iOS Safari', 'Android Chrome', 'Firefox', 'WebKit']
  const missing = required.filter(name => !devicesSeen.has(name))
  if (missing.length) throw new Error(`Real-device evidence is missing: ${missing.join(', ')}`)
  for (const item of evidence.devices) {
    const mobile = /iOS|Android/i.test(String(item.browser))
    const requiredChecks = mobile ? ['touch', 'orientation', 'backgroundResume', 'thermal', 'memory'] : ['orientation', 'backgroundResume', 'thermal', 'memory']
    for (const check of requiredChecks) {
      if (item.checks?.[check] !== true) throw new Error(`Real-device evidence for ${item.browser} did not pass ${check}.`)
    }
  }
  const report = { ok: true, mode: 'operator-evidence', evidencePath, devices: evidence.devices.length }
  await writeFile(path.join(outputDir, `operator-evidence-${Date.now()}.json`), `${JSON.stringify(report, null, 2)}\n`)
  console.log(JSON.stringify(report, null, 2))
  process.exit(0)
}

async function checkPage(browser, label, contextOptions) {
  const context = await browser.newContext(contextOptions)
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await page.goto(appUrl, { waitUntil: 'domcontentloaded' })
  const nameInput = page.getByLabel('Your meadow name')
  await nameInput.waitFor({ state: 'visible', timeout: 45_000 })
  await nameInput.fill(`${label} QA`)
  await page.getByRole('button', { name: /Enter the meadow/i }).click()
  await page.waitForFunction(() => !!window.__virtualPetWorldScene, null, { timeout: 45_000 })
  await page.waitForTimeout(1000)
  const initial = await page.evaluate(() => ({
    viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
    canvas: document.querySelector('[data-testid="world-canvas"]')?.getBoundingClientRect().toJSON(),
    jump: document.querySelector('[data-testid="world-mobile-movement"] button')?.getBoundingClientRect().toJSON(),
    webgl: Boolean(window.__virtualPetWorldScene?.renderer?.getContext?.()),
  }))
  if (!initial.webgl) throw new Error(`${label}: WebGL context was unavailable.`)
  if (!initial.canvas || initial.canvas.width < 250 || initial.canvas.height < 250) throw new Error(`${label}: world canvas did not fill a usable viewport.`)
  if (!initial.jump || initial.jump.width < 44 || initial.jump.height < 44) throw new Error(`${label}: touch target is below 44px.`)

  await page.setViewportSize({ width: initial.viewport.height, height: initial.viewport.width })
  await page.waitForTimeout(500)
  const rotated = await page.evaluate(() => ({ width: innerWidth, height: innerHeight, canvas: document.querySelector('[data-testid="world-canvas"]')?.getBoundingClientRect().toJSON() }))
  if (!rotated.canvas || rotated.canvas.width < 250 || rotated.canvas.height < 250) throw new Error(`${label}: landscape rotation broke the canvas.`)

  await page.locator('button[aria-label="Open map"]:visible, button[title="Open map (M)"]:visible').first().click()
  await page.getByRole('dialog', { name: 'Virtual Pet world map' }).waitFor({ state: 'visible' })
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await page.getByRole('button', { name: 'Reset map zoom' }).click()
  const filters = await page.getByRole('group', { name: 'Map layer filters' }).getByRole('button').count()
  if (filters !== 3) throw new Error(`${label}: map filters are incomplete.`)
  await page.keyboard.press('Escape')

  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await page.waitForTimeout(500)
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await page.waitForTimeout(750)
  const resumed = await page.evaluate(() => window.__virtualPetWorldScene?.debugState?.()?.fps ?? 0)
  if (resumed <= 0) throw new Error(`${label}: render loop did not resume after focus.`)
  if (errors.length) throw new Error(`${label} browser errors:\n${errors.join('\n')}`)
  await context.close()
  return { label, initial, rotated, filters, resumed, errors }
}

const results = []
const chromiumBrowser = await launchChromium(chromium)
try {
  results.push(await checkPage(chromiumBrowser, 'iPhone emulation', { ...devices['iPhone 15'], isMobile: true, hasTouch: true }))
  results.push(await checkPage(chromiumBrowser, 'Android emulation', { ...devices['Pixel 7'], isMobile: true, hasTouch: true }))
} finally {
  await chromiumBrowser.close()
}

for (const [engine, browserType, executableEnv] of [
  ['Firefox', firefox, 'FIREFOX_EXECUTABLE_PATH'],
  ['WebKit', webkit, 'WEBKIT_EXECUTABLE_PATH'],
]) {
  const executablePath = process.env[executableEnv]
  if (!executablePath) continue
  const browser = await browserType.launch({ headless: true, executablePath })
  try {
    results.push(await checkPage(browser, `${engine} desktop`, { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 }))
  } finally {
    await browser.close()
  }
}

const report = {
  ok: true,
  mode: 'emulation-and-installed-engines',
  appUrl,
  generatedAt: new Date().toISOString(),
  results,
  realDeviceEvidenceRequired: ['iOS Safari', 'Android Chrome', 'Firefox', 'WebKit'],
  note: 'Chromium device emulation is automated. Set DEVICE_EVIDENCE_PATH to verified operator evidence for real devices before claiming real-device coverage.',
}
const reportPath = path.join(outputDir, `device-acceptance-${Date.now()}.json`)
await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`)
console.log(JSON.stringify({ ...report, reportPath }, null, 2))
