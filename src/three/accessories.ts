import * as THREE from 'three'
import { darken, lighten } from '../lib/color'
import { ACCESSORY_DEFAULT_COLOR, ALL_HEADWEAR, UPRIGHT_CROWN_HEADWEAR, type HeadwearAccessory, type PetCustom } from '../types/pet'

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

function strawBumpTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const hit = texCache.get('strawBump')
  if (hit) return hit
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#909090'
  ctx.fillRect(0, 0, 128, 128)
  for (let y = 0; y < 128; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? '#bcbcbc' : '#747474'
    ctx.fillRect(0, y, 128, 3)
    for (let x = (y % 12 === 0 ? 0 : 6); x < 128; x += 12) {
      ctx.fillStyle = 'rgba(255,255,255,0.25)'
      ctx.fillRect(x, y, 6, 3)
    }
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(4, 4)
  tex.userData.shared = true
  texCache.set('strawBump', tex)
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

function softFabric(color: string, bump: THREE.Texture | null = null, bumpScale = 0.015) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.86,
    sheen: 0.85,
    sheenRoughness: 0.56,
    sheenColor: new THREE.Color('#fff7ee'),
    bumpMap: bump,
    bumpScale,
  })
}

function warmGold(color = '#f0c864') {
  return new THREE.MeshPhysicalMaterial({
    color,
    emissive: new THREE.Color('#5a4210'),
    emissiveIntensity: 0.18,
    roughness: 0.24,
    metalness: 0.45,
    clearcoat: 0.82,
    clearcoatRoughness: 0.12,
  })
}

function glossCeramic(color: string) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.18,
    metalness: 0.04,
    clearcoat: 0.92,
    clearcoatRoughness: 0.10,
  })
}

/**
 * Build 14 detailed PBR 3D headpieces.
 * - Upright crown pieces (hats, crowns, flower crown, halo, sprout, headband) are built Y-up with base at y = 0.
 * - Side clips (Bow, Star clip, Daisy clip, Cherry clip) face +Z so they hug the head/ear surface normal cleanly.
 */
