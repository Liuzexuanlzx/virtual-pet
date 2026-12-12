import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { dryHabitatPosition, habitats, habitatColliders, habitatSurfaceAt, habitatWaterAt } from '../../server/doodle-habitats.mjs'
import { travelPointFor } from '../../server/world-travel.mjs'
import { canPetSwim, swimAreaAt, swimAreas } from '../../server/world-water.mjs'
import { petCollisionRadius, PLAYER_COLLISION_RADIUS } from '../../server/actor-collision.mjs'
import { buildWorldDoodleHabitats } from './worldDoodleHabitats'
import { applyStorybookRenderer, STORYBOOK_ART } from './artDirection'
import type { Animal } from '../lib/doodle'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import {
  BOT_PLAYERS,
  WORLD_BOUNDS,
  WORLD_POIS,
  WORLD_ZONES,
  distance2D,
  poiById,
  zoneAt,
  type EmoteAction,
  type InteractionEvent,
  type MapEntity,
  type PeerPresence,
  type PetMood,
  type PetTravelMode,
  type PetWellbeing,
  type SeatInfo,
  type SelectedEntity,
  type Vec3,
  type WeatherMode,
  type WorldAction,
  type WorldSnapshot,
  type WorldViewMode,
} from '../world/worldData'
import type { InteractiveZoneId } from '../world/zoneInteractions'
import { buildPetRig, createRigAnim, disposeRig, tickWorldPetRig, type Rig, type RigAnim } from './pet'
import {
  buildWorldEnvironment,
  createHeartSprite,
  createLabelSprite,
  createPlayerAvatar,
  createSoftParticleSprite,
  createSpeechBubbleSprite,
  createWindLeafSprite,
  makeSoftShadow,
  standardMaterial,
  type PlayerAvatarParts,
  type WalkableSurface,
  type WorldEnvironment,
} from './worldBuilders'
import type { PetCustom, RenderQuality } from '../types/pet'
import { AnimatedWorldRig, loadAnimatedPlayer, type PetMicroAction } from './worldAssets'
import { wellbeingForCustom } from '../world/petWellbeing'
import { FirstPersonView } from './firstPersonView'
import { auditSurfaceMaterials } from './surfaceDetail'
import { swapStaticShellWithBakedGlb } from './bakedScenes'
import { CollisionGrid } from './collision'
import { NavigationGrid } from './navigation'
import { petMotionFor, PET_ACTION_LIBRARY } from './petMotion'
import {
  createAmbientTreeBillboards,
  createHeroTreeImpostor,
  createVampireHunterForest,
  HERO_TREE_LOD,
  loadAndPlaceVillageBuildings,
  loadExternalWorldProps,
  loadVampireHunterTrees,
  orientHeroTreeImpostor,
  placeExternalProp,
  updateAmbientTreeBillboards,
  type ExternalWorldPropRole,
  type ExternalWorldProps,
} from './worldProps'

interface WorldSceneOptions {
  sessionId: string
  playerName: string
  playerColor: string
  petCustom: PetCustom
  petWellbeing: PetWellbeing
  reduced: boolean
  renderQuality: RenderQuality
  viewMode: WorldViewMode
  initialPlayerPosition?: Vec3
  initialPetPosition?: Vec3
  initialZoneId?: string
  onSnapshot?: (snapshot: WorldSnapshot) => void
  onSelect?: (entity: SelectedEntity | null) => void
  onZoneChange?: (zoneId: string) => void
}

interface ExternalHeroTreeLod {
  role: 'heroTree'
  high: THREE.Object3D
  mid: THREE.Mesh | null
  fallback: THREE.Object3D
}

interface NavState {
  path: THREE.Vector3[]
  goal: THREE.Vector3 | null
  replanAt: number
  stuckFor: number
}

interface BotMotionState {
  targetWaypoint: number
  pauseUntil: number
  pauseAfterTarget: boolean
  pauseAction: WorldAction
  speed: number
  strideLength: number
  blockedFor: number
  lastDistance: number
  navigation: NavState
}

interface PlayerEntity {
  id: string
  name: string
  color: string
  group: THREE.Group
  avatar: PlayerAvatarParts
  label: THREE.Sprite
  shadow: THREE.Mesh
  target: THREE.Vector3
  zoneId: string
  action: WorldAction
  isLocal: boolean
  isRemote: boolean
  actionUntil: number
  walkPhase: number
  footstepAt: number
  lookPhase: number
  animated?: AnimatedWorldRig
  assetStatus: 'idle' | 'loading' | 'loaded' | 'failed'
  animationDebt: number
  steerOffset: number
  remoteFrom: THREE.Vector3
  remoteTo: THREE.Vector3
  remoteStartedAt: number
  remoteDuration: number
  lastPresenceAt: number
  collisionRadius: number
  seatedSeat: SeatInfo | null
  botMotion?: BotMotionState
}

interface PetEntity {
  id: string
  ownerId: string
  ownerName: string
  name: string
  custom: PetCustom
  group: THREE.Group
  model: THREE.Group
  label: THREE.Sprite
  shadow: THREE.Mesh
  rig: Rig
  anim: RigAnim
  target: THREE.Vector3
  zoneId: string
  mood: PetMood
  action: WorldAction
  allowPetting: boolean
  isLocal: boolean
  isRemote: boolean
  busyUntil: number
  travelMode: PetTravelMode
  wanderAt: number
  wanderTarget: THREE.Vector3
  explorePauseUntil: number
  returnStartedAt: number
  locator: THREE.Sprite | null
  locatorUntil: number
  customKey: string
  footstepAt: number
  moodParticleAt: number
  microAction: PetMicroAction | 'none'
  microActionStartedAt: number
  microActionUntil: number
  nextMicroActionAt: number
  microActionCount: number
  catchUpBoost: number
  teleportCount: number
  aura: THREE.Mesh
  wellbeing: PetWellbeing
  animated?: AnimatedWorldRig
  accessory?: THREE.Group
  assetStatus: 'idle' | 'loading' | 'loaded' | 'failed'
  animationDebt: number
  steerOffset: number
  remoteFrom: THREE.Vector3
  remoteTo: THREE.Vector3
  remoteStartedAt: number
  remoteDuration: number
  lastPresenceAt: number
  collisionRadius: number
  navigation: NavState
}

interface SpriteEffect {
  sprite: THREE.Sprite
  velocity: THREE.Vector3
  life: number
  ttl: number
  gravity: number
}

interface BallFlight {
  start: THREE.Vector3
  end: THREE.Vector3
  startedAt: number
  duration: number
}

interface WindLeaf {
  sprite: THREE.Sprite
  velocity: THREE.Vector3
  spin: number
  flutter: number
  life: number
  ttl: number
  baseScale: number
}

function vec(position: Vec3) {
  return new THREE.Vector3(position.x, position.y, position.z)
}

function plain(position: THREE.Vector3): Vec3 {
  return { x: position.x, y: position.y, z: position.z }
}

function disableCastShadows(root: THREE.Object3D) {
  root.traverse(object => {
    if ((object as THREE.Mesh).isMesh) object.castShadow = false
  })
}

// Keep the arrival crescent clear of the fountain plinth and the four plaza
// benches. The old full ring could place a player directly behind a bench.
const SPAWN_POINTS = [
  [-1.5, 5.0], [-0.5, 5.0], [0.5, 5.0], [1.5, 5.0],
  [-1.5, 5.8], [-0.5, 5.8], [0.5, 5.8], [1.5, 5.8],
  [-1.5, 6.6], [-0.5, 6.6], [0.5, 6.6], [1.5, 6.6],
].map(([x, z]) => new THREE.Vector3(x, 0, z))

function spawnPointFor(sessionId: string) {
  return SPAWN_POINTS[hashId(sessionId) % SPAWN_POINTS.length].clone()
}

function firstPersonCompanionPoint(playerPosition: THREE.Vector3, cameraYaw: number, forward: number, right: number) {
  const heading = new THREE.Vector3(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw))
  const shoulder = new THREE.Vector3(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw))
  return playerPosition.clone().addScaledVector(heading, forward).addScaledVector(shoulder, right).setY(0)
}

const Y_AXIS = new THREE.Vector3(0, 1, 0)
const FIRST_PERSON_REMOTE_PLAYER_HIDE_DISTANCE = 1.55
const FIRST_PERSON_PET_HIDE_DISTANCE = 3.7
const FIRST_PERSON_PET_FORWARD = 4.05
const FIRST_PERSON_PET_RIGHT = 1.65
const PET_LOCATOR_RETURN_GRACE_MS = 2500
const DETAILED_PLAYER_BUDGET = 6
const DETAILED_PET_BUDGET = 10
const PLAYER_DETAIL_RADIUS = 24
const PET_DETAIL_RADIUS = 30
const ACTOR_VISIBLE_RADIUS = 34
const PLAYER_JUMP_SPEED = 6
const PLAYER_GRAVITY = 14.5
function petActionClip(action: string) {
  if (action === 'walk') return 'Walk'
  if (action === 'run' || action === 'fetch' || action === 'throw') return 'Run'
  if (action === 'play') return 'Play'
  if (action === 'pet') return 'Pet'
  if (action === 'dance' || action === 'cheer') return 'Dance'
  if (action === 'point') return 'Beg'
  if (action === 'trick') return 'Spin'
  if (action === 'sleep') return 'Sleep'
  if (action === 'speak') return 'Speak'
  return 'Idle'
}

function petRigReady(rig: Rig) {
  return !rig.chubby || rig.body.children.length > 0
}

function petRigAudit(rig: Rig) {
  let meshes = 0
  let bones = 0
  rig.root.traverse((object) => {
    if ((object as THREE.Mesh).isMesh) meshes++
    if (object.type === 'Bone') bones++
  })
  return {
    source: 'home-model',
    meshes,
    boneCount: bones,
    eyes: rig.eyes.length,
    ears: rig.ears.length,
    tails: rig.tail ? 1 : 0,
    chubby: !!rig.chubby,
    hiddenHomeParts: rig.root.userData.homeOnlyPartsHidden ?? false,
    frame: rig.frame ?? null,
  }
}

function frameRateAlpha(rate: number, dt: number) {
  return 1 - Math.exp(-rate * dt)
}

function angleLerp(current: number, target: number, alpha: number) {
  let delta = ((target - current + Math.PI * 3) % (Math.PI * 2)) - Math.PI
  if (Math.abs(delta) > Math.PI) delta -= Math.sign(delta) * Math.PI * 2
  return current + delta * alpha
}

function hashId(value: string) {
  let hash = 0
  for (let i = 0; i < value.length; i++) hash = (hash * 31 + value.charCodeAt(i)) >>> 0
  return hash
}

const BOT_PAUSE_ACTIONS: WorldAction[] = ['idle', 'idle', 'wave', 'point']
const STATIC_COLLISION_SKIN = 0.08
const DYNAMIC_COLLISION_SKIN = 0.08

interface MotionCollisionAudit {
  samples: number
  movingSamples: number
  agents: number
  minStaticClearance: number | null
  minDynamicClearance: number | null
  penetrations: Array<{ id: string; name: string; type: 'player' | 'pet'; staticClearance: number | null; dynamicClearance: number | null }>
}

function petKey(custom: PetCustom) {
  return JSON.stringify([custom.name, custom.species, custom.color, custom.accessory, custom.accessoryColor, custom.size, custom.parts])
}

function disposeObject(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  const textures = new Set<THREE.Texture>()
  root.traverse(object => {
    const mesh = object as THREE.Mesh
    if (mesh.geometry) geometries.add(mesh.geometry)
    const material = (mesh as THREE.Mesh).material
    if (Array.isArray(material)) material.forEach(item => materials.add(item))
    else if (material) materials.add(material)
  })
  materials.forEach(material => {
    const record = material as THREE.Material & {
      map?: THREE.Texture
      emissiveMap?: THREE.Texture
      normalMap?: THREE.Texture
      alphaMap?: THREE.Texture
    }
    if (record.map) textures.add(record.map)
    if (record.emissiveMap) textures.add(record.emissiveMap)
    if (record.normalMap) textures.add(record.normalMap)
    if (record.alphaMap) textures.add(record.alphaMap)
  })
  geometries.forEach(item => item.dispose())
  materials.forEach(item => item.dispose())
  textures.forEach(item => item.dispose())
}

