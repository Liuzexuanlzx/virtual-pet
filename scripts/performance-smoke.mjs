import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const baseUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const browser = await launchChromium(chromium)
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })
await context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }))
const page = await context.newPage()
const errors = []
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
page.on('pageerror', error => errors.push(error.message))

await page.goto(baseUrl, { waitUntil: 'networkidle' })
await page.getByLabel('Your meadow name').fill('Performance QA')
await page.getByRole('button', { name: /Enter the meadow/i }).click()
await page.waitForFunction(() => !!window.__virtualPetWorldScene?.debugState().players.find(player => player.local)?.animated, null, { timeout: 30000 })
await page.waitForFunction(() => window.__virtualPetWorldScene.debugState().externalProps.status === 'loaded', null, { timeout: 30000 })
await page.waitForTimeout(3000)
await page.evaluate(() => window.__virtualPetWorldScene.debugResetFrameStats())
await page.waitForTimeout(12000)

const result = await page.evaluate(() => {
  const scene = window.__virtualPetWorldScene
  const state = scene.debugState()
  const environmentCounts = { meshes: 0, transparentMeshes: 0, shadowCasters: 0, triangles: 0, materials: 0 }
  const environmentMaterials = new Set()
  scene.environment.root.traverse(object => {
    if (!object.isMesh) return
    environmentCounts.meshes++
    const material = Array.isArray(object.material) ? object.material[0] : object.material
    if (material) environmentMaterials.add(material.uuid)
    if (material?.transparent) environmentCounts.transparentMeshes++
    if (object.castShadow) environmentCounts.shadowCasters++
    const position = object.geometry?.getAttribute?.('position')
    const triangles = object.geometry?.index ? object.geometry.index.count / 3 : (position?.count ?? 0) / 3
    environmentCounts.triangles += triangles * (object.isInstancedMesh ? object.count : 1)
  })
  environmentCounts.materials = environmentMaterials.size
  environmentCounts.triangles = Math.round(environmentCounts.triangles)
  const frameStats = scene.debugFrameStats()
  const gl = scene.renderer.getContext()
  const debugRenderer = gl.getExtension('WEBGL_debug_renderer_info')
  const rendererName = debugRenderer
    ? gl.getParameter(debugRenderer.UNMASKED_RENDERER_WEBGL)
    : gl.getParameter(gl.RENDERER)
  return {
    percentile: { p50: frameStats.p50, p95: frameStats.p95, p99: frameStats.p99 },
    frameSamples: frameStats.samples,
    fps: frameStats.fps,
    frameMs: frameStats.frameMs,
    resolutionScale: state.resolutionScale,
    renderPixelRatio: state.renderPixelRatio,
    shadowMapSize: state.environment.shadowMapSize,
    foliageCards: state.environment.foliage.cards,
    rendererName,
    detailBudgets: state.detailBudgets,
    environmentCounts,
  }
})

if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)
const softwareRenderer = /swiftshader|llvmpipe|software/i.test(result.rendererName)
const hardwareP95BudgetMs = 30
if (result.fps < 20) throw new Error(`Performance smoke fell below 20 FPS: ${JSON.stringify(result)}`)
if (!softwareRenderer && result.percentile.p95 > hardwareP95BudgetMs) {
  throw new Error(`Hardware frame p95 ${result.percentile.p95.toFixed(2)}ms exceeded ${hardwareP95BudgetMs}ms on ${result.rendererName}: ${JSON.stringify({
    fps: Number(result.fps.toFixed(2)),
    frameMs: Number(result.frameMs.toFixed(2)),
    frameSamples: result.frameSamples,
    resolutionScale: result.resolutionScale,
    renderPixelRatio: result.renderPixelRatio,
    shadowMapSize: result.shadowMapSize,
    environmentCounts: result.environmentCounts,
  })}`)
}
if (result.renderPixelRatio > 1.5 || result.shadowMapSize > 1024) throw new Error(`Render budget exceeded: ${JSON.stringify(result)}`)
if (result.foliageCards > 22000 || result.environmentCounts.transparentMeshes > 45) throw new Error(`Environment density budget exceeded: ${JSON.stringify(result)}`)
if (result.environmentCounts.meshes > 320 || result.environmentCounts.shadowCasters > 220 || result.environmentCounts.triangles > 1_150_000 || result.environmentCounts.materials > 140) {
  throw new Error(`Environment draw or triangle budget exceeded: ${JSON.stringify(result.environmentCounts)}`)
}
if (result.detailBudgets.players > result.detailBudgets.maxPlayers || result.detailBudgets.pets > result.detailBudgets.maxPets) {
  throw new Error(`Actor detail budget exceeded: ${JSON.stringify(result.detailBudgets)}`)
}
console.log(JSON.stringify({
  ok: true,
  fps: Number(result.fps.toFixed(2)),
  frameMs: Number(result.frameMs.toFixed(2)),
  framePercentiles: {
    p50: Number(result.percentile.p50.toFixed(2)),
    p95: Number(result.percentile.p95.toFixed(2)),
    p99: Number(result.percentile.p99.toFixed(2)),
  },
  frameSamples: result.frameSamples,
  renderer: result.rendererName,
  hardwareP95BudgetMs: softwareRenderer ? null : hardwareP95BudgetMs,
  resolutionScale: result.resolutionScale,
  renderPixelRatio: result.renderPixelRatio,
  shadowMapSize: result.shadowMapSize,
  foliageCards: result.foliageCards,
  detailBudgets: result.detailBudgets,
  environmentCounts: result.environmentCounts,
}, null, 2))
await browser.close()
