import { useState } from 'react'
import { useNavigate } from 'react-router'
import { BookOpen, Check, Heart, Leaf, Music, Volleyball, House, Tent, Flower2, Moon, MapPin, Sparkles, Feather, CircleDot } from 'lucide-react'
import { toast } from 'sonner'
import PetCanvas from '../components/PetCanvas'
import PlayBackdrop, { PLAY_PLACES, type PlayPlace } from '../components/PlayBackdrop'
import { usePet } from '../lib/store'
import { FRIENDS, accessoryPositionFor, type Accessory, type Memory } from '../types/pet'

type Phase = 'idle' | 'declined' | 'ready' | 'playing' | 'completed'
const PLAY_ACTIVITIES = [
  { name: 'Play ball', description: 'Roll the ball back and forth', icon: Volleyball, tone: 'text-clay', toy: 'ball' },
  { name: 'Chase bubbles', description: 'Pop a few floating bubbles', icon: Sparkles, tone: 'text-mist', toy: 'bubbles' },
  { name: 'Feather chase', description: 'Take turns chasing a feather', icon: Feather, tone: 'text-sage', toy: 'feather' },
  { name: 'Roll yarn', description: 'Share a soft ball of yarn', icon: CircleDot, tone: 'text-clay', toy: 'yarn' },
  { name: 'Sing together', description: 'Make up a little duet', icon: Music, tone: 'text-butter', toy: 'song' },
] as const

