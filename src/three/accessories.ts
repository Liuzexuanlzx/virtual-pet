import * as THREE from 'three'
import { darken, lighten } from '../lib/color'
import { ACCESSORY_DEFAULT_COLOR, type PetCustom } from '../types/pet'

export type AddAccessoryMeshFn = (
  geo: THREE.BufferGeometry,
  m: THREE.Material,
  parent: THREE.Object3D,
  pos: [number, number, number],
  scale?: [number, number, number],
  rot?: [number, number, number],
) => THREE.Mesh

export const ACCESSORY_COLORS: Record<string, string> = ACCESSORY_DEFAULT_COLOR

const texCache = new Map<string, THREE.CanvasTexture>()

function knitBumpTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const hit = texCache.get('knitBump')
  if (hit) return hit
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, 128, 128)
  for (let x = 0; x < 128; x += 8) {
    ctx.fillStyle = '#c8c8c8'
    ctx.fillRect(x, 0, 4, 128)
    for (let y = 0; y < 128; y += 8) {
      ctx.fillStyle = (y / 8) % 2 === 0 ? 'rgba(255,255,255,0.32)' : 'rgba(60,60,60,0.22)'
      ctx.fillRect(x + 1, y + 1, 2, 5)
    }
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(6, 3)
  tex.userData.shared = true
  texCache.set('knitBump', tex)
  return tex
}

function silkBumpTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const hit = texCache.get('silkBump')
  if (hit) return hit
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#888888'
  ctx.fillRect(0, 0, 64, 64)
  ctx.fillStyle = 'rgba(255,255,255,0.16)'
  for (let y = 0; y < 64; y += 4) ctx.fillRect(0, y, 64, 1)
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(4, 4)
  tex.userData.shared = true
  texCache.set('silkBump', tex)
  return tex
}

function createHeartShape(scale = 1): THREE.Shape {
  const s = new THREE.Shape()
  s.moveTo(0, -0.095 * scale)
  s.bezierCurveTo(0.015 * scale, -0.08 * scale, 0.14 * scale, -0.01 * scale, 0.14 * scale, 0.065 * scale)
  s.bezierCurveTo(0.14 * scale, 0.135 * scale, 0.055 * scale, 0.145 * scale, 0, 0.085 * scale)
  s.bezierCurveTo(-0.055 * scale, 0.145 * scale, -0.14 * scale, 0.135 * scale, -0.14 * scale, 0.065 * scale)
  s.bezierCurveTo(-0.14 * scale, -0.01 * scale, -0.015 * scale, -0.08 * scale, 0, -0.095 * scale)
  return s
}

function createStarShape(outerR: number, innerR: number): THREE.Shape {
  const s = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2
    const x = Math.cos(a) * r
    const y = Math.sin(a) * r
    if (i === 0) s.moveTo(x, y)
    else s.lineTo(x, y)
  }
  s.closePath()
  return s
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape()
  const hw = w / 2
  const hh = h / 2
  s.moveTo(-hw + r, -hh)
  s.lineTo(hw - r, -hh)
  s.quadraticCurveTo(hw, -hh, hw, -hh + r)
  s.lineTo(hw, hh - r)
  s.quadraticCurveTo(hw, hh, hw - r, hh)
  s.lineTo(-hw + r, hh)
  s.quadraticCurveTo(-hw, hh, -hw, hh - r)
  s.lineTo(-hw, -hh + r)
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh)
  return s
}

