import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { swimAreaForZone } from '../../server/world-water.mjs'
import { useTranslation } from '../lib/i18n'
import { useAuth } from '../lib/auth'
import { apiJson } from '../lib/api'
import type { WorldPoi } from '../world/worldData'
import { doodleScenes } from '../lib/doodle-scenes'
import MeadowModel from '../pages/MeadowModel'
import { usePet } from '../lib/store'
import { createUuid } from '../lib/uuid'
import { ANIMAL_LIMIT, NAME_LIMIT, POINT_LIMIT, STROKE_LIMIT, loadAnimals, saveAnimal, setAnimalEaten } from '../lib/doodle-storage'
import { HEIGHT, WIDTH, bounds, distance, headSideOf, recognize, trace, type Animal, type HeadSide, type Point, type Rig, type Stroke } from '../lib/doodle'
import { animalSpecies, species, speciesLabel, suggestedSpecies, type ParkMeal, type Species } from '../lib/doodle-ecosystem'

const defaultSceneId = doodleScenes[0].id

const palette = ['#292623', '#9b492e', '#436878', '#44734d']
type Joint = { bone: number; end: 'root' | 'tip' } | { spine: 0 | 1 | 2 }
const pen = (points: number[][]): Stroke => ({ color: palette[0], points: points.map(([x, y]) => ({ x, y })) })
const oval = (x: number, y: number, w: number, h: number) =>
  pen(Array.from({ length: 65 }, (_, i) => [x + w * Math.cos(i * Math.PI / 32), y + h * Math.sin(i * Math.PI / 32)]))
const example = (kind: Species): Stroke[] => kind === 'duck'
  ? [oval(316, 221, 105, 52), oval(237, 148, 40, 37), oval(225, 142, 4, 4),
    pen([[203, 146], [158, 159], [203, 170]]), oval(329, 213, 44, 23),
    pen([[276, 269], [273, 307], [251, 311]]), pen([[326, 269], [322, 312], [302, 316]])]
  : kind === 'sheep'
    ? [pen(Array.from({ length: 113 }, (_, i) => {
      const angle = i * Math.PI / 56
      const wave = 1 + Math.sin(angle * 14) * 0.06
      return [338 + Math.cos(angle) * 113 * wave, 182 + Math.sin(angle) * 55 * wave]
    })), oval(218, 174, 41, 34), oval(200, 165, 4, 4),
    ...[260, 296, 360, 399].map(x => pen([[x, 229], [x + 2, 289]]))]
  : kind === 'fish'
  ? [oval(298, 200, 126, 62), pen([[420, 201], [498, 148], [482, 199], [498, 250], [420, 201]]), oval(223, 186, 5, 5)]
  : [oval(331, 184, 116, 42), oval(203, 152, 36, 36),
    pen([[174, 135], [172, 94], [197, 116]]), pen([[211, 118], [239, 97], [233, 137]]),
    oval(190, 150, 3, 3), oval(214, 150, 3, 3), pen([[444, 180], [477, 160], [492, 122]]),
    ...[248, 294, 362, 409].map(x => pen([[x, 212], [x, 249], [x + 4, 289]]))]

function joints(rig: Rig): { key: Joint; point: Point }[] {
  return [
    ...rig.spine.map((point, i) => ({ key: { spine: i as 0 | 1 | 2 }, point })),
    ...rig.legs.flatMap((leg, bone) => [
      { key: { bone, end: 'root' as const }, point: leg.root },
      { key: { bone, end: 'tip' as const }, point: leg.tip },
    ]),
  ]
}

