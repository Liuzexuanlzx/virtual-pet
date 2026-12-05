import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { KeyRound, LoaderCircle, MessageCircleHeart, Send, Sparkles, X } from 'lucide-react'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import AiSwitchCard from '@/components/AiSwitchCard'
import {
  AI_PROVIDER_PRESETS,
  CARE_EVENT,
  describePetPersonality,
  generatePetMessage,
  makeChatMessage,
  readAiConfig,
  readPetChatHistory,
  subscribeAiConfig,
  subscribePetChat,
  writePetChatHistory,
  type AiCompanionConfig,
  type PetChatMessage,
  type PetChatTrigger,
  type PetContextSnapshot,
} from '@/lib/aiProvider'
import { maybeExtractMemoryFromChat } from '@/lib/memoryEngine'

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
  const [setupOpen, setSetupOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [bubbleHidden, setBubbleHidden] = useState(false)
  const busyRef = useRef(false)
  const petRef = useRef(pet)
  const configRef = useRef(config)
  const historyRef = useRef(history)
  const chatScrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    petRef.current = pet
    configRef.current = config
    historyRef.current = history
  }, [pet, config, history])

  useEffect(() => {
    if (!drawerOpen || !chatScrollRef.current) return
    chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight
  }, [drawerOpen, history.length])

  useEffect(() => subscribeAiConfig(setConfig), [])
  useEffect(() => subscribePetChat(setHistory), [])

  const triggerPetLine = useCallback(async (
    trigger: PetChatTrigger,
    detail?: string,
    overrideConfig?: AiCompanionConfig,
  ) => {
    const activeConfig = overrideConfig || configRef.current
    if (!activeConfig.apiKey.trim()) return
    if (busyRef.current && trigger === 'proactive') return
    if (petRef.current.sleeping && trigger === 'proactive') return

    busyRef.current = true
    setSending(true)
    const personaLabel = describePetPersonality(petRef.current.custom.traits)
    const result = await generatePetMessage({
      config: activeConfig,
      pet: petRef.current,
      history: historyRef.current,
      trigger,
      detail,
    })
    busyRef.current = false
    setSending(false)

    if (result.ok && result.text) {
      const nextMsg = makeChatMessage('pet', result.text, trigger, personaLabel)
      const updated = writePetChatHistory([...historyRef.current, nextMsg])
      setHistory(updated)
      setBubbleHidden(false)
    } else if (trigger === 'reply' && result.error) {
      toast.error(result.error)
    }
  }, [])

  // Initial greeting when entering cottage with a configured key (if history is empty or older than 2 minutes)
  useEffect(() => {
    if (!config.apiKey.trim() || !config.proactiveEnabled || pet.sleeping) return
    const lastTs = history[history.length - 1]?.ts ?? 0
    if (Date.now() - lastTs < 120_000) return
    const timer = window.setTimeout(() => {
      void triggerPetLine('greeting')
    }, 1800)
    return () => window.clearTimeout(timer)
  }, [config.apiKey, config.proactiveEnabled, pet.sleeping, history, triggerPetLine])

  // Periodic proactive cottage messages while active in the room
  useEffect(() => {
    if (!config.apiKey.trim() || !config.proactiveEnabled) return
    const intervalMs = Math.max(20, config.intervalSeconds) * 1000
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return
      if (petRef.current.sleeping) return
      const lastTs = historyRef.current[historyRef.current.length - 1]?.ts ?? 0
      if (Date.now() - lastTs < intervalMs * 0.7) return
      void triggerPetLine('proactive')
    }, intervalMs)
    return () => window.clearInterval(timer)
  }, [config.apiKey, config.proactiveEnabled, config.intervalSeconds, triggerPetLine])

  // Immediate reaction when feeding, petting, resting, waking, or decorating in My room
  useEffect(() => {
    const onCareEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ trigger: PetChatTrigger; detail?: string }>).detail
      if (!detail || !configRef.current.apiKey.trim()) return
      void triggerPetLine(detail.trigger, detail.detail)
    }
    window.addEventListener(CARE_EVENT, onCareEvent)
    return () => window.removeEventListener(CARE_EVENT, onCareEvent)
  }, [triggerPetLine])

  const sendUserReply = async () => {
    const clean = draft.trim()
    if (!clean) return
    if (!config.apiKey.trim()) {
      setSetupOpen(true)
      return
    }
    setDraft('')
    maybeExtractMemoryFromChat(clean, petRef.current.custom.name)
    const userMessage = makeChatMessage('user', clean, 'reply')
    const nextHistory = writePetChatHistory([...historyRef.current, userMessage])
    setHistory(nextHistory)
    historyRef.current = nextHistory
    await triggerPetLine('reply', clean)
  }

  const latestPetMessage = [...history].reverse().find(item => item.role === 'pet')
  const personalitySummary = describePetPersonality(pet.custom.traits)
  const connected = Boolean(config.apiKey.trim())

  return (
    <>
      <div className="relative">
        {stage}
        {/* Live speech bubble inside the cottage stage */}
        {connected && !hideBubble && !bubbleHidden && (latestPetMessage || sending) && (
          <div
            className="neu-card pointer-events-auto absolute bottom-3 left-3 z-30 max-w-[min(420px,calc(100%-24px))] rounded-[22px] p-3.5 pr-4 transition-all"
            data-testid="pet-proactive-bubble"
          >
            <div className="flex items-start gap-2.5">
              <span className="ui-gradient-cta mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl">
                {sending ? <LoaderCircle size={14} className="animate-spin" /> : <MessageCircleHeart size={14} />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-foreground">{pet.custom.name}</span>
                  <span className="ui-accent-pill rounded-full px-2 py-0.5 text-[9.5px] font-semibold">
                    {personalitySummary}
                  </span>
                </div>
                <p className="mt-1 text-[12px] leading-relaxed text-foreground/90">
                  {sending && !latestPetMessage ? `${pet.custom.name} is thinking...` : latestPetMessage?.text}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(true)}
                    className="ui-gradient-sec rounded-full px-3 py-1 text-[10px] font-semibold transition hover:brightness-105"
                  >
                    Reply &amp; history
                  </button>
                  <button
                    type="button"
                    onClick={() => void triggerPetLine('proactive')}
                    disabled={sending}
                    className="text-[10px] font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
                  >
                    Say something new
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBubbleHidden(true)}
                aria-label="Minimize pet message"
                className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-white/70 hover:text-foreground"
              >
                <X size={12} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Compact bar docked right under the cottage header */}
      <div className="ui-shell-header border-t border-white/65 px-5 py-3" data-testid="cottage-ai-bar">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${connected ? 'bg-[#14b8a6] shadow-[0_0_8px_#14b8a6]' : 'bg-[#94a3b8]'}`} />
            <div className="min-w-0">
              <p className="truncate text-[11.5px] font-semibold text-foreground">
                {connected
                  ? `${AI_PROVIDER_PRESETS[config.provider].label} connected · ${personalitySummary}`
                  : `Let ${pet.custom.name} talk first in the cottage`}
              </p>
              <p className="truncate text-[10.5px] text-muted-foreground">
                {connected
                  ? (latestPetMessage ? latestPetMessage.text : 'Proactive companion messages are active.')
                  : 'Paste a DeepSeek or OpenAI API key once — no manual config needed.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {connected && (
              <button
                type="button"
                onClick={() => setDrawerOpen(open => !open)}
                className="neu-btn-ghost h-8 px-3 text-[11px]"
                data-testid="cottage-chat-toggle"
              >
                <MessageCircleHeart size={13} />
                {drawerOpen ? 'Hide chat' : `Chat (${history.length})`}
              </button>
            )}
            <button
              type="button"
              onClick={() => setSetupOpen(true)}
              className={connected ? 'neu-btn-ghost h-8 px-3 text-[11px]' : 'neu-btn-primary h-8 px-3.5 text-[11px]'}
              data-testid="cottage-ai-setup-btn"
            >
              <KeyRound size={12} />
              {connected ? 'API Setup' : 'Paste API Key'}
            </button>
          </div>
        </div>

        {drawerOpen && connected && (
          <div className="neu-inset mt-3 rounded-[20px] p-3.5" data-testid="cottage-chat-drawer">
            <div ref={chatScrollRef} className="max-h-[220px] space-y-2.5 overflow-y-auto px-1 py-1">
              {history.length === 0 ? (
                <p className="py-4 text-center text-[11.5px] text-muted-foreground">
                  Waiting for {pet.custom.name} to say hello, or send the first message below.
                </p>
              ) : (
                history.map(item => (
                  <div
                    key={item.id}
                    className={`flex ${item.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-[12px] leading-relaxed ${
                        item.role === 'user'
                          ? 'ui-gradient-cta'
                          : 'bg-white/85 text-foreground shadow-[3px_3px_8px_var(--ui-shadow-dark),-3px_-3px_8px_var(--ui-shadow-light)]'
                      }`}
                    >
                      {item.role === 'pet' && item.personaLabel && (
                        <span className="ui-accent-2-text mb-0.5 block text-[9.5px] font-semibold uppercase tracking-[0.12em]">
                          {pet.custom.name} · {item.personaLabel}
                        </span>
                      )}
                      {item.text}
                    </div>
                  </div>
                ))
              )}
            </div>

            <form
              className="mt-3 flex items-center gap-2"
              onSubmit={event => {
                event.preventDefault()
                void sendUserReply()
              }}
            >
              <input
                type="text"
                value={draft}
                onChange={event => setDraft(event.target.value)}
                placeholder={`Reply to ${pet.custom.name}...`}
                aria-label={`Message ${pet.custom.name}`}
                className="h-10 flex-1 rounded-full border border-white/85 bg-[#f7f9fd] px-4 text-[12px] text-foreground outline-none focus:border-[#5E8BFF]"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="neu-btn-primary h-10 px-4 text-[11.5px]"
                data-testid="cottage-chat-send"
              >
                {sending ? <LoaderCircle size={13} className="animate-spin" /> : <Send size={13} />}
                Send
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Zero-manual-config CC-Switch modal right inside My room */}
      <Dialog open={setupOpen} onOpenChange={setSetupOpen}>
        <DialogContent className="neu-card max-h-[88vh] overflow-y-auto rounded-[26px] border-white/80 sm:max-w-[720px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[22px] font-semibold tracking-tight">
              <Sparkles size={18} className="ui-accent-text" />
              Connect AI Companion
            </DialogTitle>
            <DialogDescription className="text-[12px] text-muted-foreground">
              Paste a DeepSeek or OpenAI key once. {pet.custom.name} will greet you and send proactive cottage messages following the personality you set in Customize.
            </DialogDescription>
          </DialogHeader>
          <AiSwitchCard
            compact
            onConfigured={next => {
              if (next.apiKey && !petRef.current.sleeping) {
                void triggerPetLine('greeting', undefined, next)
              }
            }}
            onNavigateCustomize={() => setSetupOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </>
  )
}