export function buildRichAccessoryRig(
  type: PetCustom['accessory'],
  anchor: THREE.Group,
  add: AddAccessoryMeshFn,
  color?: string,
) {
  if (type === 'None') return
  const col = color ?? ACCESSORY_COLORS[type] ?? '#c96f4a'

  if (type === 'Beret') {
    const wool = softFabric(col, knitBumpTexture(), 0.012)
    const band = softFabric(darken(col, 16), knitBumpTexture(), 0.015)
    // Soft fitted head band + slightly tilted sculpted French beret pancake + cute little top stem
    add(new THREE.TorusGeometry(0.24, 0.042, 14, 38), band, anchor, [0, 0.025, 0], [1, 1, 1], [Math.PI / 2, 0, 0])
    const beretBody = new THREE.Group()
    beretBody.position.set(0.03, 0.11, -0.01)
    beretBody.rotation.set(0.06, 0, -0.18)
    anchor.add(beretBody)
    add(new THREE.SphereGeometry(0.34, 36, 24), wool, beretBody, [0, 0, 0], [1.08, 0.42, 1.04])
    add(new THREE.CapsuleGeometry(0.016, 0.065, 6, 12), band, beretBody, [0, 0.155, 0], [1, 1, 1], [0.1, 0, -0.22])
    // Tiny brass side badge
    add(new THREE.SphereGeometry(0.024, 12, 10), warmGold('#f2d079'), beretBody, [-0.23, -0.01, 0.22], [1, 1, 0.55])
    return
  }

  if (type === 'Knit hat') {
    const bump = knitBumpTexture()
    const hatMat = softFabric(col, bump, 0.022)
    const brimMat = softFabric(darken(col, 15), bump, 0.028)
    const pomMat = softFabric('#faf6ef', bump, 0.016)
    add(new THREE.TorusGeometry(0.28, 0.068, 18, 44), brimMat, anchor, [0, 0.04, 0], [1, 1, 1], [Math.PI / 2, 0, 0])
    add(new THREE.SphereGeometry(0.285, 36, 24, 0, Math.PI * 2, 0, Math.PI * 0.56), hatMat, anchor, [0, 0.04, 0], [1, 1.02, 1])
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2
      add(new THREE.TorusGeometry(0.286, 0.009, 8, 22, Math.PI * 0.48), brimMat, anchor, [0, 0.04, 0], [1, 1, 1], [0, ang, 0])
    }
    add(new THREE.SphereGeometry(0.088, 20, 16), pomMat, anchor, [0, 0.345, 0])
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      add(new THREE.SphereGeometry(0.046, 12, 10), pomMat, anchor, [Math.cos(a) * 0.048, 0.345, Math.sin(a) * 0.048])
    }
    return
  }

  if (type === 'Straw hat') {
    const bump = strawBumpTexture()
    const strawMat = softFabric(col, bump, 0.024)
    const ribbonMat = softFabric(darken(col, 38) === '#000000' ? '#b8685c' : '#b8685c', silkBumpTexture(), 0.008)
    // Wide gently curved sunhat brim + flat-top boater crown + terracotta ribbon & bow
    add(new THREE.CylinderGeometry(0.46, 0.50, 0.026, 44), strawMat, anchor, [0, 0.03, 0])
    add(new THREE.TorusGeometry(0.47, 0.016, 10, 44), strawMat, anchor, [0, 0.026, 0], [1, 1, 1], [Math.PI / 2, 0, 0])
    add(new THREE.CylinderGeometry(0.23, 0.255, 0.19, 36), strawMat, anchor, [0, 0.13, 0])
    add(new THREE.TorusGeometry(0.23, 0.018, 10, 36), strawMat, anchor, [0, 0.22, 0], [1, 1, 1], [Math.PI / 2, 0, 0])
    add(new THREE.CylinderGeometry(0.252, 0.26, 0.055, 36), ribbonMat, anchor, [0, 0.072, 0])
    // Little ribbon bow on the right rim
    for (const sx of [-1, 1]) {
      add(new THREE.SphereGeometry(0.055, 16, 12), ribbonMat, anchor, [0.22, 0.075, 0.12 + sx * 0.048], [0.55, 0.72, 1.15], [0, 0.55, 0])
    }
    add(new THREE.SphereGeometry(0.026, 12, 10), warmGold('#f2d079'), anchor, [0.24, 0.075, 0.12])
    return
  }

  if (type === 'Chef hat') {
    const linenMat = softFabric(col, silkBumpTexture(), 0.008)
    const trimMat = softFabric(darken(col, 10), silkBumpTexture(), 0.008)
    // Crisp cylindrical headband + cloud-puffed chef toque
    add(new THREE.CylinderGeometry(0.22, 0.235, 0.15, 32), trimMat, anchor, [0, 0.075, 0])
    add(new THREE.TorusGeometry(0.232, 0.015, 10, 32), linenMat, anchor, [0, 0.015, 0], [1, 1, 1], [Math.PI / 2, 0, 0])
    add(new THREE.SphereGeometry(0.20, 24, 18), linenMat, anchor, [0, 0.24, 0], [1.05, 0.86, 1.05])
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      add(new THREE.SphereGeometry(0.135, 20, 16), linenMat, anchor, [Math.cos(a) * 0.145, 0.22, Math.sin(a) * 0.145], [1, 0.92, 1])
    }
    return
  }

  if (type === 'Wizard hat') {
    const feltMat = softFabric(col, knitBumpTexture(), 0.012)
    const bandMat = warmGold('#f0c864')
    // Wide brim + curved pointed cone spire + gold hatband + twinkling gold star
    add(new THREE.CylinderGeometry(0.44, 0.47, 0.028, 40), feltMat, anchor, [0, 0.028, 0])
    add(new THREE.TorusGeometry(0.45, 0.018, 10, 40), feltMat, anchor, [0, 0.024, 0], [1, 1, 1], [Math.PI / 2, 0, 0])
    add(new THREE.CylinderGeometry(0.22, 0.25, 0.06, 32), bandMat, anchor, [0, 0.068, 0])
    add(new THREE.ConeGeometry(0.245, 0.36, 32), feltMat, anchor, [0, 0.23, 0])
    // Whimsical bent tip
    add(new THREE.ConeGeometry(0.11, 0.25, 24), feltMat, anchor, [0.055, 0.44, -0.02], [1, 1, 1], [-0.14, 0, -0.46])
    // Mini buckle & star charm on front band
    add(new THREE.OctahedronGeometry(0.042, 0), bandMat, anchor, [0, 0.11, 0.24], [1, 1, 0.45])
    add(new THREE.SphereGeometry(0.022, 10, 8), glossCeramic('#fff5cf'), anchor, [0.11, 0.24, 0.14])
    return
  }

  if (type === 'Crown') {
    const goldMat = warmGold(col)
    const velvetMat = softFabric('#b85d68')
    const pearlMat = glossCeramic('#fff9ee')
    // Mini royal crown with 5 points, tiny velvet cushion inside, and pearl tips
    add(new THREE.TorusGeometry(0.175, 0.024, 12, 36), goldMat, anchor, [0, 0.03, 0], [1, 1, 1], [Math.PI / 2, 0, 0])
    add(new THREE.CylinderGeometry(0.195, 0.168, 0.09, 32, 1, true), goldMat, anchor, [0, 0.075, 0])
    add(new THREE.SphereGeometry(0.145, 20, 14), velvetMat, anchor, [0, 0.075, 0], [1, 0.65, 1])
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2
      const px = Math.cos(a) * 0.185
      const pz = Math.sin(a) * 0.185
      add(new THREE.ConeGeometry(0.056, 0.12, 12), goldMat, anchor, [px, 0.155, pz], [1, 1, 1], [Math.sin(a) * 0.16, 0, -Math.cos(a) * 0.16])
      add(new THREE.SphereGeometry(0.026, 12, 10), pearlMat, anchor, [px * 1.07, 0.22, pz * 1.07])
    }
    // Front ruby/rose gem
    add(new THREE.OctahedronGeometry(0.032, 0), glossCeramic('#e06878'), anchor, [0, 0.078, 0.192], [0.85, 1.05, 0.55])
    return
  }

  if (type === 'Flower crown') {
    const vineMat = softFabric('#7c9a67')
    const leafMat = softFabric('#8dad72')
    const centerMat = warmGold('#f4cc62')
    const petalColors = [col, lighten(col, 18), '#fff8ec', '#f6d488']
    // Woven meadow vine ring
    add(new THREE.TorusGeometry(0.28, 0.024, 12, 42), vineMat, anchor, [0, 0.035, 0], [1, 1, 1], [Math.PI / 2, 0, 0])
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      const fx = Math.cos(a) * 0.285
      const fz = Math.sin(a) * 0.285
      const flower = new THREE.Group()
      flower.position.set(fx, 0.055, fz)
      flower.lookAt(fx * 2, 0.18, fz * 2)
      anchor.add(flower)
      const pMat = softFabric(petalColors[i % petalColors.length])
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2
        add(new THREE.SphereGeometry(0.032, 10, 8), pMat, flower, [Math.cos(pa) * 0.036, Math.sin(pa) * 0.036, 0.01], [1.1, 0.85, 0.55])
      }
      add(new THREE.SphereGeometry(0.024, 10, 8), centerMat, flower, [0, 0, 0.022])
      // Tiny leaf tucked between blooms
      const la = a + Math.PI / 8
      add(new THREE.SphereGeometry(0.038, 10, 8), leafMat, anchor, [Math.cos(la) * 0.30, 0.04, Math.sin(la) * 0.30], [1.4, 0.45, 0.72], [0, -la, 0.22])
    }
    return
  }

  if (type === 'Halo') {
    const haloMat = new THREE.MeshPhysicalMaterial({
      color: col,
      emissive: new THREE.Color(col),
      emissiveIntensity: 0.55,
      roughness: 0.16,
      metalness: 0.35,
      clearcoat: 1.0,
    })
    const glowMat = new THREE.MeshBasicMaterial({
      color: lighten(col, 24),
      transparent: true,
      opacity: 0.28,
    })
    // Floating luminous golden ring hovering cleanly above the crown
    add(new THREE.TorusGeometry(0.24, 0.024, 16, 48), haloMat, anchor, [0, 0.24, 0], [1, 1, 1], [Math.PI / 2, 0, 0])
    add(new THREE.TorusGeometry(0.24, 0.044, 12, 36), glowMat, anchor, [0, 0.24, 0], [1, 1, 1], [Math.PI / 2, 0, 0])
    // Tiny hovering star sparkles
    add(new THREE.OctahedronGeometry(0.026, 0), haloMat, anchor, [0.28, 0.29, 0.06])
    add(new THREE.OctahedronGeometry(0.019, 0), haloMat, anchor, [-0.26, 0.21, 0.12])
    return
  }

  if (type === 'Sprout') {
    const stemMat = softFabric(darken(col, 14))
    const leafMat = softFabric(col)
    const leafLightMat = softFabric(lighten(col, 16))
    // Curved tender sprout stem + twin cheerful spring leaves
    add(new THREE.CapsuleGeometry(0.018, 0.15, 8, 14), stemMat, anchor, [0, 0.09, 0], [1, 1, 1], [0.06, 0, 0.08])
    const leftLeaf = add(new THREE.SphereGeometry(0.092, 18, 14), leafMat, anchor, [-0.088, 0.195, 0.01], [1.35, 0.44, 0.78], [0.15, 0.2, 0.46])
    leftLeaf.castShadow = true
    const rightLeaf = add(new THREE.SphereGeometry(0.082, 18, 14), leafLightMat, anchor, [0.082, 0.21, -0.01], [1.28, 0.42, 0.74], [-0.1, -0.15, -0.52])
    rightLeaf.castShadow = true
    // Tiny dewdrop highlight
    add(new THREE.SphereGeometry(0.016, 10, 8), glossCeramic('#ffffff'), anchor, [-0.11, 0.235, 0.03])
    return
  }

  if (type === 'Pearl headband') {
    const bandMat = softFabric(darken(col, 12), silkBumpTexture(), 0.008)
    const pearlMat = glossCeramic(col)
    const goldMat = warmGold('#f0cf78')
    // Curved arch resting gracefully across the crown
    add(new THREE.TorusGeometry(0.32, 0.022, 12, 42, Math.PI * 0.82), bandMat, anchor, [0, -0.22, 0], [1, 1, 1], [0, 0, Math.PI * 0.09])
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * 0.14 + (i / 8) * Math.PI * 0.72
      const px = Math.cos(a) * 0.34
      const py = Math.sin(a) * 0.34 - 0.22
      const size = i === 4 ? 0.044 : 0.034
      add(new THREE.SphereGeometry(size, 16, 12), pearlMat, anchor, [px, py, 0.018])
      if (i < 8) {
        const ma = a + (Math.PI * 0.72) / 16
        add(new THREE.SphereGeometry(0.014, 10, 8), goldMat, anchor, [Math.cos(ma) * 0.335, Math.sin(ma) * 0.335 - 0.22, 0.014])
      }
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
    const pearlGold = warmGold('#f7dc8e')

    add(new THREE.SphereGeometry(0.064, 20, 16), trimMat, anchor, [0, 0.025, 0.025], [0.92, 0.88, 0.72])
    add(new THREE.SphereGeometry(0.032, 16, 12), pearlGold, anchor, [0, 0.025, 0.068])

    for (const sx of [-1, 1]) {
      const outer = add(new THREE.SphereGeometry(0.132, 24, 18), bowMat, anchor, [sx * 0.138, 0.045, 0.0], [1.28, 0.66, 0.42])
      outer.rotation.z = sx * -0.30
      outer.rotation.y = sx * 0.14
      const innerPleat = add(new THREE.TorusGeometry(0.075, 0.022, 10, 22), trimMat, anchor, [sx * 0.115, 0.04, 0.022], [1.15, 0.56, 0.46])
      innerPleat.rotation.z = sx * -0.30
      const tail = add(new THREE.CapsuleGeometry(0.034, 0.115, 8, 14), bowMat, anchor, [sx * 0.056, -0.078, -0.005], [1.15, 1.0, 0.34], [0.06, 0, sx * -0.36])
      tail.castShadow = true
    }
    return
  }

  if (type === 'Daisy clip') {
    const petalMat = softFabric(col)
    const centerMat = warmGold('#f6c954')
    const clipMat = warmGold('#e5c470')
    add(new THREE.CylinderGeometry(0.01, 0.01, 0.22, 8), clipMat, anchor, [0, -0.02, -0.014], [1, 1, 1], [0, 0, Math.PI / 2])
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      add(
        new THREE.SphereGeometry(0.056, 14, 10),
        petalMat,
        anchor,
        [Math.cos(a) * 0.078, Math.sin(a) * 0.078, 0.012],
        [1.25, 0.62, 0.42],
        [0, 0, a],
      )
    }
    add(new THREE.SphereGeometry(0.048, 18, 14), centerMat, anchor, [0, 0, 0.03], [1, 1, 0.62])
    return
  }

  if (type === 'Cherry clip') {
    const cherryMat = glossCeramic(col)
    const stemMat = softFabric('#6f9658')
    const leafMat = softFabric('#84ad68')
    const clipMat = warmGold('#e6c470')
    add(new THREE.CylinderGeometry(0.01, 0.01, 0.20, 8), clipMat, anchor, [0, 0.05, -0.012], [1, 1, 1], [0, 0, Math.PI / 2])
    // Twin glossy cherries + stems + little leaf
    add(new THREE.SphereGeometry(0.072, 20, 16), cherryMat, anchor, [-0.068, -0.055, 0.022])
    add(new THREE.SphereGeometry(0.068, 20, 16), cherryMat, anchor, [0.072, -0.042, 0.028])
    add(new THREE.CapsuleGeometry(0.010, 0.12, 6, 10), stemMat, anchor, [-0.036, 0.028, 0.016], [1, 1, 1], [0, 0, -0.34])
    add(new THREE.CapsuleGeometry(0.010, 0.11, 6, 10), stemMat, anchor, [0.038, 0.032, 0.018], [1, 1, 1], [0, 0, 0.36])
    add(new THREE.SphereGeometry(0.052, 14, 10), leafMat, anchor, [0.055, 0.095, 0.022], [1.35, 0.56, 0.36], [0, 0, 0.45])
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

    const goldBezelMat = warmGold('#f5cf6e')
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

let cachedAccessoryThumbs: Map<HeadwearAccessory, string> | null = null

/** Render crisp, studio-lit 3D thumbnails for all 14 headpieces once using a single tiny WebGL context. */
export function renderAccessoryThumbnails(): Map<HeadwearAccessory, string> {
  if (cachedAccessoryThumbs) return cachedAccessoryThumbs
  const out = new Map<HeadwearAccessory, string>()
  if (typeof document === 'undefined') return out
  try {
    const canvas = document.createElement('canvas')
    canvas.width = 144
    canvas.height = 144
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true })
    renderer.setPixelRatio(1)
    renderer.setSize(144, 144, false)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.12

    const scene = new THREE.Scene()
    const hemi = new THREE.HemisphereLight(0xfffaf0, 0xd8c8ba, 1.45)
    const key = new THREE.DirectionalLight(0xfff6e6, 1.65)
    key.position.set(2.2, 3.0, 2.8)
    const rim = new THREE.DirectionalLight(0xf3e8ff, 0.65)
    rim.position.set(-2.0, 1.8, -1.6)
    scene.add(hemi, key, rim)

    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20)
    const addMesh: AddAccessoryMeshFn = (geo, m, parent, pos, scale = [1, 1, 1], rot = [0, 0, 0]) => {
      const mesh = new THREE.Mesh(geo, m)
      mesh.position.set(...pos)
      mesh.scale.set(...scale)
      mesh.rotation.set(...rot)
      parent.add(mesh)
      return mesh
    }

    for (const id of ALL_HEADWEAR) {
      const holder = new THREE.Group()
      buildRichAccessoryRig(id, holder, addMesh, ACCESSORY_DEFAULT_COLOR[id])
      const isUpright = UPRIGHT_CROWN_HEADWEAR.has(id)
      holder.rotation.set(isUpright ? 0.24 : 0.08, isUpright ? -0.35 : -0.22, 0)
      scene.add(holder)
      holder.updateMatrixWorld(true)

      const box = new THREE.Box3().setFromObject(holder)
      const size = box.getSize(new THREE.Vector3())
      const center = box.getCenter(new THREE.Vector3())
      const maxDim = Math.max(size.x, size.y, size.z, 0.20)
      const dist = (maxDim * 0.56) / Math.tan(THREE.MathUtils.degToRad(15))
      camera.position.set(center.x, center.y + maxDim * 0.10, center.z + dist * 0.96)
      camera.lookAt(center)
      renderer.render(scene, camera)
      out.set(id, canvas.toDataURL('image/png'))

      scene.remove(holder)
      holder.traverse(obj => {
        const m = obj as THREE.Mesh
        if (!m.isMesh) return
        if (!m.geometry.userData?.shared) m.geometry.dispose()
        const mats = Array.isArray(m.material) ? m.material : [m.material]
        mats.forEach(mat => { if (!mat.userData?.shared) mat.dispose() })
      })
    }
    renderer.dispose()
    cachedAccessoryThumbs = out
  } catch {
    // Gracefully fall back to text labels when WebGL is unavailable.
  }
  return out
}
