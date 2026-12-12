import { createRequire } from 'node:module'
import { launchChromium, tempPath } from './browser-runtime.mjs'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const baseUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const homeUrl = baseUrl.replace(/\/world\/?$/, '/')
const outputDir = process.env.OUTPUT_DIR || tempPath('virtual-pet-check')
const timeoutScale = process.env.CI === 'true' ? 3 : 1
const testTimeout = milliseconds => Math.round(milliseconds * timeoutScale)
await mkdir(outputDir, { recursive: true })

const browser = await launchChromium(chromium)
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 })
await context.addInitScript(() => {
  Object.defineProperty(navigator, 'webdriver', { get: () => false })
  Object.defineProperty(document, 'visibilityState', { get: () => 'visible' })
  Object.defineProperty(document, 'hidden', { get: () => false })
})
const errors = []

async function capture(page, filename, fullPage = false) {
  let lastError
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await page.bringToFront()
      await page.screenshot({
        path: path.join(outputDir, filename),
        fullPage,
        animations: 'disabled',
        timeout: testTimeout(45000),
      })
      return
    } catch (error) {
      lastError = error
      await page.waitForTimeout(testTimeout(600))
    }
  }
  throw lastError
}

function watch(page, label) {
  page.on('console', message => {
    if (message.type() === 'error') errors.push(`${label} console: ${message.text()}`)
  })
  page.on('pageerror', error => errors.push(`${label} page: ${error.message}`))
}

async function enter(page, name) {
  await page.bringToFront()
  if (!page.url().endsWith('/world')) await page.goto(baseUrl, { waitUntil: 'networkidle' })
  const nameInput = page.getByLabel('Your meadow name')
  try {
    await nameInput.waitFor({ state: 'visible', timeout: testTimeout(30000) })
  } catch (error) {
    await page.screenshot({ path: path.join(outputDir, `entry-timeout-${name}.png`), timeout: testTimeout(10000) }).catch(() => undefined)
    throw new Error(`Entry screen timeout for ${name}: ${(await page.locator('body').innerText().catch(() => '')).slice(0, 500)}: ${error.message}`, { cause: error })
  }
  await nameInput.fill(name)
  await page.getByRole('button', { name: /Enter the meadow/i }).click({ timeout: testTimeout(20000), noWaitAfter: true })
  try {
    await page.waitForFunction(() => {
      const canvas = document.querySelector('[data-testid="world-canvas"]')
      return canvas instanceof HTMLCanvasElement && canvas.isConnected && !!window.__virtualPetWorldScene
    }, null, { timeout: testTimeout(30000) })
  } catch (error) {
    await page.screenshot({ path: path.join(outputDir, `enter-failure-${name}.png`), timeout: testTimeout(10000) }).catch(() => undefined)
    console.error('Entry failure body:', (await page.locator('body').innerText().catch(() => '')).slice(0, 1200))
    console.error('Collected browser errors:', errors)
    throw error
  }
  await page.waitForFunction(() => !!window.__virtualPetWorldScene, null, { timeout: testTimeout(30000) })
  await page.waitForTimeout(testTimeout(1200))
}

