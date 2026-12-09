import { habitats } from './doodle-habitats.mjs'
import { swimAreaForZone } from './world-water.mjs'

export const DOODLE_LIMIT = 20
export const HABITAT_DOODLE_LIMIT = 12
export const DOODLE_BODY_LIMIT = 160 * 1024
const species = new Set(['fish', 'duck', 'cat', 'sheep', 'rabbit', 'fox', 'wolf', 'other'])
const point = value => value && Number.isFinite(value.x) && value.x >= 0 && value.x <= 640 &&
  Number.isFinite(value.y) && value.y >= 0 && value.y <= 400
const cleanPoint = ({ x, y }) => ({ x, y })

export function sharedDoodle(raw, id, knownZone) {
  if (!raw || raw.shared !== true || typeof raw.name !== 'string' || !raw.name.trim() || raw.name.length > 24 ||
    !habitats.some(habitat => habitat.id === raw.sceneId) || !knownZone(raw.worldZoneId) || !species.has(raw.species) ||
    (raw.species === 'fish' && !swimAreaForZone(raw.worldZoneId))) return null
  const { rig, strokes } = raw
  if (!rig || !['walker', 'fish'].includes(rig.kind) || !['left', 'right'].includes(rig.headSide) ||
    !Array.isArray(rig.spine) || rig.spine.length !== 3 || !rig.spine.every(point) ||
    !Array.isArray(rig.legs) || rig.legs.length > 8 || !rig.legs.every(leg => point(leg?.root) && point(leg?.tip))) return null
  if (!Array.isArray(strokes) || !strokes.length || strokes.length > 160 || !strokes.every(stroke =>
    /^#[0-9a-f]{6}$/i.test(stroke?.color) && Array.isArray(stroke.points) &&
    stroke.points.length > 0 && stroke.points.length <= 900 && stroke.points.every(point))) return null
  if (strokes.reduce((count, stroke) => count + stroke.points.length, 0) > 4000) return null
  return {
    id, shared: true, name: raw.name.trim(), species: raw.species, sceneId: raw.sceneId, worldZoneId: raw.worldZoneId,
    strokes: strokes.map(stroke => ({ color: stroke.color, points: stroke.points.map(cleanPoint) })),
    rig: {
      kind: rig.kind, headSide: rig.headSide, spine: rig.spine.map(cleanPoint),
      legs: rig.legs.map(leg => ({ root: cleanPoint(leg.root), tip: cleanPoint(leg.tip) })),
    },
  }
}
