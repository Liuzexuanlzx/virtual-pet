import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { MAP_TRAVEL_RADIUS, travelPointFor } from '../../server/world-travel.mjs'
import {
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  Ban,
  Camera,
  ChevronDown,
  CircleDot,
  CloudRain,
  Compass,
  Crosshair,
  Ellipsis,
  Eye,
  Flag,
  Footprints,
  Globe2,
  Hand,
  Heart,
  HelpCircle,
  Map as MapIcon,
  MessageCircle,
  Moon,
  Music2,
  Palette,
  PawPrint,
  PencilLine,
  Play,
  Send,
  Settings2,
  Shield,
  Sparkles,
  Sun,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import PetCanvas from '../components/PetCanvas'
import WorldCanvas, { type WorldCanvasHandle } from '../components/WorldCanvas'
import WorldMap, { WorldMiniMap } from '../components/WorldMap'
import MeadowTrailCard from '../components/MeadowTrailCard'
import ZoneInteractionHud from '../components/ZoneInteractionHud'
import {
  interactiveZoneSpec,
  type InteractiveZoneId,
  type ZoneInteractionSpec,
  type ZoneStoryChoice,
  type ZoneStoryEffect,
} from '../world/zoneInteractions'
import { usePet } from '../lib/store'
import { createUuid } from '../lib/uuid'
import { useAuth } from '../lib/auth'
import { profileStorage } from '../lib/profile-storage'
import { apiRequest, submitPlayerReport } from '../lib/api'
import type { Animal } from '../lib/doodle'
import { UI_THEMES, type Memory, type PetCustom } from '../types/pet'
import { derivePetWellbeing } from '../world/petWellbeing'
import { useWorldDiscovery } from '../world/useWorldDiscovery'
import { useMeadowTrail, type MeadowTrailState } from '../world/meadowTrail'
import { cleanGuestName, isReservedGuestName } from '../world/guestIdentity'
import { WorldAudio } from '../world/worldAudio'
import { useWorldPresence } from '../world/useWorldPresence'
import { addBlockedPlayer, readBlockedPlayers, subscribeBlockedPlayers } from '../world/blockedPlayers'
import { WORLD_ALLOW_PETTING_KEY, WORLD_PLAYER_NAME_KEY } from '../world/storageKeys'
import { addSafetyHistory, updateSafetyHistory } from '../world/safetyHistory'
import { readWorldSession, writeWorldSession } from '../world/worldSession'
import { WORLD_COACH_STEPS, useWorldCoach, type WorldCoachStep } from '../world/worldCoach'
import {
  BOT_PLAYERS,
  COMPANION_ACTIVITIES,
  WEATHER_LABELS,
  WORLD_POIS,
  WORLD_ZONES,
  createChatMessage,
  distance2D,
  playerColor,
  type ChatChannel,
  type ChatMessage,
  type CompanionActivity,
  type EmoteAction,
  type InteractionAction,
  type InteractionEvent,
  type MapEntity,
  type PeerPresence,
  type PetTravelMode,
  type PetWellbeing,
  type SelectedEntity,
  type WeatherMode,
  type WorldActivity,
  type WorldPoi,
  type WorldSnapshot,
  type WorldViewMode,
} from '../world/worldData'

const NAME_KEY = WORLD_PLAYER_NAME_KEY
const PETTING_KEY = WORLD_ALLOW_PETTING_KEY

const EMPTY_SNAPSHOT: WorldSnapshot = {
  playerId: '',
  petId: '',
  player: { x: 0, y: 0, z: 8.8 },
  playerRotation: Math.PI,
  pet: { x: 0.9, y: 0, z: 9.4 },
  petMode: 'companion',
  petDistance: 0,
  zoneId: 'plaza',
  entities: [],
  fps: 0,
  nearbyCount: 0,
  nearbySeat: null,
  seatedSeat: null,
}

const INITIAL_ACTIVITY: WorldActivity = {
  id: 'fetch',
  active: false,
  score: 0,
  endsAt: 0,
  startedBy: '',
}

const WEATHER_ORDER: WeatherMode[] = ['day', 'sunset', 'rain', 'night']
const WEATHER_ICONS = { day: Sun, sunset: Sparkles, rain: CloudRain, night: Moon } as const
const PET_TRAVEL_LABELS: Record<PetTravelMode, string> = {
  companion: 'Close by',
  exploring: 'Exploring',
  returning: 'Coming back',
}
const WATER_AUDIO_SOURCES = [
  { x: 0, z: 0, range: 9 },
  { x: 0, z: -13, range: 13 },
  { x: -21, z: -18, range: 12 },
  { x: 0, z: -43, range: 22 },
  { x: 24, z: -58, range: 16 },
]

const MEADOW_TRAIL_TARGETS = {
  0: 'wildflower-rise',
  1: 'great-oak',
  2: 'map-board',
} as const

function meadowTrailMemory(trail: MeadowTrailState, petName: string): Memory | null {
  if (!trail.rewardMemoryId || !trail.completedAt) return null
  return {
    id: trail.rewardMemoryId,
    when: new Date(trail.completedAt).toISOString(),
    activity: 'Meadow Trail completed',
    friend: 'Sunny Meadow',
    petName,
    gain: 12,
    diary: false,
    note: 'Wildflower Rise, a quiet seat beneath Great Oak, then back to the Welcome Plaza map board.',
  }
}

function footstepSurfaceForZone(zoneId: string) {
  if (zoneId === 'plaza' || zoneId === 'stage') return 'stone' as const
  if (zoneId === 'market-lane' || zoneId === 'sunrise-terrace') return 'path' as const
  if (zoneId === 'spring-art-studio') return 'stone' as const
  if (zoneId === 'autumn-maple-island') return 'wood' as const
  if (zoneId === 'winter-hot-spring') return 'stone' as const
  if (zoneId === 'sakura-waterside-room') return 'wood' as const
  if (zoneId === 'willow-creek') return 'wood' as const
  return 'grass' as const
}

function waterAudioMix(position: WorldSnapshot['player'], rotation: number) {
  let nearest = WATER_AUDIO_SOURCES[0]
  let nearestDistance = Number.POSITIVE_INFINITY
  for (const source of WATER_AUDIO_SOURCES) {
    const distance = Math.hypot(position.x - source.x, position.z - source.z)
    if (distance < nearestDistance) {
      nearest = source
      nearestDistance = distance
    }
  }
  const level = Math.max(0, 1 - nearestDistance / nearest.range)
  const angle = Math.atan2(position.x - nearest.x, position.z - nearest.z)
  return { level, pan: Math.sin(angle - rotation) }
}

function systemMessage(text: string): ChatMessage {
  return createChatMessage('world', 'Sunny Meadow', text, 'system', 'meadow')
}

function useSystemReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReduced(preference.matches)
    sync()
    preference.addEventListener('change', sync)
    return () => preference.removeEventListener('change', sync)
  }, [])
  return reduced
}