const pageA = await context.newPage()
watch(pageA, 'A')
await pageA.goto(homeUrl, { waitUntil: 'networkidle' })
const homeText = await pageA.locator('body').innerText()
if (!/virtual pet/i.test(homeText)) throw new Error('Home route did not render Virtual Pet branding.')
await capture(pageA, '00-home.png', true)
const fullnessBefore = await pageA.evaluate(() => JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}').fullness)
await pageA.getByRole('button', { name: /Feed Momo/i }).last().click()
await pageA.getByRole('button', { name: /Fresh fish/i }).click()
await pageA.waitForFunction(before => {
  try { return JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}').fullness > before }
  catch { return false }
}, fullnessBefore, { timeout: testTimeout(12000) })
const fullnessAfter = await pageA.evaluate(() => JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}').fullness)
if (typeof fullnessBefore !== 'number' || typeof fullnessAfter !== 'number' || fullnessAfter <= fullnessBefore) {
  throw new Error(`Home feeding did not update fullness: ${fullnessBefore} -> ${fullnessAfter}`)
}
await pageA.goto(baseUrl, { waitUntil: 'networkidle' })
await pageA.getByLabel('Your meadow name').waitFor({ state: 'visible', timeout: testTimeout(20000) })
const entryText = await pageA.locator('body').innerText()
if (!entryText.includes('30') || !entryText.includes('16')) throw new Error(`Entry screen is missing the 30-zone / 16-resident summary: ${entryText.slice(0, 500)}`)
if (!entryText.includes('Guest preview: no account or password required')) throw new Error('Guest identity and password policy is not visible before entry.')
await capture(pageA, '01-entry.png', true)
await enter(pageA, 'Mia QA')
await pageA.waitForFunction(() => {
  const scene = window.__virtualPetWorldScene
  if (!scene) return false
  const state = scene.debugState()
  const player = state.players.find(item => item.local)
  const pet = state.pets.find(item => item.local)
  return !!player?.animated && player.clips.includes('Idle') && player.clips.includes('Walk') && !!pet?.animated &&
    pet.visualSource === 'home' && pet.visualSpecies === pet.species && pet.clips.includes('Idle') && pet.accessory === true
}, null, { timeout: testTimeout(10000) })
try {
  await pageA.waitForFunction(() => {
    const props = window.__virtualPetWorldScene?.debugState().externalProps
    return props?.status === 'loaded' && props.counts.bench >= 2 && props.counts.bench <= 16 &&
      props.counts.heroLamp >= 4 && props.counts.heroRock >= 4 && props.counts.heroTree >= 5 && props.counts.seatingSet >= 1 && props.counts.groundFern >= 1 &&
      props.counts.heroShrub >= 1 && props.counts.groundGrass >= 1 && props.counts.mossRock >= 1
  }, null, { timeout: testTimeout(20000) })
} catch {
  const diagnostics = await pageA.evaluate(() => window.__virtualPetWorldScene?.debugState().externalProps)
  throw new Error(`External CC0 props did not finish loading: ${JSON.stringify({ diagnostics, errors })}`)
}
const firstView = await pageA.evaluate(() => window.__virtualPetWorldScene.debugState())
const externalLodsMidHero = await pageA.evaluate(() => window.__virtualPetWorldScene.debugExternalLodsAt(-79, 38))
const externalLodsFar = await pageA.evaluate(() => window.__virtualPetWorldScene.debugExternalLodsAt(0, 0))
const externalLodsNearHero = await pageA.evaluate(() => window.__virtualPetWorldScene.debugExternalLodsAt(-79, 70))
const externalLodsWithoutImpostor = await pageA.evaluate(() => window.__virtualPetWorldScene.debugExternalLodsAt(-79, 15, false))
const fantasyForest = firstView.environment.fantasyForest
const ambientTreeBillboards = firstView.environment.ambientTreeBillboards
if (fantasyForest) {
  if (!fantasyForest.static || fantasyForest.treeInstances < 80 || fantasyForest.shadowInstances < 80) {
    throw new Error(`Static fantasy forest audit failed: ${JSON.stringify(fantasyForest)}`)
  }
} else {
  if (firstView.heroTreeLodPolicy !== 'impostor' || !firstView.externalLods.some(lod => lod.midReady)) {
    throw new Error(`Hero-tree impostor atlas did not load: ${JSON.stringify(firstView.externalLods)}`)
  }
  if (!externalLodsNearHero.some(lod => lod.level === 'high' && lod.highVisible && !lod.midVisible && !lod.fallbackVisible)) {
    throw new Error(`Hero-tree high LOD failed: ${JSON.stringify(externalLodsNearHero)}`)
  }
  if (!externalLodsMidHero.some(lod => lod.level === 'impostor' && lod.midVisible && !lod.highVisible && lod.highTriangles > lod.midTriangles * 1000)) {
    throw new Error(`Hero-tree impostor LOD failed: ${JSON.stringify(externalLodsMidHero)}`)
  }
  if (!externalLodsFar.some(lod => lod.level === 'impostor' && lod.midVisible && !lod.fallbackVisible)) {
    throw new Error(`Hero-tree distant impostor LOD failed: ${JSON.stringify(externalLodsFar)}`)
  }
  if (!externalLodsWithoutImpostor.some(lod => lod.level === 'fallback' && lod.fallbackVisible && !lod.midVisible)) {
    throw new Error(`Hero-tree procedural fallback failed: ${JSON.stringify(externalLodsWithoutImpostor)}`)
  }
  if (!ambientTreeBillboards || ambientTreeBillboards.count < 80 || ambientTreeBillboards.views !== 8 ||
    ambientTreeBillboards.tileSize !== 512 || Math.abs(ambientTreeBillboards.groundMargin - 0.145) > 0.001 ||
    ambientTreeBillboards.fallbackVisible ||
    firstView.externalProps.counts.ambientTrees !== ambientTreeBillboards.count) {
    throw new Error(`Ambient-tree atlas forest failed: ${JSON.stringify({
      ambientTreeBillboards,
      externalProps: firstView.externalProps,
    })}`)
  }
}
if (!firstView.sceneWarmup?.passes || firstView.sceneWarmup.passes < 2 || firstView.sceneWarmup.programs < 20 || !firstView.sceneWarmup.allZoneChunksVisible) {
  throw new Error(`Scene warmup contract failed: ${JSON.stringify(firstView.sceneWarmup)}`)
}
const foundationAudits = firstView.environment.foundationAudits ?? []
const unsettledFoundations = foundationAudits.filter(foundation => foundation.gap > 0.12)
if (foundationAudits.length < 7 || unsettledFoundations.length) {
  throw new Error(`World foundation audit failed: ${JSON.stringify({ foundationAudits, unsettledFoundations })}`)
}
const architectureDetails = firstView.environment.architectureDetails ?? {}
if ((architectureDetails.roofTiles ?? 0) < 400 || (architectureDetails.roofTileBands ?? 0) < 36 ||
  (architectureDetails.footingBlocks ?? 0) < 150 || (architectureDetails.windowPlanters ?? 0) < 6 ||
  (architectureDetails.framedSigns ?? 0) < 5) {
  throw new Error(`Architecture detail audit failed: ${JSON.stringify(architectureDetails)}`)
}
await pageA.evaluate(() => window.__virtualPetWorldScene.debugExternalLodsAt(0, 0))
if (firstView.viewMode !== 'first' || !firstView.firstPersonView) throw new Error('World did not enter in first-person view.')
if (firstView.firstPersonHands.fingerGroups < 8 || firstView.firstPersonHands.handMeshes < 18 || firstView.firstPersonHands.surfaceDetail.normalMapped < 2) {
  throw new Error(`First-person hand detail contract failed: ${JSON.stringify(firstView.firstPersonHands)}`)
}
if (firstView.players.find(player => player.local)?.avatarVisible !== false) throw new Error('Local avatar was not hidden in first-person view.')
const jumpBefore = firstView.jump?.count ?? 0
const jumpState = await pageA.evaluate(() => {
  const scene = window.__virtualPetWorldScene
  scene.requestJump()
  scene.debugAdvanceMovement(60, 1 / 60)
  return scene.debugState().jump
})
if (jumpState.count !== jumpBefore + 1 || jumpState.peak < 0.8) {
  throw new Error(`Jump contract failed: ${JSON.stringify(jumpState)}`)
}
if (!firstView.players.find(player => player.local)?.clips.includes('Dance')) throw new Error('Player Dance clip is missing.')
if (!firstView.pets.find(pet => pet.local)?.clips.includes('Spin')) throw new Error('Pet Spin clip is missing.')
const localPlayer = firstView.players.find(player => player.local)
const localPet = firstView.pets.find(pet => pet.local)
if (!localPlayer?.joints || localPlayer.joints.boneCount < 45 || localPlayer.joints.fingers < 20 || localPlayer.joints.toes < 2 || localPlayer.joints.clavicles < 2) {
  throw new Error(`Player joint freedom contract failed: ${JSON.stringify(localPlayer?.joints)}`)
}
if (!localPet?.joints || localPet.joints.source !== 'home-model' || localPet.joints.meshes < 1 || localPet.visualSource !== 'home') {
  throw new Error(`Home-matched pet contract failed: ${JSON.stringify(localPet?.joints)}`)
}
if ((localPlayer?.collisionRadius ?? 0) < 0.37 || (localPet?.collisionRadius ?? 0) < 0.52) {
  throw new Error(`Visible actor footprint is not covered by collision: ${JSON.stringify({ player: localPlayer?.collisionRadius, pet: localPet?.collisionRadius })}`)
}
const homePadMeshes = await pageA.evaluate(() => {
  const scene = window.__virtualPetWorldScene
  const pet = [...scene.pets.values()].find(candidate => candidate.isLocal)
  const leaks = []
  pet?.model.traverse(object => {
    if (!object.isMesh || !object.visible) return
    if (/pillow|floor.?pad|base.?pad|cushion/i.test(object.name)) leaks.push(object.name)
  })
  return leaks
})
if (homePadMeshes.length) throw new Error(`Home-only pad leaked into World: ${JSON.stringify(homePadMeshes)}`)
const footReferenceDrift = Math.max(
  Math.abs((localPlayer?.lowestFootHeight ?? 0) - (localPlayer?.footReferenceHeight ?? 0)),
  Math.abs((localPet?.lowestFootHeight ?? 0) - (localPet?.footReferenceHeight ?? 0)),
)
for (const [label, entity] of [['player', localPlayer], ['pet', localPet]]) {
  if (typeof entity?.lowestFootHeight !== 'number' || entity.lowestFootHeight < 0.02 || entity.lowestFootHeight > 0.35) {
    throw new Error(`${label} foot grounding is invalid: ${entity?.lowestFootHeight}`)
  }
  if (typeof entity?.footReferenceHeight !== 'number' || Math.abs(entity.lowestFootHeight - entity.footReferenceHeight) > 0.25) {
    throw new Error(`${label} foot reference drift is invalid: ${entity?.lowestFootHeight} / ${entity?.footReferenceHeight}`)
  }
}
if (firstView.colliders < 100) throw new Error(`World collision coverage is too sparse: ${firstView.colliders}`)
for (const probe of [
  { label: 'Crystal Falls cliff', x: 24, z: -62.3, blocked: true },
  { label: 'Play Garden north fence', x: -13.9, z: 1.3, blocked: true },
  { label: 'Play Garden north gate', x: -11, z: 1.3, blocked: false },
  { label: 'Play Garden south gate', x: -11, z: -5.5, blocked: false },
  { label: 'Play Garden west fence', x: -15.6, z: -2, blocked: true },
  { label: 'Fountain pergola post', x: -8.8, z: -2.75, blocked: true },
  { label: 'Moon Lake dock rail', x: 1.25, z: -38, blocked: true },
  { label: 'Moon Lake dock walkway', x: 0, z: -38, blocked: false },
  { label: 'Welcome Plaza open path', x: 0, z: 8.8, blocked: false },
]) {
  const clearance = await pageA.evaluate(({ x, z }) => window.__virtualPetWorldScene.debugStaticClearanceAt(x, z), probe)
  if (clearance.blocked !== probe.blocked) throw new Error(`${probe.label} collision mismatch: ${JSON.stringify(clearance)}`)
}
const surfaceDetail = firstView.environment.surfaceDetail
if (!surfaceDetail || surfaceDetail.normalMapped < 5) {
  throw new Error(`World micro-surface coverage is too low: ${JSON.stringify(surfaceDetail)}`)
}
const treeAudit = firstView.environment.trees
if (treeAudit.total < 60) throw new Error(`Tree continuity audit is incomplete: ${JSON.stringify(treeAudit)}`)
if (treeAudit.bareTrunks !== 0) throw new Error(`Detected ${treeAudit.bareTrunks} trees with detached or missing canopies: ${JSON.stringify(treeAudit)}`)
if (treeAudit.willows < 4 || treeAudit.minWillowCores < 4 || treeAudit.minWillowCards < 60) {
  throw new Error(`Willow canopy density is too low: ${JSON.stringify(treeAudit)}`)
}
const foliageAudit = firstView.environment.foliage
if (foliageAudit.cards < 12000 || foliageAudit.cards > 22000 || !foliageAudit.instanceTinted || foliageAudit.alphaToCoverage) {
  throw new Error(`Foliage card audit failed: ${JSON.stringify(foliageAudit)}`)
}
if (firstView.environment.clouds < 6 || firstView.environment.cloudPuffs < 48 || firstView.environment.cloudVariants < 4) {
  throw new Error(`Cloud variety audit failed: ${JSON.stringify(firstView.environment)}`)
}
if (firstView.environment.waterDepthLayer !== true || firstView.environment.waterOpacity >= 0.9) {
  throw new Error(`Water depth contract failed: ${JSON.stringify(firstView.environment)}`)
}
if (firstView.environment.storybookWaterMaterials < 5) {
  throw new Error(`Stylized water material coverage is incomplete: ${JSON.stringify(firstView.environment)}`)
}
if (firstView.environment.environmentProbe !== true || firstView.environment.environmentProbeBakes < 1) {
  throw new Error(`Static environment probe is missing: ${JSON.stringify(firstView.environment)}`)
}
if (firstView.environment.bakedGroundAoResolution < 1024) throw new Error(`Baked ground AO is missing: ${JSON.stringify(firstView.environment)}`)
if (firstView.environment.textureResolution < 1024 || firstView.environment.shadowMapSize > 1024) {
  throw new Error(`World detail resolution exceeds the 1K texture / 1K shadow contract: ${JSON.stringify(firstView.environment)}`)
}
if (firstView.detailBudgets.players > firstView.detailBudgets.maxPlayers || firstView.detailBudgets.pets > firstView.detailBudgets.maxPets) {
  throw new Error(`Actor detail budgets were exceeded: ${JSON.stringify(firstView.detailBudgets)}`)
}
if (firstView.seats.total < 10) throw new Error(`Too few interactive seats were registered: ${JSON.stringify(firstView.seats)}`)
if (firstView.environment.shoreFoam < 3 || firstView.environment.waterRipples < 6 || firstView.environment.waterBumpScale <= 0) {
  throw new Error(`Dynamic water layers are incomplete: ${JSON.stringify(firstView.environment)}`)
}
const windAudit = await pageA.evaluate(() => {
  const scene = window.__virtualPetWorldScene
  const spawned = scene.debugWindGust()
  return { spawned, active: scene.debugState().windLeaves }
})
if (windAudit.active < 10) throw new Error(`Wind system has too few active leaves: ${JSON.stringify(windAudit)}`)
await pageA.waitForFunction(() => window.__virtualPetWorldScene.debugState().windLeaves >= 10, null, { timeout: testTimeout(3000) })
const seatSetup = await pageA.evaluate(() => {
  const scene = window.__virtualPetWorldScene
  const seat = scene.environment.seats[0]
  const player = scene.players.get(scene.localPlayerId)
  if (!seat || !player) return null
  const original = { x: player.group.position.x, y: player.group.position.y, z: player.group.position.z }
  player.group.position.set(seat.position.x, 0, seat.position.z + 1.2)
  player.target.copy(player.group.position)
  return { original, seatId: seat.id }
})
if (!seatSetup) throw new Error('No seat was available for the seating interaction test.')
await pageA.waitForFunction(id => {
  return window.__virtualPetWorldScene?.debugState().seats.nearby?.id === id
}, seatSetup.seatId, { timeout: testTimeout(12000) })
let seatInteractionFallback = false
const sitButton = pageA.getByRole('button', { name: /Sit on/i })
try {
  await sitButton.waitFor({ state: 'visible', timeout: testTimeout(5000) })
  await sitButton.click()
} catch {
  seatInteractionFallback = true
  await pageA.evaluate(() => window.__virtualPetWorldScene.toggleNearestSeat())
}
await pageA.waitForFunction(id => {
  const state = window.__virtualPetWorldScene.debugState()
  return state.seats.seated?.id === id && state.players.find(player => player.local)?.action === 'sit'
}, seatSetup?.seatId, { timeout: testTimeout(3000) })
const seatedState = await pageA.evaluate(() => window.__virtualPetWorldScene.debugState())
const seatAudit = {
  seatedId: seatedState.seats.seated?.id ?? null,
  seatedAction: seatedState.players.find(player => player.local)?.action,
  seatedY: seatedState.players.find(player => player.local)?.position.y,
  total: seatedState.seats.total,
}
if (!seatSetup || !seatAudit.seatedId || seatAudit.seatedAction !== 'sit' || seatAudit.seatedY < 0.3) {
  throw new Error(`Seat interaction failed: ${JSON.stringify(seatAudit)}`)
}
try {
  await pageA.getByRole('button', { name: /Stand up/i }).click({ timeout: testTimeout(5000) })
} catch {
  await pageA.evaluate(() => window.__virtualPetWorldScene.toggleNearestSeat())
}
await pageA.evaluate(original => {
  const scene = window.__virtualPetWorldScene
  const player = scene.players.get(scene.localPlayerId)
  player.group.position.set(original.x, original.y, original.z)
  player.target.copy(player.group.position)
}, seatSetup.original)
const initialOverlaps = firstView.players.filter(player => player.visible && typeof player.staticClearance === 'number' && player.staticClearance < -0.045)
if (initialOverlaps.length) throw new Error(`Residents spawned inside static colliders: ${JSON.stringify(initialOverlaps.map(player => ({ name: player.name, clearance: player.staticClearance })))}`)
const initialPetOverlaps = firstView.pets.filter(pet => pet.visible && typeof pet.staticClearance === 'number' && pet.staticClearance < -0.045)
if (initialPetOverlaps.length) throw new Error(`Pets spawned inside static colliders: ${JSON.stringify(initialPetOverlaps.map(pet => ({ name: pet.name, clearance: pet.staticClearance })))}`)
const initialDynamicOverlaps = [...firstView.players, ...firstView.pets].filter(entity => (
  entity.visible && typeof entity.dynamicClearance === 'number' && entity.dynamicClearance < -0.025
))
if (initialDynamicOverlaps.length) {
  throw new Error(`Characters spawned inside other characters: ${JSON.stringify(initialDynamicOverlaps.map(entity => ({ name: entity.name, clearance: entity.dynamicClearance })))}`)
}
const collisionAudit = await pageA.evaluate(() => window.__virtualPetWorldScene.debugCollisionAudit())
if (collisionAudit.staticPenetrations.length || collisionAudit.dynamicPenetrations.length || collisionAudit.waypointPenetrations.length || collisionAudit.boundsPenetrations.length) {
  throw new Error(`Initial collision audit failed: ${JSON.stringify(collisionAudit)}`)
}
const collisionProbe = await pageA.evaluate(() => window.__virtualPetWorldScene.debugCollisionProbe())
if (collisionProbe.penetrations.length) {
  throw new Error(`Collision solver probe failed: ${JSON.stringify(collisionProbe)}`)
}
const residentMotionAudit = await pageA.evaluate(async () => {
  const scene = window.__virtualPetWorldScene
  scene.debugResetMotionCollisionAudit()
  const histories = new Map()
  const collisionViolations = []
  let pausedSlides = 0
  let animatedWalkSamples = 0
  let fallbackWalkSamples = 0
  for (let sample = 0; sample < 24; sample++) {
    await new Promise(resolve => setTimeout(resolve, 250))
    const state = scene.debugState()
    const audit = scene.debugCollisionAudit()
    if (audit.staticPenetrations.length || audit.dynamicPenetrations.length || audit.waypointPenetrations.length || audit.boundsPenetrations.length) {
      collisionViolations.push(audit)
    }
    for (const player of state.players.filter(candidate => candidate.botMotion)) {
      let history = histories.get(player.id)
      if (!history) {
        history = { id: player.id, name: player.name, walkSamples: 0, pauseSamples: 0, phaseDelta: 0, maxPausedDrift: 0, previous: null }
        histories.set(player.id, history)
      }
      const previous = history.previous
      if (previous) {
        const displacement = Math.hypot(player.position.x - previous.position.x, player.position.z - previous.position.z)
        const phaseChange = Math.abs(player.walkPhase - previous.walkPhase)
        if (previous.botMotion.paused && player.botMotion.paused) history.maxPausedDrift = Math.max(history.maxPausedDrift, displacement)
        if (previous.botMotion.paused && player.botMotion.paused && displacement > 0.045 && (player.action === 'walk' || phaseChange > 0.02)) pausedSlides += 1
        if (player.botMotion.speed > 0.12 && player.action === 'walk') history.phaseDelta += phaseChange
      }
      if (player.botMotion.speed > 0.12 && player.action === 'walk') {
        history.walkSamples += 1
        if (player.activeClip === 'Walk') animatedWalkSamples += 1
        else if (player.fallbackVisible) fallbackWalkSamples += 1
      }
      if (player.botMotion.paused) history.pauseSamples += 1
      history.previous = player
    }
  }
  const residents = [...histories.values()].map(history => ({
    id: history.id,
    name: history.name,
    walkSamples: history.walkSamples,
    pauseSamples: history.pauseSamples,
    phaseDelta: history.phaseDelta,
    maxPausedDrift: history.maxPausedDrift,
  }))
  const motionCollision = scene.debugCollisionAudit().motion
  return { residents, collisionViolations, pausedSlides, animatedWalkSamples, fallbackWalkSamples, motionCollision }
})
if (residentMotionAudit.collisionViolations.length) {
  throw new Error(`Collision audit failed during NPC patrol: ${JSON.stringify(residentMotionAudit.collisionViolations.slice(0, 2))}`)
}
if (residentMotionAudit.pausedSlides) {
  throw new Error(`Residents slid while paused: ${residentMotionAudit.pausedSlides} samples`)
}
const movingResidents = residentMotionAudit.residents.filter(resident => resident.walkSamples >= 2)
const gaitResidents = residentMotionAudit.residents.filter(resident => resident.walkSamples >= 2 && resident.phaseDelta > 0.12)
if (movingResidents.length < 4 || gaitResidents.length < 4) {
  throw new Error(`NPC locomotion coverage failed: ${JSON.stringify(residentMotionAudit.residents)}`)
}
if (residentMotionAudit.animatedWalkSamples + residentMotionAudit.fallbackWalkSamples === 0) {
  throw new Error(`Resident walk animation did not advance: ${JSON.stringify(residentMotionAudit)}`)
}
if (!residentMotionAudit.motionCollision ||
  residentMotionAudit.motionCollision.penetrations.length ||
  residentMotionAudit.motionCollision.movingSamples < 40 ||
  (residentMotionAudit.motionCollision.minStaticClearance !== null && residentMotionAudit.motionCollision.minStaticClearance < -0.005) ||
  (residentMotionAudit.motionCollision.minDynamicClearance !== null && residentMotionAudit.motionCollision.minDynamicClearance < -0.005)) {
  throw new Error(`Continuous motion collision audit failed: ${JSON.stringify(residentMotionAudit.motionCollision)}`)
}
await pageA.getByRole('button', { name: 'Open actions' }).click()
for (const label of ['Wave', 'Cheer', 'Dance', 'Point', 'Throw', 'Pet trick']) {
  await pageA.getByRole('button', { name: new RegExp(label, 'i') }).first().waitFor({ state: 'visible' })
}
await pageA.keyboard.press('Escape')
await pageA.keyboard.press('v')
await pageA.waitForFunction(() => {
  const state = window.__virtualPetWorldScene?.debugState()
  const local = state?.players.find(player => player.local)
  return state?.viewMode === 'third' && local?.avatarVisible === true && local?.fallbackVisible === false
}, null, { timeout: testTimeout(3000) })
await pageA.keyboard.press('v')
await pageA.waitForFunction(() => {
  const state = window.__virtualPetWorldScene?.debugState()
  const local = state?.players.find(player => player.local)
  return state?.viewMode === 'first' && local?.avatarVisible === false && local?.fallbackVisible === false
}, null, { timeout: testTimeout(3000) })
const carriedWellbeing = firstView.pets.find(pet => pet.local)?.wellbeing
if (carriedWellbeing?.fullness !== fullnessAfter) throw new Error(`World did not receive Home fullness ${fullnessAfter}: ${JSON.stringify(carriedWellbeing)}`)
await pageA.waitForFunction(() => {
  try { return JSON.parse(localStorage.getItem('virtual-pet-world-discovery-v1') || '[]').includes('plaza') }
  catch { return false }
}, null, { timeout: testTimeout(3000) })
await capture(pageA, '02-world.png')
const collisionStart = localPlayer.position
const inputStartedAt = Date.now()
await pageA.keyboard.down('w')
await pageA.waitForFunction(() => {
  const state = window.__virtualPetWorldScene?.debugState()
  return state?.players.find(player => player.local)?.activeClip === 'Walk'
}, null, { timeout: testTimeout(1500) })
const inputLatencyMs = Date.now() - inputStartedAt
const inputLatencyBudget = process.env.CI === 'true' ? 4000 : 700
if (inputLatencyMs > inputLatencyBudget) throw new Error(`Movement input latency is too high: ${inputLatencyMs}ms`)
await pageA.waitForTimeout(testTimeout(650))
await pageA.waitForTimeout(testTimeout(1100))
await pageA.keyboard.up('w')
try {
  await pageA.waitForFunction(() => {
    const state = window.__virtualPetWorldScene?.debugState()
    const player = state?.players.find(item => item.local)
    const pet = state?.pets.find(item => item.local)
    if (!player || !pet) return false
    const distance = Math.hypot(pet.position.x - player.position.x, pet.position.z - player.position.z)
    return distance >= 1.0 && distance <= 4.8
  }, null, { timeout: testTimeout(8000) })
} catch {
  const diagnostic = await pageA.evaluate(() => {
    const state = window.__virtualPetWorldScene.debugState()
    const player = state.players.find(item => item.local)
    const pet = state.pets.find(item => item.local)
    return {
      player,
      pet,
      distance: player && pet ? Math.hypot(pet.position.x - player.position.x, pet.position.z - player.position.z) : null,
    }
  })
  throw new Error(`Companion follow did not settle: ${JSON.stringify(diagnostic)}`)
}
const followState = await pageA.evaluate(() => window.__virtualPetWorldScene.debugState())
const followStateInputLatency = followState.lastInputLatencyMs
const inEngineLatencyBudget = process.env.CI === 'true' ? 900 : 250
if (followStateInputLatency > inEngineLatencyBudget) throw new Error(`In-engine movement latency is too high: ${followStateInputLatency}ms`)
const followedPlayer = followState.players.find(player => player.local)
const followedPet = followState.pets.find(pet => pet.local)
const companionDistance = Math.hypot(followedPet.position.x - followedPlayer.position.x, followedPet.position.z - followedPlayer.position.z)
if (companionDistance < 1.0 || companionDistance > 4.8) throw new Error(`First-person companion follow distance is out of range: ${companionDistance}`)
if (followedPet.distanceToCamera < 3.5 && followedPet.rendered) {
  throw new Error(`First-person companion is too close to the camera and still rendered: ${followedPet.distanceToCamera}`)
}
if (followedPet.staticClearance !== null && followedPet.staticClearance < -0.045) {
  throw new Error(`Pet penetrates a static collider after movement: ${followedPet.staticClearance}`)
}
if (followedPet.dynamicClearance !== null && followedPet.dynamicClearance < -0.025) {
  throw new Error(`Pet penetrates another character after movement: ${followedPet.dynamicClearance}`)
}
const collisionTravel = Math.hypot(followedPlayer.position.x - collisionStart.x, followedPlayer.position.z - collisionStart.z)
if (collisionTravel < 1) throw new Error(`Collision probe did not move the player far enough: ${collisionTravel}`)
if (followedPlayer.staticClearance !== null && followedPlayer.staticClearance < -0.045) {
  throw new Error(`Player penetrates a static collider after movement: ${followedPlayer.staticClearance}`)
}
if (typeof followedPlayer.dynamicClearance !== 'number' || followedPlayer.dynamicClearance < -0.025) {
  throw new Error(`Player penetrates another character after movement: ${followedPlayer.dynamicClearance}`)
}

