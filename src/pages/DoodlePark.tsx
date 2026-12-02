import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { useTranslation } from '../lib/i18n'
import { Link } from 'react-router'
import { usePet } from '../lib/store'
import { createUuid } from '../lib/uuid'
import { ANIMAL_LIMIT, POINT_LIMIT, STROKE_LIMIT, loadAnimals, saveAnimal } from '../lib/doodle-storage'
import { HEIGHT, WIDTH, animatePoint, bounds, distance, headSideOf, movementFacing, recognize, trace, type Animal, type HeadSide, type Point, type Rig, type Stroke } from '../lib/doodle'

const palette = ['#292623', '#9b492e', '#436878', '#44734d']
type Joint = { bone: number; end: 'root' | 'tip' } | { spine: 0 | 1 | 2 }
const pen = (points: number[][]): Stroke => ({ color: palette[0], points: points.map(([x, y]) => ({ x, y })) })
const oval = (x: number, y: number, w: number, h: number) =>
  pen(Array.from({ length: 65 }, (_, i) => [x + w * Math.cos(i * Math.PI / 32), y + h * Math.sin(i * Math.PI / 32)]))
const example = (kind: Rig['kind']): Stroke[] => kind === 'fish'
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

function Habitat({ animals, kind, still, label }: { animals: Animal[]; kind: Rig['kind']; still: boolean; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const elapsed = useRef(0)
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    const residents = animals.filter(animal => animal.rig.kind === kind).map(animal => ({
      ...animal, rig: { ...animal.rig, headSide: headSideOf(animal.strokes, animal.rig) }, box: bounds(animal.strokes),
    }))
    let frame = 0
    let previousFrame = performance.now()
    const render = (now: number) => {
      if (!still) elapsed.current += Math.max(0, Math.min(50, now - previousFrame)) / 1000
      previousFrame = now
      const t = elapsed.current
      ctx.clearRect(0, 0, WIDTH, HEIGHT)
      residents.forEach(({ strokes, rig, box }, index) => {
        const scale = 100 / Math.max(1, box.width, box.height)
        const phase = t * (0.4 + (index % 3) * 0.09) + index * 2
        const fish = kind === 'fish'
        const x = 320 + Math.sin(phase) * (fish ? 183 : 233)
        const y = (fish ? 188 : 248) + (index % 3) * 34 + Math.cos(phase * 1.3) * (fish ? 26 : 5)
        ctx.save()
        ctx.translate(x, y)
        if (!fish) {
          ctx.fillStyle = '#34431c25'
          ctx.beginPath()
          ctx.ellipse(0, 43, 39, 7, 0, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.scale(movementFacing(rig.headSide, Math.cos(phase)) * scale, scale)
        ctx.translate(-(box.left + box.width / 2), -(box.top + box.height / 2))
        trace(ctx, strokes, point => t === 0 ? point : animatePoint(point, rig, t + index))
        ctx.restore()
      })
      if (!still && residents.length) frame = requestAnimationFrame(render)
    }
    render(performance.now())
    return () => cancelAnimationFrame(frame)
  }, [animals, kind, still])
  const pond = kind === 'fish'
  return <div className={`relative overflow-hidden rounded-2xl ${pond ? 'bg-[#d8e9d2]' : 'bg-gradient-to-b from-[#dcecec] via-[#edf0c9] to-[#a6bf79]'}`}>
    <div aria-hidden="true" className={`absolute ${pond ? 'inset-x-[8%] inset-y-[13%] rounded-[45%] border-8 border-[#bee1d9] bg-gradient-to-br from-[#9bd5d3] to-[#77b8c4]' : 'inset-x-[-12%] bottom-[-30%] top-[37%] rounded-[50%] bg-[#c5d99c]'}`} />
    <div aria-hidden="true" className={`absolute ${pond ? 'right-[20%] top-[28%] h-[4%] w-[18%] rounded-[50%] border-t-2 border-white/60' : 'left-[13%] top-[11%] h-[10%] w-[6%] rounded-full bg-[#fff6c9]'}`} />
    <canvas ref={canvas} width={WIDTH} height={HEIGHT} role="img" aria-label={label} className="relative block h-auto w-full" />
  </div>
}

export default function DoodlePark() {
  const tr = useTranslation()
  const { state } = usePet()
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const [color, setColor] = useState(palette[0])
  const [rig, setRig] = useState<Rig | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [animals, setAnimals] = useState(loadAnimals)
  const [habitat, setHabitat] = useState<Rig['kind']>(() => animals.at(-1)?.rig.kind ?? 'walker')
  const [stage, setStage] = useState<'draw' | 'review' | 'habitat'>(() => animals.length ? 'habitat' : 'draw')
  const [saveError, setSaveError] = useState(false)
  const [paused, setPaused] = useState(false)
  const [reduced, setReduced] = useState(false)
  const drawing = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ pointer: number; stroke?: Point[]; joint?: Joint } | null>(null)
  const box = bounds(strokes)
  const canReview = box.width >= 24 && box.height >= 14

  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReduced(preference.matches)
    sync()
    preference.addEventListener('change', sync)
    return () => preference.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    const ctx = drawing.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, WIDTH, HEIGHT)
    trace(ctx, strokes)
    if (stage !== 'review' || !rig) return
    ctx.strokeStyle = '#176c71'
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
    for (const { point } of joints(rig)) {
      ctx.beginPath()
      ctx.arc(point.x, point.y, 6, 0, Math.PI * 2)
      ctx.fillStyle = '#f8fffd'
      ctx.fill()
      ctx.stroke()
    }
    const [start, , end] = rig.spine
    const headIsStart = (start.x <= end.x) === (headSideOf(strokes, rig) === 'left')
    const head = headIsStart ? start : end
    ctx.fillStyle = '#176c71'
    ctx.font = 'bold 16px sans-serif'
    ctx.fillText('Head', Math.max(6, Math.min(WIDTH - 46, head.x - 12)), head.y >= 25 ? head.y - 12 : head.y + 26)
  }, [stage, strokes, rig])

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
    if (drag.current?.pointer === event.pointerId) drag.current = null
  }
  const newDrawing = () => {
    setStrokes([])
    setRig(null)
    setEditingId(null)
    setStage('draw')
  }
  const editAnimal = (animal: Animal) => {
    setStrokes(animal.strokes)
    setRig(animal.rig)
    setEditingId(animal.id)
    setSaveError(false)
    setStage('review')
  }
  const ready = rig && (rig.kind === 'fish' ? distance(rig.spine[0], rig.spine[2]) > 8 : rig.legs.length > 0 && rig.legs.every(leg => distance(leg.root, leg.tip) > 5))
  const release = () => {
    if (!ready || !rig) return
    setSaveError(false)
    const animal = { id: editingId ?? createUuid(), rig: { ...rig, headSide: headSideOf(strokes, rig) }, strokes }
    try {
      setAnimals(saveAnimal(animal, editingId !== null))
      setHabitat(rig.kind)
      setEditingId(null)
      setStage('habitat')
    } catch {
      setSaveError(true)
    }
  }

  return <div className="mx-auto max-w-4xl space-y-5">
    <Link className="text-sm text-muted-foreground underline underline-offset-4" to="/">{ tr("Back to my room")}</Link>
    <h1 className="font-display text-4xl md:text-5xl">{tr("Doodle Park")}</h1>
    <p className="text-sm text-muted-foreground">{tr("Your animals are saved in this browser.")}</p>
    {stage !== 'habitat' ? <section className="card-soft space-y-4 p-4 sm:p-6">
      <h2 className="font-display text-2xl">{stage === 'draw' ? tr("Draw an animal") : tr("Check the skeleton")}</h2>
      <p className="text-sm text-muted-foreground">{stage === 'draw'
        ? 'Draw a side view. Leave space between the legs, or draw a fish with a clear head and tail.'
        : 'Drag the joints to match your drawing. Add or remove legs if needed.'}</p>
      <canvas ref={drawing} width={WIDTH} height={HEIGHT} aria-label={ tr("Animal drawing canvas")}
        onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}
        className={`block h-auto w-full touch-none rounded-2xl border bg-[#fffdf7] ${stage === 'draw' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'}`} />
      {stage === 'draw' ? <>
        <div className="flex flex-wrap items-center gap-2">
          {palette.map((ink, index) => <button key={ink} type="button" aria-pressed={color === ink} aria-label={['Black', 'Brown', 'Blue', 'Green'][index]}
            className="h-8 w-8 rounded-full border-2 border-white aria-pressed:ring-2 aria-pressed:ring-foreground" style={{ background: ink }} onClick={() => setColor(ink)} />)}
          <button className="btn-ghost" disabled={!strokes.length} onClick={() => setStrokes(items => items.slice(0, -1))}>{ tr("Undo stroke")}</button>
          <button className="btn-ghost" disabled={!strokes.length} onClick={newDrawing}>{'Clear'}</button>
        </div>
        <div className="flex flex-wrap gap-2">
          {!strokes.length && <>
            <button className="btn-ghost" onClick={() => setStrokes(example('walker'))}>{ tr("Try a cat example")}</button>
            <button className="btn-ghost" onClick={() => setStrokes(example('fish'))}>{ tr("Try a fish example")}</button>
          </>}
          <button className="btn-ink" disabled={!canReview} onClick={() => { setRig(recognize(strokes, 'auto')); setStage('review') }}>{ tr("Detect skeleton")}</button>
          {!!animals.length && <button className="btn-ghost" onClick={() => setStage('habitat')}>{'Visit habitat'}</button>}
        </div>
      </> : rig && <>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm">{'Movement'}
            <select className="rounded border p-2" value={rig.kind} onChange={event => setRig({ ...recognize(strokes, event.target.value as Rig['kind']), headSide: rig.headSide })}>
              <option value="walker">{'Walk'}</option><option value="fish">{'Swim'}</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm">{ tr("Head direction")}
            <select className="rounded border p-2" value={headSideOf(strokes, rig)} onChange={event => setRig({ ...rig, headSide: event.target.value as HeadSide })}>
              <option value="left">{'Head on the left'}</option><option value="right">{'Head on the right'}</option>
            </select>
          </label>
          <p role="status" className="text-sm">{rig.kind === 'fish' ? '1 spine' : `${rig.legs.length} legs · 1 spine`}</p>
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
          <button className="btn-ghost" onClick={() => { setStage(editingId ? 'habitat' : 'draw'); setEditingId(null) }}>{editingId ? tr("Cancel") : 'Edit drawing'}</button>
          <button className="btn-ink" disabled={!ready || (!editingId && animals.length >= ANIMAL_LIMIT)} onClick={release}>{editingId ? tr("Save changes") : rig.kind === 'fish' ? tr("Confirm and enter pond") : tr("Confirm and enter meadow")}</button>
        </div>
        {!ready && <p className="text-sm text-muted-foreground">{'Add or separate the joints before confirming.'}</p>}
        {!editingId && animals.length >= ANIMAL_LIMIT && <p role="status" className="text-sm">This park has reached its {ANIMAL_LIMIT}-animal limit.</p>}
        {saveError && <p role="alert" className="text-sm">{'Could not save this animal. Try again.'}</p>}
      </>}
    </section> : <section className="card-soft space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap gap-2">
        <button className="btn-ghost" aria-pressed={habitat === 'walker'} onClick={() => setHabitat('walker')}>{ tr("Meadow")}</button>
        <button className="btn-ghost" aria-pressed={habitat === 'fish'} onClick={() => setHabitat('fish')}>{ tr("Pond")}</button>
        <button className="btn-ghost" aria-pressed={paused} disabled={reduced || state.motion} onClick={() => setPaused(value => !value)}>{paused ? 'Resume motion' : 'Pause motion'}</button>
        <button className="btn-ink ml-auto" onClick={newDrawing}>{ tr("Draw another animal")}</button>
      </div>
      <Habitat animals={animals} kind={habitat} still={paused || reduced || state.motion} label={habitat === 'fish' ? 'Fish pond' : 'Animal meadow'} />
      <div className="flex flex-wrap gap-2">
        {animals.filter(animal => animal.rig.kind === habitat).map((animal, index) => {
          const box = bounds(animal.strokes)
          return <button key={animal.id} className="btn-ghost" onClick={() => editAnimal(animal)}>
            <svg aria-hidden="true" width="32" height="24" viewBox={`${box.left - 4} ${box.top - 4} ${box.width + 8} ${box.height + 8}`}>
              {animal.strokes.map(({ points, color }, i) => <polyline key={i} points={points.map(({ x, y }) => `${x},${y}`).join(' ')} fill="none" stroke={color} strokeWidth="1.3" vectorEffect="non-scaling-stroke" />)}
            </svg>
            {`Edit animal ${index + 1}`}
          </button>
        })}
      </div>
      {!animals.some(animal => animal.rig.kind === habitat) && <p className="text-sm text-muted-foreground">{'No animals in this habitat yet.'}</p>}
    </section>}
  </div>
}
