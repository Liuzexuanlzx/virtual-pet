import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { WorldScene } from '../three/world'
import type { PetCustom, RenderQuality } from '../types/pet'
import type {
  EmoteAction,
  InteractionEvent,
  PeerPresence,
  PetTravelMode,
  PetWellbeing,
  SelectedEntity,
  WeatherMode,
  WorldSnapshot,
  WorldViewMode,
} from '../world/worldData'
import type { InteractiveZoneId } from '../world/zoneInteractions'

export interface WorldCanvasHandle {
  teleportToPoi: (poiId: string) => void
  setWaypoint: (poiId: string | null) => void
  selectEntity: (id: string | null) => void
  recallPet: () => void
  setPetTravelMode: (mode: Extract<PetTravelMode, 'companion' | 'exploring'>) => void
  locatePet: () => { distance: number; direction: string; zoneId: string } | null
  triggerInteraction: (interaction: InteractionEvent) => void
  triggerEmote: (action: EmoteAction) => void
  setZonePropOpen: (zoneId: InteractiveZoneId, open?: boolean) => boolean
  triggerZoneBurst: (zoneId: InteractiveZoneId) => void
  releasePointerLock: () => void
  requestJump: () => boolean
  throwBall: () => void
  capture: () => string
  capture4k: () => string
  setBlockedNames: (names: string[]) => void
  speak: (entityId: string, text: string, duration?: number) => void
  correctLocalPosition: (player: PeerPresence['player']['position'], pet: PeerPresence['pet']['position'], zoneId: string) => void
  toggleNearestSeat: () => boolean
}

interface Props {
  sessionId: string
  playerName: string
  playerColor: string
  petCustom: PetCustom
  petWellbeing: PetWellbeing
  reduced: boolean
  renderQuality: RenderQuality
  viewMode: WorldViewMode
  remotePeers: PeerPresence[]
  blockedNames: string[]
  weather: WeatherMode
  selectedId: string | null
  onSnapshot: (snapshot: WorldSnapshot) => void
  onSelect: (entity: SelectedEntity | null) => void
  onZoneChange: (zoneId: string) => void
}