export default function World() {
  const nav = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedLandmark = searchParams.get('landmark')
  const requestedMap = searchParams.get('map') === '1'
  const systemReducedMotion = useSystemReducedMotion()
  const { state, addMemory, saveDiary, update, completeOnboardingStep } = usePet()
  const { user, csrfToken, getWsTicket, authRequiredForWorld, status: authStatus } = useAuth()
  const wellbeing = derivePetWellbeing(state)
  const { discovered, discoveredIds, nextZone, record: recordZone } = useWorldDiscovery()
  const { trail, advance: advanceTrail, restart: restartTrail } = useMeadowTrail()
  const coach = useWorldCoach()
  const [restoredSession] = useState(readWorldSession)
  const [guestSessionId] = useState(() => restoredSession?.guestSessionId || createUuid())
  const sessionId = user ? `account-${user.id}` : guestSessionId
  const [playerName, setPlayerName] = useState(() => restoredSession?.playerName || profileStorage().getItem(NAME_KEY) || 'Mia')
  const [draftName, setDraftName] = useState(playerName)
  const [manualEntered, setManualEntered] = useState(false)
  const [snapshot, setSnapshot] = useState<WorldSnapshot>(() => restoredSession ? {
    ...EMPTY_SNAPSHOT,
    playerId: sessionId,
    petId: `pet-${sessionId}`,
    player: restoredSession.player,
    pet: restoredSession.pet,
    playerRotation: restoredSession.playerRotation,
    zoneId: restoredSession.zoneId,
  } : { ...EMPTY_SNAPSHOT, playerId: sessionId, petId: `pet-${sessionId}` })
  const [selected, setSelected] = useState<SelectedEntity | null>(null)
  const [rejectedInteraction, setRejectedInteraction] = useState<string | null>(null)
  const [weather, setWeather] = useState<WeatherMode>(restoredSession?.weather ?? 'day')
  const [viewMode, setViewMode] = useState<WorldViewMode>(restoredSession?.viewMode ?? 'first')
  const [emoteOpen, setEmoteOpen] = useState(false)
  const [mapOpen, setMapOpen] = useState(() => requestedMap || WORLD_POIS.some(poi => poi.id === requestedLandmark))
  const [mapLandmark, setMapLandmark] = useState(requestedLandmark ?? undefined)
  const [sharedDoodles, setSharedDoodles] = useState<Animal[]>([])
  const [doodleRefresh, setDoodleRefresh] = useState(0)
  const [chatOpen, setChatOpen] = useState(false)
  const [chatTab, setChatTab] = useState<Exclude<ChatChannel, 'system'>>('nearby')
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    systemMessage('Welcome to the shared Sunny Meadow. Walk close to a companion to interact.'),
    createChatMessage('bot-aria', 'Aria', 'Pip says hello to everyone arriving at the plaza!', 'nearby', 'plaza'),
  ])
  const [messageText, setMessageText] = useState('')
  const [activity, setActivity] = useState<WorldActivity>(restoredSession?.activity ?? INITIAL_ACTIVITY)
  const [nowTick, setNowTick] = useState(() => Date.now())
  const [blockedNames, setBlockedNames] = useState<string[]>(readBlockedPlayers)
  const [allowPetting, setAllowPetting] = useState(() => profileStorage().getItem(PETTING_KEY) !== 'false')
  const [waypointId, setWaypointId] = useState<string | null>(restoredSession?.waypointId ?? null)
  const autoEntered = Boolean(restoredSession) && authStatus !== 'loading' && (!authRequiredForWorld || Boolean(user))
  const entered = manualEntered || autoEntered
  const [debugOpen, setDebugOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [nearbyOpen, setNearbyOpen] = useState(false)
  const [photoMode, setPhotoMode] = useState(false)
  const [petPanelOpen, setPetPanelOpen] = useState(false)
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false)
  const [zonePropsOpen, setZonePropsOpen] = useState<Record<InteractiveZoneId, boolean>>({
    'spring-art-studio': false,
    'jacaranda-station': false,
    'autumn-maple-island': true,
    'winter-hot-spring': false,
    'sakura-waterside-room': false,
  })
  const [zoneStoryZone, setZoneStoryZone] = useState('')
  const [zoneStorySpotId, setZoneStorySpotId] = useState('')
  const [zoneStoryNodeId, setZoneStoryNodeId] = useState('')
  const worldRef = useRef<WorldCanvasHandle>(null)
  const snapshotRef = useRef(snapshot)
  const blockedRef = useRef(blockedNames)
  const selectedIdRef = useRef<string | null>(null)
  const weatherRef = useRef<WeatherMode>(weather)
  const viewModeRef = useRef<WorldViewMode>(viewMode)
  const waypointIdRef = useRef<string | null>(waypointId)
  const selectedPetId = `pet-${sessionId}`
  const lastChatSent = useRef(0)
  const lastMovementCorrection = useRef(0)
  const [locks, setLocks] = useState(() => new Map<string, number>())
  const activityRef = useRef(activity)
  const chatEndRef = useRef<HTMLDivElement>(null)
  const lastRecordedZone = useRef('')
  const audioRef = useRef<WorldAudio | null>(null)
  const completeCoachStep = coach.complete

  const localPlayerEntity = snapshot.entities.find(entity => entity.id === sessionId)
  const localPetEntity = snapshot.entities.find(entity => entity.id === selectedPetId)
  const waterMix = waterAudioMix(snapshot.player, snapshot.playerRotation)
  const waterLevel = waterMix.level
  const waterPan = waterMix.pan
  const currentZone = WORLD_ZONES.find(zone => zone.id === snapshot.zoneId) ?? WORLD_ZONES.find(zone => zone.id === 'plaza')!
  useEffect(() => {
    if (!entered) return
    const controller = new AbortController()
    const nearby = WORLD_ZONES.filter(zone => distance2D(zone.center, currentZone.center) <= 25)
    let reading = false
    const refresh = async () => {
      if (reading || document.visibilityState === 'hidden') return
      reading = true
      try {
        const results = await Promise.all(nearby.map(async zone => {
          const response = await apiRequest<{ animals: Animal[] }>(`/api/shared-doodles?scene=${encodeURIComponent(zone.id)}`, { signal: controller.signal })
          return Array.isArray(response?.animals) ? response.animals : []
        }))
        if (!controller.signal.aborted) {
          const next = results.flat()
          setSharedDoodles(current => JSON.stringify(current) === JSON.stringify(next) ? current : next)
        }
      } catch {
        if (!controller.signal.aborted) setSharedDoodles(current => current.length ? [] : current)
      } finally {
        reading = false
      }
    }
    void refresh()
    const timer = window.setInterval(() => void refresh(), 5000)
    return () => {
      controller.abort()
      window.clearInterval(timer)
    }
  }, [currentZone, doodleRefresh, entered])
  const trailTarget = useMemo(() => {
    const step = trail.step
    if (step === 3) return null
    return WORLD_POIS.find(poi => poi.id === MEADOW_TRAIL_TARGETS[step]) ?? null
  }, [trail.step])
  const presenceRef = useRef<PeerPresence | null>(null)
  const mapTravelRef = useRef<{ poiId: string; expiresAt: number } | null>(null)

  const toggleView = useCallback(() => {
    setViewMode(mode => mode === 'first' ? 'third' : 'first')
    completeCoachStep('camera')
  }, [completeCoachStep])

  useEffect(() => {
    snapshotRef.current = snapshot
  }, [snapshot])

  useEffect(() => {
    blockedRef.current = blockedNames
  }, [blockedNames])

  useEffect(() => {
    selectedIdRef.current = selected?.id ?? null
  }, [selected?.id])

  useEffect(() => {
    weatherRef.current = weather
  }, [weather])

  useEffect(() => {
    viewModeRef.current = viewMode
  }, [viewMode])

  useEffect(() => {
    waypointIdRef.current = waypointId
  }, [waypointId])

  useEffect(() => {
    if (!entered) return
    const persist = () => {
      const current = snapshotRef.current
      writeWorldSession({
        guestSessionId,
        playerName,
        player: current.player,
        pet: current.pet,
        playerRotation: current.playerRotation,
        zoneId: current.zoneId,
        viewMode: viewModeRef.current,
        weather: weatherRef.current,
        waypointId: waypointIdRef.current,
        selectedId: selectedIdRef.current,
        seatedSeatId: current.seatedSeat?.id ?? null,
        activity: activityRef.current.active ? activityRef.current : null,
      })
    }
    persist()
    const timer = window.setInterval(persist, 500)
    return () => window.clearInterval(timer)
  }, [entered, guestSessionId, playerName])

  useEffect(() => {
    const seatId = restoredSession?.seatedSeatId
    if (!entered || !seatId || snapshot.seatedSeat?.id === seatId) return
    if (snapshot.nearbySeat?.id === seatId) worldRef.current?.toggleNearestSeat()
  }, [entered, restoredSession?.seatedSeatId, snapshot.nearbySeat?.id, snapshot.seatedSeat?.id])

  useEffect(() => {
    if (!entered) return
    const current = snapshotRef.current
    const seatId = snapshot.seatedSeat?.id ?? null
    writeWorldSession({
      guestSessionId,
      playerName,
      player: current.player,
      pet: current.pet,
      playerRotation: current.playerRotation,
      zoneId: current.zoneId,
      viewMode: viewModeRef.current,
      weather: weatherRef.current,
      waypointId: waypointIdRef.current,
      selectedId: selectedIdRef.current,
      seatedSeatId: seatId,
      activity: activityRef.current.active ? activityRef.current : null,
    })
  }, [entered, guestSessionId, playerName, snapshot.seatedSeat?.id])

  useEffect(() => {
    if (!entered) return
    const current = snapshotRef.current
    writeWorldSession({
      guestSessionId,
      playerName,
      player: current.player,
      pet: current.pet,
      playerRotation: current.playerRotation,
      zoneId: current.zoneId,
      viewMode: viewModeRef.current,
      weather: weatherRef.current,
      waypointId: waypointIdRef.current,
      selectedId: selectedIdRef.current,
      seatedSeatId: current.seatedSeat?.id ?? null,
      activity: activity.active ? activity : null,
    })
  }, [entered, guestSessionId, playerName, activity])

  useEffect(() => {
    const restoredId = restoredSession?.selectedId
    if (!entered || selected || !restoredId) return
    const entity = snapshot.entities.find(candidate => candidate.id === restoredId)
    if (entity) worldRef.current?.selectEntity(entity.id)
  }, [entered, restoredSession, selected, snapshot.entities, snapshot.player])

  useEffect(() => {
    if (!entered) {
      presenceRef.current = null
      return
    }
    presenceRef.current = {
      sessionId,
      player: {
        id: sessionId,
        name: playerName,
        color: playerColor(playerName),
        position: snapshot.player,
        rotation: snapshot.playerRotation,
        zoneId: snapshot.zoneId,
        action: localPlayerEntity?.action ?? 'idle',
        seatedSeatId: snapshot.seatedSeat?.id ?? null,
      },
      pet: {
        id: selectedPetId,
        ownerId: sessionId,
        ownerName: playerName,
        custom: state.custom,
        position: snapshot.pet,
        rotation: snapshot.playerRotation,
        zoneId: snapshot.zoneId,
        mood: wellbeing.mood,
        action: localPetEntity?.action ?? (wellbeing.sleeping ? 'sleep' : 'idle'),
        allowPetting,
        wellbeing,
      },
      weather,
      sentAt: Date.now(),
    }
  }, [allowPetting, entered, localPetEntity?.action, localPlayerEntity?.action, playerName, selectedPetId, sessionId, snapshot, state.custom, weather, wellbeing])

  const { peers, transport, worldMeta, sendChat, sendInteraction, sendWeather, sendActivity } = useWorldPresence(
    entered,
    sessionId,
    () => presenceRef.current,
    {
      onChat: message => {
        if (blockedRef.current.includes(message.fromName)) return
        setMessages(current => [...current.slice(-49), message])
        worldRef.current?.speak(message.fromId, message.text, 6200)
      },
      onInteraction: interaction => {
        if (blockedRef.current.includes(interaction.fromName)) return
        lockCompanion(interaction.targetId, interaction.ts + interaction.duration)
        worldRef.current?.triggerInteraction(interaction)
        if (interaction.targetId === selectedPetId) {
          toast(`${interaction.fromName} is showering ${state.custom.name} with attention.`)
        }
      },
      onWeather: nextWeather => {
        setWeather(nextWeather)
        setMessages(current => [...current.slice(-49), systemMessage(`The world shifted to ${WEATHER_LABELS[nextWeather].toLowerCase()}.`)])
      },
      onActivity: nextActivity => {
        setActivity(current => (
          nextActivity.active || !current.active || nextActivity.endsAt >= current.endsAt
            ? nextActivity
            : current
        ))
        if (nextActivity.active) toast(`${nextActivity.startedBy} started a shared fetch challenge.`)
      },
      onInteractionRejected: (reason, targetId, interactionId) => {
        setLocks(current => {
          const next = new Map(current)
          next.delete(targetId)
          return next
        })
        setRejectedInteraction(interactionId ?? null)
        toast(reason || 'The world server rejected that interaction.')
      },
      onMovementCorrection: (player, pet, zoneId, reason) => {
        worldRef.current?.correctLocalPosition(player, pet, zoneId)
        if (Date.now() - lastMovementCorrection.current > 1800) {
          lastMovementCorrection.current = Date.now()
          toast(reason === 'collision' ? 'The world server moved you clear of an obstacle.' : 'The world server corrected an impossible movement.')
        }
      },
      onModerationState: (sanctionType, reason) => {
        const message = sanctionType === 'ban'
          ? reason || 'This meadow name is temporarily banned.'
          : reason || 'Chat is temporarily muted for this meadow name.'
        setMessages(current => [...current.slice(-49), systemMessage(message)])
        toast.error(message)
      },
      onModerationEnforced: (action, reason) => {
        const message = reason || (action === 'ban' ? 'This meadow name is temporarily banned.' : 'A moderator removed you from the meadow.')
        setMessages(current => [...current.slice(-49), systemMessage(message)])
        toast.error(message)
      },
    },
    {
      ticketProvider: getWsTicket,
      requiresAccount: authRequiredForWorld,
      getTravelPoiId: presence => {
        const travel = mapTravelRef.current
        if (!travel || travel.expiresAt < Date.now()) return
        const point = travelPointFor(travel.poiId)
        if (!point || Math.hypot(point.x - presence.player.position.x, point.z - presence.player.position.z) > MAP_TRAVEL_RADIUS) return
        return travel.poiId
      },
    },
  )

  useEffect(() => {
    if (!entered || !activityRef.current.active) return
    sendActivity(activityRef.current)
  }, [entered, sendActivity])

  const remotePeers = Object.values(peers)
  const visiblePeers = remotePeers.filter(peer => !blockedNames.includes(peer.player.name))
  const onlineCount = BOT_PLAYERS.length + Math.max(1, worldMeta?.totalPlayers ?? 1 + remotePeers.length)
  const transportLabel = transport === 'websocket'
    ? 'World server live'
    : transport === 'auth-required'
      ? 'Sign in to join the shared world server'
      : transport === 'connecting'
        ? 'Connecting to world server'
        : transport === 'reconnecting'
          ? 'Reconnecting to world server; browser fallback is active'
          : transport === 'broadcast'
            ? 'Browser live fallback'
            : 'Offline'
  const nearbyEntities = useMemo(() => snapshot.entities
    .filter(entity => entity.id !== sessionId && entity.id !== selectedPetId)
    .filter(entity => !blockedNames.includes(entity.name) && !blockedNames.includes(entity.ownerName ?? ''))
    .map(entity => ({ ...entity, distance: distance2D(snapshot.player, entity.position) }))
    .filter(entity => entity.distance < 12)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 10), [blockedNames, selectedPetId, sessionId, snapshot.entities, snapshot.player])

  const visibleMessages = useMemo(() => messages.filter(message => {
    if (blockedNames.includes(message.fromName)) return false
    if (chatTab === 'world') return message.channel === 'world' || message.channel === 'system'
    return message.channel === 'nearby' || message.channel === 'system'
  }), [blockedNames, chatTab, messages])

  const activityCountdown = activity.active ? Math.max(0, Math.ceil((activity.endsAt - nowTick) / 1000)) : 0
  const weatherIcon = WEATHER_ICONS[weather]
  const WeatherIcon = weatherIcon
  const selectedIsOwnPet = selected?.id === selectedPetId
  const selectedFriend = selected?.ownerName || selected?.name || 'A meadow friend'
  const selectedIsOwnPlayer = selected?.id === sessionId
  const selectedBusy = selected?.type === 'pet' && (
    selected.action === 'pet' || selected.action === 'play' || (locks.get(selected.id) ?? 0) > nowTick
  )
  const canReach = !!selected && selected.distance <= 6
  const canTouchPet = !!selected && selected.type === 'pet' && (selectedIsOwnPet || selected.allowPetting !== false)

  useEffect(() => () => {
    audioRef.current?.dispose()
    audioRef.current = null
    const debugWindow = window as typeof window & { __virtualPetWorldAudio?: WorldAudio }
    delete debugWindow.__virtualPetWorldAudio
  }, [])

  useEffect(() => {
    audioRef.current?.setMuted(state.quiet)
  }, [state.quiet])

  useEffect(() => {
    const audio = audioRef.current
    if (!entered || !audio) return
    audio.setWeather(weather)
    const action = localPlayerEntity?.action
    audio.setMotion(action === 'walk' || action === 'run', action === 'run', footstepSurfaceForZone(snapshot.zoneId))
    audio.setWaterProximity(waterLevel, waterPan)
  }, [entered, localPlayerEntity?.action, snapshot.playerRotation, snapshot.zoneId, waterLevel, waterPan, weather])

  useEffect(() => {
    profileStorage().setItem(NAME_KEY, playerName)
    window.dispatchEvent(new Event('virtual-pet:world-sync'))
  }, [playerName])

  useEffect(() => subscribeBlockedPlayers(names => {
    setBlockedNames(current => current.length === names.length && current.every((name, index) => name === names[index]) ? current : names)
  }), [])

  useEffect(() => {
    profileStorage().setItem(PETTING_KEY, String(allowPetting))
    window.dispatchEvent(new Event('virtual-pet:world-sync'))
  }, [allowPetting])

  useEffect(() => {
    activityRef.current = activity
  }, [activity])

  useEffect(() => {
    if (!entered || !snapshot.zoneId || lastRecordedZone.current === snapshot.zoneId) return
    lastRecordedZone.current = snapshot.zoneId
    if (!recordZone(snapshot.zoneId)) return
    completeOnboardingStep('discovered')
    const zone = WORLD_ZONES.find(item => item.id === snapshot.zoneId)
    if (!zone) return
    toast(`Field note added: ${zone.name}.`, { icon: '✦' })
    queueMicrotask(() => setMessages(current => [...current.slice(-49), systemMessage(`A new field note was added for ${zone.name}.`)]))
  }, [completeOnboardingStep, entered, recordZone, snapshot.zoneId])

  useEffect(() => {
    if (!entered) return
    if (trail.step === 0 && snapshot.zoneId === 'wildflower') {
      const next = advanceTrail(0)
      if (!next) return
      const message = 'Meadow Trail · Wildflower Rise logged. Next: a quiet seat beneath Great Oak.'
      toast(message, { icon: '✦' })
      queueMicrotask(() => setMessages(current => [...current.slice(-49), systemMessage(message)]))
      return
    }
    if (trail.step === 1 && snapshot.zoneId === 'great-oak' && snapshot.seatedSeat) {
      const next = advanceTrail(1)
      if (!next) return
      const message = 'Meadow Trail · Great Oak seat logged. Return to the Welcome Plaza map board.'
      toast(message, { icon: '✦' })
      queueMicrotask(() => setMessages(current => [...current.slice(-49), systemMessage(message)]))
      return
    }
    if (trail.step === 2) {
      const mapBoard = WORLD_POIS.find(poi => poi.id === MEADOW_TRAIL_TARGETS[2])
      if (!mapBoard || distance2D(snapshot.player, mapBoard.position) > 3.2) return
      const rewardMemoryId = createUuid()
      const next = advanceTrail(2, rewardMemoryId)
      if (!next) return
      const memory = meadowTrailMemory(next, state.custom.name)
      if (memory) addMemory(memory)
      audioRef.current?.playCue('cheer', state.custom.species)
      worldRef.current?.triggerEmote('cheer')
      const message = 'Meadow Trail complete. A new memory waits in your journal.'
      toast.success(message, { icon: '✦' })
      queueMicrotask(() => setMessages(current => [...current.slice(-49), systemMessage(message)]))
    }
  }, [addMemory, advanceTrail, entered, snapshot.player, snapshot.seatedSeat, snapshot.zoneId, state.custom.name, state.custom.species, trail.step])

  useEffect(() => {
    if (!entered || trail.step !== 3) return
    const memory = meadowTrailMemory(trail, state.custom.name)
    if (!memory || state.memories.some(item => item.id === memory.id)) return
    addMemory(memory)
  }, [addMemory, entered, state.custom.name, state.memories, trail])

  useEffect(() => {
    if (!entered) return
    const timer = window.setInterval(() => {
      const now = Date.now()
      setNowTick(now)
      const current = activityRef.current
      if (current.active && now >= current.endsAt) {
        const finished = { ...current, active: false }
        activityRef.current = finished
        setActivity(finished)
        setMessages(messages => [...messages.slice(-49), systemMessage(`Fetch challenge ended with ${current.score} successful throws.`)])
      }
    }, 1000)
    return () => window.clearInterval(timer)
  }, [entered])

  useEffect(() => {
    if (!entered) return
    const timer = window.setInterval(() => {
      const current = snapshotRef.current
      const availableBots = BOT_PLAYERS.filter(bot => !blockedRef.current.includes(bot.name))
      if (!availableBots.length) return
      const bot = availableBots[Math.floor(Math.random() * availableBots.length)]
      const botEntity = current.entities.find(entity => entity.id === bot.id)
      const message = createChatMessage(
        bot.id,
        bot.name,
        bot.line,
        'nearby',
        botEntity?.zoneId ?? current.zoneId,
      )
      setMessages(currentMessages => [...currentMessages.slice(-49), message])
      worldRef.current?.speak(bot.id, message.text)
    }, 18_000)
    return () => window.clearInterval(timer)
  }, [entered])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: state.motion || state.quiet || systemReducedMotion ? 'auto' : 'smooth', block: 'nearest' })
  }, [messages, chatOpen, chatTab, state.motion, state.quiet, systemReducedMotion])

  useEffect(() => {
    if (!entered) return
    worldRef.current?.setBlockedNames(blockedNames)
  }, [blockedNames, entered])

  useEffect(() => {
    if (entered && selected) completeCoachStep('interact')
  }, [completeCoachStep, entered, selected])

  useEffect(() => {
    if (entered && mapOpen) completeCoachStep('map')
  }, [completeCoachStep, entered, mapOpen])

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement ||
        event.target instanceof HTMLElement && event.target.closest('[aria-modal="true"]')) return
      if (event.key.toLowerCase() === 'm') {
        worldRef.current?.releasePointerLock()
        setMapOpen(open => !open)
      }
      if (event.key.toLowerCase() === 'c') {
        worldRef.current?.releasePointerLock()
        setChatOpen(open => !open)
      }
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
        completeCoachStep('move')
      }
      if (event.key.toLowerCase() === 'v') toggleView()
      if (event.key.toLowerCase() === 'p') {
        worldRef.current?.releasePointerLock()
        setSelected(null)
        setPetPanelOpen(open => !open)
      }
      if (event.key.toLowerCase() === 'e') {
        audioRef.current?.playCue('seat')
        worldRef.current?.releasePointerLock()
        worldRef.current?.toggleNearestSeat()
      }
      if (event.key.toLowerCase() === 'f') {
        const spec = interactiveZoneSpec(snapshotRef.current.zoneId)
        if (spec) {
          worldRef.current?.releasePointerLock()
          setZoneStoryZone(current => current === spec.zoneId ? '' : spec.zoneId)
        }
      }
      if (['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'].includes(event.code)) {
        const action = ({
          Digit1: 'wave',
          Digit2: 'cheer',
          Digit3: 'dance',
          Digit4: 'point',
          Digit5: 'throw',
          Digit6: 'trick',
        } as const)[event.code as 'Digit1' | 'Digit2' | 'Digit3' | 'Digit4' | 'Digit5' | 'Digit6']
        completeOnboardingStep('social')
        worldRef.current?.triggerEmote(action)
        setEmoteOpen(false)
      }
      if (event.key === 'Escape') {
        setMapOpen(false)
        setChatOpen(false)
        setPhotoMode(false)
        setEmoteOpen(false)
        setPetPanelOpen(false)
        setZoneStoryZone('')
        setSelected(null)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [completeCoachStep, completeOnboardingStep, toggleView])

  function enterWorld() {
    const cleanName = cleanGuestName(draftName)
    if (!cleanName) {
      toast('Please choose a nickname before entering.')
      return
    }
    if (isReservedGuestName(cleanName)) {
      toast.error('That nickname is reserved for official staff. Please choose another guest name.')
      return
    }
    setPlayerName(cleanName)
    completeOnboardingStep('enteredWorld')
    audioRef.current = new WorldAudio(state.quiet)
    const debugWindow = window as typeof window & { __virtualPetWorldAudio?: WorldAudio }
    debugWindow.__virtualPetWorldAudio = audioRef.current
    audioRef.current.playCue('enter', state.custom.species)
    setManualEntered(true)
    setNowTick(Date.now())
    setMessages(current => [...current, systemMessage(`${cleanName} entered the shared meadow.`)])
  }

  function changeWeather(next: WeatherMode) {
    setWeather(next)
    sendWeather(next)
    setMessages(current => [...current.slice(-49), systemMessage(`${playerName} changed the world to ${WEATHER_LABELS[next].toLowerCase()}.`)])
  }

  function cycleWeather() {
    const next = WEATHER_ORDER[(WEATHER_ORDER.indexOf(weather) + 1) % WEATHER_ORDER.length]
    changeWeather(next)
  }

  function openPetPanel() {
    worldRef.current?.releasePointerLock()
    setSelected(null)
    setPetPanelOpen(true)
  }

  function explorePet() {
    if (wellbeing.sleeping) {
      toast(`${state.custom.name} is asleep. Let them rest before exploring.`)
      return
    }
    worldRef.current?.setPetTravelMode('exploring')
    setPetPanelOpen(false)
    toast(`${state.custom.name} is off to explore. You can find or call them anytime.`)
    setMessages(current => [...current.slice(-49), systemMessage(`${state.custom.name} set off to explore on their own.`)])
  }

  function callPet() {
    worldRef.current?.recallPet()
    setPetPanelOpen(false)
    toast(`${state.custom.name} heard you and is running back.`)
    setMessages(current => [...current.slice(-49), systemMessage(`You called ${state.custom.name} back to your side.`)])
  }

  function findPet() {
    const location = worldRef.current?.locatePet()
    if (!location) return
    const zone = WORLD_ZONES.find(candidate => candidate.id === location.zoneId)?.name ?? 'Sunny Meadow'
    setPetPanelOpen(false)
    setMapOpen(true)
    toast(`${state.custom.name} is ${Math.max(1, Math.round(location.distance))} m ${location.direction}, around ${zone}.`)
  }

  function chooseWaypoint(poi: WorldPoi | null) {
    const id = poi?.id ?? null
    setWaypointId(id)
    worldRef.current?.setWaypoint(id)
    if (poi) toast(`Destination set: ${poi.name}. Distance updates in the map.`)
  }

  function openLandmark(poi?: WorldPoi) {
    worldRef.current?.releasePointerLock()
    setMapLandmark(poi?.id)
    setMapOpen(true)
  }

  function closeLandmarkMap() {
    setMapOpen(false)
    setMapLandmark(undefined)
    if (requestedLandmark || requestedMap) setSearchParams({}, { replace: true })
  }

  function markNextTrailStop() {
    if (!trailTarget) return
    chooseWaypoint(trailTarget)
  }

  function walkTrailAgain() {
    const next = restartTrail()
    if (!next) return
    setWaypointId(null)
    worldRef.current?.setWaypoint(null)
    toast('Meadow Trail ready for another walk. Your saved memory is untouched.')
    setMessages(current => [...current.slice(-49), systemMessage('Meadow Trail restarted. Wildflower Rise is the first stop.')])
  }

  function travelToWaypoint(poi: WorldPoi) {
    if (!worldRef.current?.teleportToPoi(poi.id)) return
    mapTravelRef.current = { poiId: poi.id, expiresAt: Date.now() + 1200 }
    chooseWaypoint(null)
    closeLandmarkMap()
    toast(`Arrived at ${poi.name}.`)
  }

  function sendMessage(text = messageText) {
    const clean = text.trim().slice(0, 100)
    if (!clean) return
    const now = Date.now()
    if (now - lastChatSent.current < 800) {
      toast('Give the chat a moment before sending again.')
      return
    }
    lastChatSent.current = now
    const message = createChatMessage(sessionId, playerName, clean, chatTab, snapshot.zoneId)
    setMessages(current => [...current.slice(-49), message])
    worldRef.current?.speak(sessionId, message.text, 7000)
    sendChat(message)
    setMessageText('')
  }

  function lockCompanion(targetId: string, until: number) {
    const now = Date.now()
    setLocks(current => {
      const next = new Map([...current].filter(([, expiry]) => expiry > now))
      next.set(targetId, until)
      return next
    })
  }

  function performInteraction(action: InteractionAction, activity?: CompanionActivity) {
    if (!selected) return null
    if (!canReach) {
      toast('Move closer before interacting.')
      return null
    }
    if (action === 'play' && !wellbeing.canPlay) {
      toast(wellbeing.sleeping ? `${state.custom.name} is asleep. Pet them gently to wake them.` : `${state.custom.name} is too hungry or tired to play. Return Home to feed or rest.`)
      return null
    }
    if (selected.type === 'pet' && !canTouchPet) {
      toast(`${selected.ownerName ?? 'This owner'} has set this companion to “ask for space”.`)
      return null
    }
    if (selectedBusy) {
      toast('That companion is already sharing a moment with someone else.')
      return null
    }
    const duration = action === 'wave' ? 1200 : 2100
    const event: InteractionEvent = {
      id: createUuid(),
      fromId: action === 'play' ? selectedPetId : sessionId,
      fromName: action === 'play' ? state.custom.name : playerName,
      targetId: selected.id,
      targetName: selected.name,
      action,
      ...(activity ? { activity } : {}),
      duration,
      ts: Date.now(),
    }
    lockCompanion(selected.id, event.ts + duration + 250)
    completeOnboardingStep('social')
    audioRef.current?.playCue(activity === 'Sing together' ? 'dance' : action, state.custom.species)
    worldRef.current?.triggerInteraction(event)
    sendInteraction(event)
    if (action === 'pet' && wellbeing.sleeping) {
      update(current => { current.sleeping = false; return current })
      toast(`${state.custom.name} wakes up slowly and leans into the touch.`)
    }
    if (action === 'play' && !activity) {
      update(current => {
        current.energy = Math.max(0, current.energy - 4)
        return current
      })
    }
    if (action === 'play' && !activity && selected.type === 'pet') {
      const memory: Memory = {
        id: createUuid(),
        when: new Date().toISOString(),
        activity: 'Shared play in Sunny Meadow',
        scene: currentZone.name,
        petProfile: structuredClone(state.custom),
        friend: selected.ownerName ?? 'A meadow friend',
        petName: state.custom.name,
        gain: 5,
        diary: false,
        note: '',
      }
      addMemory(memory)
    }
    const phrase = action === 'pet'
      ? `You gently pet ${selected.name}.`
      : action === 'wave'
        ? `You wave to ${selected.name}.`
        : activity === 'Sing together'
          ? `${state.custom.name} and ${selected.name} start singing together.`
          : `${state.custom.name} and ${selected.name} play together.`
    setMessages(current => [...current.slice(-49), systemMessage(phrase)])
    toast(phrase)
    return event
  }

  function offerCompanionTreat() {
    update(current => {
      if (current.welcomed[selectedFriend]) return current
      current.welcomed[selectedFriend] = true
      current.bonds[selectedFriend] = Math.min(100, (current.bonds[selectedFriend] ?? 0) + 5)
      return current
    })
  }

  function finishCompanionVisit(event: InteractionEvent, activity: CompanionActivity) {
    update(current => {
      if (current.memories.some(memory => memory.id === event.id)) return current
      const before = current.bonds[selectedFriend] ?? 0
      const after = Math.min(100, before + 10)
      current.bonds[selectedFriend] = after
      current.energy = Math.max(0, current.energy - 4)
      current.memories.push({
        id: event.id,
        when: new Date().toISOString(),
        activity,
        friend: selectedFriend,
        petName: current.custom.name,
        gain: after - before,
        diary: false,
        note: '',
      })
      return current
    })
  }

  function performEmote(action: EmoteAction) {
    completeOnboardingStep('social')
    const cue = action === 'throw' ? 'throw' : action === 'trick' ? 'trick' : action === 'wave' ? 'wave' : action === 'point' ? 'point' : action === 'cheer' ? 'cheer' : 'dance'
    audioRef.current?.playCue(cue, state.custom.species)
    worldRef.current?.triggerEmote(action)
    const phrase = action === 'dance'
      ? `You and ${state.custom.name} dance together.`
      : action === 'cheer'
        ? `You cheer with ${state.custom.name}.`
        : action === 'trick'
          ? `${state.custom.name} shows off a little trick.`
          : action === 'throw'
            ? 'You wind up a playful toss.'
          : action === 'point'
            ? `You point out something in the meadow.`
            : `You wave to the meadow.`
    setMessages(current => [...current.slice(-49), systemMessage(phrase)])
    toast(phrase)
    setSelected(null)
    setEmoteOpen(false)
  }

  function blockPlayer(name: string) {
    if (!name || name === playerName) return
    setBlockedNames(addBlockedPlayer(name))
    setMessages(current => [...current.slice(-49), systemMessage(`${name} is now hidden on this device.`)])
    if (selected?.ownerName === name || selected?.name === name) setSelected(null)
  }

  async function reportPlayer(name: string, targetSessionId?: string) {
    if (!name || name === playerName) return
    const localReport = addSafetyHistory({
      id: createUuid(),
      serverReportId: null,
      targetName: name,
      zoneId: snapshot.zoneId,
      reason: 'Player report from in-world selection',
      status: 'local',
    })
    if (!user || !csrfToken) {
      setMessages(current => [...current.slice(-49), systemMessage(`A local report record was created for ${name}. Sign in to submit an account-backed report for review.`)])
      toast('Report saved locally. Sign in to submit it for review.')
      return
    }
    try {
      const result = await submitPlayerReport({ targetName: name, targetSessionId, zoneId: snapshot.zoneId, reason: localReport.reason }, csrfToken)
      updateSafetyHistory(localReport.id, { serverReportId: result.reportId, status: 'submitted' })
      setMessages(current => [...current.slice(-49), systemMessage(`A report about ${name} was submitted for review. Track its status in Settings.`)])
      toast('Report submitted for review.')
    } catch {
      updateSafetyHistory(localReport.id, { status: 'failed' })
      setMessages(current => [...current.slice(-49), systemMessage(`A local report record was created for ${name}; the server report could not be submitted.`)])
      toast.error('Report saved locally, but the server report failed.')
    }
  }

  function startFetchChallenge() {
    if (snapshot.zoneId !== 'play') {
      toast('Walk to the Play Garden to start the fetch challenge.')
      return
    }
    if (!wellbeing.canFetch) {
      toast(wellbeing.sleeping ? `${state.custom.name} is resting. Wake them gently first.` : `${state.custom.name} is too hungry or tired to fetch. Return Home to feed or rest.`)
      return
    }
    const next: WorldActivity = {
      id: 'fetch',
      active: true,
      score: 0,
      endsAt: Date.now() + 45_000,
      startedBy: playerName,
    }
    setActivity(next)
    setNowTick(Date.now())
    sendActivity(next)
    setMessages(current => [...current.slice(-49), systemMessage(`${playerName} started a 45-second fetch challenge.`)])
  }

  function throwSharedBall() {
    if (!activity.active) return
    if (!wellbeing.canFetch) {
      toast('Your companion needs food or rest before fetching again.')
      return
    }
    audioRef.current?.playCue('throw', state.custom.species)
    worldRef.current?.throwBall()
    update(current => {
      current.energy = Math.max(0, current.energy - 1)
      return current
    })
    const next = { ...activity, score: activity.score + 1 }
    setActivity(next)
    sendActivity(next)
  }

  function resetWorldDemo() {
    setSelected(null)
    setWaypointId(null)
    setActivity(INITIAL_ACTIVITY)
    setWeather('day')
    worldRef.current?.setWaypoint(null)
    worldRef.current?.teleportToPoi('map-board')
    worldRef.current?.recallPet()
    sendWeather('day')
    setMessages(current => [...current.slice(-49), systemMessage('Demo world reset. Companions returned to the plaza.')])
    toast('World reset to the plaza.')
  }

  const activeZoneSpec = interactiveZoneSpec(snapshot.zoneId)
  const zoneStoryOpen = !!activeZoneSpec && zoneStoryZone === activeZoneSpec.zoneId
  const effectiveSpotId = activeZoneSpec
    ? (activeZoneSpec.spots.some(spot => spot.id === zoneStorySpotId) ? zoneStorySpotId : activeZoneSpec.spots[0].id)
    : ''
  const effectiveNodeId = activeZoneSpec
    ? (zoneStoryNodeId && activeZoneSpec.nodes[zoneStoryNodeId]
        ? zoneStoryNodeId
        : (activeZoneSpec.spots.find(spot => spot.id === effectiveSpotId) ?? activeZoneSpec.spots[0]).entryNode)
    : ''

  function toggleZoneProp(zoneId: InteractiveZoneId, open?: boolean) {
    worldRef.current?.releasePointerLock()
    const next = worldRef.current?.setZonePropOpen(zoneId, open) ?? !zonePropsOpen[zoneId]
    setZonePropsOpen(current => ({ ...current, [zoneId]: next }))
  }

  function triggerZoneBurst(zoneId: InteractiveZoneId) {
    worldRef.current?.releasePointerLock()
    audioRef.current?.playCue('throw', state.custom.species)
    worldRef.current?.triggerZoneBurst(zoneId)
  }

  function runStoryEffects(zoneId: InteractiveZoneId, effects?: ZoneStoryEffect[]) {
    if (!effects?.length) return
    for (const effect of effects) {
      if (effect.kind === 'toggle-prop') toggleZoneProp(zoneId, effect.open)
      else if (effect.kind === 'burst') triggerZoneBurst(zoneId)
      else if (effect.kind === 'weather') changeWeather(effect.weather)
      else if (effect.kind === 'emote') worldRef.current?.triggerEmote(effect.action)
    }
  }

  function selectStorySpot(spec: ZoneInteractionSpec, nextSpotId: string) {
    const spot = spec.spots.find(candidate => candidate.id === nextSpotId)
    if (!spot) return
    setZoneStorySpotId(spot.id)
    setZoneStoryNodeId(spot.entryNode)
    worldRef.current?.speak(selectedPetId, spot.speech, 4200)
    const entry = spec.nodes[spot.entryNode]
    if (entry?.petAction) worldRef.current?.triggerEmote(entry.petAction)
  }

  function chooseStoryBranch(choice: ZoneStoryChoice) {
    if (!activeZoneSpec) return
    runStoryEffects(activeZoneSpec.zoneId, choice.effects)
    setZoneStoryNodeId(choice.next)
  }

  function advanceStoryNode(nextId: string) {
    if (!activeZoneSpec) return
    setZoneStoryNodeId(nextId)
    const node = activeZoneSpec.nodes[nextId]
    if (node?.petAction) worldRef.current?.triggerEmote(node.petAction)
  }

  function savePhoto() {
    const data = worldRef.current?.capture4k() ?? worldRef.current?.capture()
    if (!data) return
    const link = document.createElement('a')
    link.href = data
    link.download = `virtual-pet-4k-${Date.now()}.png`
    link.click()
    toast('4K snapshot saved to your downloads.')
  }

  if (!entered) {
    return (
      <EntryScreen
        custom={state.custom}
        name={draftName}
        wellbeing={wellbeing}
        discoveredCount={discovered.length}
        nextZoneName={nextZone?.name}
        onName={setDraftName}
        onEnter={enterWorld}
        onHome={() => nav('/')}
      />
    )
  }

  return (
    <div className="world-shell relative h-dvh min-h-dvh overflow-hidden bg-[#bcd3c3] text-[#173b34] md:min-h-[min(620px,100dvh)]" data-transport={transport} data-color-safe={state.colorSafe ? 'true' : undefined}>
      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid="world-transport">World connection: {transport}</span>
      <WorldCanvas
        ref={worldRef}
        sharedDoodles={sharedDoodles}
        sessionId={sessionId}
        playerName={playerName}
        playerColor={playerColor(playerName)}
        petCustom={state.custom}
        petWellbeing={wellbeing}
        reduced={state.motion || state.quiet || systemReducedMotion}
        renderQuality={state.renderQuality}
        viewMode={viewMode}
        initialPlayerPosition={restoredSession?.player ?? snapshot.player}
        initialPetPosition={restoredSession?.pet ?? snapshot.pet}
        initialZoneId={restoredSession?.zoneId ?? snapshot.zoneId}
        remotePeers={visiblePeers}
        blockedNames={blockedNames}
        weather={weather}
        selectedId={selected?.id ?? null}
        onSnapshot={setSnapshot}
        onSelect={entity => {
          if (entity) setPetPanelOpen(false)
          setSelected(entity)
          if (entity) worldRef.current?.releasePointerLock()
        }}
        onZoneChange={() => { /* The snapshot already carries the live zone. */ }}
      />
      {(snapshot.nearbySeat || snapshot.seatedSeat) && !photoMode && (
        <div className="absolute bottom-[172px] left-1/2 z-30 -translate-x-1/2 md:bottom-[76px]">
          <button type="button" className="ui-gradient-cta flex items-center gap-2 rounded-full border border-white/65 px-4 py-2.5 text-[11px] font-semibold transition hover:brightness-105"
            onClick={() => { audioRef.current?.playCue('seat'); worldRef.current?.releasePointerLock(); worldRef.current?.toggleNearestSeat() }}>
            {snapshot.seatedSeat ? 'Stand up' : `Sit on ${snapshot.nearbySeat?.label.toLowerCase() ?? 'seat'}`}
            <kbd className="rounded-md border border-white/35 bg-white/20 px-1.5 py-0.5 text-[9px] text-white">E</kbd>
          </button>
        </div>
      )}
      <span className="sr-only" data-testid="world-view-mode">{viewMode}</span>
      {snapshot.fps === 0 && (
        <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-[radial-gradient(circle_at_50%_45%,rgba(255,250,239,.45),rgba(24,62,53,.24))]">
          <div className="rounded-2xl border border-white/35 bg-[#fbf7ed]/82 px-5 py-4 text-center shadow-xl backdrop-blur-xl">
            <span className="mx-auto block h-2 w-2 animate-pulse rounded-full bg-[#507d66]" />
            <p className="font-display mt-2 text-[18px] italic text-[#24483f]">Opening Sunny Meadow…</p>
            <p className="mt-1 text-[9px] uppercase tracking-[0.18em] text-[#6f7f76]">Placing residents and nearby players</p>
          </div>
        </div>
      )}
      {viewMode === 'first' && !photoMode && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2">
          <span className="block h-5 w-5 rounded-full border border-white/60 shadow-[0_0_12px_rgba(20,53,44,.4)]" />
          <span className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow" />
        </div>
      )}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,transparent_30%,rgba(18,47,40,.18)_100%)]" />

      {!photoMode && (
        <>
          <header className="world-header pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-2 p-4 md:gap-3">
            {/* Top-Left Anchor: Brand + Live Zone */}
            <div className="ui-hud-panel pointer-events-auto flex min-w-0 items-center gap-2.5 rounded-full p-1.5 pr-4">
              <button className="ui-gradient-cta grid h-10 w-10 shrink-0 place-items-center rounded-full transition hover:brightness-105" onClick={() => nav('/')} title="Return to Home" aria-label="Return to Home">
                <ArrowLeft size={17} />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="font-display truncate text-[16px] leading-none text-foreground md:text-[17px]">Sunny Meadow</h1>
                  <span className="ui-accent-pill flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[8.5px] font-semibold uppercase tracking-[0.14em]" title={transportLabel}>
                    <span className={`h-1.5 w-1.5 rounded-full ${transport === 'websocket' ? 'animate-pulse bg-[#14b8a6]' : transport === 'broadcast' ? 'bg-primary' : transport === 'auth-required' ? 'bg-[#f59e0b]' : 'animate-pulse bg-[#94a3b8]'}`} /> {transport === 'websocket' ? 'server' : transport === 'reconnecting' ? 'syncing' : transport === 'broadcast' ? 'local' : transport === 'auth-required' ? 'sign in' : 'linking'}
                  </span>
                </div>
                <p className="mt-1 flex items-center gap-1.5 truncate text-[10px] font-medium text-muted-foreground">
                  <Crosshair size={10} className="ui-accent-text shrink-0" />
                  <span className="truncate font-semibold text-foreground/85">{currentZone.name}</span>
                  <span>·</span>
                  <span className="truncate">{WEATHER_LABELS[weather]}</span>
                </p>
              </div>
            </div>

            {/* Top-Center Anchor (Desktop): Companion Vitals Capsule */}
            <div className="ui-hud-panel pointer-events-none hidden items-center gap-2.5 rounded-full px-4 py-2.5 text-[10px] text-foreground/85 xl:flex">
              <span className="flex items-center gap-1.5 font-semibold"><Heart size={12} className="ui-accent-2-text" /> {wellbeing.mood === 'sleepy' ? 'Sleepy' : wellbeing.mood === 'excited' ? 'Excited' : 'Happy'}</span>
              <span className="h-3 w-px bg-border" />
              <span>Fullness <strong>{wellbeing.fullness}%</strong></span>
              <span className="h-3 w-px bg-border" />
              <span>Energy <strong>{wellbeing.energy}%</strong></span>
              <span className="h-3 w-px bg-border" />
              <span className={`flex items-center gap-1 ${snapshot.petMode === 'exploring' ? 'ui-accent-2-text font-semibold' : ''}`} data-testid="world-pet-mode"><PawPrint size={12} className="ui-accent-text" /> {PET_TRAVEL_LABELS[snapshot.petMode]}</span>
              <span className="h-3 w-px bg-border" />
              <span className="ui-accent-text flex items-center gap-1 font-semibold"><Compass size={12} /> {discovered.length}/{WORLD_ZONES.length} notes</span>
            </div>

            {/* Top-Right Anchor: Unified Control Capsule */}
            <div className="pointer-events-auto flex items-center gap-2">
              {transport === 'auth-required' && <button type="button" onClick={() => nav('/settings')} className="ui-hud-panel ui-accent-2-text rounded-full px-3 py-2 text-[10px] font-semibold" data-testid="world-sign-in">Sign in to join</button>}
              <button type="button" className="world-icon-button shrink-0 !rounded-xl ui-accent-text" aria-label="Draw an animal at this landmark" title="Draw an animal at this landmark"
                onClick={() => openLandmark(WORLD_POIS.find(poi => poi.zoneId === currentZone.id))}>
                <PencilLine aria-hidden="true" size={18} />
              </button>
              <div className="ui-hud-panel hidden items-center gap-1 rounded-full p-1.5 md:flex">
                <div className="hidden items-center gap-1.5 rounded-full bg-white/60 px-2.5 py-1.5 text-[10px] font-semibold text-foreground/85 lg:flex" title={transportLabel}>
                  <Users size={12} className="ui-accent-text" /> <span>{onlineCount} online</span>
                  <span className="text-muted-foreground/60">·</span>
                  <span>{Math.round(snapshot.fps)} fps</span>
                </div>
                <button className="grid h-9 w-9 place-items-center rounded-full text-foreground/80 transition hover:bg-white/85 hover:text-primary active:scale-95" onClick={cycleWeather} title={`Weather: ${WEATHER_LABELS[weather]}. Click to change.`}>
                  <WeatherIcon size={16} />
                </button>
                <button className={`grid h-9 w-9 place-items-center rounded-full transition active:scale-95 ${viewMode === 'first' ? 'ui-gradient-cta' : 'text-foreground/80 hover:bg-white/85 hover:text-primary'}`} onClick={toggleView} title={viewMode === 'first' ? 'First-person view. Press V for third-person.' : 'Third-person view. Press V for first-person.'} aria-label="Toggle camera view">
                  <Eye size={16} />
                </button>
                <button className="grid h-9 w-9 place-items-center rounded-full text-foreground/80 transition hover:bg-white/85 hover:text-primary active:scale-95" onClick={() => update(current => { current.quiet = !current.quiet; return current })} title={state.quiet ? 'Turn on meadow ambience' : 'Mute meadow ambience'} aria-label={state.quiet ? 'Turn on meadow ambience' : 'Mute meadow ambience'}>
                  {state.quiet ? <VolumeX size={16} /> : <Volume2 size={16} />}
                </button>
                <button
                  className="grid h-9 w-9 place-items-center rounded-full text-foreground/80 transition hover:bg-white/85 hover:text-primary active:scale-95"
                  onClick={() => {
                    const currentId = state.uiTheme || 'mochi-clay'
                    const idx = UI_THEMES.findIndex(theme => theme.id === currentId)
                    const next = UI_THEMES[(idx + 1) % UI_THEMES.length]
                    update(current => { current.uiTheme = next.id; return current })
                    toast(`Switched UI skin to ${next.label}.`)
                  }}
                  title={`Switch UI skin (${(UI_THEMES.find(theme => theme.id === (state.uiTheme || 'mochi-clay')) ?? UI_THEMES[1]).label})`}
                  aria-label="Switch UI skin"
                  data-testid="world-theme-button"
                >
                  <Palette size={16} />
                </button>
                <span className="mx-0.5 h-4 w-px bg-border/80" />
                <button className={`grid h-9 w-9 place-items-center rounded-full transition active:scale-95 ${emoteOpen ? 'ui-gradient-cta' : 'text-foreground/80 hover:bg-white/85 hover:text-primary'}`} onClick={() => { worldRef.current?.releasePointerLock(); setEmoteOpen(open => !open) }} title="Pet and player actions" aria-label="Open actions">
                  <Music2 size={16} />
                </button>
                <button className={`grid h-9 w-9 place-items-center rounded-full transition active:scale-95 ${petPanelOpen || snapshot.petMode === 'exploring' ? 'ui-gradient-cta' : 'text-foreground/80 hover:bg-white/85 hover:text-primary'}`} onClick={openPetPanel} title="Pet adventure controls (P)" aria-label="Pet adventure controls" data-testid="world-pet-button">
                  <PawPrint size={16} />
                </button>
                <button className="grid h-9 w-9 place-items-center rounded-full text-foreground/80 transition hover:bg-white/85 hover:text-primary active:scale-95" onClick={() => { worldRef.current?.releasePointerLock(); setMapOpen(true) }} title="Open map (M)">
                  <MapIcon size={16} />
                </button>
                <button className={`grid h-9 w-9 place-items-center rounded-full transition active:scale-95 ${chatOpen ? 'ui-gradient-cta' : 'text-foreground/80 hover:bg-white/85 hover:text-primary'}`} onClick={() => { worldRef.current?.releasePointerLock(); setChatOpen(open => !open) }} title="Chat (C)">
                  <MessageCircle size={16} />
                </button>
                <button className="grid h-9 w-9 place-items-center rounded-full text-foreground/80 transition hover:bg-white/85 hover:text-primary active:scale-95" onClick={() => { worldRef.current?.releasePointerLock(); setPhotoMode(true) }} title="Photo mode">
                  <Camera size={16} />
                </button>
                <button className="grid h-9 w-9 place-items-center rounded-full text-foreground/80 transition hover:bg-white/85 hover:text-primary active:scale-95" onClick={() => { worldRef.current?.releasePointerLock(); setHelpOpen(open => !open) }} title="Help">
                  <HelpCircle size={16} />
                </button>
                <button className="hidden h-9 w-9 place-items-center rounded-full text-foreground/80 transition hover:bg-white/85 hover:text-primary active:scale-95 sm:grid" onClick={() => { worldRef.current?.releasePointerLock(); setDebugOpen(open => !open) }} title="Debug tools">
                  <Settings2 size={16} />
                </button>
              </div>
              <button className={`world-icon-button md:hidden ${mobileToolsOpen ? 'ui-gradient-cta !text-white' : ''}`} onClick={() => { worldRef.current?.releasePointerLock(); setMobileToolsOpen(open => !open) }} aria-label="Open world tools" aria-expanded={mobileToolsOpen} data-testid="world-mobile-tools-button">
                <Ellipsis size={18} />
              </button>
            </div>
          </header>

          {coach.activeStep && !coach.skipped && !zoneStoryOpen && (
            <WorldCoach
              step={coach.activeStep}
              completedCount={coach.completed.length}
              onDismiss={() => coach.complete(coach.activeStep!.id)}
              onSkip={coach.skip}
            />
          )}

          {mobileToolsOpen && (
            <>
              <button type="button" aria-label="Close world tools" className="absolute inset-0 z-30 bg-[#102e27]/35 backdrop-blur-[2px] md:hidden" onClick={() => setMobileToolsOpen(false)} />
              <aside className="world-mobile-tools absolute z-40 rounded-[24px] border border-white/50 bg-[#fbf7ed]/96 p-3 shadow-[0_24px_70px_-20px_rgba(12,35,29,.8)] backdrop-blur-xl md:hidden" data-testid="world-mobile-tools">
                <div className="mb-2 flex items-center justify-between px-1">
                  <div>
                    <p className="text-[8px] font-semibold uppercase tracking-[0.2em] text-[#74847b]">Sunny Meadow</p>
                    <h2 className="font-display text-[19px] italic text-[#24483f]">World tools</h2>
                  </div>
                  <button type="button" className="grid h-9 w-9 place-items-center rounded-full bg-[#e8e3d7] text-[#486156]" onClick={() => setMobileToolsOpen(false)} aria-label="Close world tools"><X size={15} /></button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" className="flex min-h-12 items-center gap-2 rounded-2xl border border-[#d8d0c2] bg-white/70 px-3 text-left text-[11px] font-semibold text-[#3f5a50] active:scale-[0.98]" data-testid="world-tool-pet" onClick={() => { openPetPanel(); setMobileToolsOpen(false) }}>
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#f0e1c5] text-[#8c6132]"><PawPrint size={17} /></span>
                    <span className="truncate">Pet · {PET_TRAVEL_LABELS[snapshot.petMode]}</span>
                  </button>
                  {[
                    { key: 'weather', label: WEATHER_LABELS[weather], icon: <WeatherIcon size={17} />, action: cycleWeather },
                    { key: 'view', label: viewMode === 'first' ? 'Third person' : 'First person', icon: <Eye size={17} />, action: toggleView },
                    { key: 'sound', label: state.quiet ? 'Sound on' : 'Sound off', icon: state.quiet ? <Volume2 size={17} /> : <VolumeX size={17} />, action: () => update(current => { current.quiet = !current.quiet; return current }) },
                    { key: 'actions', label: 'Actions', icon: <Music2 size={17} />, action: () => setEmoteOpen(true) },
                    { key: 'photo', label: 'Photo mode', icon: <Camera size={17} />, action: () => setPhotoMode(true) },
                    { key: 'help', label: 'Help', icon: <HelpCircle size={17} />, action: () => setHelpOpen(true) },
                  ].map(item => (
                    <button key={item.key} type="button" className="flex min-h-12 items-center gap-2 rounded-2xl border border-[#d8d0c2] bg-white/70 px-3 text-left text-[11px] font-semibold text-[#3f5a50] active:scale-[0.98]" data-testid={`world-tool-${item.key}`} onClick={() => { item.action(); setMobileToolsOpen(false) }}>
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#e7ecdf] text-[#31574b]">{item.icon}</span>
                      <span className="truncate">{item.label}</span>
                    </button>
                  ))}
                </div>
              </aside>
            </>
          )}

          {/* Compact mobile/tablet vitals bar when top-center capsule is hidden */}
          <div className="pointer-events-none absolute left-1/2 top-[84px] z-20 w-max max-w-[calc(100%-24px)] -translate-x-1/2 xl:hidden">
            <div className="ui-hud-panel flex items-center gap-2.5 rounded-full px-3.5 py-1.5 text-[10px] text-foreground/85">
              <span className="flex items-center gap-1 font-semibold"><Heart size={11} className="ui-accent-2-text" /> {wellbeing.mood === 'sleepy' ? 'Sleepy' : wellbeing.mood === 'excited' ? 'Excited' : 'Happy'}</span>
              <span className="h-3 w-px bg-border" />
              <span>Fullness <strong>{wellbeing.fullness}%</strong></span>
              <span className="h-3 w-px bg-border" />
              <span>Energy <strong>{wellbeing.energy}%</strong></span>
              <span className="hidden h-3 w-px bg-border sm:block" />
              <span className={`hidden items-center gap-1 sm:flex ${snapshot.petMode === 'exploring' ? 'ui-accent-2-text font-semibold' : ''}`}>{PET_TRAVEL_LABELS[snapshot.petMode]}</span>
            </div>
          </div>

          <MeadowTrailCard
            trail={trail}
            onMarkNextStop={markNextTrailStop}
            onReadMemory={() => nav('/memories')}
            onRestart={walkTrailAgain}
          />

          <div className="pointer-events-none absolute bottom-6 left-6 z-20 hidden w-[288px] flex-col items-start gap-2.5 md:flex">
            <WorldMiniMap snapshot={snapshot} blockedNames={blockedNames} discoveredZoneIds={discoveredIds} onClick={() => openLandmark()} />
            <div className="ui-hud-panel w-full rounded-2xl px-3.5 py-2 text-[9.5px] text-muted-foreground">
              <span className="font-semibold text-foreground">WASD</span> walk · <span className="font-semibold text-foreground">Shift</span> run · <span className="font-semibold text-foreground">Space</span> jump · <span className="font-semibold text-foreground">V</span> view · <span className="font-semibold text-foreground">P</span> pet
            </div>
          </div>

          <div className="pointer-events-none absolute bottom-6 left-1/2 z-20 hidden -translate-x-1/2 md:block">
            <div className="ui-hud-panel pointer-events-auto flex items-center gap-1.5 !rounded-[20px] p-2">
              <button className={`world-bottom-button ${snapshot.petMode === 'exploring' ? 'ui-gradient-cta' : ''}`} onClick={openPetPanel} data-testid="world-bottom-pet"><PawPrint size={15} /> {PET_TRAVEL_LABELS[snapshot.petMode]}</button>
              <button className="world-bottom-button" onClick={() => { worldRef.current?.releasePointerLock(); setNearbyOpen(open => !open) }} data-testid="world-nearby-button"><Users size={15} /> Nearby <span className="ui-accent-pill rounded-full px-1.5 py-0.5 text-[9px]">{nearbyEntities.length}</span></button>
              <button className="world-icon-button !rounded-xl ui-accent-text" aria-label="Chat" title="Chat" onClick={() => { worldRef.current?.releasePointerLock(); setChatOpen(open => !open) }}><MessageCircle aria-hidden="true" size={17} /></button>
              <button className="world-icon-button !rounded-xl ui-accent-text" aria-label="Map" title="Map" onClick={() => { worldRef.current?.releasePointerLock(); setMapOpen(true) }}><MapIcon aria-hidden="true" size={17} /></button>
            </div>
          </div>

          <div className="absolute bottom-5 right-5 z-20 hidden items-end gap-3 md:flex">
            {activity.active ? (
              <ActivityPanel activity={activity} countdown={activityCountdown} onThrow={throwSharedBall} />
            ) : snapshot.zoneId === 'play' ? (
              <button className="pointer-events-auto rounded-[20px] border border-white/50 bg-[#fbf7ed]/92 p-3 text-left shadow-xl backdrop-blur" onClick={startFetchChallenge}>
                <span className="flex items-center gap-2 text-[12px] font-semibold"><CircleDot size={15} /> Start fetch challenge</span>
                <span className="mt-1 block text-[10px] text-[#6c796f]">45 seconds · shared score · click to play</span>
              </button>
            ) : null}
          </div>

          <ZoneInteractionHud
            zoneId={snapshot.zoneId}
            petName={state.custom.name}
            weather={weather}
            propOpen={activeZoneSpec ? zonePropsOpen[activeZoneSpec.zoneId] : false}
            storyOpen={zoneStoryOpen}
            spotId={effectiveSpotId}
            nodeId={effectiveNodeId}
            hideQuickJump={
              snapshot.zoneId === 'play' || activity.active || mapOpen || chatOpen || nearbyOpen ||
              helpOpen || debugOpen || petPanelOpen || !!selected
            }
            onToggleProp={zoneId => toggleZoneProp(zoneId)}
            onBurst={triggerZoneBurst}
            onWeather={changeWeather}
            onToggleStory={open => {
              worldRef.current?.releasePointerLock()
              if (!activeZoneSpec) return
              setZoneStoryZone(current => {
                const nextOpen = open ?? current !== activeZoneSpec.zoneId
                return nextOpen ? activeZoneSpec.zoneId : ''
              })
            }}
            onSelectSpot={selectStorySpot}
            onChoose={chooseStoryBranch}
            onAdvance={advanceStoryNode}
            onJumpScene={poiId => {
              worldRef.current?.releasePointerLock()
              worldRef.current?.teleportToPoi(poiId)
            }}
          />

          {petPanelOpen && (
            <PetAdventurePanel
              petName={state.custom.name}
              mode={snapshot.petMode}
              distance={snapshot.petDistance}
              zoneName={WORLD_ZONES.find(zone => zone.id === localPetEntity?.zoneId)?.name ?? currentZone.name}
              canExplore={!wellbeing.sleeping}
              onExplore={explorePet}
              onReturn={callPet}
              onFind={findPet}
              onClose={() => setPetPanelOpen(false)}
            />
          )}

          {selected && (
            <SelectionPanel
              key={`${selected.id}:${snapshot.zoneId === 'play' ? 'garden' : 'meadow'}`}
              selected={selected}
              ownPet={selectedIsOwnPet}
              ownPlayer={selectedIsOwnPlayer}
              canReach={canReach}
              canTouchPet={canTouchPet}
              busy={selectedBusy}
              canPlay={wellbeing.canPlay}
              inPlayGarden={snapshot.zoneId === 'play'}
              welcomed={state.welcomed[selectedFriend] ?? false}
              friendship={state.bonds[selectedFriend] ?? 0}
              rejectedInteraction={rejectedInteraction}
              wellbeing={wellbeing}
              onClose={() => setSelected(null)}
              onAction={performInteraction}
              onOfferTreat={offerCompanionTreat}
              onFinishVisit={finishCompanionVisit}
              onSaveDiary={saveDiary}
              onViewMemories={() => nav('/memories')}
              onRecall={() => { worldRef.current?.recallPet(); toast(`${state.custom.name} is running back to your side.`) }}
              onBlock={() => blockPlayer(selected.ownerName ?? selected.name)}
              onReport={() => reportPlayer(selected.ownerName ?? selected.name, selected.type === 'pet' ? selected.ownerId : selected.id)}
            />
          )}

          {nearbyOpen && (
            <NearbyPanel
              entities={nearbyEntities}
              onSelect={id => { worldRef.current?.selectEntity(id); setNearbyOpen(false) }}
              onClose={() => setNearbyOpen(false)}
            />
          )}

          {emoteOpen && (
            <EmotePanel
              petName={state.custom.name}
              onAction={performEmote}
              onClose={() => setEmoteOpen(false)}
            />
          )}

          {chatOpen && (
            <ChatPanel
              messages={visibleMessages}
              tab={chatTab}
              zone={currentZone.name}
              value={messageText}
              endRef={chatEndRef}
              onTab={setChatTab}
              onValue={setMessageText}
              onSend={() => sendMessage()}
              onQuick={phrase => sendMessage(phrase)}
              onBlock={blockPlayer}
              onClose={() => setChatOpen(false)}
            />
          )}

          <div className="world-bottom-controls world-left-controls absolute left-4 z-30 grid grid-cols-3 gap-1.5 md:hidden" aria-label="Movement controls" data-testid="world-mobile-movement">
            <span />
            <MobileControl label="Forward" code="KeyW"><ChevronDown size={18} className="rotate-180" /></MobileControl>
            <MobileControl label="Jump" code="Space" accent><ArrowUp size={18} /></MobileControl>
            <MobileControl label="Left" code="KeyA"><ChevronDown size={18} className="rotate-90" /></MobileControl>
            <MobileControl label="Back" code="KeyS"><ChevronDown size={18} /></MobileControl>
            <MobileControl label="Right" code="KeyD"><ChevronDown size={18} className="-rotate-90" /></MobileControl>
          </div>

          <div className="world-bottom-controls world-right-controls absolute right-4 z-30 flex items-center gap-2 md:hidden" data-testid="world-mobile-utilities">
            <button className="world-icon-button !size-11 !rounded-xl" onClick={() => setNearbyOpen(open => !open)} aria-label="Nearby companions" data-testid="world-mobile-nearby"><Users size={18} /></button>
            <button className="world-icon-button !size-11 !rounded-xl" onClick={() => setMapOpen(true)} aria-label="Open map"><MapIcon size={18} /></button>
            <button className="ui-gradient-cta grid size-11 place-items-center rounded-xl" onClick={() => setChatOpen(open => !open)} aria-label="Open chat"><MessageCircle size={18} /></button>
          </div>

          {activity.active && (
            <div className="world-activity-pill absolute right-4 z-20 md:hidden">
              <ActivityPill activity={activity} countdown={activityCountdown} onThrow={throwSharedBall} />
            </div>
          )}

          {helpOpen && (
            <HelpPanel
              allowPetting={allowPetting}
              onAllowPetting={setAllowPetting}
              coachComplete={coach.completed.length === WORLD_COACH_STEPS.length}
              coachSkipped={coach.skipped}
              onRestartCoach={() => { coach.restart(); setHelpOpen(false) }}
              onHome={() => nav('/')}
              onOpenSecondWindow={() => window.open(window.location.href, '_blank', 'noopener,noreferrer')}
              onClose={() => setHelpOpen(false)}
            />
          )}

          {debugOpen && (
            <DebugPanel
              snapshot={snapshot}
              peers={remotePeers.length}
              weather={weather}
              onWeather={changeWeather}
              onTravel={poiId => { worldRef.current?.teleportToPoi(poiId); setDebugOpen(false) }}
              onRecall={() => worldRef.current?.recallPet()}
              onReset={resetWorldDemo}
              onClose={() => setDebugOpen(false)}
            />
          )}
        </>
      )}

      {photoMode && (
        <>
          <div className="absolute inset-0 z-20 border-[10px] border-white/20" />
          <div className="absolute right-5 top-5 z-30 flex gap-2">
            <button className="rounded-full bg-[#173d34]/90 px-4 py-2.5 text-[11px] font-semibold text-white shadow-xl backdrop-blur" onClick={savePhoto}><Camera size={14} className="mr-2 inline" /> Save 4K snapshot</button>
            <button className="grid h-10 w-10 place-items-center rounded-full bg-white/85 text-[#24483f] shadow-xl backdrop-blur" onClick={() => setPhotoMode(false)} aria-label="Exit photo mode"><X size={17} /></button>
          </div>
          <div className="absolute bottom-6 left-1/2 z-30 -translate-x-1/2 rounded-full bg-[#173d34]/78 px-4 py-2 text-center text-[10px] text-white/80 backdrop-blur">
            Drag to frame the moment · press Esc to exit
          </div>
        </>
      )}

      {mapOpen && (
        <WorldMap
          worldRef={worldRef}
          initialLandmarkId={mapLandmark}
          onDrawingSaved={() => setDoodleRefresh(value => value + 1)}
          snapshot={snapshot}
          weather={weather}
          onlineCount={onlineCount}
          activity={activity}
          waypointId={waypointId}
          blockedNames={blockedNames}
          discoveredZoneIds={discoveredIds}
          onClose={closeLandmarkMap}
          onWaypoint={chooseWaypoint}
          onTravel={travelToWaypoint}
        />
      )}
    </div>
  )
}

