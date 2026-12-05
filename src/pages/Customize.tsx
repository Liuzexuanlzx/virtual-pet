import { useEffect, useMemo, useRef, useState, type SetStateAction } from 'react'
import { useTranslation } from '../lib/i18n'
import { useNavigate } from 'react-router'
import { ArrowDown, ArrowUpDown, Check, RotateCcw, Undo2, ZoomIn, ZoomOut } from 'lucide-react'
import { HexColorPicker } from 'react-colorful'
import { toast } from 'sonner'
import AccessoryThumb from '../components/AccessoryThumb'
import NudgeControls from '../components/NudgeControls'
import PetCanvas from '../components/PetCanvas'
import NamedPresets from '../components/NamedPresets'
import { savePreset } from '../lib/presets'
import { usePet } from '../lib/store'
import { darken, defaultPartColor, isValidHex, paletteFrom } from '../lib/color'
import { ACCESSORY_DEFAULT_COLOR, ACCESSORY_LIST, accessoryPositionFor, accessorySlotFor, getEquippedAccessories, PART_LABELS, PRESET_COLORS, SPECIES_DEFAULT_COLOR, speciesLabel, SPECIES_PARTS, TRAITS, traitLabel, type Accessory, type AccessoryCategory, type AccessoryPos, type AccessorySlot, type EquippedAccessory, type PartColor, type PartId, type PetCustom, type Species } from '../types/pet'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { SPECIES_LIST } from '../three/pet'
import {
  PERSONA_PRESETS,
  emitPetCareEvent,
  readAiConfig,
  subscribeAiConfig,
  writeAiConfig,
  type AiCompanionConfig,
  type PersonaPresetId,
} from '@/lib/aiProvider'

const ACCESSORIES: Exclude<Accessory, 'None'>[] = ACCESSORY_LIST.map(a => a.id)