const petStressPlaced = await pageA.evaluate(() => {
  const scene = window.__virtualPetWorldScene
  const player = scene.players.get(scene.localPlayerId)
  player.group.position.set(0, 0, 8.8)
  player.target.copy(player.group.position)
  scene.resolveActorPosition(player.id, player.group.position, player.collisionRadius)
  return scene.debugMovePetBehind(10)
})
if (!petStressPlaced) throw new Error('Could not place the local pet for catch-up testing.')
const stressedPet = await pageA.evaluate(() => window.__virtualPetWorldScene.debugState().pets.find(pet => pet.local))
if (stressedPet.teleportCount !== 0) throw new Error(`Pet teleport counter was not zero before stress: ${stressedPet.teleportCount}`)
let boostedPet = null
let recoveredPet = null
let recoveryFailure = null
for (let attempt = 0; attempt < 3 && !recoveredPet; attempt++) {
  if (attempt > 0) await pageA.evaluate(distance => window.__virtualPetWorldScene.debugMovePetBehind(distance), 9 + attempt * 2)
  try {
    await pageA.waitForFunction(() => {
      const pet = window.__virtualPetWorldScene?.debugState().pets.find(item => item.local)
      return pet && pet.catchUpBoost > 1.15
    }, null, { timeout: testTimeout(12000) })
    if (!boostedPet) boostedPet = await pageA.evaluate(() => window.__virtualPetWorldScene.debugState().pets.find(pet => pet.local))
    await pageA.waitForFunction(() => {
      const pet = window.__virtualPetWorldScene?.debugState().pets.find(item => item.local)
      return pet && pet.distanceToTarget < 4.6
    }, null, { timeout: testTimeout(15000) })
    recoveredPet = await pageA.evaluate(() => window.__virtualPetWorldScene.debugState().pets.find(pet => pet.local))
  } catch {
    recoveryFailure = await pageA.evaluate(() => window.__virtualPetWorldScene.debugState().pets.find(pet => pet.local))
  }
}
if (!boostedPet || !recoveredPet) throw new Error(`Pet catch-up recovery failed after three placements: ${JSON.stringify({ boostedPet, recoveredPet, recoveryFailure })}`)
if (recoveredPet.teleportCount !== 0) throw new Error(`Pet used a teleport instead of catch-up movement: ${recoveredPet.teleportCount}`)
if (boostedPet.catchUpBoost <= 1.15) throw new Error(`Pet catch-up speed was not exercised: ${boostedPet.catchUpBoost}`)

