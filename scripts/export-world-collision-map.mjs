import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outputPath = path.join(root, 'server/world-collision-map.json')
const port = Number(process.env.COLLISION_MAP_PORT || 3097)
const baseUrl = process.env.WORLD_URL || `http://127.0.0.1:${port}/world`
const shouldStartServer = !process.env.WORLD_URL
const nodeBinary = process.env.NODE_BINARY || (existsSync('/opt/homebrew/bin/node') ? '/opt/homebrew/bin/node' : process.execPath)
let devServer = null

async function waitForServer(url, timeoutMs = 45_000) {
  const startedAt = Date.now()
  while (Date.now() - startedAt < timeoutMs) {
    if (devServer?.exitCode !== null && devServer?.exitCode !== undefined) {
      throw new Error(`Development server exited before becoming ready (${devServer.exitCode}).`)
    }
    try {
      const response = await fetch(url)
      if (response.ok) return
    } catch {
      // Vite is still starting.
    }
    await new Promise(resolve => setTimeout(resolve, 350))
  }
  throw new Error(`Timed out waiting for ${url}`)
}

if (shouldStartServer) {
  devServer = spawn(nodeBinary, [
    path.join(root, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', String(port), '--strictPort',
  ], {
    cwd: root,
    env: { ...process.env, VITE_WORLD_SERVER_URL: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  devServer.stdout.on('data', chunk => {
    if (process.env.DEBUG) process.stdout.write(chunk)
  })
  devServer.stderr.on('data', chunk => {
    if (process.env.DEBUG) process.stderr.write(chunk)
  })
  await waitForServer(`http://127.0.0.1:${port}/`)
}

const browser = await launchChromium(chromium)
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 })
  await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }))
  await page.goto(baseUrl, { waitUntil: 'networkidle' })
  await page.getByLabel('Your meadow name').fill('Collision Map QA')
  await page.getByRole('button', { name: /Enter the meadow/i }).click()
  await page.waitForFunction(() => !!window.__virtualPetWorldScene, null, { timeout: 45_000 })
  await page.waitForTimeout(800)
  const manifest = await page.evaluate(() => window.__virtualPetWorldScene.debugCollisionMap())
  if (!manifest || !Array.isArray(manifest.colliders) || manifest.colliders.length < 100) {
    throw new Error(`Collision map is unexpectedly sparse: ${JSON.stringify(manifest?.colliders?.length)}`)
  }
  if (!Array.isArray(manifest.zones) || manifest.zones.length < 20) {
    throw new Error(`Collision map has too few zones: ${JSON.stringify(manifest?.zones?.length)}`)
  }
  if (!Array.isArray(manifest.surfaces) || manifest.surfaces.length < 6) {
    throw new Error(`Collision map is missing walkable surfaces: ${JSON.stringify(manifest?.surfaces?.length)}`)
  }
  const stable = {
    ...manifest,
    generatedAt: new Date().toISOString(),
  }
  await mkdir(path.dirname(outputPath), { recursive: true })
  await writeFile(outputPath, `${JSON.stringify(stable, null, 2)}\n`)
  console.log(JSON.stringify({
    ok: true,
    outputPath,
    colliders: stable.colliders.length,
    zones: stable.zones.length,
    surfaces: stable.surfaces.length,
    bounds: stable.bounds,
  }, null, 2))
} finally {
  await browser.close()
  if (devServer) {
    devServer.kill('SIGTERM')
    await new Promise(resolve => setTimeout(resolve, 250))
  }
}
