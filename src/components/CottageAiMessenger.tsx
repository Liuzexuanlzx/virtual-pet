import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import {
  AI_PROVIDER_PRESETS,
  CARE_EVENT,
  consumeGreetingPending,
  describePetPersonality,
  generatePetMessage,
  makeChatMessage,
  personalitySpeakIntervalSeconds,
  readAiConfig,
  readPetChatHistory,
  subscribeAiConfig,
  writePetChatHistory,
  type AiCompanionConfig,
  type PetChatMessage,
  type PetChatTrigger,
  type PetContextSnapshot,
} from '@/lib/aiProvider'

const BUBBLE_LIFETIME_MS = 12_000

export default function CottageAiMessenger({
  pet,
  hideBubble = false,
  stage,
}: {
  pet: PetContextSnapshot
  hideBubble?: boolean
  stage: ReactNode
}) {
  const [config, setConfig] = useState<AiCompanionConfig>(readAiConfig)
  const [history, setHistory] = useState<PetChatMessage[]>(readPetChatHistory)
  const [activeBubble, setActiveBubble] = useState<{ id: string; text: string; isError?: boolean } | null>(null)
  const busyRef = useRef(false)
  const petRef = useRef(pet)
  const configRef = useRef(config)
  const historyRef = useRef(history)
  const lastAttemptRef = useRef(0)
  const fadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    petRef.current = pet
    configRef.current = config
    historyRef.current = history
  }, [pet, config, history])

  const clearFadeTimer = useCallback(() => {
    if (fadeTimerRef.current) {
      clearTimeout(fadeTimerRef.current)
      fadeTimerRef.current = null
    }
  }, [])

  useEffect(() => () => clearFadeTimer(), [clearFadeTimer])

  const popBubble = useCallback((id: string, text: string, isError = false) => {
    clearFadeTimer()
    setActiveBubble({ id, text, isError })
    fadeTimerRef.current = setTimeout(() => {
      setActiveBubble(current => (current?.id === id ? null : current))
      fadeTimerRef.current = null
    }, isError ? 9000 : BUBBLE_LIFETIME_MS)
  }, [clearFadeTimer])

  useEffect(() => subscribeAiConfig(next => {
    setConfig(next)
    if (!next.apiKey.trim()) {
      clearFadeTimer()
      setActiveBubble(null)
    }
  }), [clearFadeTimer])

  const triggerPetLine = useCallback(async (
    trigger: PetChatTrigger,
    detail?: string,
    overrideConfig?: AiCompanionConfig,
  ) => {
    const activeConfig = overrideConfig || configRef.current
    if (!activeConfig.apiKey.trim()) return
    if (busyRef.current) return
    if (petRef.current.sleeping && trigger === 'proactive') return

    busyRef.current = true
    lastAttemptRef.current = Date.now()
    const personaLabel = describePetPersonality(petRef.current.custom.traits)
    const result = await generatePetMessage({
      config: activeConfig,
      pet: petRef.current,
      history: historyRef.current,
      trigger,
      detail,
    })
    busyRef.current = false

    if (result.ok && result.text) {
      const nextMsg = makeChatMessage('pet', result.text, trigger, personaLabel)
      const updated = writePetChatHistory([...historyRef.current, nextMsg])
      setHistory(updated)
      historyRef.current = updated
      popBubble(nextMsg.id, nextMsg.text, false)
    } else if (result.error) {
      const providerLabel = AI_PROVIDER_PRESETS[activeConfig.provider].label
      const msg = `${providerLabel}: ${result.error}`
      popBubble(`err-${Date.now()}`, msg, true)
      if (trigger === 'greeting') toast.error(msg)
    }
  }, [popBubble])

  // Pop an autonomous greeting shortly after connecting an API key or arriving in the cottage
  const traitIntervalSec = personalitySpeakIntervalSeconds(pet.custom.traits)
  useEffect(() => {
    if (!config.apiKey.trim() || !config.proactiveEnabled || pet.sleeping) return
    const pendingFreshKey = consumeGreetingPending()
    const lastTs = historyRef.current[historyRef.current.length - 1]?.ts ?? 0
    const needsImmediateGreeting = pendingFreshKey || historyRef.current.length === 0
    const dueProactive = Date.now() - lastTs >= traitIntervalSec * 1000
    if (!needsImmediateGreeting && !dueProactive) return

    const delayMs = needsImmediateGreeting ? 450 : 1400
    const timer = window.setTimeout(() => {
      void triggerPetLine(needsImmediateGreeting ? 'greeting' : 'proactive')
    }, delayMs)
    return () => window.clearTimeout(timer)
  }, [config.apiKey, config.proactiveEnabled, pet.sleeping, traitIntervalSec, triggerPetLine])

  // Personality-driven autonomous bubble cadence (chatty pets pop often, quiet pets pop gently)
  useEffect(() => {
    if (!config.apiKey.trim() || !config.proactiveEnabled) return
    const intervalMs = Math.max(18, traitIntervalSec) * 1000
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return
      if (petRef.current.sleeping || busyRef.current) return
      const lastMsgTs = historyRef.current[historyRef.current.length - 1]?.ts ?? 0
      const lastActivity = Math.max(lastMsgTs, lastAttemptRef.current)
      if (Date.now() - lastActivity < intervalMs) return
      void triggerPetLine('proactive')
    }, 5000)
    return () => window.clearInterval(timer)
  }, [config.apiKey, config.proactiveEnabled, traitIntervalSec, triggerPetLine])

  // Immediate spontaneous reaction when fed, petted, rested, woken, or redecorated
  useEffect(() => {
    const onCareEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ trigger: PetChatTrigger; detail?: string }>).detail
      if (!detail || !configRef.current.apiKey.trim()) return
      void triggerPetLine(detail.trigger, detail.detail)
    }
    window.addEventListener(CARE_EVENT, onCareEvent)
    return () => window.removeEventListener(CARE_EVENT, onCareEvent)
  }, [triggerPetLine])

  const connected = Boolean(config.apiKey.trim())
  const avatarSrc = pet.custom.species !== 'Fish' ? `/thumbs/${pet.custom.species}.png` : ''

  return (
    <div className="relative">
      {stage}

      {/* Single sheer autonomous P1 floating thought bubble hovering gracefully above the pet */}
      {connected && !hideBubble && activeBubble && (
        <div
          key={activeBubble.id}
          className="p1-float-pop pointer-events-auto absolute left-1/2 top-[15%] z-30 flex max-w-[min(360px,calc(100%-40px))] -translate-x-1/2 flex-col items-center"
          data-testid="pet-proactive-bubble"
        >
          <div className="flex items-center gap-2">
            <span className="p1-avatar-wrap shrink-0" aria-hidden="true">
              <span className="p1-flourish">ε</span>
              <span className="p1-avatar">
                {avatarSrc ? (
                  <img src={avatarSrc} alt="" className="h-full w-full object-contain" />
                ) : (
                  <span className="text-[11px] font-medium">{pet.custom.name.slice(0, 1)}</span>
                )}
              </span>
              <span className="p1-flourish">з</span>
            </span>
            <div
              role="status"
              aria-live="polite"
              onClick={() => {
                clearFadeTimer()
                setActiveBubble(null)
              }}
              title="Tap to dismiss"
              className={`p1-bubble cursor-pointer ${activeBubble.isError ? 'p1-bubble-error' : 'p1-bubble-pet'}`}
            >
              <span className="p1-corner-star" aria-hidden="true">❄</span>
              <p className="p1-bubble-text">{activeBubble.text}</p>
            </div>
            {activeBubble.isError && (
              <button
                type="button"
                onClick={() => void triggerPetLine('greeting')}
                aria-label="Retry"
                title="Retry"
                className="glass-btn grid h-7 w-7 shrink-0 place-items-center rounded-full"
              >
                <RefreshCw size={12} strokeWidth={1.6} />
              </button>
            )}
          </div>
          <span className="p1-bubble-trail" aria-hidden="true">
            <span className="p1-trail-dot h-1.5 w-1.5" />
            <span className="p1-trail-dot h-1 w-1 opacity-75" />
          </span>
        </div>
      )}
    </div>
  )
}