export default function Customize() {
  const tr = useTranslation()
  const { state, update, saveCustom, customDraft, setCustomDraft } = usePet()
  const nav = useNavigate()
  const draft = customDraft ?? state.custom
  const setDraft = (next: SetStateAction<PetCustom>) => {
    setCustomDraft(typeof next === 'function' ? next(draft) : next)
  }
  const [previous, setPrevious] = useState<PetCustom | null>(null)
  const [nameError, setNameError] = useState('')
  const nameInputRef = useRef<HTMLInputElement>(null)
  const [hexInput, setHexInput] = useState(state.custom.color)
  const [dyePart, setDyePart] = useState<PartId | null>(null)
  const [slot, setSlot] = useState<'c1' | 'c2'>('c1')
  const [previewZoom, setPreviewZoom] = useState(1)
  const [accCategory, setAccCategory] = useState<AccessoryCategory>('all')
  const [activeSlot, setActiveSlot] = useState<AccessorySlot | null>(() => {
    const eq = getEquippedAccessories(state.custom)
    return (['hats', 'glasses', 'clips'] as const).find(s => Boolean(eq[s])) ?? null
  })
  const [aiConfig, setAiConfig] = useState<AiCompanionConfig>(readAiConfig)
  useEffect(() => subscribeAiConfig(setAiConfig), [])
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(state.custom), [draft, state.custom])
  const discardedRef = useRef(false)
  const draftRef = useRef(draft)
  const dirtyRef = useRef(dirty)
  const saveCustomRef = useRef(saveCustom)
  useEffect(() => {
    draftRef.current = draft
    dirtyRef.current = dirty
    saveCustomRef.current = saveCustom
  }, [draft, dirty, saveCustom])
  // Auto-commit edits when navigating away via the sidebar unless the user explicitly clicked Discard
  useEffect(() => () => {
    const trimmed = draftRef.current.name.trim()
    if (!discardedRef.current && dirtyRef.current && trimmed) {
      saveCustomRef.current({ ...draftRef.current, name: trimmed })
    }
  }, [])

  // the color currently being edited (whole-pet base, or one slot of one part)
  const partColor = (p: PartId): PartColor => draft.parts?.[p] ?? defaultPartColor(paletteFrom(draft.color), p)
  const editTarget = dyePart ? partColor(dyePart)[slot] : draft.color

  useEffect(() => { setHexInput(editTarget) }, [editTarget])

  const applyColor = (hex: string) => {
    if (!dyePart) { setDraft(d => ({ ...d, color: hex })); return }
    setDraft(d => {
      const cur = d.parts?.[dyePart] ?? defaultPartColor(paletteFrom(d.color), dyePart)
      return { ...d, parts: { ...d.parts, [dyePart]: { ...cur, [slot]: hex } } }
    })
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

  const set = <K extends keyof PetCustom>(k: K, v: PetCustom[K]) => setDraft(d => ({ ...d, [k]: v }))

  const equipped = useMemo(() => getEquippedAccessories(draft), [draft])
  const equippedSlots = (['hats', 'glasses', 'clips'] as const).filter(s => Boolean(equipped[s]))
  const currentSlot: AccessorySlot | null =
    (activeSlot && equipped[activeSlot] ? activeSlot : null) ?? equippedSlots[0] ?? null
  const currentEquipped: EquippedAccessory | null = currentSlot ? (equipped[currentSlot] ?? null) : null

  const applyAccessories = (d: PetCustom, nextAcc: Partial<Record<AccessorySlot, EquippedAccessory>>, focusSlot?: AccessorySlot | null): PetCustom => {
    const primarySlot =
      (focusSlot && nextAcc[focusSlot] ? focusSlot : null) ??
      (['hats', 'glasses', 'clips'] as const).find(s => Boolean(nextAcc[s])) ??
      null
    const primary = primarySlot ? nextAcc[primarySlot] : undefined
    return {
      ...d,
      accessories: nextAcc,
      accessory: primary ? primary.type : 'None',
      accessoryColor: primary?.color,
      accessoryPos: primary ? primary.pos : d.accessoryPos,
    }
  }

  const pickAccessory = (a: Accessory) => {
    if (a === 'None') {
      setActiveSlot(null)
      setDraft(d => applyAccessories(d, {}, null))
      return
    }
    const slot = accessorySlotFor(a)
    setDraft(d => {
      const cur = { ...getEquippedAccessories(d) }
      if (cur[slot]?.type === a) {
        delete cur[slot]
        const nextFocus = (['hats', 'glasses', 'clips'] as const).find(s => Boolean(cur[s])) ?? null
        setActiveSlot(nextFocus)
        return applyAccessories(d, cur, nextFocus)
      }
      cur[slot] = {
        type: a,
        color: ACCESSORY_DEFAULT_COLOR[a],
        pos: accessoryPositionFor(d.species, a),
      }
      setActiveSlot(slot)
      return applyAccessories(d, cur, slot)
    })
  }

  const removeSlot = (slot: AccessorySlot) => {
    setDraft(d => {
      const cur = { ...getEquippedAccessories(d) }
      delete cur[slot]
      const nextFocus = (['hats', 'glasses', 'clips'] as const).find(s => Boolean(cur[s])) ?? null
      setActiveSlot(nextFocus)
      return applyAccessories(d, cur, nextFocus)
    })
  }

  const setActiveSlotColor = (color: string) => {
    if (!currentSlot) return
    setDraft(d => {
      const cur = { ...getEquippedAccessories(d) }
      const item = cur[currentSlot]
      if (!item) return d
      cur[currentSlot] = { ...item, color }
      return applyAccessories(d, cur, currentSlot)
    })
  }

  const moveSlotAccessory = (pos: AccessoryPos, slot?: AccessorySlot) => {
    const target = slot ?? currentSlot
    if (!target) return
    setDraft(d => {
      const cur = { ...getEquippedAccessories(d) }
      const item = cur[target]
      if (!item) return d
      cur[target] = { ...item, pos }
      return applyAccessories(d, cur, target)
    })
  }

  const nudgeAccessory = (dx: number, dy: number) => {
    if (!currentSlot || !currentEquipped) return
    moveSlotAccessory({
      x: Math.max(-1, Math.min(1, currentEquipped.pos.x + dx * 0.06)),
      y: Math.max(0, Math.min(1, currentEquipped.pos.y + dy * 0.06)),
    }, currentSlot)
  }

  const resetAccessoryPosition = () => {
    if (!currentSlot || !currentEquipped) return
    moveSlotAccessory(accessoryPositionFor(draft.species, currentEquipped.type), currentSlot)
  }

  const save = () => {
    const name = draft.name.trim()
    if (!name) {
      setNameError('Give your companion a name before saving.')
      nameInputRef.current?.focus()
      return
    }
    setNameError('')
    setPrevious(structuredClone(state.custom))
    saveCustom({ ...draft, name })
    toast('Companion saved. Your friendship stays with you.')
  }

  const undo = () => {
    if (!previous) return
    saveCustom(previous)
    setHexInput(previous.color)
    setPrevious(null)
    toast('Previous companion profile restored.')
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div>
          <p className="kicker mb-3">{tr("A companion, your way")}</p>
          <h1 className="font-display text-[38px] leading-[1.05] md:text-[46px]">{tr("Make it feel")}<br />{tr("like you.")}</h1>
          <p className="mt-3 text-[13.5px] text-muted-foreground">{tr("Try things on. Nothing changes until you save.")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <span className={`rounded-full px-4 py-2 text-[11px] font-semibold ${dirty ? 'ui-accent-pill' : 'neu-inset text-muted-foreground'}`}>
            {dirty ? tr('● Unsaved changes') : tr('Saved profile · ready to explore')}
          </span>
          {dirty && (
            <button type="button" className="btn-ink" onClick={save}>
              {tr('Apply to My room')} <Check size={14} />
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[330px_minmax(0,1fr)]">
        {/* ——— live preview ——— */}
        <aside className="card-soft self-start p-6 text-center lg:sticky lg:top-24">
          <p className="kicker">{tr("Your little companion")}</p>
          <div className={`neu-inset relative mt-4 h-[280px] overflow-hidden rounded-[22px] bg-[radial-gradient(100%_90%_at_50%_20%,#ffffff_0%,#edf2fb_75%,#e4eaf6_100%)] ${currentEquipped ? 'cursor-grab active:cursor-grabbing' : ''}`}>
            <PetCanvas custom={draft} mode={currentEquipped ? 'accessory' : 'spin'} cameraZoom={previewZoom} onCameraZoomChange={setPreviewZoom}
              activeAccessorySlot={currentSlot}
              onAccessoryMove={(pos, slot) => moveSlotAccessory(pos, slot)} className="absolute inset-0" />
            <div className="neu-card absolute right-2 top-2 z-10 flex items-center gap-1 rounded-full p-1">
              <button type="button" aria-label="Zoom out" title="Zoom out" className="grid h-7 w-7 place-items-center rounded-full text-foreground/75 hover:bg-white/80 hover:text-[#5E8BFF]"
                onClick={() => setPreviewZoom(z => Math.max(0.65, z / 1.15))}><ZoomOut size={14} /></button>
              <span className="min-w-[38px] text-[10px] font-semibold tabular-nums text-foreground/80">{Math.round(previewZoom * 100)}%</span>
              <button type="button" aria-label="Zoom in" title="Zoom in" className="grid h-7 w-7 place-items-center rounded-full text-foreground/75 hover:bg-white/80 hover:text-[#5E8BFF]"
                onClick={() => setPreviewZoom(z => Math.min(2, z * 1.15))}><ZoomIn size={14} /></button>
              <button type="button" aria-label="Reset zoom" title="Reset zoom" className="grid h-7 w-7 place-items-center rounded-full text-foreground/75 hover:bg-white/80 hover:text-[#5E8BFF]"
                onClick={() => setPreviewZoom(1)}><RotateCcw size={12} /></button>
            </div>
            {currentEquipped && (
              <span className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#26314D]/80 px-3 py-1 text-[10px] font-medium tracking-wide text-white">
                Drag to place the {currentEquipped.type.toLowerCase()}
              </span>
            )}
          </div>
          {draft.accessory !== 'None' && <div className="mt-3 flex flex-wrap justify-center gap-2">
            <label className="grid gap-1 text-xs">Accessory horizontal position
              <input type="range" min={-1} max={1} step={0.01} value={draft.accessoryPos.x}
                onChange={event => set('accessoryPos', { ...draft.accessoryPos, x: event.target.valueAsNumber })} />
            </label>
            <label className="grid gap-1 text-xs">Accessory vertical position
              <input type="range" min={0} max={1} step={0.01} value={draft.accessoryPos.y}
                onChange={event => set('accessoryPos', { ...draft.accessoryPos, y: event.target.valueAsNumber })} />
            </label>
          </div>}
          <h2 className="font-display mt-5 text-[24px]">{draft.name || 'Momo'}</h2>
          <p className="mt-1 text-[12px] text-muted-foreground">{speciesLabel(draft.species)} · {draft.pronouns}</p>
          <div className="neu-inset mx-auto mt-4 flex w-fit items-center gap-2 rounded-full px-3.5 py-1.5 text-[11px] font-medium text-muted-foreground">
            <span className="h-4 w-4 rounded-full border border-white/80 shadow-sm" style={{ background: draft.color }} />
            {draft.color.toUpperCase()} · {Math.round(draft.size * 100)}%
          </div>
          <p className="neu-inset mt-5 rounded-2xl p-3 text-[10.5px] leading-relaxed text-muted-foreground">
            A new look, the same friendship.<br />Your care and memories stay with you.
          </p>
          <div className="mt-4 flex flex-col gap-2">
            {dirty && (
              <button type="button" className="btn-ink w-full" onClick={save}>
                {tr('Save to My room')} <Check size={14} />
              </button>
            )}
            <button type="button" className="btn-ghost w-full" onClick={() => {
              if (dirty) {
                if (!draft.name.trim()) {
                  setNameError('Give your companion a name before saving.')
                  nameInputRef.current?.focus()
                  return
                }
                save()
              }
              nav('/')
            }}>
              {dirty ? tr('Save & open My room →') : tr('Open My room →')}
            </button>
            {previous && (
              <button className="btn-ghost w-full" onClick={undo}><Undo2 size={14} /> {tr('Undo last saved look')}</button>
            )}
          </div>
        </aside>

        {/* ——— editor ——— */}
        <section className="card-soft p-6 md:p-8" aria-label="Customize your companion">
          {/* species + name */}
          <div>
            <h3 className="text-[14px] font-semibold">{tr("Choose your companion")}</h3>
            <p className="mb-4 mt-1 text-[12px] text-muted-foreground">{tr("Cats, mice, puppies and bunnies — all sculpted in one soft fluffy mochi style.")}</p>
            <div className="grid grid-cols-3 gap-3 xl:grid-cols-7">
              {SPECIES_LIST.map(sp => (
                <button key={sp} aria-pressed={draft.species === sp}
                  className={`relative rounded-2xl p-3 pb-2.5 text-[12px] font-medium transition-all duration-150 ${draft.species === sp ? 'neu-inset ui-accent-text ring-2 ring-primary/45' : 'neu-card hover:-translate-y-0.5'}`}
                  onClick={() => {
                    setDyePart(null)
                    setDraft(d => {
                      const nextSp = sp as Species
                      const cur = getEquippedAccessories(d)
                      const nextAcc: Partial<Record<AccessorySlot, EquippedAccessory>> = {}
                      for (const s of ['hats', 'glasses', 'clips'] as const) {
                        const item = cur[s]
                        if (item) nextAcc[s] = { ...item, pos: accessoryPositionFor(nextSp, item.type) }
                      }
                      return applyAccessories({ ...d, species: nextSp, color: SPECIES_DEFAULT_COLOR[nextSp], parts: {} }, nextAcc, currentSlot)
                    })
                  }}>
                  {draft.species === sp && <Check size={13} className="ui-accent-text absolute right-2.5 top-2.5" />}
                  <div className="relative mx-auto h-[92px] w-full overflow-hidden rounded-xl bg-[radial-gradient(90%_90%_at_50%_30%,#ffffff_0%,#e7edf8_100%)]">
                    <img src={`/thumbs/${sp}.png`} alt={speciesLabel(sp)} className="h-full w-full object-cover" loading="lazy" />
                  </div>
                  <span className="mt-1.5 block">{speciesLabel(sp)}</span>
                </button>
              ))}
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5 text-[12px] font-semibold">
                Companion name
                <input ref={nameInputRef} value={draft.name} maxLength={20} autoComplete="off" aria-invalid={!!nameError} aria-describedby={nameError ? 'companion-name-error' : undefined}
                  className="neu-inset h-11 rounded-2xl px-3.5 text-[13.5px] outline-none transition focus:ring-2 focus:ring-[#5E8BFF]/35"
                  onChange={e => set('name', e.target.value)} />
              </label>
              <label className="flex flex-col gap-1.5 text-[12px] font-semibold">
                Pronouns
                <select value={draft.pronouns}
                  className="neu-inset h-11 rounded-2xl px-3.5 text-[13.5px] outline-none transition focus:ring-2 focus:ring-[#5E8BFF]/35"
                  onChange={e => set('pronouns', e.target.value as PetCustom['pronouns'])}>
                  {['they / them', 'she / her', 'he / him', 'use name only'].map(p => <option key={p}>{p}</option>)}
                </select>
              </label>
            </div>
            {nameError && <p id="companion-name-error" className="mt-2 text-[12px] text-destructive" role="alert">{nameError}</p>}
          </div>

          {/* color & part dye */}
          <div className="mt-8 border-t border-white/75 pt-8">
            <h3 className="text-[14px] font-semibold">{tr("Color, part by part")}</h3>
            <p className="mb-4 mt-1 text-[12px] text-muted-foreground">{tr("Set a base tone for the whole companion, or dye any part on its own — solid, top-to-bottom or left-to-right.")}</p>

            <div className="mb-4 flex flex-wrap gap-2">
              <button className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11.5px] font-semibold transition-all ${!dyePart ? 'ui-gradient-cta' : 'neu-card text-muted-foreground hover:text-foreground'}`}
                onClick={() => setDyePart(null)} aria-pressed={!dyePart}>
                <span className="h-3 w-3 rounded-full border border-white/80" style={{ background: draft.color }} /> Whole
              </button>
              {SPECIES_PARTS[draft.species].map(p => (
                <button key={p} className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11.5px] font-semibold transition-all ${dyePart === p ? 'ui-gradient-cta' : 'neu-card text-muted-foreground hover:text-foreground'}`}
                  onClick={() => setDyePart(p)} aria-pressed={dyePart === p}>
                  <span className="h-3 w-3 rounded-full border border-white/80" style={{ background: `linear-gradient(135deg, ${partColor(p).c1}, ${partColor(p).c2})` }} />
                  {PART_LABELS[p]}{draft.parts?.[p] ? ' ●' : ''}
                </button>
              ))}
            </div>

            <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_240px]">
              <div>
                {!dyePart ? (
                  <>
                    <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-8 md:grid-cols-4 xl:grid-cols-8">
                      {PRESET_COLORS.map(c => (
                        <button key={c.name} aria-pressed={draft.color === c.hex} title={c.name}
                          className={`group flex flex-col items-center gap-1.5 rounded-2xl p-2.5 transition-all duration-150 ${draft.color === c.hex ? 'neu-inset ring-2 ring-[#5E8BFF]/45' : 'neu-card hover:-translate-y-0.5'}`}
                          onClick={() => applyColor(c.hex)}>
                          <span className="h-7 w-7 rounded-full border border-white/80 shadow-sm transition-transform duration-150 group-hover:scale-110" style={{ background: c.hex }} />
                          <span className="text-[10px] font-medium text-muted-foreground">{c.name}</span>
                        </button>
                      ))}
                    </div>
                    <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
                      The base tone dyes the whole companion at once. Parts marked ● have their own dye — pick one above to edit it.
                    </p>
                  </>
                ) : (
                  <>
                    <div className="flex flex-wrap gap-2">
                      {([['solid', 'Solid', Check], ['vertical', 'Top → bottom', ArrowUpDown], ['horizontal', 'Left → right', ArrowDown]] as const).map(([m, label, Icon]) => (
                        <button key={m} onClick={() => setMode(m)}
                          aria-pressed={partColor(dyePart).mode === m}
                          className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-[11.5px] font-semibold transition-all ${partColor(dyePart).mode === m ? 'ui-gradient-cta' : 'neu-card text-muted-foreground hover:text-foreground'}`}>
                          <Icon size={12} className={m === 'horizontal' ? '-rotate-90' : ''} /> {label}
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
                            {label} <span className="font-mono text-[10px] uppercase text-muted-foreground">{partColor(dyePart)[s]}</span>
                          </button>
                        )
                      })}
                      {draft.parts?.[dyePart] && (
                        <button className="text-[11.5px] text-muted-foreground underline underline-offset-4 hover:text-foreground" onClick={clearPart}>
                          Clear {PART_LABELS[dyePart].toLowerCase()} dye
                        </button>
                      )}
                    </div>
                    <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
                      The wheel and the hex field below edit the selected {slot === 'c1' ? (partColor(dyePart).mode === 'solid' ? 'color' : 'first color') : 'second color'} of the {PART_LABELS[dyePart].toLowerCase()}.
                    </p>
                  </>
                )}
                <div className="mt-4 flex items-center gap-3">
                  <span className="h-9 w-9 shrink-0 rounded-full border border-black/10 shadow-inner" style={{ background: isValidHex(hexInput) ? hexInput : editTarget }} />
                  <input value={hexInput} spellCheck={false} aria-label="Color hex value"
                    className="h-11 w-36 rounded-xl border border-input bg-card px-3.5 font-mono text-[13px] uppercase outline-none transition-colors focus:border-neutral-500"
                    onChange={e => {
                      const raw = e.target.value.trim()
                      const v = !raw ? '' : '#' + raw.replace(/^#+/, '')
                      setHexInput(v)
                      if (isValidHex(v)) applyColor(v.toLowerCase())
                    }} />
                  <span className="text-[11px] text-muted-foreground">{isValidHex(hexInput) ? (dyePart ? `${PART_LABELS[dyePart]} · ${slot === 'c1' ? 'color A' : 'color B'}` : 'Base tone') : 'Enter a hex like #d8cfc4'}</span>
                </div>
              </div>
              <div className="rounded-2xl border border-border/70 bg-secondary/40 p-3">
                <HexColorPicker color={isValidHex(hexInput) ? hexInput : editTarget} onChange={v => { setHexInput(v); applyColor(v) }} />
                <p className="mt-2.5 text-center text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{tr("Palette · drag to mix")}</p>
              </div>
            </div>
          </div>

          {/* size */}
          <div className="mt-8 border-t border-border/70 pt-8">
            <div className="flex items-baseline justify-between">
              <h3 className="text-[14px] font-semibold">{tr("A size that fits your desk")}</h3>
              <span className="font-display text-[20px] italic">{Math.round(draft.size * 100)}%</span>
            </div>
            <p className="mb-4 mt-1 text-[12px] text-muted-foreground">{tr("Drag the bar — from pocket-sized to full presence.")}</p>
            <input type="range" min={0.7} max={1.4} step={0.05} value={draft.size} aria-label="Companion size"
              className="trait-range w-full" style={{ ['--accent' as string]: '#7a9bb5', ['--fill' as string]: `${((draft.size - 0.7) / 0.7) * 100}%` }}
              onChange={e => set('size', Number(e.target.value))} />
            <div className="mt-1.5 flex justify-between text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground"><span>{tr("Petite · 70%")}</span><span>{tr("Grand · 140%")}</span></div>
          </div>

          {/* accessory */}
          <div className="mt-8 border-t border-border/70 pt-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[14px] font-semibold">{tr('A little finishing touch')}</h3>
                <p className="mt-1 text-[12px] text-muted-foreground">Wear up to one from each category (Hat + Glasses + Clip) at the same time.</p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {([
                  ['all', `All (${ACCESSORIES.length})`],
                  ['hats', 'Hats'],
                  ['glasses', 'Glasses'],
                  ['clips', 'Clips'],
                ] as const).map(([cat, label]) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setAccCategory(cat)}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                      accCategory === cat ? 'ui-gradient-cta text-white shadow-sm' : 'neu-btn-ghost h-7 text-[11px]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-5">
              {ACCESSORY_LIST.filter(item => accCategory === 'all' || item.category === accCategory).map(({ id: a, category: slot }) => {
                const isEquipped = equipped[slot]?.type === a
                return (
                  <button key={a} aria-pressed={isEquipped}
                    className={`relative rounded-2xl p-2.5 pb-2 text-[11px] font-medium transition-all duration-150 ${isEquipped ? 'neu-inset ui-accent-text ring-2 ring-primary/45' : 'neu-card hover:-translate-y-0.5'}`}
                    onClick={() => pickAccessory(a)}>
                    {isEquipped && <Check size={12} className="ui-accent-text absolute right-2 top-2" />}
                    <div className="relative mx-auto h-[68px] w-full overflow-hidden rounded-xl bg-[radial-gradient(90%_90%_at_50%_30%,#ffffff_0%,#eef2fa_100%)]" aria-hidden="true">
                      <AccessoryThumb type={a} />
                    </div>
                    <span className="mt-1.5 block truncate">{a}</span>
                  </button>
                )
              })}
            </div>
            {equippedSlots.length > 0 && currentSlot && currentEquipped && (
              <div className="mt-4 rounded-2xl border border-border/70 bg-secondary/30 p-3">
                <div className="mb-3 flex flex-wrap items-center gap-1.5 border-b border-border/60 pb-2.5">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Wearing:</span>
                  {equippedSlots.map(slot => {
                    const item = equipped[slot]!
                    const slotLabel = slot === 'hats' ? 'Hat' : slot === 'glasses' ? 'Glasses' : 'Clip'
                    const active = slot === currentSlot
                    return (
                      <span
                        key={slot}
                        className={`inline-flex items-center gap-1 rounded-full pl-2.5 pr-1.5 py-0.5 text-[11px] font-medium transition ${
                          active ? 'ui-gradient-cta text-white shadow-sm' : 'bg-white/80 text-foreground'
                        }`}
                      >
                        <button type="button" onClick={() => setActiveSlot(slot)} className="hover:underline">
                          {slotLabel}: {item.type}
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${item.type}`}
                          onClick={() => removeSlot(slot)}
                          className="ml-0.5 grid h-4 w-4 place-items-center rounded-full hover:bg-black/15"
                        >
                          ×
                        </button>
                      </span>
                    )
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-[11.5px] text-muted-foreground">Tint the {currentEquipped.type.toLowerCase()}:</span>
                  {PRESET_COLORS.map(c => {
                    const curColor = currentEquipped.color ?? ACCESSORY_DEFAULT_COLOR[currentEquipped.type]
                    return (
                      <button key={c.hex} title={c.name} aria-label={`Tint accessory ${c.name}`} aria-pressed={curColor === c.hex}
                        className={`h-6 w-6 rounded-full border shadow-inner transition-transform duration-150 hover:scale-110 ${curColor === c.hex ? 'border-neutral-700 ring-2 ring-neutral-300' : 'border-black/10'}`}
                        style={{ background: c.hex }}
                        onClick={() => setActiveSlotColor(c.hex)} />
                    )
                  })}
                  <button className="text-[11px] text-muted-foreground underline underline-offset-4 hover:text-foreground"
                    onClick={() => setActiveSlotColor(ACCESSORY_DEFAULT_COLOR[currentEquipped.type])}>
                    Reset tint
                  </button>
                </div>
                <div className="mt-3 flex flex-col gap-2 border-t border-border/60 pt-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-[11px] font-semibold text-foreground">{currentEquipped.type} position</p>
                    <p className="text-[10px] text-muted-foreground">Drag on the preview or nudge with these controls.</p>
                  </div>
                  <NudgeControls label={currentEquipped.type} onMove={nudgeAccessory} onReset={resetAccessoryPosition} />
                </div>
              </div>
            )}
            <button className="mt-3 text-[12px] text-muted-foreground underline underline-offset-4 hover:text-foreground" aria-pressed={equippedSlots.length === 0}
              onClick={() => pickAccessory('None')}>
              {equippedSlots.length === 0 ? '✓ No accessories selected' : 'Clear all accessories'}
            </button>
          </div>

          {/* personality sliders */}
          <div className="mt-8 border-t border-border/70 pt-8">
            <h3 className="text-[14px] font-semibold">{tr("A personality with a little nuance")}</h3>
            <p className="mb-2 mt-1 text-[12px] text-muted-foreground">{tr("Drag each bar freely — every point on the scale is yours.")}</p>
            {TRAITS.map((t, i) => (
              <fieldset key={t.key} className="mt-6">
                <div className="mb-2 flex items-baseline justify-between">
                  <legend className="text-[13px] font-semibold">{t.key}</legend>
                  <span className="rounded-full px-2.5 py-0.5 text-[11px]" style={{ background: t.accent + '22', color: t.accent }}>
                    {traitLabel(i, draft.traits[i])} · {draft.traits[i]}
                  </span>
                </div>
                <input type="range" min={0} max={100} step={1} value={draft.traits[i]} aria-label={t.key}
                  className="trait-range w-full" style={{ ['--accent' as string]: t.accent, ['--fill' as string]: `${draft.traits[i]}%` }}
                  onChange={e => setDraft(d => { const n = structuredClone(d); n.traits[i] = Number(e.target.value); return n })} />
                <div className="mt-1.5 flex justify-between text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground"><span>{t.low}</span><span>{t.high}</span></div>
              </fieldset>
            ))}

            {/* AI speaking voice flavor paired directly with the pet personality sliders */}
            <div className="mt-7 rounded-2xl border border-white/65 bg-white/35 p-4">
              <p className="text-[12.5px] font-semibold text-foreground">Cottage speaking style (AI voice)</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Your four personality sliders above always shape how {draft.name.trim() || state.custom.name} talks. Pick an optional voice flavor below.
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                {(Object.keys(PERSONA_PRESETS) as PersonaPresetId[]).map(id => {
                  const preset = PERSONA_PRESETS[id]
                  const active = aiConfig.personaId === id
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={active}
                      data-testid={`ai-persona-${id}`}
                      onClick={() => {
                        const saved = writeAiConfig({ ...aiConfig, personaId: id })
                        setAiConfig(saved)
                        emitPetCareEvent('persona')
                        toast.success(`Voice style set to ${preset.label}.`)
                      }}
                      className={`rounded-2xl p-2.5 text-left transition-all ${
                        active
                          ? 'neu-inset ring-2 ring-primary/45'
                          : 'neu-card hover:-translate-y-0.5'
                      }`}
                    >
                      <span className="block text-[11.5px] font-semibold text-foreground">{preset.label}</span>
                      <span className="ui-accent-text mt-0.5 block text-[9.5px] font-medium">{preset.badge}</span>
                    </button>
                  )
                })}
              </div>
              {aiConfig.personaId === 'custom' && (
                <label className="mt-3 block">
                  <span className="text-[11px] font-semibold text-foreground">Custom personality note (any language supported)</span>
                  <textarea
                    rows={2}
                    maxLength={600}
                    value={aiConfig.customPersona}
                    placeholder="Example: A shy sleepy cloud-cat who loves strawberry milk and always reminds me to drink water..."
                    onChange={event => setAiConfig(writeAiConfig({ ...aiConfig, customPersona: event.target.value }))}
                    onBlur={() => emitPetCareEvent('persona')}
                    className="mt-1.5 w-full rounded-2xl border border-white/80 bg-white/80 px-3.5 py-2.5 text-[12px] text-foreground outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/25"
                    data-testid="ai-custom-persona"
                  />
                </label>
              )}
            </div>
          </div>

          <div className="mt-9 flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-6">
            <p className="text-[11px] text-muted-foreground">{tr("Your preview is yours to change.")}</p>
            <div className="flex gap-2.5">
              <CancelButton dirty={dirty} onDiscard={() => { discardedRef.current = true; setCustomDraft(null); nav('/') }} />
              <button className="btn-ink" onClick={save}>{tr("Save companion")} <Check size={15} /></button>
            </div>
          </div>
          <div className="mt-5">
            <NamedPresets title={tr("Saved looks")} presets={state.looks} value={{ ...draft, name: draft.name.trim() || state.custom.name }}
              onSave={preset => update(saved => ({ ...saved, looks: savePreset(saved.looks, preset) }))}
              onLoad={look => { setDyePart(null); setDraft(look) }} />
          </div>
        </section>
      </div>
    </div>
  )
}

function CancelButton({ dirty, onDiscard }: { dirty: boolean; onDiscard: () => void }) {
  const tr = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className="btn-ghost" onClick={() => (dirty ? setOpen(true) : onDiscard())}><RotateCcw size={14} /> {tr("Cancel")}</button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-[1.5rem] border-border bg-card sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="font-display text-[22px] italic">{tr('Leave your preview?')}</DialogTitle>
            <DialogDescription className="text-[12.5px] leading-relaxed text-muted-foreground">{tr('Your saved companion stays unchanged. Discard these unsaved changes to continue.')}</DialogDescription>
          </DialogHeader>
          <div className="mt-5 flex justify-end gap-2.5">
            <button className="btn-ghost" onClick={() => setOpen(false)}>{tr("Keep editing")}</button>
            <button className="btn-ink" onClick={onDiscard}>{tr("Discard preview")}</button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