const onlineBefore = Number((await pageA.locator('body').innerText()).match(/(\d+) online/)?.[1])
if (!Number.isFinite(onlineBefore) || onlineBefore < 1) throw new Error('Could not read the initial online count.')

const browserB = await launchChromium(chromium)
const contextB = await browserB.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 })
await contextB.addInitScript(() => {
  Object.defineProperty(navigator, 'webdriver', { get: () => false })
  Object.defineProperty(document, 'visibilityState', { get: () => 'visible' })
  Object.defineProperty(document, 'hidden', { get: () => false })
})
const pageB = await contextB.newPage()
watch(pageB, 'B')
await enter(pageB, 'Noah QA')
await pageA.waitForTimeout(testTimeout(1200))
try {
  await pageA.waitForFunction(expected => document.body.innerText.includes(`${expected} online`), onlineBefore + 1, { timeout: testTimeout(8000) })
} catch (error) {
  const body = await pageA.locator('body').innerText().catch(() => '')
  console.error('Online-count diagnostic:', body.slice(0, 1500))
  throw error
}
const onlineText = await pageA.locator('body').innerText()
if (!onlineText.includes(`${onlineBefore + 1} online`)) throw new Error(`Expected the second live tab to raise online count from ${onlineBefore} to ${onlineBefore + 1}. Body: ${onlineText.slice(0, 500)}`)

