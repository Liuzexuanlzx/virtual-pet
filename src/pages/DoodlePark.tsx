import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { useTranslation } from '../lib/i18n'
import { Link } from 'react-router'
import { usePet } from '../lib/store'
import { createUuid } from '../lib/uuid'
import { ANIMAL_LIMIT, NAME_LIMIT, POINT_LIMIT, STROKE_LIMIT, loadAnimals, saveAnimal, setAnimalEaten } from '../lib/doodle-storage'
import { HEIGHT, WIDTH, animatePoint, bounds, distance, headSideOf, movementFacing, recognize, trace, type Animal, type HeadSide, type Point, type Rig, type Stroke } from '../lib/doodle'
import { LANDSCAPE_HEIGHT, LANDSCAPE_WIDTH, isPondWater, landscapeColors, landscapeFit, paintLandscape, paintLandscapeMotion } from '../lib/doodle-landscape'
import { animalSpecies, createEcosystem, inParkPond, species, speciesLabel, stepEcosystem, suggestedSpecies, syncEcosystem, type ParkMeal, type Species } from '../lib/doodle-ecosystem'
import './DoodlePark.css'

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

function Habitat({ animals, still, quiet, onToggleQuiet, onMeal }: {
  animals: Animal[]; still: boolean; quiet: boolean; onToggleQuiet: () => void; onMeal: (meal: ParkMeal) => boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const backdrop = useRef<HTMLCanvasElement>(null)
  const repaint = useRef<(() => void) | null>(null)
  const ripple = useRef<{ x: number; y: number; time: number } | null>(null)
  const elapsed = useRef(0)
  const [hour, setHour] = useState(7)
  const [world] = useState(createEcosystem)
  const tr = useTranslation()
  const mood = landscapeColors(hour)
  useEffect(() => {
    const overlay = canvas.current
    const background = backdrop.current
    const ctx = overlay?.getContext('2d')
    const art = background?.getContext('2d')
    if (!ctx || !overlay || !art || !background) return
    const sheet = document.createElement('canvas')
    sheet.width = LANDSCAPE_WIDTH
    sheet.height = LANDSCAPE_HEIGHT
    const sheetContext = sheet.getContext('2d')
    if (!sheetContext) return
    paintLandscape(sheetContext, hour)
    const colors = landscapeColors(hour)
    syncEcosystem(world, animals, elapsed.current)
    const residents = animals.filter(animal => !animal.eaten).map(animal => ({
      ...animal, rig: { ...animal.rig, headSide: headSideOf(animal.strokes, animal.rig) }, box: bounds(animal.strokes),
    }))
    let frame = 0
    const draw = () => {
      const t = elapsed.current
      const width = overlay.clientWidth
      const height = overlay.clientHeight
      if (!width || !height) return
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.6)
      const pixelsWide = Math.max(1, Math.round(width * pixelRatio))
      const pixelsHigh = Math.max(1, Math.round(height * pixelRatio))
      const fit = landscapeFit(width, height)
      for (const layer of [overlay, background]) {
        if (layer.width !== pixelsWide) layer.width = pixelsWide
        if (layer.height !== pixelsHigh) layer.height = pixelsHigh
      }
      for (const layer of [ctx, art]) {
        layer.resetTransform()
        layer.clearRect(0, 0, pixelsWide, pixelsHigh)
        layer.setTransform(pixelRatio * fit.scale, 0, 0, pixelRatio * fit.scale, pixelRatio * fit.left, pixelRatio * fit.top)
      }
      art.drawImage(sheet, 0, 0)
      paintLandscapeMotion(art, t, colors, world.growingUntil, ripple.current, still)
      const labels: { x: number; y: number; text: string }[] = []
      for (const [index, { id, strokes, rig, box, name }] of residents.entries()) {
        const resident = world.residents.get(id)
        if (!resident) continue
        const { x, y } = resident.position
        const fish = resident.kind === 'fish'
        const swimming = fish || (resident.kind === 'duck' && inParkPond(resident.position))
        const size = fish ? 60 : resident.kind === 'duck' ? 65 : 77
        const scale = size / Math.max(1, box.width, box.height)
        const rise = (fish ? 0 : swimming ? 0.29 : 0.5) * box.height * scale
        ctx.save()
        ctx.translate(x, y)
        if (!swimming) {
          ctx.fillStyle = '#34431c25'
          ctx.beginPath()
          ctx.ellipse(0, 0, size * 0.39, size * 0.08, 0, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.translate(0, -rise)
        ctx.shadowColor = fish ? '#cce9dc' : '#fff5df'
        ctx.shadowBlur = 2.6
        if (fish) ctx.globalAlpha = 0.87
        ctx.scale(movementFacing(rig.headSide, resident.facing) * scale, scale)
        ctx.translate(-(box.left + box.width / 2), -(box.top + box.height / 2))
        trace(ctx, strokes, point => still ? point : animatePoint(point, rig, t + index), Math.max(3, 3.1 / scale))
        ctx.restore()
        const title = name ?? tr(speciesLabel[resident.kind]) + ' ' + (index + 1)
        labels.push({
          x, y: y - rise - box.height * scale * 0.5 - 11,
          text: t < resident.grazedUntil ? title + ' \u00b7 ' + tr('Eating') : title,
        })
      }
      ctx.save()
      const fontSize = Math.max(15, 10 / fit.scale)
      ctx.font = '600 ' + fontSize + 'px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const placed: { left: number; right: number; y: number }[] = []
      labels.sort((a, b) => b.y - a.y).forEach(({ x, y, text }) => {
        const width = Math.min(186, ctx.measureText(text).width) + 13
        const left = Math.max(4, Math.min(LANDSCAPE_WIDTH - width - 4, x - width / 2))
        const height = fontSize + 7
        const anchorY = y
        while (y > height && placed.some(label => left < label.right + 3 && left + width + 3 > label.left && Math.abs(label.y - y) < height + 2)) y -= height + 3
        placed.push({ left, right: left + width, y })
        if (anchorY - y > height) {
          ctx.strokeStyle = '#fff7dfb8'
          ctx.beginPath()
          ctx.moveTo(left + width / 2, y + height / 2)
          ctx.lineTo(x, anchorY + 3)
          ctx.stroke()
        }
        ctx.fillStyle = '#fff8e9f2'
        ctx.beginPath()
        ctx.roundRect(left, y - height / 2, width, height, height / 2)
        ctx.fill()
        ctx.fillStyle = '#263e32'
        ctx.fillText(text, left + width / 2, y, width - 10)
      })
      ctx.restore()
    }
    repaint.current = draw
    const observer = new ResizeObserver(draw)
    observer.observe(background)
    let previousFrame = performance.now()
    const render = (now: number) => {
      const dt = Math.max(0, Math.min(50, now - previousFrame)) / 1000
      elapsed.current += dt
      stepEcosystem(world, elapsed.current, dt, onMeal)
      previousFrame = now
      draw()
      frame = requestAnimationFrame(render)
    }
    draw()
    if (!still) frame = requestAnimationFrame(render)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      repaint.current = null
    }
  }, [animals, hour, onMeal, still, tr, world])
  const tapWater = (event: MouseEvent<HTMLCanvasElement>) => {
    const ctx = event.currentTarget.getContext('2d')
    if (!ctx) return
    const rect = event.currentTarget.getBoundingClientRect()
    const fit = landscapeFit(rect.width, rect.height)
    const x = (event.clientX - rect.left - fit.left) / fit.scale
    const y = (event.clientY - rect.top - fit.top) / fit.scale
    if (isPondWater(ctx, x, y)) {
      ripple.current = { x, y, time: elapsed.current }
      repaint.current?.()
    }
  }
  const clock = `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.round((hour % 1) * 60)).padStart(2, '0')}`
  return <div className={`doodle-garden ${quiet ? 'doodle-garden--quiet' : ''}`} style={{ backgroundColor: mood('sky'), color: mood('ink') }}>
    <div className="doodle-garden__stage">
      <canvas ref={backdrop} aria-hidden="true" onClick={tapWater} className="doodle-garden__backdrop" />
      <canvas ref={canvas} role="img" aria-label={tr('Meadow and pond')} className="doodle-garden__animals" />
      <button type="button" className="doodle-garden__quiet" aria-pressed={quiet} onClick={onToggleQuiet}>
        {quiet ? 'Show controls' : 'Quiet view'}
      </button>
    </div>
    {!quiet && <div className="doodle-garden__controls">
      <div className="doodle-garden__presets">
        {[[7, 'Morning'], [18, 'Dusk'], [22, 'Night']].map(([value, title]) => <button
          key={value} type="button" aria-pressed={hour === value} onClick={() => setHour(Number(value))}>{title}</button>)}
      </div>
      <label className="doodle-garden__time">
        <input aria-label="Time of day" aria-valuetext={clock} type="range" min="7" max="22" step="0.25" value={hour}
          onChange={event => setHour(Number(event.target.value))} />
        <span aria-hidden="true">{clock}</span>
      </label>
    </div>}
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
  const [kind, setKind] = useState<Species>('other')
  const [name, setName] = useState('')
  const [exampleKind, setExampleKind] = useState<Species | null>(null)
  const [meal, setMeal] = useState<ParkMeal | null>(null)
  const [stage, setStage] = useState<'draw' | 'review' | 'habitat'>(() => animals.length ? 'habitat' : 'draw')
  const [saveError, setSaveError] = useState(false)
  const [paused, setPaused] = useState(false)
  const [quiet, setQuiet] = useState(false)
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
    setName('')
    setExampleKind(null)
    setStrokes([])
    setRig(null)
    setEditingId(null)
    setStage('draw')
  }
  const editAnimal = (animal: Animal) => {
    setName(animal.name ?? '')
    setKind(animalSpecies(animal))
    setStrokes(animal.strokes)
    setRig(animal.rig)
    setEditingId(animal.id)
    setSaveError(false)
    setStage('review')
  }
  const ready = rig && (rig.kind === 'fish' ? distance(rig.spine[0], rig.spine[2]) > 8 : rig.legs.length > 0 && rig.legs.every(leg => distance(leg.root, leg.tip) > 5))
  const release = () => {
    if (!ready || !rig || !name.trim()) return
    setSaveError(false)
    const animal: Animal = { id: editingId ?? createUuid(), rig: { ...rig, headSide: headSideOf(strokes, rig) }, strokes, name: name.trim(), species: kind }
    try {
      setAnimals(saveAnimal(animal, editingId !== null))
      setEditingId(null)
      setStage('habitat')
    } catch {
      setSaveError(true)
    }
  }

  const onMeal = useCallback((event: ParkMeal) => {
    if (event.prey) {
      try {
        setAnimals(setAnimalEaten(event.prey, true))
      } catch {
        setSaveError(true)
        return false
      }
    }
    setMeal(event)
    return true
  }, [])
  const restore = (id: string) => {
    try {
      setAnimals(setAnimalEaten(id, false))
      setMeal(null)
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
  const eater = meal && animals.find(animal => animal.id === meal.eater)
  const eaten = meal?.prey ? animals.find(animal => animal.id === meal.prey) : undefined
  const title = (animal: Animal) => animal.name ?? tr(speciesLabel[animalSpecies(animal)])
  return <div className={'mx-auto space-y-5 ' + (stage === 'habitat' ? 'max-w-6xl' : 'max-w-4xl')}>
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
            <button className="btn-ghost" onClick={() => showExample('other')}>{ tr("Try a cat example")}</button>
            <button className="btn-ghost" onClick={() => showExample('fish')}>{ tr("Try a fish example")}</button>
            <button className="btn-ghost" onClick={() => showExample('duck')}>{tr('Try a duck example')}</button>
            <button className="btn-ghost" onClick={() => showExample('sheep')}>{tr('Try a sheep example')}</button>
          </>}
          <button className="btn-ink" disabled={!canReview} onClick={() => { const detected = recognize(strokes, exampleKind === 'fish' ? 'fish' : exampleKind ? 'walker' : 'auto')
            setRig(detected)
            setKind(exampleKind ?? suggestedSpecies(detected))
            setStage('review') }}>{ tr("Detect skeleton")}</button>
          <button className="btn-ghost" onClick={() => setStage('habitat')}>{tr('Visit habitat')}</button>
        </div>
      </> : rig && <>
        <div className="flex flex-wrap items-center gap-2">
          <label className="grid gap-1 text-sm">{tr('Animal name')}
            <input className="rounded border bg-background p-2" value={name} maxLength={NAME_LIMIT} required onChange={event => setName(event.target.value)} />
          </label>
          <label className="grid gap-1 text-sm">{tr('Animal species')}
            <select className="rounded border bg-background p-2" value={kind} onChange={event => selectSpecies(event.target.value as Species)}>
              {species.map(item => <option key={item} value={item}>{tr(speciesLabel[item])}</option>)}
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
          <button className="btn-ink" disabled={!ready || !name.trim() || (!editingId && animals.length >= ANIMAL_LIMIT)} onClick={release}>{editingId ? tr("Save changes") : rig.kind === 'fish' ? tr("Confirm and enter pond") : tr("Confirm and enter meadow")}</button>
        </div>
        {!ready && <p className="text-sm text-muted-foreground">{'Add or separate the joints before confirming.'}</p>}
        {!editingId && animals.length >= ANIMAL_LIMIT && <p role="status" className="text-sm">This park has reached its {ANIMAL_LIMIT}-animal limit.</p>}
        {saveError && <p role="alert" className="text-sm">{'Could not save this animal. Try again.'}</p>}
      </>}
    </section> : <section className="card-soft space-y-4 p-4 sm:p-6">
      {!quiet && <div className="flex flex-wrap gap-2">
        <button className="btn-ghost" aria-pressed={paused} disabled={reduced || state.motion} onClick={() => setPaused(value => !value)}>{paused ? 'Resume motion' : 'Pause motion'}</button>
        <button className="btn-ink ml-auto" onClick={newDrawing}>{ tr("Draw another animal")}</button>
      </div>}
      <Habitat animals={animals} still={paused || reduced || state.motion} onMeal={onMeal}
        quiet={quiet} onToggleQuiet={() => setQuiet(value => !value)} />
      {!quiet && <div className="flex flex-wrap gap-2">
        {animals.filter(animal => !animal.eaten).map(animal => {
          const box = bounds(animal.strokes)
          return <button key={animal.id} className="btn-ghost" onClick={() => editAnimal(animal)}>
            <svg aria-hidden="true" width="32" height="24" viewBox={`${box.left - 4} ${box.top - 4} ${box.width + 8} ${box.height + 8}`}>
              {animal.strokes.map(({ points, color }, i) => <polyline key={i} points={points.map(({ x, y }) => `${x},${y}`).join(' ')} fill="none" stroke={color} strokeWidth="1.3" vectorEffect="non-scaling-stroke" />)}
            </svg>
            {title(animal)} <span className="text-xs opacity-70">{tr('Edit animal')}</span>
          </button>
        })}
      </div>}
      {!quiet && <>
        <p className="text-sm text-muted-foreground">{tr('Sheep and rabbits eat grass. Ducks eat fish. Foxes and wolves hunt on land.')}</p>
        {eater && <p role="status" className="text-sm">{eaten
          ? title(eater) + ' ' + tr('ate') + ' ' + title(eaten)
          : title(eater) + ' ' + tr('grazed on grass')}</p>}
        {animals.some(animal => animal.eaten) && <details className="rounded-xl border p-3 text-sm">
          <summary>{tr('Eaten animals')}</summary>
          <div className="mt-2 flex flex-wrap gap-2">
            {animals.filter(animal => animal.eaten).map(animal =>
              <button key={animal.id} type="button" className="btn-ghost" onClick={() => restore(animal.id)}>{tr('Restore animal')} {title(animal)}</button>)}
          </div>
        </details>}
        {saveError && <p role="alert" className="text-sm">{tr('Could not save park changes.')}</p>}
      </>}
    </section>}
  </div>
}
