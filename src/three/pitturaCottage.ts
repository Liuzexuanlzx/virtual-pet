import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { FLOOR_THEMES, normalizeFloorTone, normalizeWallColor } from './desktopRoom'

const ROOM_W = 4.6
const ROOM_D = 3.2
const ROOM_H = 2.9
const WALL_T = 0.16

function mulberry32(seed: number) {
  let a = seed | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function makeCanvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void,
  repeat: [number, number] = [1, 1],
) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  draw(ctx, w, h)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeat[0], repeat[1])
  tex.anisotropy = 4
  return tex
}

function createDiamondParquetTexture(baseHex: string, lineHex: string) {
  return makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = baseHex
    ctx.fillRect(0, 0, w, h)
    const rand = mulberry32(4130)
    const cell = 128
    for (let gy = 0; gy < h; gy += cell) {
      for (let gx = 0; gx < w; gx += cell) {
        const alt = ((gx / cell) + (gy / cell)) % 2 === 0
        ctx.fillStyle = alt ? 'rgba(255,250,238,0.12)' : 'rgba(110,76,42,0.08)'
        ctx.fillRect(gx, gy, cell, cell)
        ctx.strokeStyle = lineHex
        ctx.lineWidth = 1.8
        ctx.strokeRect(gx + 1, gy + 1, cell - 2, cell - 2)
        ctx.strokeStyle = 'rgba(135,96,56,0.22)'
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.moveTo(gx, gy + cell * 0.5)
        ctx.lineTo(gx + cell * 0.5, gy)
        ctx.lineTo(gx + cell, gy + cell * 0.5)
        ctx.lineTo(gx + cell * 0.5, gy + cell)
        ctx.closePath()
        ctx.stroke()
        ctx.fillStyle = 'rgba(232,196,120,0.26)'
        ctx.beginPath()
        ctx.moveTo(gx + cell * 0.5, gy + cell * 0.36)
        ctx.lineTo(gx + cell * 0.64, gy + cell * 0.5)
        ctx.lineTo(gx + cell * 0.5, gy + cell * 0.64)
        ctx.lineTo(gx + cell * 0.36, gy + cell * 0.5)
        ctx.closePath()
        ctx.fill()
      }
    }
    for (let k = 0; k < 220; k++) {
      ctx.strokeStyle = `rgba(110,78,46,${0.025 + rand() * 0.035})`
      ctx.lineWidth = 1
      const y = rand() * h
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(w, y + (rand() - 0.5) * 5)
      ctx.stroke()
    }
  }, [2.2, 1.8])
}

function createGardenCrestRugTexture() {
  return makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#7bb46c'
    ctx.fillRect(0, 0, w, h)
    const grad = ctx.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, 260)
    grad.addColorStop(0, '#9bd088')
    grad.addColorStop(0.65, '#82ba72')
    grad.addColorStop(1, '#689e5a')
    ctx.fillStyle = grad
    ctx.fillRect(14, 14, w - 28, h - 28)

    ctx.strokeStyle = '#e8cf7a'
    ctx.lineWidth = 14
    ctx.strokeRect(13, 13, w - 26, h - 26)
    ctx.strokeStyle = '#fff8dc'
    ctx.lineWidth = 3
    ctx.strokeRect(27, 27, w - 54, h - 54)
    ctx.strokeStyle = '#d4ae52'
    ctx.lineWidth = 5
    ctx.strokeRect(36, 36, w - 72, h - 72)

    ctx.fillStyle = '#fff5ce'
    for (let t = 44; t <= w - 44; t += 18) {
      for (const [bx, by] of [[t, 13], [t, h - 13], [13, t], [w - 13, t]] as const) {
        ctx.beginPath()
        ctx.arc(bx, by, 3, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    for (const [cx, cy] of [[64, 64], [w - 64, 64], [64, h - 64], [w - 64, h - 64]] as const) {
      ctx.fillStyle = '#f2dc8e'
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2
        ctx.beginPath()
        ctx.ellipse(cx + Math.cos(a) * 16, cy + Math.sin(a) * 16, 10, 5, a, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.fillStyle = '#fffbef'
      ctx.beginPath()
      ctx.arc(cx, cy, 8, 0, Math.PI * 2)
      ctx.fill()
    }

    ctx.fillStyle = '#a8da94'
    ctx.beginPath()
    ctx.arc(w / 2, h / 2, 112, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#ebd480'
    ctx.lineWidth = 8
    ctx.beginPath()
    ctx.arc(w / 2, h / 2, 112, 0, Math.PI * 2)
    ctx.stroke()
    ctx.strokeStyle = '#fff9df'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.arc(w / 2, h / 2, 98, 0, Math.PI * 2)
    ctx.stroke()

    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2
      ctx.fillStyle = k % 2 === 0 ? '#f6e49c' : '#fffdf0'
      ctx.beginPath()
      ctx.ellipse(w / 2 + Math.cos(a) * 60, h / 2 + Math.sin(a) * 60, 22, 9, a, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = '#e5be5c'
    ctx.beginPath()
    ctx.arc(w / 2, h / 2, 27, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#fffbe8'
    ctx.beginPath()
    ctx.arc(w / 2, h / 2, 13, 0, Math.PI * 2)
    ctx.fill()
  })
}

function createRocoStripeTexture() {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, w, h)
    for (let x = 0; x < w; x += 32) {
      ctx.fillStyle = 'rgba(60,85,55,0.18)'
      ctx.fillRect(x, 0, 14, h)
      ctx.fillStyle = 'rgba(224,196,110,0.28)'
      ctx.fillRect(x + 15, 0, 3, h)
    }
  }, [2, 2])
}

function createQuoteArtTexture() {
  return makeCanvasTex(256, 300, (ctx, w, h) => {
    ctx.fillStyle = '#faf8f2'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#38404a'
    ctx.textAlign = 'center'
    ctx.font = 'italic 600 32px Georgia, serif'
    ctx.fillText("it's good", w / 2, 108)
    ctx.fillText('to be', w / 2, 156)
    ctx.fillText('home', w / 2, 204)
  })
}

function createBearArtTexture() {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#dce8f2'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#fff9f2'
    ctx.beginPath()
    ctx.arc(128, 138, 52, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(92, 96, 18, 0, Math.PI * 2)
    ctx.arc(164, 96, 18, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#383438'
    ctx.beginPath()
    ctx.arc(112, 134, 5, 0, Math.PI * 2)
    ctx.arc(144, 134, 5, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#f2a2ae'
    ctx.beginPath()
    ctx.arc(98, 148, 8, 0, Math.PI * 2)
    ctx.arc(158, 148, 8, 0, Math.PI * 2)
    ctx.fill()
  })
}

function createClockFaceTexture() {
  return makeCanvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#faf8f4'
    ctx.beginPath()
    ctx.arc(128, 128, 122, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#7ea8cf'
    ctx.lineWidth = 14
    ctx.beginPath()
    ctx.arc(128, 128, 116, 0, Math.PI * 2)
    ctx.stroke()
    ctx.strokeStyle = '#3c4856'
    ctx.lineWidth = 6
    ctx.lineCap = 'round'
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      ctx.beginPath()
      ctx.moveTo(128 + Math.cos(a) * 86, 128 + Math.sin(a) * 86)
      ctx.lineTo(128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100)
      ctx.stroke()
    }
    ctx.lineWidth = 7
    ctx.beginPath()
    ctx.moveTo(128, 128)
    ctx.lineTo(128, 62)
    ctx.stroke()
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.moveTo(128, 128)
    ctx.lineTo(176, 142)
    ctx.stroke()
  })
}

