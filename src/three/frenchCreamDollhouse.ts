import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mountSimReadyProp } from './simreadyProps'

function makeTex(
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D, width: number, height: number) => void,
  repeat: [number, number] = [1, 1],
): THREE.CanvasTexture {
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

function oakPlankTexture() {
  return makeTex(512, 512, (g, w, h) => {
    const shades = ['#e8d4b8', '#e3ccb0', '#ecd9bf', '#dec6a8']
    const rows = 8
    const rh = h / rows
    for (let r = 0; r < rows; r++) {
      const y = r * rh
      let x = -((r % 2) * 86)
      let col = 0
      while (x < w) {
        const pw = 170
        g.fillStyle = shades[(r * 3 + col) % shades.length]
        g.fillRect(Math.max(0, x), y, Math.min(pw, w - Math.max(0, x)), rh)
        g.strokeStyle = 'rgba(166, 130, 92, 0.16)'
        g.lineWidth = 1.1
        for (let k = 0; k < 4; k++) {
          g.beginPath()
          g.moveTo(Math.max(0, x), y + 10 + k * 14)
          g.bezierCurveTo(x + 55, y + 6 + k * 14, x + 115, y + 15 + k * 14, x + pw, y + 10 + k * 14)
          g.stroke()
        }
        g.fillStyle = 'rgba(176, 144, 108, 0.34)'
        g.fillRect(x, y, 1.5, rh)
        x += pw
        col++
      }
      g.fillStyle = 'rgba(172, 138, 102, 0.36)'
      g.fillRect(0, y, w, 1.5)
    }
  }, [2.2, 2.0])
}

function roseRugTexture() {
  return makeTex(512, 512, (g, s) => {
    const cx = s / 2
    const cy = s / 2
    g.fillStyle = '#f5ede0'
    g.fillRect(0, 0, s, s)
    const rings: Array<[number, number, string]> = [
      [232, 18, '#e8ddd0'],
      [210, 14, '#d9ada5'],
      [194, 4, '#f7efe3'],
      [182, 5, '#e2c1b9'],
      [166, 10, '#efe5d6'],
      [142, 8, '#f5ede0'],
      [118, 7, '#eae0cf'],
      [92, 6, '#f4ecdf'],
      [66, 6, '#e9dfd0'],
      [40, 5, '#f2eadc'],
    ]
    for (const [r, lw, color] of rings) {
      g.beginPath()
      g.arc(cx, cy, r, 0, Math.PI * 2)
      g.lineWidth = lw
      g.strokeStyle = color
      g.stroke()
    }
    g.strokeStyle = 'rgba(182, 152, 132, 0.22)'
    g.lineWidth = 1.6
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2
      g.beginPath()
      g.moveTo(cx + Math.cos(a) * 20, cy + Math.sin(a) * 20)
      g.lineTo(cx + Math.cos(a) * 242, cy + Math.sin(a) * 242)
      g.stroke()
    }
  })
}

function botanicalPrintTexture(variant: number) {
  return makeTex(256, 320, (g, w, h) => {
    g.fillStyle = '#f8f2e7'
    g.fillRect(0, 0, w, h)
    g.strokeStyle = '#dfd3c0'
    g.lineWidth = 8
    g.strokeRect(12, 12, w - 24, h - 24)
    g.strokeStyle = '#7e9472'
    g.lineWidth = 4
    g.beginPath()
    g.moveTo(w * 0.5, h * 0.82)
    g.quadraticCurveTo(w * (0.45 + variant * 0.04), h * 0.52, w * 0.52, h * 0.24)
    g.stroke()
    const petalColor = variant === 0 ? '#dca29a' : variant === 1 ? '#e2c48c' : '#c9a6b4'
    for (let i = 0; i < 6; i++) {
      const t = 0.28 + i * 0.09
      const side = i % 2 === 0 ? -1 : 1
      g.fillStyle = i < 2 ? petalColor : '#8ba17e'
      g.beginPath()
      g.ellipse(w * 0.5 + side * (22 + (i % 2) * 8), h * t, 18, 9, side * 0.55, 0, Math.PI * 2)
      g.fill()
    }
    g.fillStyle = petalColor
    g.beginPath()
    g.arc(w * 0.52, h * 0.24, 16, 0, Math.PI * 2)
    g.fill()
  })
}