function EntryScreen({
  custom,
  name,
  wellbeing,
  discoveredCount,
  nextZoneName,
  onName,
  onEnter,
  onHome,
}: {
  custom: PetCustom
  name: string
  wellbeing: PetWellbeing
  discoveredCount: number
  nextZoneName?: string
  onName: (name: string) => void
  onEnter: () => void
  onHome: () => void
}) {
  return (
    <div className="relative min-h-dvh overflow-hidden text-foreground" style={{ background: 'var(--ui-bg)' }}>
      <div className="relative mx-auto grid min-h-dvh max-w-[1280px] items-center gap-10 px-6 py-12 lg:grid-cols-[1.05fr_.95fr] lg:px-12">
        <div className="max-w-[560px]">
          <button className="neu-btn-ghost mb-8 flex h-9 w-fit items-center gap-2 px-4 text-[11px]" onClick={onHome}>
            <ArrowLeft size={14} /> Back to your quiet room
          </button>
          <span className="ui-accent-text neu-inset inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.18em]">
            <Globe2 size={13} /> Today&apos;s shared chapter
          </span>
          <h1 className="font-display mt-6 text-[50px] leading-[0.98] tracking-[-0.04em] text-foreground md:text-[68px]">Virtual Pet<br /><span className="ui-accent-text">Sunny Meadow.</span></h1>
          <p className="mt-5 max-w-[480px] text-[14px] leading-relaxed text-muted-foreground">
            This is where care becomes an adventure. Explore in first person with the same companion from Home, fill blank field notes, and turn one shared moment into a memory.
          </p>
          <div className="mt-8 grid max-w-[500px] grid-cols-3 gap-3">
            <EntryStat value="1" label="shared world" />
            <EntryStat value={String(WORLD_ZONES.length)} label="garden zones" />
            <EntryStat value={String(BOT_PLAYERS.length)} label="resident pairs" />
          </div>
          <div className="neu-card mt-4 max-w-[500px] rounded-[24px] p-4 text-[11px] text-muted-foreground">
            <div className="flex items-center justify-between gap-3">
              <span className="font-semibold uppercase tracking-[0.18em]">The same companion, carried from Home</span>
              <span className={wellbeing.readiness >= 55 ? 'ui-accent-text font-semibold' : 'ui-accent-2-text font-semibold'}>{wellbeing.readiness}% ready · {discoveredCount}/{WORLD_ZONES.length} notes</span>
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2.5">
              <span className="neu-inset rounded-xl px-3 py-2"><span className="block text-[8.5px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Fullness</span><strong className="text-[14px] text-foreground">{wellbeing.fullness}%</strong></span>
              <span className="neu-inset rounded-xl px-3 py-2"><span className="block text-[8.5px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Energy</span><strong className="text-[14px] text-foreground">{wellbeing.energy}%</strong></span>
            </div>
            <p className="mt-2.5 leading-relaxed">
              {wellbeing.canFetch ? 'Your companion is ready for play and fetch.' : 'Your companion may need food or rest before active play.'}
              {nextZoneName && <span className="ui-accent-text mt-1 block font-medium">Next blank page: {nextZoneName}</span>}
            </p>
          </div>
          <div className="neu-card mt-7 rounded-[26px] p-3 text-foreground sm:flex sm:items-center sm:gap-3">
            <label className="neu-inset flex-1 rounded-[18px] px-4 py-2">
              <span className="block text-[9px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">Your meadow name</span>
              <input
                value={name}
                maxLength={18}
                onChange={event => onName(event.target.value)}
                onKeyDown={event => { if (event.key === 'Enter') onEnter() }}
                className="mt-0.5 w-full bg-transparent text-[16px] font-semibold outline-none placeholder:text-muted-foreground/60"
                placeholder="Choose a nickname"
                aria-label="Your meadow name"
              />
            </label>
            <button className="neu-btn-primary mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-[18px] px-5 text-[12.5px] sm:mt-0 sm:w-auto" onClick={onEnter}>
              Enter the meadow <ArrowUpRight size={15} />
            </button>
          </div>
          <p className="mt-3.5 text-[10.5px] leading-relaxed text-muted-foreground">
            <strong className="text-foreground">Guest preview: no account or password required.</strong> Your pet, outfit and care state stay in this browser. Run <strong className="text-foreground">npm run dev:world</strong> for server-synced multiplayer; the browser fallback keeps the demo usable without it.
          </p>
        </div>

        <div className="relative mx-auto hidden w-full max-w-[500px] lg:block">
          <div className="neu-card relative overflow-hidden rounded-[36px] p-4">
            <div className="neu-inset relative aspect-[4/4.4] overflow-hidden rounded-[28px] bg-[radial-gradient(100%_90%_at_50%_20%,rgba(255,255,255,0.95)_0%,rgba(255,255,255,0.45)_65%,rgba(255,255,255,0.18)_100%)]">
              <div className="absolute inset-x-5 bottom-4 top-7"><PetCanvas custom={custom} mood="excited" mode="spin" className="h-full w-full" groundShadow={false} /></div>
              <div className="ui-accent-text neu-card absolute left-5 top-5 rounded-full px-3.5 py-1.5 text-[10px] font-semibold">{custom.name} is ready</div>
              <div className="neu-card absolute bottom-5 left-5 right-5 flex items-center justify-between rounded-2xl px-4 py-3">
                <div><p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Outfit + care synced</p><p className="mt-0.5 text-[13px] font-semibold text-foreground">{custom.species} · {custom.accessory === 'None' ? 'no accessory' : custom.accessory}</p></div>
                <PawPrint size={21} className="ui-accent-2-text" />
              </div>
            </div>
          </div>
          <div className="neu-card mt-4 rounded-2xl px-4 py-3">
            <p className="ui-accent-text text-[9px] font-semibold uppercase tracking-[0.18em]">A meadow note</p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">Companions have their own social battery. Some prefer a quiet hello before play.</p>
          </div>
        </div>
      </div>
    </div>
  )
}

