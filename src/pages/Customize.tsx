import { useEffect, useRef, useState, type SetStateAction } from 'react'
import { useTranslation } from '../lib/i18n'
import { useNavigate } from 'react-router'
import { ArrowDown, ArrowLeft, ArrowUpDown, Check, Crown, EyeOff, KeyRound, LayoutGrid, LoaderCircle, PawPrint, Palette, Heart, Plus, Ribbon, Shirt, Shuffle, Redo2, Eye, RotateCcw, Sparkles, Trash2, Undo2, Wifi, X, ZoomIn, ZoomOut } from 'lucide-react'
import { HexColorPicker } from 'react-colorful'
import NudgeControls from '../components/NudgeControls'
import PetCanvas from '../components/PetCanvas'
import { savePreset } from '../lib/presets'
import { usePet } from '../lib/store'
import { darken, defaultPartColor, isValidHex, paletteFrom } from '../lib/color'
import {
  accessorySlot,
  ALL_HEADWEAR,
  HEADWEAR_CATALOG,
  headwearLabel,
  wornItems,
  ACCESSORY_DEFAULT_COLOR,
  accessoryPositionFor,
  PART_LABELS,
  PRESET_COLORS,
  SPECIES_DEFAULT_COLOR,
  speciesLabel,
  SPECIES_PARTS,
  TRAITS,
  traitLabel,
  type Accessory,
  type HeadwearAccessory,
  type HeadwearCategory,
  type PartColor,
  type PartId,
  type PetCustom,
  type Species,
} from '../types/pet'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { PetScene, SPECIES_LIST } from '../three/pet'
import { renderAccessoryThumbnails } from '../three/accessories'
import {
  AI_PROVIDER_PRESETS,
  PERSONA_PRESETS,
  describePetPersonality,
  emitPetCareEvent,
  markGreetingPending,
  maskApiKey,
  parseSmartApiInput,
  personalityCadenceLabel,
  readAiConfig,
  subscribeAiConfig,
  testAiConnection,
  writeAiConfig,
  type AiCompanionConfig,
  type AiProviderId,
  type PersonaPresetId,
} from '@/lib/aiProvider'

const HEADWEAR_TINTS: Array<{ name: string; hex: string }> = [
  { name: 'Cream White', hex: '#faf6ee' },
  { name: 'Oat', hex: '#d8cfc4' },
  { name: 'Blossom Pink', hex: '#f2a8b4' },
  { name: 'Terracotta', hex: '#c96f4a' },
  { name: 'Berry Red', hex: '#d9535c' },
  { name: 'Buttercup', hex: '#e8bd5a' },
  { name: 'Sprout Green', hex: '#79a85d' },
  { name: 'Sage', hex: '#8ba184' },
  { name: 'Mist Blue', hex: '#9db8c9' },
  { name: 'Starlight', hex: '#7a6c96' },
  { name: 'Cocoa', hex: '#7d6250' },
  { name: 'Charcoal', hex: '#3d3936' },
]

const HEADWEAR_FILTERS: Array<{ id: 'all' | HeadwearCategory; label: string; icon: typeof LayoutGrid }> = [
  { id: 'all', label: 'All Headwear', icon: LayoutGrid },
  { id: 'hat', label: 'Hats', icon: Shirt },
  { id: 'crown', label: 'Crowns & Fun', icon: Crown },
  { id: 'clip', label: 'Clips & Bands', icon: Ribbon },
]

function ProviderGlyph({ id }: { id: AiProviderId }) {
  if (id === 'deepseek') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 14c1.5-4.5 5.8-7 10.5-6.5 3.6.4 6.5 2.7 7.5 5.7-1.6-.6-3.3-.6-4.7.2-1.8 1-3.1 2.9-5.8 3.1-3.6.3-6.1-.8-7.5-2.5Z" />
        <path d="M5 12.5c-1.4-.4-2.3-1.4-2.6-2.8 1.5.2 2.7.9 3.6 1.9" />
        <circle cx="15.5" cy="11.2" r="0.9" fill="currentColor" stroke="none" />
      </svg>
    )
  }
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3.2" />
      <circle cx="12" cy="6.2" r="3" />
      <circle cx="17" cy="9.1" r="3" />
      <circle cx="17" cy="14.9" r="3" />
      <circle cx="12" cy="17.8" r="3" />
      <circle cx="7" cy="14.9" r="3" />
      <circle cx="7" cy="9.1" r="3" />
    </svg>
  )
}

import './Customize.css'

const categories = [
  ['Companion', PawPrint], ['Colors', Palette], ['Headwear', Crown],
  ['Personality', Heart], ['Wardrobe', Shirt],
] as const

function sampleLineForTraits(name: string, traits: [number, number, number, number]): string {
  const [energy, sociability, curiosity] = traits
  if (sociability >= 75 && energy >= 55) return `Hey! ${name} has been waiting — want a sunny walk soon?`
  if (sociability >= 75) return `I'm so glad you stopped by — sit with me for a minute?`
  if (energy <= 32) return `The afternoon light is soft across the floorboards…`
  if (curiosity >= 70) return `Did that ceramic teapot always catch the light like that?`
  if (sociability <= 32) return `Oh, you're here. I was just watching the window.`
  return `Quiet company feels nice today.`
}

function readVoice() {
  const { personaId, customPersona } = readAiConfig()
  return { personaId, customPersona }
}

type Look = { pet: PetCustom; voice: ReturnType<typeof readVoice> }
type History = { past: Look[]; now: Look; future: Look[] }
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

