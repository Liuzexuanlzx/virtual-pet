import * as THREE from 'three'
import { darken, lighten } from '../lib/color'
import type { PetCustom } from '../types/pet'

export type AddAccessoryMeshFn = (
  geo: THREE.BufferGeometry,
  m: THREE.Material,
  parent: THREE.Object3D,
  pos: [number, number, number],
  scale?: [number, number, number],
  rot?: [number, number, number],
) => THREE.Mesh

export const ACCESSORY_COLORS: Record<string, string> = {
  'Knit hat': '#57575e',
  Bow: '#c96f4a',
  'Round glasses': '#2e2e33',
  'Soft scarf': '#7d9168',
  'Star clip': '#d9a94a',
  'Red scarf': '#d4604e',
}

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

function scarfStripeTexture(baseHex: string, stripeHex: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const key = `scarf:${baseHex}:${stripeHex}`
  const hit = texCache.get(key)
  if (hit) return hit
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = baseHex
  ctx.fillRect(0, 0, 128, 128)
  ctx.fillStyle = stripeHex
  ctx.fillRect(0, 18, 128, 10)
  ctx.fillRect(0, 96, 128, 10)
  ctx.fillStyle = 'rgba(255,255,255,0.16)'
  for (let x = 0; x < 128; x += 6) ctx.fillRect(x, 0, 2, 128)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.userData.shared = true
  texCache.set(key, tex)
  return tex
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
      roughness: 0.54,
      metalness: 0.02,
      sheen: 0.65,
      sheenRoughness: 0.32,
      sheenColor: new THREE.Color(lighten(col, 24)),
      clearcoat: 0.08,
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

  if (type === 'Soft scarf' || type === 'Red scarf') {
    const isRed = type === 'Red scarf'
    const bump = knitBumpTexture()
    const stripeTex = scarfStripeTexture(col, isRed ? '#f7ead6' : lighten(col, 24))
    const scarfMat = new THREE.MeshPhysicalMaterial({
      color: stripeTex ? '#ffffff' : col,
      map: stripeTex,
      roughness: 0.9,
      sheen: 0.92,
      sheenRoughness: 0.52,
      sheenColor: new THREE.Color('#fff8ef'),
      bumpMap: bump,
      bumpScale: 0.02,
    })
    const fringeMat = new THREE.MeshPhysicalMaterial({
      color: isRed ? '#fbf2e4' : lighten(col, 26),
      roughness: 0.92,
      sheen: 0.9,
      sheenColor: new THREE.Color('#ffffff'),
    })

    // Layered folded collar + front knot loop + two draped ribbon ends with attached tassel fringes
    const band = add(new THREE.TorusGeometry(0.22, 0.072, 16, 44), scarfMat, anchor, [0, 0, -0.04], [1.05, 1, 1.05], [Math.PI / 2 - 0.1, 0, 0])
    band.castShadow = true
    const knot = add(new THREE.SphereGeometry(0.078, 18, 14), scarfMat, anchor, [0, -0.025, 0.13], [1.18, 0.88, 0.72])
    knot.castShadow = true

    const tailsSpec: Array<{ x: number; y: number; rotZ: number; len: number }> = [
      { x: -0.072, y: -0.155, rotZ: 0.34, len: 0.21 },
      { x: 0.082, y: -0.135, rotZ: -0.28, len: 0.165 },
    ]
    for (const ts of tailsSpec) {
      const tailPivot = new THREE.Group()
      tailPivot.position.set(ts.x, ts.y, 0.115)
      tailPivot.rotation.z = ts.rotZ
      anchor.add(tailPivot)
      const tailMesh = add(new THREE.CapsuleGeometry(0.056, ts.len, 10, 16), scarfMat, tailPivot, [0, 0, 0], [1.05, 1, 0.62])
      tailMesh.castShadow = true
      const tipY = -(ts.len * 0.5 + 0.052)
      for (const fi of [-1, 0, 1]) {
        add(new THREE.CapsuleGeometry(0.011, 0.036, 4, 8), fringeMat, tailPivot, [fi * 0.024, tipY, 0])
      }
    }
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
      roughness: 0.35,
      metalness: 0.05,
      clearcoat: 0.35,
      clearcoatRoughness: 0.28,
      iridescence: 0.22,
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