// Move one client to the activity hub, then interact with the closest companion.
await pageA.getByTitle('Open map (M)').click()
await pageA.getByRole('dialog', { name: 'Virtual Pet world map' }).waitFor({ state: 'visible' })
await capture(pageA, '03-map.png')
await pageA.getByRole('button', { name: 'Travel to Fetch field' }).click()
await pageA.waitForTimeout(testTimeout(900))
await pageB.bringToFront()
await pageB.waitForTimeout(testTimeout(300))
await pageB.getByTitle('Open map (M)').click()
await pageB.getByRole('dialog', { name: 'Virtual Pet world map' }).waitFor({ state: 'visible' })
await pageB.getByRole('button', { name: 'Travel to Fetch field' }).click()
await pageB.waitForTimeout(testTimeout(1200))
await pageA.bringToFront()
await pageA.waitForTimeout(testTimeout(1200))
let approachDistance = Number.POSITIVE_INFINITY
for (let attempt = 0; attempt < 6 && approachDistance > 4.0; attempt++) {
  approachDistance = await pageA.evaluate(() => {
    const scene = window.__virtualPetWorldScene
    const state = scene.debugState()
    const local = state.players.find(player => player.local)
    const remotePets = state.pets.filter(pet => pet.remote && pet.ownerName === 'Noah QA')
    if (!local || !remotePets.length) return Number.POSITIVE_INFINITY
    const nearest = remotePets.reduce((best, pet) => {
      const distance = Math.hypot(pet.position.x - local.position.x, pet.position.z - local.position.z)
      return distance < best.distance ? { distance, pet } : best
    }, { distance: Number.POSITIVE_INFINITY, pet: remotePets[0] })
    if (nearest.distance > 4.2) {
      const dx = nearest.pet.position.x - local.position.x
      const dz = nearest.pet.position.z - local.position.z
      scene.cameraYaw = Math.atan2(-dx, -dz)
    }
    return nearest.distance
  })
  if (approachDistance <= 4.0) break
  await pageA.keyboard.down('w')
  await pageA.waitForTimeout(testTimeout(550))
  await pageA.keyboard.up('w')
  await pageA.waitForTimeout(testTimeout(180))
}
try {
  await pageA.waitForFunction(() => {
    const scene = window.__virtualPetWorldScene
    if (!scene) return false
    const state = scene.debugState()
    const local = state.players.find(player => player.local)
    if (!local) return false
    return state.pets.some(pet => pet.remote && pet.ownerName === 'Noah QA' && Math.hypot(pet.position.x - local.position.x, pet.position.z - local.position.z) < 4.8)
  }, null, { timeout: testTimeout(20000) })
} catch {
  const state = await pageA.evaluate(() => window.__virtualPetWorldScene.debugState())
  const local = state.players.find(player => player.local)
  const remotePets = state.pets
    .filter(pet => pet.remote)
    .map(pet => ({ name: pet.name, distance: Math.hypot(pet.position.x - local.position.x, pet.position.z - local.position.z) }))
  const remotePlayers = state.players
    .filter(player => player.remote)
    .map(player => ({ name: player.name, distance: Math.hypot(player.position.x - local.position.x, player.position.z - local.position.z) }))
  const peerState = await pageB.evaluate(() => {
    const peer = window.__virtualPetWorldScene?.debugState()
    const localPeer = peer?.players.find(player => player.local)
    return peer && localPeer ? {
      localPlayerId: peer.localPlayerId,
      remoteSessions: peer.remoteSessions,
      localPosition: localPeer.position,
      zoneId: localPeer.zoneId,
      players: peer.players.map(player => ({ name: player.name, remote: player.remote, zoneId: player.zoneId, position: player.position })),
    } : null
  }).catch(() => null)
  throw new Error(`Remote pet did not approach within 4.8m: ${JSON.stringify({ remotePets, remotePlayers, remoteSessions: state.remoteSessions, peerState })}`)
}
await capture(pageA, '04-play-garden.png')
const interactionView = await pageA.evaluate(() => window.__virtualPetWorldScene.debugState())
if (interactionView.firstPersonOccluders !== 0) {
  throw new Error(`A remote player clips into the first-person camera: ${JSON.stringify({ occluders: interactionView.firstPersonOccluders, nearest: interactionView.minVisibleRemotePlayerDistance })}`)
}

