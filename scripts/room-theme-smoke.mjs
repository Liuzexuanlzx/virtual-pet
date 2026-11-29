import { createRequire } from 'node:module'
import { launchChromium, pythonPath, tempPath } from './browser-runtime.mjs'
import { copyFile, mkdir } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import path from 'node:path'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const appUrl = process.env.APP_URL || 'http://127.0.0.1:3000'
const timeoutScale = process.env.CI === 'true' ? 3 : 1
const testTimeout = milliseconds => Math.round(milliseconds * timeoutScale)
const outputDir = process.env.OUTPUT_DIR || tempPath('virtual-pet-home-theme-check')
const referenceDir = path.resolve('docs/home-qa/reference')
const updateReferences = process.env.UPDATE_HOME_REFS === '1'
await mkdir(outputDir, { recursive: true })
await mkdir(referenceDir, { recursive: true })

const browser = await launchChromium(chromium)
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 })
const errors = []
page.on('console', message => {
  if (message.type() === 'error' && !message.text().includes('Failed to load resource')) errors.push(message.text())
})
page.on('pageerror', error => errors.push(error.message))

try {
  await page.addInitScript(() => {
    if (localStorage.getItem('virtual-pet-v1')) return
    localStorage.setItem('virtual-pet-v1', JSON.stringify({
      version: 4,
      roomTheme: 'studio',
      roomWallColor: '#e4eef6',
      roomFloorTone: 2,
      motion: true,
    }))
  })
  await page.goto(appUrl, { waitUntil: 'networkidle' })
  await page.getByTestId('room-canvas').waitFor({ state: 'visible', timeout: testTimeout(20000) })
  await page.waitForFunction(() => !!window.__virtualPetRoomScene, null, { timeout: testTimeout(20000) })
  await page.waitForTimeout(900)

  const initial = await page.evaluate(() => ({
    scene: window.__virtualPetRoomScene.debugState(),
    fallbackDisplay: getComputedStyle(document.querySelector('[data-testid="room-canvas"] [hidden]')).display,
    theme: document.querySelector('[data-testid="room-canvas"]')?.getAttribute('data-room-theme'),
  }))
  if (initial.scene.theme !== 'studio' || initial.theme !== 'studio') throw new Error(`Studio theme was not applied: ${JSON.stringify(initial)}`)
  if (initial.fallbackDisplay !== 'none') throw new Error(`Room fallback is visible: ${initial.fallbackDisplay}`)
  if (initial.scene.meshes < 40 || initial.scene.lights < 2) throw new Error(`Studio room detail budget is too low: ${JSON.stringify(initial.scene)}`)

  await page.getByTestId('room-style-panel').locator('summary').click()
  await page.getByRole('button', { name: 'Wall finish 3' }).click()
  await page.getByRole('button', { name: 'Floor tone 5' }).click()
  await page.getByRole('button', { name: 'Cozy cottage' }).click()
  await page.getByRole('button', { name: 'Desktop studio' }).click()
  await page.waitForFunction(() => window.__virtualPetRoomScene?.debugState().theme === 'studio')
  await page.waitForTimeout(700)

  const canvas = page.getByTestId('room-canvas')
  await canvas.screenshot({ path: path.join(outputDir, 'studio-room.jpg'), type: 'jpeg', quality: 92, animations: 'disabled' })
  if (updateReferences) {
    await copyFile(path.join(outputDir, 'studio-room.jpg'), path.join(referenceDir, 'studio-room.jpg'))
  } else if (process.env.CI !== 'true') {
    const comparison = spawnSync(pythonPath(), ['scripts/compare-character-images.py', outputDir, referenceDir], { encoding: 'utf8' })
    if (comparison.status !== 0) throw new Error(`Home studio visual regression failed:\n${comparison.stdout}${comparison.stderr}`)
    process.stdout.write(comparison.stdout)
  }

  const box = await canvas.boundingBox()
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    for (let i = 0; i < 20; i++) await page.mouse.wheel(0, 120)
    await page.waitForTimeout(250)
    const zoomedOut = await page.evaluate(() => window.__virtualPetRoomScene.debugState().cameraDistance)
    for (let i = 0; i < 30; i++) await page.mouse.wheel(0, -120)
    await page.waitForTimeout(250)
    const zoomedIn = await page.evaluate(() => window.__virtualPetRoomScene.debugState().cameraDistance)
    if (zoomedOut > 7.21 || zoomedIn < 4.79) throw new Error(`Room camera zoom escaped its bounds: ${zoomedOut} / ${zoomedIn}`)
  }

  await page.reload({ waitUntil: 'networkidle' })
  await page.getByTestId('room-canvas').waitFor({ state: 'visible', timeout: testTimeout(20000) })
  const persisted = await page.evaluate(() => ({
    theme: window.__virtualPetRoomScene.debugState().theme,
    wallColor: window.__virtualPetRoomScene.debugState().wallColor,
    floorTone: window.__virtualPetRoomScene.debugState().floorTone,
    saved: JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}'),
  }))
  if (persisted.theme !== 'studio' || persisted.wallColor !== '#f7eaee' || persisted.floorTone !== 4) {
    throw new Error(`Studio persistence failed: ${JSON.stringify(persisted)}`)
  }
  if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)

  console.log(JSON.stringify({
    ok: true,
    outputDir,
    referenceDir,
    theme: persisted.theme,
    wallColor: persisted.wallColor,
    floorTone: persisted.floorTone,
    meshes: initial.scene.meshes,
    lights: initial.scene.lights,
    updatedReferences: updateReferences,
  }, null, 2))
} finally {
  await browser.close()
}