const CrispShader = {
  uniforms: {
    tDiffuse: { value: null },
    resolution: { value: new THREE.Vector2(1, 1) },
    amount: { value: 0.18 },
    saturation: { value: 1.04 },
    contrast: { value: 1.03 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 resolution;
    uniform float amount;
    uniform float saturation;
    uniform float contrast;
    varying vec2 vUv;
    void main() {
      vec2 texel = 1.0 / resolution;
      vec3 center = texture2D(tDiffuse, vUv).rgb;
      vec3 north = texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb;
      vec3 south = texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb;
      vec3 east = texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb;
      vec3 west = texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb;
      vec3 sharpened = center + (center * 4.0 - north - south - east - west) * amount;
      float luminance = dot(sharpened, vec3(0.2126, 0.7152, 0.0722));
      sharpened = mix(vec3(luminance), sharpened, saturation);
      sharpened = (sharpened - 0.5) * contrast + 0.5;
      gl_FragColor = vec4(clamp(sharpened, 0.0, 1.0), 1.0);
    }
  `,
}

const POI_CAMERA_YAW: Record<string, number> = {
  'lavender-farm': Math.PI / 2,
  'sunrise-terrace': -Math.PI / 2,
  'crystal-falls': 0,
  'jacaranda-station': -2.15,
  'spring-art-studio': 1.84,
  'autumn-maple-island': Math.PI / 2,
  'winter-hot-spring': 1.15,
  'sakura-waterside-room': 0,
}

const POI_CAMERA_DISTANCE: Record<string, number> = {
  'spring-art-studio': 14.2,
  'autumn-maple-island': 15,
  'winter-hot-spring': 12.8,
  'sakura-waterside-room': 12.8,
}

const POI_CAMERA_PITCH: Record<string, number> = {
  'spring-art-studio': 0.31,
  'autumn-maple-island': 0.3,
  'winter-hot-spring': 0.32,
  'sakura-waterside-room': 0.31,
}

export class WorldScene {
  private renderer: THREE.WebGLRenderer
  private composer: EffectComposer
  private bloom: UnrealBloomPass
  private sharpenPass: ShaderPass
  private scene = new THREE.Scene()
  private camera: THREE.PerspectiveCamera
  private clock = new THREE.Timer()
  private raf = 0
  private disposed = false
  private environment: WorldEnvironment
  private collisionGrid: CollisionGrid
  private navigationGrid: NavigationGrid
  private swimNavigationGrid: NavigationGrid
  private canvas: HTMLCanvasElement
  private options: WorldSceneOptions
  private players = new Map<string, PlayerEntity>()
  private pets = new Map<string, PetEntity>()
  private remoteSessions = new Set<string>()
  private selectionRing: THREE.Mesh
  private waypointRing: THREE.Mesh
  private effects: SpriteEffect[] = []
  private windLeaves: WindLeaf[] = []
  private nextWindGustAt = performance.now() + 7000
  private externalPropsStatus: 'idle' | 'loading' | 'loaded' | 'failed' | 'skipped-software-renderer' = 'idle'
  private storybookWaterMaterials = new Set<THREE.MeshStandardMaterial>()
  private externalPropCounts = {
    bench: 0,
    heroLamp: 0,
    heroRock: 0,
    heroTree: 0,
    seatingSet: 0,
    groundFern: 0,
    heroShrub: 0,
    groundGrass: 0,
    mossRock: 0,
    ambientTrees: 0,
  }
  private externalLods: ExternalHeroTreeLod[] = []
  private ambientTreeBillboards: THREE.InstancedMesh | null = null
  private detailedPlayerIds = new Set<string>()
  private detailedPetIds = new Set<string>()
  private speech = new Map<string, { sprite: THREE.Sprite; until: number }>()
  private ballFlight: BallFlight | null = null
  private companionBalls: (BallFlight & { ball: THREE.Object3D })[] = []
  private selectedId: string | null = null
  private lastZoneId = ''
  private keys = new Set<string>()
  private localVelocity = new THREE.Vector3()
  private verticalVelocity = 0
  private grounded = true
  private jumpBufferUntil = 0
  private coyoteUntil = 0
  private jumpHeld = false
  private jumpCutApplied = false
  private jumpCount = 0
  private jumpPeak = 0
  private landingImpact = 0
  private landingUntil = 0
  private landingCount = 0
  private correctionTargetPlayer: THREE.Vector3 | null = null
  private correctionTargetPet: THREE.Vector3 | null = null
  private correctionStartedAt = 0
  private correctionUntil = 0
  private inputStartedAt = 0
  private lastInputLatencyMs = 0
  private cameraYaw = Math.PI
  private cameraPitch = 0.48
  private lookPitch = 0
  private cameraDistance = 8.6
  private petFacing = new THREE.Vector3()
  private petSide = new THREE.Vector3()
  private visibilityProbe = new THREE.Vector3()
  private viewMode: WorldViewMode
  private firstPersonView: FirstPersonView
  private pointerLocked = false
  private suppressClick = false
  private localMoving = false
  private localRunning = false
  private localStrafe = 0
  private zonePropOpen: Record<InteractiveZoneId, boolean> = {
    'spring-art-studio': false,
    'jacaranda-station': false,
    'autumn-maple-island': true,
    'winter-hot-spring': false,
    'sakura-waterside-room': false,
  }
  private zonePropProgress: Record<InteractiveZoneId, number> = {
    'spring-art-studio': 0,
    'jacaranda-station': 0,
    'autumn-maple-island': 1,
    'winter-hot-spring': 0,
    'sakura-waterside-room': 0,
  }
  private walkBobPhase = 0
  private pointerId: number | null = null
  private pointerMoved = 0
  private pointerLastX = 0
  private pointerLastY = 0
  private pointerStartX = 0
  private pointerStartY = 0
  private localPlayerId: string
  private localPetId: string
  private fps = 60
  private fpsFrames = 0
  private fpsStartedAt = performance.now()
  private frameTimeSamples = new Float32Array(1800)
  private frameTimeSampleCursor = 0
  private frameTimeSampleCount = 0
  private motionCollisionAudit: MotionCollisionAudit = {
    samples: 0,
    movingSamples: 0,
    agents: 0,
    minStaticClearance: null,
    minDynamicClearance: null,
    penetrations: [],
  }
  private snapshotAt = 0
  private reduced: boolean
  private qualityMode: RenderQuality
  private blockedNames = new Set<string>()
  private qualityReduced = false
  private mobileDevice = false
  private softwareRenderer = false
  private resolutionScale = 1
  private qualityCeiling = 1
  private smoothedFps = 60
  private frameTimeMs = 16.7
  private lastResolutionChange = 0
  private lastLightAnchor = new THREE.Vector3(Number.POSITIVE_INFINITY, 0, Number.POSITIVE_INFINITY)
  private staticPointLights: Array<{ light: THREE.PointLight; bounds: THREE.Sphere }> = []
  private readonly camRight = new THREE.Vector3()
  private readonly camForward = new THREE.Vector3()
  private readonly camEye = new THREE.Vector3()
  private readonly camTarget = new THREE.Vector3()
  private readonly camDesired = new THREE.Vector3()
  private readonly camOffset = new THREE.Vector3()
  private shadowMapSize = 1024
  private lastShadowRefresh = 0
  private lastShadowAnchor = new THREE.Vector3(Number.POSITIVE_INFINITY, 0, Number.POSITIVE_INFINITY)
  private shadowRefreshDirty = true
  private viewWidth = 1
  private viewHeight = 1
  private windStrength = 0.45
  private currentWeather: WeatherMode = 'day'
  private environmentProbe: THREE.WebGLCubeRenderTarget | null = null
  private environmentProbeCamera: THREE.CubeCamera | null = null
  private environmentProbeDirty = true
  private environmentProbeBakes = 0
  private lastEnvironmentProbeBake = -5000
  private sceneWarmupPasses = 0
  private sceneWarmupDurationMs = 0
  private frameCounter = 0
  private initTimings: Record<string, number> = {}
  private readonly doodleHabitats: ReturnType<typeof buildWorldDoodleHabitats>

  constructor(canvas: HTMLCanvasElement, options: WorldSceneOptions) {
    this.canvas = canvas
    this.clock.connect(document)
    this.options = options
    this.localPlayerId = options.sessionId
    this.localPetId = `pet-${options.sessionId}`
    this.viewMode = options.viewMode
    this.qualityMode = options.renderQuality
    this.cameraYaw = this.viewMode === 'first' ? 0 : Math.PI
    const automationQuality = navigator.webdriver === true
    this.mobileDevice = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    this.reduced = options.reduced || automationQuality || this.mobileDevice
    const devicePixelRatio = window.devicePixelRatio || 1
    this.qualityCeiling = automationQuality || this.qualityMode === 'performance'
      ? 1
      : this.mobileDevice
        ? Math.min(1.25, Math.max(1, devicePixelRatio))
        : Math.min(1.5, Math.max(1, devicePixelRatio))
    this.resolutionScale = this.qualityMode === 'performance' ? 0.82 : this.mobileDevice ? 0.9 : 1
    this.qualityReduced = this.qualityMode === 'performance' || this.mobileDevice
    this.shadowMapSize = this.qualityMode === 'performance' || this.mobileDevice ? 512 : 1024

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: this.qualityMode !== 'performance' && !automationQuality && !this.mobileDevice && devicePixelRatio <= 1.25,
      powerPreference: 'high-performance',
    })
    this.renderer.setPixelRatio(this.qualityCeiling)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.shadowMap.needsUpdate = true
    applyStorybookRenderer(this.renderer, STORYBOOK_ART.lighting.exposure)

    const gl = this.renderer.getContext()
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info')
    const rendererName = String(
      (debugInfo && gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || '',
    )
    this.softwareRenderer = /swiftshader|llvmpipe|software rast|mesa offscreen/i.test(rendererName)
    if (this.softwareRenderer) {
      this.mobileDevice = true
      this.reduced = true
      this.qualityReduced = true
      this.resolutionScale = 0.72
      this.shadowMapSize = 256
      this.lastEnvironmentProbeBake = performance.now() + 6000
    }

    this.camera = new THREE.PerspectiveCamera(this.viewMode === 'first' ? 62 : 48, 1, 0.08, 260)
    this.camera.position.set(0, 1.65, 6)
    this.scene.add(this.camera)
    this.firstPersonView = new FirstPersonView(options.playerColor)
    this.firstPersonView.group.visible = this.viewMode === 'first'
    this.camera.add(this.firstPersonView.group)
    this.scene.background = new THREE.Color(STORYBOOK_ART.palette.sky)
    this.scene.fog = new THREE.Fog(STORYBOOK_ART.palette.sky, 52, 168)
    const startedAt = performance.now()
    this.environment = buildWorldEnvironment(this.scene)
    this.environment.root.traverse(object => {
      const mesh = object as THREE.Mesh
      if (!mesh.isMesh) return
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const material of materials) {
        if (material.userData.storybookWater === true) this.storybookWaterMaterials.add(material as THREE.MeshStandardMaterial)
      }
    })
    this.environment.colliders.push(...habitatColliders)
    this.doodleHabitats = buildWorldDoodleHabitats(this.scene, this.camera, (x, z) => this.groundHeightAt(x, z))
    this.initTimings.environment = Math.round(performance.now() - startedAt)
    this.environment.root.traverse(object => {
      if (!(object instanceof THREE.PointLight) || object.distance <= 0) return
      const center = object.getWorldPosition(new THREE.Vector3())
      this.staticPointLights.push({ light: object, bounds: new THREE.Sphere(center, object.distance) })
    })
    if (this.qualityMode === 'performance' || this.mobileDevice) this.environment.sun.shadow.mapSize.set(this.softwareRenderer ? 256 : 512, this.softwareRenderer ? 256 : 512)
    this.collisionGrid = new CollisionGrid(this.environment.colliders)
    this.navigationGrid = new NavigationGrid(this.environment.colliders, this.environment.surfaces)
    this.swimNavigationGrid = new NavigationGrid(this.environment.colliders, this.environment.surfaces, 1.5, true)
    this.initTimings.navigation = Math.round(performance.now() - startedAt)
    this.loadBakedZoneScenes()
    if (!this.softwareRenderer) this.loadExternalProps()
    else this.externalPropsStatus = 'skipped-software-renderer'

    this.composer = new EffectComposer(this.renderer)
    this.composer.setPixelRatio(this.qualityCeiling)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), this.reduced ? 0.04 : 0.11, 0.28, 0.94)
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
    this.sharpenPass = new ShaderPass(CrispShader)
    this.sharpenPass.uniforms.amount.value = this.reduced ? 0.1 : 0.24
    this.composer.addPass(this.sharpenPass)
    this.sharpenPass.enabled = !this.qualityReduced && this.qualityMode !== 'performance'
    this.bloom.enabled = !this.reduced && !this.qualityReduced && this.qualityMode !== 'performance'
    this.initTimings.composer = Math.round(performance.now() - startedAt)

    this.selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(0.58, 0.74, 40),
      new THREE.MeshBasicMaterial({ color: '#fff0a8', transparent: true, opacity: 0.92, side: THREE.DoubleSide }),
    )
    this.selectionRing.rotation.x = -Math.PI / 2
    this.selectionRing.visible = false
    this.selectionRing.renderOrder = 4
    this.scene.add(this.selectionRing)

    this.waypointRing = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.16, 42),
      new THREE.MeshBasicMaterial({ color: '#f4cb65', transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
    )
    this.waypointRing.rotation.x = -Math.PI / 2
    this.waypointRing.visible = false
    this.waypointRing.renderOrder = 3
    this.scene.add(this.waypointRing)

    this.createLocalPlayer()
    this.applyViewMode()
    this.createLocalPet(options.petCustom, options.playerName, options.petWellbeing)
    this.createBots()
    this.bindEvents()
    this.setWeather('day')
    this.updatePointLights(true)
    this.environmentProbeDirty = true
    this.prepareSceneForPlayback()
    this.initTimings.entities = Math.round(performance.now() - startedAt)
    Object.defineProperty(window, '__virtualPetWorldScene', { value: this, configurable: true })
    this.loop()
    this.initTimings.ready = Math.round(performance.now() - startedAt)
  }

  private prewarmTextures(root: THREE.Object3D) {
    const seen = new Set<THREE.Texture>()
    root.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return
      const materials = Array.isArray(object.material) ? object.material : [object.material]
      for (const mat of materials) {
        if (!mat) continue
        const std = mat as THREE.MeshStandardMaterial
        for (const tex of [std.map, std.normalMap, std.roughnessMap, std.bumpMap, std.emissiveMap, std.aoMap]) {
          if (tex && !seen.has(tex)) {
            seen.add(tex)
            this.renderer.initTexture(tex)
          }
        }
      }
    })
  }

  private prepareSceneForPlayback() {
    const startedAt = performance.now()
    const previousTarget = this.renderer.getRenderTarget()
    const previousMode = this.viewMode
    const previousCameraPosition = this.camera.position.clone()
    const previousCameraQuaternion = this.camera.quaternion.clone()
    const previousFov = this.camera.fov
    const previousCameraYaw = this.cameraYaw
    for (const chunk of Object.values(this.environment.zoneChunks)) chunk.group.visible = true
    try {
      this.prewarmTextures(this.scene)
      // Compile every material while the loading screen is still up. This keeps
      // first-person hands, seasonal trees and remote cameras from compiling a
      // new shader program on the first camera switch.
      this.renderer.compile(this.scene, this.camera)
      const cubeTarget = new THREE.WebGLCubeRenderTarget(16, { depthBuffer: true, generateMipmaps: false })
      const warmupCamera = new THREE.CubeCamera(0.1, 260, cubeTarget)
      warmupCamera.position.set(0, 5.5, 0)
      warmupCamera.update(this.renderer, this.scene)
      cubeTarget.dispose()
      const viewTarget = new THREE.WebGLRenderTarget(64, 64, { depthBuffer: true })
      for (const mode of ['first', 'third'] as const) {
        this.viewMode = mode
        this.applyViewMode()
        for (const yawOffset of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
          this.cameraYaw = previousCameraYaw + yawOffset
          this.updateCamera(1)
          this.updateFirstPersonVisibility()
          this.renderer.setRenderTarget(viewTarget)
          this.renderer.render(this.scene, this.camera)
        }
      }
      viewTarget.dispose()
    } finally {
      this.renderer.setRenderTarget(previousTarget)
      this.viewMode = previousMode
      this.camera.position.copy(previousCameraPosition)
      this.camera.quaternion.copy(previousCameraQuaternion)
      this.camera.fov = previousFov
      this.camera.updateProjectionMatrix()
      this.cameraYaw = previousCameraYaw
      this.applyViewMode()
    }
    this.sceneWarmupPasses += 1
    this.sceneWarmupDurationMs += performance.now() - startedAt
  }

  private loadBakedZoneScenes() {
    if (this.softwareRenderer || (this.qualityMode !== 'performance' && !this.mobileDevice)) return
    Object.entries(this.environment.zoneChunks).forEach(([zoneId, chunk], index) => {
      window.setTimeout(() => {
        if (this.disposed) return
        void swapStaticShellWithBakedGlb(
          chunk.staticShell,
          `/baked-scenes/world/${zoneId}.glb`,
          this.environment.surfaceTextures,
          () => this.disposed,
        )
      }, 1200 + index * 350)
    })
  }

  private createLocalPlayer() {
    const position = this.options.initialPlayerPosition ? vec(this.options.initialPlayerPosition) : spawnPointFor(this.localPlayerId)
    const entity = this.addPlayer({
      id: this.localPlayerId,
      name: this.options.playerName,
      color: this.options.playerColor,
      position,
      isLocal: true,
      isRemote: false,
      rotation: 0,
    })
    this.resolveActorPosition(entity.id, entity.group.position, entity.collisionRadius)
    entity.zoneId = this.options.initialZoneId || zoneAt(plain(entity.group.position)).id
    entity.action = 'idle'
  }

  private loadExternalProps() {
    this.externalPropsStatus = 'loading'
    void loadExternalWorldProps().then(async (templates: ExternalWorldProps) => {
      if (this.disposed) return
      const fallbacks: Record<ExternalWorldPropRole, THREE.Object3D[]> = {
        bench: [],
        heroLamp: [],
        heroRock: [],
        heroTree: [],
        seatingSet: [],
        groundFern: [],
        heroShrub: [],
        groundGrass: [],
        mossRock: [],
      }
      this.environment.root.traverse(object => {
        const role = object.userData.externalReplacement as ExternalWorldPropRole | undefined
        if (role && fallbacks[role]) fallbacks[role].push(object)
      })
      for (const [role, objects] of Object.entries(fallbacks) as Array<[ExternalWorldPropRole, THREE.Object3D[]]>) {
        for (const fallback of objects) {
          const high = placeExternalProp(this.environment.root, templates[role], fallback, role)
          if (role === 'heroTree') {
            const mid = createHeroTreeImpostor(this.environment.root, templates.heroTree, fallback, templates.heroTreeImpostor)
            if (mid) mid.visible = false
            this.externalLods.push({ role: 'heroTree', high, mid, fallback })
            fallback.visible = false
          } else if (role === 'heroLamp') {
            fallback.traverse(object => {
              if ((object as THREE.Mesh).isMesh) object.visible = false
            })
          } else {
            fallback.visible = false
            // Once a replacement is resident, keeping hundreds of invisible
            // fallback meshes still consumes mesh/program bookkeeping and makes
            // future traversal-based optimizations progressively more costly.
            fallback.removeFromParent()
          }
          this.externalPropCounts[role] += 1
        }
      }
      await this.installAmbientTreeForest(templates.heroTreeImpostor)
      this.updateHeroTreeLodLighting()
      if (!navigator.webdriver) {
        for (const template of Object.values(templates)) {
          if (template instanceof THREE.Object3D) this.prewarmTextures(template)
        }
      }
      this.prepareSceneForPlayback()
      this.externalPropsStatus = 'loaded'
    }).catch(error => {
      this.externalPropsStatus = 'failed'
      console.warn('External CC0 props failed to load; keeping procedural fallbacks', error)
    })
  }

  private async installAmbientTreeForest(source: THREE.Texture | null) {
    this.externalPropCounts.ambientTrees = this.environment.ambientTreeAnchors.length
    this.environment.ambientTreeFallbackRoot.visible = false
    this.environment.ambientTreeFallbackRoot.removeFromParent()
    for (const leaves of this.environment.ambientTreeLeafMeshes) {
      leaves.visible = false
      leaves.removeFromParent()
    }
    const [buildings, pack] = await Promise.all([
      loadAndPlaceVillageBuildings(this.environment.root),
      loadVampireHunterTrees(),
    ])
    if (this.disposed) return
    if (buildings) {
      this.shadowRefreshDirty = true
      this.renderer.shadowMap.needsUpdate = true
    }
    if (pack) {
        // Also replace heroTree slots with tall stylized evergreens so no ugly procedural/dark scan trees remain
        const heroAnchors = this.externalLods.map((lod, index) => {
          lod.high.visible = false
          lod.high.removeFromParent()
          if (lod.mid) {
            lod.mid.visible = false
            lod.mid.removeFromParent()
          }
          lod.fallback.visible = false
          lod.fallback.removeFromParent()
          return {
            x: lod.fallback.position.x,
            z: lod.fallback.position.z,
            height: Number(lod.fallback.userData.targetHeight) || 7.2,
            rotation: lod.fallback.rotation.y,
            phase: index * 0.37,
            tone: (index % 3) / 2,
            season: 0,
          }
        })
        this.externalLods = []
        const allAnchors = [...this.environment.ambientTreeAnchors, ...heroAnchors]
        const forest = createVampireHunterForest(this.environment.root, allAnchors, pack)
        if (forest) {
          this.shadowRefreshDirty = true
          this.renderer.shadowMap.needsUpdate = true
          return
        }
    }
    const billboards = createAmbientTreeBillboards(
      this.environment.root,
      source,
      this.environment.ambientTreeAnchors,
    )
    if (billboards) this.ambientTreeBillboards = billboards
  }

  private createLocalPet(custom: PetCustom, ownerName: string, wellbeing: PetWellbeing) {
    const position = this.options.initialPetPosition
      ? vec(this.options.initialPetPosition)
      : firstPersonCompanionPoint(spawnPointFor(this.localPlayerId), this.cameraYaw, FIRST_PERSON_PET_FORWARD, FIRST_PERSON_PET_RIGHT)
    this.resolvePosition(position, 0.2)
    this.addPet({
      id: this.localPetId,
      ownerId: this.localPlayerId,
      ownerName,
      custom,
      position,
      isLocal: true,
      isRemote: false,
      allowPetting: true,
      mood: wellbeing.mood,
      action: wellbeing.sleeping ? 'sleep' : 'idle',
      wellbeing,
    })
  }

  private addPlayer(config: {
    id: string
    name: string
    color: string
    position: THREE.Vector3
    isLocal: boolean
    isRemote: boolean
    rotation: number
  }) {
    const avatar = createPlayerAvatar(config.color, `${config.id}:${config.name}`)
    disableCastShadows(avatar.group)
    avatar.shadow.visible = false
    const group = new THREE.Group()
    group.position.copy(config.position)
    group.position.y = this.groundHeightAt(config.position.x, config.position.z)
    group.rotation.y = config.rotation
    group.userData.entityId = config.id
    group.userData.entityType = 'player'
    group.userData.baseScale = group.scale.clone()
    group.add(avatar.group)
    const shadow = makeSoftShadow(1.48, 0.88, 0.23)
    shadow.castShadow = false
    shadow.receiveShadow = false
    group.add(shadow)
    const label = createLabelSprite(config.name, 'rgba(29,67,58,.84)', '#fffaf0')
    label.position.set(0, 2.16, 0)
    label.scale.set(0.98, 0.24, 1)
    group.add(label)
    this.scene.add(group)
    const entity: PlayerEntity = {
      id: config.id,
      name: config.name,
      color: config.color,
      group,
      avatar,
      label,
      shadow,
      target: config.position.clone(),
      zoneId: zoneAt(plain(config.position)).id,
      action: 'idle',
      isLocal: config.isLocal,
      isRemote: config.isRemote,
      actionUntil: 0,
      walkPhase: 0,
      footstepAt: 0,
      lookPhase: (hashId(config.id) % 1000) / 1000 * Math.PI * 2,
      assetStatus: 'idle',
      animationDebt: 0,
      steerOffset: 0,
      remoteFrom: config.position.clone(),
      remoteTo: config.position.clone(),
      remoteStartedAt: 0,
      remoteDuration: 0.18,
      lastPresenceAt: 0,
      collisionRadius: PLAYER_COLLISION_RADIUS,
      seatedSeat: null,
    }
    this.players.set(config.id, entity)
    if (config.isLocal) this.ensureAnimatedPlayer(entity)
    return entity
  }

  private addPet(config: {
    id: string
    ownerId: string
    ownerName: string
    custom: PetCustom
    position: THREE.Vector3
    isLocal: boolean
    isRemote: boolean
    allowPetting: boolean
    mood: PetMood
    action: WorldAction
    wellbeing?: PetWellbeing
  }) {
    const group = new THREE.Group()
    group.position.copy(config.position)
    group.position.y = this.groundHeightAt(config.position.x, config.position.z)
    group.userData.entityId = config.id
    group.userData.entityType = 'pet'
    group.userData.ownerId = config.ownerId
    group.userData.allowPetting = config.allowPetting
    const shadow = makeSoftShadow(0.76, 0.48, 0.18)
    shadow.position.y = 0.015
    shadow.castShadow = false
    shadow.receiveShadow = false
    group.add(shadow)
    const aura = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.28, 32),
      new THREE.MeshBasicMaterial({ color: config.custom.color, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }),
    )
    aura.rotation.x = -Math.PI / 2
    aura.position.y = 0.028
    aura.renderOrder = 2
    group.add(aura)
    const model = new THREE.Group()
    model.scale.setScalar(0.72)
    const rig = buildPetRig(config.custom, { forWorld: true })
    disableCastShadows(rig.root)
    model.add(rig.root)
    group.add(model)
    const label = createLabelSprite(config.custom.name, 'rgba(102,73,52,.84)', '#fff8ed')
    label.position.set(0, 1.08, 0)
    label.scale.set(0.82, 0.2, 1)
    group.add(label)
    this.scene.add(group)
    const entity: PetEntity = {
      id: config.id,
      ownerId: config.ownerId,
      ownerName: config.ownerName,
      name: config.custom.name,
      custom: config.custom,
      group,
      model,
      label,
      shadow,
      rig,
      anim: createRigAnim(),
      target: config.position.clone(),
      zoneId: zoneAt(plain(config.position)).id,
      mood: config.mood,
      action: config.action,
      allowPetting: config.allowPetting,
      isLocal: config.isLocal,
      isRemote: config.isRemote,
      busyUntil: 0,
      travelMode: 'companion',
      wanderAt: Date.now() + 2600 + Math.random() * 2600,
      wanderTarget: config.position.clone(),
      explorePauseUntil: 0,
      returnStartedAt: 0,
      locator: null,
      locatorUntil: 0,
      customKey: petKey(config.custom),
      wellbeing: config.wellbeing ?? wellbeingForCustom(config.custom),
      footstepAt: 0,
      moodParticleAt: Date.now() + 1800 + (hashId(config.id) % 4200),
      microAction: 'none',
      microActionStartedAt: 0,
      microActionUntil: 0,
      nextMicroActionAt: Date.now() + 2400 + hashId(`${config.id}:micro`) % 3200,
      microActionCount: 0,
      catchUpBoost: 1,
      teleportCount: 0,
      aura,
      assetStatus: 'idle',
      animationDebt: 0,
      steerOffset: 0,
      remoteFrom: config.position.clone(),
      remoteTo: config.position.clone(),
      remoteStartedAt: 0,
      remoteDuration: 0.18,
      lastPresenceAt: 0,
      collisionRadius: petCollisionRadius(config.custom),
      navigation: { path: [], goal: null, replanAt: 0, stuckFor: 0 },
    }
    this.pets.set(config.id, entity)
    return entity
  }

  private ensureAnimatedPlayer(entity: PlayerEntity) {
    if (this.disposed || entity.animated || entity.assetStatus === 'loading') return
    if (!entity.isLocal && !this.detailedPlayerIds.has(entity.id)) return
    entity.assetStatus = 'loading'
    const accentColor = '#' + new THREE.Color(entity.color).offsetHSL(0, -0.04, 0.2).getHexString()
    void loadAnimatedPlayer(entity.id, entity.color, accentColor).then(animated => {
      if (this.players.get(entity.id) !== entity || this.disposed) {
        animated.dispose()
        return
      }
      if (!entity.isLocal && !this.detailedPlayerIds.has(entity.id)) {
        animated.dispose()
        entity.assetStatus = 'idle'
        return
      }
      disableCastShadows(animated.root)
      entity.animated = animated
      entity.assetStatus = 'loaded'
      entity.avatar.group.visible = false
      entity.group.add(animated.root)
      if (entity.isLocal && this.viewMode === 'first') animated.root.visible = false
    }).catch(error => {
      entity.assetStatus = 'failed'
      console.warn('Blender player asset failed to load; using procedural fallback', error)
    })
  }

  private releaseAnimatedPlayer(entity: PlayerEntity) {
    if (!entity.animated) return
    entity.animated.root.removeFromParent()
    entity.animated.dispose()
    entity.animated = undefined
    entity.assetStatus = 'idle'
  }

  private createBots() {
    for (const bot of BOT_PLAYERS) {
      const hash = hashId(bot.id)
      const player = this.addPlayer({
        id: bot.id,
        name: bot.name,
        color: bot.color,
        position: vec(bot.start),
        isLocal: false,
        isRemote: false,
        rotation: Math.random() * Math.PI * 2,
      })
      const firstTarget = Math.min(1, bot.waypoints.length - 1)
      player.action = 'idle'
      player.botMotion = {
        targetWaypoint: firstTarget,
        pauseUntil: Date.now() + 700 + hash % 1100,
        pauseAfterTarget: false,
        pauseAction: 'idle',
        speed: 0,
        strideLength: 0.64 + (hash % 7) * 0.018,
        blockedFor: 0,
        lastDistance: 0,
        navigation: { path: [], goal: null, replanAt: 0, stuckFor: 0 },
      }
      player.target.set(bot.waypoints[firstTarget].x, 0, bot.waypoints[firstTarget].z)
      const petPosition = new THREE.Vector3(bot.start.x + 1.2, 0, bot.start.z + 0.8)
      const petEntity = this.addPet({
        id: `pet-${bot.id}`,
        ownerId: bot.id,
        ownerName: bot.name,
        custom: bot.pet,
        position: petPosition,
        isLocal: false,
        isRemote: false,
        allowPetting: bot.allowPetting,
        mood: wellbeingForCustom(bot.pet).mood,
        action: 'idle',
        wellbeing: wellbeingForCustom(bot.pet),
      })
      petEntity.wanderAt = Number.POSITIVE_INFINITY
    }
  }

  private bindEvents() {
    this.canvas.style.touchAction = 'none'
    this.canvas.addEventListener('pointerdown', this.onPointerDown)
    this.canvas.addEventListener('pointermove', this.onPointerMove)
    this.canvas.addEventListener('pointerup', this.onPointerUp)
    this.canvas.addEventListener('pointercancel', this.onPointerUp)
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false })
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    document.addEventListener('mousemove', this.onDocumentMouseMove)
    document.addEventListener('pointerlockchange', this.onPointerLockChange)
  }

  private isTyping() {
    const element = document.activeElement
    return element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement
  }

  private onKeyDown = (event: KeyboardEvent) => {
    if (event.defaultPrevented || this.isTyping() || document.activeElement?.closest('[aria-modal="true"]')) return
    if (event.code === 'Space') {
      event.preventDefault()
      if (!event.repeat) this.requestJump()
      return
    }
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].includes(event.code)) {
      event.preventDefault()
      const movementKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']
      const hadMovement = [...this.keys].some(code => movementKeys.includes(code))
      this.keys.add(event.code)
      if (!hadMovement) this.inputStartedAt = performance.now()
    }
  }

  private onKeyUp = (event: KeyboardEvent) => {
    this.keys.delete(event.code)
    if (event.code === 'Space') {
      this.jumpHeld = false
      if (!this.grounded && this.verticalVelocity > 0 && !this.jumpCutApplied) {
        this.verticalVelocity *= 0.86
        this.jumpCutApplied = true
      }
    }
  }

  private onPointerDown = (event: PointerEvent) => {
    this.canvas.focus()
    if (this.viewMode === 'first' && event.pointerType === 'mouse' && document.pointerLockElement !== this.canvas) {
      this.suppressClick = true
      try { this.canvas.requestPointerLock() } catch { /* drag-to-look fallback */ }
    }
    this.pointerId = event.pointerId
    this.pointerMoved = 0
    this.pointerLastX = event.clientX
    this.pointerLastY = event.clientY
    this.pointerStartX = event.clientX
    this.pointerStartY = event.clientY
    try { this.canvas.setPointerCapture(event.pointerId) } catch { /* pointer lock may own capture */ }
  }

  private onPointerMove = (event: PointerEvent) => {
    if (this.pointerId !== event.pointerId || this.pointerLocked) return
    const dx = event.clientX - this.pointerLastX
    const dy = event.clientY - this.pointerLastY
    this.pointerLastX = event.clientX
    this.pointerLastY = event.clientY
    this.pointerMoved += Math.abs(dx) + Math.abs(dy)
    if (this.pointerMoved < 5) return
    this.cameraYaw -= dx * (this.viewMode === 'first' ? 0.0045 : 0.006)
    if (this.viewMode === 'first') {
      this.lookPitch = THREE.MathUtils.clamp(this.lookPitch - dy * 0.0034, -1.18, 1.18)
    } else {
      this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch - dy * 0.004, 0.2, 0.82)
    }
  }

  private onPointerUp = (event: PointerEvent) => {
    if (this.pointerId !== event.pointerId) return
    const moved = Math.hypot(event.clientX - this.pointerStartX, event.clientY - this.pointerStartY)
    this.pointerId = null
    if (this.suppressClick) {
      this.suppressClick = false
      return
    }
    if (moved < 6) {
      if (this.pointerLocked) {
        const rect = this.canvas.getBoundingClientRect()
        this.pickAt(rect.left + rect.width / 2, rect.top + rect.height / 2)
      } else {
        this.pickAt(event.clientX, event.clientY)
      }
    }
  }

  private onDocumentMouseMove = (event: MouseEvent) => {
    if (!this.pointerLocked || this.viewMode !== 'first') return
    this.cameraYaw -= event.movementX * 0.0022
    this.lookPitch = THREE.MathUtils.clamp(this.lookPitch - event.movementY * 0.0019, -1.18, 1.18)
  }

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.canvas
    if (this.pointerLocked) this.pointerId = null
  }

  private onWheel = (event: WheelEvent) => {
    event.preventDefault()
    if (this.viewMode !== 'third') return
    this.cameraDistance = THREE.MathUtils.clamp(this.cameraDistance + Math.sign(event.deltaY) * 0.8, 5.2, 15)
  }

  private pickAt(clientX: number, clientY: number) {
    const rectangle = this.canvas.getBoundingClientRect()
    const pointer = new THREE.Vector2(
      ((clientX - rectangle.left) / rectangle.width) * 2 - 1,
      -((clientY - rectangle.top) / rectangle.height) * 2 + 1,
    )
    const raycaster = new THREE.Raycaster()
    raycaster.setFromCamera(pointer, this.camera)
    const roots = [...this.players.values()]
      .filter(player => !player.isLocal)
      .map(player => player.group)
      .concat([...this.pets.values()].map(pet => pet.group))
    const hit = raycaster.intersectObjects(roots, true)[0]
    if (!hit) {
      this.setSelected(null)
      return
    }
    let object: THREE.Object3D | null = hit.object
    while (object && !object.userData.entityId) object = object.parent
    const id = object?.userData.entityId as string | undefined
    if (!id) return
    this.setSelected(id)
  }

  setSelected(id: string | null) {
    this.selectedId = id
    if (!id) {
      this.selectionRing.visible = false
      this.options.onSelect?.(null)
      return
    }
    const entity = this.getEntity(id)
    if (!entity) {
      this.selectionRing.visible = false
      this.options.onSelect?.(null)
      return
    }
    const local = this.players.get(this.localPlayerId)!
    const position = 'avatar' in entity ? entity.group.position : entity.group.position
    const distance = distance2D(plain(local.group.position), plain(position))
    const isPet = 'allowPetting' in entity
    this.options.onSelect?.({
      id,
      type: isPet ? 'pet' : 'player',
      name: isPet ? entity.name : entity.name,
      ownerId: isPet ? entity.ownerId : entity.id,
      ownerName: isPet ? entity.ownerName : entity.name,
      position: plain(position),
      distance,
      allowPetting: isPet ? entity.allowPetting : undefined,
      action: entity.action,
    })
  }

  private getEntity(id: string) {
    return this.players.get(id) ?? this.pets.get(id)
  }

  private isPet(entity: PlayerEntity | PetEntity): entity is PetEntity {
    return 'rig' in entity
  }

  setPetWellbeing(wellbeing: PetWellbeing) {
    const pet = this.pets.get(this.localPetId)
    if (!pet) return
    pet.wellbeing = wellbeing
    pet.mood = wellbeing.mood
    if (wellbeing.sleeping && pet.busyUntil < Date.now()) pet.action = 'sleep'
    if (!wellbeing.sleeping && pet.action === 'sleep') pet.action = 'idle'
  }

  setPetTravelMode(mode: Extract<PetTravelMode, 'companion' | 'exploring'>) {
    const pet = this.pets.get(this.localPetId)
    const player = this.players.get(this.localPlayerId)
    if (!pet || !player) return
    if (mode === 'companion') {
      this.recallPet()
      return
    }
    pet.travelMode = 'exploring'
    pet.busyUntil = 0
    pet.returnStartedAt = 0
    pet.explorePauseUntil = 0
    this.chooseExploreTarget(pet, player)
    pet.action = pet.group.position.distanceTo(pet.wanderTarget) > 4 ? 'run' : 'walk'
    this.spawnHearts(pet.group.position, 1)
  }

  locatePet() {
    const pet = this.pets.get(this.localPetId)
    const player = this.players.get(this.localPlayerId)
    if (!pet || !player) return null
    const dx = pet.group.position.x - player.group.position.x
    const dz = pet.group.position.z - player.group.position.z
    const directions = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'] as const
    const angle = (Math.atan2(dx, -dz) + Math.PI * 2) % (Math.PI * 2)
    const direction = directions[Math.round(angle / (Math.PI / 4)) % directions.length]
    this.showPetLocator(pet)
    return {
      distance: Math.hypot(dx, dz),
      direction,
      zoneId: zoneAt(plain(pet.group.position)).id,
    }
  }

  setPetCustom(custom: PetCustom) {
    const local = this.pets.get(this.localPetId)
    if (!local) return
    const key = petKey(custom)
    if (local.customKey === key) return
    this.scene.remove(local.group)
    disposeRig(local.rig.root)
    disposeObject(local.group)
    this.removeSpeech(local.id)
    const group = new THREE.Group()
    group.position.copy(local.group.position)
    group.rotation.copy(local.group.rotation)
    group.userData.entityId = local.id
    group.userData.entityType = 'pet'
    group.userData.ownerId = local.ownerId
    group.userData.allowPetting = true
    const shadow = makeSoftShadow(1.05, 0.68, 0.2)
    shadow.position.y = 0.015
    group.add(shadow)
    const aura = new THREE.Mesh(
      new THREE.RingGeometry(0.43, 0.51, 40),
      new THREE.MeshBasicMaterial({ color: custom.color, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false }),
    )
    aura.rotation.x = -Math.PI / 2
    aura.position.y = 0.028
    aura.renderOrder = 2
    group.add(aura)
    const model = new THREE.Group()
    model.scale.setScalar(0.72)
    const rig = buildPetRig(custom, { forWorld: true })
    model.add(rig.root)
    group.add(model)
    const label = createLabelSprite(custom.name, 'rgba(102,73,52,.84)', '#fff8ed')
    label.position.set(0, 1.08, 0)
    label.scale.set(0.82, 0.2, 1)
    group.add(label)
    this.scene.add(group)
    local.group = group
    local.model = model
    local.label = label
    local.rig = rig
    local.name = custom.name
    local.custom = custom
    local.customKey = key
    local.aura = aura
    local.animated?.dispose()
    local.animated = undefined
    local.assetStatus = 'idle'
    local.locator = null
    local.locatorUntil = 0
  }

  speak(entityId: string, text: string, duration = 5200) {
    const entity = this.getEntity(entityId)
    if (!entity || !text.trim()) return
    this.removeSpeech(entityId)
    const sprite = createSpeechBubbleSprite(text.trim().slice(0, 180))
    const pet = this.isPet(entity)
    sprite.position.set(0, pet ? 1.62 : 2.92, 0)
    entity.group.add(sprite)
    this.speech.set(entityId, { sprite, until: Date.now() + duration })
  }

  private removeSpeech(entityId: string) {
    const current = this.speech.get(entityId)
    if (!current) return
    current.sprite.removeFromParent()
    const material = current.sprite.material as THREE.SpriteMaterial
    material.map?.dispose()
    material.dispose()
    this.speech.delete(entityId)
  }

  setReduced(reduced: boolean) {
    this.reduced = reduced
    this.bloom.strength = reduced ? 0.04 : 0.11
    this.bloom.enabled = !reduced && !this.qualityReduced && this.qualityMode !== 'performance'
  }

  private applyViewMode() {
    const firstPerson = this.viewMode === 'first'
    this.firstPersonView.group.visible = firstPerson
    this.camera.fov = firstPerson ? 62 : 48
    this.camera.updateProjectionMatrix()
    const local = this.players.get(this.localPlayerId)
    if (local) {
      if (local.animated) {
        local.animated.root.visible = !firstPerson
        local.avatar.group.visible = false
      } else {
        local.avatar.group.visible = !firstPerson
      }
      local.label.visible = false
    }
    if (firstPerson) {
      this.lookPitch = THREE.MathUtils.clamp(this.lookPitch, -1.18, 1.18)
    } else {
      this.cameraDistance = Math.max(6.2, this.cameraDistance)
    }
  }

  setViewMode(mode: WorldViewMode) {
    if (this.viewMode === mode) return
    this.viewMode = mode
    if (mode === 'third') this.releasePointerLock()
    this.applyViewMode()
    if (mode === 'first') {
      const player = this.players.get(this.localPlayerId)
      const pet = this.pets.get(this.localPetId)
      if (player && pet && pet.travelMode === 'companion') {
        pet.group.position.copy(firstPersonCompanionPoint(player.group.position, this.cameraYaw, FIRST_PERSON_PET_FORWARD, FIRST_PERSON_PET_RIGHT))
        this.resolveActorPosition(pet.id, pet.group.position, pet.collisionRadius)
        pet.target.copy(pet.group.position)
      }
    }
  }

  releasePointerLock() {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock()
  }

  requestJump() {
    const player = this.players.get(this.localPlayerId)
    if (!player || player.seatedSeat) return false
    this.jumpBufferUntil = performance.now() + 150
    this.jumpHeld = true
    return true
  }

  setPlayerColor(color: string) {
    this.firstPersonView.setShirtColor(color)
  }

  setBlockedNames(names: string[]) {
    this.blockedNames = new Set(names)
    for (const player of this.players.values()) {
      if (player.isLocal) continue
      player.group.visible = !this.blockedNames.has(player.name)
    }
    for (const pet of this.pets.values()) {
      if (pet.isLocal) continue
      pet.group.visible = !this.blockedNames.has(pet.ownerName) && !this.blockedNames.has(pet.name)
    }
    if (this.selectedId) {
      const selected = this.getEntity(this.selectedId)
      if (selected && !selected.group.visible) this.setSelected(null)
    }
  }

  debugState() {
    const treeAudits = this.environment.treeAudits
    const localSeatPlayer = this.players.get(this.localPlayerId)
    const localPosition = localSeatPlayer?.group.position ?? this.camera.position
    const bareTrunks = treeAudits.filter(tree => (
      tree.canopyCoreCount < 2 || tree.canopyBottom > tree.trunkTop + 0.18
    ))
    const willowAudits = treeAudits.filter(tree => tree.kind === 'willow')
    const visibleRemotePlayerDistances = [...this.players.values()]
      .filter(player => !player.isLocal && (player.animated?.root.visible ?? player.avatar.group.visible))
      .map(player => this.camera.position.distanceTo(player.group.position.clone().add(new THREE.Vector3(0, 1.02, 0))))
    return {
      localPlayerId: this.localPlayerId,
      localPetId: this.localPetId,
      viewMode: this.viewMode,
      pointerLocked: this.pointerLocked,
      lookPitch: this.lookPitch,
      cameraPosition: plain(this.camera.position),
      firstPersonView: this.firstPersonView.group.visible,
      firstPersonHands: this.firstPersonView.debugState(),
      firstPersonOccluders: this.viewMode === 'first'
        ? visibleRemotePlayerDistances.filter(distance => distance < FIRST_PERSON_REMOTE_PLAYER_HIDE_DISTANCE).length
        : 0,
      minVisibleRemotePlayerDistance: visibleRemotePlayerDistances.length
        ? Math.min(...visibleRemotePlayerDistances)
        : null,
      remoteSessions: [...this.remoteSessions],
      players: [...this.players.values()].map(player => ({
        id: player.id,
        name: player.name,
        remote: player.isRemote,
        local: player.isLocal,
        visible: player.group.visible,
        position: plain(player.group.position),
        action: player.action,
        actionUntil: player.actionUntil,
        zoneId: player.zoneId,
        groundHeight: this.groundHeightAt(player.group.position.x, player.group.position.z),
        navPathLength: player.botMotion?.navigation.path.length ?? 0,
        airborne: player.isLocal ? !this.grounded : player.group.position.y > 0.04,
        animated: !!player.animated,
        clips: player.animated?.clipNames ?? [],
        joints: player.animated?.jointAudit ?? null,
        surfaceDetail: player.animated?.surfaceAudit ?? null,
        activeClip: player.animated?.activeClip ?? '',
        avatarVisible: player.animated?.root.visible ?? player.avatar.group.visible,
        fallbackVisible: player.avatar.group.visible,
        walkPhase: player.walkPhase,
        botMotion: player.botMotion ? {
          targetWaypoint: player.botMotion.targetWaypoint,
          paused: Date.now() < player.botMotion.pauseUntil,
          pauseAction: player.botMotion.pauseAction,
          speed: player.botMotion.speed,
          strideLength: player.botMotion.strideLength,
          blockedFor: player.botMotion.blockedFor,
          lastDistance: player.botMotion.lastDistance,
        } : null,
        steerOffset: player.steerOffset,
        groundOffset: player.animated?.groundOffset ?? player.avatar.group.position.y,
        lowestFootHeight: player.animated?.lowestFootHeight ?? null,
        footReferenceHeight: player.animated?.footReferenceHeight ?? null,
        collisionRadius: player.collisionRadius,
        staticClearance: this.minStaticClearance(player.group.position, player.collisionRadius, player.seatedSeat ? ['bench'] : []),
        dynamicClearance: this.minDynamicClearance(player.id, player.collisionRadius),
      })),
      pets: [...this.pets.values()].map(pet => ({
        id: pet.id,
        name: pet.name,
        ownerId: pet.ownerId,
        ownerName: pet.ownerName,
        species: pet.custom.species,
        remote: pet.isRemote,
        local: pet.isLocal,
        visible: pet.group.visible,
        rendered: pet.model.visible,
        position: plain(pet.group.position),
        travelMode: pet.travelMode,
        action: pet.action,
        groundHeight: this.groundHeightAt(pet.group.position.x, pet.group.position.z),
        navPathLength: pet.navigation.path.length,
        allowPetting: pet.allowPetting,
        accessory: pet.custom.accessory !== 'None',
        wellbeing: pet.wellbeing,
        animated: petRigReady(pet.rig),
        clips: [...PET_ACTION_LIBRARY],
        joints: petRigAudit(pet.rig),
        surfaceDetail: auditSurfaceMaterials(pet.rig.root),
        activeClip: this.speech.has(pet.id) ? 'Speak' : petActionClip(pet.action),
        groundOffset: pet.model.position.y,
        lowestFootHeight: pet.model.position.y,
        footReferenceHeight: pet.model.position.y,
        visualSpecies: pet.custom.species,
        visualSource: 'home',
        motionProfile: petMotionFor(pet.custom.species),
        collisionRadius: pet.collisionRadius,
        staticClearance: this.minStaticClearance(pet.group.position, pet.collisionRadius),
        dynamicClearance: this.minDynamicClearance(pet.id, pet.collisionRadius),
        microAction: pet.microAction,
        microActionCount: pet.microActionCount,
        catchUpBoost: pet.catchUpBoost,
        teleportCount: pet.teleportCount,
        distanceToTarget: pet.group.position.distanceTo(pet.target),
        distanceToCamera: this.camera.position.distanceTo(pet.group.position),
        exploreTarget: plain(pet.wanderTarget),
        explorePauseUntil: pet.explorePauseUntil,
        returnStartedAt: pet.returnStartedAt,
        locatorVisible: pet.locator?.visible ?? false,
        locatorUntil: pet.locatorUntil,
        steerOffset: pet.steerOffset,
      })),
      jump: {
        velocity: this.verticalVelocity,
        grounded: this.grounded,
        count: this.jumpCount,
        peak: this.jumpPeak,
        bufferMs: Math.max(0, Math.round(this.jumpBufferUntil - performance.now())),
        coyoteMs: Math.max(0, Math.round(this.coyoteUntil - performance.now())),
        held: this.jumpHeld,
        cutApplied: this.jumpCutApplied,
        landingCount: this.landingCount,
        landingImpact: this.landingImpact,
        landingMs: Math.max(0, Math.round(this.landingUntil - performance.now())),
      },
      fps: this.fps,
      frameTimeMs: this.frameTimeMs,
      lastInputLatencyMs: this.lastInputLatencyMs,
      resolutionScale: this.resolutionScale,
      renderPixelRatio: this.qualityCeiling * this.resolutionScale,
      qualityCeiling: this.qualityCeiling,
      qualityMode: this.qualityMode,
      softwareRenderer: this.softwareRenderer,
      initTimings: this.initTimings,
      postProcessing: {
        bloom: this.bloom.enabled,
        sharpen: this.sharpenPass.enabled,
        qualityReduced: this.qualityReduced,
      },
      renderSize: [Math.round(this.viewWidth * this.qualityCeiling * this.resolutionScale), Math.round(this.viewHeight * this.qualityCeiling * this.resolutionScale)],
      capture4k: true,
      externalProps: {
        status: this.externalPropsStatus,
        counts: this.externalPropCounts,
      },
      sceneWarmup: {
        passes: this.sceneWarmupPasses,
        durationMs: Math.round(this.sceneWarmupDurationMs),
        programs: this.renderer.info.programs?.length ?? 0,
        allZoneChunksVisible: Object.values(this.environment.zoneChunks).every(chunk => chunk.group.visible),
      },
      externalLods: this.externalLods.map(lod => this.externalLodAudit(lod, localPosition)),
      heroTreeLodPolicy: this.qualityMode === 'detail' ? 'detail' : 'impostor',
      detailBudgets: {
        players: this.detailedPlayerIds.size,
        pets: this.detailedPetIds.size,
        animatedPlayers: [...this.players.values()].filter(player => !!player.animated).length,
        maxPlayers: DETAILED_PLAYER_BUDGET,
        maxPets: DETAILED_PET_BUDGET,
      },
      seats: {
        total: this.environment.seats.length,
        nearby: localSeatPlayer?.seatedSeat ? null : localSeatPlayer ? this.nearestSeat(localSeatPlayer.group.position) : null,
        seated: localSeatPlayer?.seatedSeat ?? null,
      },
      windLeaves: this.windLeaves.length,
      effects: this.effects.length,
      speeches: [...this.speech.keys()],
      colliders: this.environment.colliders.length,
      weather: this.currentWeather,
      environment: {
        rainVisible: this.environment.rain.visible,
        splashesVisible: this.environment.rainSplashes.visible,
        rainTexture: (this.environment.rain.material as THREE.PointsMaterial).map?.name ?? '',
        splashTexture: (this.environment.rainSplashes.material as THREE.PointsMaterial).map?.name ?? '',
        firefliesVisible: this.environment.fireflies.visible,
        clouds: this.environment.clouds.length,
        cloudPuffs: this.environment.clouds.reduce((count, cloud) => count + Number(cloud.userData.puffCount || 0), 0),
        cloudVariants: new Set(this.environment.clouds.map(cloud => cloud.userData.variant)).size,
        shoreFoam: this.environment.shoreFoam.length,
        waterRipples: this.environment.waterRipples.length,
        waterBumpScale: (this.environment.water.material as THREE.MeshStandardMaterial).bumpScale,
        storybookWaterMaterials: this.storybookWaterMaterials.size,
        waterDepthLayer: (this.environment.water.material as THREE.MeshStandardMaterial).userData.waterDepthLayer === true,
        waterOpacity: (this.environment.water.material as THREE.MeshStandardMaterial).opacity,
        environmentProbe: Boolean(this.environmentProbe),
        environmentProbeBakes: this.environmentProbeBakes,
        sunIntensity: this.environment.sun.intensity,
        hemiIntensity: this.environment.hemi.intensity,
        lampIntensity: this.environment.lampLights[0]?.intensity ?? 0,
        fogNear: this.scene.fog instanceof THREE.Fog ? this.scene.fog.near : null,
        fogFar: this.scene.fog instanceof THREE.Fog ? this.scene.fog.far : null,
        poiRings: this.environment.poiRings.size,
        ambientResidents: this.environment.ambientResidents,
        springStudio: this.environment.springStudio,
        autumnMaple: this.environment.autumnMaple,
        winterHotSpring: this.environment.winterHotSpring,
        winterSteamParticles: this.environment.winterSteam.geometry.getAttribute('position').count,
        winterSnowParticles: this.environment.winterSnow.geometry.getAttribute('position').count,
        sakuraWaterside: this.environment.sakuraWaterside,
        sakuraPetalParticles: this.environment.sakuraPetals.geometry.getAttribute('position').count,
        trees: {
          total: treeAudits.length,
          willows: willowAudits.length,
          bareTrunks: bareTrunks.length,
          minCanopyOverlap: treeAudits.length
            ? Math.min(...treeAudits.map(tree => tree.trunkTop - tree.canopyBottom))
            : 0,
          minWillowCores: willowAudits.length
            ? Math.min(...willowAudits.map(tree => tree.canopyCoreCount))
            : 0,
          minWillowCards: willowAudits.length
            ? Math.min(...willowAudits.map(tree => tree.foliageCardCount))
            : 0,
        },
        ambientTreeBillboards: this.ambientTreeBillboards
          ? {
              count: this.environment.ambientTreeAnchors.length,
              views: HERO_TREE_LOD.views,
              tileSize: HERO_TREE_LOD.tileSize,
              groundMargin: HERO_TREE_LOD.groundMargin,
              triangles: Number(this.ambientTreeBillboards.userData.triangles) || 0,
              fallbackVisible: this.environment.ambientTreeFallbackRoot.visible,
            }
          : null,
        fantasyForest: this.fantasyForestAudit(),
        foundationAudits: this.environment.foundationAudits,
        architectureDetails: this.environment.architectureDetails,
        foliage: {
          cardMeshes: this.environment.foliage.cardMeshes,
          cards: this.environment.foliage.cards,
          instanceTinted: this.environment.foliage.instanceTinted,
          alphaToCoverage: this.environment.foliage.alphaToCoverage,
          ambientCardMeshes: this.environment.ambientTreeLeafMeshes.length,
        },
        bakedGroundAoResolution: ((this.environment.bakedGroundAo.material as THREE.MeshBasicMaterial).map?.image as { width?: number } | undefined)?.width ?? 0,
        textureResolution: this.environment.textureResolution,
        shadowMapSize: this.shadowMapSize,
        surfaceDetail: auditSurfaceMaterials(this.environment.root),
      },
    }
  }

  debugResetFrameStats() {
    this.frameTimeSampleCursor = 0
    this.frameTimeSampleCount = 0
  }

  debugFrameStats() {
    const samples = Array.from(this.frameTimeSamples.subarray(0, this.frameTimeSampleCount)).sort((a, b) => a - b)
    if (!samples.length) return { samples: 0, fps: 0, frameMs: 0, p50: 0, p95: 0, p99: 0 }
    const percentile = (fraction: number) => samples[Math.min(samples.length - 1, Math.max(0, Math.floor(samples.length * fraction)))]
    const average = samples.reduce((sum, value) => sum + value, 0) / samples.length
    return {
      samples: samples.length,
      fps: 1000 / average,
      frameMs: average,
      p50: percentile(0.5),
      p95: percentile(0.95),
      p99: percentile(0.99),
    }
  }

  private meshTriangleCount(root: THREE.Object3D | null) {
    if (!root) return 0
    let triangles = 0
    root.traverse(object => {
      const mesh = object as THREE.Mesh
      if (!mesh.isMesh || !mesh.geometry) return
      const positions = mesh.geometry.getAttribute('position')
      triangles += mesh.geometry.index ? mesh.geometry.index.count / 3 : (positions?.count ?? 0) / 3
    })
    return Math.round(triangles)
  }

  private externalLodAudit(lod: ExternalHeroTreeLod, position: THREE.Vector3) {
    return {
      role: lod.role,
      level: lod.high.visible ? 'high' : lod.mid?.visible ? 'impostor' : 'fallback',
      highVisible: lod.high.visible,
      midVisible: !!lod.mid?.visible,
      fallbackVisible: lod.fallback.visible,
      midReady: !!lod.mid,
      viewIndex: Number(lod.mid?.userData.viewIndex) || 0,
      highTriangles: this.meshTriangleCount(lod.high),
      midTriangles: this.meshTriangleCount(lod.mid),
      fallbackTriangles: this.meshTriangleCount(lod.fallback),
      distance: distance2D(plain(position), plain(lod.high.position)),
    }
  }

  private fantasyForestAudit() {
    const forest = this.environment.root.getObjectByName('vampire-hunter-tree-forest')
    if (!forest) return null
    let instancedMeshes = 0
    let treeInstances = 0
    let shadowInstances = 0
    let triangles = 0
    forest.traverse(object => {
      const mesh = object as THREE.InstancedMesh
      if (!mesh.isInstancedMesh) return
      instancedMeshes++
      const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
      if (material?.transparent) {
        shadowInstances += mesh.count
        return
      }
      treeInstances += mesh.count
      const positions = mesh.geometry.getAttribute('position')
      triangles += (mesh.geometry.index ? mesh.geometry.index.count / 3 : (positions?.count ?? 0) / 3) * mesh.count
    })
    return { instancedMeshes, treeInstances, shadowInstances, triangles: Math.round(triangles), static: true }
  }

  private updateExternalLods(position: THREE.Vector3, impostorEnabled = this.qualityMode !== 'detail') {
    for (const lod of this.externalLods) {
      const distance = distance2D(plain(position), plain(lod.high.position))
      const useImpostor = impostorEnabled && !!lod.mid && distance > HERO_TREE_LOD.highDistance
      const keepHigh = distance <= (impostorEnabled && lod.mid ? HERO_TREE_LOD.highDistance : HERO_TREE_LOD.legacyHighDistance)
      lod.high.visible = keepHigh
      if (lod.mid) {
        lod.mid.visible = useImpostor
        if (useImpostor) orientHeroTreeImpostor(lod.mid, this.camera.position)
      }
      lod.fallback.visible = !keepHigh && !useImpostor
    }
  }

  debugExternalLodsAt(x: number, z: number, impostorEnabled = this.qualityMode !== 'detail') {
    const position = new THREE.Vector3(x, 0, z)
    this.updateExternalLods(position, impostorEnabled)
    return this.externalLods.map(lod => this.externalLodAudit(lod, position))
  }

  private updateHeroTreeLodLighting() {
    const tint = new THREE.Color().copy(this.environment.hemi.color)
      .multiplyScalar(THREE.MathUtils.clamp(this.environment.hemi.intensity / 1.65, 0.32, 1))
    for (const lod of this.externalLods) {
      const material = lod.mid?.material as THREE.MeshBasicMaterial | undefined
      material?.color.copy(tint)
    }
    const ambientMaterial = this.ambientTreeBillboards?.material as THREE.MeshBasicMaterial | undefined
    ambientMaterial?.color.copy(tint)
  }

  debugMovePetBehind(distance = 10) {
    const player = this.players.get(this.localPlayerId)
    const pet = this.pets.get(this.localPetId)
    if (!player || !pet) return false
    const behind = new THREE.Vector3(-Math.sin(player.group.rotation.y), 0, -Math.cos(player.group.rotation.y))
    const side = new THREE.Vector3(Math.cos(player.group.rotation.y), 0, -Math.sin(player.group.rotation.y))
    pet.group.position.copy(player.group.position)
      .addScaledVector(behind, distance)
      .addScaledVector(side, 0.7)
    this.resolveActorPosition(pet.id, pet.group.position, pet.collisionRadius)
    pet.target.copy(pet.group.position)
    pet.travelMode = 'companion'
    pet.wanderAt = 0
    pet.action = 'run'
    pet.steerOffset = 0
    return true
  }

  debugPosePet(action: WorldAction, elapsed = 0) {
    const pet = this.pets.get(this.localPetId)
    if (!pet) return null
    pet.action = action
    pet.model.visible = true
    tickWorldPetRig(
      pet.rig,
      pet.anim,
      elapsed,
      0.016,
      pet.mood,
      false,
      action,
      action === 'walk' || action === 'run' || action === 'fetch',
      action === 'run' || action === 'fetch',
    )
    pet.group.updateWorldMatrix(true, true)
    return {
      action,
      positionY: pet.rig.root.position.y,
      rotationX: pet.rig.root.rotation.x,
      rotationY: pet.rig.root.rotation.y,
      rotationZ: pet.rig.root.rotation.z,
    }
  }

  private renderFrame() {
    if (this.bloom.enabled || this.sharpenPass.enabled) {
      this.composer.render()
    } else {
      this.renderer.render(this.scene, this.camera)
    }
  }

  capture(width = this.viewWidth, height = this.viewHeight) {
    const renderWidth = Math.max(1, Math.round(width))
    const renderHeight = Math.max(1, Math.round(height))
    this.renderer.setPixelRatio(1)
    this.composer.setPixelRatio(1)
    this.renderer.setSize(renderWidth, renderHeight, false)
    this.composer.setSize(renderWidth, renderHeight)
    this.camera.aspect = renderWidth / renderHeight
    this.camera.updateProjectionMatrix()
    this.updatePointLights(true)
    this.renderFrame()
    const image = this.canvas.toDataURL('image/png')
    const pixelRatio = this.qualityCeiling * this.resolutionScale
    this.renderer.setPixelRatio(pixelRatio)
    this.composer.setPixelRatio(pixelRatio)
    this.renderer.setSize(this.viewWidth, this.viewHeight, false)
    this.composer.setSize(this.viewWidth, this.viewHeight)
    this.camera.aspect = this.viewWidth / this.viewHeight
    this.camera.updateProjectionMatrix()
    this.updatePointLights(true)
    this.renderFrame()
    return image
  }

  capture4k() {
    return this.capture(3840, 2160)
  }

  syncSharedDoodles(animals: Animal[]) {
    this.doodleHabitats.sync(animals)
  }

  previewLandmark(poiId: string, canvas: HTMLCanvasElement) {
    const poi = poiById(poiId)
    const ctx = canvas.getContext('2d')
    if (!poi || !ctx) return
    const zone = WORLD_ZONES.find(item => item.id === poi.zoneId)
    const radius = zone?.radius ?? 8
    const center = zone?.center ?? poi.position
    const camera = new THREE.OrthographicCamera(-radius * 1.6, radius * 1.6, radius, -radius, 0.1, 100)
    camera.position.set(center.x + radius * 1.45, radius * 1.8, center.z + radius * 1.75)
    const controls = new OrbitControls(camera, canvas)
    controls.target.set(center.x, 0, center.z)
    controls.enablePan = false
    controls.minZoom = 0.8
    controls.maxZoom = 2.5
    controls.minPolarAngle = 0.3
    controls.maxPolarAngle = 1.3
    controls.update()
    const draw = () => {
      if (this.disposed) return
      const chunks = Object.values(this.environment.zoneChunks)
      const visibility = chunks.map(chunk => chunk.group.visible)
      const hands = this.firstPersonView.group.visible
      const shadowUpdate = this.renderer.shadowMap.needsUpdate
      try {
        for (const chunk of chunks) chunk.group.visible = true
        this.firstPersonView.group.visible = false
        this.renderer.render(this.scene, camera)
        ctx.drawImage(this.canvas, 0, 0, canvas.width, canvas.height)
      } finally {
        chunks.forEach((chunk, index) => { chunk.group.visible = visibility[index] })
        this.firstPersonView.group.visible = hands
        this.renderer.shadowMap.needsUpdate = shadowUpdate
        this.renderFrame()
      }
    }
    draw()
    controls.addEventListener('change', draw)
    return () => controls.dispose()
  }

  syncRemotePeers(peers: PeerPresence[]) {
    const incoming = new Set(peers.map(peer => peer.sessionId))
    for (const sessionId of [...this.remoteSessions]) {
      if (incoming.has(sessionId)) continue
      this.removePlayer(sessionId)
      this.removePet(`pet-${sessionId}`)
      this.remoteSessions.delete(sessionId)
    }

    for (const peer of peers) {
      this.remoteSessions.add(peer.sessionId)
      let player = this.players.get(peer.player.id)
      if (!player) {
        player = this.addPlayer({
          id: peer.player.id,
          name: peer.player.name,
          color: peer.player.color,
          position: vec(peer.player.position),
          isLocal: false,
          isRemote: true,
          rotation: peer.player.rotation,
        })
      }
      this.enqueueRemoteMotion(player, new THREE.Vector3(peer.player.position.x, peer.player.position.y, peer.player.position.z))
      player.zoneId = peer.player.zoneId
      player.action = peer.player.action
      if (!['idle', 'walk', 'run'].includes(peer.player.action)) {
        player.actionUntil = Date.now() + 3200
      }

      let pet = this.pets.get(peer.pet.id)
      if (!pet) {
        pet = this.addPet({
          id: peer.pet.id,
          ownerId: peer.pet.ownerId,
          ownerName: peer.pet.ownerName,
          custom: peer.pet.custom,
          position: vec(peer.pet.position),
          isLocal: false,
          isRemote: true,
          allowPetting: peer.pet.allowPetting,
          mood: peer.pet.mood,
          action: peer.pet.action,
          wellbeing: peer.pet.wellbeing,
        })
      } else if (pet.customKey !== petKey(peer.pet.custom)) {
        this.removePet(pet.id)
        pet = this.addPet({
          id: peer.pet.id,
          ownerId: peer.pet.ownerId,
          ownerName: peer.pet.ownerName,
          custom: peer.pet.custom,
          position: vec(peer.pet.position),
          isLocal: false,
          isRemote: true,
          allowPetting: peer.pet.allowPetting,
          mood: peer.pet.mood,
          action: peer.pet.action,
          wellbeing: peer.pet.wellbeing,
        })
      }
      this.enqueueRemoteMotion(pet, new THREE.Vector3(peer.pet.position.x, peer.pet.position.y, peer.pet.position.z))
      pet.zoneId = peer.pet.zoneId
      pet.mood = peer.pet.mood
      // Keep the paired animation active while ordinary presence packets arrive.
      if (pet.busyUntil <= Date.now()) pet.action = peer.pet.action
      pet.wellbeing = peer.pet.wellbeing
      pet.allowPetting = peer.pet.allowPetting
      pet.group.userData.allowPetting = peer.pet.allowPetting
    }
  }

  private removePlayer(id: string) {
    const player = this.players.get(id)
    if (!player) return
    this.scene.remove(player.group)
    player.animated?.dispose()
    this.removeSpeech(id)
    disposeObject(player.group)
    this.players.delete(id)
    if (this.selectedId === id) this.setSelected(null)
  }

  private removePet(id: string) {
    const pet = this.pets.get(id)
    if (!pet) return
    this.scene.remove(pet.group)
    pet.animated?.dispose()
    this.removeSpeech(id)
    disposeRig(pet.rig.root)
    disposeObject(pet.group)
    this.pets.delete(id)
    if (this.selectedId === id) this.setSelected(null)
  }

  setWeather(weather: WeatherMode) {
    if (weather !== this.currentWeather) this.environmentProbeDirty = true
    this.currentWeather = weather
    this.shadowRefreshDirty = true
    this.renderer.shadowMap.needsUpdate = true
    const daytime = weather === 'day' || weather === 'sunset'
    const palettes: Record<WeatherMode, { background: string; fog: string; hemiSky: string; hemiGround: string; sun: string; hemi: number; sunIntensity: number }> = {
      day: { background: '#9bd3eb', fog: '#f0efd8', hemiSky: '#cce8ff', hemiGround: '#4e6f4c', sun: '#ffe3ab', hemi: 1.25, sunIntensity: 3.45 },
      sunset: { background: '#f2bd94', fog: '#f2c4a2', hemiSky: '#ffe2c7', hemiGround: '#6f5c82', sun: '#ffb46e', hemi: 1.05, sunIntensity: 3.15 },
      rain: { background: '#96aeb8', fog: '#b0c2c7', hemiSky: '#d6e6eb', hemiGround: '#4b6656', sun: '#d9e8eb', hemi: 1.05, sunIntensity: 1.0 },
      night: { background: '#1c3042', fog: '#263e52', hemiSky: '#b2cee8', hemiGround: '#2c423a', sun: '#cfe2ff', hemi: 0.95, sunIntensity: 1.05 },
    }
    const palette = palettes[weather]
    const skies: Record<WeatherMode, { top: string; horizon: string; sun: string }> = {
      day: { top: '#4f9fd2', horizon: '#f5eed4', sun: '#ffea9e' },
      sunset: { top: '#c4726b', horizon: '#ffc98d', sun: '#ffca78' },
      rain: { top: '#647e8c', horizon: '#bcccd0', sun: '#cedee0' },
      night: { top: '#13273b', horizon: '#496378', sun: '#d4e6ff' },
    }
    const sky = skies[weather]
    this.environment.skyMaterial.uniforms.topColor.value.set(sky.top)
    this.environment.skyMaterial.uniforms.horizonColor.value.set(sky.horizon)
    this.environment.skyMaterial.uniforms.sunColor.value.set(sky.sun)
    this.scene.background = new THREE.Color(palette.background)
    if (this.scene.fog instanceof THREE.Fog) this.scene.fog.color.set(palette.fog)
    this.environment.hemi.color.set(palette.hemiSky)
    this.environment.hemi.groundColor.set(palette.hemiGround)
    this.environment.hemi.intensity = palette.hemi
    this.environment.sun.color.set(palette.sun)
    this.environment.sun.intensity = palette.sunIntensity
    // Angled golden-afternoon sunlight for sculpted sunlit highlights and crisp ground shadows
    if (weather === 'day') this.environment.sun.position.set(44, 30, 26)
    else if (weather === 'sunset') this.environment.sun.position.set(52, 16, 22)
    else this.environment.sun.position.set(32, 34, 24)
    this.environment.rim.color.set(weather === 'sunset' ? '#ffd0a6' : weather === 'night' ? '#9fc5ed' : '#ffe9bc')
    this.environment.rim.intensity = daytime ? (weather === 'sunset' ? 1.05 : 0.95) : weather === 'night' ? 0.52 : 0.36
    this.environment.lightning.intensity = 0
    this.windStrength = weather === 'rain' ? 1.35 : weather === 'night' ? 0.34 : weather === 'sunset' ? 0.42 : 0.56
    this.environment.rain.visible = weather === 'rain'
    this.environment.rainSplashes.visible = weather === 'rain'
    this.environment.fireflies.visible = weather === 'night'
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.near = weather === 'rain' ? 36 : weather === 'night' ? 60 : 76
      this.scene.fog.far = weather === 'rain' ? 124 : weather === 'night' ? 165 : 210
    }
    for (const lamp of this.environment.lampLights) lamp.intensity = daytime ? 0.55 : 1.85
    this.updateHeroTreeLodLighting()
  }

  setWaypoint(poiId: string | null) {
    const poi = poiId ? poiById(poiId) : null
    if (!poi) {
      this.waypointRing.visible = false
      return
    }
    this.waypointRing.position.set(poi.position.x, this.groundHeightAt(poi.position.x, poi.position.z) + 0.085, poi.position.z)
    this.waypointRing.visible = true
  }

  teleportToPoi(poiId: string) {
    const poi = poiById(poiId)
    if (!poi) return false
    const player = this.players.get(this.localPlayerId)
    if (!player) return false
    const habitat = habitats.find(item => item.id === poi.id)
    const travel = travelPointFor(poi.id) ?? { x: poi.position.x, y: 0, z: poi.position.z - 5 }
    const hash = hashId(this.localPlayerId)
    const remotePositions = [...this.players.values()]
      .filter(candidate => !candidate.isLocal && candidate.group.visible)
      .map(candidate => candidate.group.position)
    const preferred = hash % 12
    let target = new THREE.Vector3(travel.x, 0, travel.z)
    let bestScore = Number.NEGATIVE_INFINITY
    for (let index = 0; !habitat && index < 12; index++) {
      const angle = (index / 12) * Math.PI * 2
      const radius = 1.15 + (index % 3) * 0.45
      const candidate = new THREE.Vector3(travel.x + Math.cos(angle) * radius, 0, travel.z + Math.sin(angle) * radius)
      const nearest = remotePositions.length
        ? Math.min(...remotePositions.map(position => distance2D(plain(candidate), plain(position))))
        : 0
      const score = remotePositions.length ? -Math.abs(nearest - 2.4) : index === preferred ? 1 : 0
      if (score > bestScore) {
        bestScore = score
        target = candidate
      }
    }
    if (POI_CAMERA_YAW[poi.id] !== undefined) this.cameraYaw = POI_CAMERA_YAW[poi.id]
    if (POI_CAMERA_DISTANCE[poi.id] !== undefined) this.cameraDistance = Math.max(this.cameraDistance, POI_CAMERA_DISTANCE[poi.id])
    if (POI_CAMERA_PITCH[poi.id] !== undefined) this.cameraPitch = POI_CAMERA_PITCH[poi.id]
    if (habitat) this.cameraYaw = 0
    this.resolveActorPosition(this.localPlayerId, target, 0.4)
    target.y = this.groundHeightAt(target.x, target.z)
    player.group.position.copy(target)
    player.target.copy(target)
    this.localVelocity.set(0, 0, 0)
    this.keys.clear()
    this.correctionTargetPlayer = null
    this.correctionTargetPet = null
    player.seatedSeat = null
    this.verticalVelocity = 0
    this.grounded = true
    player.zoneId = zoneAt(plain(player.group.position)).id
    player.action = 'idle'
    player.actionUntil = 0
    if (this.viewMode === 'first') player.group.rotation.y = this.cameraYaw + Math.PI
    const pet = this.pets.get(this.localPetId)
    if (pet) {
      pet.travelMode = 'companion'
      pet.returnStartedAt = 0
      pet.explorePauseUntil = 0
      pet.group.position.copy(this.viewMode === 'first'
        ? firstPersonCompanionPoint(target, this.cameraYaw, FIRST_PERSON_PET_FORWARD, FIRST_PERSON_PET_RIGHT)
        : new THREE.Vector3(target.x + 1.1, 0, target.z + 0.8))
      this.resolveActorPosition(pet.id, pet.group.position, pet.collisionRadius)
      pet.group.position.y = this.petGroundHeight(pet)
      pet.target.copy(pet.group.position)
      pet.zoneId = player.zoneId
      pet.action = 'idle'
      pet.busyUntil = 0
    }
    this.shadowRefreshDirty = true
    this.updatePointLights(true)
    this.snapshotAt = 0
    this.emitSnapshot(performance.now())
    return true
  }

  recallPet() {
    const player = this.players.get(this.localPlayerId)
    const pet = this.pets.get(this.localPetId)
    if (!player || !pet) return
    if (pet.travelMode === 'exploring') this.showPetLocator(pet)
    pet.travelMode = 'returning'
    pet.returnStartedAt = Date.now()
    pet.busyUntil = 0
    pet.explorePauseUntil = 0
    pet.target.copy(this.companionTargetFor(player, pet))
    pet.action = pet.group.position.distanceTo(pet.target) > 1 ? 'run' : 'idle'
  }

  private nearestSeat(position: THREE.Vector3, maxDistance = 2.2) {
    let nearest: SeatInfo | null = null
    let nearestDistance = maxDistance
    for (const seat of this.environment.seats) {
      const distance = Math.hypot(position.x - seat.position.x, position.z - seat.position.z)
      if (distance >= nearestDistance) continue
      nearest = seat
      nearestDistance = distance
    }
    return nearest
  }

  toggleNearestSeat() {
    const player = this.players.get(this.localPlayerId)
    if (!player) return false
    if (player.seatedSeat) {
      player.seatedSeat = null
      player.group.position.y = 0
      this.verticalVelocity = 0
      this.grounded = true
        player.action = 'idle'
      player.actionUntil = 0
      this.resolvePosition(player.group.position, player.collisionRadius)
      player.target.copy(player.group.position)
      return false
    }
    const seat = this.nearestSeat(player.group.position)
    if (!seat) return false
    player.seatedSeat = seat
    player.group.position.set(seat.position.x, seat.position.y, seat.position.z)
    this.verticalVelocity = 0
    this.grounded = true
    player.group.rotation.y = seat.rotation
    player.target.copy(player.group.position)
    player.action = 'sit'
    player.actionUntil = Number.POSITIVE_INFINITY
    this.cameraYaw = this.viewMode === 'third' ? seat.rotation : seat.rotation + Math.PI
    this.cameraPitch = Math.max(this.cameraPitch, 0.22)
    if (this.viewMode === 'third') this.cameraDistance = Math.max(this.cameraDistance, 6.8)
    this.localVelocity.set(0, 0, 0)
    this.localMoving = false
    this.localRunning = false
    const pet = this.pets.get(this.localPetId)
    if (pet) {
      pet.target.set(seat.position.x + 1.15, 0, seat.position.z + 0.65)
      this.resolvePosition(pet.target, pet.collisionRadius, canPetSwim(pet.custom.species))
    }
    return true
  }

  correctLocalPosition(playerPosition: Vec3, petPosition: Vec3, zoneId: string) {
    const player = this.players.get(this.localPlayerId)
    const pet = this.pets.get(this.localPetId)
    if (!player || !pet) return
    // A seated player owns an exact anchor until movement explicitly stands them up.
    if (player.seatedSeat) return
    const targetPlayer = vec(playerPosition)
    const targetPet = vec(petPosition)
    this.resolveActorPosition(player.id, targetPlayer, player.collisionRadius)
    this.resolveActorPosition(pet.id, targetPet, pet.collisionRadius)
    // Horizontal authority corrections must not cancel an in-progress local
    // jump. The server snapshot carries the ground plane, not the client's arc.
    if (!this.grounded) targetPlayer.y = player.group.position.y
    const snapDistance = player.group.position.distanceTo(targetPlayer)
    if (snapDistance > 4.5) {
      player.group.position.copy(targetPlayer)
      pet.group.position.copy(targetPet)
      this.localVelocity.set(0, 0, 0)
      this.verticalVelocity = 0
      this.grounded = true
        this.correctionTargetPlayer = null
      this.correctionTargetPet = null
    } else {
      this.correctionTargetPlayer = targetPlayer
      this.correctionTargetPet = targetPet
      this.correctionStartedAt = performance.now()
      this.correctionUntil = this.correctionStartedAt + 180
    }
    player.target.copy(targetPlayer)
    player.zoneId = zoneId
    pet.target.copy(targetPet)
    pet.zoneId = zoneId
  }

  triggerInteraction(interaction: InteractionEvent) {
    const source = this.getEntity(interaction.fromId)
    const target = this.getEntity(interaction.targetId)
    if (!source || !target) return
    const sourcePosition = source.group.position
    const targetPosition = target.group.position
    const face = Math.atan2(targetPosition.x - sourcePosition.x, targetPosition.z - sourcePosition.z)
    source.group.rotation.y = face
    target.group.rotation.y = face + Math.PI
    const now = Date.now()
    if (interaction.action === 'play') {
      const action = interaction.activity === 'Sing together' ? 'dance' : 'play'
      if (this.isPet(source)) {
        source.action = action
        source.busyUntil = now + interaction.duration
        source.mood = 'excited'
      }
      if (this.isPet(target)) {
        target.action = action
        target.busyUntil = now + interaction.duration
        target.mood = 'excited'
      }
      if (interaction.activity === 'Play ball' && this.companionBalls.length < 6) {
        const ball = this.environment.ball.clone()
        ball.position.copy(sourcePosition)
        ball.position.y = 0.24
        this.scene.add(ball)
        const duration = THREE.MathUtils.clamp(Number(interaction.duration) || 2100, 500, 5000)
        this.companionBalls.push({ ball, start: sourcePosition.clone(), end: targetPosition.clone(), startedAt: performance.now(), duration })
      }
      if (interaction.activity === 'Sing together') {
        this.speak(source.id, '♪', interaction.duration)
        this.speak(target.id, '♫', interaction.duration)
      }
      this.spawnHearts(targetPosition, 4)
      this.spawnSparkles(targetPosition, '#f0b96b', 9)
    } else if (interaction.action === 'pet') {
      if (!this.isPet(source)) {
        source.action = 'pet'
        source.actionUntil = now + interaction.duration
      }
      if (this.isPet(target)) {
        target.action = 'pet'
        target.busyUntil = now + interaction.duration
        target.mood = 'excited'
      }
      this.spawnHearts(targetPosition, 3)
      this.spawnSparkles(targetPosition, '#e99c9f', 6)
    } else {
      if (!this.isPet(source)) {
        source.action = 'wave'
        source.actionUntil = now + interaction.duration
      }
      if (this.isPet(target)) {
        target.action = 'pet'
        target.busyUntil = now + interaction.duration
      }
      this.spawnHearts(targetPosition, 1)
      this.spawnSparkles(sourcePosition, '#e8d7a1', 5)
    }
    if (this.selectedId === target.id) this.setSelected(target.id)
  }

  setZonePropOpen(zoneId: InteractiveZoneId, open?: boolean) {
    const next = open ?? !this.zonePropOpen[zoneId]
    this.zonePropOpen[zoneId] = next
    const player = this.players.get(this.localPlayerId)
    if (player) {
      player.action = 'point'
      player.actionUntil = Date.now() + 900
      const sparklePos = player.group.position.clone().add(new THREE.Vector3(0, 1.1, 0))
      this.spawnSparkles(sparklePos, next ? '#f5cf7a' : '#b7d4c8', 6)
    }
    if (this.reduced) this.zonePropProgress[zoneId] = next ? 1 : 0
    return next
  }

  triggerZoneBurst(zoneId: InteractiveZoneId) {
    const player = this.players.get(this.localPlayerId)
    const pet = this.pets.get(this.localPetId)
    const now = Date.now()
    if (player) {
      player.action = 'throw'
      player.actionUntil = now + 1050
    }
    if (pet && !pet.wellbeing.sleeping) {
      pet.action = 'cheer'
      pet.busyUntil = now + 2200
      pet.mood = 'excited'
    }
    this.spawnWindGust(26, zoneId)
    if (player) {
      const origin = player.group.position.clone().add(new THREE.Vector3(0, 1.1, 0))
      const color = zoneId === 'jacaranda-station'
        ? '#b49be8'
        : zoneId === 'autumn-maple-island'
          ? '#e87842'
          : zoneId === 'winter-hot-spring'
            ? '#dceeff'
            : '#f3aec4'
      this.spawnSparkles(origin, color, 10)
      this.spawnHearts(origin, 3)
    }
  }

  triggerEmote(action: EmoteAction) {
    const player = this.players.get(this.localPlayerId)
    const pet = this.pets.get(this.localPetId)
    if (!player) return
    const now = Date.now()
    const duration = action === 'dance' || action === 'trick' ? 5200 : action === 'cheer' ? 3200 : 2600
    const playerAction: WorldAction = action === 'trick' ? 'cheer' : action
    player.action = playerAction
    player.actionUntil = now + duration
    const petCanJoinEmote = pet && !pet.wellbeing.sleeping && (
      pet.busyUntil < now || ['idle', 'wave', 'cheer', 'dance', 'point', 'throw', 'trick'].includes(pet.action)
    )
    if (pet && petCanJoinEmote) {
      pet.action = action === 'trick' ? 'trick' : action === 'wave' ? 'idle' : action
      pet.busyUntil = now + duration
      pet.mood = 'excited'
      pet.wanderAt = now + duration + 500
    }
    const position = player.group.position.clone().add(new THREE.Vector3(0, 1.15, 0))
    this.spawnHearts(position, action === 'dance' || action === 'trick' ? 4 : 2)
    this.spawnSparkles(position, action === 'cheer' ? '#f2c66d' : '#dfa8a0', action === 'dance' ? 10 : 5)
  }

  throwBall() {
    const ball = this.environment.ball
    const player = this.players.get(this.localPlayerId)
    const pet = this.pets.get(this.localPetId)
    if (!player || !pet) return
    const angle = Math.random() * Math.PI * 2
    const end = new THREE.Vector3(-11 + Math.cos(angle) * 3.4, 0.24, -2 + Math.sin(angle) * 3.4)
    this.ballFlight = {
      start: ball.position.clone(),
      end,
      startedAt: performance.now(),
      duration: 780,
    }
    pet.action = 'fetch'
    pet.busyUntil = Date.now() + 2600
    pet.target.copy(end)
    pet.mood = 'excited'
  }

  private spawnHearts(position: THREE.Vector3, count: number) {
    if (this.effects.length > 120) return
    for (let i = 0; i < count; i++) {
      const sprite = createHeartSprite()
      sprite.position.set(position.x + (Math.random() - 0.5) * 0.7, 0.85 + Math.random() * 0.4, position.z + (Math.random() - 0.5) * 0.7)
      sprite.scale.set(0.25, 0.25, 1)
      sprite.userData.baseScale = 0.25
      this.scene.add(sprite)
      this.effects.push({
        sprite,
        velocity: new THREE.Vector3((Math.random() - 0.5) * 0.35, 0.8 + Math.random() * 0.35, (Math.random() - 0.5) * 0.35),
        life: 0,
        ttl: 1.45,
        gravity: 0.05,
      })
    }
  }

  private spawnSparkles(position: THREE.Vector3, color: string, count = 6) {
    if (this.effects.length > 120) return
    for (let i = 0; i < count; i++) {
      const sprite = createSoftParticleSprite(i % 2 ? color : '#fff5c8')
      sprite.position.set(position.x + (Math.random() - 0.5) * 0.75, 0.8 + Math.random() * 0.8, position.z + (Math.random() - 0.5) * 0.75)
      sprite.scale.setScalar(0.13 + Math.random() * 0.09)
      sprite.userData.baseScale = sprite.scale.x
      this.scene.add(sprite)
      this.effects.push({
        sprite,
        velocity: new THREE.Vector3((Math.random() - 0.5) * 1.0, 0.6 + Math.random() * 0.6, (Math.random() - 0.5) * 1.0),
        life: 0,
        ttl: 0.9,
        gravity: 0.15,
      })
    }
  }

  private spawnDust(position: THREE.Vector3, color = '#d8cbb3', count = 1) {
    if (this.effects.length > 120) return
    for (let i = 0; i < count; i++) {
      const sprite = createSoftParticleSprite(color)
      sprite.position.set(position.x + (Math.random() - 0.5) * 0.3, 0.1, position.z + (Math.random() - 0.5) * 0.3)
      sprite.scale.setScalar(0.12 + Math.random() * 0.07)
      sprite.userData.baseScale = sprite.scale.x
      this.scene.add(sprite)
      this.effects.push({
        sprite,
        velocity: new THREE.Vector3((Math.random() - 0.5) * 0.22, 0.18 + Math.random() * 0.15, (Math.random() - 0.5) * 0.22),
        life: 0,
        ttl: 0.62,
        gravity: -0.04,
      })
    }
  }

  private spawnWindGust(count = 18, zoneOverride?: string) {
    const origin = this.players.get(this.localPlayerId)?.group.position ?? this.camera.position
    const currentZoneId = zoneOverride ?? zoneAt(plain(origin)).id
    const palette = currentZoneId === 'spring-art-studio'
      ? ['#f7b7c8', '#ee91aa', '#ffd9e2', '#d97d98', '#f4c4b4']
      : currentZoneId === 'jacaranda-station'
        ? ['#9f8be6', '#b7a4f0', '#7e6bc2', '#dfd2ff', '#c9b4f5']
        : currentZoneId === 'autumn-maple-island'
          ? ['#9b1c14', '#c9361d', '#e45a22', '#f08a32', '#7c120f']
          : currentZoneId === 'winter-hot-spring'
            ? ['#f7fbff', '#dce9f7', '#c9dced', '#ffffff', '#b9cfe4']
            : currentZoneId === 'sakura-waterside-room'
              ? ['#fff1f5', '#f7bdd0', '#ee9bb7', '#ffe0e8', '#f4c7d4']
              : ['#7f9f5f', '#a4b765', '#c0a45f', '#77925a', '#b7835f']
    const available = Math.max(0, 42 - this.windLeaves.length)
    const spawnCount = Math.min(count, available)
    for (let index = 0; index < spawnCount; index++) {
      const angle = Math.random() * Math.PI * 2
      const radius = 2.5 + Math.random() * 9
      const sprite = createWindLeafSprite(palette[index % palette.length])
      const baseScale = 0.1 + Math.random() * 0.1
      sprite.position.set(
        origin.x + Math.cos(angle) * radius,
        1.8 + Math.random() * 5.2,
        origin.z + Math.sin(angle) * radius,
      )
      sprite.scale.set(baseScale, baseScale * 0.72, 1)
      sprite.material.rotation = Math.random() * Math.PI * 2
      sprite.material.opacity = 0.76 + Math.random() * 0.24
      this.scene.add(sprite)
      this.windLeaves.push({
        sprite,
        velocity: new THREE.Vector3(1.1 + Math.random() * 1.5, -0.16 - Math.random() * 0.3, 0.25 + Math.random() * 0.7),
        spin: (Math.random() - 0.5) * 5.5,
        flutter: Math.random() * Math.PI * 2,
        life: 0,
        ttl: 4.5 + Math.random() * 3.2,
        baseScale,
      })
    }
    return spawnCount
  }

  private updateWindLeaves(dt: number) {
    for (const leaf of this.windLeaves) {
      leaf.life += dt
      leaf.flutter += dt * (2.4 + leaf.spin * 0.15)
      leaf.velocity.y = Math.max(-0.52, leaf.velocity.y - dt * 0.08)
      leaf.sprite.position.addScaledVector(leaf.velocity, dt)
      leaf.sprite.position.x += Math.sin(leaf.flutter * 2.1) * dt * this.windStrength * 0.5
      leaf.sprite.position.z += Math.cos(leaf.flutter * 1.7) * dt * this.windStrength * 0.32
      leaf.sprite.material.rotation += leaf.spin * dt
      const pulse = 0.78 + Math.abs(Math.sin(leaf.flutter)) * 0.28
      leaf.sprite.scale.set(leaf.baseScale * pulse, leaf.baseScale * 0.72, 1)
    }
    const finished = this.windLeaves.filter(leaf => leaf.life >= leaf.ttl || leaf.sprite.position.y < 0.06)
    for (const leaf of finished) {
      this.scene.remove(leaf.sprite)
      leaf.sprite.material.dispose()
    }
    this.windLeaves = this.windLeaves.filter(leaf => leaf.life < leaf.ttl && leaf.sprite.position.y >= 0.06)
  }

  debugWindGust() {
    return this.spawnWindGust(20)
  }

  private walkableSurfaceAt(x: number, z: number): WalkableSurface | null {
    let selected: WalkableSurface | null = null
    for (const surface of this.environment.surfaces) {
      const dx = x - surface.x
      const dz = z - surface.z
      const cos = Math.cos(surface.rotation)
      const sin = Math.sin(surface.rotation)
      const localX = dx * cos - dz * sin
      const localZ = dx * sin + dz * cos
      if (Math.abs(localX) > surface.width * 0.5 || Math.abs(localZ) > surface.depth * 0.5) continue
      if (!selected || surface.height > selected.height) selected = surface
    }
    return selected
  }

  private groundHeightAt(x: number, z: number) {
    return Math.max(this.walkableSurfaceAt(x, z)?.height ?? 0, habitatSurfaceAt(x, z))
  }

  private petGroundHeight(pet: PetEntity) {
    const { x, z } = pet.group.position
    return Math.max(this.groundHeightAt(x, z), canPetSwim(pet.custom.species) ? swimAreaAt(x, z)?.y ?? 0 : 0)
  }

  private snapPetToGround(pet: PetEntity, dt: number) {
    const position = pet.group.position
    const ground = this.petGroundHeight(pet)
    if (canPetSwim(pet.custom.species)) {
      position.y = THREE.MathUtils.damp(position.y, ground, 14, dt)
    } else if ((!pet.isRemote || position.y <= 0.5) && Math.abs(ground - position.y) <= 0.42) {
      position.y = ground
    }
  }

  private resolvePosition(position: THREE.Vector3, radius = 0.28, swimmer = false) {
    position.x = THREE.MathUtils.clamp(position.x, -WORLD_BOUNDS + radius, WORLD_BOUNDS - radius)
    position.z = THREE.MathUtils.clamp(position.z, -WORLD_BOUNDS + radius, WORLD_BOUNDS - radius)
    const pushOut = (centerX: number, centerZ: number, obstacleRadius: number) => {
      const dx = position.x - centerX
      const dz = position.z - centerZ
      const distance = Math.hypot(dx, dz)
      const minDistance = obstacleRadius + radius + STATIC_COLLISION_SKIN
      if (distance < minDistance) {
        const scale = distance < 0.001 ? 1 : minDistance / distance
        position.x = centerX + (distance < 0.001 ? minDistance : dx * scale)
        position.z = centerZ + (distance < 0.001 ? minDistance : dz * scale)
      }
    }
    for (let pass = 0; pass < 48; pass++) {
      let pushX = 0
      let pushZ = 0
      let collisions = 0
      let deepestDepth = 0
      let deepestX = 0
      let deepestZ = 0
      let deepestRadius = 0
      let deepestNormalX = 1
      let deepestNormalZ = 0
      for (const collider of this.collisionGrid.near(position.x, position.z, radius + 0.6)) {
        if (collider.kind === 'water' && (this.groundHeightAt(position.x, position.z) > 0.1 || (swimmer && swimAreaAt(collider.x, collider.z)))) continue
        if (collider.kind !== 'water' && position.y > (collider.height ?? 1.4) + 0.06) continue
        const dx = position.x - collider.x
        const dz = position.z - collider.z
        const distance = Math.hypot(dx, dz)
        const depth = collider.radius + radius + STATIC_COLLISION_SKIN - distance
        if (depth <= 0) continue
        const nx = distance < 0.001 ? 1 : dx / distance
        const nz = distance < 0.001 ? 0 : dz / distance
        pushX += nx * depth
        pushZ += nz * depth
        collisions++
        if (depth > deepestDepth) {
          deepestDepth = depth
          deepestX = collider.x
          deepestZ = collider.z
          deepestRadius = collider.radius
          deepestNormalX = nx
          deepestNormalZ = nz
        }
      }
      const shore = swimmer ? null : dryHabitatPosition(position.x, position.z)
      if (shore) {
        position.x = shore.x
        position.z = shore.z
        continue
      }
      if (!collisions) break
      position.x += pushX / Math.max(1, collisions) * 1.2 + deepestNormalX * deepestDepth * 0.22
      position.z += pushZ / Math.max(1, collisions) * 1.2 + deepestNormalZ * deepestDepth * 0.22
      pushOut(deepestX, deepestZ, deepestRadius)
    }
    return position
  }

  private resolveDynamicOverlap(id: string, position: THREE.Vector3, radius: number) {
    const pushOut = (centerX: number, centerZ: number, obstacleRadius: number) => {
      const dx = position.x - centerX
      const dz = position.z - centerZ
      const distance = Math.hypot(dx, dz)
      const minDistance = obstacleRadius + radius + DYNAMIC_COLLISION_SKIN
      if (distance >= minDistance) return
      const scale = distance < 0.001 ? 1 : minDistance / distance
      position.x = centerX + (distance < 0.001 ? minDistance : dx * scale)
      position.z = centerZ + (distance < 0.001 ? minDistance : dz * scale)
    }
    for (const player of this.players.values()) {
      if (player.id === id || !player.group.visible) continue
      if (Math.abs(player.group.position.y - position.y) > 1.1) continue
      pushOut(player.group.position.x, player.group.position.z, player.collisionRadius)
    }
    for (const pet of this.pets.values()) {
      if (pet.id === id || !pet.group.visible || position.y > 0.72) continue
      pushOut(pet.group.position.x, pet.group.position.z, pet.collisionRadius)
    }
    return position
  }

  private resolveActorPosition(id: string, position: THREE.Vector3, radius: number) {
    const swimmer = canPetSwim(this.pets.get(id)?.custom.species ?? '')
    for (let pass = 0; pass < 3; pass++) {
      this.resolvePosition(position, radius, swimmer)
      this.resolveDynamicOverlap(id, position, radius)
    }
    this.resolvePosition(position, radius, swimmer)
    return position
  }

  private resolveAllDynamicOverlaps() {
    type Agent = {
      id: string
      group: THREE.Group
      radius: number
      locked: boolean
      swimmer?: boolean
    }
    const agents: Agent[] = [
      ...[...this.players.values()]
        .filter(player => player.group.visible)
        .map(player => ({ id: player.id, group: player.group, radius: player.collisionRadius, locked: player.isLocal })),
      ...[...this.pets.values()]
        .filter(pet => pet.group.visible)
        .map(pet => ({ id: pet.id, group: pet.group, radius: pet.collisionRadius, locked: false, swimmer: canPetSwim(pet.custom.species) })),
    ]
    for (let pass = 0; pass < 3; pass++) {
      let corrected = false
      for (let leftIndex = 0; leftIndex < agents.length; leftIndex++) {
        const left = agents[leftIndex]
        for (let rightIndex = leftIndex + 1; rightIndex < agents.length; rightIndex++) {
          const right = agents[rightIndex]
          let dx = right.group.position.x - left.group.position.x
          let dz = right.group.position.z - left.group.position.z
          let distance = Math.hypot(dx, dz)
          const minDistance = left.radius + right.radius + DYNAMIC_COLLISION_SKIN
          if (distance >= minDistance || Math.abs(left.group.position.y - right.group.position.y) > 1.1) continue
          if (distance < 0.001) {
            const angle = ((hashId(left.id) ^ hashId(right.id)) % 6283) / 1000
            dx = Math.cos(angle)
            dz = Math.sin(angle)
            distance = 1
          }
          const overlap = minDistance - distance
          const nx = dx / distance
          const nz = dz / distance
          let leftShare = 0.5
          let rightShare = 0.5
          if (left.locked && !right.locked) { leftShare = 0; rightShare = 1 }
          else if (right.locked && !left.locked) { leftShare = 1; rightShare = 0 }
          left.group.position.x -= nx * overlap * leftShare
          left.group.position.z -= nz * overlap * leftShare
          right.group.position.x += nx * overlap * rightShare
          right.group.position.z += nz * overlap * rightShare
          this.resolvePosition(left.group.position, left.radius, left.swimmer)
          this.resolvePosition(right.group.position, right.radius, right.swimmer)
          corrected = true
        }
      }
      if (!corrected) break
    }
  }

  private minStaticClearance(position: THREE.Vector3, radius: number, ignoreKinds: string[] = [], swimmer = false) {
    if (!swimmer && habitatWaterAt(position.x, position.z)) return -radius
    let clearance = Number.POSITIVE_INFINITY
    for (const collider of this.collisionGrid.near(position.x, position.z, radius + 0.6)) {
      if (ignoreKinds.includes(collider.kind)) continue
      if (collider.kind === 'water' && (this.groundHeightAt(position.x, position.z) > 0.1 || (swimmer && swimAreaAt(collider.x, collider.z)))) continue
      if (collider.kind !== 'water' && position.y > (collider.height ?? 1.4) + 0.06) continue
      const distance = Math.hypot(position.x - collider.x, position.z - collider.z)
      clearance = Math.min(clearance, distance - collider.radius - radius)
    }
    return Number.isFinite(clearance) ? clearance : null
  }

  debugAdvanceNetwork(steps = 1, dt = 1 / 60) {
    const count = Math.max(1, Math.min(120, Math.floor(Number(steps) || 1)))
    const step = THREE.MathUtils.clamp(Number(dt) || 1 / 60, 0.001, 0.05)
    for (let index = 0; index < count; index++) {
      for (const player of this.players.values()) this.updateRemotePlayer(player, step)
      for (const pet of this.pets.values()) {
        if (pet.isRemote) this.interpolateRemoteMotion(pet, step)
      }
      this.resolveAllDynamicOverlaps()
      this.updateMotionCollisionAudit()
    }
    return this.debugState()
  }

  debugEmitSnapshot() {
    this.snapshotAt = 0
    this.emitSnapshot(performance.now())
    return this.debugState()
  }

  debugAdvanceMovement(steps = 60, dt = 1 / 60) {
    const count = Math.max(1, Math.min(600, Math.floor(Number(steps) || 1)))
    const step = THREE.MathUtils.clamp(Number(dt) || 1 / 60, 0.001, 0.05)
    for (let index = 0; index < count; index++) this.updateLocalPlayer(step)
    return this.debugState()
  }

  debugPlaceLocal(x: number, z: number) {
    const player = this.players.get(this.localPlayerId)
    if (!player) return null
    player.seatedSeat = null
    player.group.position.set(x, this.groundHeightAt(x, z), z)
    this.resolveActorPosition(player.id, player.group.position, player.collisionRadius)
    player.group.position.y = this.groundHeightAt(player.group.position.x, player.group.position.z)
    player.target.copy(player.group.position)
    player.zoneId = zoneAt(plain(player.group.position)).id
    this.localVelocity.set(0, 0, 0)
    this.verticalVelocity = 0
    this.grounded = true
    this.coyoteUntil = performance.now() + 110
    return plain(player.group.position)
  }

  debugCollisionMap() {
    return {
      version: 1,
      generatedAt: new Date().toISOString(),
      bounds: WORLD_BOUNDS,
      zones: WORLD_ZONES.map(zone => ({
        id: zone.id,
        name: zone.name,
        center: zone.center,
        radius: zone.radius,
      })),
      surfaces: this.environment.surfaces.map(surface => ({ ...surface })),
      colliders: this.environment.colliders.map(collider => ({
        x: collider.x,
        z: collider.z,
        radius: collider.radius,
        cameraRadius: collider.cameraRadius ?? collider.radius,
        height: collider.height ?? 1.4,
        kind: collider.kind,
      })),
    }
  }

  debugCollisionAudit() {
    const agents = [
      ...[...this.players.values()]
        .filter(player => player.group.visible)
        .map(player => ({
          id: player.id,
          name: player.name,
          type: 'player' as const,
          position: player.group.position,
          radius: player.collisionRadius,
          seated: Boolean(player.seatedSeat),
        })),
      ...[...this.pets.values()]
        .filter(pet => pet.group.visible)
        .map(pet => ({
          id: pet.id,
          name: pet.name,
          type: 'pet' as const,
          position: pet.group.position,
          radius: pet.collisionRadius,
          seated: false,
        })),
    ]
    const staticPenetrations = agents.flatMap(agent => {
      const clearance = this.minStaticClearance(agent.position, agent.radius, agent.seated ? ['bench'] : [])
      return clearance !== null && clearance < -0.015
        ? [{ id: agent.id, name: agent.name, type: agent.type, clearance }]
        : []
    })
    const dynamicPenetrations: Array<{ left: string; right: string; clearance: number }> = []
    for (let leftIndex = 0; leftIndex < agents.length; leftIndex++) {
      for (let rightIndex = leftIndex + 1; rightIndex < agents.length; rightIndex++) {
        const left = agents[leftIndex]
        const right = agents[rightIndex]
        if (Math.abs(left.position.y - right.position.y) > 1.1) continue
        const clearance = distance2D(plain(left.position), plain(right.position)) - left.radius - right.radius - DYNAMIC_COLLISION_SKIN
        if (clearance < -0.02) dynamicPenetrations.push({ left: left.name, right: right.name, clearance })
      }
    }
    const waypointPenetrations = BOT_PLAYERS.flatMap(bot => bot.waypoints.flatMap((waypoint, index) => {
      let nearestCollider: { kind: string; x: number; z: number; radius: number } | null = null
      let clearance = Number.POSITIVE_INFINITY
      for (const collider of this.collisionGrid.near(waypoint.x, waypoint.z, PLAYER_COLLISION_RADIUS + 0.6)) {
        const candidate = Math.hypot(waypoint.x - collider.x, waypoint.z - collider.z) - collider.radius - PLAYER_COLLISION_RADIUS
        if (candidate < clearance) {
          clearance = candidate
          nearestCollider = { kind: collider.kind, x: collider.x, z: collider.z, radius: collider.radius }
        }
      }
      return Number.isFinite(clearance) && clearance < -0.01
        ? [{ bot: bot.name, waypoint: index, x: waypoint.x, z: waypoint.z, clearance, collider: nearestCollider }]
        : []
    }))
    const boundsPenetrations = agents.filter(agent => (
      Math.abs(agent.position.x) > WORLD_BOUNDS - agent.radius + 0.001 ||
      Math.abs(agent.position.z) > WORLD_BOUNDS - agent.radius + 0.001
    )).map(agent => ({ id: agent.id, name: agent.name }))
    const collidersByKind = this.environment.colliders.reduce<Record<string, number>>((counts, collider) => {
      counts[collider.kind] = (counts[collider.kind] ?? 0) + 1
      return counts
    }, {})
    return {
      colliders: this.environment.colliders.length,
      collidersByKind,
      agents: agents.length,
      staticPenetrations,
      dynamicPenetrations,
      waypointPenetrations,
      boundsPenetrations,
      motion: {
        ...this.motionCollisionAudit,
        penetrations: this.motionCollisionAudit.penetrations.map(item => ({ ...item })),
      },
    }
  }

  debugResetMotionCollisionAudit() {
    this.motionCollisionAudit = {
      samples: 0,
      movingSamples: 0,
      agents: 0,
      minStaticClearance: null,
      minDynamicClearance: null,
      penetrations: [],
    }
    return this.debugCollisionAudit().motion
  }

  debugStaticClearanceAt(x: number, z: number, radius = 0.34) {
    const position = new THREE.Vector3(x, this.groundHeightAt(x, z), z)
    const clearance = this.minStaticClearance(position, radius)
    return {
      clearance,
      blocked: clearance !== null && clearance <= 0,
      nearby: this.collisionGrid.near(x, z, radius + 2).map(collider => ({
        kind: collider.kind,
        x: collider.x,
        z: collider.z,
        radius: collider.radius,
      })),
    }
  }

  debugCollisionProbe(radius = 0.34) {
    const penetrations: Array<{
      kind: string
      x: number
      z: number
      clearance: number
      nearby: Array<{ kind: string; x: number; z: number; radius: number }>
    }> = []
    let worstClearance = Number.POSITIVE_INFINITY
    for (const [index, collider] of this.environment.colliders.entries()) {
      const angle = ((hashId(`${collider.kind}:${index}:${collider.x}:${collider.z}`) % 6283) / 1000)
      const position = new THREE.Vector3(
        collider.x + Math.cos(angle) * (collider.radius + radius + 1.15),
        0,
        collider.z + Math.sin(angle) * (collider.radius + radius + 1.15),
      )
      const direction = new THREE.Vector3(collider.x - position.x, 0, collider.z - position.z).normalize()
      this.resolvePosition(position, radius)
      for (let step = 0; step < 48; step++) {
        position.addScaledVector(direction, 0.055)
        this.resolvePosition(position, radius)
        const clearance = this.minStaticClearance(position, radius)
        if (clearance !== null) {
          worstClearance = Math.min(worstClearance, clearance)
          if (clearance < -0.02 && penetrations.length < 12 && !penetrations.some(item => item.kind === collider.kind && item.x === collider.x && item.z === collider.z)) {
            const nearby = this.environment.colliders
              .filter(item => Math.hypot(item.x - position.x, item.z - position.z) < item.radius + radius + 0.25)
              .map(item => ({ kind: item.kind, x: item.x, z: item.z, radius: item.radius }))
            penetrations.push({ kind: collider.kind, x: collider.x, z: collider.z, clearance, nearby })
          }
        }
      }
    }
    return {
      probes: this.environment.colliders.length,
      radius,
      worstClearance: Number.isFinite(worstClearance) ? worstClearance : null,
      penetrations,
    }
  }

  private minDynamicClearance(id: string, radius: number) {
    const entity = this.players.get(id) ?? this.pets.get(id)
    if (!entity) return null
    let clearance = Number.POSITIVE_INFINITY
    for (const player of this.players.values()) {
      if (player.id === id || !player.group.visible) continue
      clearance = Math.min(clearance, player.group.position.distanceTo(entity.group.position) - player.collisionRadius - radius - DYNAMIC_COLLISION_SKIN)
    }
    for (const pet of this.pets.values()) {
      if (pet.id === id || !pet.group.visible) continue
      clearance = Math.min(clearance, pet.group.position.distanceTo(entity.group.position) - pet.collisionRadius - radius - DYNAMIC_COLLISION_SKIN)
    }
    return Number.isFinite(clearance) ? clearance : null
  }

  private updateMotionCollisionAudit() {
    if (this.frameCounter % 15 !== 0) return
    const agents: Array<{ entity: PlayerEntity | PetEntity; type: 'player' | 'pet'; seated: boolean }> = [
      ...[...this.players.values()]
        .filter(player => player.group.visible)
        .map(player => ({ entity: player, type: 'player' as const, seated: Boolean(player.seatedSeat) })),
      ...[...this.pets.values()]
        .filter(pet => pet.group.visible)
        .map(pet => ({ entity: pet, type: 'pet' as const, seated: false })),
    ]
    this.motionCollisionAudit.agents = agents.length
    for (const agent of agents) {
      const staticClearance = this.minStaticClearance(agent.entity.group.position, agent.entity.collisionRadius, agent.seated ? ['bench', 'structure'] : [])
      const dynamicClearance = this.minDynamicClearance(agent.entity.id, agent.entity.collisionRadius)
      this.motionCollisionAudit.samples++
      if (agent.entity.action === 'walk' || agent.entity.action === 'run' || agent.entity.action === 'fetch' ||
        (agent.type === 'player' && Number((agent.entity as PlayerEntity).botMotion?.speed) > 0.1)) {
        this.motionCollisionAudit.movingSamples++
      }
      if (staticClearance !== null) {
        this.motionCollisionAudit.minStaticClearance = this.motionCollisionAudit.minStaticClearance === null
          ? staticClearance
          : Math.min(this.motionCollisionAudit.minStaticClearance, staticClearance)
      }
      if (dynamicClearance !== null) {
        this.motionCollisionAudit.minDynamicClearance = this.motionCollisionAudit.minDynamicClearance === null
          ? dynamicClearance
          : Math.min(this.motionCollisionAudit.minDynamicClearance, dynamicClearance)
      }
      if ((staticClearance !== null && staticClearance < -0.005) || (dynamicClearance !== null && dynamicClearance < -0.005)) {
        if (!this.motionCollisionAudit.penetrations.some(item => item.id === agent.entity.id) && this.motionCollisionAudit.penetrations.length < 12) {
          this.motionCollisionAudit.penetrations.push({
            id: agent.entity.id,
            name: agent.entity.name,
            type: agent.type,
            staticClearance,
            dynamicClearance,
          })
        }
      }
    }
  }

  private enqueueRemoteMotion(entity: PlayerEntity | PetEntity, position: THREE.Vector3) {
    const now = performance.now()
    entity.remoteFrom.copy(entity.group.position)
    entity.remoteTo.copy(position)
    entity.target.copy(position)
    entity.remoteStartedAt = now
    const interval = entity.lastPresenceAt > 0 ? (now - entity.lastPresenceAt) / 1000 : 0.18
    const distance = entity.remoteFrom.distanceTo(position)
    const peakSpeed = 'walkPhase' in entity ? 5.8 : 11
    const distanceDuration = distance / Math.max(0.1, peakSpeed / 1.5)
    entity.remoteDuration = THREE.MathUtils.clamp(Math.max(interval, distanceDuration), 0.1, 1.2)
    entity.lastPresenceAt = now
  }

  private interpolateRemoteMotion(entity: PlayerEntity | PetEntity, dt: number) {
    if (entity.remoteStartedAt <= 0) return false
    const elapsed = (performance.now() - entity.remoteStartedAt) / 1000
    const progress = THREE.MathUtils.clamp(elapsed / entity.remoteDuration, 0, 1)
    const eased = progress * progress * (3 - 2 * progress)
    const dx = entity.remoteTo.x - entity.remoteFrom.x
    const dz = entity.remoteTo.z - entity.remoteFrom.z
    entity.group.position.lerpVectors(entity.remoteFrom, entity.remoteTo, eased)
    if (Math.hypot(dx, dz) > 0.015) {
      entity.group.rotation.y = angleLerp(entity.group.rotation.y, Math.atan2(dx, dz), frameRateAlpha(14, dt))
      if ('walkPhase' in entity) entity.walkPhase += dt * 7
      return true
    }
    return false
  }

  private steerDirection(position: THREE.Vector3, target: THREE.Vector3, radius: number, previousOffset: number, swimmer = false) {
    const desired = target.clone().sub(position)
    desired.y = 0
    if (desired.lengthSq() < 0.0001) return { direction: desired, offset: 0 }
    desired.normalize()
    const targetDistance = position.distanceTo(target)
    const probe = Math.min(1.25, Math.max(0.62, targetDistance * 0.35))
    const directProbe = position.clone().addScaledVector(desired, probe)
    const directClearance = this.minStaticClearance(directProbe, radius + STATIC_COLLISION_SKIN, [], swimmer) ?? Number.POSITIVE_INFINITY
    if (directClearance > 0.03) return { direction: desired, offset: 0 }

    const dx = target.x - position.x
    const dz = target.z - position.z
    const segmentLengthSq = dx * dx + dz * dz
    let nearestBlocker: { x: number; z: number; radius: number; t: number } | null = null
    const midpointX = (position.x + target.x) * 0.5
    const midpointZ = (position.z + target.z) * 0.5
    for (const collider of this.collisionGrid.near(midpointX, midpointZ, targetDistance * 0.5 + 4)) {
      if (swimmer && collider.kind === 'water' && swimAreaAt(collider.x, collider.z)) continue
      const t = THREE.MathUtils.clamp(((collider.x - position.x) * dx + (collider.z - position.z) * dz) / segmentLengthSq, 0, 1)
      if (t < 0.02 || t > 0.98) continue
      const nearestX = position.x + dx * t
      const nearestZ = position.z + dz * t
      const clearance = Math.hypot(collider.x - nearestX, collider.z - nearestZ) - collider.radius - radius
      if (clearance < 0.28 && (!nearestBlocker || t < nearestBlocker.t)) {
        nearestBlocker = { x: collider.x, z: collider.z, radius: collider.radius, t }
      }
    }
    if (nearestBlocker) {
      const radialX = position.x - nearestBlocker.x
      const radialZ = position.z - nearestBlocker.z
      const radialLength = Math.hypot(radialX, radialZ) || 1
      const tangentAX = -radialZ / radialLength
      const tangentAZ = radialX / radialLength
      const tangentBX = radialZ / radialLength
      const tangentBZ = -radialX / radialLength
      const scoreA = tangentAX * desired.x + tangentAZ * desired.z + Math.sign(previousOffset || 1) * 0.06
      const scoreB = tangentBX * desired.x + tangentBZ * desired.z - Math.sign(previousOffset || 1) * 0.06
      const tangentX = scoreA >= scoreB ? tangentAX : tangentBX
      const tangentZ = scoreA >= scoreB ? tangentAZ : tangentBZ
      const direction = new THREE.Vector3(tangentX * 0.86 + desired.x * 0.14, 0, tangentZ * 0.86 + desired.z * 0.14).normalize()
      return { direction, offset: scoreA >= scoreB ? 1.2 : -1.2 }
    }

    const bestDirection = desired.clone()
    const candidate = new THREE.Vector3()
    const candidateProbe = new THREE.Vector3()
    let bestOffset = 0
    let bestScore = Number.NEGATIVE_INFINITY
    for (const offset of [0.28, -0.28, 0.55, -0.55, 0.85, -0.85, 1.2, -1.2, 1.55, -1.55]) {
      candidate.copy(desired).applyAxisAngle(Y_AXIS, offset)
      candidateProbe.copy(position).addScaledVector(candidate, probe)
      const clearance = this.minStaticClearance(candidateProbe, radius + STATIC_COLLISION_SKIN, [], swimmer) ?? Number.POSITIVE_INFINITY
      const score = clearance - Math.abs(offset) * 0.22 - Math.abs(offset - previousOffset) * 0.08 + candidate.dot(desired) * 0.18
      if (score > bestScore) {
        bestScore = score
        bestDirection.copy(candidate)
        bestOffset = offset
      }
    }
    return { direction: bestDirection, offset: bestOffset }
  }

  private pathHasClearance(from: THREE.Vector3, to: THREE.Vector3, radius: number, swimmer = false) {
    for (let step = 1; step <= 6; step++) {
      const t = step / 7
      const x = THREE.MathUtils.lerp(from.x, to.x, t)
      const z = THREE.MathUtils.lerp(from.z, to.z, t)
      const clearance = this.minStaticClearance(this.visibilityProbe.set(x, 0, z), radius + STATIC_COLLISION_SKIN, [], swimmer) ?? Number.POSITIVE_INFINITY
      if (clearance < 0.025) return false
    }
    return true
  }

  private reachableCompanionTarget(owner: THREE.Vector3, preferred: THREE.Vector3, radius: number, swimmer = false) {
    const preferredDistance = owner.distanceTo(preferred)
    if ((this.minStaticClearance(preferred, radius, [], swimmer) ?? Number.POSITIVE_INFINITY) > 0.04 && this.pathHasClearance(owner, preferred, radius, swimmer)) {
      return preferred
    }
    const offset = preferred.clone().sub(owner)
    offset.y = 0
    const preferredAngle = Math.atan2(offset.z, offset.x)
    let best = preferred.clone()
    let bestScore = Number.NEGATIVE_INFINITY
    for (const distance of [4.2, 3.6, 3.0, 2.4]) {
      for (const angleOffset of [0, 0.25, -0.25, 0.5, -0.5, 0.75, -0.75, 1.0, -1.0, 1.3, -1.3]) {
        const angle = preferredAngle + angleOffset
        const candidate = new THREE.Vector3(owner.x + Math.cos(angle) * distance, 0, owner.z + Math.sin(angle) * distance)
        const clearance = this.minStaticClearance(candidate, radius, [], swimmer) ?? Number.POSITIVE_INFINITY
        if (clearance < 0.04 || !this.pathHasClearance(owner, candidate, radius, swimmer)) continue
        const score = clearance * 0.16 - Math.abs(angleOffset) * 0.9 - Math.abs(distance - preferredDistance) * 0.22
        if (score > bestScore) {
          bestScore = score
          best = candidate
        }
      }
    }
    if (Number.isFinite(bestScore)) return best
    const fallbackAngle = preferredAngle + (preferred.x >= owner.x ? 1.2 : -1.2)
    return new THREE.Vector3(owner.x + Math.cos(fallbackAngle) * 2.8, 0, owner.z + Math.sin(fallbackAngle) * 2.8)
  }

  private companionTargetFor(player: PlayerEntity, pet: PetEntity) {
    const facing = new THREE.Vector3(Math.sin(player.group.rotation.y), 0, Math.cos(player.group.rotation.y))
    const side = new THREE.Vector3(Math.cos(player.group.rotation.y), 0, -Math.sin(player.group.rotation.y))
    const preferred = this.viewMode === 'first'
      ? firstPersonCompanionPoint(player.group.position, this.cameraYaw, FIRST_PERSON_PET_FORWARD, FIRST_PERSON_PET_RIGHT)
      : player.group.position.clone()
        .addScaledVector(facing, -pet.wellbeing.followDistance)
        .addScaledVector(side, 0.7)
    preferred.y = 0
    return this.reachableCompanionTarget(player.group.position, preferred, pet.collisionRadius, canPetSwim(pet.custom.species))
  }

  private chooseSwimTarget(owner: THREE.Vector3, target: THREE.Vector3, time: number) {
    let nearest: (typeof swimAreas)[number] | undefined
    let nearestShore = 4.2
    for (const area of swimAreas) {
      const dx = owner.x - area.x
      const dz = owner.z - area.z
      const relative = Math.hypot(dx / area.rx, dz / area.rz)
      const shoreDistance = relative > 1 ? Math.hypot(dx, dz) * (1 - 1 / relative) : 0
      if (shoreDistance < nearestShore) {
        nearest = area
        nearestShore = shoreDistance
      }
    }
    if (!nearest) return false
    const towardOwner = Math.atan2((owner.z - nearest.z) / nearest.rz, (owner.x - nearest.x) / nearest.rx)
    const angle = towardOwner + Math.sin(time * 0.84) * 0.48
    const radius = 0.69 + Math.cos(time * 0.69) * 0.14
    target.set(nearest.x + Math.cos(angle) * nearest.rx * radius, 0, nearest.z + Math.sin(angle) * nearest.rz * radius)
    return true
  }

  private chooseExploreTarget(pet: PetEntity, player: PlayerEntity) {
    const swimmer = canPetSwim(pet.custom.species)
    const range = 9 + pet.wellbeing.curiosity / 100 * 8 + pet.wellbeing.independence / 100 * 4
    const margin = pet.collisionRadius + 1.5
    let best: THREE.Vector3 | null = null
    let bestScore = Number.NEGATIVE_INFINITY
    for (let attempt = 0; attempt < 24; attempt++) {
      const angle = Math.random() * Math.PI * 2
      const distance = range + Math.random() * 6
      const candidate = new THREE.Vector3(
        THREE.MathUtils.clamp(player.group.position.x + Math.cos(angle) * distance, -WORLD_BOUNDS + margin, WORLD_BOUNDS - margin),
        0,
        THREE.MathUtils.clamp(player.group.position.z + Math.sin(angle) * distance, -WORLD_BOUNDS + margin, WORLD_BOUNDS - margin),
      )
      this.resolvePosition(candidate, pet.collisionRadius, swimmer)
      const clearance = this.minStaticClearance(candidate, pet.collisionRadius, [], swimmer) ?? Number.POSITIVE_INFINITY
      if (clearance < 0.08 || !this.pathHasClearance(pet.group.position, candidate, pet.collisionRadius, swimmer)) continue
      const score = clearance * 0.2 + Math.random() * 0.35 - Math.abs(candidate.distanceTo(player.group.position) - 14) * 0.035
      if (score > bestScore) {
        bestScore = score
        best = candidate
      }
    }
    if (!best) {
      const fallbackAngle = Math.random() * Math.PI * 2
      const fallback = new THREE.Vector3(
        pet.group.position.x + Math.cos(fallbackAngle) * 5.5,
        0,
        pet.group.position.z + Math.sin(fallbackAngle) * 5.5,
      )
      this.resolvePosition(fallback, pet.collisionRadius, swimmer)
      best = this.reachableCompanionTarget(pet.group.position, fallback, pet.collisionRadius, swimmer)
    }
    pet.wanderTarget.copy(best)
    pet.wanderAt = Date.now() + 9000 + Math.random() * 5000
  }

  private showPetLocator(pet: PetEntity) {
    if (!pet.locator) {
      const locator = createLabelSprite(`${pet.name} - right here`, 'rgba(173,108,38,.94)', '#fffaf0')
      locator.position.set(0, 1.72, 0)
      locator.scale.set(1.9, 0.48, 1)
      locator.renderOrder = 30
      pet.group.add(locator)
      pet.locator = locator
    }
    pet.locator.visible = true
    pet.locatorUntil = Date.now() + 9000
    this.spawnSparkles(pet.group.position.clone().add(new THREE.Vector3(0, 0.5, 0)), '#f2c66d', 4)
  }

  private updatePetLocator(pet: PetEntity, nowMs: number) {
    if (!pet.locator) return
    if (pet.travelMode === 'returning' && pet.locator.visible) {
      pet.locatorUntil = Math.max(pet.locatorUntil, nowMs + PET_LOCATOR_RETURN_GRACE_MS)
    }
    if (nowMs >= pet.locatorUntil) {
      pet.locator.visible = false
      return
    }
    const pulse = 1 + Math.sin(this.clock.getElapsed() * 5.4) * 0.06
    pet.locator.visible = true
    pet.locator.position.y = 1.72 + Math.sin(this.clock.getElapsed() * 2.7) * 0.06
    pet.locator.scale.set(1.9 * pulse, 0.48 * pulse, 1)
    const material = pet.locator.material as THREE.SpriteMaterial
    material.opacity = THREE.MathUtils.clamp((pet.locatorUntil - nowMs) / 700, 0, 1)
  }

  private navigationTarget(position: THREE.Vector3, goal: THREE.Vector3, radius: number, state: NavState, now: number, force = false, swimmer = false) {
    const goalChanged = !state.goal || state.goal.distanceTo(goal) > 0.85
    if (force || goalChanged || now >= state.replanAt || state.path.length === 0) {
      state.path = (swimmer ? this.swimNavigationGrid : this.navigationGrid).findPath(position, goal, radius)
      state.goal = goal.clone()
      state.replanAt = now + 2600 + (hashId(`${position.x}:${position.z}`) % 900)
    }
    while (state.path.length > 0 && position.distanceTo(state.path[0]) < 0.32) state.path.shift()
    return state.path[0] ?? goal
  }

  private separationDirection(id: string, position: THREE.Vector3, radius: number) {
    const push = new THREE.Vector3()
    for (const player of this.players.values()) {
      if (player.id === id || !player.group.visible) continue
      if (Math.abs(player.group.position.y - position.y) > 1.1) continue
      const dx = position.x - player.group.position.x
      const dz = position.z - player.group.position.z
      const distance = Math.hypot(dx, dz)
      const safe = radius + player.collisionRadius + 0.7
      if (distance <= 0.001 || distance >= safe) continue
      const weight = (safe - distance) / safe
      push.x += dx / distance * weight
      push.z += dz / distance * weight
    }
    for (const pet of this.pets.values()) {
      if (pet.id === id || !pet.group.visible) continue
      if (Math.abs(pet.group.position.y - position.y) > 0.9) continue
      const dx = position.x - pet.group.position.x
      const dz = position.z - pet.group.position.z
      const distance = Math.hypot(dx, dz)
      const safe = radius + pet.collisionRadius + 0.55
      if (distance <= 0.001 || distance >= safe) continue
      const weight = (safe - distance) / safe
      push.x += dx / distance * weight
      push.z += dz / distance * weight
    }
    return push
  }

  private updateLocalPlayer(dt: number) {
    const player = this.players.get(this.localPlayerId)
    if (!player) return
    const direction = new THREE.Vector3()
    const forward = new THREE.Vector3(-Math.sin(this.cameraYaw), 0, -Math.cos(this.cameraYaw))
    const right = new THREE.Vector3(Math.cos(this.cameraYaw), 0, -Math.sin(this.cameraYaw))
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) direction.add(forward)
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) direction.sub(forward)
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) direction.add(right)
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) direction.sub(right)
    const hasInput = direction.lengthSq() > 0
    const wantsRun = hasInput && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'))
    if (player.seatedSeat && hasInput) {
      player.seatedSeat = null
      player.group.position.y = 0
      player.actionUntil = 0
      this.resolvePosition(player.group.position, player.collisionRadius)
    }
    if (player.seatedSeat) {
      this.grounded = true
      this.verticalVelocity = 0
        player.action = 'sit'
      player.actionUntil = Number.POSITIVE_INFINITY
      player.zoneId = zoneAt(plain(player.group.position)).id
      player.target.copy(player.group.position)
      return
    }
    const nowMs = performance.now()
    const groundY = this.groundHeightAt(player.group.position.x, player.group.position.z)
    if (this.grounded) this.coyoteUntil = nowMs + 110
    if (this.jumpBufferUntil > nowMs) {
      if (this.grounded || nowMs <= this.coyoteUntil) {
            this.jumpBufferUntil = 0
        this.coyoteUntil = 0
        this.grounded = false
        this.verticalVelocity = PLAYER_JUMP_SPEED
        this.jumpPeak = 0
        this.landingImpact = 0
        this.landingUntil = 0
        this.jumpCount += 1
        this.jumpCutApplied = false
        player.action = 'jump'
        player.actionUntil = Date.now() + 1400
      }
    }
    if (!this.jumpHeld && this.verticalVelocity > 0 && !this.jumpCutApplied) {
      this.verticalVelocity *= 0.86
      this.jumpCutApplied = true
    }
    if (!this.grounded) {
      this.verticalVelocity -= PLAYER_GRAVITY * dt
      player.group.position.y = Math.max(groundY, player.group.position.y + this.verticalVelocity * dt)
      this.jumpPeak = Math.max(this.jumpPeak, player.group.position.y - groundY)
      if (player.group.position.y <= groundY && this.verticalVelocity < 0) {
        const impact = Math.abs(this.verticalVelocity)
        player.group.position.y = groundY
        this.verticalVelocity = 0
        this.grounded = true
        this.coyoteUntil = performance.now() + 110
        this.jumpCutApplied = false
        this.landingImpact = THREE.MathUtils.clamp(impact / 8, 0.18, 1)
        this.landingUntil = performance.now() + 190
        this.landingCount += 1
        if (impact > 1.5) this.spawnDust(player.group.position.clone(), '#d9cbb4', 3)
        player.action = hasInput ? (wantsRun ? 'run' : 'walk') : 'idle'
        player.actionUntil = 0
      }
    } else {
      player.group.position.y = groundY
    }
    if (hasInput) direction.normalize()
    const targetVelocity = hasInput ? direction.clone().multiplyScalar(wantsRun ? 6.6 : 3.9) : new THREE.Vector3()
    const response = hasInput ? (wantsRun ? 9.5 : 12) : 18
    this.localVelocity.lerp(targetVelocity, frameRateAlpha(response, dt))
    if (!hasInput && this.localVelocity.lengthSq() < 0.0009) this.localVelocity.set(0, 0, 0)
    const actualSpeed = this.localVelocity.length()
    const actualMoving = actualSpeed > 0.12
    this.localMoving = actualMoving
    this.localRunning = actualMoving && actualSpeed > 4.8
    this.localStrafe = actualMoving ? this.localVelocity.dot(right) / Math.max(actualSpeed, 0.001) : 0
    if (actualMoving) {
      if (this.inputStartedAt > 0) {
        this.lastInputLatencyMs = performance.now() - this.inputStartedAt
        this.inputStartedAt = 0
      }
      const distance = actualSpeed * dt
      const substeps = Math.max(1, Math.ceil(distance / 0.12))
      const startX = player.group.position.x
      const startZ = player.group.position.z
      for (let step = 0; step < substeps; step++) {
        player.group.position.addScaledVector(this.localVelocity, dt / substeps)
        this.resolveActorPosition(this.localPlayerId, player.group.position, player.collisionRadius)
      }
      const travelled = Math.hypot(player.group.position.x - startX, player.group.position.z - startZ)
      if (travelled < distance * 0.18) this.localVelocity.multiplyScalar(0.25)
      const movedGroundY = this.groundHeightAt(player.group.position.x, player.group.position.z)
      const habitatRise = habitatSurfaceAt(player.group.position.x, player.group.position.z) > habitatSurfaceAt(startX, startZ)
      const stepHeight = habitatRise ? Math.max(0.1, distance * 0.85) : 0.1
      if (habitatWaterAt(player.group.position.x, player.group.position.z) || player.group.position.y < movedGroundY - stepHeight) {
        player.group.position.x = startX
        player.group.position.z = startZ
        this.localVelocity.multiplyScalar(0.15)
      }
      const bodyYaw = this.viewMode === 'first' ? this.cameraYaw + Math.PI : Math.atan2(this.localVelocity.x, this.localVelocity.z)
      player.group.rotation.y = angleLerp(player.group.rotation.y, bodyYaw, frameRateAlpha(this.viewMode === 'first' ? 20 : 12, dt))
      if (this.grounded) player.action = this.localRunning ? 'run' : 'walk'
    } else {
      if (this.viewMode === 'first') {
        player.group.rotation.y = angleLerp(player.group.rotation.y, this.cameraYaw + Math.PI, frameRateAlpha(12, dt))
      }
      if (this.grounded && Date.now() > player.actionUntil) player.action = 'idle'
    }
    const restingGroundY = this.groundHeightAt(player.group.position.x, player.group.position.z)
    if (this.grounded) {
      if (player.group.position.y - restingGroundY > 0.46) {
        this.grounded = false
        this.coyoteUntil = performance.now() + 110
        this.verticalVelocity = -0.08
        this.jumpCutApplied = false
        player.action = 'jump'
      } else {
        player.group.position.y = restingGroundY
      }
    }
    if (this.correctionTargetPlayer && this.correctionTargetPet && performance.now() < this.correctionUntil) {
      const alpha = THREE.MathUtils.clamp((performance.now() - this.correctionStartedAt) / 180, 0, 1)
      const airborneY = player.group.position.y
      player.group.position.lerp(this.correctionTargetPlayer, alpha)
      if (!this.grounded) player.group.position.y = airborneY
      const pet = this.pets.get(this.localPetId)
      pet?.group.position.lerp(this.correctionTargetPet, alpha)
    } else if (this.correctionTargetPlayer && this.correctionTargetPet) {
      player.group.position.copy(this.correctionTargetPlayer)
      const pet = this.pets.get(this.localPetId)
      pet?.group.position.copy(this.correctionTargetPet)
      this.correctionTargetPlayer = null
      this.correctionTargetPet = null
    }
    player.target.copy(player.group.position)
    player.zoneId = zoneAt(plain(player.group.position)).id
  }

  private updateRemotePlayer(entity: PlayerEntity, dt: number) {
    if (entity.isLocal) return
    if (entity.isRemote) {
      if (this.interpolateRemoteMotion(entity, dt)) {
        this.resolveActorPosition(entity.id, entity.group.position, entity.collisionRadius)
      }
      return
    }
    this.updateBotPlayer(entity, dt)
  }

  private updateBotPlayer(entity: PlayerEntity, dt: number) {
    const bot = BOT_PLAYERS.find(item => item.id === entity.id)
    const motion = entity.botMotion
    if (!bot || !motion || !bot.waypoints.length) return
    const now = Date.now()
    const hash = hashId(bot.id)
    const position = entity.group.position

    if (now < motion.pauseUntil) {
      motion.speed = THREE.MathUtils.damp(motion.speed, 0, 10, dt)
      motion.lastDistance = 0
      entity.target.copy(position)
      entity.action = motion.pauseAction
      entity.actionUntil = motion.pauseUntil
      const waypoint = bot.waypoints[motion.targetWaypoint]
      entity.group.rotation.y = angleLerp(
        entity.group.rotation.y,
        Math.atan2(waypoint.x - position.x, waypoint.z - position.z),
        frameRateAlpha(1.8, dt),
      )
      return
    }

    if (motion.pauseUntil > 0) {
      motion.pauseUntil = 0
      if (motion.pauseAfterTarget) {
        motion.targetWaypoint = (motion.targetWaypoint + 1) % bot.waypoints.length
        motion.pauseAfterTarget = false
      }
      motion.pauseAction = 'idle'
      entity.action = 'walk'
      entity.actionUntil = 0
    }

    const waypoint = bot.waypoints[motion.targetWaypoint]
    entity.target.set(waypoint.x, 0, waypoint.z)
    const navTarget = this.navigationTarget(position, entity.target, entity.collisionRadius, motion.navigation, now)
    const dx = waypoint.x - position.x
    const dz = waypoint.z - position.z
    const distance = Math.hypot(dx, dz)
    const navDistance = position.distanceTo(navTarget)
    if (distance < 0.14) {
      position.x = waypoint.x
      position.z = waypoint.z
      this.resolveActorPosition(entity.id, position, entity.collisionRadius)
      motion.speed = 0
      motion.lastDistance = 0
      motion.blockedFor = 0
      motion.pauseAfterTarget = true
      motion.pauseUntil = now + (1650 + ((hash + motion.targetWaypoint) % 7) * 220)
      motion.pauseAction = BOT_PAUSE_ACTIONS[(hash + motion.targetWaypoint) % BOT_PAUSE_ACTIONS.length]
      entity.action = motion.pauseAction
      entity.actionUntil = motion.pauseUntil
      return
    }

    const steering = this.steerDirection(position, navTarget, entity.collisionRadius, entity.steerOffset)
    entity.steerOffset = steering.offset
    const direction = steering.direction.add(this.separationDirection(entity.id, position, entity.collisionRadius).multiplyScalar(0.55)).normalize()
    const desiredYaw = Math.atan2(direction.x, direction.z)
    const alignment = (Math.cos(Math.atan2(Math.sin(desiredYaw - entity.group.rotation.y), Math.cos(desiredYaw - entity.group.rotation.y))) + 1) * 0.5
    const approach = THREE.MathUtils.clamp(navDistance / 0.85, 0.25, 1)
    const baseSpeed = 1.12 + (hash % 9) * 0.045
    const targetSpeed = baseSpeed * (0.25 + alignment * 0.75) * approach
    motion.speed = THREE.MathUtils.damp(motion.speed, targetSpeed, 7.5, dt)
    entity.group.rotation.y = angleLerp(entity.group.rotation.y, desiredYaw, frameRateAlpha(8.5, dt))

    const startX = position.x
    const startZ = position.z
    const requested = Math.min(navDistance, motion.speed * dt)
    if (requested > 0.0005) {
      const substeps = Math.max(1, Math.ceil(requested / 0.08))
      for (let step = 0; step < substeps; step++) {
        position.addScaledVector(direction, requested / substeps)
        this.resolveActorPosition(entity.id, position, entity.collisionRadius)
      }
    }
    const travelled = Math.hypot(position.x - startX, position.z - startZ)
    motion.lastDistance = travelled
    if (requested > 0.002 && travelled < requested * 0.18) motion.blockedFor += dt
    else motion.blockedFor = Math.max(0, motion.blockedFor - dt * 2.5)
    if (motion.blockedFor > 1.25) {
      const replanned = this.navigationTarget(position, entity.target, entity.collisionRadius, motion.navigation, now, true)
      if (!replanned || position.distanceTo(replanned) < 0.25) {
        motion.targetWaypoint = (motion.targetWaypoint + 1) % bot.waypoints.length
        motion.navigation.goal = null
      }
      motion.blockedFor = 0
      motion.speed = 0
      entity.steerOffset = 0
    }
    entity.walkPhase += travelled * (Math.PI * 2 / Math.max(0.5, motion.strideLength * 2))
    entity.action = travelled > 0.002 && motion.speed > 0.1 ? 'walk' : 'idle'
    entity.actionUntil = 0
    entity.zoneId = zoneAt(plain(position)).id
  }

  private refreshDetailBudgets() {
    const local = this.players.get(this.localPlayerId)
    if (!local) return
    const localPosition = local.group.position

    const playerCandidates = [...this.players.values()]
      .filter(player => !player.isLocal)
      .map(player => ({
        id: player.id,
        distance: distance2D(plain(localPosition), plain(player.group.position)),
        priority: player.id === this.selectedId ? -1 : player.isRemote ? 0 : 1,
      }))
      .filter(candidate => candidate.distance <= PLAYER_DETAIL_RADIUS)
      .sort((left, right) => left.priority - right.priority || left.distance - right.distance)
      .slice(0, DETAILED_PLAYER_BUDGET)
    this.detailedPlayerIds = new Set(playerCandidates.map(candidate => candidate.id))
    for (const player of this.players.values()) {
      if (!player.isLocal && player.animated && !this.detailedPlayerIds.has(player.id)) this.releaseAnimatedPlayer(player)
    }

    const petCandidates = [...this.pets.values()]
      .filter(pet => !pet.isLocal)
      .map(pet => ({
        id: pet.id,
        distance: distance2D(plain(localPosition), plain(pet.group.position)),
        priority: pet.id === this.selectedId ? -1 : pet.isRemote ? 0 : 1,
      }))
      .filter(candidate => candidate.distance <= PET_DETAIL_RADIUS)
      .sort((left, right) => left.priority - right.priority || left.distance - right.distance)
      .slice(0, DETAILED_PET_BUDGET)
    this.detailedPetIds = new Set(petCandidates.map(candidate => candidate.id))
  }

  private updatePlayerVisual(entity: PlayerEntity, dt: number) {
    const now = Date.now()
    const localPlayer = this.players.get(this.localPlayerId)
    const localDistance = localPlayer ? distance2D(plain(localPlayer.group.position), plain(entity.group.position)) : Number.POSITIVE_INFINITY
    const detailed = entity.isLocal || this.detailedPlayerIds.has(entity.id)
    if (!detailed) {
      this.releaseAnimatedPlayer(entity)
      entity.avatar.group.visible = false
      entity.shadow.visible = false
      return
    }
    const speed = entity.group.position.distanceTo(entity.target)
    const moving = entity.botMotion
      ? entity.botMotion.speed > 0.1 && entity.action === 'walk'
      : entity.action === 'walk' || entity.action === 'run' || entity.action === 'jump'
    const multiplier = entity.action === 'run' ? 13 : 8
    if (!entity.botMotion && (moving || speed > 0.08)) entity.walkPhase += dt * multiplier
    const stride = moving ? Math.sin(entity.walkPhase) * 0.48 : 0
    const bob = moving ? Math.abs(Math.sin(entity.walkPhase * 2)) * 0.025 : Math.sin(this.clock.getElapsed() * 1.4 + entity.lookPhase) * 0.006
    const movingParticleSpeed = entity.action === 'run' ? 170 : 280
    if (moving && entity.group.position.y < 0.08 && localDistance < 30 && now > entity.footstepAt) {
      entity.footstepAt = now + movingParticleSpeed
      const side = Math.sin(entity.walkPhase) > 0 ? -1 : 1
      const sideVector = new THREE.Vector3(Math.cos(entity.group.rotation.y), 0, -Math.sin(entity.group.rotation.y))
      const foot = entity.group.position.clone().addScaledVector(sideVector, side * 0.16)
      this.spawnDust(foot, '#d9cbb4', 1)
    }

    const isWaving = entity.action === 'wave'
    const isPetting = entity.action === 'pet'
    const isCheering = entity.action === 'cheer' || entity.action === 'dance'
    if (!entity.seatedSeat && now > entity.actionUntil && !['idle', 'walk', 'run', 'jump'].includes(entity.action)) {
      entity.action = 'idle'
      entity.actionUntil = 0
    }
    const speaking = this.speech.has(entity.id)
    const gazeTarget = this.playerGazeTarget(entity)
    let gazeYaw = Math.sin(this.clock.getElapsed() * 0.48 + entity.lookPhase) * 0.12
    if (gazeTarget) {
      const desired = Math.atan2(gazeTarget.x - entity.group.position.x, gazeTarget.z - entity.group.position.z) - entity.group.rotation.y
      const wrapped = Math.atan2(Math.sin(desired), Math.cos(desired))
      gazeYaw = THREE.MathUtils.clamp(wrapped, -0.52, 0.52)
    }
    const blink = ((this.clock.getElapsed() + entity.lookPhase) % 4.2) > 4.04
    const height = Math.max(0, entity.group.position.y)
    entity.shadow.position.y = 0.015 - height
    entity.shadow.scale.setScalar(1 + Math.min(0.35, height * 0.12))
    if (entity.shadow.material instanceof THREE.MeshBasicMaterial) {
      entity.shadow.material.opacity = Math.max(0.07, 0.23 - height * 0.08)
    }
    if (localDistance < PLAYER_DETAIL_RADIUS) this.ensureAnimatedPlayer(entity)

    const landingRemaining = Math.max(0, this.landingUntil - performance.now())
    const landingSquash = landingRemaining > 0
      ? Math.sin((1 - landingRemaining / 190) * Math.PI) * this.landingImpact * 0.12
      : 0
    if (entity.animated) {
      const baseScale = entity.animated.root.userData.baseScale as THREE.Vector3 | undefined
      const baseX = baseScale?.x ?? 1
      const baseY = baseScale?.y ?? 1
      const baseZ = baseScale?.z ?? 1
      entity.animated.root.scale.set(baseX * (1 + landingSquash * 0.32), baseY * (1 - landingSquash), baseZ * (1 + landingSquash * 0.32))
      let clip = 'Idle'
      if (entity.action === 'run' || entity.action === 'jump') clip = 'Run'
      else if (entity.action === 'walk') clip = 'Walk'
      else if (entity.action === 'dance') clip = 'Dance'
      else if (entity.action === 'cheer' || entity.action === 'trick') clip = 'Cheer'
      else if (entity.action === 'point') clip = 'Point'
      else if (entity.action === 'throw') clip = 'Throw'
      else if (entity.action === 'sit') clip = 'Sit'
      else if (isPetting) clip = 'Pet'
      else if (isWaving) clip = 'Wave'
      else if (entity.action === 'play') clip = 'Play'
      else if (speaking) clip = 'Speak'
      entity.animated.setAction(clip)
      const updateInterval = localDistance > 38 ? 0.32 : localDistance > 24 ? 0.12 : 0
      entity.animationDebt += dt
      if (updateInterval === 0 || entity.animationDebt >= updateInterval) {
        entity.animated.update(entity.animationDebt, {
          lookYaw: gazeYaw,
          blink,
          action: entity.action,
          moving,
          running: entity.action === 'run',
          walkPhase: entity.walkPhase,
          elapsed: this.clock.getElapsed(),
          phaseOffset: entity.lookPhase,
        })
        entity.animationDebt = 0
      }
      entity.animated.root.rotation.x = entity.action === 'jump'
        ? THREE.MathUtils.clamp(-this.verticalVelocity * (entity.isLocal ? 0.012 : 0.008), -0.09, 0.13)
        : 0
      return
    }

    const avatarBaseScale = entity.avatar.group.userData.baseScale as THREE.Vector3 | undefined
    const avatarBaseX = avatarBaseScale?.x ?? 1
    const avatarBaseY = avatarBaseScale?.y ?? 1
    const avatarBaseZ = avatarBaseScale?.z ?? 1
    entity.avatar.group.scale.set(avatarBaseX * (1 + landingSquash * 0.32), avatarBaseY * (1 - landingSquash), avatarBaseZ * (1 + landingSquash * 0.32))
    for (let i = 0; i < 2; i++) {
      const leg = entity.avatar.legs[i]
      const phase = i === 0 ? stride : -stride
      leg.upper.rotation.x = phase
      leg.upper.rotation.z = i === 0 ? -0.015 : 0.015
      leg.lower.rotation.x = moving ? Math.max(0, -phase) * 0.72 : 0
    }
    entity.avatar.torso.position.y = 0.88 + bob
    entity.avatar.torso.rotation.z = Math.sin(this.clock.getElapsed() * 0.75 + entity.lookPhase) * 0.014
    entity.avatar.body.scale.y = 1 + Math.sin(this.clock.getElapsed() * 1.7 + entity.lookPhase) * 0.006
    entity.avatar.head.position.y = 1.67 + bob * 0.6

    for (let i = 0; i < 2; i++) {
      const arm = entity.avatar.arms[i]
      const baseSwing = i === 0 ? -stride * 0.72 : stride * 0.72
      arm.upper.rotation.x = baseSwing
      arm.upper.rotation.z = i === 1 ? -0.06 : 0.06
      arm.lower.rotation.x = moving ? Math.max(0, stride * (i === 0 ? 1 : -1)) * 0.28 : 0
    }
    if (entity.action === 'jump') {
      for (const leg of entity.avatar.legs) {
        leg.upper.rotation.x = -0.32
        leg.lower.rotation.x = 0.72
      }
      for (const arm of entity.avatar.arms) {
        arm.upper.rotation.x = -0.18
        arm.upper.rotation.z = arm === entity.avatar.arms[1] ? -0.48 : 0.48
      }
    }
    const rightArm = entity.avatar.arms[1]
    if (isWaving) {
      rightArm.upper.rotation.x = -0.08
      rightArm.upper.rotation.z = -2.18
      rightArm.lower.rotation.x = -0.18
      if (localDistance < 22 && Math.sin(this.clock.getElapsed() * 9) > 0.92) this.spawnSparkles(entity.group.position.clone().add(new THREE.Vector3(-0.38, 1.8, 0)), '#f2d685', 1)
    } else if (isPetting) {
      rightArm.upper.rotation.x = -0.72
      rightArm.upper.rotation.z = -0.78
      rightArm.lower.rotation.x = -0.62
    } else if (isCheering) {
      for (const arm of entity.avatar.arms) {
        arm.upper.rotation.x = -0.1
        arm.upper.rotation.z = arm === entity.avatar.arms[1] ? -2.05 : 2.05
      }
    }
    if (entity.action === 'sit') {
      for (const leg of entity.avatar.legs) {
        leg.upper.rotation.x = -1.25
        leg.lower.rotation.x = 1.35
      }
      entity.avatar.torso.position.y = 0.63
      for (const arm of entity.avatar.arms) {
        arm.upper.rotation.x = 0.28
        arm.upper.rotation.z = arm === entity.avatar.arms[1] ? -0.18 : 0.18
        arm.lower.rotation.x = -0.45
      }
    }

    entity.avatar.head.rotation.y = angleLerp(entity.avatar.head.rotation.y, gazeYaw, frameRateAlpha(5, dt))
    entity.avatar.head.rotation.x = speaking ? Math.sin(this.clock.getElapsed() * 7.5) * 0.03 : Math.sin(this.clock.getElapsed() * 0.8 + entity.lookPhase) * 0.015
    entity.avatar.eyes.forEach(eye => { eye.scale.y = blink ? 0.12 : 1 })
    entity.avatar.mouth.scale.y = speaking ? 0.5 + Math.abs(Math.sin(this.clock.getElapsed() * 11)) * 1.5 : 0.5
  }

  private petGazeTarget(pet: PetEntity) {
    const owner = this.players.get(pet.ownerId)
    if (owner?.group.visible && pet.group.position.distanceTo(owner.group.position) < 6.2) return owner.group.position
    const localPlayer = this.players.get(this.localPlayerId)
    if (!pet.isLocal && localPlayer?.group.visible && pet.group.position.distanceTo(localPlayer.group.position) < 6.2) {
      return localPlayer.group.position
    }
    return null
  }

  private playerGazeTarget(player: PlayerEntity) {
    const localPlayer = this.players.get(this.localPlayerId)
    if (!player.isLocal && localPlayer?.group.visible && player.group.position.distanceTo(localPlayer.group.position) < 6.2) {
      return localPlayer.group.position
    }
    if (player.isLocal) {
      const localPet = this.pets.get(this.localPetId)
      if (localPet?.group.visible && player.group.position.distanceTo(localPet.group.position) < 6.2) return localPet.group.position
    }
    return null
  }

  private updatePetMicroAction(pet: PetEntity, nowMs: number) {
    if (pet.isRemote) return
    if (pet.microAction !== 'none' && nowMs >= pet.microActionUntil) {
      pet.microAction = 'none'
      pet.microActionUntil = 0
    }
    const explicitAction = pet.busyUntil > nowMs || pet.wellbeing.sleeping || [
      'run', 'fetch', 'play', 'pet', 'dance', 'cheer', 'point', 'throw', 'trick', 'sleep',
    ].includes(pet.action)
    if (explicitAction) {
      if (pet.microAction !== 'none') {
        pet.microAction = 'none'
        pet.microActionUntil = 0
        pet.nextMicroActionAt = nowMs + 2200 + hashId(pet.id) % 2600
      }
      return
    }
    if (pet.microAction !== 'none' || nowMs < pet.nextMicroActionAt) return
    const moving = pet.action === 'walk'
    const pool: PetMicroAction[] = moving
      ? ['sniff', 'head-tilt', 'shake']
      : ['head-tilt', 'ear-flick', 'sniff', 'shake']
    const seed = hashId(`${pet.id}:${pet.microActionCount}:${Math.floor(nowMs / 900)}`)
    const microAction = pool[seed % pool.length]
    const duration = microAction === 'sniff' ? 1500 : microAction === 'head-tilt' ? 1100 : microAction === 'shake' ? 900 : 720
    pet.microAction = microAction
    pet.microActionStartedAt = nowMs
    pet.microActionUntil = nowMs + duration
    pet.microActionCount++
    pet.nextMicroActionAt = pet.microActionUntil + 4200 + seed % 4300
  }

  private updatePets(dt: number, nowMs: number) {
    const localPlayer = this.players.get(this.localPlayerId)
    const time = this.clock.getElapsed()
    for (const pet of this.pets.values()) {
      const swimmer = canPetSwim(pet.custom.species)
      const detailed = pet.isLocal || this.detailedPetIds.has(pet.id)
      if (!detailed) {
        if (pet.isRemote) this.interpolateRemoteMotion(pet, dt)
        this.resolveActorPosition(pet.id, pet.group.position, pet.collisionRadius)
        this.snapPetToGround(pet, dt)
        pet.zoneId = zoneAt(plain(pet.group.position)).id
        continue
      }
      const motionProfile = petMotionFor(pet.custom.species)
      const desired = pet.target
      this.updatePetLocator(pet, nowMs)
      if (pet.isLocal && localPlayer) {
        const facing = this.petFacing.set(Math.sin(localPlayer.group.rotation.y), 0, Math.cos(localPlayer.group.rotation.y))
        const side = this.petSide.set(Math.cos(localPlayer.group.rotation.y), 0, -Math.sin(localPlayer.group.rotation.y))
        const firstPerson = this.viewMode === 'first'
        const playerMoving = localPlayer.action === 'walk' || localPlayer.action === 'run'
        if (playerMoving) pet.busyUntil = 0
        const busy = pet.busyUntil > nowMs
        const ownerDistance = distance2D(plain(pet.group.position), plain(localPlayer.group.position))
        if (localPlayer.seatedSeat) {
          desired.set(localPlayer.seatedSeat.position.x + 1.15, 0, localPlayer.seatedSeat.position.z + 0.65)
          if (pet.wellbeing.sleeping) pet.action = 'sleep'
          else pet.action = pet.group.position.distanceTo(desired) < 0.2 ? 'idle' : 'walk'
        } else if (pet.travelMode === 'exploring') {
          if (busy) {
            desired.copy(pet.group.position)
          } else if (pet.wellbeing.sleeping) {
            desired.copy(pet.group.position)
            pet.action = 'sleep'
          } else {
            if (pet.explorePauseUntil > 0 && nowMs >= pet.explorePauseUntil) {
              this.chooseExploreTarget(pet, localPlayer)
              pet.explorePauseUntil = 0
            }
            const targetDistance = pet.group.position.distanceTo(pet.wanderTarget)
            const tooFar = ownerDistance > 34
            if (tooFar) {
              const towardOwner = localPlayer.group.position.clone().sub(pet.group.position).setY(0).normalize()
              pet.wanderTarget.copy(pet.group.position).addScaledVector(towardOwner, Math.min(10, ownerDistance - 8)).setY(0)
              this.resolvePosition(pet.wanderTarget, pet.collisionRadius, swimmer)
              pet.wanderAt = nowMs + 6000
              desired.copy(pet.wanderTarget)
              pet.action = 'run'
            } else if (targetDistance < 0.28) {
              pet.explorePauseUntil = nowMs + 3000 + Math.random() * 3500
              desired.copy(pet.group.position)
              pet.action = 'idle'
            } else if (nowMs > pet.wanderAt) {
              this.chooseExploreTarget(pet, localPlayer)
              desired.copy(pet.wanderTarget)
              pet.action = pet.group.position.distanceTo(desired) > 4 ? 'run' : 'walk'
            } else {
              desired.copy(pet.wanderTarget)
              pet.action = targetDistance > 4 ? 'run' : 'walk'
            }
          }
        } else if (pet.travelMode === 'returning') {
          desired.copy(this.companionTargetFor(localPlayer, pet))
          if (pet.returnStartedAt > 0 && nowMs - pet.returnStartedAt > 12000 && ownerDistance > 7) {
            pet.group.position.copy(desired)
            this.resolveActorPosition(pet.id, pet.group.position, pet.collisionRadius)
            pet.target.copy(pet.group.position)
            pet.travelMode = 'companion'
            pet.returnStartedAt = 0
            pet.teleportCount++
            pet.action = 'idle'
            this.spawnSparkles(pet.group.position.clone().add(new THREE.Vector3(0, 0.45, 0)), pet.custom.color, 3)
          } else {
            pet.action = ownerDistance > 2.6 ? 'run' : 'walk'
          }
        } else if (firstPerson) {
          const orbit = Math.sin(this.clock.getElapsed() * 0.42 + hashId(pet.id) * 0.001) * 0.14
          const forward = pet.wellbeing.sleeping
            ? FIRST_PERSON_PET_FORWARD - 1.0
            : FIRST_PERSON_PET_FORWARD + orbit - (this.localRunning ? 0.28 : 0)
          const right = pet.wellbeing.sleeping
            ? FIRST_PERSON_PET_RIGHT - 0.42
            : FIRST_PERSON_PET_RIGHT + orbit * 0.35
          desired.copy(localPlayer.group.position)
            .addScaledVector(facing, forward)
            .addScaledVector(side, -right)
          if (pet.wellbeing.sleeping) pet.action = 'sleep'
          else if (!busy) pet.action = pet.group.position.distanceTo(desired) < 0.2 ? 'idle' : 'walk'
        } else if (!busy || playerMoving) {
          if (pet.wellbeing.sleeping) {
            desired.copy(localPlayer.group.position).addScaledVector(facing, 1.15).addScaledVector(side, 0.65)
            pet.action = 'sleep'
          } else if (playerMoving) {
            desired.copy(localPlayer.group.position)
              .addScaledVector(facing, -pet.wellbeing.followDistance)
              .addScaledVector(side, 0.7)
            pet.action = 'walk'
          } else {
            if (nowMs > pet.wanderAt) {
              const angle = Math.random() * Math.PI * 2
              pet.wanderTarget.set(
                localPlayer.group.position.x + Math.cos(angle) * (0.7 + Math.random() * pet.wellbeing.wanderRadius),
                0,
                localPlayer.group.position.z + Math.sin(angle) * (0.7 + Math.random() * pet.wellbeing.wanderRadius),
              )
              pet.wanderAt = nowMs + 3000 + Math.random() * 4000
            }
            desired.copy(pet.wanderTarget)
            if (pet.group.position.distanceTo(desired) < 0.2) pet.action = 'idle'
            else pet.action = 'walk'
          }
        }
        if (swimmer && pet.travelMode === 'companion' && !busy && !pet.wellbeing.sleeping && !localPlayer.seatedSeat
          && this.chooseSwimTarget(localPlayer.group.position, desired, time)) {
          pet.action = 'walk'
        } else if (pet.travelMode !== 'exploring') {
          desired.copy(this.reachableCompanionTarget(localPlayer.group.position, desired, pet.collisionRadius, swimmer))
        }
        desired.setY(0)
      } else if (!pet.isRemote) {
        const owner = this.players.get(pet.ownerId)
        if (owner && pet.busyUntil < nowMs) {
          const behind = new THREE.Vector3(-Math.sin(owner.group.rotation.y), 0, -Math.cos(owner.group.rotation.y))
          const side = new THREE.Vector3(Math.cos(owner.group.rotation.y), 0, -Math.sin(owner.group.rotation.y))
          pet.target.copy(owner.group.position)
            .addScaledVector(behind, pet.wellbeing.followDistance)
            .addScaledVector(side, 0.82)
            .setY(0)
          pet.action = owner.action === 'walk' || owner.action === 'run' ? 'walk' : 'idle'
        }
      }

      this.updatePetMicroAction(pet, nowMs)
      const navTarget = pet.isRemote ? pet.target : this.navigationTarget(pet.group.position, pet.target, pet.collisionRadius, pet.navigation, nowMs, false, swimmer)
      if (pet.isRemote) {
        this.interpolateRemoteMotion(pet, dt)
        this.resolveActorPosition(pet.id, pet.group.position, pet.collisionRadius)
      } else {
        const distance = distance2D(plain(pet.group.position), plain(navTarget))
        if (distance > 0.15) {
          const steering = this.steerDirection(pet.group.position, navTarget, pet.collisionRadius, pet.steerOffset, swimmer)
          pet.steerOffset = steering.offset
          const direction = steering.direction.add(this.separationDirection(pet.id, pet.group.position, pet.collisionRadius).multiplyScalar(0.65)).normalize()
          const baseSpeed = (pet.action === 'fetch' ? 4.6 : pet.isLocal ? 4.4 : 3.4) * motionProfile.speedMultiplier
          const microSpeed = pet.microAction === 'sniff' ? 0.56 : pet.microAction === 'shake' ? 0.72 : pet.microAction === 'head-tilt' ? 0.88 : 1
          const ownerDistance = localPlayer && pet.isLocal ? distance2D(plain(pet.group.position), plain(localPlayer.group.position)) : distance
          const recoveryDistance = Math.max(distance, ownerDistance)
          pet.catchUpBoost = recoveryDistance > 4.4
            ? THREE.MathUtils.clamp(1.15 + (recoveryDistance - 4.4) * 0.24, 1.15, 3.2)
            : THREE.MathUtils.damp(pet.catchUpBoost, 1, 8, dt)
          const speed = Math.min(
            pet.isLocal ? 9 : Number.POSITIVE_INFINITY,
            baseSpeed * pet.wellbeing.speedMultiplier * microSpeed * pet.catchUpBoost,
          )
          const travel = Math.min(distance, speed * dt)
          const substeps = Math.max(1, Math.ceil(travel / 0.12))
          for (let step = 0; step < substeps; step++) {
            pet.group.position.addScaledVector(direction, travel / substeps)
            this.resolveActorPosition(pet.id, pet.group.position, pet.collisionRadius)
          }
          pet.group.rotation.y = angleLerp(pet.group.rotation.y, Math.atan2(direction.x, direction.z), frameRateAlpha(motionProfile.turnRate, dt))
        } else {
          pet.steerOffset = THREE.MathUtils.damp(pet.steerOffset, 0, 7, dt)
          pet.catchUpBoost = THREE.MathUtils.damp(pet.catchUpBoost, 1, 8, dt)
        }
      }
      this.snapPetToGround(pet, dt)
      if (pet.busyUntil > 0 && nowMs > pet.busyUntil) {
        pet.busyUntil = 0
        pet.action = 'idle'
        pet.mood = 'happy'
      }
      pet.zoneId = zoneAt(plain(pet.group.position)).id
      const petDistance = localPlayer ? distance2D(plain(pet.group.position), plain(localPlayer.group.position)) : Number.POSITIVE_INFINITY
      if (pet.isLocal && pet.travelMode === 'returning' && petDistance < (this.viewMode === 'first' ? 5.2 : 2.8)) {
        pet.travelMode = 'companion'
        pet.returnStartedAt = 0
        pet.target.copy(pet.group.position)
        pet.action = 'idle'
        this.spawnHearts(pet.group.position, 2)
      }
      const petGazeTarget = this.petGazeTarget(pet)
      const petMoving = pet.action === 'walk' || pet.action === 'run' || pet.action === 'fetch'
      const swimming = swimmer && swimAreaAt(pet.group.position.x, pet.group.position.z)
      tickWorldPetRig(
        pet.rig,
        pet.anim,
        this.clock.getElapsed(),
        dt,
        pet.mood,
        this.reduced,
        pet.action,
        petMoving,
        pet.action === 'run' || pet.action === 'fetch',
      )
      if (swimming && !this.reduced) {
        pet.rig.root.position.y = Math.sin(time * 5.2) * 0.023
        pet.rig.root.rotation.y += Math.sin(time * 5.2) * 0.13
        if (pet.rig.tail) pet.rig.tail.rotation.y = Math.sin(time * 9) * 0.57
      }
      if (petGazeTarget && pet.rig.head) {
        const desired = Math.atan2(petGazeTarget.x - pet.group.position.x, petGazeTarget.z - pet.group.position.z) - pet.group.rotation.y
        const wrapped = Math.atan2(Math.sin(desired), Math.cos(desired))
        pet.rig.head.rotation.y = angleLerp(pet.rig.head.rotation.y, THREE.MathUtils.clamp(wrapped, -0.55, 0.55), frameRateAlpha(8, dt))
      }
      if (pet.microAction !== 'none' && pet.rig.head) {
        const progress = THREE.MathUtils.clamp((nowMs - pet.microActionStartedAt) / Math.max(1, pet.microActionUntil - pet.microActionStartedAt), 0, 1)
        const envelope = Math.sin(progress * Math.PI)
        if (pet.microAction === 'head-tilt') pet.rig.head.rotation.z += envelope * 0.2
        else if (pet.microAction === 'sniff') pet.rig.head.rotation.x += envelope * 0.16
        else if (pet.microAction === 'ear-flick') pet.rig.ears.forEach((ear, index) => { ear.rotation.z += (index === 0 ? 1 : -1) * envelope * 0.2 })
      }
      if (!swimming && petMoving && petDistance < 28 && nowMs > pet.footstepAt) {
        pet.footstepAt = nowMs + (pet.action === 'fetch' ? 170 : 310)
        const foot = pet.group.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.28, 0.02, (Math.random() - 0.5) * 0.28))
        this.spawnDust(foot, pet.custom.color, 1)
      }
      const auraMaterial = pet.aura.material as THREE.MeshBasicMaterial
      auraMaterial.opacity = 0.08 + Math.sin(this.clock.getElapsed() * 2.2 + pet.wanderAt * 0.0002) * 0.035 + (pet.mood === 'excited' ? 0.035 : 0)
      const auraScale = 1 + Math.sin(this.clock.getElapsed() * 2.5 + pet.wanderAt * 0.0002) * 0.04
      pet.aura.scale.setScalar(auraScale)
      if (nowMs > pet.moodParticleAt && petDistance < 14) {
        pet.moodParticleAt = nowMs + 4300 + Math.random() * 4200
        const particleColor = pet.mood === 'excited' ? '#f2c66d' : pet.mood === 'sleepy' ? '#a9c3d0' : pet.custom.color
        const particlePosition = pet.group.position.clone().add(new THREE.Vector3(0, 0.58, 0))
        this.spawnSparkles(particlePosition, particleColor, 1)
      }
      pet.model.position.y = THREE.MathUtils.damp(pet.model.position.y, swimming ? -0.13 : 0.035, 12, dt)
    }
  }

  private updateBall() {
    const now = performance.now()
    this.companionBalls = this.companionBalls.filter(({ ball, start, end, startedAt, duration }) => {
      const progress = (now - startedAt) / duration
      if (progress >= 1) {
        this.scene.remove(ball)
        return false
      }
      ball.position.lerpVectors(start, end, 1 - Math.abs(2 * progress - 1))
      ball.position.y = 0.24 + Math.abs(Math.sin(2 * Math.PI * progress)) * 0.35
      return true
    })
    if (!this.ballFlight) return
    const progress = THREE.MathUtils.clamp((now - this.ballFlight.startedAt) / this.ballFlight.duration, 0, 1)
    const position = this.ballFlight.start.clone().lerp(this.ballFlight.end, progress)
    position.y = 0.24 + Math.sin(progress * Math.PI) * 2.2
    this.environment.ball.position.copy(position)
    if (progress >= 1) {
      this.environment.ball.position.set(-11, 0.24, -2)
      this.ballFlight = null
    }
  }

  private updateEffects(dt: number) {
    for (const effect of this.effects) {
      effect.life += dt
      effect.velocity.y += effect.gravity * dt
      effect.velocity.multiplyScalar(Math.max(0.2, 1 - dt * 1.4))
      effect.sprite.position.addScaledVector(effect.velocity, dt)
      const material = effect.sprite.material as THREE.SpriteMaterial
      const progress = effect.life / effect.ttl
      material.opacity = Math.max(0, 1 - progress)
      const base = (effect.sprite.userData.baseScale as number | undefined) ?? 0.25
      const scale = base * (1 + progress * 0.65)
      effect.sprite.scale.set(scale, scale, 1)
    }
    const finished = this.effects.filter(effect => effect.life > effect.ttl)
    for (const effect of finished) {
      this.scene.remove(effect.sprite)
      const material = effect.sprite.material as THREE.SpriteMaterial
      if (!material.map?.userData.shared) material.map?.dispose()
      material.dispose()
    }
    this.effects = this.effects.filter(effect => effect.life <= effect.ttl)
  }

  private updateInteractiveProps(dt: number) {
    const props = this.environment.interactiveProps
    const speed = this.reduced ? 1 : 1 - Math.pow(0.002, dt)
    for (const key of Object.keys(this.zonePropOpen) as InteractiveZoneId[]) {
      const target = this.zonePropOpen[key] ? 1 : 0
      this.zonePropProgress[key] += (target - this.zonePropProgress[key]) * speed
      if (Math.abs(target - this.zonePropProgress[key]) < 0.002) this.zonePropProgress[key] = target
    }
    const springP = this.zonePropProgress['spring-art-studio']
    if (props.springDoorPivot) props.springDoorPivot.rotation.y = -Math.PI * 0.48 * springP

    const jacP = this.zonePropProgress['jacaranda-station']
    if (props.jacarandaTramDoors.length >= 2) {
      props.jacarandaTramDoors[0].position.x = 58.5 + 0.68 * jacP
      props.jacarandaTramDoors[1].position.x = 69.5 - 0.68 * jacP
    }

    const autP = this.zonePropProgress['autumn-maple-island']
    if (props.autumnLanternGlow) props.autumnLanternGlow.emissiveIntensity = 0.22 + autP * 1.25
    for (const light of props.autumnLanternLights) light.intensity = 0.22 + autP * 1.45

    const winP = this.zonePropProgress['winter-hot-spring']
    if (props.winterShojiDoors.length >= 2) {
      props.winterShojiDoors[0].position.x = -0.68 * winP
      props.winterShojiDoors[1].position.x = 0.68 * winP
    }
    if (props.winterGlowMaterial) props.winterGlowMaterial.emissiveIntensity = 0.58 + winP * 0.8

    const sakP = this.zonePropProgress['sakura-waterside-room']
    if (props.sakuraShojiDoors.length >= 2) {
      props.sakuraShojiDoors[0].position.x = -0.82 * sakP
      props.sakuraShojiDoors[1].position.x = 0.82 * sakP
    }
    if (props.sakuraGlowMaterial) props.sakuraGlowMaterial.emissiveIntensity = 0.42 + sakP * 0.92
  }

  private updateEnvironment(dt: number) {
    const now = performance.now()
    if (now >= this.nextWindGustAt) {
      this.spawnWindGust(this.currentWeather === 'rain' ? 24 : 12 + Math.floor(Math.random() * 8))
      this.nextWindGustAt = now + (this.currentWeather === 'rain' ? 6500 : 10500) + Math.random() * 7500
    }
    const localPlayer = this.players.get(this.localPlayerId)
    if (localPlayer) {
      const movedFar = localPlayer.group.position.distanceTo(this.lastShadowAnchor) > 2.5
      if (this.shadowRefreshDirty || (movedFar && now - this.lastShadowRefresh >= 750)) {
        this.lastShadowAnchor.copy(localPlayer.group.position)
        this.environment.sun.position.set(
          localPlayer.group.position.x - 26,
          34,
          localPlayer.group.position.z + 21,
        )
        this.environment.sun.target.position.set(localPlayer.group.position.x, 0, localPlayer.group.position.z)
        this.environment.sun.target.updateMatrixWorld()
        this.renderer.shadowMap.needsUpdate = true
        this.lastShadowRefresh = now
        this.shadowRefreshDirty = false
      }
    }
    const gust = this.windStrength * (0.78 + Math.sin(this.clock.getElapsed() * 0.31) * 0.12 + Math.sin(this.clock.getElapsed() * 1.13) * 0.08)
    for (const uniforms of this.environment.windUniforms) {
      uniforms.time.value = this.clock.getElapsed()
      uniforms.strength.value = gust
    }
    this.environment.waterBump.offset.x = this.clock.getElapsed() * 0.012
    this.environment.waterBump.offset.y = this.clock.getElapsed() * 0.021
    const waterMaterial = this.environment.water.material as THREE.MeshStandardMaterial
    waterMaterial.bumpScale = 0.062 + Math.sin(this.clock.getElapsed() * 1.1) * 0.018
    waterMaterial.roughness = 0.22 + Math.sin(this.clock.getElapsed() * 0.31) * 0.04
    this.environment.winterWater.bumpScale = 0.075 + Math.sin(this.clock.getElapsed() * 1.24) * 0.018
    this.environment.sakuraWater.bumpScale = 0.06 + Math.sin(this.clock.getElapsed() * 1.36) * 0.014
    for (const material of this.storybookWaterMaterials) {
      const updateWater = material.userData.updateWater as ((elapsed: number) => void) | undefined
      updateWater?.(this.clock.getElapsed())
    }
    const localPlayerPosition = localPlayer?.group.position
    if (localPlayerPosition && Math.hypot(localPlayerPosition.x + 66, localPlayerPosition.z + 64) < 32) {
      const steamPositions = this.environment.winterSteam.geometry.getAttribute('position') as THREE.BufferAttribute
      for (let index = 0; index < steamPositions.count; index++) {
        let y = steamPositions.getY(index) + dt * (0.12 + index % 5 * 0.018)
        let x = steamPositions.getX(index) + Math.sin(this.clock.getElapsed() * 0.7 + index) * dt * 0.045
        let z = steamPositions.getZ(index) + Math.cos(this.clock.getElapsed() * 0.55 + index * 1.3) * dt * 0.03
        if (y > 2.3) {
          y = 0.2 + Math.random() * 0.2
          x = -63.2 + (Math.random() - 0.5) * 2.4
          z = -64.8 + (Math.random() - 0.5) * 1.7
        }
        steamPositions.setXYZ(index, x, y, z)
      }
      steamPositions.needsUpdate = true

      const snowPositions = this.environment.winterSnow.geometry.getAttribute('position') as THREE.BufferAttribute
      for (let index = 0; index < snowPositions.count; index++) {
        let y = snowPositions.getY(index) - dt * (0.55 + index % 4 * 0.08)
        let x = snowPositions.getX(index) + Math.sin(this.clock.getElapsed() * 0.8 + index * 0.9) * dt * 0.08
        let z = snowPositions.getZ(index) + Math.cos(this.clock.getElapsed() * 0.62 + index * 1.1) * dt * 0.05
        if (y < 0.18) {
          y = 5.4 + Math.random() * 1.4
          x = -66 + (Math.random() - 0.5) * 14
          z = -64 + (Math.random() - 0.5) * 10
        }
        snowPositions.setXYZ(index, x, y, z)
      }
      snowPositions.needsUpdate = true
    }
    if (localPlayerPosition && Math.hypot(localPlayerPosition.x - 64, localPlayerPosition.z + 28) < 30) {
      const sakuraPositions = this.environment.sakuraPetals.geometry.getAttribute('position') as THREE.BufferAttribute
      for (let index = 0; index < sakuraPositions.count; index++) {
        let y = sakuraPositions.getY(index) - dt * (0.28 + index % 5 * 0.04)
        let x = sakuraPositions.getX(index) + Math.sin(this.clock.getElapsed() * 0.9 + index * 0.8) * dt * 0.1
        let z = sakuraPositions.getZ(index) + Math.cos(this.clock.getElapsed() * 0.72 + index * 1.2) * dt * 0.055
        if (y < 0.12) {
          y = 4.8 + Math.random() * 1.8
          x = 64 + (Math.random() - 0.5) * 13
          z = -28 + (Math.random() - 0.5) * 10
        }
        sakuraPositions.setXYZ(index, x, y, z)
      }
      sakuraPositions.needsUpdate = true
    }
    for (const foam of this.environment.shoreFoam) {
      const phase = foam.userData.phase as number
      const material = foam.material as THREE.MeshBasicMaterial
      material.opacity = 0.16 + (Math.sin(this.clock.getElapsed() * 1.35 + phase) * 0.5 + 0.5) * 0.16
      foam.scale.setScalar(1 + Math.sin(this.clock.getElapsed() * 0.9 + phase) * 0.01)
    }
    for (const ripple of this.environment.waterRipples) {
      const phase = ((this.clock.getElapsed() * 0.22 + (ripple.userData.phase as number)) % 1 + 1) % 1
      ripple.scale.setScalar(0.45 + phase * 2.8)
      ;(ripple.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.22
    }
    this.environment.waterfallMaterial.uniforms.uTime.value = this.clock.getElapsed()
    const mist = this.environment.waterfallMist
    const mistPositions = mist.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < mistPositions.count; i++) {
      const drift = (i % 7 - 3) * 0.008
      let y = mistPositions.getY(i) + dt * (0.1 + (i % 5) * 0.018)
      let x = mistPositions.getX(i) + Math.sin(this.clock.getElapsed() * 0.9 + i * 1.7) * dt * 0.035 + drift * dt
      let z = mistPositions.getZ(i) + Math.cos(this.clock.getElapsed() * 0.7 + i * 1.3) * dt * 0.02
      if (y > 1.8) {
        y = 0.12 + (i % 4) * 0.035
        x = 23.4 + (Math.random() - 0.5) * 2.45
        z = -59.3 + (Math.random() - 0.5) * 0.8
      }
      mistPositions.setXYZ(i, x, y, z)
    }
    mistPositions.needsUpdate = true
    const mistMaterial = mist.material as THREE.PointsMaterial
    mistMaterial.opacity = 0.2 + Math.sin(this.clock.getElapsed() * 1.35) * 0.035
    if (this.environment.rain.visible) {
      const positions = this.environment.rain.geometry.getAttribute('position') as THREE.BufferAttribute
      const player = localPlayer?.group.position
      for (let i = 0; i < positions.count; i++) {
        let y = positions.getY(i) - dt * 14
        if (y < 0) {
          y += 17
          if (player) {
            positions.setX(i, player.x + (Math.random() - 0.5) * 42)
            positions.setZ(i, player.z + (Math.random() - 0.5) * 42)
          }
        }
        positions.setY(i, y)
      }
      positions.needsUpdate = true

      const splashes = this.environment.rainSplashes.geometry.getAttribute('position') as THREE.BufferAttribute
      for (let i = 0; i < splashes.count; i++) {
        let y = splashes.getY(i) - dt * 1.8
        if (y < 0.015) {
          y = 0.03 + Math.random() * 0.34
          if (player) {
            splashes.setX(i, player.x + (Math.random() - 0.5) * 28)
            splashes.setZ(i, player.z + (Math.random() - 0.5) * 28)
          }
        }
        splashes.setY(i, y)
      }
      splashes.needsUpdate = true
      const flash = Math.max(0, Math.sin(this.clock.getElapsed() * 0.47) - 0.985) * 118
      this.environment.lightning.intensity = flash
      const rainMaterial = this.environment.rain.material as THREE.PointsMaterial
      rainMaterial.opacity = 0.38 + Math.sin(this.clock.getElapsed() * 1.7) * 0.08
    } else {
      this.environment.lightning.intensity = 0
    }
    if (this.environment.fireflies.visible) {
      this.environment.fireflies.rotation.y += dt * 0.08
      const material = this.environment.fireflies.material as THREE.PointsMaterial
      material.opacity = 0.55 + Math.sin(this.clock.getElapsed() * 2) * 0.2
    }
    this.environment.poiRings.forEach((ring, id) => {
      ring.scale.setScalar(id === 'fetch-field' ? 1 + Math.sin(this.clock.getElapsed() * 2) * 0.08 : 1)
    })
    for (const cloud of this.environment.clouds) {
      const phase = cloud.userData.phase as number
      const homeX = cloud.userData.homeX as number
      cloud.position.x = homeX + Math.sin(this.clock.getElapsed() * (0.035 + this.windStrength * 0.022) + phase) * 5.5
      cloud.position.y += Math.sin(this.clock.getElapsed() * 0.22 + phase) * 0.0008
    }
    for (const butterfly of this.environment.butterflies) {
      const phase = butterfly.userData.phase as number
      const homeX = butterfly.userData.homeX as number
      const homeZ = butterfly.userData.homeZ as number
      butterfly.position.x = homeX + Math.sin(this.clock.getElapsed() * 0.55 + phase) * 1.4
      butterfly.position.z = homeZ + Math.cos(this.clock.getElapsed() * 0.42 + phase * 1.4) * 0.9
      butterfly.position.y = 0.92 + Math.sin(this.clock.getElapsed() * 1.8 + phase) * 0.24
      butterfly.rotation.y = this.clock.getElapsed() * 0.35 + phase
      const left = butterfly.userData.leftWing as THREE.Mesh
      const right = butterfly.userData.rightWing as THREE.Mesh
      const flap = Math.sin(this.clock.getElapsed() * 13 + phase) * 0.7
      left.rotation.z = flap
      right.rotation.z = -flap
    }
  }

  private cameraOcclusionDistance(target: THREE.Vector3, desired: THREE.Vector3) {
    const fullDx = desired.x - target.x
    const fullDz = desired.z - target.z
    const denominator = fullDx * fullDx + fullDz * fullDz
    if (denominator < 0.001) return 1
    let safeT = 1
    const segmentRadius = Math.sqrt(denominator) * 0.5 + 4
    const cameraCandidates = this.collisionGrid.near((target.x + desired.x) * 0.5, (target.z + desired.z) * 0.5, segmentRadius)
    const seated = this.players.get(this.localPlayerId)?.seatedSeat
    for (const collider of cameraCandidates) {
      if (seated && (collider.kind === 'bench' || collider.kind === 'structure') && Math.hypot(collider.x - seated.position.x, collider.z - seated.position.z) < 2.4) continue
      if (!collider.height || collider.height < 0.2) continue
      const radius = collider.cameraRadius ?? collider.radius + 0.25
      const ox = target.x - collider.x
      const oz = target.z - collider.z
      const b = 2 * (ox * fullDx + oz * fullDz)
      const c = ox * ox + oz * oz - radius * radius
      const discriminant = b * b - 4 * denominator * c
      if (discriminant < 0) continue
      const root = Math.sqrt(discriminant)
      const t = (-b - root) / (2 * denominator)
      if (t <= 0.02 || t >= safeT) continue
      const hitY = target.y + (desired.y - target.y) * t
      if (hitY < collider.height + 0.3) safeT = Math.max(0.1, t - 0.035)
    }
    return THREE.MathUtils.clamp(safeT, 0.1, 1)
  }

  private updateCamera(dt: number) {
    const player = this.players.get(this.localPlayerId)
    if (!player) return
    const targetFov = this.viewMode === 'first' ? (this.localRunning ? 68 : 62) : 48
    if (Math.abs(this.camera.fov - targetFov) > 0.04) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt)
      this.camera.updateProjectionMatrix()
    }

    if (this.viewMode === 'first') {
      const seated = !!player.seatedSeat
      this.walkBobPhase += seated ? 0 : dt * (this.localRunning ? 13 : this.localMoving ? 7.8 : 1.5)
      const stride = seated ? 0 : this.localRunning ? 1.5 : this.localMoving ? 1 : 0.12
      const bobY = Math.sin(this.walkBobPhase * 2) * 0.028 * stride + Math.sin(this.clock.getElapsed() * 1.25) * 0.0025
      const bobX = Math.sin(this.walkBobPhase) * 0.018 * stride
      const yaw = player.group.rotation.y
      const sinYaw = Math.sin(yaw)
      const cosYaw = Math.cos(yaw)
      this.camRight.set(cosYaw, 0, -sinYaw)
      this.camForward.set(sinYaw, 0, cosYaw)
      this.camEye.copy(player.group.position)
      this.camEye.y += (seated ? 0.9 : 1.64) + bobY
      this.camEye.addScaledVector(this.camRight, bobX)
      this.camEye.addScaledVector(this.camForward, 0.04)
      this.camera.position.lerp(this.camEye, Math.min(1, dt * 18))
      const roll = -this.localStrafe * (this.localRunning ? 0.026 : 0.014) + Math.sin(this.walkBobPhase) * 0.003 * stride
      this.camera.rotation.set(this.lookPitch, this.cameraYaw, roll, 'YXZ')
      this.firstPersonView.update(dt, {
        action: player.action,
        moving: this.localMoving,
        running: this.localRunning,
        walkPhase: player.walkPhase,
        elapsed: this.clock.getElapsed(),
        reduced: this.reduced,
      })
      return
    }

    this.camTarget.copy(player.group.position)
    this.camTarget.y += player.seatedSeat ? 0.78 : 1.25
    const horizontal = Math.cos(this.cameraPitch) * this.cameraDistance
    this.camOffset.set(
      Math.sin(this.cameraYaw) * horizontal,
      Math.sin(this.cameraPitch) * this.cameraDistance,
      Math.cos(this.cameraYaw) * horizontal,
    )
    this.camDesired.copy(this.camTarget).add(this.camOffset)
    const safeT = this.cameraOcclusionDistance(this.camTarget, this.camDesired)
    this.camEye.copy(this.camTarget).lerp(this.camDesired, safeT)
    const alpha = this.reduced ? 1 : Math.min(1, dt * 8)
    this.camera.position.lerp(this.camEye, alpha)
    this.camera.lookAt(this.camTarget)
    this.firstPersonView.update(dt, {
      action: player.action,
      moving: this.localMoving,
      running: this.localRunning,
      walkPhase: player.walkPhase,
      elapsed: this.clock.getElapsed(),
      reduced: this.reduced,
    })
  }

  private updateFirstPersonVisibility() {
    const firstPerson = this.viewMode === 'first'
    const local = this.players.get(this.localPlayerId)
    const localPosition = local?.group.position
    for (const player of this.players.values()) {
      this.visibilityProbe.copy(player.group.position)
      this.visibilityProbe.y += 1.02
      const near = firstPerson && !player.isLocal && this.camera.position.distanceTo(this.visibilityProbe) < FIRST_PERSON_REMOTE_PLAYER_HIDE_DISTANCE
      const distance = localPosition ? distance2D(plain(localPosition), plain(player.group.position)) : Number.POSITIVE_INFINITY
      const detailed = player.isLocal || this.detailedPlayerIds.has(player.id)
      const visible = detailed && (player.isLocal || distance <= ACTOR_VISIBLE_RADIUS)
      if (player.animated) {
        player.animated.root.visible = visible && !near && !(player.isLocal && firstPerson)
        player.avatar.group.visible = false
      } else {
        player.avatar.group.visible = visible && !near && !(player.isLocal && firstPerson)
      }
      player.shadow.visible = visible && !near
    }
    for (const pet of this.pets.values()) {
      this.visibilityProbe.copy(pet.group.position)
      this.visibilityProbe.y += 0.46
      const near = firstPerson && this.camera.position.distanceTo(this.visibilityProbe) < FIRST_PERSON_PET_HIDE_DISTANCE
      const distance = localPosition ? distance2D(plain(localPosition), plain(pet.group.position)) : Number.POSITIVE_INFINITY
      const detailed = pet.isLocal || this.detailedPetIds.has(pet.id)
      const visible = detailed && (pet.isLocal || distance <= ACTOR_VISIBLE_RADIUS)
      pet.model.visible = visible && !near
      const swimming = canPetSwim(pet.custom.species) && swimAreaAt(pet.group.position.x, pet.group.position.z)
      pet.aura.visible = visible && !near && !swimming
      pet.shadow.visible = visible && !near && !swimming
    }
  }

  private updateSelectionRing() {
    if (!this.selectedId) {
      this.selectionRing.visible = false
      return
    }
    const entity = this.getEntity(this.selectedId)
    if (!entity) {
      this.selectionRing.visible = false
      return
    }
    this.selectionRing.visible = true
    this.selectionRing.position.set(entity.group.position.x, 0.09, entity.group.position.z)
    const scale = this.isPet(entity) ? 0.72 : 0.9
    this.selectionRing.scale.setScalar(scale + Math.sin(this.clock.getElapsed() * 3) * 0.04)
    const material = this.selectionRing.material as THREE.MeshBasicMaterial
    material.opacity = 0.68 + Math.sin(this.clock.getElapsed() * 3) * 0.2
  }

  private updateLabels() {
    const local = this.players.get(this.localPlayerId)
    if (!local) return
    const localPosition = local.group.position
    for (const player of this.players.values()) {
      const distance = distance2D(plain(localPosition), plain(player.group.position))
      const selected = this.selectedId === player.id
      const visible = this.viewMode === 'third' && !player.isLocal && (selected || distance < (player.isRemote ? 7.2 : 8.2))
      player.label.visible = visible
      const opacity = selected ? 1 : THREE.MathUtils.clamp(1 - Math.max(0, distance - 5) / 6, 0, 1)
      const material = player.label.material as THREE.SpriteMaterial
      material.opacity = opacity
    }
    for (const pet of this.pets.values()) {
      const distance = distance2D(plain(localPosition), plain(pet.group.position))
      const selected = this.selectedId === pet.id
      const visible = this.viewMode === 'third' && (selected || distance < (pet.isLocal ? 4.2 : 5.8))
      pet.label.visible = visible
      const opacity = selected ? 1 : THREE.MathUtils.clamp(1 - Math.max(0, distance - 3.2) / 4, 0, 1)
      const material = pet.label.material as THREE.SpriteMaterial
      material.opacity = opacity
    }
    for (const sign of this.environment.signs) {
      const distance = distance2D(plain(localPosition), plain(sign.position))
      sign.visible = this.viewMode === 'third' && distance < 18
      const material = sign.material as THREE.SpriteMaterial
      material.opacity = THREE.MathUtils.clamp(1 - Math.max(0, distance - 10) / 8, 0, 1)
    }
    const now = Date.now()
    for (const [id, speech] of this.speech) {
      if (now >= speech.until) {
        this.removeSpeech(id)
      } else {
        const material = speech.sprite.material as THREE.SpriteMaterial
        material.opacity = Math.min(1, Math.max(0, (speech.until - now) / 550))
        speech.sprite.position.y += Math.sin(this.clock.getElapsed() * 3) * 0.0008
      }
    }
  }

  private emitSnapshot(now: number) {
    if (now - this.snapshotAt < 220) return
    this.snapshotAt = now
    const local = this.players.get(this.localPlayerId)
    const localPet = this.pets.get(this.localPetId)
    if (!local || !localPet) return

    const entities: MapEntity[] = []
    for (const player of this.players.values()) {
      if (!player.group.visible) continue
      entities.push({
        id: player.id,
        type: 'player',
        name: player.name,
        position: plain(player.group.position),
        zoneId: player.zoneId,
        action: player.action,
      })
    }
    for (const pet of this.pets.values()) {
      if (!pet.group.visible) continue
      entities.push({
        id: pet.id,
        type: 'pet',
        name: pet.name,
        ownerName: pet.ownerName,
        position: plain(pet.group.position),
        zoneId: pet.zoneId,
        action: pet.action,
      })
    }
    const localPosition = plain(local.group.position)
    const localPetPosition = plain(localPet.group.position)
    const nearbyCount = entities.filter(entity => {
      if (entity.id === local.id || entity.id === localPet.id) return false
      return distance2D(localPosition, entity.position) < 10
    }).length
    const zone = zoneAt(localPosition)
    if (zone.id !== this.lastZoneId) {
      this.lastZoneId = zone.id
      this.options.onZoneChange?.(zone.id)
    }
    this.options.onSnapshot?.({
      playerId: this.localPlayerId,
      petId: this.localPetId,
      player: localPosition,
      playerRotation: local.group.rotation.y,
      pet: localPetPosition,
      petMode: localPet.travelMode,
      petDistance: distance2D(localPosition, localPetPosition),
      zoneId: zone.id,
      entities,
      fps: this.fps,
      nearbyCount,
      nearbySeat: local.seatedSeat ? null : this.nearestSeat(local.group.position),
      seatedSeat: local.seatedSeat,
    })
    if (this.selectedId) this.setSelected(this.selectedId)
  }

  private updatePointLights(force = false) {
    if (!force && this.camera.position.distanceTo(this.lastLightAnchor) < 1.8) return
    this.lastLightAnchor.copy(this.camera.position)
    // Keep a constant number of active PointLights so turning the camera never changes
    // NUM_POINT_LIGHTS or triggers GLSL shader recompilation stalls.
    const fixedLimit = Math.min(4, this.staticPointLights.length)
    const ranked = this.staticPointLights
      .map((entry, index) => ({
        index,
        distSq: this.camera.position.distanceToSquared(entry.bounds.center),
      }))
      .sort((a, b) => a.distSq - b.distSq)
    const active = new Set<number>()
    for (let i = 0; i < fixedLimit; i++) active.add(ranked[i].index)
    for (let i = 0; i < this.staticPointLights.length; i++) {
      this.staticPointLights[i].light.visible = active.has(i)
    }
  }

  private loop = () => {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.loop)
    this.clock.update()
    const rawDt = this.clock.getDelta()
    const dt = Math.min(0.05, rawDt)
    // Hidden tabs keep their last authoritative snapshot, but must not compete
    // with the foreground world for CPU, GPU memory, or WebGL command time.
    if (document.visibilityState !== 'visible') return
    this.frameTimeSamples[this.frameTimeSampleCursor] = rawDt * 1000
    this.frameTimeSampleCursor = (this.frameTimeSampleCursor + 1) % this.frameTimeSamples.length
    this.frameTimeSampleCount = Math.min(this.frameTimeSampleCount + 1, this.frameTimeSamples.length)
    this.frameTimeMs = THREE.MathUtils.damp(this.frameTimeMs, dt * 1000, 7, dt)
    const now = performance.now()
    this.fpsFrames++
    if (now - this.fpsStartedAt >= 1000) {
      this.fps = (this.fpsFrames * 1000) / (now - this.fpsStartedAt)
      this.fpsFrames = 0
      this.fpsStartedAt = now
      this.smoothedFps = THREE.MathUtils.damp(this.smoothedFps, this.fps, 2.4, 1)
      if (document.visibilityState === 'visible' && !navigator.webdriver && now - this.lastResolutionChange > 3600) {
        const minScale = this.qualityMode === 'performance' ? 0.5 : this.qualityMode === 'detail' ? 0.72 : 0.58
        const maxScale = this.qualityMode === 'performance' ? 0.82 : 1
        if (this.smoothedFps < 38 && this.resolutionScale > minScale) {
          this.setResolutionScale(this.resolutionScale - (this.smoothedFps < 28 ? 0.14 : 0.08))
        } else if (this.smoothedFps < 50 && this.resolutionScale > minScale) {
          this.setResolutionScale(this.resolutionScale - 0.05)
        } else if (this.smoothedFps > 59.5 && this.resolutionScale < maxScale) {
          this.setResolutionScale(this.resolutionScale + 0.04)
        }
      }
    }
    this.frameCounter += 1
    this.updateLocalPlayer(dt)
    this.doodleHabitats.update(this.players.get(this.localPlayerId)?.group.position ?? this.camera.position, now / 1000, dt)
    this.refreshDetailBudgets()
    for (const player of this.players.values()) {
      this.updateRemotePlayer(player, dt)
      this.updatePlayerVisual(player, dt)
    }
    this.updatePets(dt, Date.now())
    this.resolveAllDynamicOverlaps()
    this.updateMotionCollisionAudit()
    this.updateBall()
    this.updateEffects(dt)
    this.updateWindLeaves(dt)
    this.updateInteractiveProps(dt)
    this.updateEnvironment(dt)
    this.updateExternalLods(this.players.get(this.localPlayerId)?.group.position ?? this.camera.position)
    if (this.environmentProbeDirty && this.frameCounter >= 2 && now - this.lastEnvironmentProbeBake > 1200) this.bakeEnvironmentProbe()
    this.updateCamera(dt)
    if (this.ambientTreeBillboards) {
      updateAmbientTreeBillboards(this.ambientTreeBillboards, this.camera.position, this.clock.getElapsed())
    }
    this.updatePointLights()
    this.updateFirstPersonVisibility()
    this.updateSelectionRing()
    this.updateLabels()
    this.emitSnapshot(now)
    this.renderFrame()
  }

  private bakeEnvironmentProbe() {
    if (!this.environmentProbe) {
      this.environmentProbe = new THREE.WebGLCubeRenderTarget(64, {
        type: THREE.HalfFloatType,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
      })
      this.environmentProbeCamera = new THREE.CubeCamera(0.1, 180, this.environmentProbe)
      this.environmentProbeCamera.position.set(0, 3.4, 0)
      this.scene.add(this.environmentProbeCamera)
    }
    if (!this.environmentProbeCamera || !this.environmentProbe) return
    const previous = this.scene.environment
    this.scene.environment = null
    this.updatePointLights(true)
    this.environmentProbeCamera.update(this.renderer, this.scene)
    this.scene.environment = this.environmentProbe.texture
    this.scene.environmentIntensity = 0.34
    this.environmentProbeBakes += 1
    this.environmentProbeDirty = false
    this.lastEnvironmentProbeBake = performance.now()
    if (previous && previous !== this.environmentProbe.texture) previous.dispose()
  }

  private setResolutionScale(scale: number) {
    const now = performance.now()
    if (this.lastResolutionChange > 0 && now - this.lastResolutionChange < 6000) return
    const minScale = this.qualityMode === 'performance' ? 0.5 : this.qualityMode === 'detail' ? 0.72 : 0.62
    const maxScale = this.qualityMode === 'performance' ? 0.82 : 1
    const next = THREE.MathUtils.clamp(scale, minScale, maxScale)
    if (Math.abs(next - this.resolutionScale) < 0.08) return
    this.resolutionScale = next
    const pixelRatio = this.qualityCeiling * next
    this.renderer.setPixelRatio(pixelRatio)
    this.composer.setPixelRatio(pixelRatio)
    this.renderer.setSize(this.viewWidth, this.viewHeight, false)
    this.composer.setSize(this.viewWidth, this.viewHeight)
    this.qualityReduced = this.mobileDevice || this.qualityMode === 'performance' || next < 0.75
    this.bloom.enabled = !this.reduced && !this.qualityReduced && this.qualityMode !== 'performance'
    this.sharpenPass.enabled = !this.qualityReduced && this.qualityMode !== 'performance'
    this.lastResolutionChange = now
  }

  resize(width: number, height: number) {
    this.viewWidth = width
    this.viewHeight = height
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    const pixelRatio = this.qualityCeiling * this.resolutionScale
    this.renderer.setPixelRatio(pixelRatio)
    this.renderer.setSize(width, height, false)
    this.composer.setPixelRatio(pixelRatio)
    this.composer.setSize(width, height)
    this.sharpenPass.uniforms.resolution.value.set(width * pixelRatio, height * pixelRatio)
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.clock.dispose()
    this.canvas.removeEventListener('pointerdown', this.onPointerDown)
    this.canvas.removeEventListener('pointermove', this.onPointerMove)
    this.canvas.removeEventListener('pointerup', this.onPointerUp)
    this.canvas.removeEventListener('pointercancel', this.onPointerUp)
    this.canvas.removeEventListener('wheel', this.onWheel)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    document.removeEventListener('mousemove', this.onDocumentMouseMove)
    document.removeEventListener('pointerlockchange', this.onPointerLockChange)
    this.releasePointerLock()
    for (const player of this.players.values()) player.animated?.dispose()
    for (const pet of this.pets.values()) {
      pet.animated?.dispose()
      disposeRig(pet.rig.root)
    }
    for (const leaf of this.windLeaves) {
      this.scene.remove(leaf.sprite)
      leaf.sprite.material.dispose()
    }
    this.doodleHabitats.dispose()
    disposeObject(this.scene)
    this.composer.dispose()
    this.environmentProbe?.dispose()
    this.environmentProbe = null
    this.environmentProbeCamera = null
    this.renderer.dispose()
    delete (window as typeof window & { __virtualPetWorldScene?: WorldScene }).__virtualPetWorldScene
  }
}

export const WORLD_SCENE_INFO = {
  name: 'Virtual Pet shared meadow',
  zones: WORLD_ZONES.length,
  pois: WORLD_POIS.length,
  material: standardMaterial('#ffffff', 0.9).color.getHexString(),
}