const WorldCanvas = forwardRef<WorldCanvasHandle, Props>(function WorldCanvas({
  sessionId,
  playerName,
  playerColor,
  petCustom,
  petWellbeing,
  reduced,
  renderQuality,
  viewMode,
  remotePeers,
  blockedNames,
  weather,
  selectedId,
  onSnapshot,
  onSelect,
  onZoneChange,
}, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<WorldScene | null>(null)
  const [unsupported, setUnsupported] = useState(false)
  const snapshotRef = useRef(onSnapshot)
  const selectRef = useRef(onSelect)
  const zoneRef = useRef(onZoneChange)

  snapshotRef.current = onSnapshot
  selectRef.current = onSelect
  zoneRef.current = onZoneChange

  useEffect(() => {
    const canvas = canvasRef.current
    const box = boxRef.current
    if (!canvas || !box) return
    let scene: WorldScene | null = null
    let observer: ResizeObserver | null = null
    let stopped = false
    const timer = window.setTimeout(() => {
      if (stopped) return
      try {
        scene = new WorldScene(canvas, {
          sessionId,
          playerName,
          playerColor,
          petCustom,
          petWellbeing,
          reduced,
          renderQuality,
          viewMode,
          onSnapshot: snapshot => snapshotRef.current(snapshot),
          onSelect: entity => selectRef.current(entity),
          onZoneChange: zoneId => zoneRef.current(zoneId),
        })
      } catch (error) {
        console.warn('The 3D world could not start in this browser.', error)
        if (!stopped) setUnsupported(true)
        return
      }
      sceneRef.current = scene
      scene.setBlockedNames(blockedNames)
      observer = new ResizeObserver(() => {
        const element = boxRef.current
        if (!element || !scene) return
        const rect = element.getBoundingClientRect()
        if (rect.width > 2 && rect.height > 2) scene.resize(Math.round(rect.width), Math.round(rect.height))
      })
      observer.observe(box)
    }, 24)
    return () => {
      stopped = true
      window.clearTimeout(timer)
      observer?.disconnect()
      scene?.dispose()
      sceneRef.current = null
    }
    // The scene owns a single session. Player identity changes remount the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId])

  useEffect(() => { sceneRef.current?.setPetCustom(petCustom) }, [petCustom])
  useEffect(() => { sceneRef.current?.setPetWellbeing(petWellbeing) }, [petWellbeing])
  useEffect(() => { sceneRef.current?.setReduced(reduced) }, [reduced])
  useEffect(() => { sceneRef.current?.setViewMode(viewMode) }, [viewMode])
  useEffect(() => { sceneRef.current?.syncRemotePeers(remotePeers) }, [remotePeers])
  useEffect(() => { sceneRef.current?.setWeather(weather) }, [weather])
  useEffect(() => { sceneRef.current?.setBlockedNames(blockedNames) }, [blockedNames])
  useEffect(() => { sceneRef.current?.setSelected(selectedId) }, [selectedId])

  useImperativeHandle(ref, () => ({
    teleportToPoi: poiId => sceneRef.current?.teleportToPoi(poiId),
    setWaypoint: poiId => sceneRef.current?.setWaypoint(poiId),
    selectEntity: id => sceneRef.current?.setSelected(id),
    recallPet: () => sceneRef.current?.recallPet(),
    setPetTravelMode: mode => sceneRef.current?.setPetTravelMode(mode),
    locatePet: () => sceneRef.current?.locatePet() ?? null,
    triggerInteraction: interaction => sceneRef.current?.triggerInteraction(interaction),
    triggerEmote: action => sceneRef.current?.triggerEmote(action),
    setZonePropOpen: (zoneId, open) => sceneRef.current?.setZonePropOpen(zoneId, open) ?? false,
    triggerZoneBurst: zoneId => sceneRef.current?.triggerZoneBurst(zoneId),
    releasePointerLock: () => sceneRef.current?.releasePointerLock(),
    requestJump: () => sceneRef.current?.requestJump() ?? false,
    throwBall: () => sceneRef.current?.throwBall(),
    capture: () => sceneRef.current?.capture() ?? '',
    capture4k: () => sceneRef.current?.capture4k() ?? '',
    setBlockedNames: names => sceneRef.current?.setBlockedNames(names),
    speak: (entityId, text, duration) => sceneRef.current?.speak(entityId, text, duration),
    correctLocalPosition: (player, pet, zoneId) => sceneRef.current?.correctLocalPosition(player, pet, zoneId),
    toggleNearestSeat: () => sceneRef.current?.toggleNearestSeat() ?? false,
  }), [])

  return (
    <div ref={boxRef} className="absolute inset-0" data-webgl-viewport="world">
      <canvas
        ref={canvasRef}
        tabIndex={0}
        aria-label={`${playerName} exploring the shared Virtual Pet meadow with ${petCustom.name}`}
      className="h-full w-full cursor-crosshair touch-none select-none outline-none focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[-5px] focus-visible:outline-[#f0c57d]"
        data-testid="world-canvas"
      />
      {unsupported && (
        <div className="absolute inset-0 z-20 grid place-items-center bg-[#173d34] p-6 text-center text-white" role="alert">
          <div className="max-w-sm rounded-3xl border border-white/20 bg-white/10 p-6 backdrop-blur">
            <p className="font-display text-2xl italic">This device could not start 3D.</p>
            <p className="mt-3 text-sm leading-relaxed text-white/70">Enable WebGL or hardware acceleration, then reload. The Home screens remain available on browsers without 3D.</p>
          </div>
        </div>
      )}
    </div>
  )
})

export default WorldCanvas
