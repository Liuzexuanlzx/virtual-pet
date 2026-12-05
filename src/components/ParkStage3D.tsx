import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { buildPetRig, createRigAnim, disposeRig, layoutAccessoryOn, tickRig, type Mood } from '../three/pet'
import { accessoryPositionFor, type PetCustom } from '../types/pet'
import { sceneById, sceneUrl } from '../world/pitturaScenes'
import type { GalgameLine, ParkFriendProfile, ParkSceneInfo } from '../lib/parkGalgame'

interface Exhibit {
  Geometry: typeof THREE.BufferGeometry
  actors: THREE.Group[]
  position?: THREE.Vector3
  camera: THREE.Camera
  canvas: HTMLCanvasElement
  fallPetals?: () => void
}

interface Props {
  playerCustom: PetCustom
  friend: ParkFriendProfile
  line?: GalgameLine
  onFriendPet?: () => void
  sceneInfo: ParkSceneInfo
  mood: Mood
  sleeping: boolean
  playing: boolean
  reduced: boolean
  className?: string
}

function prepareExhibit(frame: HTMLIFrameElement) {
  const doc = frame.contentDocument
  const exhibit = (frame.contentWindow as (Window & { parkExhibit?: Exhibit }) | null)?.parkExhibit
  if (!doc || !exhibit) return null

  const style = doc.createElement('style')
  style.textContent = `
    #poetic-header, #editorial-header, #btn-pure, #pure-toggle,
    #left-controls button:not([data-view]), #view-nav button:not([data-view]),
    #galgame-hud, #galgame-layer, #pet-bubbles, #scene-toast {
      display: none !important;
    }
  `
  doc.head.append(style)

  const effects = doc.getElementById('top-actions')
  if (effects && exhibit.fallPetals) {
    const button = doc.createElement('button')
    button.type = 'button'
    button.className = 'icon-btn'
    button.textContent = '落花'
    button.addEventListener('click', exhibit.fallPetals)
    effects.append(button)
  }

  const placements = exhibit.actors.map((actor, index) => ({
    position: (index === 0 ? exhibit.position ?? actor.position : actor.position).clone(),
    yaw: actor.rotation.y,
  }))
  return { exhibit, placements, realm: frame.contentWindow as Window & typeof globalThis }
}

function mountPet(
  { exhibit, placements, realm }: NonNullable<ReturnType<typeof prepareExhibit>>,
  custom: PetCustom,
  index: number,
  onPet?: () => void,
) {
  const original = exhibit.actors[index]
  if (!original?.parent) return null

  const rig = buildPetRig(custom)
  layoutAccessoryOn(rig, custom.accessoryPos)
  // The archived renderer checks attribute arrays against its own window's constructors.
  const sceneGeometries = new Map<THREE.BufferGeometry, THREE.BufferGeometry>()
  const adaptGeometry = () => {
    rig.root.traverse(object => {
      const mesh = object as THREE.Mesh
      if (!mesh.isMesh) return
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        // Older Three.js calls this now-removed optional material hook.
        const legacyMaterial = material as THREE.Material & { onBuild?: () => void }
        legacyMaterial.onBuild ??= () => {}
      }
      if (Object.getPrototypeOf(mesh.geometry) === exhibit.Geometry.prototype) return
      const source = mesh.geometry
      let geometry = sceneGeometries.get(source)
      if (!geometry) {
        geometry = new exhibit.Geometry().copy(source)
        geometry.userData = { ...geometry.userData, shared: false }
        const attributes = [...Object.values(geometry.attributes), ...Object.values(geometry.morphAttributes).flat(), geometry.index]
        for (const attribute of attributes) {
          if (!attribute) continue
          const buffer = 'data' in attribute ? attribute.data : attribute
          const ArrayType = Reflect.get(realm, buffer.array.constructor.name)
          buffer.array = Reflect.construct(ArrayType, [buffer.array])
        }
        sceneGeometries.set(source, geometry)
        if (!source.userData.shared) source.dispose()
      }
      mesh.geometry = geometry
    })
  }
  rig.root.userData.onFrame = adaptGeometry
  adaptGeometry()
  rig.root.position.copy(placements[index].position)
  rig.root.rotation.y += placements[index].yaw
  rig.root.scale.multiplyScalar(original.scale.x * 0.68)
  original.parent.add(rig.root)
  const oldVisibility = original.visible
  original.visible = false

  const animation = createRigAnim()
  const raycaster = new THREE.Raycaster()
  const bounds = new THREE.Box3()
  const floor = rig.root.position.y
  let excitedUntil = 0
  let wasSleepy = false
  let lastEmotion: Mood | null = null
  let pointerDown: { x: number; y: number } | null = null
  const moodAttribute = index === 0 ? 'petMood' : 'friendMood'

  const startPress = (event: PointerEvent) => {
    pointerDown = event.button === 0 ? { x: event.clientX, y: event.clientY } : null
  }
  const pet = (event: PointerEvent) => {
    const start = pointerDown
    pointerDown = null
    if (event.defaultPrevented || !start || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6) return
    const rect = exhibit.canvas.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    raycaster.setFromCamera(new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((event.clientY - rect.top) / rect.height) * 2,
    ), exhibit.camera)
    if (!raycaster.ray.intersectsBox(bounds.setFromObject(rig.root))) return
    event.preventDefault()
    excitedUntil = performance.now() + 1600
    onPet?.()
  }
  exhibit.canvas.addEventListener('pointerdown', startPress)
  exhibit.canvas.addEventListener('pointerup', pet, true)

  return {
    react(line: GalgameLine) {
      if (line.mood === 'Excited' || line.mood === 'Playful') {
        excitedUntil = performance.now() + 1100
      } else {
        animation.hopT = 0.32
      }
    },
    tick(time: number, elapsed: number, dt: number, mood: Mood, sleeping: boolean, playing: boolean, reduced: boolean) {
      const sleepy = sleeping || mood === 'sleepy'
      const emotion = sleepy ? 'sleepy' : playing || time < excitedUntil ? 'excited' : 'happy'
      if (emotion !== lastEmotion) {
        exhibit.canvas.dataset[moodAttribute] = emotion
        lastEmotion = emotion
      }
      if (wasSleepy && !sleepy) rig.eyes.forEach(eye => { eye.scale.y = 1 })
      wasSleepy = sleepy
      rig.root.position.y = 0
      tickRig(rig, animation, elapsed, dt, emotion, reduced)
      rig.root.position.y += floor
      if (reduced) rig.root.position.y = floor
    },
    dispose() {
      exhibit.canvas.removeEventListener('pointerdown', startPress)
      exhibit.canvas.removeEventListener('pointerup', pet, true)
      delete exhibit.canvas.dataset[moodAttribute]
      rig.root.removeFromParent()
      disposeRig(rig.root)
      original.visible = oldVisibility
    },
  }
}