interface SharedGeo {
  cabrioleLeg: THREE.LatheGeometry
  teapot: THREE.LatheGeometry
  urn: THREE.LatheGeometry
  balusterCol: THREE.LatheGeometry
  tropicalLeaf: THREE.ExtrudeGeometry
  heartLeaf: THREE.ExtrudeGeometry
}

function buildSharedGeo(): SharedGeo {
  const cabrioleLeg = new THREE.LatheGeometry([
    new THREE.Vector2(0.014, 0.0), new THREE.Vector2(0.024, 0.025), new THREE.Vector2(0.015, 0.065),
    new THREE.Vector2(0.022, 0.12), new THREE.Vector2(0.04, 0.175), new THREE.Vector2(0.032, 0.21),
    new THREE.Vector2(0.044, 0.235), new THREE.Vector2(0.036, 0.25),
  ], 14)

  const teapot = new THREE.LatheGeometry([
    new THREE.Vector2(0.001, 0.0), new THREE.Vector2(0.055, 0.006), new THREE.Vector2(0.082, 0.045),
    new THREE.Vector2(0.09, 0.085), new THREE.Vector2(0.068, 0.13), new THREE.Vector2(0.046, 0.148),
    new THREE.Vector2(0.054, 0.158), new THREE.Vector2(0.038, 0.168), new THREE.Vector2(0.001, 0.182),
  ], 18)

  const urn = new THREE.LatheGeometry([
    new THREE.Vector2(0.001, 0.0), new THREE.Vector2(0.18, 0.0), new THREE.Vector2(0.19, 0.045),
    new THREE.Vector2(0.12, 0.09), new THREE.Vector2(0.14, 0.14), new THREE.Vector2(0.24, 0.25),
    new THREE.Vector2(0.27, 0.34), new THREE.Vector2(0.23, 0.38), new THREE.Vector2(0.285, 0.42),
    new THREE.Vector2(0.26, 0.44), new THREE.Vector2(0.22, 0.4),
  ], 22)

  const balusterCol = new THREE.LatheGeometry([
    new THREE.Vector2(0.001, 0.0), new THREE.Vector2(0.19, 0.0), new THREE.Vector2(0.18, 0.04),
    new THREE.Vector2(0.12, 0.09), new THREE.Vector2(0.045, 0.16), new THREE.Vector2(0.058, 0.34),
    new THREE.Vector2(0.026, 0.5), new THREE.Vector2(0.042, 0.72), new THREE.Vector2(0.024, 0.96),
    new THREE.Vector2(0.048, 1.18), new THREE.Vector2(0.028, 1.32),
  ], 18)

  const bladeShape = new THREE.Shape()
  bladeShape.moveTo(0, 0)
  bladeShape.bezierCurveTo(0.14, 0.08, 0.19, 0.28, 0.08, 0.46)
  bladeShape.quadraticCurveTo(0, 0.56, 0, 0.58)
  bladeShape.quadraticCurveTo(0, 0.56, -0.08, 0.46)
  bladeShape.bezierCurveTo(-0.19, 0.28, -0.14, 0.08, 0, 0)
  const tropicalLeaf = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.008, bevelEnabled: false, curveSegments: 4,
  })
  const pos = tropicalLeaf.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    const x = pos.getX(i)
    pos.setZ(i, pos.getZ(i) + Math.sin((y / 0.58) * Math.PI) * 0.075 - Math.abs(x) * 0.12)
  }
  tropicalLeaf.computeVertexNormals()

  const heartShape = new THREE.Shape()
  heartShape.moveTo(0, 0)
  heartShape.bezierCurveTo(0.065, 0.02, 0.075, 0.09, 0, 0.13)
  heartShape.bezierCurveTo(-0.075, 0.09, -0.065, 0.02, 0, 0)
  const heartLeaf = new THREE.ExtrudeGeometry(heartShape, {
    depth: 0.006, bevelEnabled: false, curveSegments: 4,
  })

  return { cabrioleLeg, teapot, urn, balusterCol, tropicalLeaf, heartLeaf }
}

