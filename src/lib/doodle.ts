import type { Species } from './doodle-ecosystem'
import type { DoodleScene } from './doodle-scenes'

export type Point = { x: number; y: number }
export type Stroke = { points: Point[]; color: string }
export type Bone = { root: Point; tip: Point }
export type HeadSide = 'left' | 'right'
export type Rig = { kind: 'walker' | 'fish'; spine: [Point, Point, Point]; legs: Bone[]; headSide?: HeadSide }
export type Animal = { id: string; strokes: Stroke[]; rig: Rig; name?: string; species?: Species; eaten?: boolean; shared?: boolean; sceneId?: DoodleScene['id']; worldZoneId?: string; publishedBy?: string }

export const WIDTH = 640
export const HEIGHT = 400
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x))

function project(point: Point, root: Point, tip: Point) {
  const dx = tip.x - root.x
  const dy = tip.y - root.y
  const length = Math.max(1, Math.hypot(dx, dy))
  const fraction = clamp(((point.x - root.x) * dx + (point.y - root.y) * dy) / length ** 2, 0, 1)
  return { length, fraction, gap: distance(point, { x: root.x + dx * fraction, y: root.y + dy * fraction }) }
}

export function bounds(strokes: Stroke[]) {
  let left = WIDTH, right = 0, top = HEIGHT, bottom = 0
  for (const stroke of strokes) for (const { x, y } of stroke.points) {
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
  }
  return { left, right, top, bottom, width: right - left, height: bottom - top }
}

export function headSideOf(strokes: Stroke[], rig: Rig): HeadSide {
  if (rig.headSide) return rig.headSide
  const box = bounds(strokes)
  const middle = (box.left + box.right) / 2
  const side = (x: number): HeadSide => x < middle ? 'left' : 'right'
  const marks = strokes.map(stroke => bounds([stroke])).filter(mark =>
    mark.width <= box.width * 0.09 && mark.height <= box.height * 0.16 &&
    mark.left > box.left + box.width * 0.04 && mark.right < box.right - box.width * 0.04 &&
    mark.top > box.top + box.height * 0.07 && mark.bottom < box.top + box.height * 0.66 &&
    Math.abs((mark.left + mark.right) / 2 - middle) > box.width * 0.08)
  const votes = marks.reduce((sum, mark) => sum + (side((mark.left + mark.right) / 2) === 'left' ? -1 : 1), 0)
  if (votes) return votes < 0 ? 'left' : 'right'
  if (rig.kind === 'walker' && rig.legs.length > 1) {
    const xs = rig.legs.map(leg => leg.root.x)
    const overhang = Math.min(...xs) - box.left - (box.right - Math.max(...xs))
    if (Math.abs(overhang) > box.width * 0.06) return overhang > 0 ? 'left' : 'right'
  }
  if (rig.kind === 'fish') {
    // A flared tail is taller at the outer edge than the nose.
    const edge = (right: boolean) => {
      let top = Infinity, bottom = -Infinity
      for (const { points } of strokes) for (const point of points) {
        if (right ? point.x < box.right - box.width * 0.08 : point.x > box.left + box.width * 0.08) continue
        top = Math.min(top, point.y)
        bottom = Math.max(bottom, point.y)
      }
      return bottom - top
    }
    const difference = edge(true) - edge(false)
    if (Math.abs(difference) > box.height * 0.2) return difference > 0 ? 'left' : 'right'
  }
  return rig.kind === 'fish' ? 'left' : 'right'
}

export function movementFacing(headSide: HeadSide, horizontalVelocity: number): 1 | -1 {
  return (headSide === 'left') === (horizontalVelocity < 0) ? 1 : -1
}