function windowGardenTexture() {
  return makeTex(256, 384, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, '#cfe5ec')
    sky.addColorStop(0.55, '#eef3e6')
    sky.addColorStop(1, '#dce8cf')
    g.fillStyle = sky
    g.fillRect(0, 0, w, h)
    g.fillStyle = 'rgba(255, 248, 224, 0.85)'
    g.beginPath()
    g.arc(w * 0.72, h * 0.22, 34, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#b4c9a0'
    g.beginPath()
    g.arc(w * 0.25, h * 0.78, 72, 0, Math.PI * 2)
    g.arc(w * 0.78, h * 0.82, 82, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#97b285'
    g.beginPath()
    g.arc(w * 0.48, h * 0.88, 66, 0, Math.PI * 2)
    g.fill()
  })
}

function clockFaceTexture() {
  return makeTex(256, 256, (g, s) => {
    const c = s / 2
    g.fillStyle = '#fbf6ec'
    g.fillRect(0, 0, s, s)
    g.strokeStyle = '#6f5c4a'
    g.lineWidth = 4
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      g.beginPath()
      g.moveTo(c + Math.cos(a) * 86, c + Math.sin(a) * 86)
      g.lineTo(c + Math.cos(a) * 102, c + Math.sin(a) * 102)
      g.stroke()
    }
    g.lineCap = 'round'
    g.lineWidth = 7
    g.beginPath(); g.moveTo(c, c); g.lineTo(c + 42, c - 36); g.stroke()
    g.lineWidth = 5
    g.beginPath(); g.moveTo(c, c); g.lineTo(c - 18, c - 68); g.stroke()
  })
}

/**
 * True 3D isometric French Cream miniature dollhouse cutaway inspired by Porchlit Cottage.
 * Uses RoundedBoxGeometry, gold-trimmed cream wainscoting, pale oak floorboards,
 * an arched sunlit window with floor sunbeams, bouclé armchair, gramophone,
 * glowing brass floor lamp, French sideboard, and a wide-open central dusty-rose rug
 * so Momo and draggable user furnishings live seamlessly in one unified 3D space.
 */