function buildSofa(geo: SharedGeo, goldMat: THREE.Material, creamMat: THREE.Material) {
  const g = new THREE.Group()
  const velvetMat = new THREE.MeshStandardMaterial({ color: '#88c07c', roughness: 0.78 })
  const base = new THREE.Mesh(new RoundedBoxGeometry(1.68, 0.2, 0.78, 3, 0.05), creamMat)
  base.position.set(0, 0.23, 0)
  base.castShadow = true
  base.receiveShadow = true
  const skirt = new THREE.Mesh(new RoundedBoxGeometry(1.7, 0.045, 0.8, 2, 0.015), goldMat)
  skirt.position.set(0, 0.145, 0)
  g.add(base, skirt)

  for (const [lx, lz] of [[-0.74, -0.3], [0.74, -0.3], [-0.74, 0.3], [0.74, 0.3]]) {
    const leg = new THREE.Mesh(geo.cabrioleLeg, creamMat)
    leg.scale.set(1, 0.68, 1)
    leg.position.set(lx, 0, lz)
    leg.castShadow = true
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.01, 8, 14), goldMat)
    ring.rotation.x = Math.PI * 0.5
    ring.position.set(lx, 0.11, lz)
    g.add(leg, ring)
  }

  for (const cx of [-0.48, 0, 0.48]) {
    const seat = new THREE.Mesh(new RoundedBoxGeometry(0.49, 0.16, 0.68, 3, 0.06), velvetMat)
    seat.position.set(cx, 0.38, 0.04)
    seat.castShadow = true
    seat.receiveShadow = true
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), goldMat)
    btn.position.set(cx, 0.46, 0.06)
    g.add(seat, btn)
  }

  for (const [bx, rad, by] of [[-0.46, 0.38, 0.64], [0, 0.46, 0.72], [0.46, 0.38, 0.64]]) {
    const lobe = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 1.04, 0.16, 20), velvetMat)
    lobe.rotation.x = Math.PI * 0.5
    lobe.position.set(bx, by, -0.29)
    lobe.castShadow = true
    const rim = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.028, 8, 20, Math.PI), goldMat)
    rim.position.set(bx, by, -0.28)
    const innerBtn = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), goldMat)
    innerBtn.position.set(bx, by + 0.05, -0.205)
    g.add(lobe, rim, innerBtn)
  }

  const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), goldMat)
  crown.scale.set(1.2, 0.85, 0.5)
  crown.position.set(0, 1.22, -0.28)
  g.add(crown)

  for (const ax of [-0.82, 0.82]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.11, 0.76, 16), velvetMat)
    arm.rotation.x = Math.PI * 0.5
    arm.position.set(ax, 0.5, 0)
    arm.castShadow = true
    const cap = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.022, 8, 16), goldMat)
    cap.position.set(ax, 0.5, 0.38)
    g.add(arm, cap)
  }

  const pillowCols = [0xf4dc88, 0xfff6dc, 0xf4dc88]
  ;[-0.54, 0, 0.54].forEach((px, idx) => {
    const rz = idx === 0 ? 0.16 : idx === 2 ? -0.16 : 0
    const pil = new THREE.Mesh(
      new RoundedBoxGeometry(0.28, 0.26, 0.11, 3, 0.05),
      new THREE.MeshStandardMaterial({ color: pillowCols[idx], roughness: 0.72 }),
    )
    pil.position.set(px, 0.56, -0.1)
    pil.rotation.set(-0.22, 0, rz)
    pil.castShadow = true
    const tassel = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), goldMat)
    tassel.position.set(px, 0.56, -0.04)
    g.add(pil, tassel)
  })
  return g
}

function buildTeaTable(geo: SharedGeo, goldMat: THREE.Material, creamMat: THREE.Material) {
  const g = new THREE.Group()
  const clothMat = new THREE.MeshStandardMaterial({ color: '#88c07c', roughness: 0.8 })
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.47, 0.55, 24), clothMat)
  skirt.position.y = 0.275
  skirt.castShadow = true
  skirt.receiveShadow = true
  g.add(skirt)

  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    const fold = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.045, 0.54, 8), clothMat)
    fold.position.set(Math.cos(a) * 0.425, 0.275, Math.sin(a) * 0.425)
    g.add(fold)
  }

  const hemGold = new THREE.Mesh(new THREE.TorusGeometry(0.465, 0.015, 8, 28), goldMat)
  hemGold.rotation.x = Math.PI * 0.5
  hemGold.position.y = 0.022
  const laceTop = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.445, 0.045, 24), creamMat)
  laceTop.position.y = 0.555
  laceTop.castShadow = true
  laceTop.receiveShadow = true
  g.add(hemGold, laceTop)

  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2
    const scallop = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 8), creamMat)
    scallop.scale.set(1, 0.82, 0.38)
    scallop.position.set(Math.cos(a) * 0.435, 0.495, Math.sin(a) * 0.435)
    scallop.rotation.y = -a + Math.PI * 0.5
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), goldMat)
    bead.position.set(Math.cos(a) * 0.45, 0.455, Math.sin(a) * 0.45)
    g.add(scallop, bead)
  }

  const standStem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.026, 0.24, 10), goldMat)
  standStem.position.set(0.14, 0.69, 0.04)
  const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.016, 16), creamMat)
  tier1.position.set(0.14, 0.63, 0.04)
  const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.072, 0.016, 16), creamMat)
  tier2.position.set(0.14, 0.74, 0.04)
  const standRing = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 8, 12), goldMat)
  standRing.position.set(0.14, 0.82, 0.04)
  g.add(standStem, tier1, tier2, standRing)

  ;[0xf4a4b8, 0xf6d878, 0xa8deb8].forEach((mc, i) => {
    const ma = (i / 3) * Math.PI * 2
    const mac = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, 0.022, 10),
      new THREE.MeshStandardMaterial({ color: mc, roughness: 0.5 }),
    )
    mac.position.set(0.14 + Math.cos(ma) * 0.065, 0.65, 0.04 + Math.sin(ma) * 0.065)
    g.add(mac)
  })

  const topTart = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.038, 0.032, 12),
    new THREE.MeshStandardMaterial({ color: 0xf4c458, roughness: 0.55 }),
  )
  topTart.position.set(0.14, 0.765, 0.04)
  const pot = new THREE.Mesh(geo.teapot, creamMat)
  pot.position.set(-0.14, 0.576, -0.08)
  pot.castShadow = true
  const potHandle = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.01, 8, 14, Math.PI * 1.45), goldMat)
  potHandle.rotation.z = Math.PI * 0.32
  potHandle.position.set(-0.215, 0.665, -0.08)
  const potSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.022, 0.1, 8), goldMat)
  potSpout.rotation.z = -0.82
  potSpout.position.set(-0.045, 0.675, -0.08)
  const potLid = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), goldMat)
  potLid.position.set(-0.14, 0.765, -0.08)
  g.add(topTart, pot, potHandle, potSpout, potLid)

  for (const [cx, cz] of [[-0.16, 0.16], [0.02, -0.22], [0.24, -0.14]]) {
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.044, 0.01, 12), creamMat)
    saucer.position.set(cx, 0.583, cz)
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.026, 0.048, 12), creamMat)
    cup.position.set(cx, 0.61, cz)
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.004, 6, 12), goldMat)
    rim.rotation.x = Math.PI * 0.5
    rim.position.set(cx, 0.634, cz)
    g.add(saucer, cup, rim)
  }
  return g
}