await pageA.getByTestId('world-nearby-button').click()
const nearbyPanel = pageA.locator('aside').filter({ hasText: 'Nearby souls' })
await nearbyPanel.waitFor({ state: 'visible', timeout: testTimeout(5000) })
const remotePet = nearbyPanel.getByRole('button').filter({ hasText: 'with Noah QA' }).first()
await remotePet.waitFor({ state: 'visible', timeout: testTimeout(5000) }).catch(() => undefined)
if (!(await remotePet.count())) throw new Error(`The remote player pet did not appear in the nearby list: ${(await nearbyPanel.innerText()).slice(0, 800)}`)
await remotePet.click()
const selectedCard = pageA.locator('aside').filter({ hasText: 'Nearby companion' })
await selectedCard.waitFor({ state: 'visible', timeout: testTimeout(10000) })
const selectedText = await selectedCard.innerText()
if (!selectedText.includes('Ready to say hello')) throw new Error(`Closest companion was not within interaction range: ${selectedText}`)
await capture(pageA, '05-selected.png')
const petButton = selectedCard.getByRole('button', { name: 'Pet', exact: true })
for (let attempt = 0; attempt < 30; attempt++) {
  if (await petButton.isEnabled()) break
  await pageA.waitForTimeout(testTimeout(250))
}
if (!(await petButton.isEnabled())) throw new Error(`Remote companion stayed busy: ${selectedText}`)
await petButton.click()
await pageA.getByText(/You gently pet/i).first().waitFor({ state: 'visible' })
await pageA.waitForFunction(() => window.__virtualPetWorldScene?.debugState().players.find(player => player.local)?.activeClip === 'Pet', null, { timeout: testTimeout(2500) })
await pageA.waitForTimeout(testTimeout(450))
await capture(pageA, '06-interaction.png')
await selectedCard.getByRole('button', { name: 'Close selection' }).click()