export default function AnimalDrawingPanel({ landmark, onSaved }: { landmark: WorldPoi; onSaved: () => void }) {
  const tr = useTranslation()
  const { user, csrfToken } = useAuth()
  const { state } = usePet()
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const [color, setColor] = useState(palette[0])
  const [rig, setRig] = useState<Rig | null>(null)
  const [activeJoint, setActiveJoint] = useState<Joint | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [animals, setAnimals] = useState(loadAnimals)
  const [kind, setKind] = useState<Species>('other')
  const [name, setName] = useState('')
  const [shareWithWorld, setShareWithWorld] = useState(false)
  const [exampleKind, setExampleKind] = useState<Species | null>(null)
  const [stage, setStage] = useState<'draw' | 'review' | 'library'>('draw')
  const [saveError, setSaveError] = useState(false)
  const [publishError, setPublishError] = useState('')
  const [saving, setSaving] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const savingRef = useRef(false)
  const drawing = useRef<HTMLCanvasElement>(null)
  const editor = useRef<HTMLElement>(null)
  const drag = useRef<{ pointer: number; stroke?: Point[]; joint?: Joint } | null>(null)
  const box = bounds(strokes)
  const canReview = box.width >= 24 && box.height >= 14
  const zoneId = landmark.zoneId
  const habitat = doodleScenes.find(item => item.id === zoneId)
  const fishAllowed = kind !== 'fish' || Boolean(swimAreaForZone(zoneId))
  const sceneId = habitat?.id ?? defaultSceneId
  const sceneAnimals = animals.filter(animal => (animal.worldZoneId ?? animal.sceneId ?? defaultSceneId) === zoneId)

  useEffect(() => {
    const ctx = drawing.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, WIDTH, HEIGHT)
    trace(ctx, strokes)
    if (stage !== 'review' || !rig) return
    ctx.strokeStyle = '#664483'
    ctx.lineWidth = 3
    ctx.setLineDash([5, 4])
    const line = (points: Point[]) => {
      ctx.beginPath()
      points.forEach(({ x, y }, index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y))
      ctx.stroke()
    }
    line(rig.spine)
    rig.legs.forEach(({ root, tip }) => line([root, tip]))
    ctx.setLineDash([])
    for (const { key, point } of joints(rig)) {
      const selected = activeJoint && ('spine' in key
        ? 'spine' in activeJoint && key.spine === activeJoint.spine
        : 'bone' in activeJoint && key.bone === activeJoint.bone && key.end === activeJoint.end)
      ctx.beginPath()
      ctx.arc(point.x, point.y, 6, 0, Math.PI * 2)
      ctx.fillStyle = selected ? '#f1ae94' : '#fffcf8'
      ctx.fill()
      ctx.stroke()
    }
    const [start, , end] = rig.spine
    const headIsStart = (start.x <= end.x) === (headSideOf(strokes, rig) === 'left')
    const head = headIsStart ? start : end
    ctx.fillStyle = '#664483'
    ctx.font = 'bold 16px sans-serif'
    const headLabel = tr('Head')
    ctx.fillText(headLabel, Math.max(6, Math.min(WIDTH - ctx.measureText(headLabel).width - 6, head.x - 12)), head.y >= 25 ? head.y - 12 : head.y + 26)
  }, [stage, strokes, rig, activeJoint, tr])

  const coordinate = (event: PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    return {
      x: Math.round(Math.max(0, Math.min(WIDTH, (event.clientX - rect.left) * WIDTH / rect.width))),
      y: Math.round(Math.max(0, Math.min(HEIGHT, (event.clientY - rect.top) * HEIGHT / rect.height))),
    }
  }
  const moveJoint = (joint: Joint, point: Point) => setRig(previous => {
    if (!previous) return previous
    if ('spine' in joint) {
      const spine: Rig['spine'] = [...previous.spine]
      spine[joint.spine] = point
      return { ...previous, spine }
    }
    return { ...previous, legs: previous.legs.map((leg, i) => i === joint.bone ? { ...leg, [joint.end]: point } : leg) }
  })
  const start = (event: PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0 || drag.current) return
    const point = coordinate(event)
    if (stage === 'review' && rig) {
      const limit = 24 * WIDTH / event.currentTarget.clientWidth
      const joint = joints(rig).sort((a, b) => distance(a.point, point) - distance(b.point, point))[0]
      if (distance(joint.point, point) > limit) return
      drag.current = { pointer: event.pointerId, joint: joint.key }
      setActiveJoint(joint.key)
    } else {
      if (strokes.length >= STROKE_LIMIT) return
      drag.current = { pointer: event.pointerId, stroke: [point] }
      setStrokes(value => [...value, { points: [point], color }])
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const move = (event: PointerEvent<HTMLCanvasElement>) => {
    const active = drag.current
    if (!active || active.pointer !== event.pointerId) return
    const point = coordinate(event)
    if (active.joint) moveJoint(active.joint, point)
    if (!active.stroke || active.stroke.length >= POINT_LIMIT || distance(active.stroke.at(-1)!, point) < 1) return
    active.stroke.push(point)
    const points = [...active.stroke]
    setStrokes(value => [...value.slice(0, -1), { points, color }])
  }
  const stop = (event: PointerEvent<HTMLCanvasElement>) => {
    if (drag.current?.pointer !== event.pointerId) return
    drag.current = null
    setActiveJoint(null)
  }
  const newDrawing = () => {
    setName('')
    setExampleKind(null)
    setStrokes([])
    setRig(null)
    setEditingId(null)
    setShareWithWorld(false)
    setPublishError('')
    setSaveError(false)
    setStage('draw')
    requestAnimationFrame(() => editor.current?.scrollIntoView({ block: 'start' }))
  }
  const editAnimal = (animal: Animal) => {
    setName(animal.name ?? '')
    setKind(animalSpecies(animal))
    setStrokes(animal.strokes)
    setRig(animal.rig)
    setEditingId(animal.id)
    setShareWithWorld(animal.shared === true && Boolean(animal.publishedBy) && animal.publishedBy === user?.id)
    setPublishError('')
    setSaveError(false)
    setStage('review')
    requestAnimationFrame(() => editor.current?.scrollIntoView({ block: 'start' }))
  }
  const ready = rig && (rig.kind === 'fish' ? distance(rig.spine[0], rig.spine[2]) > 8 : rig.legs.length > 0 && rig.legs.every(leg => distance(leg.root, leg.tip) > 5))
  const release = async () => {
    if (!ready || !rig || !name.trim() || savingRef.current) return
    const previous = animals.find(animal => animal.id === editingId)
    const share = shareWithWorld && fishAllowed
    const animal: Animal = {
      id: editingId ?? createUuid(), rig: { ...rig, headSide: headSideOf(strokes, rig) },
      strokes, name: name.trim(), species: kind, sceneId,
      worldZoneId: zoneId, shared: previous?.shared, publishedBy: previous?.publishedBy,
    }
    setSaveError(false)
    setPublishError('')
    savingRef.current = true
    setSaving(true)
    try {
      setAnimals(saveAnimal(animal, editingId !== null))
      setEditingId(animal.id)
      if (share || previous?.publishedBy) {
        if (!user || (previous?.publishedBy && previous.publishedBy !== user.id)) {
          setPublishError('Sign in with the account that owns this shared drawing.')
          return
        }
        try {
          const path = '/api/shared-doodles/' + encodeURIComponent(animal.id)
          if (share) {
            await apiJson(path, 'PUT', { ...animal, shared: true, publishedBy: undefined }, csrfToken)
          } else {
            await apiJson(path, 'DELETE', undefined, csrfToken)
          }
        } catch (error) {
          setPublishError(error instanceof Error ? error.message : 'Could not update sharing. Try again.')
          return
        }
      }
      setAnimals(saveAnimal({ ...animal, shared: share, publishedBy: share ? user?.id : undefined }, true))
      setEditingId(null)
      setStage('library')
      onSaved()
    } catch {
      setSaveError(true)
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const recordMeal = (meal: ParkMeal) => {
    if (!meal.prey) return true
    try {
      setAnimals(setAnimalEaten(meal.prey, true))
      return true
    } catch {
      setSaveError(true)
      return false
    }
  }
  const restore = (id: string) => {
    try {
      setAnimals(setAnimalEaten(id, false))
      setSaveError(false)
    } catch {
      setSaveError(true)
    }
  }
  const showExample = (kind: Species) => {
    setExampleKind(kind)
    setStrokes(example(kind))
  }
  const selectSpecies = (next: Species) => {
    setKind(next)
    const mode = next === 'fish' ? 'fish' : 'walker'
    if (rig?.kind !== mode) setRig({ ...recognize(strokes, mode), headSide: rig?.headSide })
  }
  const title = (animal: Animal) => animal.name ?? tr(speciesLabel[animalSpecies(animal)])
  return <div className="meadow-workspace mx-auto max-w-6xl space-y-5">
    {stage !== 'library' && <section ref={editor} className="card-soft meadow-paper scroll-mt-20 space-y-4 p-4 sm:p-6">
      <h2 className="font-display text-2xl">{stage === 'draw' ? tr("Draw an animal") : tr("Check the skeleton")}</h2>
      <p className="text-sm text-muted-foreground">{stage === 'draw'
        ? tr('Draw a side view. Leave space between the legs, or draw a fish with a clear head and tail.')
        : tr('Drag the joints to match your drawing. Add or remove legs if needed.')}</p>
      <canvas ref={drawing} width={WIDTH} height={HEIGHT} aria-label={ tr("Animal drawing canvas")}
        onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}
        className={`meadow-sketch-paper block h-auto w-full touch-none rounded-[18px] border ${stage === 'draw' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'}`} />
      {stage === 'draw' ? <>
        <div className="flex flex-wrap items-center gap-2">
          {palette.map((ink, index) => <button key={ink} type="button" aria-pressed={color === ink} aria-label={['Black', 'Brown', 'Blue', 'Green'][index]}
            className="h-8 w-8 rounded-full border-2 border-white aria-pressed:ring-2 aria-pressed:ring-foreground" style={{ background: ink }} onClick={() => setColor(ink)} />)}
          <button className="btn-ghost" disabled={!strokes.length} onClick={() => setStrokes(items => items.slice(0, -1))}>{ tr("Undo stroke")}</button>
          <button className="btn-ghost" disabled={!strokes.length} onClick={newDrawing}>{'Clear'}</button>
        </div>
        <div className="flex flex-wrap gap-2">
          {!strokes.length && <>
            <button className="btn-ghost" onClick={() => showExample('other')}>{ tr("Try a cat example")}</button>
            <button className="btn-ghost" onClick={() => showExample('fish')}>{ tr("Try a fish example")}</button>
            <button className="btn-ghost" onClick={() => showExample('duck')}>{tr('Try a duck example')}</button>
            <button className="btn-ghost" onClick={() => showExample('sheep')}>{tr('Try a sheep example')}</button>
          </>}
          <button className="btn-ink" disabled={!canReview} onClick={() => { const detected = recognize(strokes, exampleKind === 'fish' ? 'fish' : exampleKind ? 'walker' : 'auto')
            setRig(detected)
            setKind(exampleKind ?? suggestedSpecies(detected))
            setStage('review') }}>{ tr("Detect skeleton")}</button>
          <button className="btn-ghost" onClick={() => setStage('library')}>My animals ({sceneAnimals.length})</button>
        </div>
      </> : rig && <>
        <div className="flex flex-wrap items-center gap-2">
          <label className="grid gap-1 text-sm">{tr('Animal name')}
            <input className="meadow-field rounded-lg p-2" value={name} maxLength={NAME_LIMIT} required onChange={event => setName(event.target.value)} />
          </label>
          <label className="grid gap-1 text-sm">{tr('Animal species')}
            <select className="meadow-field rounded-lg p-2" value={kind} onChange={event => selectSpecies(event.target.value as Species)}>
              {species.map(item => <option key={item} value={item}>{tr(speciesLabel[item])}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm">{ tr("Head direction")}
            <select className="meadow-field rounded-lg p-2" value={headSideOf(strokes, rig)} onChange={event => setRig({ ...rig, headSide: event.target.value as HeadSide })}>
              <option value="left">{'Head on the left'}</option><option value="right">{'Head on the right'}</option>
            </select>
          </label>
          <p role="status" className="text-sm">{rig.kind === 'fish' ? '1 spine' : `${rig.legs.length} legs · 1 spine`}</p>
          <label className="flex max-w-md items-start gap-2 rounded-xl border border-[#c8d4b8] bg-white/55 p-3 text-sm">
            <input type="checkbox" className="mt-1 accent-[#57734f]" checked={shareWithWorld && fishAllowed} disabled={saving || !user || !fishAllowed} onChange={event => setShareWithWorld(event.target.checked)} />
            <span><span className="font-semibold">Share in Sunny Meadow</span><span className="mt-0.5 block text-xs opacity-75">{!user
              ? 'Sign in to share this drawing. You can save it privately now.'
              : !fishAllowed ? 'Choose a landmark with a pond, lake or coast to share your fish.'
              : 'Other players can meet this animal. You can turn sharing off later.'}</span></span>
          </label>
          {rig.kind === 'walker' && <button className="btn-ghost" disabled={rig.legs.length >= 8} onClick={() => {
            const x = box.left + box.width * (0.2 + (rig.legs.length % 4) * 0.16)
            setRig({ ...rig, legs: [...rig.legs, { root: { x, y: box.top + box.height * 0.6 }, tip: { x, y: box.bottom } }] })
          }}>{'Add a leg'}</button>}
        </div>
        <details className="rounded-xl border p-3 text-sm">
          <summary className="cursor-pointer">{'Adjust joints with keyboard'}</summary>
          {joints(rig).map(({ key, point }, i) => <div key={i} className="mt-2 flex flex-wrap items-center gap-2">
            <span className="min-w-32">{'spine' in key
              ? `Spine point ${key.spine + 1}`
              : `Leg ${key.bone + 1} ${key.end}`}</span>
            {(['x', 'y'] as const).map(axis => <label key={axis}>{axis.toUpperCase()} <input aria-label={`${i + 1} ${axis}`} className="w-16 rounded border px-1" type="number"
              min={0} max={axis === 'x' ? WIDTH : HEIGHT} value={Math.round(point[axis])}
              onChange={event => moveJoint(key, { ...point, [axis]: Math.max(0, Math.min(axis === 'x' ? WIDTH : HEIGHT, Number(event.target.value))) })} /></label>)}
            {'bone' in key && key.end === 'tip' && <button className="btn-ghost" onClick={() => setRig({ ...rig, legs: rig.legs.filter((_, leg) => leg !== key.bone) })}>{'Remove leg'}</button>}
          </div>)}
        </details>
        <div className="flex flex-wrap gap-2">
          <button className="btn-ghost" disabled={saving} onClick={() => {
            setStage(editingId ? 'library' : 'draw')
            setEditingId(null)
          }}>{editingId ? tr("Cancel") : 'Edit drawing'}</button>
          <button className="btn-ink" disabled={saving || !ready || !name.trim() || (!editingId && animals.length >= ANIMAL_LIMIT)} onClick={() => void release()}>
            {saving ? 'Saving…' : editingId ? tr("Save changes") : 'Save animal'}
          </button>
        </div>
        {!ready && <p className="text-sm text-muted-foreground">{'Add or separate the joints before confirming.'}</p>}
        {!editingId && animals.length >= ANIMAL_LIMIT && <p role="status" className="text-sm">Your local collection has reached its {ANIMAL_LIMIT}-animal limit.</p>}
        {saveError && <p role="alert" className="text-sm">{'Could not save this animal. Try again.'}</p>}
        {publishError && <p role="alert" className="text-sm">{publishError}</p>}
      </>}
    </section>}
    {stage === 'library' && <section className="card-soft space-y-4 p-4 sm:p-6" aria-label={tr('Animals in this scene')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-2xl">My animals</h2>
        <button type="button" className="btn-ink" onClick={newDrawing}>{tr('Draw an animal')}</button>
      </div>
      {!sceneAnimals.length && <p className="text-sm text-muted-foreground">You have no saved animals at this landmark yet.</p>}
      <div className="flex flex-wrap gap-2">
        {sceneAnimals.filter(animal => !animal.eaten).map(animal => {
          const box = bounds(animal.strokes)
          return <button key={animal.id} className="btn-ghost" onClick={() => editAnimal(animal)}>
            <svg aria-hidden="true" width="32" height="24" viewBox={`${box.left - 4} ${box.top - 4} ${box.width + 8} ${box.height + 8}`}>
              {animal.strokes.map(({ points, color }, i) => <polyline key={i} points={points.map(({ x, y }) => `${x},${y}`).join(' ')} fill="none" stroke={color} strokeWidth="1.3" vectorEffect="non-scaling-stroke" />)}
            </svg>
            {title(animal)} <span className="text-xs opacity-70">{animal.publishedBy ? 'Shared' : 'Private'}</span>
          </button>
        })}
      </div>
        {habitat && sceneAnimals.some(animal => !animal.eaten && !animal.publishedBy) && <details className="rounded-xl border p-3" onToggle={event => setPreviewOpen(event.currentTarget.open)}>
          <summary className="cursor-pointer text-sm">Preview my private animals</summary>
          {previewOpen && <div className="mt-3">
            <MeadowModel scene={habitat} compact residents={{ animals: sceneAnimals.filter(animal => !animal.publishedBy), still: state.motion, onMeal: recordMeal }} />
            <p className="text-sm text-muted-foreground">{tr('Sheep and rabbits eat grass. Ducks eat fish. Foxes and wolves hunt on land.')}</p>
          </div>}
        </details>}
        {sceneAnimals.some(animal => animal.eaten) && <details className="rounded-xl border p-3 text-sm">
          <summary>{tr('Eaten animals')}</summary>
          <div className="mt-2 flex flex-wrap gap-2">
            {sceneAnimals.filter(animal => animal.eaten).map(animal =>
              <button key={animal.id} type="button" className="btn-ghost" onClick={() => restore(animal.id)}>{tr('Restore animal')} {title(animal)}</button>)}
          </div>
        </details>}
        {saveError && <p role="alert" className="text-sm">Could not save animal changes.</p>}
    </section>}
  </div>
}