/** Build detailed PBR accessories with woven/satin/metallic/glass finishes instead of flat primitives. */
export function buildRichAccessoryRig(
  type: PetCustom['accessory'],
  anchor: THREE.Group,
  add: AddAccessoryMeshFn,
  color?: string,
) {
  if (type === 'None') return
  const col = color ?? ACCESSORY_COLORS[type] ?? '#c96f4a'

  if (type === 'Knit hat') {
    const bump = knitBumpTexture()
    const hatMat = new THREE.MeshPhysicalMaterial({
      color: col,
      roughness: 0.88,
      sheen: 0.9,
      sheenRoughness: 0.58,
      sheenColor: new THREE.Color('#fff7ee'),
      bumpMap: bump,
      bumpScale: 0.022,
    })
    const brimMat = new THREE.MeshPhysicalMaterial({
      color: darken(col, 15),
      roughness: 0.9,
      sheen: 0.85,
      sheenRoughness: 0.62,
      sheenColor: new THREE.Color('#f7efe6'),
      bumpMap: bump,
      bumpScale: 0.028,
    })
    const pomMat = new THREE.MeshPhysicalMaterial({
      color: '#f7f3ec',
      roughness: 0.92,
      sheen: 1.0,
      sheenRoughness: 0.5,
      sheenColor: new THREE.Color('#ffffff'),
      bumpMap: bump,
      bumpScale: 0.018,
    })

    // Folded ribbed cuff brim + knit crown + cozy pom-pom puff
    const brim = add(new THREE.TorusGeometry(0.355, 0.08, 20, 48), brimMat, anchor, [0, 0, 0], [1, 1, 1.08])
    brim.castShadow = true
    const dome = add(new THREE.SphereGeometry(0.355, 40, 28, 0, Math.PI * 2, 0, Math.PI * 0.54), hatMat, anchor, [0, 0, -0.02], [1, 1, 0.94])
    dome.rotation.x = Math.PI / 2

    // Vertical knit cable ribs
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2
      const rib = add(new THREE.TorusGeometry(0.356, 0.011, 8, 24, Math.PI * 0.45), brimMat, anchor, [0, 0, -0.02])
      rib.rotation.y = ang
      rib.rotation.x = Math.PI / 2 - 0.1
    }

    // Layered pom-pom cluster for plush volume
    const pomCenter: [number, number, number] = [0, 0, 0.37]
    add(new THREE.SphereGeometry(0.098, 22, 18), pomMat, anchor, pomCenter)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      add(new THREE.SphereGeometry(0.052, 14, 12), pomMat, anchor, [Math.cos(a) * 0.055, Math.sin(a) * 0.055, 0.37])
    }
    return
  }

  if (type === 'Bow') {
    const silkBump = silkBumpTexture()
    const bowMat = new THREE.MeshPhysicalMaterial({
      color: col,
      roughness: 0.34,
      metalness: 0.02,
      sheen: 0.95,
      sheenRoughness: 0.32,
      sheenColor: new THREE.Color(lighten(col, 24)),
      clearcoat: 0.2,
      clearcoatRoughness: 0.35,
      bumpMap: silkBump,
      bumpScale: 0.006,
    })
    const trimMat = new THREE.MeshPhysicalMaterial({
      color: darken(col, 16),
      roughness: 0.42,
      sheen: 0.85,
      sheenColor: new THREE.Color('#fff2e8'),
    })
    const pearlGold = new THREE.MeshPhysicalMaterial({
      color: '#f7dc8e',
      emissive: new THREE.Color('#5a4312'),
      emissiveIntensity: 0.22,
      roughness: 0.22,
      metalness: 0.38,
      clearcoat: 0.85,
    })

    // Center wrapped silk knot + gold pearl bead
    add(new THREE.SphereGeometry(0.064, 20, 16), trimMat, anchor, [0, 0.025, 0.025], [0.92, 0.88, 0.72])
    add(new THREE.SphereGeometry(0.032, 16, 12), pearlGold, anchor, [0, 0.025, 0.068])

    // Sculpted pinched ribbon loops tucked snugly into center knot
    for (const sx of [-1, 1]) {
      const outer = add(new THREE.SphereGeometry(0.132, 24, 18), bowMat, anchor, [sx * 0.138, 0.045, 0.0], [1.28, 0.66, 0.42])
      outer.rotation.z = sx * -0.30
      outer.rotation.y = sx * 0.14
      const innerPleat = add(new THREE.TorusGeometry(0.075, 0.022, 10, 22), trimMat, anchor, [sx * 0.115, 0.04, 0.022], [1.15, 0.56, 0.46])
      innerPleat.rotation.z = sx * -0.30

      // Draped ribbon tails anchored cleanly right under the center knot
      const tail = add(new THREE.CapsuleGeometry(0.034, 0.115, 8, 14), bowMat, anchor, [sx * 0.056, -0.078, -0.005], [1.15, 1.0, 0.34], [0.06, 0, sx * -0.36])
      tail.castShadow = true
    }
    return
  }

  if (type === 'Round glasses') {
    const metalMat = new THREE.MeshPhysicalMaterial({
      color: col === '#2e2e33' ? '#4a4a52' : col,
      roughness: 0.22,
      metalness: 0.42,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
    })
    const goldPadMat = new THREE.MeshPhysicalMaterial({
      color: '#f2d484',
      emissive: new THREE.Color('#4f3c10'),
      emissiveIntensity: 0.18,
      roughness: 0.24,
      metalness: 0.36,
    })
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: '#dcefff',
      transparent: true,
      opacity: 0.34,
      roughness: 0.04,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      reflectivity: 0.96,
      side: THREE.DoubleSide,
    })

    for (const sx of [-1, 1]) {
      add(new THREE.TorusGeometry(0.142, 0.018, 14, 42), metalMat, anchor, [sx * 0.17, 0, 0.03])
      add(new THREE.CircleGeometry(0.135, 32), lensMat, anchor, [sx * 0.17, 0, 0.032])
      add(new THREE.SphereGeometry(0.014, 10, 8), goldPadMat, anchor, [sx * 0.058, -0.018, 0.022], [0.7, 1.3, 0.7])
      add(new THREE.CylinderGeometry(0.011, 0.011, 0.14, 8), metalMat, anchor, [sx * 0.31, 0.01, -0.04], [1, 1, 1], [Math.PI / 2, 0, sx * 0.12])
    }
    const bridge = add(new THREE.TorusGeometry(0.048, 0.014, 10, 20, Math.PI), metalMat, anchor, [0, 0.005, 0.03])
    bridge.rotation.z = 0
    return
  }

  if (type === 'Beret') {
    const bump = knitBumpTexture()
    const feltMat = new THREE.MeshPhysicalMaterial({
      color: col,
      roughness: 0.88,
      sheen: 0.95,
      sheenRoughness: 0.55,
      sheenColor: new THREE.Color(lighten(col, 24)),
      bumpMap: bump,
      bumpScale: 0.015,
    })
    const bandMat = new THREE.MeshPhysicalMaterial({
      color: darken(col, 18),
      roughness: 0.85,
      sheen: 0.75,
    })
    // Snug headband + plush puffed French beret disk + cute top stem
    add(new THREE.TorusGeometry(0.30, 0.048, 16, 40), bandMat, anchor, [0, 0, 0.01])
    const puff = add(new THREE.SphereGeometry(0.41, 36, 24), feltMat, anchor, [0.05, 0.02, 0.13], [1.08, 1.02, 0.42], [0.06, -0.14, 0])
    puff.castShadow = true
    const stem = add(new THREE.CapsuleGeometry(0.024, 0.075, 8, 12), bandMat, anchor, [0.06, 0.02, 0.30], [1, 1, 1], [Math.PI / 2 - 0.18, 0, -0.2])
    stem.castShadow = true
    return
  }

  if (type === 'Straw hat') {
    const bump = knitBumpTexture()
    const strawMat = new THREE.MeshPhysicalMaterial({
      color: col,
      roughness: 0.82,
      sheen: 0.45,
      sheenColor: new THREE.Color('#fff4d8'),
      bumpMap: bump,
      bumpScale: 0.026,
    })
    const ribbonMat = new THREE.MeshPhysicalMaterial({
      color: '#e07a68',
      roughness: 0.4,
      sheen: 0.85,
      sheenColor: new THREE.Color('#ffdfd8'),
    })
    // Wide wavy sunhat brim + rounded crown + ribbon band & side knot
    const brim = add(new THREE.CylinderGeometry(0.56, 0.60, 0.036, 40), strawMat, anchor, [0, 0, 0.02], [1, 1, 1], [Math.PI / 2, 0, 0])
    brim.castShadow = true
    const crown = add(new THREE.CylinderGeometry(0.28, 0.33, 0.22, 32), strawMat, anchor, [0, 0, 0.13], [1, 1, 1], [Math.PI / 2, 0, 0])
    crown.castShadow = true
    add(new THREE.SphereGeometry(0.28, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), strawMat, anchor, [0, 0, 0.22], [1, 1, 0.35], [Math.PI / 2, 0, 0])
    add(new THREE.TorusGeometry(0.325, 0.032, 12, 36), ribbonMat, anchor, [0, 0, 0.065])
    add(new THREE.SphereGeometry(0.055, 14, 12), ribbonMat, anchor, [0.33, 0, 0.068], [0.8, 1.3, 0.7])
    return
  }

  if (type === 'Crown') {
    const goldMat = new THREE.MeshPhysicalMaterial({
      color: col,
      emissive: new THREE.Color('#5a3e08'),
      emissiveIntensity: 0.22,
      roughness: 0.2,
      metalness: 0.68,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
    })
    const gemMat = new THREE.MeshPhysicalMaterial({
      color: '#ff8da1',
      emissive: new THREE.Color('#8a223a'),
      emissiveIntensity: 0.2,
      roughness: 0.1,
      clearcoat: 1.0,
    })
    const pearlMat = new THREE.MeshPhysicalMaterial({
      color: '#fff8ea',
      roughness: 0.16,
      clearcoat: 0.9,
    })
    // Royal golden base ring + 5 pointed spikes topped with pearls + front ruby gem
    add(new THREE.TorusGeometry(0.24, 0.044, 14, 36), goldMat, anchor, [0, 0, 0.03])
    add(new THREE.CylinderGeometry(0.26, 0.23, 0.12, 28, 1, true), goldMat, anchor, [0, 0, 0.09], [1, 1, 1], [Math.PI / 2, 0, 0])
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + Math.PI / 2
      const px = Math.cos(a) * 0.245
      const py = Math.sin(a) * 0.245
      const spike = add(new THREE.ConeGeometry(0.068, 0.16, 12), goldMat, anchor, [px, py, 0.19], [1, 1, 1], [Math.PI / 2, 0, 0])
      spike.castShadow = true
      add(new THREE.SphereGeometry(0.034, 12, 10), pearlMat, anchor, [px, py, 0.28])
    }
    add(new THREE.OctahedronGeometry(0.042, 0), gemMat, anchor, [0, -0.255, 0.08], [1, 0.65, 1.1])
    return
  }

  if (type === 'Sprout') {
    const stemMat = new THREE.MeshPhysicalMaterial({
      color: darken(col, 14),
      roughness: 0.55,
      clearcoat: 0.25,
    })
    const leafMat = new THREE.MeshPhysicalMaterial({
      color: col,
      roughness: 0.48,
      sheen: 0.6,
      sheenColor: new THREE.Color('#e6ffbe'),
      clearcoat: 0.28,
    })
    // Cute springy green stem + two plump symmetrical leaves
    const stem = add(new THREE.CapsuleGeometry(0.026, 0.22, 8, 14), stemMat, anchor, [0, 0, 0.13], [1, 1, 1], [Math.PI / 2, 0, 0])
    stem.castShadow = true
    for (const sx of [-1, 1]) {
      const leaf = add(new THREE.SphereGeometry(0.125, 22, 16), leafMat, anchor, [sx * 0.13, 0, 0.27], [1.28, 0.68, 0.34], [0, sx * -0.42, 0])
      leaf.castShadow = true
    }
    return
  }

  if (type === 'Flower crown') {
    const vineMat = new THREE.MeshPhysicalMaterial({ color: '#6b9c54', roughness: 0.68 })
    const centerMat = new THREE.MeshPhysicalMaterial({ color: '#ffd966', roughness: 0.4 })
    const palette = [col, '#fff6e6', '#ffd29d', '#b8d9f0', lighten(col, 18), '#ffe2b8']
    add(new THREE.TorusGeometry(0.36, 0.028, 12, 40), vineMat, anchor, [0, 0, 0.02])
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      const fx = Math.cos(a) * 0.36
      const fy = Math.sin(a) * 0.36
      const petalMat = new THREE.MeshPhysicalMaterial({
        color: palette[i % palette.length],
        roughness: 0.45,
        sheen: 0.8,
        sheenColor: new THREE.Color('#ffffff'),
      })
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2
        add(new THREE.SphereGeometry(0.042, 10, 8), petalMat, anchor, [fx + Math.cos(pa) * 0.048, fy + Math.sin(pa) * 0.048, 0.055], [1, 1, 0.55])
      }
      add(new THREE.SphereGeometry(0.032, 10, 8), centerMat, anchor, [fx, fy, 0.068])
      // Little green leaf between flowers
      const la = a + Math.PI / 6
      add(new THREE.SphereGeometry(0.052, 10, 8), vineMat, anchor, [Math.cos(la) * 0.37, Math.sin(la) * 0.37, 0.04], [1.3, 0.6, 0.35], [0, 0, la])
    }
    return
  }

  if (type === 'Heart glasses') {
    const frameMat = new THREE.MeshPhysicalMaterial({
      color: col,
      roughness: 0.24,
      metalness: 0.12,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    })
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: lighten(col, 22),
      transparent: true,
      opacity: 0.46,
      roughness: 0.05,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
    })
    const outerHeart = createHeartShape(1.18)
    const innerHeart = createHeartShape(0.86)
    outerHeart.holes.push(innerHeart)
    const frameGeo = new THREE.ExtrudeGeometry(outerHeart, { depth: 0.024, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 })
    const lensGeo = new THREE.ShapeGeometry(innerHeart, 24)
    for (const sx of [-1, 1]) {
      add(frameGeo, frameMat, anchor, [sx * 0.175, -0.01, 0.024])
      add(lensGeo, lensMat, anchor, [sx * 0.175, -0.01, 0.036])
      add(new THREE.CylinderGeometry(0.013, 0.013, 0.15, 8), frameMat, anchor, [sx * 0.32, 0.03, -0.04], [1, 1, 1], [Math.PI / 2, 0, sx * 0.12])
    }
    add(new THREE.TorusGeometry(0.045, 0.015, 10, 20, Math.PI), frameMat, anchor, [0, 0.02, 0.035])
    return
  }

  if (type === 'Star shades') {
    const frameMat = new THREE.MeshPhysicalMaterial({
      color: col,
      roughness: 0.2,
      metalness: 0.35,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    })
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: '#3a3446',
      transparent: true,
      opacity: 0.66,
      roughness: 0.04,
      metalness: 0.12,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
    })
    const outerStar = createStarShape(0.168, 0.082)
    const innerStar = createStarShape(0.128, 0.062)
    outerStar.holes.push(innerStar)
    const frameGeo = new THREE.ExtrudeGeometry(outerStar, { depth: 0.024, bevelEnabled: true, bevelSize: 0.007, bevelThickness: 0.007, bevelSegments: 2 })
    const lensGeo = new THREE.ShapeGeometry(innerStar)
    for (const sx of [-1, 1]) {
      add(frameGeo, frameMat, anchor, [sx * 0.18, 0, 0.024])
      add(lensGeo, lensMat, anchor, [sx * 0.18, 0, 0.036])
      add(new THREE.CylinderGeometry(0.013, 0.013, 0.15, 8), frameMat, anchor, [sx * 0.32, 0.02, -0.04], [1, 1, 1], [Math.PI / 2, 0, sx * 0.12])
    }
    add(new THREE.CylinderGeometry(0.014, 0.014, 0.11, 10), frameMat, anchor, [0, 0.01, 0.035], [1, 1, 1], [0, 0, Math.PI / 2])
    return
  }

  if (type === 'Square glasses') {
    const frameMat = new THREE.MeshPhysicalMaterial({
      color: col,
      roughness: 0.26,
      metalness: 0.08,
      clearcoat: 0.88,
      clearcoatRoughness: 0.1,
    })
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: '#e4f3ff',
      transparent: true,
      opacity: 0.30,
      roughness: 0.04,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
    })
    const outerSq = createRoundedRectShape(0.28, 0.21, 0.055)
    const innerSq = createRoundedRectShape(0.215, 0.145, 0.035)
    outerSq.holes.push(innerSq)
    const frameGeo = new THREE.ExtrudeGeometry(outerSq, { depth: 0.026, bevelEnabled: true, bevelSize: 0.009, bevelThickness: 0.009, bevelSegments: 2 })
    const lensGeo = new THREE.ShapeGeometry(innerSq, 16)
    for (const sx of [-1, 1]) {
      add(frameGeo, frameMat, anchor, [sx * 0.175, 0, 0.022])
      add(lensGeo, lensMat, anchor, [sx * 0.175, 0, 0.035])
      add(new THREE.CylinderGeometry(0.015, 0.015, 0.15, 8), frameMat, anchor, [sx * 0.315, 0.025, -0.04], [1, 1, 1], [Math.PI / 2, 0, sx * 0.12])
    }
    add(new THREE.BoxGeometry(0.085, 0.032, 0.026), frameMat, anchor, [0, 0.018, 0.035])
    return
  }

  if (type === 'Cat-eye glasses') {
    const frameMat = new THREE.MeshPhysicalMaterial({
      color: col,
      roughness: 0.22,
      metalness: 0.18,
      clearcoat: 0.95,
      clearcoatRoughness: 0.06,
    })
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: '#f2e4ff',
      transparent: true,
      opacity: 0.38,
      roughness: 0.04,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
    })
    const pearlMat = new THREE.MeshPhysicalMaterial({ color: '#fff3cf', roughness: 0.18, metalness: 0.35 })
    for (const sx of [-1, 1]) {
      const rim = add(new THREE.TorusGeometry(0.128, 0.022, 12, 36), frameMat, anchor, [sx * 0.17, 0, 0.032], [1.14, 0.82, 1], [0, 0, sx * 0.22])
      rim.castShadow = true
      add(new THREE.CircleGeometry(0.118, 28), lensMat, anchor, [sx * 0.17, 0, 0.034], [1.12, 0.8, 1], [0, 0, sx * 0.22])
      // Winged outer cat-eye flare + tiny gold accent stud
      add(new THREE.ConeGeometry(0.032, 0.075, 10), frameMat, anchor, [sx * 0.30, 0.075, 0.032], [1, 1, 0.55], [0, 0, sx * -0.95])
      add(new THREE.SphereGeometry(0.014, 10, 8), pearlMat, anchor, [sx * 0.29, 0.068, 0.048])
      add(new THREE.CylinderGeometry(0.012, 0.012, 0.15, 8), frameMat, anchor, [sx * 0.31, 0.04, -0.04], [1, 1, 1], [Math.PI / 2, 0, sx * 0.12])
    }
    add(new THREE.TorusGeometry(0.048, 0.015, 10, 20, Math.PI), frameMat, anchor, [0, 0.008, 0.032])
    return
  }

  if (type === 'Star clip') {
    const outerShape = new THREE.Shape()
    const innerShape = new THREE.Shape()
    for (let i = 0; i < 10; i++) {
      const rOuter = i % 2 === 0 ? 0.14 : 0.062
      const rInner = i % 2 === 0 ? 0.108 : 0.048
      const ang = (i / 10) * Math.PI * 2 - Math.PI / 2
      const xo = Math.cos(ang) * rOuter
      const yo = Math.sin(ang) * rOuter
      const xi = Math.cos(ang) * rInner
      const yi = Math.sin(ang) * rInner
      if (i === 0) {
        outerShape.moveTo(xo, yo)
        innerShape.moveTo(xi, yi)
      } else {
        outerShape.lineTo(xo, yo)
        innerShape.lineTo(xi, yi)
      }
    }
    outerShape.closePath()
    innerShape.closePath()

    const goldBezelMat = new THREE.MeshPhysicalMaterial({
      color: '#f5cf6e',
      emissive: new THREE.Color('#5c4310'),
      emissiveIntensity: 0.24,
      roughness: 0.20,
      metalness: 0.36,
      clearcoat: 0.88,
      clearcoatRoughness: 0.08,
    })
    const enamelMat = new THREE.MeshPhysicalMaterial({
      color: col,
      roughness: 0.12,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      iridescence: 0.72,
      iridescenceIOR: 1.38,
    })
    const gemMat = new THREE.MeshPhysicalMaterial({
      color: '#fff6d8',
      emissive: new THREE.Color('#ffd97d'),
      emissiveIntensity: 0.22,
      roughness: 0.06,
      metalness: 0.1,
      clearcoat: 1.0,
    })

    const bezelGeo = new THREE.ExtrudeGeometry(outerShape, {
      depth: 0.032,
      bevelEnabled: true,
      bevelSize: 0.01,
      bevelThickness: 0.01,
      bevelSegments: 2,
    })
    const enamelGeo = new THREE.ExtrudeGeometry(innerShape, {
      depth: 0.036,
      bevelEnabled: true,
      bevelSize: 0.008,
      bevelThickness: 0.008,
      bevelSegments: 2,
    })
    add(bezelGeo, goldBezelMat, anchor, [0, 0, 0])
    add(enamelGeo, enamelMat, anchor, [0, 0, 0.006])
    add(new THREE.OctahedronGeometry(0.032, 0), gemMat, anchor, [0, 0, 0.048], [1, 1, 0.65])
    add(new THREE.CylinderGeometry(0.01, 0.01, 0.22, 8), goldBezelMat, anchor, [0, -0.02, -0.012], [1, 1, 1], [0, 0, Math.PI / 2])
  }
}
