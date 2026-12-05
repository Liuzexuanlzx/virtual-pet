import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ArrowRight, BookOpen, Cookie, Heart, MessageCircle, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import OnlinePark from '../components/OnlinePark'
import ParkPuzzle from '../components/ParkPuzzle'
import ParkStage3D from '../components/ParkStage3D'
import { usePet } from '../lib/store'
import { createUuid } from '../lib/uuid'
import { playSound } from '../lib/sound'
import { useCarePreferences } from '../lib/care-preferences'
import { useTranslation } from '../lib/i18n'
import { rememberMoment } from '../lib/memoryEngine'
import { continueParkConversation } from '../lib/parkConversation'
import { derivePetWellbeing } from '../world/petWellbeing'
import {
  buildArrivalDialogue,
  buildCompletionDialogue,
  buildPlayingDialogue,
  buildReadyDialogue,
  buildRefusalDialogue,
  buildTreatAcceptedDialogue,
  derivePersonalityArchetype,
  PARK_ACTIVITIES,
  PARK_FRIENDS,
  PARK_SCENES,
  type GalgameLine,
  type ParkActivity,
  type ParkPhase,
  type ParkSceneId,
} from '../lib/parkGalgame'

export default function ParkDate() {
  const tr = useTranslation()
  const nav = useNavigate()
  const { state, update, setBond, welcome, addMemory } = usePet()
  const preferences = useCarePreferences()
  const wellbeing = derivePetWellbeing(state)

  const [sceneId, setSceneId] = useState<ParkSceneId>('spring-art-studio')
  const [friendName, setFriendName] = useState<string>('Luna')
  const [phase, setPhase] = useState<ParkPhase>('idle')
  const [activeActivity, setActiveActivity] = useState<ParkActivity | null>(null)
  const [lastMemoryId, setLastMemoryId] = useState<string | null>(null)
  const [puzzle, setPuzzle] = useState<string | null>(null)
  const [puzzleDone, setPuzzleDone] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)
  const [chat, setChat] = useState<{ history: GalgameLine[]; choices: string[]; source: 'ai' | 'offline' } | null>(null)
  const [draftReply, setDraftReply] = useState('')
  const chatRequest = useRef<AbortController | null>(null)

  const sceneInfo = useMemo(() => PARK_SCENES.find(s => s.id === sceneId) ?? PARK_SCENES[0], [sceneId])
  const friend = useMemo(() => PARK_FRIENDS.find(f => f.name === friendName) ?? PARK_FRIENDS[0], [friendName])
  const archetype = useMemo(() => derivePersonalityArchetype(state.custom.traits), [state.custom.traits])
  const bond = state.bonds[friend.name] ?? 0
  const hasWelcomed = Boolean(state.welcomed[friend.name])

  // Galgame script queue & typewriter reveal state
  const [script, setScript] = useState<GalgameLine[]>(() =>
    buildArrivalDialogue(state.custom, PARK_FRIENDS[0], PARK_SCENES[0], state.bonds.Luna ?? 60),
  )
  const [lineIndex, setLineIndex] = useState(0)
  const [typedLen, setTypedLen] = useState(0)
  const playTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const currentLine = script[Math.min(lineIndex, Math.max(0, script.length - 1))]
  const fullText = currentLine?.text ?? ''
  const isTyping = typedLen < fullText.length

  const showScript = (lines: GalgameLine[]) => {
    setScript(lines)
    setLineIndex(0)
    setTypedLen(0)
  }

  const resetConversation = () => {
    chatRequest.current?.abort()
    chatRequest.current = null
    setAiBusy(false)
    setChat(null)
    setDraftReply('')
  }

  const startScript = (lines: GalgameLine[]) => {
    resetConversation()
    showScript(lines)
  }

  useEffect(() => {
    if (state.motion || state.quiet) {
      setTypedLen(fullText.length)
      return
    }
    if (typedLen >= fullText.length) return
    const timer = window.setTimeout(() => setTypedLen(n => Math.min(fullText.length, n + 2)), 22)
    return () => window.clearTimeout(timer)
  }, [typedLen, fullText, state.motion, state.quiet])

  useEffect(() => () => {
    if (playTimerRef.current) clearTimeout(playTimerRef.current)
    chatRequest.current?.abort()
  }, [])

  const switchFriend = (name: string) => {
    if (phase === 'playing') return
    const nextFriend = PARK_FRIENDS.find(f => f.name === name) ?? PARK_FRIENDS[0]
    setFriendName(nextFriend.name)
    setPhase('idle')
    setActiveActivity(null)
    setLastMemoryId(null)
    startScript(buildArrivalDialogue(state.custom, nextFriend, sceneInfo, state.bonds[nextFriend.name] ?? 0))
  }

  const switchScene = (id: ParkSceneId) => {
    const nextScene = PARK_SCENES.find(s => s.id === id) ?? PARK_SCENES[0]
    setSceneId(nextScene.id)
    if (phase !== 'playing') {
      startScript(buildArrivalDialogue(state.custom, friend, nextScene, bond))
    }
  }

  const advanceDialogue = () => {
    if (isTyping) {
      setTypedLen(fullText.length)
      return
    }
    if (lineIndex < script.length - 1) {
      setLineIndex(i => i + 1)
      setTypedLen(0)
    }
  }

  const inviteFriend = () => {
    playSound(preferences.interactionSounds, state.quiet, 'play')
    if (friend.shyFirstVisit && !hasWelcomed) {
      setPhase('declined')
      startScript(buildRefusalDialogue(state.custom, friend))
      return
    }
    setPhase('ready')
    startScript(buildReadyDialogue(state.custom, friend))
  }

  const offerTreat = () => {
    const nextBond = setBond(friend.name, 5)
    welcome(friend.name)
    playSound(preferences.interactionSounds, state.quiet, 'feed')
    toast(`${friend.name} loved the treat! Friendship +5 (${nextBond}%).`)
    setPhase('ready')
    startScript(buildTreatAcceptedDialogue(state.custom, friend))
  }

  const giveSpace = () => {
    setPhase('idle')
    toast(`Gave ${friend.name} some space. Friendship stays at ${bond}%.`)
    startScript(buildArrivalDialogue(state.custom, friend, sceneInfo, bond))
  }

  const completeActivity = (act: ParkActivity) => {
    if (playTimerRef.current) {
      clearTimeout(playTimerRef.current)
      playTimerRef.current = null
    }
    const nextBond = setBond(friend.name, act.gain)
    const id = createUuid()
    addMemory({
      id,
      when: new Date().toISOString(),
      activity: act.memoryTitle,
      friend: friend.name,
      petName: state.custom.name,
      gain: act.gain,
      diary: false,
      note: '',
      scene: sceneInfo.label,
      petProfile: structuredClone(state.custom),
    })
    rememberMoment({
      text: `${state.custom.name} and ${friend.name} enjoyed ${act.label.toLowerCase()} together at ${sceneInfo.label}.`,
      category: 'playful',
      weight: 4,
      source: 'world',
    })
    setLastMemoryId(id)
    setActiveActivity(null)
    setPhase('completed')
    playSound(preferences.interactionSounds, state.quiet, 'play')
    toast(`Bond +${act.gain} with ${friend.name}! Now at ${nextBond}%.`)
    startScript(buildCompletionDialogue(state.custom, friend, act, nextBond))
  }

  const startActivity = (act: ParkActivity) => {
    setActiveActivity(act)
    setPhase('playing')
    playSound(preferences.interactionSounds, state.quiet, 'play')
    startScript(buildPlayingDialogue(state.custom, friend, act, sceneInfo))
    playTimerRef.current = setTimeout(() => completeActivity(act), 4600)
  }

  const cancelActivity = () => {
    if (playTimerRef.current) {
      clearTimeout(playTimerRef.current)
      playTimerRef.current = null
    }
    setActiveActivity(null)
    setPhase('ready')
    toast('Activity cancelled — no memory was recorded.')
    startScript(buildReadyDialogue(state.custom, friend))
  }

  const talk = async (reply = '') => {
    if (chatRequest.current || phase === 'playing') return
    const request = new AbortController()
    chatRequest.current = request
    const message = reply.trim()
    const history = message ? chat?.history ?? [] : []
    setAiBusy(true)
    setDraftReply('')
    try {
      const signal = AbortSignal.any([request.signal, AbortSignal.timeout(20000)])
      const turn = await continueParkConversation({ pet: state.custom, friend, scene: sceneInfo, bond }, history, message, signal)
      if (request.signal.aborted) return
      const lines: GalgameLine[] = []
      if (message) {
        lines.push({
          speaker: 'pet',
          speakerName: state.custom.name,
          mood: archetype.highEnergy ? 'Excited' : 'Warm',
          text: message,
        })
      }
      lines.push({ speaker: 'friend', speakerName: friend.name, mood: turn.mood, text: turn.reply })
      showScript(lines)
      setChat({ history: [...history, ...lines].slice(-8), choices: turn.choices, source: turn.source })
    } finally {
      if (chatRequest.current === request) {
        chatRequest.current = null
        setAiBusy(false)
      }
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div>
          <h1 className="font-display text-[22px] leading-tight md:text-[26px]">{tr('Sunny Park · Playdate')}</h1>
          <p className="mt-0.5 text-[12px] text-muted-foreground">
            Pick one of the 5 scenic cottages for your desktop companion, or chat with a friend.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/customize" className="neu-btn-ghost h-8 px-3.5 text-[11px]">
            <Sparkles size={12} /> {archetype.title} · {archetype.badge}
          </Link>
          <Link to="/world" className="neu-btn-ghost h-8 px-3.5 text-[11px]">
            {tr('Back to the shared meadow')}
          </Link>
        </div>
      </div>

      {/* Main 2-column playdate layout */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Scenic cottage stage */}
        <section className="card-soft overflow-hidden p-0">
          {/* Scene switcher bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/70 bg-white/55 px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Park scenic cottages">
              {PARK_SCENES.map(s => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={s.id === sceneId}
                  onClick={() => switchScene(s.id)}
                  className={`rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition ${
                    s.id === sceneId ? 'ui-gradient-cta text-white shadow-sm' : 'bg-white/70 text-muted-foreground hover:bg-white hover:text-foreground'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative h-[min(500px,calc(100dvh-250px))] min-h-[390px]">
            <ParkStage3D
              key={sceneId}
              playerCustom={state.custom}
              friend={friend}
              line={currentLine}
              onFriendPet={() => { if (!chat) void talk() }}
              sceneInfo={sceneInfo}
              mood={wellbeing.mood}
              sleeping={wellbeing.sleeping}
              playing={phase === 'playing'}
              reduced={state.motion || state.quiet}
              className="h-full w-full"
            />
          </div>
        </section>

        {/* Friend and activity controls outside the exhibit */}
        <aside className="flex flex-col gap-4">
            {currentLine && (
              <button
                type="button"
                data-testid="galgame-dialogue-box"
                onClick={advanceDialogue}
                className="card-soft block w-full p-4 text-left transition hover:bg-[#fffaf4]"
              >
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`rounded-full px-3 py-0.5 text-[11px] font-bold text-white shadow-sm ${
                      currentLine.speaker === 'pet' ? 'ui-gradient-cta' : 'ui-gradient-sec'
                    }`}>
                      {currentLine.speakerName}
                    </span>
                    <span className="rounded-full bg-black/5 px-2.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                      {currentLine.mood}
                    </span>
                    {currentLine.speaker === 'pet' && (
                      <span className="hidden text-[10px] text-muted-foreground sm:inline">
                        · {archetype.title}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-medium text-muted-foreground">
                    {lineIndex + 1}/{script.length}{isTyping ? ' · Tap to finish' : lineIndex < script.length - 1 ? ' · Next line ▸' : ''}
                  </span>
                </div>
                <p className="min-h-[40px] text-[13.5px] leading-relaxed text-foreground">
                  {fullText.slice(0, typedLen)}
                  {isTyping && <span className="ml-0.5 inline-block h-3.5 w-1 animate-pulse bg-[#ff7c6e] align-middle" />}
                </p>
              </button>
            )}
          <section className="card-soft space-y-2 p-4" aria-label="Pet conversation">
            {aiBusy && <p className="text-xs text-muted-foreground" role="status">{friend.name} is thinking…</p>}
            {!chat && !aiBusy && (
              <button type="button" className="btn-ghost w-full" disabled={phase === 'playing'} onClick={() => void talk()}>
                <MessageCircle size={14} /> Talk with {friend.name}
              </button>
            )}
            {chat && !aiBusy && lineIndex === script.length - 1 && !isTyping && (
              <>
                <p className="text-xs font-semibold">Reply as {state.custom.name}</p>
                {chat.choices.map(choice => (
                  <button key={choice} type="button" className="neu-card block w-full px-3 py-2 text-left text-xs" onClick={() => void talk(choice)}>{choice}</button>
                ))}
                <form className="flex gap-2" onSubmit={event => { event.preventDefault(); if (draftReply.trim()) void talk(draftReply) }}>
                  <input aria-label="Write your own reply" placeholder="Write your own reply" className="neu-inset min-w-0 flex-1 rounded-xl px-3 py-2 text-xs" maxLength={180} value={draftReply} onChange={event => setDraftReply(event.target.value)} />
                  <button className="btn-ghost px-3" type="submit" disabled={!draftReply.trim()}>Send</button>
                </form>
                {chat.source === 'offline' && <p className="text-[10px] text-muted-foreground">Offline dialogue</p>}
              </>
            )}
          </section>
          {/* Friend picker */}
          <div className="card-soft p-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Choose a friend</p>
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              {PARK_FRIENDS.map(f => {
                const selected = f.name === friend.name
                return (
                  <button
                    key={f.name}
                    type="button"
                    disabled={phase === 'playing'}
                    onClick={() => switchFriend(f.name)}
                    className={`rounded-2xl p-2.5 text-left transition ${
                      selected ? 'neu-inset ui-accent-text ring-2 ring-primary/45' : 'neu-card hover:-translate-y-0.5'
                    }`}
                  >
                    <span className="block text-[12px] font-bold">{f.name}</span>
                    <span className="mt-0.5 block text-[10px] text-muted-foreground">{state.bonds[f.name] ?? 0}%</span>
                  </button>
                )
              })}
            </div>
            <p className="mt-3 text-[11.5px] leading-relaxed text-muted-foreground">
              <strong className="text-foreground">{friend.name}</strong> ({friend.personalityTag}) — {friend.bio}
            </p>
          </div>

          {/* Galgame Actions & Phase Controls */}
          <div className="card-soft space-y-3 p-4" data-testid="park-phase-panel">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                {phase === 'idle' ? 'Playdate choices'
                  : phase === 'declined' ? 'Handle shy moment'
                    : phase === 'ready' ? 'Pick an activity'
                      : phase === 'playing' ? 'Playing together...'
                        : 'Playdate complete!'}
              </p>
              <span className="ui-accent-text text-[11px] font-semibold">Bond {bond}%</span>
            </div>

            {phase === 'idle' && (
              <div className="space-y-2">
                <button type="button" onClick={inviteFriend} className="btn-ink w-full">
                  <Heart size={14} /> Invite {friend.name} to play
                </button>
              </div>
            )}

            {phase === 'declined' && (
              <div className="space-y-2">
                <button type="button" onClick={offerTreat} className="btn-ink w-full">
                  <Cookie size={14} /> Offer a treat · +5 friendship
                </button>
                <button type="button" onClick={giveSpace} className="btn-ghost w-full">
                  Give {friend.name} some space
                </button>
              </div>
            )}

            {phase === 'ready' && (
              <div className="space-y-2">
                {PARK_ACTIVITIES.map(act => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => startActivity(act)}
                    className="neu-card flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-left transition hover:-translate-y-0.5"
                  >
                    <span>
                      <strong className="block text-[12px]">{act.label}</strong>
                      <span className="text-[10.5px] text-muted-foreground">{act.shortDesc}</span>
                    </span>
                    <span className="ui-accent-pill rounded-full px-2.5 py-0.5 text-[10px] font-semibold">+{act.gain}</span>
                  </button>
                ))}
                <button type="button" onClick={() => setPhase('idle')} className="btn-ghost w-full text-[11.5px]">
                  Not now
                </button>
              </div>
            )}

            {phase === 'playing' && activeActivity && (
              <div className="space-y-2.5">
                <div className="neu-inset rounded-2xl p-3 text-[12px] text-foreground">
                  {state.custom.name} &amp; {friend.name} are enjoying <strong>{activeActivity.label.toLowerCase()}</strong>!
                </div>
                <button type="button" onClick={() => completeActivity(activeActivity)} className="btn-ink w-full">
                  Finish &amp; celebrate · +{activeActivity.gain} friendship
                </button>
                <button type="button" onClick={cancelActivity} className="btn-ghost w-full text-[11.5px]">
                  Cancel activity
                </button>
              </div>
            )}

            {phase === 'completed' && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => nav('/memories', { state: lastMemoryId ? { diaryFor: lastMemoryId } : null })}
                  className="btn-ink w-full"
                >
                  <BookOpen size={14} /> Write in diary <ArrowRight size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPhase('idle')
                    toast(`Kept friendship at ${bond}%.`)
                  }}
                  className="btn-ghost w-full text-[11.5px]"
                >
                  Skip diary · keep friendship
                </button>
              </div>
            )}
          </div>

          {/* Personality trait readout */}
          <div className="card-soft p-4">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Personality engine</p>
              <Link to="/customize" className="ui-accent-text text-[10.5px] font-semibold hover:underline">Tune sliders ↗</Link>
            </div>
            <p className="mt-1.5 text-[13px] font-bold text-foreground">{archetype.title}</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{archetype.styleHint}</p>
            <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-[10.5px] text-muted-foreground">
              <span className="neu-inset rounded-xl px-2.5 py-1">Energy · <strong className="text-foreground">{state.custom.traits[0]}</strong></span>
              <span className="neu-inset rounded-xl px-2.5 py-1">Social · <strong className="text-foreground">{state.custom.traits[1]}</strong></span>
              <span className="neu-inset rounded-xl px-2.5 py-1">Curious · <strong className="text-foreground">{state.custom.traits[2]}</strong></span>
              <span className="neu-inset rounded-xl px-2.5 py-1">Indep. · <strong className="text-foreground">{state.custom.traits[3]}</strong></span>
            </div>
          </div>
        </aside>
      </div>

      {/* Preserved secondary Park Puzzle & Online Park features from origin/main */}
      <details className="card-soft p-4">
        <summary className="cursor-pointer text-[12px] font-semibold text-muted-foreground hover:text-foreground">
          Cooperative park puzzle &amp; online visit tools
        </summary>
        <div className="mt-4 space-y-5">
          <div className="space-y-3">
            <h2 className="font-display text-xl">{tr('Puzzle with a friend')}</h2>
            {puzzle ? (
              <>
                <ParkPuzzle key={puzzle} onFinish={() => {
                  const when = new Date().toISOString()
                  update(saved => {
                    if (saved.memories.some(memory => memory.id === puzzle)) return saved
                    const before = saved.bonds[friend.name] ?? 0
                    const gain = Math.min(10, 100 - before)
                    saved.bonds[friend.name] = before + gain
                    saved.memories.push({ id: puzzle, when, activity: 'Cooperative puzzle', friend: friend.name, petName: saved.custom.name, gain, diary: false, note: '', scene: sceneInfo.label, petProfile: structuredClone(saved.custom) })
                    return saved
                  })
                  playSound(preferences.interactionSounds, state.quiet, 'play')
                  setPuzzle(null)
                  setPuzzleDone(true)
                }} />
                <button className="btn-ghost" onClick={() => setPuzzle(null)}>{tr('Cancel puzzle')}</button>
              </>
            ) : (
              <button className="btn-ink" onClick={() => { setPuzzleDone(false); setPuzzle(createUuid()) }}>{tr('Start puzzle')}</button>
            )}
            {puzzleDone && <p role="status" className="text-xs text-muted-foreground">{tr('Puzzle complete. Memory saved.')}</p>}
          </div>
          <div className="border-t border-border/60 pt-4"><OnlinePark /></div>
        </div>
      </details>
    </div>
  )
}
