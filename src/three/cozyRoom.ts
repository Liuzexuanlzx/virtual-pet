import * as THREE from 'three'
import { mergeStaticChildren } from './mergeStaticChildren'

/** Fixed architectural details and cozy diorama accents, separate from user-movable furniture. */
export function buildCozyRoom(backZ: number, leftX: number): THREE.Group {
  const root = new THREE.Group()
  const mat = (color: string, roughness = 0.88, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness })

  const cream = mat('#fff4dc', 0.9)
  const warmWhite = mat('#fbf7ee', 0.88)
  const wood = mat('#b9895d', 0.82)
  const woodDark = mat('#946841', 0.84)
  const woodLight = mat('#d6b084', 0.84)
  const sage = mat('#b2c49e', 0.92)
  const sageDeep = mat('#99ae84', 0.92)
  const leaf = mat('#729460', 0.86)
  const leafBright = mat('#8dad75', 0.86)
  const terra = mat('#d48c70', 0.88)
  const pink = mat('#dfa898', 0.9)
  const peach = mat('#f2c7ae', 0.92)
  const gold = mat('#dfba72', 0.45, 0.35)
  const linen = mat('#f7eedc', 0.94)
  const wicker = mat('#c89f6d', 0.92)
  const soil = mat('#6b4f3a', 0.96)
  const mirrorGlass = new THREE.MeshStandardMaterial({
    color: '#dcebf0',
    roughness: 0.18,
    metalness: 0.25,
    emissive: '#e8f3f6',
    emissiveIntensity: 0.12,
  })
  const fairyBulbMat = new THREE.MeshStandardMaterial({
    color: '#fff6d6',
    emissive: '#ffd98a',
    emissiveIntensity: 0.9,
    roughness: 0.3,
  })
  const lampShadeMat = new THREE.MeshStandardMaterial({
    color: '#fff1d6',
    emissive: '#ffcf86',
    emissiveIntensity: 0.35,
    roughness: 0.85,
  })

  const add = (
    geo: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    castShadow = true,
  ) => {
    const mesh = new THREE.Mesh(geo, material)
    mesh.position.set(x, y, z)
    mesh.castShadow = castShadow
    mesh.receiveShadow = true
    root.add(mesh)
    return mesh
  }
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, m: THREE.Material, cast = true) =>
    add(new THREE.BoxGeometry(w, h, d), m, x, y, z, cast)
  const cyl = (
    x: number,
    y: number,
    z: number,
    rt: number,
    rb: number,
    h: number,
    m: THREE.Material,
    seg = 18,
    cast = true,
  ) => add(new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z, cast)
  const ball = (x: number, y: number, z: number, r: number, m: THREE.Material, cast = true) =>
    add(new THREE.SphereGeometry(r, 14, 10), m, x, y, z, cast)

  const z = backZ + 0.03

  // --- 1. Architectural wainscoting, corner pilaster, crown molding & timber ceiling beams ---
  box(0, 0.38, z, 4.6, 0.74, 0.032, sage, false)
  box(leftX + 0.02, 0.38, -0.1, 0.032, 0.74, 3.2, sage, false)
  // Chair rail molding with subtle layered lip
  box(0, 0.76, z + 0.022, 4.6, 0.048, 0.056, cream)
  box(0, 0.725, z + 0.018, 4.6, 0.022, 0.04, woodLight, false)
  box(leftX + 0.042, 0.76, -0.1, 0.056, 0.048, 3.2, cream)
  box(leftX + 0.038, 0.725, -0.1, 0.04, 0.022, 3.2, woodLight, false)

  // Framed wainscoting vertical stiles + recessed accent bars
  for (let x = -2.1; x < 2.25; x += 0.44) {
    box(x, 0.4, z + 0.024, 0.026, 0.62, 0.022, cream, false)
    if (x < 1.95) {
      box(x + 0.22, 0.62, z + 0.022, 0.34, 0.018, 0.014, sageDeep, false)
      box(x + 0.22, 0.17, z + 0.022, 0.34, 0.018, 0.014, sageDeep, false)
    }
  }
  for (let p = -1.5; p < 1.45; p += 0.44) {
    box(leftX + 0.042, 0.4, p, 0.022, 0.62, 0.026, cream, false)
  }

  // Timber corner post & crown beam framing the cottage shell
  box(leftX + 0.055, 1.45, backZ + 0.055, 0.11, 2.9, 0.11, woodLight)
  box(0, 2.83, backZ + 0.06, 4.62, 0.13, 0.13, wood)
  box(leftX + 0.06, 2.83, -0.1, 0.13, 0.13, 3.22, wood)
  // Two overhead cottage ceiling rafters visible near the top edge
  for (const bx of [-0.95, 0.95]) {
    box(bx, 2.84, backZ + 0.62, 0.1, 0.11, 1.24, woodDark)
  }

  // Subtle cottage wallpaper diamond dots on upper wall
  const motif = mat('#e7d8ba', 0.95)
  for (let x = -2.02; x < 2.22; x += 0.38) {
    for (let y = 0.98; y < 2.68; y += 0.34) {
      const dot = ball(x, y, z + 0.005, 0.011, motif, false)
      dot.scale.set(1, 1, 0.25)
    }
  }

  // Soft warm afternoon sunlight patch cast on the floor below the window area
  const sunPatchMat = new THREE.MeshBasicMaterial({
    color: '#fff4cf',
    transparent: true,
    opacity: 0.17,
    depthWrite: false,
  })
  const sunPatch = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.85), sunPatchMat)
  sunPatch.rotation.x = -Math.PI / 2
  sunPatch.rotation.z = -0.18
  sunPatch.position.set(0.55, 0.004, -0.58)
  root.add(sunPatch)

  // --- Helper: Lush potted botanical plant with arched leaves ---
  const addBotanicalPot = (x: number, y: number, pz: number, scale = 1, potMat: THREE.Material = terra) => {
    cyl(x, y + 0.065 * scale, pz, 0.08 * scale, 0.056 * scale, 0.13 * scale, potMat, 20)
    // Rolled pot rim
    const rim = add(
      new THREE.TorusGeometry(0.078 * scale, 0.014 * scale, 8, 22),
      potMat,
      x,
      y + 0.125 * scale,
      pz,
    )
    rim.rotation.x = Math.PI / 2
    cyl(x, y + 0.122 * scale, pz, 0.07 * scale, 0.07 * scale, 0.016 * scale, soil, 16, false)
    // Multi-layered arched leaves
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2 + (i % 2) * 0.2
      const tier = i % 2
      const r = (0.058 + tier * 0.032) * scale
      const h = (0.19 + tier * 0.065) * scale
      const leafMesh = ball(
        x + Math.cos(angle) * r,
        y + h,
        pz + Math.sin(angle) * r,
        (0.052 - tier * 0.008) * scale,
        tier === 0 ? leaf : leafBright,
      )
      leafMesh.scale.set(0.68, 1.55, 0.34)
      leafMesh.rotation.y = -angle
      leafMesh.rotation.z = -0.48 - tier * 0.22
    }
  }

  // --- 2. Upgraded back-left reading sideboard with shaker doors, warm lamp, tea & basket ---
  const cabX = -1.62
  const cabZ = backZ + 0.28
  // Cabinet carcass & beveled top
  box(cabX, 0.37, cabZ, 0.92, 0.56, 0.42, cream)
  box(cabX, 0.67, cabZ, 1.02, 0.052, 0.48, wood)
  box(cabX, 0.642, cabZ, 0.96, 0.018, 0.44, woodDark, false)
  // Tapered wooden legs
  for (const lx of [cabX - 0.38, cabX + 0.38]) {
    for (const lz of [cabZ - 0.14, cabZ + 0.14]) {
      cyl(lx, 0.05, lz, 0.028, 0.018, 0.1, woodDark, 10)
    }
  }
  // Upper drawer front + two shaker cabinet doors with recessed trim & brass knobs
  box(cabX, 0.56, cabZ + 0.212, 0.82, 0.11, 0.016, warmWhite, false)
  for (const dx of [cabX - 0.14, cabX + 0.14]) ball(dx, 0.56, cabZ + 0.232, 0.016, gold)
  for (const side of [-1, 1]) {
    const doorX = cabX + side * 0.21
    box(doorX, 0.31, cabZ + 0.212, 0.38, 0.36, 0.016, warmWhite, false)
    box(doorX, 0.31, cabZ + 0.22, 0.29, 0.27, 0.008, cream, false)
    ball(cabX + side * 0.06, 0.33, cabZ + 0.236, 0.018, gold)
  }

  // Warm ceramic table lamp on the sideboard left
  const lampX = cabX - 0.31
  const lampZ = cabZ - 0.02
  cyl(lampX, 0.75, lampZ, 0.055, 0.075, 0.12, peach, 18)
  cyl(lampX, 0.83, lampZ, 0.012, 0.012, 0.07, gold, 10)
  cyl(lampX, 0.94, lampZ, 0.095, 0.135, 0.17, lampShadeMat, 22)
  ball(lampX, 0.89, lampZ, 0.036, fairyBulbMat, false)

  // Stacked pastel books + little ceramic teacup on sideboard center-right
  for (let i = 0; i < 3; i++) {
    const bk = box(cabX + 0.08, 0.715 + i * 0.042, cabZ + 0.02, 0.26, 0.038, 0.18, [sage, pink, gold][i])
    bk.rotation.y = (i - 1) * 0.08
  }
  cyl(cabX + 0.08, 0.826, cabZ + 0.02, 0.052, 0.044, 0.012, warmWhite, 16)
  cyl(cabX + 0.08, 0.858, cabZ + 0.02, 0.036, 0.028, 0.052, warmWhite, 16)
  const cupHandle = add(
    new THREE.TorusGeometry(0.018, 0.005, 6, 12),
    warmWhite,
    cabX + 0.118,
    0.858,
    cabZ + 0.02,
  )
  cupHandle.rotation.y = Math.PI / 2

  // Potted botanical plant on sideboard right
  addBotanicalPot(cabX + 0.35, 0.695, cabZ - 0.03, 0.92)

  // Woven wicker basket with folded peach blanket tucked by left wall
  const basketX = leftX + 0.28
  const basketZ = -0.78
  cyl(basketX, 0.14, basketZ, 0.18, 0.145, 0.28, wicker, 20)
  for (let ring = 0; ring < 3; ring++) {
    const weave = add(
      new THREE.TorusGeometry(0.155 + ring * 0.011, 0.012, 6, 22),
      woodLight,
      basketX,
      0.08 + ring * 0.085,
      basketZ,
    )
    weave.rotation.x = Math.PI / 2
  }
  const blanket = ball(basketX + 0.02, 0.29, basketZ - 0.01, 0.12, peach)
  blanket.scale.set(1.15, 0.65, 1.05)

  // Two framed cottage prints along the left wall
  for (const [pz, artMat] of [
    [-0.86, sage],
    [-0.36, peach],
  ] as const) {
    box(leftX + 0.035, 1.48, pz, 0.026, 0.44, 0.36, wood)
    box(leftX + 0.046, 1.48, pz, 0.012, 0.37, 0.29, warmWhite, false)
    box(leftX + 0.052, 1.48, pz, 0.008, 0.28, 0.21, artMat, false)
  }

  // --- 3. Upgraded floating shelf with curved brackets, books, detailed clock & trailing vine ---
  const shelfStart = root.children.length
  box(-0.73, 2.01, backZ + 0.16, 1.48, 0.062, 0.31, wood)
  box(-0.73, 1.98, backZ + 0.15, 1.42, 0.018, 0.26, woodDark, false)
  for (const bx of [-1.25, -0.2]) {
    box(bx, 1.92, backZ + 0.1, 0.032, 0.15, 0.13, gold)
    const brace = box(bx, 1.9, backZ + 0.14, 0.022, 0.13, 0.022, gold)
    brace.rotation.x = Math.PI / 4
  }
  const bookColors = [pink, sage, gold, cream, leaf, peach]
  for (let i = 0; i < 6; i++) {
    const h = 0.18 + (i % 3) * 0.042
    const w = 0.054 + (i % 2) * 0.012
    const bx = -1.32 + i * 0.076
    const book = box(bx, 2.042 + h / 2, backZ + 0.13, w, h, 0.18, bookColors[i])
    if (i === 5) book.rotation.z = -0.18
    box(bx, 2.09, backZ + 0.223, w * 0.72, 0.014, 0.005, warmWhite, false)
    box(bx, 2.13, backZ + 0.223, w * 0.72, 0.008, 0.005, gold, false)
  }
  // Brass-rimmed analog clock with 12 hour markers
  const clockX = -0.56
  const clockY = 2.195
  const clockFrame = cyl(clockX, clockY, backZ + 0.15, 0.145, 0.145, 0.048, wood, 28)
  clockFrame.rotation.x = Math.PI / 2
  const clockRim = add(new THREE.TorusGeometry(0.136, 0.014, 8, 28), gold, clockX, clockY, backZ + 0.175)
  clockRim.castShadow = false
  const face = cyl(clockX, clockY, backZ + 0.165, 0.122, 0.122, 0.036, warmWhite, 28, false)
  face.rotation.x = Math.PI / 2
  for (let h = 0; h < 12; h++) {
    const a = (h / 12) * Math.PI * 2
    ball(clockX + Math.sin(a) * 0.095, clockY + Math.cos(a) * 0.095, backZ + 0.188, h % 3 === 0 ? 0.009 : 0.005, woodDark, false)
  }
  box(clockX, clockY + 0.034, backZ + 0.194, 0.011, 0.072, 0.01, woodDark, false)
  const minHand = box(clockX + 0.028, clockY - 0.008, backZ + 0.196, 0.062, 0.009, 0.01, leaf, false)
  minHand.rotation.z = -0.3
  ball(clockX, clockY, backZ + 0.2, 0.012, gold, false)

  // Trailing pothos plant on right end of shelf
  addBotanicalPot(-0.16, 2.042, backZ + 0.13, 0.78, linen)
  for (let strand = 0; strand < 2; strand++) {
    const sx = -0.14 + strand * 0.08
    for (let i = 0; i < 7; i++) {
      const l = ball(
        sx + Math.sin(i * 1.1 + strand) * 0.032,
        2.02 - i * 0.058,
        backZ + 0.305 + (i % 2) * 0.012,
        0.034 - i * 0.002,
        i % 2 === 0 ? leaf : leafBright,
      )
      l.scale.set(1.05, 0.75, 0.35)
      l.rotation.z = Math.sin(i + strand) * 0.45
    }
  }
  // Keep shelf comfortably below the room title pill on the default care camera
  root.children.slice(shelfStart).forEach(item => {
    item.position.y -= 0.22
  })

  // --- 4. Right-side cozy nook: arched wall mirror & tiny wooden side stool ---
  const rightX = 1.72
  // Arched wood-framed mirror on back-right wall
  box(rightX, 1.46, backZ + 0.04, 0.52, 0.56, 0.035, wood)
  const archTop = cyl(rightX, 1.74, backZ + 0.04, 0.26, 0.26, 0.035, wood, 24)
  archTop.rotation.x = Math.PI / 2
  box(rightX, 1.46, backZ + 0.058, 0.43, 0.48, 0.012, mirrorGlass, false)
  const archGlass = cyl(rightX, 1.7, backZ + 0.058, 0.215, 0.215, 0.012, mirrorGlass, 24, false)
  archGlass.rotation.x = Math.PI / 2
  // Tiny wooden round side stool tucked near back-right corner
  const stoolZ = backZ + 0.34
  cyl(rightX, 0.42, stoolZ, 0.22, 0.21, 0.038, woodLight, 22)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4
    const leg = cyl(
      rightX + Math.cos(a) * 0.12,
      0.21,
      stoolZ + Math.sin(a) * 0.12,
      0.018,
      0.014,
      0.42,
      wood,
      10,
    )
    leg.rotation.z = -Math.cos(a) * 0.12
    leg.rotation.x = Math.sin(a) * 0.12
  }
  // Tiny glazed pastel teapot on the stool
  ball(rightX - 0.02, 0.505, stoolZ, 0.068, peach)
  cyl(rightX - 0.02, 0.57, stoolZ, 0.038, 0.045, 0.022, warmWhite, 14)
  ball(rightX - 0.02, 0.59, stoolZ, 0.014, gold)

  // --- 5. Pastel pennant bunting + warm glowing fairy string lights ---
  const points: THREE.Vector3[] = []
  const lightPoints: THREE.Vector3[] = []
  for (let i = 0; i <= 24; i++) {
    const t = i / 24
    const x = -1.96 + t * 3.92
    points.push(new THREE.Vector3(x, 2.5 - Math.sin(t * Math.PI) * 0.14, backZ + 0.085))
    lightPoints.push(new THREE.Vector3(x, 2.42 - Math.sin(t * Math.PI) * 0.2, backZ + 0.095))
  }
  root.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 32, 0.006, 5, false), wood))
  root.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lightPoints), 32, 0.004, 5, false), gold))

  for (let i = 0; i < 11; i++) {
    const t = (i + 0.5) / 11
    const x = -1.96 + t * 3.92
    const y = 2.5 - Math.sin(t * Math.PI) * 0.14
    const shape = new THREE.Shape()
    shape.moveTo(-0.075, 0)
    shape.lineTo(0.075, 0)
    shape.lineTo(0, -0.13)
    shape.closePath()
    const flag = add(new THREE.ShapeGeometry(shape), [pink, sage, gold, cream][i % 4], x, y, backZ + 0.095)
    flag.material = (flag.material as THREE.Material).clone()
    flag.material.side = THREE.DoubleSide
  }
  for (let i = 0; i < 13; i++) {
    const t = (i + 0.5) / 13
    const x = -1.96 + t * 3.92
    const y = 2.42 - Math.sin(t * Math.PI) * 0.2 - 0.025
    ball(x, y, backZ + 0.1, 0.022, fairyBulbMat, false)
  }

  mergeStaticChildren(root)
  return root
}