export default function Park() {
  const { state, setBond, welcome, addMemory } = usePet()
  const nav = useNavigate()
  const [friend, setFriend] = useState('Luna')
  const [phase, setPhase] = useState<Phase>('idle')
  const [pending, setPending] = useState<Memory | null>(null)
  const [place, setPlace] = useState<PlayPlace>(() => {
    try { const saved=localStorage.getItem('momo-play-place'); return PLAY_PLACES.some(p=>p.id===saved) ? saved as PlayPlace : 'garden' } catch { return 'garden' }
  })
  const location = PLAY_PLACES.find(p => p.id === place)!
  const placeIcons = {garden: Leaf, room: House, lake: Tent, greenhouse: Flower2, terrace: Moon}
  const LocationIcon = placeIcons[place]
  const bond = state.bonds[friend] ?? 0
  const playing = phase === 'playing'
  const activity = PLAY_ACTIVITIES.find(item => item.name === pending?.activity)

  const invite = () => setPhase(friend === 'Luna' && !state.welcomed.Luna ? 'declined' : 'ready')
  const treat = () => {
    const before = bond
    setBond(friend, 5)
    welcome(friend)
    setPhase('idle')
    toast(`${friend} feels at ease. Friendship ${before} → ${Math.min(100, before + 5)}. Invite again when you’re ready.`)
  }
  const start = (activity: string) => {
    setPending({ id: '', when: '', activity, friend, petName: state.custom.name, gain: 0, diary: false, note: '' })
    setPhase('playing')
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  const finish = () => {
    if (!pending) return
    const gain = setBond(friend, 10)
    const m: Memory = { ...pending, id: Date.now().toString(36), when: new Date().toISOString(), gain }
    addMemory(m)
    setPending(m)
    setPhase('completed')
    toast('Activity complete. Friendship and activity saved.')
  }
  const reset = () => { setPhase('idle'); setPending(null) }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="kicker mb-3">A little further from home</p>
          <h1 className="font-display text-[38px] leading-[1.05] md:text-[46px]">Good company<br />grows here.</h1>
          <p className="mt-3 text-[13.5px] text-muted-foreground">Say hello, share a moment, and make a memory.</p>
        </div>
        <span className="hidden items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-[11px] text-muted-foreground sm:inline-flex">
          <LocationIcon size={13} /> {location.name}
        </span>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div>
          <section data-reduced={state.motion || state.quiet} className="play-stage card-soft relative h-[400px] overflow-hidden md:h-[460px]" aria-label={`${location.name} with your companion and ${friend}`}>
            <PlayBackdrop place={place} />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/5 via-transparent to-black/10" />
            <span className="absolute left-5 top-5 z-10 flex items-center gap-2 rounded-full border border-white/70 bg-white/90 px-4 py-2 text-[11px] text-[#4b5146] shadow-sm backdrop-blur">
              <LocationIcon size={13} /> {location.name} · {location.mood}
            </span>
            {/* two companions */}
            <div aria-hidden="true" className="pointer-events-none absolute bottom-[15%] left-[21%] h-[6%] w-[19%] rounded-[50%] bg-[#353e28]/25 blur-md" />
            <div aria-hidden="true" className="pointer-events-none absolute bottom-[15%] right-[21%] h-[6%] w-[19%] rounded-[50%] bg-[#353e28]/25 blur-md" />
            <PetCanvas custom={state.custom} mood={playing ? 'excited' : 'happy'} reduced={state.motion || state.quiet} mode="spin"
              groundShadow={false} cameraZoom={0.87} className="absolute bottom-[7%] left-[11%] top-[28%] w-[38%]" label={state.custom.name} />
            <PetCanvas custom={{ name: friend, pronouns: 'they / them', traits: [50, 50, 50, 50], accessoryPos: accessoryPositionFor(FRIENDS[friend].species, FRIENDS[friend].accessory as Exclude<Accessory, 'None'>), size: 0.92, ...FRIENDS[friend] }}
              mood={playing ? 'excited' : 'happy'} reduced={state.motion || state.quiet} mode="spin"
              groundShadow={false} cameraZoom={0.87} className="absolute bottom-[7%] right-[11%] top-[28%] w-[38%]" label={friend} />
            {playing && activity?.toy === 'bubbles' && <div aria-hidden="true" className="pointer-events-none absolute bottom-[27%] left-1/2 z-10 h-20 w-24 -translate-x-1/2 animate-[bubble-drift_2.4s_ease-in-out_infinite_alternate]"><i className="absolute bottom-0 left-2 h-5 w-5 rounded-full border border-white/90 bg-sky-200/55 shadow-sm"/><i className="absolute bottom-6 left-11 h-7 w-7 rounded-full border border-white/90 bg-emerald-100/55 shadow-sm"/><i className="absolute bottom-1 right-1 h-4 w-4 rounded-full border border-white/90 bg-pink-200/60 shadow-sm"/><i className="absolute right-7 top-0 h-3 w-3 rounded-full border border-white/90 bg-white/50"/></div>}
            {playing && activity && activity.toy !== 'bubbles' && activity.toy !== 'song' && (
              <span aria-hidden="true" className={`absolute bottom-[25%] left-1/2 z-10 -translate-x-1/2 ${activity.toy === 'ball' ? 'animate-[roll_1.2s_ease-in-out_infinite_alternate]' : activity.toy === 'feather' ? 'animate-[feather-dance_1.5s_ease-in-out_infinite_alternate]' : 'animate-[yarn-bounce_1.1s_ease-in-out_infinite_alternate]'}`}>
                {activity.toy === 'yarn' ? <svg width="56" height="50" viewBox="0 0 64 56"><path d="M33 42c13 0 9 12 22 8" fill="none" stroke="#b47669" strokeWidth="3" strokeLinecap="round"/><circle cx="28" cy="26" r="21" fill="#dba594" stroke="#a66e61" strokeWidth="2"/><path d="M10 15c12 3 25 15 30 27M8 24c10 0 22 10 27 21M17 8c13 5 23 17 28 28M11 38C13 20 29 9 38 9M19 45C20 26 32 15 46 18M29 47c0-12 9-23 19-24" fill="none" stroke="#b47669" strokeWidth="2" strokeLinecap="round"/></svg> : <activity.icon size={activity.toy === 'feather' ? 46 : 40} strokeWidth={1.5} className={activity.tone} />}
              </span>
            )}
            {playing && activity?.toy === 'song' && <span aria-hidden="true" className="absolute bottom-[25%] left-1/2 z-10 -translate-x-1/2 animate-[feather-dance_1.5s_ease-in-out_infinite_alternate] text-butter"><Music size={36}/><i className="absolute -right-4 -top-3 text-sm not-italic">♪</i><i className="absolute -left-4 -top-1 text-xs not-italic">♫</i></span>}
            <div className="absolute bottom-0 left-0 right-0 z-10 flex h-12 items-center justify-center gap-2 border-t border-border/60 bg-card/70 text-[11.5px] text-muted-foreground backdrop-blur">
              <Heart size={12} /> {playing ? 'A little moment in the making…' : `${state.custom.name} & ${friend} · friendship at your own pace`}
            </div>
          </section>

          <div className="mt-4 rounded-2xl border border-border bg-card p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-[12px] font-semibold"><MapPin size={14} /> Somewhere lovely, together</span>
              <span className="text-[10px] text-muted-foreground">{playing ? 'Finish your activity to travel' : 'Choose a place'}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5" role="group" aria-label="Choose a play scene">
              {PLAY_PLACES.map(p => {
                const Icon=placeIcons[p.id]
                return <button key={p.id} aria-pressed={place===p.id} disabled={playing} onClick={()=>{
                  setPlace(p.id)
                  try { localStorage.setItem('momo-play-place',p.id) } catch { /* optional persistence */ }
                }} className={`overflow-hidden rounded-xl border text-left transition-all disabled:cursor-not-allowed disabled:opacity-50 ${place===p.id?'border-sage ring-2 ring-sage/25':'border-border hover:border-sage/60'}`}>
                  <span className="relative flex h-16 items-center justify-center overflow-hidden" style={{background:`linear-gradient(145deg,${p.colors})`}}>
                    <PlayBackdrop place={p.id} />
                    <span className="relative rounded-full bg-white/80 p-2 text-[#52614c]"><Icon size={18} strokeWidth={1.5} /></span>
                    {place===p.id&&<span className="absolute right-1 top-1 rounded-full bg-sage p-0.5 text-white"><Check size={10}/></span>}
                  </span>
                  <span className="block px-2 py-2 text-[10px] font-semibold">{p.name}</span>
                </button>
              })}
            </div>
            <p role="status" className="mt-3 text-[11px] text-muted-foreground">{location.detail}</p>
          </div>

          <div className="mt-4 flex gap-2 sm:gap-3" role="group" aria-label="Choose a friend">
            {Object.entries(FRIENDS).map(([name, f]) => (
              <button key={name} disabled={playing || phase === 'completed'} aria-pressed={friend === name}
                className={`flex min-w-0 flex-1 items-center gap-1.5 rounded-2xl border bg-card p-2 text-left transition-all duration-150 disabled:opacity-60 sm:gap-3 sm:p-3 ${friend === name ? 'border-primary shadow-inner' : 'border-border hover:border-neutral-400'}`}
                onClick={() => { setFriend(name); reset() }}>
                <span className="relative h-8 w-8 shrink-0 overflow-hidden rounded-full bg-secondary sm:h-12 sm:w-12">
                  <PetCanvas custom={{ name, pronouns: 'they / them', traits: [50, 50, 50, 50], accessoryPos: accessoryPositionFor(f.species, f.accessory as Exclude<Accessory, 'None'>), size: 1, ...f }} mode="still" className="absolute -inset-x-3 -top-5 bottom-0" />
                </span>
                <span>
                  <span className="block text-[12.5px] font-semibold">{name}</span>
                  <span className="block text-[10.5px] text-muted-foreground">{state.welcomed[name] || name !== 'Luna' ? 'Ready to play' : 'A little shy'}</span>
                </span>
              </button>
            ))}
          </div>

          <div className="mt-5 flex gap-6 text-[11px] text-muted-foreground" aria-label="Social visit progress">
            {['Say hello', 'Play together', 'Keep a memory'].map((t, i) => {
              const done = (phase !== 'idle' && i === 0) || (['playing', 'completed'].includes(phase) && i === 1) || (phase === 'completed' && i === 2)
              return (
                <span key={t} className={`flex items-center gap-2 ${done ? 'text-foreground' : ''}`}>
                  <b className={`grid h-5 w-5 place-items-center rounded-full border text-[10px] font-normal ${done ? 'border-primary bg-primary text-primary-foreground' : 'border-border'}`}>{i + 1}</b>{t}
                </span>
              )
            })}
          </div>
        </div>

        {/* ——— interaction panel ——— */}
        <aside className="card-soft flex flex-col gap-4 self-start p-6" aria-live="polite">
          <div className="flex items-start justify-between">
            <div>
              <p className="kicker">Friendship with {friend}</p>
              <div className="font-display mt-2 text-[38px] leading-none">{bond}<span className="ml-1 text-[13px] text-muted-foreground">/ 100</span></div>
            </div>
            <Heart size={18} className="mt-1 text-muted-foreground" />
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-neutral-300/60" role="progressbar" aria-label={`Friendship with ${friend}`} aria-valuenow={bond} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-neutral-800 transition-all duration-500" style={{ width: `${bond}%` }} />
          </div>
          <p className="text-[11px] text-muted-foreground">Friendship grows through shared activities. Treats add 5; play adds up to 10.</p>
          <div className="h-px bg-border/70" />

          {phase === 'idle' && (
            <>
              <h2 className="font-display text-[22px] italic">A little hello?</h2>
              <p className="text-[12px] text-muted-foreground">
                {friend === 'Luna' && !state.welcomed.Luna ? 'Luna is feeling shy today. An invitation is a gentle place to start.' : `${friend} would love some company.`}
              </p>
              <button className="btn-ink w-full" onClick={invite}>Invite {friend} to play</button>
            </>
          )}
          {phase === 'declined' && (
            <>
              <h2 className="font-display text-[22px] italic">Maybe in a moment.</h2>
              <div className="rounded-xl bg-secondary/70 p-3.5 text-[12.5px] leading-relaxed">“I’m a little shy right now. Could we take it slow?”<br /><strong>— {friend}</strong></div>
              <p className="text-[11.5px] text-muted-foreground">A little treat can help {friend} feel at ease.</p>
              <button className="btn-ink w-full" onClick={treat}>Offer a treat · +5 friendship</button>
              <button className="btn-ghost w-full" onClick={reset}>Give {friend} some space</button>
            </>
          )}
          {phase === 'ready' && (
            <>
              <h2 className="font-display text-[22px] italic">Let’s make a moment.</h2>
              <p className="text-[12px] text-muted-foreground">{friend} is ready. What would you like to do together?</p>
              {PLAY_ACTIVITIES.map(a => (
                <button key={a.name} className="flex w-full items-center gap-3 rounded-2xl border border-border bg-card p-3.5 text-left transition-all duration-150 hover:border-neutral-400 hover:bg-secondary/60 active:scale-[0.99]" onClick={() => start(a.name)}>
                  <span className={`grid h-11 w-11 place-items-center rounded-xl bg-secondary ${a.tone}`}><a.icon size={19} strokeWidth={1.6} /></span>
                  <span><strong className="block text-[12.5px]">{a.name}</strong><span className="text-[11px] text-muted-foreground">{a.description} · +10 friendship</span></span>
                </button>
              ))}
              <button className="btn-ghost w-full" onClick={reset}>Not now</button>
            </>
          )}
          {phase === 'playing' && (
            <>
              <h2 className="font-display text-[22px] italic">{activity?.name ?? 'A little game.'}</h2>
              <p className="text-[12px] text-muted-foreground">{state.custom.name} & {friend} · {activity?.description ?? 'Playing together'}.</p>
              <div className="rounded-xl bg-secondary/70 p-3 text-[11.5px] text-muted-foreground">In progress · Finish when you’re ready.</div>
              <button className="btn-ink w-full" onClick={finish}>Finish activity <Check size={15} /></button>
              <button className="btn-ghost w-full" onClick={() => { setPhase('ready'); setPending(null); toast('Activity cancelled. Friendship is unchanged.') }}>Cancel activity</button>
            </>
          )}
          {phase === 'completed' && pending && (
            <>
              <h2 className="font-display text-[22px] italic">A moment well spent.</h2>
              <div className="flex items-center gap-2 rounded-xl bg-secondary p-3.5 text-[12.5px]"><Check size={15} /> {pending.activity} completed · <strong>+{pending.gain} friendship</strong></div>
              <p className="text-[11.5px] text-muted-foreground">Keep this moment in your diary, or come back to it later.</p>
              <button className="btn-ink w-full" onClick={() => { reset(); nav('/memories', { state: { diaryFor: pending.id } }) }}>Write in diary <BookOpen size={15} /></button>
              <button className="btn-ghost w-full" onClick={() => { reset(); toast('Diary note skipped. Friendship and completed activity kept.') }}>Skip diary · keep friendship</button>
            </>
          )}
        </aside>
      </div>
    </div>
  )
}