export function buildFrenchCreamDollhouse(backZ = -1.85, leftX = -2.3): THREE.Group {
  const root = new THREE.Group()
  root.name = 'FrenchCreamDollhouse'

  const W = 4.6
  const D = 3.7
  const H = 2.65
  const T = 0.16
  const floorCenterZ = backZ + D / 2

  const std = (color: string, roughness = 0.86, metalness = 0.0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness })

  const creamWallMat = std('#f4ece0', 0.92)
  const wallOuterMat = std('#ddd0c0', 0.9)
  const moldingMat = std('#fbf7f0', 0.84)
  const goldMat = std('#cfb077', 0.36, 0.58)
  const oakMat = std('#c9a882', 0.82)
  const oakDarkMat = std('#9f7c58', 0.82)
  const boucleMat = std('#f5efe6', 0.96)
  const roseMat = std('#d8a79f', 0.92)
  const roseLightMat = std('#ecd0c9', 0.9)
  const ceramicMat = std('#faf5ec', 0.42, 0.05)

  const add = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: [number, number, number],
    rot: [number, number, number] = [0, 0, 0],
    cast = true,
    receive = true,
    parent: THREE.Object3D = root,
  ) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(...pos)
    m.rotation.set(...rot)
    m.castShadow = cast
    m.receiveShadow = receive
    parent.add(m)
    return m
  }

  // ——— 1. Beveled floating dollhouse base plinth + honey-oak floorboards ———
  add(
    new RoundedBoxGeometry(W + T + 0.14, 0.18, D + T + 0.14, 3, 0.03),
    wallOuterMat,
    [-T * 0.5, -0.095, floorCenterZ - T * 0.5],
    [0, 0, 0],
    false,
    true,
  )
  const floor = add(
    new THREE.PlaneGeometry(W, D),
    new THREE.MeshStandardMaterial({ map: oakPlankTexture(), roughness: 0.84 }),
    [0, 0.001, floorCenterZ],
    [-Math.PI / 2, 0, 0],
    false,
    true,
  )
  floor.name = 'dollhouse-floor'

  // ——— 2. Cutaway back wall & left wall with thick miniature edges ———
  add(new RoundedBoxGeometry(W + T, H, T, 2, 0.02), wallOuterMat, [-T * 0.5, H / 2, backZ - T * 0.5], [0, 0, 0], false, true)
  add(new THREE.PlaneGeometry(W, H), creamWallMat, [0, H / 2, backZ + 0.006], [0, 0, 0], false, true)

  add(new RoundedBoxGeometry(T, H, D, 2, 0.02), wallOuterMat, [leftX - T * 0.5, H / 2, floorCenterZ], [0, 0, 0], false, true)
  add(new THREE.PlaneGeometry(D, H), creamWallMat, [leftX + 0.006, H / 2, floorCenterZ], [0, Math.PI / 2, 0], false, true)

  // Baseboards & crown moldings
  add(new THREE.BoxGeometry(W, 0.13, 0.03), moldingMat, [0, 0.065, backZ + 0.015], [0, 0, 0], false, true)
  add(new THREE.BoxGeometry(0.03, 0.13, D), moldingMat, [leftX + 0.015, 0.065, floorCenterZ], [0, 0, 0], false, true)
  add(new THREE.BoxGeometry(W + 0.04, 0.09, 0.055), moldingMat, [0, H - 0.045, backZ + 0.024], [0, 0, 0], false, true)
  add(new THREE.BoxGeometry(0.055, 0.09, D + 0.04), moldingMat, [leftX + 0.024, H - 0.045, floorCenterZ], [0, 0, 0], false, true)

  // French wainscoting chair rail & recessed gold-trimmed molding panels
  const railY = 0.88
  add(new THREE.BoxGeometry(W, 0.04, 0.032), moldingMat, [0, railY, backZ + 0.016], [0, 0, 0], false, true)
  add(new THREE.BoxGeometry(0.032, 0.04, D), moldingMat, [leftX + 0.016, railY, floorCenterZ], [0, 0, 0], false, true)

  const addWallFrame = (x: number, y: number, z: number, fw: number, fh: number, rotY = 0) => {
    const frame = new THREE.Group()
    frame.position.set(x, y, z)
    frame.rotation.y = rotY
    const bar = 0.024
    const depth = 0.016
    add(new THREE.BoxGeometry(fw, bar, depth), moldingMat, [0, fh / 2, 0], [0, 0, 0], false, true, frame)
    add(new THREE.BoxGeometry(fw, bar, depth), moldingMat, [0, -fh / 2, 0], [0, 0, 0], false, true, frame)
    add(new THREE.BoxGeometry(bar, fh, depth), moldingMat, [-fw / 2, 0, 0], [0, 0, 0], false, true, frame)
    add(new THREE.BoxGeometry(bar, fh, depth), moldingMat, [fw / 2, 0, 0], [0, 0, 0], false, true, frame)
    // Delicate inner hairline gold trim
    add(new THREE.BoxGeometry(fw - 0.05, 0.008, 0.018), goldMat, [0, fh / 2 - 0.024, 0.002], [0, 0, 0], false, false, frame)
    add(new THREE.BoxGeometry(fw - 0.05, 0.008, 0.018), goldMat, [0, -fh / 2 + 0.024, 0.002], [0, 0, 0], false, false, frame)
    root.add(frame)
  }

  // Left-wall French molding frames (upper & lower)
  for (const lz of [backZ + 0.72, backZ + 1.85, backZ + 2.98]) {
    addWallFrame(leftX + 0.012, 0.49, lz, 0.9, 0.56, Math.PI / 2)
    addWallFrame(leftX + 0.012, 1.72, lz, 0.9, 1.24, Math.PI / 2)
  }
  // Back-wall molding frames (left & right of window)
  addWallFrame(-1.62, 0.49, backZ + 0.012, 0.92, 0.56, 0)
  addWallFrame(-1.62, 1.72, backZ + 0.012, 0.92, 1.24, 0)
  addWallFrame(1.48, 0.49, backZ + 0.012, 1.15, 0.56, 0)

  // ——— 3. Arched Sunlit Window on Back Wall + Diagonal Sunlight Floor Panes ———
  const winX = -0.18
  const winY = 1.48
  const winGroup = new THREE.Group()
  winGroup.position.set(winX, winY, backZ + 0.025)
  root.add(winGroup)

  const skyMat = new THREE.MeshBasicMaterial({ map: windowGardenTexture() })
  skyMat.userData.windowSky = true
  add(new THREE.PlaneGeometry(0.92, 1.22), skyMat, [0, -0.06, 0.004], [0, 0, 0], false, false, winGroup)
  add(new THREE.CircleGeometry(0.46, 32, 0, Math.PI), skyMat, [0, 0.55, 0.004], [0, 0, 0], false, false, winGroup)
  // Window casing & muntin bars
  add(new THREE.BoxGeometry(0.06, 1.28, 0.06), moldingMat, [-0.47, -0.06, 0.015], [0, 0, 0], false, true, winGroup)
  add(new THREE.BoxGeometry(0.06, 1.28, 0.06), moldingMat, [0.47, -0.06, 0.015], [0, 0, 0], false, true, winGroup)
  add(new THREE.BoxGeometry(1.06, 0.07, 0.14), moldingMat, [0, -0.71, 0.045], [0, 0, 0], true, true, winGroup)
  add(new THREE.TorusGeometry(0.47, 0.036, 10, 32, Math.PI), moldingMat, [0, 0.55, 0.018], [0, 0, 0], false, true, winGroup)
  // Delicate sash mullions
  add(new THREE.BoxGeometry(0.026, 1.66, 0.04), moldingMat, [0, 0.14, 0.018], [0, 0, 0], false, false, winGroup)
  for (const my of [-0.36, 0.06, 0.48]) {
    add(new THREE.BoxGeometry(0.92, 0.024, 0.04), moldingMat, [0, my, 0.018], [0, 0, 0], false, false, winGroup)
  }
  // Brass curtain rod + sheer pleated curtains
  add(new THREE.CylinderGeometry(0.013, 0.013, 1.48, 12), goldMat, [0, 1.06, 0.08], [0, 0, Math.PI / 2], false, false, winGroup)
  for (const sx of [-1, 1]) {
    add(new THREE.SphereGeometry(0.028, 12, 10), goldMat, [sx * 0.76, 1.06, 0.08], [0, 0, 0], false, false, winGroup)
    for (let i = 0; i < 4; i++) {
      add(
        new THREE.CylinderGeometry(0.028, 0.042, 1.72, 10),
        std(i % 2 === 0 ? '#f6efe4' : '#eee3d4', 0.94),
        [sx * (0.48 + i * 0.044), 0.18, 0.075 + (i % 2) * 0.012],
        [0, 0, sx * 0.03],
        true,
        true,
        winGroup,
      )
    }
    add(new THREE.BoxGeometry(0.18, 0.03, 0.09), goldMat, [sx * 0.56, -0.18, 0.09], [0, 0, 0], false, false, winGroup)
  }

  // Soft golden diagonal window-pane sunlight patches projected on the oak floor
  const sunPatchMat = new THREE.MeshBasicMaterial({
    color: '#fff4d4',
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  })
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 2; col++) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.48), sunPatchMat)
      pane.rotation.x = -Math.PI / 2
      pane.rotation.z = 0.22
      pane.position.set(winX - 0.14 + col * 0.52 - row * 0.16, 0.006, backZ + 0.95 + row * 0.56)
      pane.userData.sunPatch = true
      pane.userData.sunPatchMat = sunPatchMat
      root.add(pane)
    }
  }

  // Group floor pieces around local pivots so children and lights follow a drag.
  function piece(id: string, x: number, z: number, start: number, perch?: { y: number; localX?: number; localZ?: number; label: string }) {
    const parts = root.children.slice(start)
    const pivot = new THREE.Group()
    pivot.position.set(x, 0, z)
    pivot.userData.decorId = id
    if (perch) {
      pivot.userData.perchSurface = {
        id,
        label: perch.label,
        y: perch.y,
        localX: perch.localX ?? 0,
        localZ: perch.localZ ?? 0,
      }
    }
    for (const part of parts) {
      part.position.sub(pivot.position)
      pivot.add(part)
    }
    root.add(pivot)
  }
  let start = root.children.length
  // ——— 4. Round Cream & Dusty-Rose Braided Rug (Centered for Momo) ———
  const rug = add(
    new THREE.CylinderGeometry(1.18, 1.19, 0.018, 64),
    new THREE.MeshStandardMaterial({ map: roseRugTexture(), roughness: 0.95 }),
    [0.02, 0.009, floorCenterZ + 0.2],
    [0, 0, 0],
    false,
    true,
  )
  rug.name = 'dollhouse-center-rug'

  piece('cream-rose', 0.02, 0.2, start)
  start = root.children.length
  // ——— 5. Left Wall Corner: Bouclé Armchair, Side Table, Gramophone, Brass Floor Lamp, Plant ———
  // Bouclé Cream Armchair
  const chair = new THREE.Group()
  chair.position.set(leftX + 0.62, 0, floorCenterZ + 0.25)
  chair.rotation.y = 0.68
  root.add(chair)
  for (const [lx, lz] of [[-0.24, -0.22], [0.24, -0.22], [-0.24, 0.22], [0.24, 0.22]]) {
    add(new THREE.CylinderGeometry(0.028, 0.018, 0.2, 10), oakMat, [lx, 0.1, lz], [0, 0, 0], true, true, chair)
  }
  add(new RoundedBoxGeometry(0.68, 0.19, 0.64, 4, 0.07), boucleMat, [0, 0.27, 0], [0, 0, 0], true, true, chair)
  add(new RoundedBoxGeometry(0.66, 0.54, 0.16, 4, 0.07), boucleMat, [0, 0.56, -0.25], [-0.08, 0, 0], true, true, chair)
  for (const sx of [-1, 1]) {
    add(new RoundedBoxGeometry(0.15, 0.34, 0.56, 4, 0.065), boucleMat, [sx * 0.3, 0.44, -0.02], [0, 0, 0], true, true, chair)
  }
  // Dusty-rose throw pillow
  add(new RoundedBoxGeometry(0.28, 0.24, 0.11, 4, 0.045), roseMat, [-0.04, 0.48, -0.11], [-0.18, 0.15, -0.08], true, true, chair)

  piece('cream-chair', chair.position.x, chair.position.z, start, { y: 0.365, localX: 0.04, localZ: 0.08, label: 'Armchair' })
  start = root.children.length
  // Round Oak Side Table + Vintage Blush Gramophone
  const tableX = leftX + 0.58
  const tableZ = backZ + 1.05
  add(new THREE.CylinderGeometry(0.26, 0.26, 0.036, 28), oakMat, [tableX, 0.52, tableZ])
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4
    add(new THREE.CylinderGeometry(0.018, 0.014, 0.52, 8), oakMat, [tableX + Math.cos(a) * 0.16, 0.26, tableZ + Math.sin(a) * 0.16])
  }
  const gram = new THREE.Group()
  gram.position.set(tableX, 0.54, tableZ)
  gram.rotation.y = 0.72
  root.add(gram)
  add(new RoundedBoxGeometry(0.24, 0.11, 0.24, 2, 0.018), oakDarkMat, [0, 0.055, 0], [0, 0, 0], true, true, gram)
  add(new THREE.CylinderGeometry(0.095, 0.095, 0.012, 24), std('#3b3330', 0.4), [0, 0.116, 0], [0, 0, 0], false, true, gram)
  add(new THREE.CylinderGeometry(0.012, 0.016, 0.16, 10), goldMat, [-0.06, 0.18, -0.05], [0.22, 0, -0.18], true, true, gram)
  add(new THREE.ConeGeometry(0.13, 0.22, 22, 1, true), roseMat, [0.02, 0.28, 0.03], [1.05, 0, -0.35], true, true, gram)

  piece('cream-music', tableX, tableZ, start)
  start = root.children.length
  // Slender Brushed-Brass Floor Lamp + Real Warm PointLight
  const lampX = leftX + 0.44
  const lampZ = backZ + 0.44
  add(new THREE.CylinderGeometry(0.14, 0.16, 0.032, 24), goldMat, [lampX, 0.016, lampZ])
  add(new THREE.CylinderGeometry(0.015, 0.018, 1.38, 12), goldMat, [lampX, 0.7, lampZ])
  const shadeMat = new THREE.MeshStandardMaterial({
    color: '#f5ded6',
    emissive: '#ffcf8f',
    emissiveIntensity: 0.42,
    roughness: 0.85,
    side: THREE.DoubleSide,
  })
  add(new THREE.CylinderGeometry(0.13, 0.23, 0.28, 28, 1, true), shadeMat, [lampX, 1.44, lampZ], [0,0,0], false, true)
  const lampLight = new THREE.PointLight(0xffdca4, 1.35, 4.2, 1.5)
  lampLight.position.set(lampX + 0.08, 1.35, lampZ + 0.08)
  lampLight.userData.shade = shadeMat
  // Shadow casting stays on the 2048px directional keyLight; disabling the 256px omnidirectional cubemap
  // eliminates PointLight shadow-acne flicker during sleep/dusk dimming and cuts 6 shadow passes/frame.
  lampLight.castShadow = false
  root.add(lampLight)

  piece('cream-light', lampX, lampZ, start)
  start = root.children.length
  // Potted Blossom Plant on left foreground
  const plantX = leftX + 0.42
  const plantZ = floorCenterZ + 1.2
  add(new THREE.CylinderGeometry(0.16, 0.12, 0.24, 22), ceramicMat, [plantX, 0.12, plantZ])
  add(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 18), std('#6b5340', 0.96), [plantX, 0.235, plantZ], [0, 0, 0], false, true)
  for (const [dx, dz, rotZ, h] of [[-0.03, 0.02, 0.18, 0.56], [0.03, -0.02, -0.2, 0.64], [0, 0.01, 0.04, 0.72]]) {
    add(new THREE.CylinderGeometry(0.01, 0.016, h, 8), oakDarkMat, [plantX + dx, 0.24 + h * 0.45, plantZ + dz], [0, 0, rotZ])
  }
  const bloomSpots: Array<[number, number, number, string]> = [
    [-0.12, 0.72, 0.05, '#ebbcc0'], [0.12, 0.78, -0.04, '#f2d0d2'], [0.0, 0.92, 0.02, '#ebbcc0'],
    [-0.06, 0.84, -0.08, '#90a67c'], [0.09, 0.64, 0.08, '#8ea47a'], [-0.14, 0.62, -0.02, '#99ae84'],
  ]
  for (const [bx, by, bz, c] of bloomSpots) {
    add(new THREE.SphereGeometry(0.068, 12, 10), std(c, 0.9), [plantX + bx, by, plantZ + bz])
  }

  piece('cream-buds', plantX, plantZ, start)
  start = root.children.length
  // ——— 6. Back-Right Wall: French Cream Sideboard, Teacups, Clock & Botanical Frames ———
  const sbX = 1.44
  const sbZ = backZ + 0.34
  const sideboard = new THREE.Group()
  sideboard.position.set(sbX, 0, sbZ)
  root.add(sideboard)
  // Legs
  for (const [lx, lz] of [[-0.58, -0.2], [0.58, -0.2], [-0.58, 0.2], [0.58, 0.2]]) {
    add(new THREE.CylinderGeometry(0.024, 0.016, 0.14, 10), moldingMat, [lx, 0.07, lz], [0, 0, 0], true, true, sideboard)
  }
  add(new RoundedBoxGeometry(1.34, 0.62, 0.5, 3, 0.025), moldingMat, [0, 0.44, 0], [0, 0, 0], true, true, sideboard)
  add(new RoundedBoxGeometry(1.42, 0.048, 0.55, 3, 0.018), std('#f3eadc', 0.8), [0, 0.765, 0], [0, 0, 0], true, true, sideboard)
  // 3 Drawer fronts + 3 Door panels + brushed-brass knobs
  for (const dx of [-0.41, 0, 0.41]) {
    add(new RoundedBoxGeometry(0.36, 0.13, 0.02, 2, 0.008), creamWallMat, [dx, 0.64, 0.252], [0, 0, 0], false, true, sideboard)
    add(new THREE.SphereGeometry(0.016, 10, 8), goldMat, [dx, 0.64, 0.27], [0, 0, 0], false, false, sideboard)
    add(new RoundedBoxGeometry(0.36, 0.36, 0.02, 2, 0.008), creamWallMat, [dx, 0.35, 0.252], [0, 0, 0], false, true, sideboard)
    add(new THREE.SphereGeometry(0.016, 10, 8), goldMat, [dx + (dx < 0 ? 0.12 : -0.12), 0.37, 0.27], [0, 0, 0], false, false, sideboard)
  }
  // Teapot, teacups & ceramic vase tucked cleanly onto the right half so Momo can jump onto the left tabletop!
  // Placeholder silhouettes are swapped seamlessly with open-source NVIDIA SimReady CC-BY-4.0 USDZ props once loaded.
  const teapotBody = add(new THREE.SphereGeometry(0.072, 16, 12), ceramicMat, [0.22, 0.855, -0.04], [0, 0, 0], true, true, sideboard)
  const teapotLid = add(new THREE.SphereGeometry(0.019, 10, 8), goldMat, [0.22, 0.932, -0.04], [0, 0, 0], false, false, sideboard)
  for (const tx of [0.06, 0.36]) {
    add(new THREE.CylinderGeometry(0.052, 0.038, 0.014, 16), roseLightMat, [tx, 0.795, 0.10], [0, 0, 0], false, true, sideboard)
    add(new THREE.CylinderGeometry(0.034, 0.026, 0.046, 16), ceramicMat, [tx, 0.822, 0.10], [0, 0, 0], true, true, sideboard)
  }
  const vaseBody = add(new THREE.CylinderGeometry(0.042, 0.055, 0.16, 16), roseLightMat, [0.52, 0.87, -0.06], [0, 0, 0], true, true, sideboard)
  const vaseBlooms = [[0.49, 1.0, -0.05], [0.55, 1.03, -0.07], [0.52, 0.98, -0.01]].map(([bx, by, bz]) =>
    add(new THREE.SphereGeometry(0.038, 10, 8), std('#e6cdb2', 0.9), [bx, by, bz], [0, 0, 0], false, false, sideboard),
  )
  void mountSimReadyProp(sideboard, 'ceramic_teapot', {
    pos: [0.22, 0.789, -0.04],
    height: 0.20,
    rotY: -0.45,
    replaceObjects: [teapotBody, teapotLid],
  })
  void mountSimReadyProp(sideboard, 'ceramic_vase', {
    pos: [0.52, 0.789, -0.06],
    height: 0.25,
    rotY: 0.3,
    replaceObjects: [vaseBody, ...vaseBlooms],
  })

  piece('cream-cabinet', sbX, sbZ, start, { y: 0.789, localX: -0.34, localZ: 0.02, label: 'Tea Sideboard' })
  start = root.children.length
  // ——— 6b. Low French Oak Round Coffee Table (front-right, inviting perch for Momo to hop onto!) ———
  const coffeeX = 1.22
  const coffeeZ = 0.48
  const coffee = new THREE.Group()
  coffee.position.set(coffeeX, 0, coffeeZ)
  root.add(coffee)
  // Smooth beveled round oak tabletop (top at y = 0.42)
  add(new THREE.CylinderGeometry(0.42, 0.41, 0.042, 36), oakMat, [0, 0.399, 0], [0, 0, 0], true, true, coffee)
  add(new THREE.TorusGeometry(0.415, 0.012, 10, 36), moldingMat, [0, 0.405, 0], [Math.PI / 2, 0, 0], false, true, coffee)
  // Lower oak stretcher ring & 4 tapered French legs
  add(new THREE.CylinderGeometry(0.24, 0.24, 0.018, 28), std('#d4b896', 0.84), [0, 0.14, 0], [0, 0, 0], true, true, coffee)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    add(
      new THREE.CylinderGeometry(0.024, 0.015, 0.39, 10),
      oakDarkMat,
      [Math.cos(a) * 0.26, 0.195, Math.sin(a) * 0.26],
      [0, 0, 0],
      true,
      true,
      coffee,
    )
  }
  // Tiny linen coaster & saucer tucked near the back-right edge so center is wide open for Momo
  const cupCoaster = add(new THREE.CylinderGeometry(0.075, 0.075, 0.008, 20), roseLightMat, [0.22, 0.424, -0.14], [0, 0, 0], false, true, coffee)
  const cupMesh = add(new THREE.CylinderGeometry(0.036, 0.028, 0.048, 16), ceramicMat, [0.22, 0.452, -0.14], [0, 0, 0], true, true, coffee)
  void mountSimReadyProp(coffee, 'potted_succulent', {
    pos: [0.24, 0.422, -0.15],
    height: 0.18,
    rotY: 0.4,
    replaceObjects: [cupCoaster, cupMesh],
  })

  piece('cream-table', coffeeX, coffeeZ, start, { y: 0.422, localX: -0.05, localZ: 0.04, label: 'Oak Coffee Table' })
  // Vintage Wall Clock (left of arched window)
  const clockX = -1.25
  const clockY = 1.98
  add(new THREE.CylinderGeometry(0.21, 0.21, 0.04, 28), goldMat, [clockX, clockY, backZ + 0.025], [Math.PI / 2, 0, 0], true, true)
  add(new THREE.CircleGeometry(0.185, 28), new THREE.MeshStandardMaterial({ map: clockFaceTexture(), roughness: 0.9 }), [clockX, clockY, backZ + 0.05], [0, 0, 0], false, true)

  // 3 Framed Botanical Art Prints (above sideboard)
  const prints: Array<[number, number, number, number, number]> = [
    [1.18, 1.66, 0.44, 0.56, 0],
    [1.64, 1.78, 0.30, 0.36, 1],
    [1.64, 1.36, 0.30, 0.34, 2],
  ]
  for (const [px, py, pw, ph, variant] of prints) {
    add(new RoundedBoxGeometry(pw + 0.05, ph + 0.05, 0.03, 2, 0.008), oakMat, [px, py, backZ + 0.02], [0, 0, 0], true, true)
    add(new THREE.PlaneGeometry(pw, ph), new THREE.MeshStandardMaterial({ map: botanicalPrintTexture(variant), roughness: 0.92 }), [px, py, backZ + 0.04], [0, 0, 0], false, true)
  }

  return root
}