export default function ParkStage3D({ playerCustom, friend, line, onFriendPet, sceneInfo, mood, sleeping, playing, reduced, className = '' }: Props) {
  const [loaded, setLoaded] = useState<ReturnType<typeof prepareExhibit>>(null)
  const scene = sceneById(sceneInfo.id)
  const url = scene ? `${sceneUrl(scene)}?exhibit` : ''
  const feelings = useRef({ mood, sleeping, playing, reduced, line, onFriendPet })
  const friendCustom = useMemo<PetCustom>(() => ({
    name: friend.name,
    species: friend.species,
    color: friend.color,
    accessory: friend.accessory,
    accessoryColor: friend.accessoryColor,
    accessoryPos: friend.accessory === 'None' ? { x: 0, y: 0.85 } : accessoryPositionFor(friend.species, friend.accessory),
    size: 1,
    pronouns: 'they / them',
    traits: friend.traits,
    parts: {},
  }), [friend])

  useEffect(() => {
    feelings.current = { mood, sleeping, playing, reduced, line, onFriendPet }
  }, [mood, sleeping, playing, reduced, line, onFriendPet])

  useEffect(() => {
    if (!loaded) return
    const pet = mountPet(loaded, playerCustom, 0)
    const companion = mountPet(loaded, friendCustom, 1, () => feelings.current.onFriendPet?.())
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const start = performance.now()
    let previous = start
    let frame = 0
    let previousLine = feelings.current.line
    const animate = (time: number) => {
      const { mood, sleeping, playing, reduced, line } = feelings.current
      const elapsed = (time - start) / 1000
      const dt = Math.min((time - previous) / 1000, 0.05)
      const softenMotion = reduced || preference.matches
      if (line && line !== previousLine) {
        if (line.speaker === 'pet' && !sleeping && mood !== 'sleepy') pet?.react(line)
        if (line.speaker === 'friend') companion?.react(line)
      }
      previousLine = line
      pet?.tick(time, elapsed, dt, mood, sleeping, playing, softenMotion)
      companion?.tick(time, elapsed + 0.7, dt, 'happy', false, playing && friendCustom.traits[0] >= 60, softenMotion)
      previous = time
      frame = requestAnimationFrame(animate)
    }
    frame = requestAnimationFrame(animate)
    return () => {
      cancelAnimationFrame(frame)
      pet?.dispose()
      companion?.dispose()
    }
  }, [loaded, playerCustom, friendCustom])

  return (
    <div
      data-testid="park-stage-3d"
      className={`relative overflow-hidden ${className}`}
      style={{ background: `linear-gradient(${sceneInfo.skyTop}, ${sceneInfo.skyBottom})` }}
    >
      {url && (
        <iframe
          src={url}
          title={`${sceneInfo.label} · ${playerCustom.name} & ${friend.name}`}
          data-testid="park-pittura-frame"
          onLoad={event => setLoaded(prepareExhibit(event.currentTarget))}
          className={`absolute inset-0 h-full w-full border-0 ${loaded ? '' : 'invisible'}`}
        />
      )}
    </div>
  )
}
