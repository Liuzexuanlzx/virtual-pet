import {
  Apple,
  Camera,
  CircleDot,
  Flower2,
  Footprints,
  MapPin,
  Moon,
  Leaf,
  Lighthouse,
  Tent,
  PencilLine,
  Navigation,
  Compass,
  Check,
  Sparkles,
  Star,
  Sun,
  Trees,
  Waves,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import type { WorldCanvasHandle } from './WorldCanvas'
import AnimalDrawingPanel from './AnimalDrawingPanel'
import MeadowModel from '../pages/MeadowModel'
import { doodleScenes } from '../lib/doodle-scenes'
import {
  WEATHER_LABELS,
  WORLD_BOUNDS,
  WORLD_POIS,
  WORLD_ZONES,
  worldToMap,
  type WorldPoi,
  type WorldSnapshot,
  type WorldActivity,
  type WeatherMode,
} from '../world/worldData'

const POI_ICONS = {
  map: MapPin,
  sparkles: Sparkles,
  ball: CircleDot,
  moon: Moon,
  water: Waves,
  star: Star,
  camera: Camera,
  tree: Trees,
  flower: Flower2,
  fruit: Apple,
  leaf: Leaf,
  tent: Tent,
  lighthouse: Lighthouse,
} as const

const SHORT_ZONE_LABELS: Record<string, string> = {
  plaza: 'Plaza',
  meadow: 'Meadow',
  play: 'Play',
  rest: 'Rest',
  water: 'Pond',
  stage: 'Stage',
  photo: 'Photo',
  woodland: 'Grove',
  wildflower: 'Wildflowers',
  orchard: 'Orchard',
  'great-oak': 'Oak',
  'willow-creek': 'Creek',
  'moon-lake': 'Moon Lake',
  'sunset-hill': 'Sunset Hill',
  'market-lane': 'Market',
  'moss-gate': 'Moss Gate',
  'festival-green': 'Festival',
  'lavender-farm': 'Lavender',
  'sunrise-terrace': 'Sunrise',
  'crystal-falls': 'Crystal Falls',
}

const MAP_LINKS: Array<[string, string]> = [
  ['woodland', 'meadow-model'], ['crystal-falls', 'alpine-model'], ['festival-green', 'coast-model'],
  ['plaza', 'meadow'], ['meadow', 'play'], ['meadow', 'rest'], ['meadow', 'water'], ['plaza', 'stage'], ['stage', 'photo'], ['photo', 'great-oak'], ['woodland', 'wildflower'], ['rest', 'orchard'], ['water', 'moon-lake'], ['woodland', 'sunset-hill'], ['willow-creek', 'moss-gate'], ['great-oak', 'market-lane'],
  ['stage', 'festival-green'], ['wildflower', 'lavender-farm'], ['great-oak', 'sunrise-terrace'], ['moon-lake', 'crystal-falls'], ['sunset-hill', 'lavender-farm'], ['market-lane', 'sunrise-terrace'], ['festival-green', 'market-lane'], ['moss-gate', 'crystal-falls'],
]

const ZONE_ICONS = {
  plaza: MapPin,
  meadow: Sparkles,
  play: CircleDot,
  rest: Moon,
  water: Waves,
  stage: Star,
  photo: Camera,
  woodland: Trees,
  wildflower: Flower2,
  orchard: Apple,
  'great-oak': Trees,
  'willow-creek': Waves,
  'moon-lake': Waves,
  'sunset-hill': Sun,
  'market-lane': Sparkles,
  'moss-gate': Trees,
  'festival-green': Star,
  'lavender-farm': Flower2,
  'sunrise-terrace': Sun,
  'crystal-falls': Waves,
} as const

interface WorldMapProps {
  worldRef: RefObject<WorldCanvasHandle | null>
  initialLandmarkId?: string
  onDrawingSaved: () => void
  snapshot: WorldSnapshot
  weather: WeatherMode
  onlineCount: number
  activity?: WorldActivity
  waypointId: string | null
  blockedNames: string[]
  discoveredZoneIds: string[]
  onClose: () => void
  onWaypoint: (poi: WorldPoi | null) => void
  onTravel: (poi: WorldPoi) => void
}

export default function WorldMap({
  worldRef,
  initialLandmarkId,
  onDrawingSaved,
  snapshot,
  weather,
  onlineCount,
  activity,
  waypointId,
  blockedNames,
  discoveredZoneIds,
  onClose,
  onWaypoint,
  onTravel,
}: WorldMapProps) {
  const waypoint = WORLD_POIS.find(poi => poi.id === waypointId) ?? null
  const playerPoint = worldToMap(snapshot.player)
  const visibleEntities = snapshot.entities.filter(entity => !blockedNames.includes(entity.name))
  const nearbyZones = WORLD_ZONES.filter(zone => snapshot.entities.some(entity =>
    entity.zoneId === zone.id && !blockedNames.includes(entity.name),
  ))
  const discovered = new Set(discoveredZoneIds)
  const nextZone = WORLD_ZONES.find(zone => !discovered.has(zone.id)) ?? null
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const onCloseRef = useRef(onClose)
  const mapStageRef = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [drag, setDrag] = useState<{ pointerId: number; x: number; y: number } | null>(null)
  const [filters, setFilters] = useState({ players: true, pets: true, landmarks: true })
  const [previewId, setPreviewId] = useState(initialLandmarkId)
  const [drawing, setDrawing] = useState(false)
  const preview = WORLD_POIS.find(poi => poi.id === previewId)
  const doodleScene = doodleScenes.find(item => item.id === preview?.zoneId)
  const previewCanvas = useRef<HTMLCanvasElement>(null)
  const previewHeading = useRef<HTMLHeadingElement>(null)
  const drawingHeading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (!previewId) {
      closeButtonRef.current?.focus()
      return
    }
    if (drawing) {
      drawingHeading.current?.focus()
      return
    }
    previewHeading.current?.focus()
    const canvas = previewCanvas.current
    if (!canvas) return
    let cleanup: (() => void) | undefined
    const frame = requestAnimationFrame(() => {
      cleanup = worldRef.current?.previewLandmark(previewId, canvas)
    })
    return () => {
      cancelAnimationFrame(frame)
      cleanup?.()
    }
  }, [drawing, previewId, worldRef])

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    closeButtonRef.current?.focus()
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const focusable = [...dialogRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )].filter(element => element.offsetParent !== null)
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      previousFocus?.focus()
    }
  }, [])

  const setZoomClamped = (next: number) => {
    const clamped = Math.max(1, Math.min(2.6, next))
    setZoom(clamped)
    if (clamped === 1) setPan({ x: 0, y: 0 })
  }

  const beginDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (zoom <= 1 || (event.target as HTMLElement).closest('button, input, select, label')) return
    event.currentTarget.setPointerCapture(event.pointerId)
    setDrag({ pointerId: event.pointerId, x: event.clientX, y: event.clientY })
  }

  const moveDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!drag || drag.pointerId !== event.pointerId) return
    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y
    setPan(current => ({
      x: Math.max(-260 * zoom, Math.min(260 * zoom, current.x + dx)),
      y: Math.max(-220 * zoom, Math.min(220 * zoom, current.y + dy)),
    }))
    setDrag({ ...drag, x: event.clientX, y: event.clientY })
  }

  const endDrag = () => setDrag(null)

  return (
    <div ref={dialogRef} className="fixed inset-0 z-[70] flex items-center justify-center bg-[#34234d]/55 p-3 backdrop-blur-md md:p-6" role="dialog" aria-modal="true" aria-label="Virtual Pet world map">
      <section inert={Boolean(preview)} className="meadow-paper flex h-full max-h-[860px] w-full max-w-[1180px] flex-col overflow-hidden rounded-[30px] border shadow-[0_30px_100px_-20px_rgba(10,40,33,.6)]">
        <header className="meadow-paper flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4 md:px-7">
          <div>
            <h2 className="font-display flex items-center gap-2 text-[27px] leading-tight text-foreground">
              <Compass aria-hidden="true" size={22} className="ui-accent-text" /> Sunny Meadow map
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#4e615a]">
            <span className="rounded-full border border-[#d5ccbb] bg-white/70 px-3 py-1.5">{onlineCount} online</span>
            <span className="rounded-full border border-[#d5ccbb] bg-white/70 px-3 py-1.5">{discovered.size}/{WORLD_ZONES.length} explored</span>
            <span className="rounded-full border border-[#d5ccbb] bg-white/70 px-3 py-1.5">{WEATHER_LABELS[weather]}</span>
            <span className="rounded-full border border-[#d5ccbb] bg-white/70 px-3 py-1.5">Current: {zoneName(snapshot.zoneId)}</span>
            <div className="flex items-center gap-1 rounded-full border border-[#d5ccbb] bg-white/70 p-1" role="group" aria-label="Map zoom controls">
              <button type="button" className="grid h-7 w-7 place-items-center rounded-full hover:bg-[#ece5d8]" onClick={() => setZoomClamped(zoom - 0.25)} aria-label="Zoom out" disabled={zoom <= 1}>−</button>
              <button type="button" className="min-w-10 px-1 text-[9px] font-semibold" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }) }} aria-label="Reset map zoom">{Math.round(zoom * 100)}%</button>
              <button type="button" className="grid h-7 w-7 place-items-center rounded-full hover:bg-[#ece5d8]" onClick={() => setZoomClamped(zoom + 0.25)} aria-label="Zoom in" disabled={zoom >= 2.6}>+</button>
            </div>
            <button ref={closeButtonRef} className="grid h-9 w-9 place-items-center rounded-full border border-[#d5ccbb] bg-white text-[#40534c] transition hover:bg-[#ece5d8]" onClick={onClose} aria-label="Close map">
              <X size={16} />
            </button>
          </div>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-auto lg:grid-cols-[minmax(0,1fr)_290px] lg:overflow-hidden">
          <div
            className="relative min-h-[420px] touch-none overflow-hidden bg-[#dce6d8]"
            onWheel={event => {
              event.preventDefault()
              setZoomClamped(zoom + (event.deltaY < 0 ? 0.15 : -0.15))
            }}
            onPointerDown={beginDrag}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            data-testid="world-map-viewport"
          >
            <div
              ref={mapStageRef}
              className={`absolute inset-0 isolate origin-center ${drag ? 'cursor-grabbing' : zoom > 1 ? 'cursor-grab' : ''}`}
              style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
            >
            <MapArtwork discoveredZoneIds={discoveredZoneIds} />
            <div className="absolute inset-0">
              {WORLD_ZONES.map(zone => {
                const point = worldToMap(zone.center)
                const radius = Math.max(4.2, zone.radius / (WORLD_BOUNDS * 2) * 88)
                return (
                  <span
                    key={zone.id}
                    title={zone.name}
                    className={`pointer-events-none absolute hidden -translate-x-1/2 whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[7px] font-semibold uppercase tracking-[0.08em] shadow-sm backdrop-blur-[1px] sm:block ${
                      discovered.has(zone.id)
                        ? 'border-white/55 bg-white/82 text-[#31534a]/90'
                        : 'border-[#aab8aa]/40 bg-[#edf0e8]/72 text-[#758177]/70'
                    }`}
                    style={{ left: `${point.x}%`, top: `${point.y + radius + 1.4}%` }}
                  >
                    {!discovered.has(zone.id) && <span className="mr-1 inline-block h-1 w-1 rounded-full bg-[#8d9a8e] align-middle" />}
                    {SHORT_ZONE_LABELS[zone.id] ?? zone.name}
                  </span>
                )
              })}

              {filters.landmarks && WORLD_POIS.map(poi => {
                const Icon = POI_ICONS[poi.icon as keyof typeof POI_ICONS] ?? MapPin
                const point = worldToMap(poi.position)
                return (
                  <button
                    key={poi.id}
                    type="button"
                    className={`absolute z-10 grid size-8 -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center rounded-full border-2 shadow-sm transition hover:z-20 hover:scale-110 focus-visible:z-20 ${
                      waypointId === poi.id
                        ? 'border-[#9d6d33] bg-[#f4ca69] text-[#5a411d]'
                        : 'border-white/90 bg-[#355d53] text-white'
                    }`}
                    style={{
                      left: poi.id === 'map-board' ? `calc(${point.x}% + 12px)`
                        : poi.id === 'stage' ? `calc(${point.x}% - 12px)` : `${point.x}%`,
                      top: `${point.y}%`,
                    }}
                    onClick={() => onTravel(poi)}
                    title={`Travel to ${poi.name}`}
                    aria-label={`Travel to ${poi.name}`}
                  >
                    <Icon size={16} strokeWidth={1.8} />
                  </button>
                )
              })}

              {filters.players && visibleEntities.filter(entity => entity.type === 'player').map(entity => {
                if (entity.id === snapshot.playerId) return null
                const point = worldToMap(entity.position)
                return <span key={entity.id} className="map-player-marker absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-[#c26858] shadow" style={{ left: `${point.x}%`, top: `${point.y}%` }} title={entity.name} />
              })}
              {filters.pets && visibleEntities.filter(entity => entity.type === 'pet').map(entity => {
                const point = worldToMap(entity.position)
                return <span key={entity.id} className="map-pet-marker absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/80 bg-[#e5a468] shadow-sm" style={{ left: `${point.x}%`, top: `${point.y}%` }} title={`${entity.name} · ${entity.ownerName ?? ''}`} />
              })}

              {activity?.active && (
                <span
                  className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#a36a2e] bg-[#f3cb72] px-2 py-1 text-[8px] font-bold uppercase tracking-[0.12em] text-[#543919] shadow-lg"
                  style={{ left: `${worldToMap(WORLD_ZONES.find(zone => zone.id === 'play')?.center ?? { x: -11, y: 0, z: -2 }).x}%`, top: `${worldToMap(WORLD_ZONES.find(zone => zone.id === 'play')?.center ?? { x: -11, y: 0, z: -2 }).y}%` }}
                  title={`Shared fetch challenge: ${activity.score} successful throws`}
                >
                  Fetch live
                </span>
              )}
              <div className="sr-only">
                <h3>Map positions</h3>
                <p>You are in {zoneName(snapshot.zoneId)}. Your companion is at {snapshot.pet.x.toFixed(1)}, {snapshot.pet.z.toFixed(1)}.</p>
                <ul>
                  {visibleEntities.map(entity => (
                    <li key={`sr-${entity.id}`}>{entity.type === 'player' ? 'Player' : 'Companion'} {entity.name} in {zoneName(entity.zoneId)} at {entity.position.x.toFixed(1)}, {entity.position.z.toFixed(1)}</li>
                  ))}
                </ul>
              </div>
              <span
                className="absolute grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[3px] border-white bg-[#194d43] text-white shadow-lg"
                style={{ left: `${playerPoint.x}%`, top: `${playerPoint.y}%` }}
                title="You"
              >
                <Navigation
                  size={15}
                  style={{ transform: `rotate(${180 - (snapshot.playerRotation * 180) / Math.PI}deg)` }}
                />
              </span>
              <span
                className="pointer-events-none absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 animate-ping rounded-full border border-[#c88638] bg-[#efc06d]/35"
                style={{ left: `${worldToMap(snapshot.pet).x}%`, top: `${worldToMap(snapshot.pet).y}%` }}
                aria-hidden="true"
              />
              <span
                className="map-pet-marker absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#e1a257]"
                style={{ left: `${worldToMap(snapshot.pet).x}%`, top: `${worldToMap(snapshot.pet).y}%` }}
                title="Your companion"
              />

              {waypoint && <WaypointLine from={playerPoint} to={worldToMap(waypoint.position)} />}
            </div>
            </div>

            <div className="absolute left-4 top-4 flex flex-wrap gap-1.5 rounded-2xl border border-white/70 bg-[#fffaf0]/92 p-1.5 shadow-sm backdrop-blur" role="group" aria-label="Map layer filters">
              {([
                ['players', 'Players'],
                ['pets', 'Pets'],
                ['landmarks', 'Landmarks'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`rounded-full px-2.5 py-1 text-[9px] font-semibold transition ${filters[key] ? 'bg-[#355d53] text-white' : 'bg-white/75 text-[#6d7a72]'}`}
                  aria-pressed={filters[key]}
                  onClick={() => setFilters(current => ({ ...current, [key]: !current[key] }))}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="pointer-events-none absolute bottom-4 left-4 rounded-2xl border border-white/70 bg-[#fffaf0]/90 px-3.5 py-2.5 text-[10px] leading-relaxed text-[#415950] shadow-sm backdrop-blur">
              <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full border-2 border-white bg-[#194d43] align-middle" /> you
              <span className="ml-3 mr-2 inline-block h-2 w-2 rounded-full bg-[#e1a257] align-middle" /> your pet
              <span className="ml-3 mr-2 inline-block h-2.5 w-2.5 rounded-full bg-[#c26858] align-middle" /> nearby player
              <span className="ml-3 mr-2 inline-block h-2 w-2 rounded-full border border-[#87958a] bg-[#edf0e8] align-middle" /> undiscovered
            </div>
          </div>

          <aside className="flex min-h-0 flex-col border-t border-[#d8d1c2] bg-[#fbf8f1] lg:border-l lg:border-t-0">
            <div className="border-b border-[#e2dbcf] p-5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7a847d]">Now exploring</p>
              <h3 className="font-display mt-1 text-[25px] italic text-[#213d36]">{zoneName(snapshot.zoneId)}</h3>
              <p className="mt-1 text-[11.5px] leading-relaxed text-[#627169]">
                Click a pin to travel there. Choose a landmark from the list to preview it in 3D.
              </p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Stat label="Online" value={onlineCount} />
                <Stat label="Active zones" value={nearbyZones.length} />
              </div>
              <div className="mt-3 rounded-2xl border border-[#ded6c8] bg-white/65 p-3">
                <div className="flex items-center justify-between text-[10px] text-[#67756d]">
                  <span className="flex items-center gap-1.5 font-semibold uppercase tracking-[0.14em]"><Compass size={12} /> Field notes</span>
                  <span>{discovered.size}/{WORLD_ZONES.length}</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#deddd4]">
                  <div className="h-full rounded-full bg-[#688b75] transition-all duration-500" style={{ width: `${Math.round(discovered.size / WORLD_ZONES.length * 100)}%` }} />
                </div>
                <p className="mt-2 text-[10px] leading-relaxed text-[#77827b]">
                  {nextZone ? <>Next blank page: <strong className="text-[#47665a]">{nextZone.name}</strong></> : <span className="inline-flex items-center gap-1 text-[#52705e]"><Check size={11} /> Every meadow zone explored.</span>}
                </p>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-auto p-4">
              <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7a847d]">Landmarks</p>
              <div className="space-y-2">
                {WORLD_POIS.map(poi => {
                  const Icon = POI_ICONS[poi.icon as keyof typeof POI_ICONS] ?? MapPin
                  const distance = Math.hypot(snapshot.player.x - poi.position.x, snapshot.player.z - poi.position.z)
                  const active = waypointId === poi.id
                  return (
                    <button
                      key={poi.id}
                      className={`w-full rounded-2xl border p-3 text-left transition ${active ? 'border-[#b78b48] bg-[#f3e5c7]' : 'border-[#e3dcd1] bg-white/65 hover:border-[#bdafa0] hover:bg-white'}`}
                      onClick={() => setPreviewId(poi.id)}
                    >
                      <span className="flex items-center gap-2 text-[12px] font-semibold text-[#263e38]"><Icon size={14} /> {poi.name}</span>
                      <span className="mt-1 block text-[10.5px] text-[#6a776f]">{poi.description}</span>
                      <span className="mt-2 flex items-center justify-between text-[10px] text-[#8a918a]">
                        <span>{distance.toFixed(1)} m away</span>
                        <span>{zoneName(poi.zoneId)}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="border-t border-[#e2dbcf] p-4">
              {waypoint ? (
                <>
                  <div className="mb-2 flex items-center gap-2 text-[12px] font-semibold text-[#2c453e]">
                    <Footprints size={14} /> Destination: {waypoint.name}
                  </div>
                  <div className="flex gap-2">
                    <button className="flex-1 rounded-full border border-[#cec3b3] bg-white px-3 py-2 text-[11px] text-[#4a5b54] hover:bg-[#f2ece2]" onClick={() => onWaypoint(null)}>Clear</button>
                    <button className="flex-1 rounded-full bg-[#214f45] px-3 py-2 text-[11px] text-white hover:bg-[#173b34]" onClick={() => onTravel(waypoint)}>Travel now</button>
                  </div>
                </>
              ) : (
                <p className="text-center text-[10.5px] leading-relaxed text-[#7a847e]">Click a map pin to travel.</p>
              )}
            </div>
          </aside>
        </div>
      </section>
      {preview && <section className="meadow-paper absolute inset-3 mx-auto my-auto h-fit max-h-[calc(100%-1.5rem)] max-w-3xl overflow-auto rounded-[26px] border p-4 shadow-2xl sm:inset-8 sm:p-6" aria-labelledby="landmark-preview-heading">
        <header className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h3 id="landmark-preview-heading" tabIndex={-1} ref={drawing ? drawingHeading : previewHeading} className="font-display text-2xl">{drawing ? `Draw an animal · ${preview.name}` : preview.name}</h3>
            {!drawing && <p className="text-sm text-muted-foreground">{preview.description}</p>}
          </div>
          <button type="button" className="btn-ghost shrink-0" onClick={() => {
            if (drawing) setDrawing(false)
            else setPreviewId(undefined)
          }}>{drawing ? 'Back to preview' : 'Back to map'}</button>
        </header>
        {drawing ? <AnimalDrawingPanel key={preview.id} landmark={preview} onSaved={onDrawingSaved} /> : <>
          {doodleScene ? <MeadowModel scene={doodleScene} compact /> :
            <canvas ref={previewCanvas} width={800} height={500} role="img" aria-label={`Rotatable 3D view of ${preview.name}`}
              className="block aspect-[1.6] w-full touch-none cursor-grab rounded-2xl bg-[#cfe4de] active:cursor-grabbing" />}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className="btn-ink" onClick={() => onTravel(preview)}><Footprints size={16} /> Travel now</button>
            <button type="button" className="btn-ghost" onClick={() => { onWaypoint(preview); onClose() }}>Mark destination</button>
            <button type="button" className="btn-ghost" onClick={() => setDrawing(true)}><PencilLine size={16} /> Draw an animal</button>
          </div>
        </>}
      </section>}
    </div>
  )
}

export function WorldMiniMap({
  snapshot,
  blockedNames,
  discoveredZoneIds,
  onClick,
}: {
  snapshot: WorldSnapshot
  blockedNames: string[]
  discoveredZoneIds: string[]
  onClick: () => void
}) {
  const playerPoint = worldToMap(snapshot.player, 10)
  const petPoint = worldToMap(snapshot.pet, 10)
  const entities = snapshot.entities.filter(entity => !blockedNames.includes(entity.name))
  const discovered = new Set(discoveredZoneIds)
  return (
    <button
      type="button" onClick={onClick} aria-label="Open world map" title="Open world map"
      className="pointer-events-auto relative h-[142px] w-[142px] overflow-hidden rounded-[24px] border border-white/55 bg-[#dfe8d9] text-left shadow-[0_12px_36px_-12px_rgba(10,40,33,.55)] transition hover:scale-[1.02]"
    >
      <svg aria-hidden="true" viewBox="0 0 100 100" className="absolute inset-0 h-full w-full">
        <rect width="100" height="100" fill="#d8e5d3" />
        {MAP_LINKS.map(([from, to]) => {
          const a = worldToMap(WORLD_ZONES.find(zone => zone.id === from)?.center ?? { x: 0, y: 0, z: 0 }, 10)
          const b = worldToMap(WORLD_ZONES.find(zone => zone.id === to)?.center ?? { x: 0, y: 0, z: 0 }, 10)
          return <line key={`${from}-${to}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#eadcc4" strokeWidth="3" strokeLinecap="round" />
        })}
        {WORLD_ZONES.map(zone => {
          const point = worldToMap(zone.center, 10)
          return <circle key={zone.id} cx={point.x} cy={point.y} r={2.3 + zone.radius * 0.1} fill={discovered.has(zone.id) ? zone.soft : '#edf0e8'} stroke={zone.color} strokeWidth=".5" opacity={discovered.has(zone.id) ? 1 : .55} />
        })}
      </svg>
      {entities.filter(entity => entity.type === 'player').map(entity => {
        const point = worldToMap(entity.position, 10)
        return <span key={entity.id} className="absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#b85e50]" style={{ left: `${point.x}%`, top: `${point.y}%` }} />
      })}
      {entities.filter(entity => entity.type === 'pet').map(entity => {
        const point = worldToMap(entity.position, 10)
        return <span key={entity.id} className="absolute h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#d89b55]" style={{ left: `${point.x}%`, top: `${point.y}%` }} />
      })}
      {WORLD_POIS.map(poi => {
        const point = worldToMap(poi.position, 10)
        return <span key={poi.id} aria-hidden="true" className="absolute size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-[#567b60]"
          style={{ left: `${point.x}%`, top: `${point.y}%` }} />
      })}
      <span className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#194d43] shadow" style={{ left: `${playerPoint.x}%`, top: `${playerPoint.y}%` }} />
      <span className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-[#e1a257]" style={{ left: `${petPoint.x}%`, top: `${petPoint.y}%` }} />
      <span className="absolute bottom-2.5 left-3 rounded-full bg-white/80 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-[#36564d]">Map · {discovered.size}/{WORLD_ZONES.length}</span>
    </button>
  )
}

function MapArtwork({ discoveredZoneIds }: { discoveredZoneIds: string[] }) {
  const discovered = new Set(discoveredZoneIds)
  const points = new Map(WORLD_ZONES.map(zone => [zone.id, worldToMap(zone.center)]))
  return (
    <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden="true">
      <defs>
        <linearGradient id="mapGradient" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0%" stopColor="#d8e6d4" />
          <stop offset="100%" stopColor="#c9dcc7" />
        </linearGradient>
        <filter id="mapShadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#24483e" floodOpacity=".15" />
        </filter>
      </defs>
      <rect width="100" height="100" fill="url(#mapGradient)" />
      {Array.from({ length: 18 }).map((_, index) => (
        <circle key={index} cx={7 + (index * 17) % 88} cy={10 + (index * 29) % 82} r={3 + (index % 3)} fill="#84a783" opacity=".22" />
      ))}
      {MAP_LINKS.map(([from, to]) => {
        const a = points.get(from), b = points.get(to)
        if (!a || !b) return null
        return <line key={`${from}-${to}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#efe2ca" strokeWidth="3.6" strokeLinecap="round" opacity=".95" />
      })}
      {WORLD_ZONES.map(zone => {
        const point = points.get(zone.id)!
        const radius = Math.max(3.1, zone.radius / (WORLD_BOUNDS * 2) * 88)
        return <circle key={zone.id} cx={point.x} cy={point.y} r={radius} fill={discovered.has(zone.id) ? zone.soft : '#e7ebe2'} stroke={zone.color} strokeWidth=".65" opacity={discovered.has(zone.id) ? .92 : .5} filter={zone.id === 'plaza' ? 'url(#mapShadow)' : undefined} />
      })}
      <path d="M8 14 Q18 7 30 14 T54 12 T78 14 T94 10" fill="none" stroke="#9abda0" strokeWidth="1.5" opacity=".42" />
      <path d="M8 88 Q20 82 32 88 T56 86 T80 88 T96 85" fill="none" stroke="#86ab91" strokeWidth="1.2" opacity=".45" />
    </svg>
  )
}

function WaypointLine({ from, to }: { from: { x: number; y: number }; to: { x: number; y: number } }) {
  return (
    <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
      <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="#a26d31" strokeWidth=".8" strokeDasharray="1.8 1.4" strokeLinecap="round" opacity=".8" />
    </svg>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-[#e2dbcf] bg-white/65 px-3 py-2">
      <span className="block text-[9px] uppercase tracking-[0.16em] text-[#8a918a]">{label}</span>
      <strong className="mt-0.5 block text-[17px] text-[#2d4b42]">{value}</strong>
    </div>
  )
}

function zoneName(zoneId: string) {
  return WORLD_ZONES.find(zone => zone.id === zoneId)?.name ?? 'Sunny Meadow'
}

// Keep the zone icon map explicit so future map layers can share one visual language.
export const WORLD_MAP_ZONE_ICONS = ZONE_ICONS
