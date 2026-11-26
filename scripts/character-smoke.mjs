import { createRequire } from 'node:module'
import { mkdir, copyFile, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import path from 'node:path'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const baseUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const outputDir = process.env.OUTPUT_DIR || '/tmp/virtual-pet-character-check'
const referenceDir = path.resolve('docs/character-qa/reference')
const updateReferences = process.env.UPDATE_CHARACTER_REFS === '1'
const sessionId = process.env.CHARACTER_SESSION_ID || '00000000-0000-4000-8000-000000000002'
await mkdir(outputDir, { recursive: true })

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--ignore-gpu-blocklist', '--enable-webgl'],
})
const page = await browser.newPage({ viewport: { width: 720, height: 760 }, deviceScaleFactor: 1 })
await page.addInitScript(id => {
  Object.defineProperty(Crypto.prototype, 'randomUUID', { configurable: true, value: () => id })
}, sessionId)
const errors = []
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
page.on('pageerror', error => errors.push(error.message))

await page.goto(baseUrl, { waitUntil: 'networkidle' })
await page.getByLabel('Your meadow name').fill('Character QA')
await page.getByRole('button', { name: /Enter the meadow/i }).click()
await page.waitForFunction(() => !!window.__virtualPetWorldScene?.debugState().players.find(player => player.local)?.animated, null, { timeout: 20000 })
await page.waitForFunction(() => {
  const pet = window.__virtualPetWorldScene?.debugState().pets.find(item => item.local)
  return pet?.animated === true && pet.visualSource === 'home'
}, null, { timeout: 20000 })
await page.keyboard.press('v')
await page.waitForFunction(() => {
  const local = window.__virtualPetWorldScene?.debugState().players.find(player => player.local)
  return window.__virtualPetWorldScene.debugState().viewMode === 'third' && local?.fallbackVisible === false
}, null, { timeout: 5000 })

const captures = await page.evaluate(() => {
  const scene = window.__virtualPetWorldScene
  scene.disposed = true
  scene.setWeather('day')
  scene.scene.fog = null
  scene.scene.background = scene.scene.background.clone().set('#65706b')
  scene.environment.root.visible = false
  scene.firstPersonView.group.visible = false
  scene.renderer.toneMappingExposure = 1
  scene.renderer.setPixelRatio(1)
  scene.renderer.setSize(720, 760, false)
  scene.composer.setPixelRatio(1)
  scene.composer.setSize(720, 760)
  const localPlayer = [...scene.players.values()].find(player => player.isLocal)
  const localPet = [...scene.pets.values()].find(pet => pet.isLocal)
  const petPoseAudit = {}
  for (const child of localPlayer.group.children) child.visible = child === localPlayer.animated.root
  for (const child of localPet.group.children) child.visible = child === localPet.model
  for (const player of scene.players.values()) {
    player.group.visible = player === localPlayer
    player.label.visible = false
    if (player.avatar) player.avatar.group.visible = false
  }
  for (const pet of scene.pets.values()) {
    pet.group.visible = pet === localPet
    pet.label.visible = false
    pet.model.visible = pet === localPet
  }

  const poseRig = (rig, clipName, time, options) => {
    for (const action of rig.actions.values()) {
      action.stop()
      action.enabled = false
      action.setEffectiveWeight(0)
    }
    const action = rig.actions.get(clipName)
    if (!action) throw new Error(`Missing clip ${clipName}`)
    action.reset()
    action.enabled = true
    action.setEffectiveWeight(1)
    action.play()
    action.time = time
    rig.current = action
    rig.currentName = clipName
    rig.root.visible = true
    rig.update(0.0001, options)
    action.paused = true
    rig.root.updateWorldMatrix(true, true)
  }

  const renderPlayer = (clip, time, options) => {
    localPet.group.visible = false
    localPlayer.group.visible = true
    localPlayer.group.position.set(0, 0, 0)
    localPlayer.group.rotation.y = 0
    localPlayer.animated.root.visible = true
    localPlayer.avatar.group.visible = false
    poseRig(localPlayer.animated, clip, time, options)
    scene.camera.aspect = 720 / 760
    scene.camera.position.set(0, 1.42, 3.25)
    scene.camera.fov = 40
    scene.camera.updateProjectionMatrix()
    scene.camera.lookAt(0, 1.02, 0)
    scene.composer.render()
    return scene.canvas.toDataURL('image/jpeg', 0.92)
  }

  const renderPet = (clip, time, options) => {
    localPlayer.group.visible = false
    localPet.group.visible = true
    localPet.group.position.set(0, 0, 0)
    localPet.group.rotation.y = 0
    localPet.model.visible = true
    petPoseAudit[options.action] = scene.debugPosePet(String(options.action).toLowerCase(), time)
    scene.camera.aspect = 720 / 760
    scene.camera.position.set(0, 0.9, 2.55)
    scene.camera.fov = 38
    scene.camera.updateProjectionMatrix()
    scene.camera.lookAt(0, 0.5, 0)
    scene.composer.render()
    return scene.canvas.toDataURL('image/jpeg', 0.92)
  }

  const images = {
    'player-idle.jpg': renderPlayer('Idle', 0.9, { action: 'idle', elapsed: 1.2, phaseOffset: 0.35 }),
    'player-walk.jpg': renderPlayer('Walk', 0.45, { action: 'walk', moving: true, walkPhase: 1.35, elapsed: 1.2, phaseOffset: 0.35 }),
    'player-wave.jpg': renderPlayer('Wave', 0.42, { action: 'wave', elapsed: 0.42, phaseOffset: 0.35 }),
    'player-sit.jpg': renderPlayer('Sit', 0.6, { action: 'idle', elapsed: 1.2, phaseOffset: 0.35 }),
    'pet-idle.jpg': renderPet('Idle', 0.9, { action: 'idle', elapsed: 1.1, phaseOffset: 1.25 }),
    'pet-walk.jpg': renderPet('Walk', 0.42, { action: 'walk', moving: true, walkPhase: 1.2, elapsed: 1.1, phaseOffset: 1.25 }),
    'pet-play.jpg': renderPet('Play', 0.35, { action: 'play', elapsed: 0.35, phaseOffset: 1.25 }),
  }
  window.__virtualPetPoseAudit = petPoseAudit
  return images
})