function buildChair(geo: SharedGeo, stripeTex: THREE.CanvasTexture, goldMat: THREE.Material, creamMat: THREE.Material) {
  const g = new THREE.Group()
  const upMat = new THREE.MeshStandardMaterial({ map: stripeTex, color: '#96cc8a', roughness: 0.78 })
  const frame = new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.13, 0.66, 3, 0.035), creamMat)
  frame.position.y = 0.28
  frame.castShadow = true
  const goldBand = new THREE.Mesh(new RoundedBoxGeometry(0.72, 0.032, 0.68, 2, 0.012), goldMat)
  goldBand.position.y = 0.22
  const seat = new THREE.Mesh(new RoundedBoxGeometry(0.64, 0.15, 0.6, 3, 0.06), upMat)
  seat.position.y = 0.4
  seat.castShadow = true
  seat.receiveShadow = true
  const backOuter = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.036, 10, 24), goldMat)
  backOuter.scale.set(1, 1.24, 1)
  backOuter.position.set(0, 0.84, -0.27)
  backOuter.castShadow = true
  const backPad = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.28, 0.11, 20), upMat)
  backPad.rotation.x = Math.PI * 0.5
  backPad.scale.set(1, 1, 1.22)
  backPad.position.set(0, 0.84, -0.27)
  const crest = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), goldMat)
  crest.scale.set(1.45, 0.85, 0.55)
  crest.position.set(0, 1.26, -0.27)
  const pil = new THREE.Mesh(
    new RoundedBoxGeometry(0.28, 0.24, 0.1, 3, 0.045),
    new THREE.MeshStandardMaterial({ color: 0xfff5d4, roughness: 0.74 }),
  )
  pil.position.set(0, 0.56, -0.14)
  pil.rotation.x = -0.22
  g.add(frame, goldBand, seat, backOuter, backPad, crest, pil)

  for (const ax of [-0.33, 0.33]) {
    const arm = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.085, 0.54, 3, 0.035), creamMat)
    arm.position.set(ax, 0.6, -0.02)
    arm.castShadow = true
    const armPad = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.045, 0.36, 2, 0.02), upMat)
    armPad.position.set(ax, 0.65, -0.02)
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.3, 10), goldMat)
    post.position.set(ax, 0.44, 0.22)
    g.add(arm, armPad, post)
  }

  for (const [lx, lz] of [[-0.27, -0.25], [0.27, -0.25], [-0.27, 0.25], [0.27, 0.25]]) {
    const leg = new THREE.Mesh(geo.cabrioleLeg, creamMat)
    leg.position.set(lx, 0, lz)
    leg.castShadow = true
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), goldMat)
    foot.position.set(lx, 0.022, lz)
    g.add(leg, foot)
  }
  return g
}