function EntryStat({ value, label }: { value: string; label: string }) {
  return (
    <div className="neu-card rounded-2xl px-3.5 py-3">
      <strong className="ui-accent-text font-display block text-[24px]">{value}</strong>
      <span className="mt-0.5 block text-[9px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">{label}</span>
    </div>
  )
}

function PetAdventurePanel({
  petName,
  mode,
  distance,
  zoneName,
  canExplore,
  onExplore,
  onReturn,
  onFind,
  onClose,
}: {
  petName: string
  mode: PetTravelMode
  distance: number
  zoneName: string
  canExplore: boolean
  onExplore: () => void
  onReturn: () => void
  onFind: () => void
  onClose: () => void
}) {
  const status = mode === 'exploring'
    ? `${petName} is exploring ${Math.max(1, Math.round(distance))} m away around ${zoneName}.`
    : mode === 'returning'
      ? `${petName} heard your call and is running back to you.`
      : `${petName} is staying close and ready for a walk.`
  return (
    <aside className="absolute right-4 top-[94px] z-50 w-[min(340px,calc(100%-32px))] rounded-[24px] border border-white/55 bg-[#fbf7ed]/97 p-4 shadow-[0_24px_70px_-20px_rgba(9,37,30,.65)] backdrop-blur-xl md:right-6 md:top-[100px]" role="dialog" aria-label={`${petName} adventure controls`} data-testid="pet-adventure-panel">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#f0e1c5] text-[#8c6132]"><PawPrint size={19} /></span>
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[#7b857d]">Companion adventure</p>
            <h3 className="font-display text-[21px] italic leading-tight text-[#1c3b33]">{petName}&apos;s day out</h3>
          </div>
        </div>
        <button className="grid h-8 w-8 place-items-center rounded-full text-[#65746d] hover:bg-[#e9e3d8]" onClick={onClose} aria-label="Close pet adventure controls"><X size={14} /></button>
      </div>

      <p className="mt-3 rounded-2xl border border-[#ded5c5] bg-white/62 px-3 py-2.5 text-[10.5px] leading-relaxed text-[#53675d]" role="status" aria-live="polite">{status}</p>

      <div className="mt-3 grid grid-cols-2 gap-2" aria-label="Pet travel mode">
        <button type="button" className={`selection-action ${mode === 'companion' ? 'border-[#315c4e] bg-[#315c4e] text-white' : ''}`} aria-pressed={mode === 'companion'} onClick={onReturn} data-testid="pet-mode-companion"><Footprints size={14} /> Stay close</button>
        <button type="button" className={`selection-action ${mode === 'exploring' ? 'border-[#a56f36] bg-[#a56f36] text-white' : ''}`} aria-pressed={mode === 'exploring'} disabled={!canExplore} onClick={onExplore} data-testid="pet-mode-explore"><Compass size={14} /> Explore freely</button>
      </div>

      {!canExplore && <p className="mt-2 text-[9.5px] text-[#8a6c4e]">Your companion needs to wake up before exploring.</p>}

      <button type="button" className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-[#c9bda9] bg-[#f3e8d4] px-3 py-2.5 text-[10.5px] font-semibold text-[#75512e] transition hover:bg-[#edddc0]" onClick={onFind} data-testid="pet-find"><Crosshair size={14} /> Find {petName} on the map</button>
      <p className="mt-2 text-center text-[9px] text-[#7e8982]">Free exploration keeps your companion inside the shared world boundaries and away from solid objects.</p>
    </aside>
  )
}

type CompanionVisit =
  | { step: 'invitation' | 'space' | 'treat' | 'cancelled' }
  | { step: 'playing' | 'ready'; event: InteractionEvent; activity: CompanionActivity }
  | { step: 'played' | 'diary' | 'saved'; memoryId: string }

function SelectionPanel({
  selected,
  ownPet,
  ownPlayer,
  canReach,
  canTouchPet,
  busy,
  canPlay,
  inPlayGarden,
  welcomed,
  friendship,
  rejectedInteraction,
  wellbeing,
  onClose,
  onAction,
  onOfferTreat,
  onFinishVisit,
  onSaveDiary,
  onViewMemories,
  onRecall,
  onBlock,
  onReport,
}: {
  selected: SelectedEntity
  ownPet: boolean
  ownPlayer: boolean
  canReach: boolean
  canTouchPet: boolean
  busy: boolean
  canPlay: boolean
  inPlayGarden: boolean
  welcomed: boolean
  friendship: number
  rejectedInteraction: string | null
  wellbeing: PetWellbeing
  onClose: () => void
  onAction: (action: InteractionAction, activity?: CompanionActivity) => InteractionEvent | null
  onOfferTreat: () => void
  onFinishVisit: (event: InteractionEvent, activity: CompanionActivity) => void
  onSaveDiary: (memoryId: string, note: string) => void
  onViewMemories: () => void
  onRecall: () => void
  onBlock: () => void
  onReport: () => void
}) {
  const pet = selected.type === 'pet'
  const [visit, setVisit] = useState<CompanionVisit | null>(null)
  const [diaryNote, setDiaryNote] = useState('')
  const canOfferVisit = canReach && !busy && canTouchPet
  const showVisit = inPlayGarden && pet && !ownPet
  const playing = visit?.step === 'playing'
  const activeVisit = visit?.step === 'playing' || visit?.step === 'ready' ? visit : null
  const rejected = activeVisit !== null && activeVisit.event.id === rejectedInteraction

  useEffect(() => {
    if (visit?.step !== 'playing') return
    const { event, activity } = visit
    const timer = window.setTimeout(() => setVisit({ step: 'ready', event, activity }), Math.max(0, event.ts + event.duration - Date.now()))
    return () => window.clearTimeout(timer)
  }, [visit])

  return (
    <aside className="absolute right-4 top-[94px] z-30 max-h-[calc(100dvh-178px)] w-[min(310px,calc(100%-32px))] overflow-y-auto overscroll-contain rounded-[24px] border border-white/55 bg-[#fbf7ed]/94 p-4 shadow-[0_24px_70px_-20px_rgba(9,37,30,.65)] backdrop-blur-xl md:right-6 md:top-[100px]">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className={`grid h-11 w-11 place-items-center rounded-2xl ${pet ? 'bg-[#f2e3c9] text-[#8d6537]' : 'bg-[#dfeadf] text-[#416553]'}`}>
            {pet ? <PawPrint size={19} /> : <Users size={19} />}
          </span>
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[#7b857d]">{pet ? 'Nearby companion' : 'Nearby player'}</p>
            <h3 className="font-display text-[21px] italic leading-tight text-[#1c3b33]">{selected.name}</h3>
            <p className="mt-0.5 text-[10px] text-[#728078]">{pet ? `with ${selected.ownerName}` : 'Meadow explorer'} · {selected.distance.toFixed(1)} m</p>
          </div>
        </div>
        <button className="grid h-8 w-8 place-items-center rounded-full text-[#65746d] hover:bg-[#e9e3d8]" onClick={onClose} aria-label="Close selection"><X size={14} /></button>
      </div>

      <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#edf0e6] px-3 py-2 text-[10px] text-[#53675d]">
        <Shield size={13} className={canReach ? 'text-[#568462]' : 'text-[#a28055]'} />
        {!canReach ? 'Move closer to unlock interactions.' : pet && !canTouchPet ? 'This owner asked for a quiet hello only.' : busy ? 'Currently sharing a moment with someone else.' : !canPlay ? 'Your companion needs food or rest before active play.' : `Ready to say hello · fullness ${wellbeing.fullness}% · energy ${wellbeing.energy}%`}
      </div>

      {showVisit && (
        <section className="mt-3 rounded-2xl border border-[#e2dbcd] bg-white/70 p-3" aria-label="Companion visit">
          <p className="mb-2 text-[10px] font-medium text-[#53675d]">Friendship · {friendship}/100</p>
          {!visit && (
            <button className="selection-action w-full" disabled={!canOfferVisit} onClick={() => setVisit({ step: 'invitation' })}>
              <MessageCircle size={14} /> Invite {selected.name}
            </button>
          )}
          {visit?.step === 'invitation' && !welcomed && (
            <>
              <h4 className="text-[13px] font-semibold text-[#1c3b33]">Maybe in a moment</h4>
              <p className="mt-1 text-[11px] text-[#53675d]">{selected.name} is a little shy on this first visit.</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button className="selection-action" disabled={!canOfferVisit} onClick={() => {
                  onOfferTreat()
                  setVisit({ step: 'treat' })
                }}>Offer a treat</button>
                <button className="selection-action" onClick={() => setVisit({ step: 'space' })}>Give some space</button>
              </div>
            </>
          )}
          {visit?.step === 'treat' && (
            <>
              <p className="text-[12px] font-medium text-[#1c3b33]" role="status">{selected.name} takes the treat and feels at ease.</p>
              <button className="selection-action mt-2" disabled={!canOfferVisit} onClick={() => setVisit({ step: 'invitation' })}>Invite again</button>
            </>
          )}
          {visit?.step === 'invitation' && welcomed && (
            <>
              <h4 className="text-[13px] font-semibold text-[#1c3b33]">Choose an activity</h4>
              <p className="mt-1 text-[11px] text-[#53675d]">{selected.name} is ready to spend a moment together.</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {COMPANION_ACTIVITIES.map(activity => (
                  <button key={activity} className="selection-action" disabled={!canOfferVisit || !canPlay} onClick={() => {
                    const event = onAction('play', activity)
                    if (event) setVisit({ step: 'playing', event, activity })
                  }}>{activity}</button>
                ))}
              </div>
              <button className="selection-action mt-2 w-full" onClick={() => setVisit({ step: 'space' })}>Give some space</button>
            </>
          )}
          {activeVisit && !rejected && (
            <>
              <h4 className="text-[13px] font-semibold text-[#1c3b33]">{activeVisit.activity}</h4>
              <p className="mt-1 text-[11px] text-[#53675d]" role="status">{playing ? 'The companions are sharing a moment…' : 'The activity is ready to finish.'}</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button className="selection-action" disabled={playing} onClick={() => {
                  onFinishVisit(activeVisit.event, activeVisit.activity)
                  setVisit({ step: 'played', memoryId: activeVisit.event.id })
                }}>Finish activity</button>
                <button className="selection-action" onClick={() => setVisit({ step: 'cancelled' })}>Cancel activity</button>
              </div>
            </>
          )}
          {visit?.step === 'played' && (
            <>
              <div role="status">
                <h4 className="text-[13px] font-semibold text-[#1c3b33]">A moment to remember</h4>
                <p className="mt-1 text-[11px] text-[#53675d]">The activity and friendship are saved.</p>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button className="selection-action" onClick={() => {
                  setDiaryNote('')
                  setVisit({ step: 'diary', memoryId: visit.memoryId })
                }}>Write in diary</button>
                <button className="selection-action" onClick={() => setVisit({ step: 'saved', memoryId: visit.memoryId })}>Skip diary</button>
              </div>
            </>
          )}
          {visit?.step === 'diary' && (
            <>
              <label className="block text-[12px] font-semibold text-[#1c3b33]">
                Your diary note
                <textarea className="mt-1 w-full rounded-xl border border-[#ddd5c7] bg-white p-2 text-[12px]" rows={3} maxLength={500} value={diaryNote} onChange={event => setDiaryNote(event.target.value)} />
              </label>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button className="selection-action" disabled={!diaryNote.trim()} onClick={() => {
                  onSaveDiary(visit.memoryId, diaryNote.trim())
                  setVisit({ step: 'saved', memoryId: visit.memoryId })
                }}>Save diary entry</button>
                <button className="selection-action" onClick={() => setVisit({ step: 'saved', memoryId: visit.memoryId })}>Keep for later</button>
              </div>
            </>
          )}
          {visit?.step === 'saved' && (
            <>
              <p className="text-[11px] text-[#53675d]" role="status">Your visit is in Memories.</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button className="selection-action" onClick={onViewMemories}>View memories</button>
                <button className="selection-action" onClick={() => setVisit(null)}>Back to the garden</button>
              </div>
            </>
          )}
          {(visit?.step === 'cancelled' || rejected) && (
            <>
              <p className="text-[11px] text-[#53675d]" role="status">This activity was not saved. You can start another visit when ready.</p>
              <button className="selection-action mt-2" onClick={() => setVisit(null)}>Back to the garden</button>
            </>
          )}
          {visit?.step === 'space' && (
            <>
              <p className="text-[11px] text-[#53675d]" role="status">You give {selected.name} some space. The companions carry on with their visit.</p>
              <button className="selection-action mt-2" onClick={() => setVisit(null)}>Back to the garden</button>
            </>
          )}
        </section>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2">
        {pet && (
          <button className="selection-action" disabled={!canReach || busy || playing || !canTouchPet} onClick={() => onAction('pet')}><Hand size={14} /> Pet</button>
        )}
        {pet && !showVisit && (
          <button className="selection-action" disabled={!canReach || busy || !canTouchPet || !canPlay} onClick={() => onAction('play')}><Play size={14} /> Play</button>
        )}
        <button className="selection-action" disabled={!canReach || busy || playing} onClick={() => onAction('wave')}><Sparkles size={14} /> Wave</button>
        {ownPet ? (
          <button className="selection-action" onClick={onRecall}><Footprints size={14} /> Recall</button>
        ) : ownPlayer ? (
          <button className="selection-action" disabled><Heart size={14} /> Your pet is with you</button>
        ) : (
          <button className="selection-action" onClick={() => { onBlock(); onClose() }}><Ban size={14} /> Hide</button>
        )}
      </div>

      {!ownPlayer && (
        <div className="mt-3 flex justify-end">
          <button className="inline-flex items-center gap-1.5 text-[9.5px] text-[#879087] hover:text-[#b06b58]" onClick={onReport}><Flag size={11} /> Report</button>
        </div>
      )}
    </aside>
  )
}

function ChatPanel({
  messages,
  tab,
  zone,
  value,
  endRef,
  onTab,
  onValue,
  onSend,
  onQuick,
  onBlock,
  onClose,
}: {
  messages: ChatMessage[]
  tab: Exclude<ChatChannel, 'system'>
  zone: string
  value: string
  endRef: RefObject<HTMLDivElement | null>
  onTab: (tab: Exclude<ChatChannel, 'system'>) => void
  onValue: (value: string) => void
  onSend: () => void
  onQuick: (phrase: string) => void
  onBlock: (name: string) => void
  onClose: () => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    inputRef.current?.focus()
  }, [])
  return (
    <section className="absolute bottom-5 left-4 z-40 flex h-[min(430px,calc(100dvh-150px))] w-[min(370px,calc(100%-32px))] flex-col overflow-hidden rounded-[24px] border border-white/55 bg-[#fbf7ed]/96 shadow-[0_24px_70px_-20px_rgba(9,37,30,.65)] backdrop-blur-xl md:left-5 md:bottom-[175px]">
      <header className="border-b border-[#e2dbcd] px-4 pt-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-[#7c877f]">Meadow conversation</p>
            <div className="mt-1 flex gap-1">
              <button className={`chat-tab ${tab === 'nearby' ? 'active' : ''}`} onClick={() => onTab('nearby')}>Nearby · {zone}</button>
              <button className={`chat-tab ${tab === 'world' ? 'active' : ''}`} onClick={() => onTab('world')}>World</button>
            </div>
          </div>
          <button className="grid h-8 w-8 place-items-center rounded-full text-[#65746d] hover:bg-[#e8e2d6]" onClick={onClose} aria-label="Close chat"><X size={14} /></button>
        </div>
      </header>
      <div className="min-h-0 flex-1 space-y-2 overflow-auto px-3.5 py-3" role="log" aria-live="polite" aria-relevant="additions text" aria-label="Meadow chat messages">
        {messages.length === 0 && <p className="mt-10 text-center text-[11px] text-[#8b938c]">No messages here yet. Say hello to the meadow.</p>}
        {messages.map(message => message.channel === 'system' ? (
          <div key={message.id} className="mx-auto w-fit max-w-[92%] rounded-full bg-[#e9e8de] px-3 py-1.5 text-center text-[9.5px] leading-relaxed text-[#727e77]">{message.text}</div>
        ) : (
          <article key={message.id} className="group rounded-2xl border border-[#e5ded1] bg-white/65 px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-[10.5px] text-[#2d4f43]">{message.fromName}</strong>
              <span className="flex items-center gap-1 text-[8.5px] text-[#65746d]">
                {new Date(message.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                {message.fromName !== 'You' && (
                  <button className="rounded p-0.5 text-[#5c6d65] opacity-80 hover:bg-[#ece4d8] focus-visible:opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100" onClick={() => onBlock(message.fromName)} title={`Hide ${message.fromName}`} aria-label={`Hide ${message.fromName}`}><Ban size={10} /></button>
                )}
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#4c5f57]">{message.text}</p>
          </article>
        ))}
        <div ref={endRef} />
      </div>
      <div className="border-t border-[#e2dbcd] p-3">
        <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
          {['Hello!', 'Let’s play!', 'Meet at the pond?', 'Nice to meet you'].map(phrase => (
            <button key={phrase} className="shrink-0 rounded-full border border-[#d9d1c4] bg-white/70 px-2.5 py-1 text-[9px] text-[#5b6e65] hover:bg-[#eef0e7]" onClick={() => onQuick(phrase)}>{phrase}</button>
          ))}
        </div>
        <div className="flex items-center gap-2 rounded-2xl border border-[#d9d1c4] bg-white/75 p-1.5 pl-3">
          <input ref={inputRef} value={value} maxLength={100} onChange={event => onValue(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') onSend() }} className="min-w-0 flex-1 bg-transparent text-[11.5px] outline-none placeholder:text-[#6d7a73]" placeholder={`Message the ${tab}`} aria-label="Chat message" />
          <button className="grid h-8 w-8 place-items-center rounded-full bg-[#214d43] text-white disabled:opacity-40" disabled={!value.trim()} onClick={onSend} aria-label="Send message"><Send size={13} /></button>
        </div>
      </div>
    </section>
  )
}

function NearbyPanel({
  entities,
  onSelect,
  onClose,
}: {
  entities: Array<MapEntity & { distance: number }>
  onSelect: (id: string) => void
  onClose: () => void
}) {
  return (
    <aside className="absolute bottom-[82px] left-1/2 z-40 w-[min(340px,calc(100%-32px))] -translate-x-1/2 rounded-[22px] border border-white/55 bg-[#fbf7ed]/96 p-3 shadow-2xl backdrop-blur-xl md:bottom-[83px]">
      <div className="flex items-center justify-between px-1 pb-2">
        <div><p className="text-[9px] uppercase tracking-[0.18em] text-[#7c877f]">Within 12 metres</p><h3 className="font-display text-[20px] italic">Nearby souls</h3></div>
        <button className="grid h-8 w-8 place-items-center rounded-full hover:bg-[#e9e2d6]" onClick={onClose} aria-label="Close nearby list"><X size={14} /></button>
      </div>
      <div className="max-h-[260px] space-y-1.5 overflow-auto">
        {entities.length === 0 && <p className="py-6 text-center text-[11px] text-[#879089]">No one nearby. Follow the paths toward the landmarks.</p>}
        {entities.map(entity => (
          <button key={entity.id} className="flex w-full items-center gap-3 rounded-xl border border-transparent px-2.5 py-2 text-left hover:border-[#ddd4c7] hover:bg-[#f1ece2]" onClick={() => onSelect(entity.id)}>
            <span className={`grid h-8 w-8 place-items-center rounded-full ${entity.type === 'pet' ? 'bg-[#f0dfc2] text-[#8b6637]' : 'bg-[#e0eade] text-[#466954]'}`}>{entity.type === 'pet' ? <PawPrint size={14} /> : <Users size={14} />}</span>
            <span className="min-w-0 flex-1"><strong className="block truncate text-[11.5px] text-[#2b493f]">{entity.name}</strong><span className="text-[9px] text-[#7c8981]">{entity.type === 'pet' ? `with ${entity.ownerName}` : 'player'} · {entity.zoneId}</span></span>
            <span className="text-[9px] text-[#7e8a82]">{entity.distance.toFixed(1)} m</span>
          </button>
        ))}
      </div>
    </aside>
  )
}

function EmotePanel({
  petName,
  onAction,
  onClose,
}: {
  petName: string
  onAction: (action: EmoteAction) => void
  onClose: () => void
}) {
  const actions: Array<{ action: EmoteAction; label: string; detail: string; icon: typeof Hand; shortcut: string }> = [
    { action: 'wave', label: 'Wave', detail: 'A friendly hello', icon: Hand, shortcut: '1' },
    { action: 'cheer', label: 'Cheer', detail: 'Celebrate together', icon: Sparkles, shortcut: '2' },
    { action: 'dance', label: 'Dance', detail: `Dance with ${petName}`, icon: Music2, shortcut: '3' },
    { action: 'point', label: 'Point', detail: 'Share a discovery', icon: Crosshair, shortcut: '4' },
    { action: 'throw', label: 'Throw', detail: 'Wind up a playful toss', icon: Send, shortcut: '5' },
    { action: 'trick', label: 'Pet trick', detail: `${petName} spins for you`, icon: PawPrint, shortcut: '6' },
  ]
  return (
    <aside className="absolute right-4 top-[94px] z-40 w-[min(330px,calc(100%-32px))] rounded-[24px] border border-white/65 bg-[#fbf7ed] p-4 shadow-[0_24px_70px_-20px_rgba(9,37,30,.65)] md:right-6 md:top-[100px]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[#7b857d]">Player + pet actions</p>
          <h3 className="font-display text-[23px] italic leading-tight text-[#1c3b33]">Share a little moment.</h3>
        </div>
        <button className="grid h-8 w-8 place-items-center rounded-full text-[#65746d] hover:bg-[#e8e2d6]" onClick={onClose} aria-label="Close actions"><X size={14} /></button>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {actions.map(({ action, label, detail, icon: Icon, shortcut }) => (
          <button
            key={action}
            className="group rounded-2xl border border-[#ddd5c7] bg-white/65 p-3 text-left transition hover:-translate-y-0.5 hover:border-[#bdafa0] hover:bg-white"
            onClick={() => onAction(action)}
          >
            <span className="flex items-center justify-between">
              <Icon size={17} className="text-[#52705e]" />
              <kbd className="rounded-full bg-[#ece7dc] px-1.5 py-0.5 text-[8px] text-[#7c857e]">{shortcut}</kbd>
            </span>
            <strong className="mt-2 block text-[11.5px] text-[#2f4a41]">{label}</strong>
            <span className="mt-0.5 block text-[9px] leading-snug text-[#78847c]">{detail}</span>
          </button>
        ))}
      </div>
      <p className="mt-3 text-center text-[9.5px] leading-relaxed text-[#7d8780]">Every player and pet action is shared with nearby players through presence sync.</p>
    </aside>
  )
}

function ActivityPanel({ activity, countdown, onThrow }: { activity: WorldActivity; countdown: number; onThrow: () => void }) {
  return (
    <div className="pointer-events-auto w-[230px] rounded-[22px] border border-white/50 bg-[#fbf7ed]/94 p-3.5 shadow-xl backdrop-blur-xl">
      <div className="flex items-center justify-between"><p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[#7b866f]">Shared activity</p><span className="rounded-full bg-[#eadfc8] px-2 py-1 text-[9px] font-semibold text-[#805f32]">{countdown}s</span></div>
      <h3 className="font-display mt-1 text-[20px] italic text-[#263f36]">Fetch with friends</h3>
      <p className="mt-1 text-[10px] text-[#6e7b73]">Started by {activity.startedBy} · score {activity.score}</p>
      <button className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[#214d43] px-3 py-2.5 text-[11px] font-semibold text-white hover:bg-[#173b34]" onClick={onThrow}><CircleDot size={14} /> Throw the shared ball</button>
    </div>
  )
}

function ActivityPill({ activity, countdown, onThrow }: { activity: WorldActivity; countdown: number; onThrow: () => void }) {
  return (
    <button className="rounded-full border border-white/45 bg-[#fbf7ed]/92 px-3 py-2 text-[10px] font-semibold text-[#2a4b40] shadow-lg backdrop-blur" onClick={onThrow}>
      Fetch · {activity.score} · {countdown}s <CircleDot size={12} className="ml-1 inline" />
    </button>
  )
}

function WorldCoach({
  step,
  completedCount,
  onDismiss,
  onSkip,
}: {
  step: WorldCoachStep
  completedCount: number
  onDismiss: () => void
  onSkip: () => void
}) {
  const Icon = step.id === 'move' ? Footprints : step.id === 'camera' ? Eye : step.id === 'map' ? MapIcon : Hand
  return (
    <aside
      className="ui-hud-panel absolute bottom-[182px] left-1/2 z-20 w-[min(320px,calc(100%-32px))] -translate-x-1/2 p-3.5 text-foreground md:bottom-auto md:left-auto md:right-6 md:top-[92px] md:w-[288px] md:translate-x-0"
      aria-label="World controls tour"
      aria-live="polite"
      data-testid="world-coach"
      data-step={step.id}
    >
      <div className="flex items-start gap-2.5">
        <span className="ui-gradient-sec grid h-9 w-9 shrink-0 place-items-center rounded-2xl"><Icon size={16} /></span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="ui-accent-text text-[8.5px] font-semibold uppercase tracking-[0.2em]">Controls tour · {completedCount + 1}/{WORLD_COACH_STEPS.length}</p>
              <h2 className="font-display mt-0.5 text-[16px] leading-tight">{step.title}</h2>
            </div>
            <button type="button" className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-white/80 hover:text-foreground" onClick={onSkip} aria-label="Skip controls tour" title="Skip controls tour"><X size={13} /></button>
          </div>
          <p className="mt-1.5 text-[10.5px] leading-relaxed text-muted-foreground">{step.body}</p>
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1" aria-hidden="true">
              {WORLD_COACH_STEPS.map((candidate, index) => (
                <span key={candidate.id} className={`h-1.5 rounded-full transition-all ${index === completedCount ? 'ui-bar-1 w-4' : index < completedCount ? 'ui-bar-2 w-1.5' : 'ui-track w-1.5'}`} />
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button type="button" className="px-1 text-[9.5px] font-semibold text-muted-foreground hover:text-foreground" onClick={onSkip}>Skip tour</button>
              <button type="button" className="ui-gradient-cta rounded-full px-3.5 py-1.5 text-[10px] font-semibold transition hover:brightness-105 active:scale-[.98]" onClick={onDismiss}>{step.action}</button>
            </div>
          </div>
        </div>
      </div>
    </aside>
  )
}

function HelpPanel({
  allowPetting,
  onAllowPetting,
  coachComplete,
  coachSkipped,
  onRestartCoach,
  onHome,
  onOpenSecondWindow,
  onClose,
}: {
  allowPetting: boolean
  onAllowPetting: (value: boolean) => void
  coachComplete: boolean
  coachSkipped: boolean
  onRestartCoach: () => void
  onHome: () => void
  onOpenSecondWindow: () => void
  onClose: () => void
}) {
  return (
    <aside className="absolute right-4 top-[94px] z-50 w-[min(340px,calc(100%-32px))] rounded-[24px] border border-white/55 bg-[#fbf7ed]/97 p-4 shadow-2xl backdrop-blur-xl">
      <div className="flex items-start justify-between">
        <div><p className="text-[9px] uppercase tracking-[0.2em] text-[#7c877f]">A soft introduction</p><h3 className="font-display mt-1 text-[24px] italic">How this world works</h3></div>
        <button className="grid h-8 w-8 place-items-center rounded-full hover:bg-[#e9e2d6]" onClick={onClose} aria-label="Close help"><X size={14} /></button>
      </div>
      <div className="mt-4 space-y-2 text-[10.5px] leading-relaxed text-[#5f7067]">
        <p><strong className="text-[#2d4a40]">Walk close.</strong> Click the 3D world to capture the mouse, then use WASD and the mouse to explore in first person. Press Space to jump, or use the mobile Jump button. Press V for third person. Petting and play unlock at 4.8 metres.</p>
        <p><strong className="text-[#2d4a40]">Let your companion roam.</strong> Press P or open the paw button to choose Explore freely. Find opens the map and marks their location; Stay close calls them back on foot.</p>
        <p><strong className="text-[#2d4a40]">Respect space.</strong> Some companions have interaction turned off.</p>
        <p><strong className="text-[#2d4a40]">Stay in control.</strong> Select a nearby player or companion to hide or report them. The petting permission below can be changed at any time.</p>
        <p><strong className="text-[#2d4a40]">One world.</strong> Nearby players and their pets share the same scene through the WebSocket server; actions like waves, dancing and pet tricks replicate automatically.</p>
      </div>
      <label className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-[#e0d8ca] bg-white/60 px-3 py-2.5">
        <span><strong className="block text-[10.5px] text-[#334e44]">Allow other players to pet your companion</strong><span className="text-[9px] text-[#7e8982]">You can change this at any time.</span></span>
        <input type="checkbox" checked={allowPetting} onChange={event => onAllowPetting(event.target.checked)} className="h-4 w-4 accent-[#28594d]" />
      </label>
      <button type="button" className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-[#d9d0c2] bg-white/70 px-3 py-2.5 text-[10px] font-semibold text-[#4d6158] hover:bg-[#eef0e7]" onClick={onRestartCoach} data-testid="world-coach-restart">
        <Footprints size={13} /> {coachComplete ? 'Replay controls tour' : coachSkipped ? 'Resume controls tour' : 'Restart controls tour'}
      </button>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button className="rounded-xl border border-[#d9d0c2] bg-white/70 px-3 py-2 text-[10px] font-semibold text-[#4d6158] hover:bg-[#eef0e7]" onClick={onOpenSecondWindow}><Globe2 size={12} className="mr-1 inline" /> Second window</button>
        <button className="rounded-xl bg-[#214d43] px-3 py-2 text-[10px] font-semibold text-white hover:bg-[#173b34]" onClick={onHome}><ArrowLeft size={12} className="mr-1 inline" /> Back Home</button>
      </div>
    </aside>
  )
}

function DebugPanel({
  snapshot,
  peers,
  weather,
  onWeather,
  onTravel,
  onRecall,
  onReset,
  onClose,
}: {
  snapshot: WorldSnapshot
  peers: number
  weather: WeatherMode
  onWeather: (weather: WeatherMode) => void
  onTravel: (poiId: string) => void
  onRecall: () => void
  onReset: () => void
  onClose: () => void
}) {
  return (
    <aside className="absolute bottom-5 left-4 z-40 w-[min(330px,calc(100%-32px))] rounded-[22px] border border-[#43584f]/20 bg-[#173b34]/93 p-4 text-white shadow-2xl backdrop-blur-xl md:left-[190px] md:bottom-[78px]">
      <div className="flex items-center justify-between">
        <div><p className="text-[8px] uppercase tracking-[0.2em] text-white/45">Course demo tools</p><h3 className="font-display text-[19px] italic">World console</h3></div>
        <button className="grid h-7 w-7 place-items-center rounded-full bg-white/10 hover:bg-white/20" onClick={onClose} aria-label="Close world console"><X size={12} /></button>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-1.5 text-[9px] text-white/65">
        <Metric label="FPS" value={Math.round(snapshot.fps)} />
        <Metric label="Peers" value={peers} />
        <Metric label="Nearby" value={snapshot.nearbyCount} />
      </div>
      <p className="mt-3 text-[8.5px] uppercase tracking-[0.16em] text-white/40">Travel</p>
      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
        <div className="max-h-28 overflow-auto">
          {WORLD_POIS.map(poi => (
            <button key={poi.id} className="mb-1 w-full rounded-lg bg-white/10 px-2 py-1.5 text-left text-[9px] text-white/75 hover:bg-white/18" onClick={() => onTravel(poi.id)}>{poi.name}</button>
          ))}
        </div>
      </div>
      <p className="mt-3 text-[8.5px] uppercase tracking-[0.16em] text-white/40">Weather</p>
      <div className="mt-1.5 flex gap-1">
        {WEATHER_ORDER.map(mode => {
          const Icon = WEATHER_ICONS[mode]
          return <button key={mode} className={`flex flex-1 items-center justify-center gap-1 rounded-lg py-1.5 text-[8.5px] ${weather === mode ? 'bg-[#e8c77f] text-[#3d321c]' : 'bg-white/10 text-white/65 hover:bg-white/18'}`} onClick={() => onWeather(mode)}><Icon size={10} />{mode}</button>
        })}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-1.5">
        <button className="rounded-lg bg-white/10 px-2 py-2 text-[9px] text-white/75 hover:bg-white/18" onClick={onRecall}>Recall pet</button>
        <button className="rounded-lg bg-[#c6735f] px-2 py-2 text-[9px] font-semibold text-white hover:bg-[#b46350]" onClick={onReset}>Reset demo</button>
      </div>
    </aside>
  )
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-white/8 px-2 py-1.5">
      <span className="block text-[7px] uppercase tracking-[0.14em] text-white/35">{label}</span>
      <strong className="mt-0.5 block text-[12px] text-white/85">{value}</strong>
    </div>
  )
}

function MobileControl({ label, code, accent = false, children }: { label: string; code: string; accent?: boolean; children: ReactNode }) {
  const set = (down: boolean) => {
    window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }))
  }
  return (
    <button
      className={`grid h-11 w-11 touch-none place-items-center rounded-2xl border shadow-lg backdrop-blur active:scale-95 ${accent ? 'border-[#204d43] bg-[#204d43] text-white active:bg-[#173b34]' : 'border-white/45 bg-[#fbf7ed]/88 text-[#2d5145] active:bg-[#e9e4d6]'}`}
      aria-label={label}
      onPointerDown={event => {
        event.preventDefault()
        try { event.currentTarget.setPointerCapture(event.pointerId) } catch { /* synthetic and older touch pointers */ }
        set(true)
      }}
      onPointerUp={event => { event.preventDefault(); set(false) }}
      onPointerCancel={() => set(false)}
      onPointerLeave={() => set(false)}
    >
      {children}
    </button>
  )
}