export default function Customize() {
  const tr = useTranslation()
  const l = (en: string, _cn?: string) => en
  const { state, update, saveCustom } = usePet()
  const nav = useNavigate()
  const [tab, setTab] = useState(0)
  const [liveAi, setLiveAi] = useState<AiCompanionConfig>(readAiConfig)
  const [apiKeyDraft, setApiKeyDraft] = useState(() => readAiConfig().apiKey)
  const [showKey, setShowKey] = useState(false)
  const [testingKey, setTestingKey] = useState(false)
  const [keyStatus, setKeyStatus] = useState('')
  useEffect(() => subscribeAiConfig(cfg => {
    setLiveAi(cfg)
    setApiKeyDraft(cfg.apiKey)
  }), [])

  const selectAiProvider = (provider: AiProviderId) => {
    const preset = AI_PROVIDER_PRESETS[provider]
    const updated = writeAiConfig({
      ...readAiConfig(),
      provider,
      baseUrl: preset.baseUrl,
      model: preset.defaultModel,
      lastTestOk: null,
      lastTestNote: '',
    })
    setLiveAi(updated)
    setKeyStatus(`${preset.label} ready (${preset.defaultModel})`)
  }

  const runKeyTest = async (override?: AiCompanionConfig) => {
    const current = override || readAiConfig()
    if (!current.apiKey.trim()) {
      setKeyStatus('Paste a DeepSeek or OpenAI API key first.')
      return
    }
    setTestingKey(true)
    const result = await testAiConnection(current)
    setTestingKey(false)
    const saved = writeAiConfig({
      ...current,
      lastTestedAt: Date.now(),
      lastTestOk: result.ok,
      lastTestNote: result.message,
    })
    setLiveAi(saved)
    setKeyStatus(result.message)
    if (result.ok) {
      markGreetingPending()
      emitPetCareEvent('greeting')
    }
  }

  const applyPastedApiKey = (raw: string, autoVerify = false) => {
    setApiKeyDraft(raw)
    const trimmed = raw.trim()
    const current = readAiConfig()
    if (!trimmed) {
      const cleared = writeAiConfig({ ...current, apiKey: '', lastTestOk: null, lastTestNote: '' })
      setLiveAi(cleared)
      setKeyStatus('API key cleared')
      return
    }
    const parsed = parseSmartApiInput(trimmed, current)
    const nextConfig = parsed.detected
      ? parsed.config
      : {
          ...current,
          apiKey: trimmed,
          baseUrl: AI_PROVIDER_PRESETS[current.provider].baseUrl,
          model: AI_PROVIDER_PRESETS[current.provider].defaultModel,
        }
    const saved = writeAiConfig({ ...nextConfig, proactiveEnabled: true })
    setLiveAi(saved)
    setApiKeyDraft(saved.apiKey)
    markGreetingPending()
    setKeyStatus(
      parsed.detected
        ? `${parsed.summary} · Saved`
        : `${AI_PROVIDER_PRESETS[saved.provider].label} key saved`,
    )
    emitPetCareEvent('greeting')
    if (autoVerify && saved.apiKey.length >= 16) {
      void runKeyTest(saved)
    }
  }
  const [baseline, setBaseline] = useState<Look>(() => ({ pet: state.custom, voice: readVoice() }))
  const [history, setHistory] = useState<History>(() => ({ past: [], now: baseline, future: [] }))
  const { pet: draft, voice: aiConfig } = history.now
  const dirty = !same(history.now, baseline)
  const [compare, setCompare] = useState(false)
  const shown = compare && dirty ? baseline.pet : draft
  const moving = !compare && tab === 2 && draft.accessory !== 'None'
  const bySpecies = useRef(new Map<Species, PetCustom>())
  const lastEdit = useRef({ key: '' })
  const [recent, setRecent] = useState<string[]>([])
  const [headwearFilter, setHeadwearFilter] = useState<'all' | HeadwearCategory>('all')
  const [accThumbs, setAccThumbs] = useState<Map<HeadwearAccessory, string>>(() => new Map())
  useEffect(() => {
    if (tab !== 2 || accThumbs.size > 0) return
    const id = requestAnimationFrame(() => setAccThumbs(renderAccessoryThumbnails()))
    return () => cancelAnimationFrame(id)
  }, [tab, accThumbs.size])
  const thumbnails = useThumbnails(tab === 4 ? state.looks : undefined)
  const [removeName, setRemoveName] = useState('')
  const [wardrobeNote,setWardrobeNote] = useState('')
  const [presetName, setPresetName] = useState('')
  const [pendingPath, setPendingPath] = useState('')
  const panel = useRef<HTMLDivElement>(null)
  function change(next: Look, key = '') {
    if (same(next, history.now)) return
    // Coalesce one drag or text editing session into a single undo step.
    const merge = key && key === lastEdit.current.key
    lastEdit.current.key = key
    setCompare(false)
    setHistory(h => ({ past: merge ? h.past : [...h.past.slice(-49), h.now], now: next, future: [] }))
  }
  function setDraft(next: SetStateAction<PetCustom>, key = '') {
    const pet = typeof next === 'function' ? next(draft) : next
    change({ pet, voice: aiConfig }, key)
  }
  function travel(back: boolean) {
    const { past, now, future } = history
    const target = back ? past.at(-1) : future[0]
    if (!target) return
    lastEdit.current.key = ''
    setCompare(false)
    setDyePart(null)
    setSlot('c1')
    setNameError('')
    setHistory(back ? { past: past.slice(0,-1), now: target, future: [now, ...future] }
      : { past: [...past, now], now: target, future: future.slice(1) })
  }
  function switchSpecies(species: Species) {
    if (species === draft.species) return
    bySpecies.current.set(draft.species, draft)
    const old = bySpecies.current.get(species)
    const position = (a: Exclude<Accessory,'None'>) => (old && wornItems(old).find(item => item.accessory === a))?.accessoryPos ?? accessoryPositionFor(species, a)
    setDyePart(null)
    setSlot('c1')
    setDraft({ ...draft, species, color: old?.color ?? SPECIES_DEFAULT_COLOR[species], parts: old?.parts ?? {},
      accessoryPos: draft.accessory === 'None' ? draft.accessoryPos : position(draft.accessory),
      extraAccessories: draft.extraAccessories?.map(item => ({ ...item, accessoryPos: position(item.accessory) })) })
  }
  useEffect(() => {
    if (!dirty) return
    function warn(e: BeforeUnloadEvent) { e.preventDefault(); e.returnValue = true }
    function intercept(e: MouseEvent) {
      if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
      const link = e.target instanceof Element ? e.target.closest('a') : null
      if (!link || link.target || link.origin !== location.origin || link.pathname === location.pathname) return
      e.preventDefault()
      setPendingPath(link.pathname + link.search + link.hash)
    }
    window.addEventListener('beforeunload', warn)
    document.addEventListener('click', intercept, true)
    return () => { window.removeEventListener('beforeunload', warn); document.removeEventListener('click', intercept, true) }
  }, [dirty])
  const [nameError, setNameError] = useState('')
  const nameInputRef = useRef<HTMLInputElement>(null)
  const [hexInput, setHexInput] = useState(state.custom.color)
  const [dyePart, setDyePart] = useState<PartId | null>(null)
  const [slot, setSlot] = useState<'c1' | 'c2'>('c1')
  const [previewZoom, setPreviewZoom] = useState(1)
  // the color currently being edited (whole-pet base, or one slot of one part)
  const partColor = (p: PartId): PartColor => draft.parts?.[p] ?? defaultPartColor(paletteFrom(draft.color), p)
  const editTarget = dyePart ? partColor(dyePart)[slot] : draft.color

  useEffect(() => { setHexInput(editTarget) }, [editTarget])

  const setPart = (part: PartId) => { setDyePart(part); setSlot('c1') }
  useEffect(() => {
    const timer = window.setTimeout(() => setRecent(old => [editTarget,...old.filter(c => c !== editTarget)].slice(0,6)), 450)
    return () => window.clearTimeout(timer)
  }, [editTarget])
  const applyColor = (hex: string) => {
    if (!dyePart) { setDraft(d => ({ ...d, color: hex }), 'color'); return }
    setDraft(d => {
      const cur = d.parts?.[dyePart] ?? defaultPartColor(paletteFrom(d.color), dyePart)
      return { ...d, parts: { ...d.parts, [dyePart]: { ...cur, [slot]: hex } } }
    }, 'color')
  }
  const setMode = (mode: PartColor['mode']) => {
    if (!dyePart) return
    setDraft(d => {
      const cur = d.parts?.[dyePart] ?? defaultPartColor(paletteFrom(d.color), dyePart)
      return { ...d, parts: { ...d.parts, [dyePart]: { ...cur, mode, c2: mode === 'solid' ? cur.c1 : (cur.c2 === cur.c1 ? darken(cur.c1, 18) : cur.c2) } } }
    })
    if (mode === 'solid') setSlot('c1')
  }
  const clearPart = () => {
    if (!dyePart) return
    setDraft(d => { const parts = { ...d.parts }; delete parts[dyePart]; return { ...d, parts } })
    setDyePart(null)
  }


  const set = <K extends keyof PetCustom>(k: K, v: PetCustom[K]) => setDraft(d => ({ ...d, [k]: v }), k)
  const items = wornItems(draft)
  function pickAccessory(a: Accessory) {
    if (a === draft.accessory) return
    const selected = items.find(item => item.accessory === a)
    const rest = items.filter(item => accessorySlot(item.accessory) !== accessorySlot(a))
    setDraft(a === 'None' ? { ...draft, accessory: a, accessoryColor: undefined, extraAccessories: undefined }
      : { ...draft, accessory: a, accessoryColor: selected?.accessoryColor, accessoryPos: selected?.accessoryPos ?? accessoryPositionFor(draft.species, a), extraAccessories: rest })
  }
  function removeAccessory(target: HeadwearAccessory) {
    const remaining = items.filter(i => i.accessory !== target)
    if (remaining.length === 0) {
      pickAccessory('None')
      return
    }
    const [primary, ...rest] = remaining
    setDraft({ ...draft, ...primary, extraAccessories: rest })
  }
  function shuffle() {
    const choose = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]
    const topPool = HEADWEAR_CATALOG.filter(i => i.slot === 'top').map(i => i.id)
    const clipPool = HEADWEAR_CATALOG.filter(i => i.slot === 'clip').map(i => i.id)
    const accessory = choose(ALL_HEADWEAR)
    const addSecond = Math.random() < 0.45
    const second = addSecond ? choose(accessorySlot(accessory) === 'top' ? clipPool : topPool) : null
    setDraft({
      ...draft,
      color: choose(PRESET_COLORS).hex,
      parts: {},
      accessory,
      accessoryPos: accessoryPositionFor(draft.species, accessory),
      accessoryColor: ACCESSORY_DEFAULT_COLOR[accessory],
      extraAccessories: second
        ? [{ accessory: second, accessoryPos: accessoryPositionFor(draft.species, second), accessoryColor: ACCESSORY_DEFAULT_COLOR[second] }]
        : [],
    })
    setDyePart(null)
  }
  const nudgeAccessory = (dx: number, dy: number) => setDraft(d => ({
    ...d,
    accessoryPos: {
      x: Math.max(-1, Math.min(1, d.accessoryPos.x + dx * 0.06)),
      y: Math.max(0, Math.min(1, d.accessoryPos.y - dy * 0.06)),
    },
  }))

  const resetAccessoryPosition = () => {
    if (draft.accessory === 'None') return
    set('accessoryPos', accessoryPositionFor(draft.species, draft.accessory))
  }


  function save() {
    const name = draft.name.trim()
    if (!name) {
      setTab(0)
      setNameError(l('Give your companion a name.', '请先给伙伴取个名字。'))
      requestAnimationFrame(() => nameInputRef.current?.focus())
      return
    }
    const pet = { ...draft, name }
    if (!same(aiConfig, baseline.voice)) {
      writeAiConfig({ ...readAiConfig(), ...aiConfig })
      emitPetCareEvent('persona')
    }
    saveCustom(pet)
    const now = { pet, voice: aiConfig }
    setBaseline(now)
    setHistory(h => ({ ...h, now }))
    lastEdit.current.key = ''
    setCompare(false)
    setNameError('')

  }
  return (
    <div className="fitting" onPointerDownCapture={() => { lastEdit.current.key = '' }}
      onBlurCapture={() => { lastEdit.current.key = '' }}>
      <div className="fit-title">
        <h1 className="font-display">{l('Dressing room','梳妆台')}</h1>
        <div className="fit-tools">
          <button className="tool" title={l('Undo','撤销')} disabled={!history.past.length} onClick={() => travel(true)}><Undo2 size={17}/></button>
          <button className="tool" title={l('Redo','重做')} disabled={!history.future.length} onClick={() => travel(false)}><Redo2 size={17}/></button>
          <button className={compare ? 'tool selected' : 'tool'} title={l('Compare with saved look','对比已保存的装扮')} disabled={!dirty} aria-pressed={compare} onClick={() => setCompare(!compare)}><Eye size={17}/></button>
          <button className="tool" title={l('Shuffle')} aria-label="Shuffle look" onClick={shuffle}><Shuffle size={16}/></button>
        </div>
      </div>
      <div className="fit-grid">
        <aside className="fit-stage">
          <div className="fit-name"><h2>{shown.name || 'Momo'}</h2><span>{tr(speciesLabel(shown.species))}</span></div>
          <PetCanvas custom={shown} mode={moving ? 'accessory' : 'pet'} cameraZoom={previewZoom} label={shown.name}
            onAccessoryMove={pos => set('accessoryPos', pos)} className="absolute inset-0" />
            <div className="meadow-paper absolute right-3 top-3 z-10 flex items-center gap-1 rounded-full border p-1 shadow-sm">
              <button type="button" aria-label={tr('Zoom out')} title={tr('Zoom out')} className="grid h-7 w-7 place-items-center rounded-full text-foreground/75 hover:bg-white/80 hover:text-[#5E8BFF]"
                onClick={() => setPreviewZoom(z => Math.max(0.65, z / 1.15))}><ZoomOut size={14} /></button>
              <span className="min-w-[38px] text-[10px] font-semibold tabular-nums text-foreground/80">{l('View','视角')}</span>
              <button type="button" aria-label={tr('Zoom in')} title={tr('Zoom in')} className="grid h-7 w-7 place-items-center rounded-full text-foreground/75 hover:bg-white/80 hover:text-[#5E8BFF]"
                onClick={() => setPreviewZoom(z => Math.min(2, z * 1.15))}><ZoomIn size={14} /></button>
              <button type="button" aria-label={tr('Reset zoom')} title={tr('Reset zoom')} className="grid h-7 w-7 place-items-center rounded-full text-foreground/75 hover:bg-white/80 hover:text-[#5E8BFF]"
                onClick={() => setPreviewZoom(1)}><RotateCcw size={12} /></button>
            </div>

          {(compare || moving) && <span className="fit-tip">{compare ? l('Saved look','原装扮') : headwearLabel(draft.accessory)}</span>}
        </aside>
        <section className="fit-editor">
          <div className="fit-tabs" role="group" aria-label="Customization sections">
            {categories.map(([label, Icon], i) => <button key={label} aria-pressed={tab === i} aria-label={label} title={label}
              onClick={() => { setTab(i); setCompare(false); panel.current?.scrollTo(0,0) }}><Icon size={18} strokeWidth={1.6}/></button>)}
          </div>
          <div className="fit-body" ref={panel} key={tab}>
          {tab === 0 && <>
          <div>
            <h3 className="text-[14px] font-semibold">{tr("Choose your companion")}</h3>
            {draft.species === 'Fish' && <p>{l('Fish can swim in the meadow ponds.', '小鱼可以在草地的池塘里游泳。')}</p>}
            <div className="fit-tiles">
              {SPECIES_LIST.map(sp => (
                <button key={sp} aria-pressed={draft.species === sp}
                  className={`relative rounded-2xl p-3 pb-2.5 text-[12px] font-medium transition-all duration-150 ${draft.species === sp ? 'neu-inset ui-accent-text ring-2 ring-primary/45' : 'neu-card hover:-translate-y-0.5'}`}
                  onClick={() => switchSpecies(sp)}>
                  {draft.species === sp && <Check size={13} className="ui-accent-text absolute right-2.5 top-2.5" />}
                  <div className="relative mx-auto h-[92px] w-full overflow-hidden rounded-xl bg-[radial-gradient(90%_90%_at_50%_30%,#ffffff_0%,#e7edf8_100%)]">
                    {sp === 'Fish' ? <PetCanvas custom={{...draft, species: sp, color: SPECIES_DEFAULT_COLOR.Fish, parts: {}, accessory:'None', extraAccessories: undefined, size:1}} mode="still" className="absolute inset-0 pointer-events-none" label={tr('Fish')}/> :
                      <img src={`/thumbs/${sp}.png`} alt="" className="h-full w-full object-contain" />}
                  </div>
                  <span className="mt-1.5 block">{tr(speciesLabel(sp))}</span>
                </button>
              ))}
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5 text-[12px] font-semibold">
                {tr('Companion name')}
                <input ref={nameInputRef} value={draft.name} maxLength={20} autoComplete="off" aria-invalid={!!nameError} aria-describedby={nameError ? 'companion-name-error' : undefined}
                  className="neu-inset h-11 rounded-2xl px-3.5 text-[13.5px] outline-none transition focus:ring-2 focus:ring-[#5E8BFF]/35"
                  onChange={e => { setNameError(''); set('name', e.target.value) }} />
              </label>
              <label className="flex flex-col gap-1.5 text-[12px] font-semibold">
                {tr('Pronouns')}
                <select value={draft.pronouns}
                  className="neu-inset h-11 rounded-2xl px-3.5 text-[13.5px] outline-none transition focus:ring-2 focus:ring-[#5E8BFF]/35"
                  onChange={e => set('pronouns', e.target.value as PetCustom['pronouns'])}>
                  {['they / them', 'she / her', 'he / him', 'use name only'].map(p => <option key={p} value={p}>{tr(p)}</option>)}
                </select>
              </label>
            </div>
            {nameError && <p id="companion-name-error" className="mt-2 text-[12px] text-destructive" role="alert">{nameError}</p>}
          </div>
          {/* size */}
          <div className="mt-8 border-t border-border/70 pt-8">
            <div className="flex items-baseline justify-between">
              <h3 className="text-[14px] font-semibold">{tr("A size that fits your desk")}</h3>
              <span className="font-display text-[20px] italic">{draft.size < 0.95 ? l('Small','小巧') : draft.size > 1.05 ? l('Large','大只') : l('Medium','刚好')}</span>
            </div>
            <input type="range" min={0.7} max={1.4} step={0.05} value={draft.size} aria-label={tr('Companion size')}
              className="trait-range w-full" style={{ ['--accent' as string]: '#7a9bb5', ['--fill' as string]: `${((draft.size - 0.7) / 0.7) * 100}%` }}
              onChange={e => set('size', Number(e.target.value))} />
            <div className="mt-1.5 flex justify-between text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground"><span>{l('Small','小巧')}</span><span>{l('Large','大只')}</span></div>
          </div>
          </>}
          {tab === 1 && <div>
            <h3 className="text-[14px] font-semibold">{tr("Color, part by part")}</h3>

            <div className="mb-4 flex flex-wrap gap-2">
              <button className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11.5px] font-semibold transition-all ${!dyePart ? 'ui-gradient-cta' : 'neu-card text-muted-foreground hover:text-foreground'}`}
                onClick={() => { setDyePart(null); setSlot('c1') }} aria-pressed={!dyePart}>
                <span className="h-3 w-3 rounded-full border border-white/80" style={{ background: draft.color }} /> {tr('Whole')}
              </button>
              {SPECIES_PARTS[draft.species].map(p => (
                <button key={p} className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11.5px] font-semibold transition-all ${dyePart === p ? 'ui-gradient-cta' : 'neu-card text-muted-foreground hover:text-foreground'}`}
                  onClick={() => setPart(p)} aria-pressed={dyePart === p}>
                  <span className="h-3 w-3 rounded-full border border-white/80" style={{ background: `linear-gradient(135deg, ${partColor(p).c1}, ${partColor(p).c2})` }} />
                  {tr(PART_LABELS[p])}{draft.parts?.[p] ? ' ●' : ''}
                </button>
              ))}
            </div>

            <div className="grid gap-6 fit-palette">
              <div>
                {!dyePart ? (
                  <>
                    <div className="grid grid-cols-4 gap-2.5 ">
                      {PRESET_COLORS.map(c => (
                        <button key={c.name} aria-pressed={draft.color === c.hex} title={tr(c.name)}
                          className={`group flex flex-col items-center gap-1.5 rounded-2xl p-2.5 transition-all duration-150 ${draft.color === c.hex ? 'neu-inset ring-2 ring-[#5E8BFF]/45' : 'neu-card hover:-translate-y-0.5'}`}
                          onClick={() => applyColor(c.hex)}>
                          <span className="h-7 w-7 rounded-full border border-white/80 shadow-sm transition-transform duration-150 group-hover:scale-110" style={{ background: c.hex }} />
                          <span className="text-[10px] font-medium text-muted-foreground">{tr(c.name)}</span>
                        </button>
                      ))}
                    </div>
                    <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
                      {l('A dot marks a separately dyed part.', '● 单独染色')}
                    </p>
                  </>
                ) : (
                  <>
                    <div className="flex flex-wrap gap-2">
                      {([['solid', 'Solid', Check], ['vertical', 'Top → bottom', ArrowUpDown], ['horizontal', 'Left → right', ArrowDown]] as const).map(([m, label, Icon]) => (
                        <button key={m} onClick={() => setMode(m)}
                          aria-pressed={partColor(dyePart).mode === m}
                          className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-[11.5px] font-semibold transition-all ${partColor(dyePart).mode === m ? 'ui-gradient-cta' : 'neu-card text-muted-foreground hover:text-foreground'}`}>
                          <Icon size={12} className={m === 'horizontal' ? '-rotate-90' : ''} /> {tr(label)}
                        </button>
                      ))}
                    </div>
                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      {(['c1', 'c2'] as const).map(s => {
                        if (s === 'c2' && partColor(dyePart).mode === 'solid') return null
                        const label = partColor(dyePart).mode === 'vertical' ? (s === 'c1' ? 'Top' : 'Bottom') : partColor(dyePart).mode === 'horizontal' ? (s === 'c1' ? 'Left' : 'Right') : 'Color'
                        return (
                          <button key={s} onClick={() => { setSlot(s); setHexInput(partColor(dyePart)[s]) }}
                            aria-pressed={slot === s}
                            className={`flex items-center gap-2 rounded-2xl px-3.5 py-2 text-[11.5px] font-semibold transition-all ${slot === s ? 'neu-inset ring-2 ring-primary/40 text-foreground' : 'neu-card text-muted-foreground'}`}>
                            <span className="h-6 w-6 rounded-full border border-white/80 shadow-sm" style={{ background: partColor(dyePart)[s] }} />
                            {tr(label)} <span className="font-mono text-[10px] uppercase text-muted-foreground">{partColor(dyePart)[s]}</span>
                          </button>
                        )
                      })}
                      {draft.parts?.[dyePart] && (
                        <button className="text-[11.5px] text-muted-foreground underline underline-offset-4 hover:text-foreground" onClick={clearPart}>
                          {l('Clear dye','清除染色')}
                        </button>
                      )}
                    </div>
                  </>
                )}
                <div className="mt-4 flex items-center gap-3">
                  <span className="h-9 w-9 shrink-0 rounded-full border border-black/10 shadow-inner" style={{ background: isValidHex(hexInput) ? hexInput : editTarget }} />
                  <input value={hexInput} spellCheck={false} aria-label={tr('Color hex value')}
                    className="h-11 w-36 rounded-xl border border-input bg-card px-3.5 font-mono text-[13px] uppercase outline-none transition-colors focus:border-neutral-500"
                    onChange={e => {
                      const raw = e.target.value.trim()
                      const v = !raw ? '' : '#' + raw.replace(/^#+/, '')
                      setHexInput(v)
                      if (isValidHex(v)) applyColor(v.toLowerCase())
                    }} />
                  <span className="text-xs">{isValidHex(hexInput) ? (dyePart ? tr(PART_LABELS[dyePart]) : tr('Base tone')) : l('Try #d8cfc4','格式如 #d8cfc4')}</span>
                </div>
              </div>
              <div className="rounded-2xl border border-border/70 bg-secondary/40 p-3">
                <HexColorPicker color={isValidHex(hexInput) ? hexInput : editTarget} onChange={v => { setHexInput(v); applyColor(v) }} />
                <p className="mt-2.5 text-center text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{tr("Palette · drag to mix")}</p>
              </div>
            </div>
            {recent.length > 0 && <div className="mt-4 flex gap-2 items-center text-xs">{l('Recent','最近使用')}{recent.map(hex =>
              <button key={hex} aria-label={hex} style={{background:hex}} className="h-7 w-7 rounded-full border" onClick={() => applyColor(hex)} />)}</div>}
          </div>}
          {tab === 2 && <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-[16px] font-medium tracking-[0.06em]">Headwear Box</h3>
                <p className="mt-0.5 text-[11.5px] text-muted-foreground">Layer any hat or crown with a side clip. Drag on the preview to adjust placement.</p>
              </div>
              {items.length > 0 && (
                <button type="button" className="glass-btn grid h-9 w-9 place-items-center rounded-full" aria-label="Remove all headwear" title="Remove all headwear" onClick={() => pickAccessory('None')}>
                  <Trash2 size={14} strokeWidth={1.6} />
                </button>
              )}
            </div>

            {/* Currently worn layered headwear bar */}
            {items.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/60 bg-white/30 px-3 py-2">
                <span className="text-[11px] text-muted-foreground">Wearing</span>
                {items.map(w => {
                  const isEditing = draft.accessory === w.accessory
                  return (
                    <span
                      key={w.accessory}
                      className={`inline-flex items-center gap-1.5 rounded-full py-1 pl-3 pr-1.5 text-[11.5px] transition ${
                        isEditing ? 'glass-btn-dark' : 'glass-btn'
                      }`}
                    >
                      <button type="button" className="leading-none" onClick={() => pickAccessory(w.accessory)}>
                        {headwearLabel(w.accessory)}
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${headwearLabel(w.accessory)}`}
                        onClick={() => removeAccessory(w.accessory)}
                        className="grid h-4 w-4 place-items-center rounded-full hover:bg-black/15"
                      >
                        <X size={10} />
                      </button>
                    </span>
                  )
                })}
              </div>
            )}

            {/* Category filter icon pills */}
            <div className="flex flex-wrap gap-2">
              {HEADWEAR_FILTERS.map(f => {
                const FilterIcon = f.icon
                const active = headwearFilter === f.id
                return (
                  <button
                    key={f.id}
                    type="button"
                    aria-label={f.label}
                    title={f.label}
                    aria-pressed={active}
                    onClick={() => setHeadwearFilter(f.id)}
                    className={`grid h-9 w-9 place-items-center rounded-full transition ${
                      active ? 'glass-btn-dark' : 'glass-btn'
                    }`}
                  >
                    <FilterIcon size={15} strokeWidth={1.6} />
                  </button>
                )
              })}
            </div>

            {/* 4-column live 3D headwear picker */}
            <div className="fit-tiles accessories">
              {HEADWEAR_CATALOG.filter(item => headwearFilter === 'all' || item.category === headwearFilter).map(item => {
                const worn = items.some(i => i.accessory === item.id)
                const active = draft.accessory === item.id
                const thumb = accThumbs.get(item.id)
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={worn}
                    className={`headwear-tile relative rounded-2xl p-2 pb-2.5 text-[11.5px] transition-all duration-150 ${
                      active ? 'ring-2 ring-primary/50' : ''
                    }`}
                    onClick={() => pickAccessory(item.id)}
                  >
                    {worn && (
                      <span className="absolute right-2 top-2 grid h-4 w-4 place-items-center rounded-full bg-[#5b483a] text-white">
                        <Check size={10} strokeWidth={2.4} />
                      </span>
                    )}
                    <div className="relative mx-auto flex h-[74px] w-full items-center justify-center overflow-hidden rounded-xl" aria-hidden="true">
                      {thumb ? (
                        <img src={thumb} alt="" className="h-full w-full object-contain drop-shadow-[0_4px_8px_rgba(72,54,38,0.14)]" />
                      ) : (
                        <span className="h-7 w-7 rounded-full border border-white/80" style={{ background: item.defaultColor }} />
                      )}
                    </div>
                    <span className="mt-1 block truncate tracking-[0.02em]">{item.label}</span>
                  </button>
                )
              })}
            </div>

            {/* Tint & position fine-tune dock */}
            {draft.accessory !== 'None' && (
              <div className="rounded-2xl border border-white/65 bg-white/32 p-3.5 backdrop-blur-md">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12px] font-medium text-foreground">
                    Adjusting · {headwearLabel(draft.accessory)}
                  </span>
                  <button
                    type="button"
                    aria-label="Reset headwear tint"
                    title="Reset tint"
                    className="glass-btn grid h-7 w-7 place-items-center rounded-full"
                    onClick={() => set('accessoryColor', ACCESSORY_DEFAULT_COLOR[draft.accessory as Exclude<Accessory, 'None'>])}
                  >
                    <RotateCcw size={12} />
                  </button>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {HEADWEAR_TINTS.map(c => (
                    <button
                      key={c.hex}
                      type="button"
                      title={c.name}
                      aria-label={`Tint ${c.name}`}
                      aria-pressed={(draft.accessoryColor ?? ACCESSORY_DEFAULT_COLOR[draft.accessory as Exclude<Accessory, 'None'>]) === c.hex}
                      className={`h-6 w-6 rounded-full border shadow-inner transition-transform duration-150 hover:scale-110 ${
                        (draft.accessoryColor ?? ACCESSORY_DEFAULT_COLOR[draft.accessory as Exclude<Accessory, 'None'>]) === c.hex
                          ? 'scale-110 border-[#4b3a2e] ring-2 ring-[#4b3a2e]/30'
                          : 'border-white/90'
                      }`}
                      style={{ background: c.hex }}
                      onClick={() => set('accessoryColor', c.hex)}
                    />
                  ))}
                </div>
                <div className="mt-3 flex flex-col gap-2 border-t border-white/60 pt-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-[11.5px] text-muted-foreground">Fine-tune position (or drag directly on preview)</p>
                  <NudgeControls label={headwearLabel(draft.accessory)} onMove={nudgeAccessory} onReset={resetAccessoryPosition} />
                </div>
              </div>
            )}
          </div>}
          {tab === 3 && <div className="space-y-6">
            {/* Quick-paste DeepSeek / OpenAI API Key setup so the companion speaks autonomously */}
            <div className="rounded-2xl border border-white/75 bg-white/40 p-4 shadow-[0_6px_18px_rgba(72,56,42,0.06)] backdrop-blur-md" data-testid="customize-ai-key-card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound size={15} className="text-foreground/75" />
                  <h3 className="text-[13.5px] font-semibold">Companion Voice · API Key</h3>
                </div>
                <span className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-medium ${liveAi.apiKey ? 'bg-[#7ea374]/20 text-[#3c5a35]' : 'bg-black/[0.06] text-muted-foreground'}`}>
                  {liveAi.apiKey ? `${AI_PROVIDER_PRESETS[liveAi.provider].label} · ${maskApiKey(liveAi.apiKey)}` : 'Paste key to enable speech'}
                </span>
              </div>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
                Pick DeepSeek or OpenAI and paste your key below. {draft.name || 'Your companion'} will speak on its own in the cottage — both tone and frequency follow the personality sliders.
              </p>

              {/* Provider toggle: DeepSeek / OpenAI (icon-only glass circles) */}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {(['deepseek', 'openai'] as AiProviderId[]).map(providerId => {
                  const preset = AI_PROVIDER_PRESETS[providerId]
                  const active = liveAi.provider === providerId
                  return (
                    <button
                      key={providerId}
                      type="button"
                      aria-pressed={active}
                      aria-label={preset.label}
                      title={preset.label}
                      data-testid={`customize-provider-${providerId}`}
                      onClick={() => selectAiProvider(providerId)}
                      className={`grid h-9 w-9 place-items-center rounded-full transition ${active ? 'glass-btn-dark' : 'glass-btn'}`}
                    >
                      <ProviderGlyph id={providerId} />
                    </button>
                  )
                })}
                <span className="text-[11px] font-medium text-foreground/75">{AI_PROVIDER_PRESETS[liveAi.provider].label}</span>
                <span className="ml-auto flex items-center gap-1 rounded-full bg-white/55 px-2.5 py-1 text-[10.5px] text-muted-foreground">
                  <Sparkles size={11} />
                  <span>{personalityCadenceLabel(draft.traits)}</span>
                </span>
              </div>

              {/* Paste-only API key input */}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <div className="relative min-w-[200px] flex-1">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={apiKeyDraft}
                    autoComplete="off"
                    spellCheck={false}
                    data-testid="customize-api-key-input"
                    placeholder={`Paste ${AI_PROVIDER_PRESETS[liveAi.provider].label} API key (${AI_PROVIDER_PRESETS[liveAi.provider].keyHint.slice(0, 10)}...)`}
                    aria-label="Companion AI API key"
                    onChange={event => applyPastedApiKey(event.target.value, false)}
                    onPaste={event => {
                      const pasted = event.clipboardData.getData('text')
                      if (pasted.trim()) {
                        event.preventDefault()
                        applyPastedApiKey(pasted, true)
                      }
                    }}
                    className="neu-inset h-10 w-full rounded-2xl pl-3.5 pr-9 font-mono text-[12px] outline-none transition focus:ring-2 focus:ring-primary/35"
                  />
                  <button
                    type="button"
                    aria-label={showKey ? 'Hide API key' : 'Show API key'}
                    title={showKey ? 'Hide key' : 'Show key'}
                    onClick={() => setShowKey(v => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
                <button
                  type="button"
                  disabled={testingKey || !liveAi.apiKey}
                  aria-label="Test API connection"
                  title="Test connection"
                  onClick={() => void runKeyTest()}
                  className="glass-btn grid h-10 w-10 place-items-center rounded-full disabled:opacity-45"
                >
                  {testingKey ? <LoaderCircle size={15} className="animate-spin" /> : <Wifi size={15} strokeWidth={1.6} />}
                </button>
                {liveAi.apiKey && (
                  <button
                    type="button"
                    aria-label="Clear API key"
                    title="Clear key"
                    onClick={() => applyPastedApiKey('')}
                    className="glass-btn grid h-10 w-10 place-items-center rounded-full"
                  >
                    <Trash2 size={15} strokeWidth={1.6} />
                  </button>
                )}
              </div>

              {(keyStatus || liveAi.lastTestNote) && (
                <p role="status" className={`mt-2 text-[11px] ${liveAi.lastTestOk === false ? 'text-[#a33b32]' : liveAi.lastTestOk ? 'text-[#2f6b48]' : 'text-muted-foreground'}`}>
                  {keyStatus || liveAi.lastTestNote}
                </p>
              )}

              {/* Live P1 frosted-lace chat bubble preview responding to personality */}
              <div className="mt-3.5 border-t border-white/60 pt-3">
                <div className="mb-2 flex items-center justify-between text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                  <span>Cottage Bubble Preview</span>
                  <span>{describePetPersonality(draft.traits)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="p1-avatar-wrap shrink-0" aria-hidden="true">
                    <span className="p1-flourish">ε</span>
                    <span className="p1-avatar">
                      {draft.species !== 'Fish' ? (
                        <img src={`/thumbs/${draft.species}.png`} alt="" className="h-full w-full object-contain" />
                      ) : (
                        <span className="text-[11px] font-medium">{(draft.name || 'M').slice(0, 1)}</span>
                      )}
                    </span>
                    <span className="p1-flourish">з</span>
                  </span>
                  <div className="p1-bubble p1-bubble-pet">
                    <span className="p1-corner-star" aria-hidden="true">❄</span>
                    <p className="p1-bubble-text">{sampleLineForTraits(draft.name || 'Momo', draft.traits)}</p>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-[14px] font-semibold">{tr("A personality with a little nuance")}</h3>
              {TRAITS.map((t, i) => (
                <fieldset key={tr(t.key)} className="mt-3">
                  <div className="mb-2 flex items-baseline justify-between">
                    <legend className="text-[13px] font-semibold">{tr(t.key)}</legend>
                    <span className="rounded-full px-2.5 py-0.5 text-[11px]" style={{ background: t.accent + '22', color: t.accent }}>
                      {tr(traitLabel(i, draft.traits[i]))} · {draft.traits[i]}
                    </span>
                  </div>
                  <input type="range" min={0} max={100} step={1} value={draft.traits[i]} aria-label={tr(t.key)}
                    className="trait-range w-full" style={{ ['--accent' as string]: t.accent, ['--fill' as string]: `${draft.traits[i]}%` }}
                    onChange={e => setDraft(d => { const n = structuredClone(d); n.traits[i] = Number(e.target.value); return n }, t.key)} />
                  <div className="mt-1.5 flex justify-between text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground"><span>{tr(t.low)}</span><span>{tr(t.high)}</span></div>
                </fieldset>
              ))}
            </div>

            {/* AI speaking voice flavor paired directly with the pet personality sliders */}
            <div className="rounded-2xl border border-white/65 bg-white/35 p-4">
              <p className="text-sm font-semibold">{l('Speaking style')}</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {(Object.keys(PERSONA_PRESETS) as PersonaPresetId[]).map(id => {
                  const preset = PERSONA_PRESETS[id]
                  const active = aiConfig.personaId === id
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={active}
                      data-testid={`ai-persona-${id}`}
                      onClick={() => change({ pet: draft, voice: { ...aiConfig, personaId: id } })}
                      className={`rounded-2xl p-2.5 text-left transition-all ${
                        active
                          ? 'neu-inset ring-2 ring-primary/45'
                          : 'neu-card hover:-translate-y-0.5'
                      }`}
                    >
                      <span className="block text-[11.5px] font-semibold text-foreground">{tr(preset.label)}</span>
                      <span className="ui-accent-text mt-0.5 block text-[9.5px] font-medium">{tr(preset.badge)}</span>
                    </button>
                  )
                })}
              </div>
              {aiConfig.personaId === 'custom' && (
                <label className="mt-3 block">
                  <span className="text-xs">{l('Custom personality note')}</span>
                  <textarea rows={3} maxLength={600} value={aiConfig.customPersona}
                    placeholder={l('How should your companion speak?')}
                    onChange={e => change({ pet: draft, voice: { ...aiConfig, customPersona: e.target.value } }, 'voice')}
                    className="mt-1.5 w-full rounded-2xl border border-white/80 bg-white/80 px-3.5 py-2.5 text-[12px] text-foreground outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/25"
                    data-testid="ai-custom-persona"
                  />
                </label>
              )}
            </div>
          </div>}
          {tab === 4 && <div>
            <h3>{l('My wardrobe','我的衣橱')}</h3>
            <p className="my-3 text-xs">{l('Save a look separately. Loading keeps your name and personality.', '最多 12 套 · 试穿保留名字和性格')}</p>
            <form className="flex gap-2" onSubmit={event => {
              event.preventDefault()
              const name = presetName.trim()
              if (!name) return
              if (state.looks?.some(p => p.name === name)) return setWardrobeNote(l('Choose another name','已有同名搭配，请换个名字'))
              if ((state.looks?.length ?? 0) >= 12) return setWardrobeNote(l('Wardrobe full','衣橱已满，请先移除一套搭配'))
              update(s => ({ ...s, looks: savePreset(s.looks, {name, value:draft}) }))
              setPresetName('')
              setWardrobeNote(l('Look saved','搭配已收进衣橱'))
            }}>
              <input aria-label={l('Look name','搭配名称')} placeholder={l('Name this look','给搭配取个名字')} maxLength={40} className="neu-inset min-w-0 flex-1 rounded-xl px-3 text-sm" value={presetName} onChange={e => setPresetName(e.target.value)} />
              <button className="glass-btn-dark grid h-10 w-10 shrink-0 place-items-center rounded-full" aria-label="Add look to wardrobe" title="Add look" disabled={!presetName.trim()}><Plus size={16} /></button>
            </form>
            <p role="status" className="mt-2 text-xs">{wardrobeNote}</p>
            <div className="fit-looks">
              {state.looks?.map(({name,value}) => <div key={name}>
                <button onClick={() => {
                  setDyePart(null)
                  setDraft({...value, name:draft.name, pronouns:draft.pronouns, traits:draft.traits})
                }}>
                  {thumbnails.get(name) ? <img src={thumbnails.get(name)} alt="" /> : <span>{tr(speciesLabel(value.species))}</span>}
                  <b>{name}</b><span className="flex items-center justify-center gap-1"><i className="h-4 w-4 rounded-full border" style={{background:value.color}}/>{wornItems(value).map(i => headwearLabel(i.accessory)).join(' · ')}</span>
                </button>
                <button className="glass-btn mx-auto grid h-8 w-8 place-items-center rounded-full" aria-label={`Remove ${name}`} title="Remove" onClick={() => {
                  setRemoveName(name)
                }}><Trash2 size={13} /></button>
              </div>)}
            </div>
          </div>}
          </div>
          <footer className="fit-actions">
            <span role="status">{dirty ? 'Unsaved changes' : 'Saved'}</span>
            <button className="glass-btn grid h-10 w-10 place-items-center rounded-full" aria-label="Back to room" title="Back" onClick={() => dirty ? setPendingPath('/') : nav('/')}><ArrowLeft size={16} strokeWidth={1.6} /></button>
            <button className="glass-btn-dark grid h-10 w-10 place-items-center rounded-full" aria-label="Save look" title="Save Look" disabled={!dirty} onClick={save}><Check size={16} strokeWidth={1.8}/></button>
          </footer>
        </section>
      </div>
      <Dialog open={!!removeName} onOpenChange={open => { if (!open) setRemoveName('') }}>
        <DialogContent className="cottage-glass-dialog max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle>{l('Remove this look?', '移除这套搭配？')}</DialogTitle>
            <DialogDescription>{removeName}</DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-3">
            <button className="glass-btn grid h-10 w-10 place-items-center rounded-full" aria-label="Cancel" title="Cancel" onClick={() => setRemoveName('')}><X size={16} /></button>
            <button className="glass-btn-dark grid h-10 w-10 place-items-center rounded-full" aria-label="Remove look" title="Remove" onClick={() => {
              update(s => ({...s, looks:s.looks?.filter(p => p.name !== removeName)}))
              setRemoveName('')
              setWardrobeNote(l('Removed','已移除'))
            }}><Trash2 size={15} /></button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={!!pendingPath} onOpenChange={open => { if (!open) setPendingPath('') }}>
        <DialogContent className="cottage-glass-dialog rounded-[1.5rem] sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="font-display text-[22px] italic">{tr('Leave your preview?')}</DialogTitle>
            <DialogDescription className="text-[12.5px] leading-relaxed text-muted-foreground">{tr('Your saved companion stays unchanged. Discard these unsaved changes to continue.')}</DialogDescription>
          </DialogHeader>
          <div className="mt-5 flex justify-end gap-2.5">
            <button className="glass-btn grid h-10 w-10 place-items-center rounded-full" aria-label="Keep editing" title="Keep editing" onClick={() => setPendingPath('')}><X size={16} /></button>
            <button className="glass-btn-dark grid h-10 w-10 place-items-center rounded-full" aria-label="Discard preview" title="Discard changes" onClick={() => nav(pendingPath)}><Check size={16} /></button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// Render the wardrobe sequentially with one WebGL context, including dyes and all worn items.
function useThumbnails(looks?: {name:string; value:PetCustom}[]) {
  const [images, setImages] = useState(new Map<string,string>())
  const key = JSON.stringify(looks)
  useEffect(() => {
    if (!key) return
    const queue = JSON.parse(key) as NonNullable<typeof looks>
    if (!queue.length) return
    let scene: PetScene | undefined
    let frame = requestAnimationFrame(renderNext)
    const result = new Map<string,string>()
    function renderNext() {
      const entry = queue.shift()
      if (!entry) return
      try {
        if (!scene) {
          scene = new PetScene(document.createElement('canvas'), false)
          scene.setVisible(false)
          scene.resize(120,120)
        }
        result.set(entry.name, scene.thumbnail(entry.value))
        setImages(new Map(result))
        if (queue.length) {
          frame = requestAnimationFrame(renderNext)
          return
        }
      } catch {
        // Keep text labels available when WebGL is unavailable.
      }
      scene?.dispose()
      scene = undefined
    }
    return () => { cancelAnimationFrame(frame); scene?.dispose() }
  }, [key])
  return images
}