function buildIvyCabinet(geo: SharedGeo, goldMat: THREE.Material, creamMat: THREE.Material) {
  const g = new THREE.Group()
  const glowBack = new THREE.MeshStandardMaterial({
    color: 0xfff2c8, emissive: 0xffcf70, emissiveIntensity: 0.62, roughness: 0.38,
  })
  const body = new THREE.Mesh(new RoundedBoxGeometry(1.1, 1.68, 0.54, 3, 0.028), creamMat)
  body.position.y = 0.9
  body.castShadow = true
  body.receiveShadow = true
  const drawer = new THREE.Mesh(new RoundedBoxGeometry(0.92, 0.34, 0.04, 2, 0.012), creamMat)
  drawer.position.set(0, 0.34, 0.265)
  g.add(body, drawer)

  for (const hx of [-0.22, 0.22]) {
    const pull = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.009, 8, 12), goldMat)
    pull.position.set(hx, 0.34, 0.295)
    g.add(pull)
  }

  for (const px of [-0.52, 0.52]) {
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 1.66, 12), creamMat)
    pil.position.set(px, 0.9, 0.25)
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.042, 0.08, 12), goldMat)
    cap.position.set(px, 1.72, 0.25)
    g.add(pil, cap)
  }

  const vitrine = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.98, 0.03), glowBack)
  vitrine.position.set(0, 1.12, 0.255)
  const potionCols = [0x6ec8f8, 0xf28ca8, 0x9ce28c, 0xf4d268]
  ;[0.82, 1.12, 1.42].forEach((sy, row) => {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.025, 0.06), goldMat)
    shelf.position.set(0, sy, 0.27)
    g.add(shelf)
    for (let k = 0; k < 4; k++) {
      const col = potionCols[(k + row) % 4]
      const bottle = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 8, 8),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.3, roughness: 0.2 }),
      )
      bottle.scale.set(0.85, 1.25, 0.7)
      bottle.position.set(-0.27 + k * 0.18, sy + 0.068, 0.275)
      g.add(bottle)
    }
  })

  const barV = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.98, 0.055), goldMat)
  barV.position.set(0, 1.12, 0.275)
  const cornice = new THREE.Mesh(new RoundedBoxGeometry(1.18, 0.08, 0.6, 2, 0.02), goldMat)
  cornice.position.y = 1.76
  const glow = new THREE.PointLight(0xffdca0, 0.42, 2.8, 2)
  glow.position.set(0, 1.15, 0.48)
  g.add(vitrine, barV, cornice, glow)

  const leafCols = [0x4c9244, 0x6cb458, 0x3b7634, 0x86c66a]
  for (let i = 0; i < 20; i++) {
    const t = i / 19 - 0.5
    const isSide = Math.abs(t) > 0.38
    const bush = new THREE.Mesh(
      new THREE.SphereGeometry(0.13 + (i % 3) * 0.04, 8, 8),
      new THREE.MeshStandardMaterial({ color: leafCols[i % leafCols.length], roughness: 0.8 }),
    )
    bush.position.set(
      t * 1.12,
      isSide ? 1.62 - (Math.abs(t) - 0.38) * 1.4 : 1.88 + (1 - Math.abs(t) * 1.6) * 0.26 + (i % 2) * 0.05,
      ((i % 3) - 1) * 0.16 + (isSide ? 0.16 : 0),
    )
    bush.castShadow = true
    const hLeaf = new THREE.Mesh(
      geo.heartLeaf,
      new THREE.MeshStandardMaterial({ color: leafCols[(i + 1) % leafCols.length], roughness: 0.56 }),
    )
    hLeaf.position.set(bush.position.x, bush.position.y - 0.04, bush.position.z + 0.12)
    hLeaf.rotation.set(0.55 + (i % 3) * 0.25, ((i % 5) - 2) * 0.35, i % 2 === 0 ? 0.3 : -0.3)
    g.add(bush, hLeaf)
    if (i % 4 === 0) {
      const fl = new THREE.Mesh(
        new THREE.SphereGeometry(0.032, 6, 6),
        new THREE.MeshStandardMaterial({ color: 0xfff8dc, roughness: 0.5 }),
      )
      fl.position.set(bush.position.x, bush.position.y + 0.06, bush.position.z + 0.1)
      g.add(fl)
    }
  }
  return g
}

function buildPlanterRack(goldMat: THREE.Material) {
  const g = new THREE.Group()
  const rackMat = new THREE.MeshStandardMaterial({ color: '#9e6a3e', roughness: 0.58 })
  const box = new THREE.Mesh(new RoundedBoxGeometry(0.96, 0.26, 0.4, 3, 0.02), rackMat)
  box.position.y = 0.8
  box.castShadow = true
  const lower = new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.045, 0.36, 2, 0.01), rackMat)
  lower.position.y = 0.22
  g.add(box, lower)

  for (const [lx, lz] of [[-0.44, -0.17], [0.44, -0.17], [-0.44, 0.17], [0.44, 0.17]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.026, 0.96, 10), rackMat)
    leg.position.set(lx, 0.48, lz)
    leg.castShadow = true
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), goldMat)
    finial.position.set(lx, 0.98, lz)
    g.add(leg, finial)
  }
  for (const ax of [-0.22, 0.22]) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.016, 8, 16, Math.PI), rackMat)
    arch.position.set(ax, 0.46, 0.17)
    g.add(arch)
  }

  const foliageCols = [0x4f9446, 0x70b85c, 0x3e7a36, 0x8cc86c]
  for (let i = 0; i < 20; i++) {
    const fx = -0.4 + (i / 19) * 0.8
    const cascade = i % 3 === 0
    const fy = cascade ? 0.64 - (i % 4) * 0.11 : 0.98 + (i % 3) * 0.08
    const fz = cascade ? 0.2 + (i % 2) * 0.04 : ((i % 3) - 1) * 0.12
    const lf = new THREE.Mesh(
      new THREE.SphereGeometry(0.105 + (i % 2) * 0.04, 8, 8),
      new THREE.MeshStandardMaterial({ color: foliageCols[i % foliageCols.length], roughness: 0.78 }),
    )
    lf.position.set(fx, fy, fz)
    lf.castShadow = true
    g.add(lf)
    if (i % 5 === 0) {
      const bl = new THREE.Mesh(
        new THREE.SphereGeometry(0.032, 6, 6),
        new THREE.MeshStandardMaterial({ color: 0xfff2a8, roughness: 0.5 }),
      )
      bl.position.set(fx, fy + 0.08, fz + 0.06)
      g.add(bl)
    }
  }
  return g
}

function buildPleatedLamp(geo: SharedGeo, goldMat: THREE.Material, creamMat: THREE.Material) {
  const g = new THREE.Group()
  const shadeMat = new THREE.MeshStandardMaterial({
    color: '#f5b8c8', roughness: 0.52, emissive: 0xffd2b8, emissiveIntensity: 0.28,
  })
  const col = new THREE.Mesh(geo.balusterCol, creamMat)
  col.castShadow = true
  col.receiveShadow = true
  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.015, 8, 22), goldMat)
  baseRing.rotation.x = Math.PI * 0.5
  baseRing.position.y = 0.045
  g.add(col, baseRing)

  for (const ry of [0.42, 0.96, 1.28]) {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.014, 8, 14), goldMat)
    collar.rotation.x = Math.PI * 0.5
    collar.position.y = ry
    g.add(collar)
  }

  const shadeCore = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.26, 0.32, 16), shadeMat)
  shadeCore.position.y = 1.46
  shadeCore.castShadow = true
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.032, 0.33, 6), shadeMat)
    rib.position.set(Math.cos(a) * 0.195, 1.46, Math.sin(a) * 0.195)
    rib.rotation.set(Math.sin(a) * 0.32, 0, -Math.cos(a) * 0.32)
    g.add(rib)
  }

  const fringe = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.016, 8, 24), goldMat)
  fringe.rotation.x = Math.PI * 0.5
  fringe.position.y = 1.3
  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), goldMat)
  finial.position.y = 1.66
  const glow = new THREE.PointLight(0xffdfb0, 0.65, 3.6, 2)
  glow.position.y = 1.38
  g.add(shadeCore, fringe, finial, glow)
  return g
}