export function recognize(strokes: Stroke[], mode: 'auto' | Rig['kind']): Rig {
  const box = bounds(strokes)
  const lower = box.top + box.height * 0.79
  const candidates: Bone[] = []
  const consider = (points: Point[]) => {
    const tip = points.reduce((a, b) => a.y > b.y ? a : b)
    const root = points.reduce((a, b) => a.y < b.y ? a : b)
    const height = tip.y - root.y
    if (tip.y < lower || height < box.height * 0.14 ||
        Math.abs(tip.x - root.x) > height * 0.9) return
    const span = bounds([{ points, color: '' }]).width
    if (span > height * 1.2) return
    if (candidates.some(bone => distance(bone.tip, tip) < Math.max(8, box.width * 0.045))) return
    candidates.push({ root: { ...root }, tip: { ...tip } })
  }
  for (const { points } of strokes) {
    if (!points.length) continue
    const closed = distance(points[0], points[points.length - 1]) < Math.max(5, box.width * 0.025)
    if (!closed) consider(points)
    // An outlined foot appears as an excursion below the belly line.
    const cut = box.top + box.height * 0.64
    let run: Point[] = []
    // Start above the cut so a closed outline does not split one excursion in two.
    const start = closed ? points.findIndex(point => point.y < cut) : 0
    for (let index = 0; index < points.length; index++) {
      const point = points[(index + Math.max(0, start)) % points.length]
      if (point.y >= cut) run.push(point)
      else if (run.length) { consider(run); run = [] }
    }
    if (run.length) consider(run)
  }
  const kind = mode === 'auto' ? (candidates.length >= 2 ? 'walker' : 'fish') : mode
  const legs = kind === 'walker' ? candidates.sort((a, b) => b.tip.y - a.tip.y).slice(0, 4)
    .sort((a, b) => a.tip.x - b.tip.x) : []
  const bodyBottom = legs.length ? legs.reduce((sum, leg) => sum + leg.root.y, 0) / legs.length : box.bottom
  const middle = box.top + (bodyBottom - box.top) * 0.57
  const spine: Rig['spine'] = [0.09, 0.5, 0.91].map(fraction => {
    const x = box.left + box.width * fraction
    if (kind === 'walker') return { x, y: middle }
    let min = HEIGHT, max = 0
    for (const stroke of strokes) for (const p of stroke.points) {
      if (Math.abs(p.x - x) > box.width * 0.11) continue
      min = Math.min(min, p.y)
      max = Math.max(max, p.y)
    }
    return { x, y: max >= min ? (min + max) / 2 : middle }
  }) as Rig['spine']
  return { kind, spine, legs }
}

type DrawingContext = {
  lineWidth: number
  lineCap: string
  lineJoin: string
  strokeStyle: unknown
  beginPath(): void
  moveTo(x: number, y: number): void
  lineTo(x: number, y: number): void
  stroke(): void
}

export function trace(ctx: DrawingContext, strokes: Stroke[], move: (p: Point) => Point = p => p, lineWidth = 4) {
  ctx.lineWidth = lineWidth
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const stroke of strokes) {
    if (!stroke.points.length) continue
    ctx.strokeStyle = stroke.color
    const start = move(stroke.points[0])
    ctx.beginPath()
    ctx.moveTo(start.x, start.y)
    ctx.lineTo(start.x + 0.01, start.y)
    for (let index = 1; index < stroke.points.length; index++) {
      const p = move(stroke.points[index])
      ctx.lineTo(p.x, p.y)
    }
    ctx.stroke()
  }
}

export function animatePoint(point: Point, rig: Rig, time: number): Point {
  if (rig.kind === 'fish') {
    const [a, middle, b] = rig.spine
    const headFirst = (a.x <= b.x) === (rig.headSide === 'left')
    const [first, last] = headFirst ? [a, b] : [b, a]
    const front = project(point, first, middle)
    const back = project(point, middle, last)
    const length = front.length + back.length
    const along = (front.gap <= back.gap ? front.fraction * front.length : front.length + back.fraction * back.length) / length
    const dx = last.x - first.x
    const dy = last.y - first.y
    const bend = Math.sin(time * 5 - along * 4) * along * 0.065
    return { x: point.x - dy * bend, y: point.y + dx * bend }
  }
  let best = Infinity
  let offset = { x: 0, y: 0 }
  rig.legs.forEach(({ root, tip }, index) => {
    const { length, fraction: along, gap } = project(point, root, tip)
    if (gap > best || gap > Math.max(9, length * 0.32)) return
    best = gap
    const phase = time * 6 + (index % 2) * Math.PI
    offset = { x: Math.sin(phase) * length * 0.22 * along, y: -Math.max(0, Math.cos(phase)) * length * 0.18 * along }
  })
  return { x: point.x + offset.x, y: point.y + offset.y }
}