// Cross-tab world chat.
await pageA.getByRole('button', { name: /Open chat|^Chat$/i }).first().click()
await pageA.getByRole('button', { name: 'World', exact: true }).click()
await pageA.getByRole('button', { name: 'Hello!' }).click()
await pageB.getByRole('button', { name: /Open chat|^Chat$/i }).first().click()
await pageB.getByRole('button', { name: 'World', exact: true }).click()
await pageB.waitForTimeout(testTimeout(1000))
const chatTextB = await pageB.locator('body').innerText()
if (!chatTextB.includes('Mia QA') || !chatTextB.includes('Hello!')) throw new Error('Cross-tab world chat did not arrive in the second world tab.')
await pageA.waitForFunction(() => {
  const state = window.__virtualPetWorldScene.debugState()
  return state.speeches.length > 0 && state.players.find(player => player.local)?.activeClip === 'Speak'
}, null, { timeout: testTimeout(4000) })
const speechState = await pageA.evaluate(() => window.__virtualPetWorldScene.debugState())
if (!speechState.speeches.length) throw new Error('The 3D speech bubble was not created for the speaking player.')
if (speechState.players.find(player => player.local)?.activeClip !== 'Speak') throw new Error('The Speak Blender animation did not activate for local chat.')
await capture(pageB, '07-chat.png')

// Cross-tab weather update. The server may retain weather between test runs,
// so derive the expected next state from the current HUD label.
const weatherButton = pageB.getByTitle(/Weather:/)
const weatherTitle = await weatherButton.getAttribute('title')
const weatherLabels = ['Clear afternoon', 'Golden hour', 'Soft rain', 'Lantern night']
const weatherModes = ['day', 'sunset', 'rain', 'night']
const currentWeatherIndex = weatherLabels.findIndex(label => weatherTitle?.includes(label))
if (currentWeatherIndex < 0) throw new Error(`Could not read current weather from: ${weatherTitle}`)
const expectedWeather = weatherLabels[(currentWeatherIndex + 1) % weatherLabels.length]
const expectedWeatherMode = weatherModes[(currentWeatherIndex + 1) % weatherModes.length]
await weatherButton.click()
await pageB.getByText(expectedWeather, { exact: false }).first().waitFor({ state: 'visible', timeout: testTimeout(8000) }).catch(() => undefined)
const weatherTextB = await pageB.locator('body').innerText()
if (!weatherTextB.includes(expectedWeather)) throw new Error(`Weather change ${expectedWeather} did not synchronize to the other world tab: ${weatherTextB.slice(0, 500)}`)

await pageA.evaluate(() => window.__virtualPetWorldScene.setWeather('rain'))
const rainState = await pageA.evaluate(() => window.__virtualPetWorldScene.debugState())
if (!rainState.environment.rainVisible || !rainState.environment.splashesVisible || rainState.environment.firefliesVisible) {
  throw new Error(`Rain weather did not enable the expected effects: ${JSON.stringify(rainState.environment)}`)
}
if (rainState.environment.rainTexture !== 'rain-streak' || rainState.environment.splashTexture !== 'rain-splash-ring') {
  throw new Error(`Rain effects are missing streak and splash textures: ${JSON.stringify(rainState.environment)}`)
}
if (typeof rainState.environment.fogFar !== 'number' || rainState.environment.fogFar > 130) throw new Error(`Rain fog distance is invalid: ${rainState.environment.fogFar}`)
await pageA.keyboard.press('Escape')
await pageA.waitForTimeout(testTimeout(550))
await capture(pageA, '09-rain.png')
await pageA.evaluate(() => window.__virtualPetWorldScene.setWeather('night'))
const nightState = await pageA.evaluate(() => window.__virtualPetWorldScene.debugState())
if (!nightState.environment.firefliesVisible || nightState.environment.rainVisible) {
  throw new Error(`Night weather did not switch to the expected effects: ${JSON.stringify(nightState.environment)}`)
}
if (nightState.environment.lampIntensity < 1.5 || nightState.environment.sunIntensity > 1.15 || nightState.environment.poiRings !== 30) {
  throw new Error(`Night lighting or POI coverage is invalid: ${JSON.stringify(nightState.environment)}`)
}
if (nightState.environment.ambientResidents < 7) throw new Error(`Static ambient residents are missing: ${nightState.environment.ambientResidents}`)
await pageA.evaluate(mode => window.__virtualPetWorldScene.setWeather(mode), expectedWeatherMode)

// Shared fetch activity visible in both tabs.
await pageA.getByRole('button', { name: /Start fetch challenge/i }).click()
await pageB.getByText('Fetch with friends').waitFor({ state: 'visible', timeout: testTimeout(8000) }).catch(() => undefined)
const activityTextB = await pageB.locator('body').innerText()
if (!activityTextB.includes('Fetch with friends')) throw new Error('Shared fetch challenge did not synchronize to tab B.')
await pageA.getByRole('button', { name: /Throw the shared ball/i }).click()
await pageB.getByText(/score 1/i).first().waitFor({ state: 'visible', timeout: testTimeout(8000) }).catch(() => undefined)
const activityTextA = await pageA.locator('body').innerText()
if (!activityTextA.includes('score 1')) throw new Error('Fetch challenge score did not update after throwing the ball.')
await capture(pageA, '08-activity.png')
const motionState = await pageA.evaluate(() => window.__virtualPetWorldScene.debugState())
const motionPet = motionState.pets.find(pet => pet.local)
if (!motionPet || motionPet.microActionCount < 1) throw new Error(`Pet micro-actions never triggered: ${JSON.stringify(motionPet)}`)