function buildCrystalPedestal(goldMat: THREE.Material, creamMat: THREE.Material, halos: THREE.Object3D[]) {
  const g = new THREE.Group()
  const crystalMat = new THREE.MeshStandardMaterial({
    color: '#52b8ff', emissive: '#52b8ff', emissiveIntensity: 0.55, roughness: 0.14, metalness: 0.25,
  })
  const top = new THREE.Mesh(new RoundedBoxGeometry(0.54, 0.06, 0.54, 3, 0.018), creamMat)
  top.position.y = 0.6
  top.castShadow = true
  const goldTrim = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.028, 0.56, 2, 0.01), goldMat)
  goldTrim.position.y = 0.57
  for (const [lx, lz] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.02, 0.56, 10), creamMat)
    leg.position.set(lx, 0.28, lz)
    leg.castShadow = true
    g.add(leg)
  }

  const cushion = new THREE.Mesh(
    new RoundedBoxGeometry(0.32, 0.06, 0.32, 3, 0.025),
    new THREE.MeshStandardMaterial({ color: 0x8cc480, roughness: 0.82 }),
  )
  cushion.position.y = 0.66
  const mainC = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), crystalMat)
  mainC.scale.set(0.82, 1.45, 0.82)
  mainC.position.y = 0.94
  mainC.castShadow = true

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2
    const subC = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), crystalMat)
    subC.scale.set(0.75, 1.35, 0.75)
    subC.position.set(Math.cos(a) * 0.11, 0.8, Math.sin(a) * 0.11)
    subC.rotation.set(Math.sin(a) * 0.42, a, -Math.cos(a) * 0.42)
    g.add(subC)
  }

  const halo1 = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.012, 8, 28), goldMat)
  halo1.rotation.set(Math.PI * 0.35, 0.4, 0)
  halo1.position.y = 0.94
  const halo2 = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.009, 8, 24), goldMat)
  halo2.rotation.set(-Math.PI * 0.28, 0, 0.6)
  halo2.position.y = 0.94
  halos.push(halo1, halo2)

  const glow = new THREE.PointLight(0x7ccfff, 0.58, 3.0, 2)
  glow.position.y = 0.96
  g.add(top, goldTrim, cushion, mainC, halo1, halo2, glow)
  return g
}

function buildDaisyPlanter(geo: SharedGeo, goldMat: THREE.Material, creamMat: THREE.Material) {
  const g = new THREE.Group()
  const potMat = new THREE.MeshStandardMaterial({ color: '#f7f2e8', roughness: 0.48 })
  const stemMat = new THREE.MeshStandardMaterial({ color: '#569a4c', roughness: 0.55 })
  const pot = new THREE.Mesh(geo.urn, potMat)
  pot.castShadow = true
  pot.receiveShadow = true
  const goldLine = new THREE.Mesh(new THREE.TorusGeometry(0.272, 0.014, 8, 24), goldMat)
  goldLine.rotation.x = Math.PI * 0.5
  goldLine.position.y = 0.35
  g.add(pot, goldLine)

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const blade = new THREE.Mesh(
      geo.tropicalLeaf,
      new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0x52984a : 0x6cb45a, roughness: 0.48, side: THREE.DoubleSide }),
    )
    blade.scale.setScalar(0.86 + (i % 3) * 0.14)
    blade.position.set(Math.cos(a) * 0.08, 0.38, Math.sin(a) * 0.08)
    blade.rotation.set(0.68 + (i % 2) * 0.18, a, 0)
    blade.castShadow = true
    g.add(blade)
  }

  for (const [fx, fy, fz, sc] of [[-0.12, 0.76, 0.1, 1.15], [0.16, 0.64, -0.08, 0.95], [0.02, 0.56, 0.2, 0.85]]) {
    const fl = new THREE.Group()
    fl.position.set(fx, fy, fz)
    fl.scale.setScalar(sc)
    fl.rotation.x = 0.38
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, fy - 0.32, 8), stemMat)
    stem.position.set(fx, 0.32 + (fy - 0.32) * 0.5, fz)
    g.add(stem)
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.062, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xf4c038, roughness: 0.58 }),
    )
    core.scale.set(1, 0.65, 1)
    fl.add(core)
    for (let p = 0; p < 10; p++) {
      const pa = (p / 10) * Math.PI * 2
      const pet = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), creamMat)
      pet.scale.set(1.5, 0.26, 0.56)
      pet.position.set(Math.cos(pa) * 0.11, -0.005, Math.sin(pa) * 0.11)
      pet.rotation.y = -pa
      fl.add(pet)
    }
    g.add(fl)
  }
  return g
}

/**
 * Port of the user's cottage scene (desktop-pet-room.html) tailored for My room:
 * cream wood plinth, diamond parquet floor, sage wainscoting, pilasters, tulip wall
 * sconces, gilded paintings, pendulum clock, and handcrafted botanical parlor pieces.
 */