for (const [name, dataUrl] of Object.entries(captures)) {
  const data = dataUrl.replace(/^data:image\/jpeg;base64,/, '')
  await writeFile(path.join(outputDir, name), Buffer.from(data, 'base64'))
}

if (updateReferences) {
  await mkdir(referenceDir, { recursive: true })
  for (const name of Object.keys(captures)) {
    await copyFile(path.join(outputDir, name), path.join(referenceDir, name))
  }
} else {
  const comparison = spawnSync('python3', ['scripts/compare-character-images.py', outputDir, referenceDir], { encoding: 'utf8' })
  if (comparison.status !== 0) {
    throw new Error(`Character visual regression failed:\n${comparison.stdout}${comparison.stderr}`)
  }
  process.stdout.write(comparison.stdout)
}

const state = await page.evaluate(() => window.__virtualPetWorldScene.debugState())
const petPoseAudit = await page.evaluate(() => window.__virtualPetPoseAudit)
const local = state.players.find(player => player.local)
const localPet = state.pets.find(pet => pet.local)
if (!local?.animated || local.avatarVisible !== true || local.fallbackVisible !== false) {
  throw new Error(`Invalid local player visibility state: ${JSON.stringify(local)}`)
}
if (local.id !== sessionId) throw new Error(`Expected deterministic local player ${sessionId}, got ${local.id}`)
if ((local.surfaceDetail?.coverage ?? 0) < 0.6) {
  throw new Error(`Player micro-surface coverage is too low: ${JSON.stringify(local.surfaceDetail)}`)
}
if ((localPet?.surfaceDetail?.coverage ?? 0) < 0.45 || (localPet?.surfaceDetail?.normalMapped ?? 0) < 1) {
  throw new Error(`Pet micro-surface coverage is too low: ${JSON.stringify(localPet?.surfaceDetail)}`)
}
const uniquePetPoses = new Set(Object.values(petPoseAudit ?? {}).map(pose => JSON.stringify([
  pose?.positionY?.toFixed(4),
  pose?.rotationX?.toFixed(4),
  pose?.rotationY?.toFixed(4),
  pose?.rotationZ?.toFixed(4),
])))
if (!petPoseAudit || uniquePetPoses.size < 2) {
  throw new Error(`Pet world-action poses are not visually distinct: ${JSON.stringify(petPoseAudit)}`)
}
if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)
console.log(JSON.stringify({
  ok: true,
  sessionId,
  outputDir,
  referenceDir,
  updatedReferences: updateReferences,
  captures: Object.keys(captures),
  fallbackVisible: local.fallbackVisible,
  clips: local.clips.length,
  surfaceDetail: {
    player: local.surfaceDetail,
    pet: localPet.surfaceDetail,
  },
  petPoseAudit,
}, null, 2))
await browser.close()