const petLinkAudit = await pageA.evaluate(async speciesList => {
  const scene = window.__virtualPetWorldScene
  const pet = [...scene.pets.values()].find(candidate => candidate.isLocal)
  if (!pet) return []
  const original = { ...pet.custom }
  const results = []
  for (const species of speciesList) {
    scene.setPetCustom({ ...original, species })
    const deadline = performance.now() + 7000
    let matched = false
    while (performance.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 60))
      const state = scene.debugState().pets.find(candidate => candidate.local)
      if (state?.visualSpecies === species && state.animated && state.joints?.meshes > 0) {
        matched = true
        break
      }
    }
    const state = scene.debugState().pets.find(candidate => candidate.local)
    results.push({
      species,
      matched,
      visualSpecies: state?.visualSpecies,
      meshes: state?.joints?.meshes ?? 0,
      motionStyle: state?.motionProfile?.style,
      speedMultiplier: state?.motionProfile?.speedMultiplier,
      hiddenHomeParts: state?.joints?.hiddenHomeParts,
    })
  }
  scene.setPetCustom(original)
  return results
}, ['Fox', 'Bear', 'Rabbit', 'Chubby', 'Calico', 'Bunny', 'Boo', 'Wisp', 'Axolotl', 'Bitsy', 'MochiOrange', 'MochiCalico', 'MochiCocoa', 'MochiCheeseMouse', 'MochiSilverMouse', 'MochiBerryMouse', 'MochiSamoyed', 'MochiCorgi', 'MochiCocoaPup', 'MochiLopBunny', 'MochiSnowBunny', 'MochiCreamBunny'])
const failedPetLinks = petLinkAudit.filter(result => !result.matched || result.visualSpecies !== result.species)
if (failedPetLinks.length) throw new Error(`Home-to-World pet identity failed: ${JSON.stringify(failedPetLinks)}`)
const motionStyles = [...new Set(petLinkAudit.map(result => result.motionStyle))]
if (motionStyles.length < 6 || petLinkAudit.some(result => !result.motionStyle || result.speedMultiplier <= 0)) {
  throw new Error(`Per-species movement profiles failed: ${JSON.stringify(petLinkAudit)}`)
}
const chubbyLink = petLinkAudit.find(result => result.species === 'Chubby')
if (!chubbyLink?.hiddenHomeParts) throw new Error(`Home-only pillow leaked into World: ${JSON.stringify(chubbyLink)}`)
const finalCollisionAudit = await pageA.evaluate(() => window.__virtualPetWorldScene.debugCollisionAudit())
if (finalCollisionAudit.staticPenetrations.length || finalCollisionAudit.dynamicPenetrations.length || finalCollisionAudit.waypointPenetrations.length || finalCollisionAudit.boundsPenetrations.length) {
  throw new Error(`Final collision audit failed after multiplayer movement: ${JSON.stringify(finalCollisionAudit)}`)
}
await pageB.close()
await browserB.close()
const capture4k = await pageA.evaluate(async () => {
  const scene = window.__virtualPetWorldScene
  const dataUrl = scene.capture4k()
  const image = new Image()
  image.src = dataUrl
  await image.decode()
  return { width: image.naturalWidth, height: image.naturalHeight, characters: dataUrl.length }
})
if (capture4k.width < 3840 || capture4k.height < 2160) {
  throw new Error(`4K world capture failed: ${JSON.stringify(capture4k)}`)
}

if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)
console.log(JSON.stringify({
  ok: true,
  outputDir,
  quality: {
    colliders: firstView.colliders,
    playerFootHeight: localPlayer.lowestFootHeight,
    petFootHeight: localPet.lowestFootHeight,
    playerJoints: localPlayer.joints,
    petJoints: localPet.joints,
    collisionTravel,
    finalStaticClearance: followedPlayer.staticClearance,
    collisionAudit,
    collisionProbe,
    finalCollisionAudit,
    foundationAudits,
    architectureDetails,
    residentMotion: {
      movingResidents: movingResidents.length,
      gaitResidents: gaitResidents.length,
      animatedWalkSamples: residentMotionAudit.animatedWalkSamples,
      fallbackWalkSamples: residentMotionAudit.fallbackWalkSamples,
      pausedSlides: residentMotionAudit.pausedSlides,
      motionCollision: residentMotionAudit.motionCollision,
    },
    rainFogFar: rainState.environment.fogFar,
    nightLampIntensity: nightState.environment.lampIntensity,
    nightPoiRings: nightState.environment.poiRings,
    petMicroActions: motionPet.microActionCount,
    ambientResidents: nightState.environment.ambientResidents,
    trees: nightState.environment.trees,
    clouds: nightState.environment.clouds,
    cloudPuffs: nightState.environment.cloudPuffs,
    cloudVariants: nightState.environment.cloudVariants,
    foliage: nightState.environment.foliage,
    firstPersonHands: firstView.firstPersonHands,
    textureResolution: nightState.environment.textureResolution,
    shadowMapSize: nightState.environment.shadowMapSize,
    windGustSpawned: windAudit.spawned,
    windLeavesActive: windAudit.active,
    waterRipples: nightState.environment.waterRipples,
    waterDepthLayer: nightState.environment.waterDepthLayer,
    waterOpacity: nightState.environment.waterOpacity,
    environmentProbe: nightState.environment.environmentProbe,
    environmentProbeBakes: nightState.environment.environmentProbeBakes,
    capture4k,
    externalProps: firstView.externalProps,
    fantasyForest,
    heroTreeLodPolicy: firstView.heroTreeLodPolicy,
    externalLods: {
      near: externalLodsNearHero,
      mid: externalLodsMidHero,
      far: externalLodsFar,
      fallback: externalLodsWithoutImpostor,
    },
    petLinkSpecies: petLinkAudit.length,
    petMotionStyles: motionStyles,
    seatInteraction: seatAudit,
    seatInteractionFallback,
    homePadMeshes,
    surfaceDetail: firstView.environment.surfaceDetail,
    petCameraDistance: followedPet.distanceToCamera,
    petCatchUpBoost: boostedPet.catchUpBoost,
    petTeleportCount: recoveredPet.teleportCount,
    inputLatencyMs,
    inEngineInputLatencyMs: followStateInputLatency,
    footReferenceDrift,
    jump: jumpState,
    remoteApproachDistance: approachDistance,
    finalPetStaticClearance: followedPet.staticClearance,
    renderPixelRatio: followState.renderPixelRatio,
    frameTimeMs: followState.frameTimeMs,
  },
  screenshots: [
    '00-home.png',
    '01-entry.png',
    '02-world.png',
    '03-map.png',
    '04-play-garden.png',
    '05-selected.png',
    '06-interaction.png',
    '07-chat.png',
    '08-activity.png',
    '09-rain.png',
  ],
}, null, 2))
await browser.close()