export function buildPitturaCottage(
  backZ: number,
  leftX: number,
  wallColor: string,
  floorTone: number,
): THREE.Group {
  const root = new THREE.Group()
  root.name = 'pittura-fairy-cottage'
  const staticShell = new THREE.Group()
  staticShell.name = 'pittura-cottage-static-shell'
  root.add(staticShell)

  const wallHex = normalizeWallColor(wallColor)
  const floorTheme = FLOOR_THEMES[normalizeFloorTone(floorTone)]
  const parquetTex = createDiamondParquetTexture(floorTheme[0], floorTheme[1])
  const rugTex = createGardenCrestRugTexture()
  const stripeTex = createRocoStripeTexture()
  const quoteTex = createQuoteArtTexture()
  const bearTex = createBearArtTexture()
  const clockTex = createClockFaceTexture()

  const wallMat = new THREE.MeshStandardMaterial({ color: wallHex, roughness: 0.82, metalness: 0.02 })
  const trimMat = new THREE.MeshStandardMaterial({ color: '#fcf8ee', roughness: 0.52 })
  const sageMat = new THREE.MeshStandardMaterial({ color: '#7eb290', roughness: 0.58 })
  const goldMat = new THREE.MeshStandardMaterial({ color: '#ebd078', roughness: 0.28, metalness: 0.52 })
  const outerBaseMat = new THREE.MeshStandardMaterial({ color: '#d4c6b4', roughness: 0.8 })
  const creamMat = new THREE.MeshStandardMaterial({ color: '#fbf6ea', roughness: 0.48 })

  const centerZ = backZ + ROOM_D * 0.5

  // Cream wooden plinth and diamond parquet floor
  const slab = new THREE.Mesh(new RoundedBoxGeometry(ROOM_W + WALL_T + 0.06, 0.28, ROOM_D + WALL_T + 0.06, 3, 0.03), outerBaseMat)
  slab.position.set(-WALL_T * 0.5, -0.155, centerZ - WALL_T * 0.5)
  slab.receiveShadow = true
  const slabTrim = new THREE.Mesh(new RoundedBoxGeometry(ROOM_W + WALL_T + 0.1, 0.045, ROOM_D + WALL_T + 0.1, 2, 0.015), trimMat)
  slabTrim.position.set(-WALL_T * 0.5, -0.026, centerZ - WALL_T * 0.5)
  staticShell.add(slab, slabTrim)

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(ROOM_W, ROOM_D),
    new THREE.MeshStandardMaterial({ map: parquetTex, roughness: 0.58, metalness: 0.04 }),
  )
  floor.rotation.x = -Math.PI * 0.5
  floor.position.set(0, 0.002, centerZ)
  floor.receiveShadow = true
  root.add(floor)

  // Left and back walls with sage wainscoting, chair rails, cornices, and gold lines
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(WALL_T, ROOM_H, ROOM_D + WALL_T), wallMat)
  leftWall.position.set(leftX - WALL_T * 0.5, ROOM_H * 0.5, centerZ - WALL_T * 0.5)
  leftWall.castShadow = true
  leftWall.receiveShadow = true
  const leftBaseboard = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.16, ROOM_D), sageMat)
  leftBaseboard.position.set(leftX + 0.022, 0.08, centerZ)
  const leftRail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.055, ROOM_D), trimMat)
  leftRail.position.set(leftX + 0.025, 0.86, centerZ)
  const leftCornice = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.14, ROOM_D + 0.04), trimMat)
  leftCornice.position.set(leftX + 0.045, ROOM_H - 0.07, centerZ)
  const leftGoldLine = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.028, ROOM_D + 0.04), goldMat)
  leftGoldLine.position.set(leftX + 0.05, ROOM_H - 0.15, centerZ)
  root.add(leftWall)
  staticShell.add(leftBaseboard, leftRail, leftCornice, leftGoldLine)

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, ROOM_H, WALL_T), wallMat)
  backWall.position.set(0, ROOM_H * 0.5, backZ - WALL_T * 0.5)
  backWall.castShadow = true
  backWall.receiveShadow = true
  const backBaseboard = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 0.16, 0.045), sageMat)
  backBaseboard.position.set(0, 0.08, backZ + 0.022)
  const backRail = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 0.055, 0.05), trimMat)
  backRail.position.set(0, 0.86, backZ + 0.025)
  const backCornice = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W + 0.04, 0.14, 0.095), trimMat)
  backCornice.position.set(0, ROOM_H - 0.07, backZ + 0.045)
  const backGoldLine = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W + 0.04, 0.028, 0.11), goldMat)
  backGoldLine.position.set(0, ROOM_H - 0.15, backZ + 0.05)
  root.add(backWall)
  staticShell.add(backBaseboard, backRail, backCornice, backGoldLine)

  const addPilaster = (x: number, z: number, rotY: number) => {
    const pg = new THREE.Group()
    pg.position.set(x, 0, z)
    pg.rotation.y = rotY
    const plinth = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.2, 0.12, 2, 0.014), sageMat)
    plinth.position.y = 0.1
    const shaft = new THREE.Mesh(new RoundedBoxGeometry(0.15, ROOM_H - 0.4, 0.09, 2, 0.01), sageMat)
    shaft.position.y = ROOM_H * 0.5
    shaft.castShadow = true
    shaft.receiveShadow = true
    const innerStrip = new THREE.Mesh(new THREE.BoxGeometry(0.065, ROOM_H - 0.56, 0.1), trimMat)
    innerStrip.position.y = ROOM_H * 0.5
    const cap = new THREE.Mesh(new RoundedBoxGeometry(0.21, 0.12, 0.13, 2, 0.015), trimMat)
    cap.position.y = ROOM_H - 0.2
    const goldCap = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.045, 0.14, 2, 0.01), goldMat)
    goldCap.position.y = ROOM_H - 0.25
    pg.add(plinth, shaft, innerStrip, cap, goldCap)
    staticShell.add(pg)
  }

  const sconceMat = new THREE.MeshStandardMaterial({
    color: 0xfff0c8, emissive: 0xffcf78, emissiveIntensity: 0.85, roughness: 0.3, side: THREE.DoubleSide,
  })
  const addWallSconce = (x: number, y: number, z: number, rotY: number) => {
    const sg = new THREE.Group()
    sg.position.set(x, y, z)
    sg.rotation.y = rotY
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 12), goldMat)
    plate.rotation.x = Math.PI * 0.5
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.12, 8), goldMat)
    arm.rotation.x = Math.PI * 0.5
    arm.position.set(0, 0, 0.06)
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.095, 12, 1, true), sconceMat)
    shade.rotation.x = Math.PI
    shade.position.set(0, 0.035, 0.115)
    sg.add(plate, arm, shade)
    staticShell.add(sg)
  }

  const backBays = 3
  const backStep = ROOM_W / backBays
  for (let i = 0; i <= backBays; i++) {
    const x = leftX + i * backStep
    addPilaster(x, backZ + 0.035, 0)
    if (i < backBays) {
      const wain = new THREE.Mesh(new RoundedBoxGeometry(backStep - 0.32, 0.5, 0.024, 2, 0.008), trimMat)
      wain.position.set(x + backStep * 0.5, 0.51, backZ + 0.016)
      staticShell.add(wain)
    }
    if (i > 0 && i < backBays) addWallSconce(x, 2.08, backZ + 0.08, 0)
  }

  const leftBays = 2
  const leftStep = ROOM_D / leftBays
  for (let i = 1; i <= leftBays; i++) {
    const z = backZ + i * leftStep
    addPilaster(leftX + 0.035, z, Math.PI * 0.5)
    const wain = new THREE.Mesh(new RoundedBoxGeometry(0.024, 0.5, leftStep - 0.32, 2, 0.008), trimMat)
    wain.position.set(leftX + 0.016, 0.51, z - leftStep * 0.5)
    staticShell.add(wain)
    if (i < leftBays) addWallSconce(leftX + 0.08, 2.08, z, Math.PI * 0.5)
  }

  // Gilded relief frames (textured canvas paintings stay live; frames & crests bake into staticShell)
  const addGildedArt = (tex: THREE.CanvasTexture, x: number, y: number, z: number, w: number, h: number, rotY = 0) => {
    const ag = new THREE.Group()
    ag.position.set(x, y, z)
    ag.rotation.y = rotY
    const outer = new THREE.Mesh(new RoundedBoxGeometry(w + 0.09, h + 0.09, 0.032, 2, 0.01), goldMat)
    const inner = new THREE.Mesh(new RoundedBoxGeometry(w + 0.035, h + 0.035, 0.036, 2, 0.008), trimMat)
    const crest = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), goldMat)
    crest.scale.set(1.5, 0.8, 0.45)
    crest.position.set(0, h * 0.5 + 0.05, 0.01)
    ag.add(outer, inner, crest)
    staticShell.add(ag)

    const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62 }))
    pic.position.set(x + Math.sin(rotY) * 0.02, y, z + Math.cos(rotY) * 0.02)
    pic.rotation.y = rotY
    root.add(pic)
  }
  addGildedArt(bearTex, -1.48, 1.84, backZ + 0.022, 0.48, 0.5, 0)
  addGildedArt(quoteTex, leftX + 0.022, 1.84, 0.42, 0.48, 0.58, Math.PI * 0.5)

  // Gilded pendulum wall clock
  const clockStatic = new THREE.Group()
  clockStatic.position.set(-0.08, 2.16, backZ + 0.03)
  const clockRim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.026, 10, 24), goldMat)
  clockStatic.add(clockRim)
  staticShell.add(clockStatic)

  const clockGroup = new THREE.Group()
  clockGroup.position.set(-0.08, 2.16, backZ + 0.03)
  const clockFace = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.024, 22),
    new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.45 }),
  )
  clockFace.rotation.x = Math.PI * 0.5
  const pendulumPivot = new THREE.Group()
  const pendRod = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.2, 6), goldMat)
  pendRod.position.y = -0.25
  const pendBob = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), goldMat)
  pendBob.scale.set(1, 1, 0.45)
  pendBob.position.y = -0.35
  pendulumPivot.add(pendRod, pendBob)
  clockGroup.add(clockFace, pendulumPivot)
  root.add(clockGroup)

  // Garden Crest Rug under the parlor living zone (kept clear of center-front pet space)
  const rug = new THREE.Mesh(
    new RoundedBoxGeometry(1.62, 0.006, 1.18, 2, 0.003),
    new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.9 }),
  )
  rug.position.set(-0.14, 0.004, -0.5)
  rug.receiveShadow = true
  root.add(rug)

  // Handcrafted cottage furniture scaled proportionately to the 4.6 x 3.2 room
  const geo = buildSharedGeo()
  const halos: THREE.Object3D[] = []

  const placeProp = (obj: THREE.Object3D, x: number, z: number, scale: number, rotY = 0, targetGroup: THREE.Group = staticShell) => {
    obj.position.set(x, 0, z)
    obj.scale.setScalar(scale)
    obj.rotation.y = rotY
    targetGroup.add(obj)
  }

  placeProp(buildSofa(geo, goldMat, creamMat), -0.34, -1.32, 0.7)
  placeProp(buildTeaTable(geo, goldMat, creamMat), -0.34, -0.48, 0.66)
  placeProp(buildPleatedLamp(geo, goldMat, creamMat), -1.94, -1.36, 0.76)
  placeProp(buildPlanterRack(goldMat), 1.56, -1.42, 0.72)
  placeProp(buildIvyCabinet(geo, goldMat, creamMat), -1.94, -0.58, 0.7, Math.PI * 0.5)
  placeProp(buildDaisyPlanter(geo, goldMat, creamMat), -1.92, 0.94, 0.72)
  placeProp(buildChair(geo, stripeTex, goldMat, creamMat), 1.38, -0.36, 0.7, -0.68, root)
  placeProp(buildCrystalPedestal(goldMat, creamMat, halos), 1.94, -0.94, 0.68, 0, staticShell)
  for (const halo of halos) root.attach(halo)

  root.userData.cottageHalos = halos
  root.userData.cottagePendulum = pendulumPivot
  root.userData.cottageStaticShell = staticShell
  return root
}
