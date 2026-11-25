import * as THREE from 'three'

const TEXTURE_SIZE = 1024

function pseudo(seed: number) {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453
  return value - Math.floor(value)
}

function createCanvas(size = TEXTURE_SIZE) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  return canvas
}

function finishTexture(
  canvas: HTMLCanvasElement,
  options: { repeat?: [number, number]; colorSpace?: THREE.ColorSpace | ''; name: string },
) {
  const texture = new THREE.CanvasTexture(canvas)
  texture.name = options.name
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(options.repeat?.[0] ?? 1, options.repeat?.[1] ?? 1)
  texture.anisotropy = 8
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  if (options.colorSpace) texture.colorSpace = options.colorSpace
  return texture
}

function drawGrain(ctx: CanvasRenderingContext2D, seed: number, count: number, dark: string, light: string) {
  for (let i = 0; i < count; i++) {
    const x = pseudo(i * 3 + seed) * TEXTURE_SIZE
    const y = pseudo(i * 7 + seed + 19) * TEXTURE_SIZE
    const length = 1 + pseudo(i * 11 + seed + 41) * 5
    ctx.strokeStyle = i % 3 === 0 ? light : dark
    ctx.lineWidth = 0.6 + pseudo(i * 13 + seed + 67) * 1.1
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + length, y - length * 0.45)
    ctx.stroke()
  }
}

function createGrassTexture() {
  const canvas = createCanvas()
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createLinearGradient(0, 0, TEXTURE_SIZE, TEXTURE_SIZE)
  gradient.addColorStop(0, '#7ea166')
  gradient.addColorStop(0.48, '#91b574')
  gradient.addColorStop(1, '#78995f')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE)

  for (let i = 0; i < 64; i++) {
    const x = pseudo(i + 1) * TEXTURE_SIZE
    const y = pseudo(i + 71) * TEXTURE_SIZE
    const radius = 24 + pseudo(i + 141) * 120
    const patch = ctx.createRadialGradient(x, y, 0, x, y, radius)
    patch.addColorStop(0, i % 2 ? 'rgba(54,91,47,.13)' : 'rgba(202,218,148,.12)')
    patch.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = patch
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  }

  for (let i = 0; i < 16000; i++) {
    const x = pseudo(i * 5 + 17) * TEXTURE_SIZE
    const y = pseudo(i * 11 + 29) * TEXTURE_SIZE
    const length = 2 + pseudo(i * 17 + 43) * 9
    ctx.strokeStyle = i % 4 === 0 ? 'rgba(225,235,174,.32)' : 'rgba(49,84,40,.23)'
    ctx.lineWidth = 0.65 + pseudo(i * 23 + 61) * 0.9
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.quadraticCurveTo(x + 1.4, y - length * 0.55, x + (pseudo(i + 89) - 0.5) * 5, y - length)
    ctx.stroke()
  }

  for (let i = 0; i < 260; i++) {
    const x = pseudo(i + 701) * TEXTURE_SIZE
    const y = pseudo(i + 801) * TEXTURE_SIZE
    const radius = 1 + pseudo(i + 901) * 4
    ctx.fillStyle = i % 5 === 0 ? 'rgba(244,226,167,.38)' : i % 7 === 0 ? 'rgba(218,153,174,.32)' : 'rgba(239,241,209,.24)'
    ctx.beginPath()
    ctx.ellipse(x, y, radius, radius * 0.55, pseudo(i + 1001) * Math.PI, 0, Math.PI * 2)
    ctx.fill()
  }

  return finishTexture(canvas, { repeat: [24, 24], colorSpace: THREE.SRGBColorSpace, name: 'grass-albedo-1k' })
}

function createPathTexture() {
  const canvas = createCanvas()
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#c9ae83'
  ctx.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE)
  for (let i = 0; i < 90; i++) {
    const x = pseudo(i + 3) * TEXTURE_SIZE
    const y = pseudo(i + 41) * TEXTURE_SIZE
    const radius = 20 + pseudo(i + 79) * 90
    const patch = ctx.createRadialGradient(x, y, 0, x, y, radius)
    patch.addColorStop(0, i % 2 ? 'rgba(111,86,55,.14)' : 'rgba(245,226,188,.18)')
    patch.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = patch
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  }
  drawGrain(ctx, 31, 18000, 'rgba(93,70,45,.2)', 'rgba(247,231,198,.26)')
  for (let i = 0; i < 620; i++) {
    const x = pseudo(i + 1409) * TEXTURE_SIZE
    const y = pseudo(i + 1511) * TEXTURE_SIZE
    const rx = 1.5 + pseudo(i + 1601) * 5
    const ry = rx * (0.45 + pseudo(i + 1709) * 0.45)
    ctx.fillStyle = i % 3 === 0 ? 'rgba(112,106,93,.4)' : 'rgba(235,216,178,.52)'
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, pseudo(i + 1811) * Math.PI, 0, Math.PI * 2)
    ctx.fill()
  }
  return finishTexture(canvas, { repeat: [8, 8], colorSpace: THREE.SRGBColorSpace, name: 'path-albedo-1k' })
}

function createBarkTexture() {
  const canvas = createCanvas()
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createLinearGradient(0, 0, TEXTURE_SIZE, 0)
  gradient.addColorStop(0, '#4f3b2f')
  gradient.addColorStop(0.5, '#765743')
  gradient.addColorStop(1, '#50392d')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE)
  for (let i = 0; i < 760; i++) {
    const x = pseudo(i + 19) * TEXTURE_SIZE
    const width = 1 + pseudo(i + 83) * 7
    const drift = (pseudo(i + 151) - 0.5) * 28
    ctx.strokeStyle = i % 4 === 0 ? 'rgba(190,145,101,.23)' : 'rgba(31,20,15,.26)'
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.moveTo(x, -20)
    ctx.bezierCurveTo(x + drift, 260, x - drift, 690, x + drift * 0.4, TEXTURE_SIZE + 20)
    ctx.stroke()
  }
  for (let i = 0; i < 36; i++) {
    const x = pseudo(i + 401) * TEXTURE_SIZE
    const y = pseudo(i + 503) * TEXTURE_SIZE
    const radius = 4 + pseudo(i + 607) * 16
    ctx.strokeStyle = 'rgba(34,22,17,.42)'
    ctx.lineWidth = 2 + pseudo(i + 701) * 3
    ctx.beginPath()
    ctx.ellipse(x, y, radius * 0.55, radius, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = 'rgba(190,148,104,.16)'
    ctx.beginPath()
    ctx.ellipse(x, y, radius * 0.34, radius * 0.72, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  return finishTexture(canvas, { repeat: [2, 5], colorSpace: THREE.SRGBColorSpace, name: 'bark-albedo-1k' })
}

function createStoneTexture() {
  const canvas = createCanvas()
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#9e9c8e'
  ctx.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE)
  for (let i = 0; i < 150; i++) {
    const x = pseudo(i + 5) * TEXTURE_SIZE
    const y = pseudo(i + 97) * TEXTURE_SIZE
    const radius = 12 + pseudo(i + 137) * 64
    const patch = ctx.createRadialGradient(x, y, 0, x, y, radius)
    patch.addColorStop(0, i % 2 ? 'rgba(73,75,69,.18)' : 'rgba(222,218,196,.22)')
    patch.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = patch
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  }
  drawGrain(ctx, 109, 22000, 'rgba(58,58,54,.2)', 'rgba(238,233,213,.23)')
  for (let i = 0; i < 90; i++) {
    let x = pseudo(i + 601) * TEXTURE_SIZE
    let y = pseudo(i + 701) * TEXTURE_SIZE
    ctx.strokeStyle = 'rgba(55,54,50,.25)'
    ctx.lineWidth = 0.8 + pseudo(i + 801) * 1.8
    ctx.beginPath()
    ctx.moveTo(x, y)
    for (let segment = 0; segment < 5; segment++) {
      x += (pseudo(i * 9 + segment + 901) - 0.5) * 52
      y += 10 + pseudo(i * 7 + segment + 1001) * 28
      ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
  return finishTexture(canvas, { repeat: [2, 2], colorSpace: THREE.SRGBColorSpace, name: 'stone-albedo-1k' })
}

function createWoodTexture() {
  const canvas = createCanvas()
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#8d674a'
  ctx.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE)
  for (let plank = 0; plank < 8; plank++) {
    const top = plank * 128
    ctx.fillStyle = plank % 2 ? 'rgba(255,224,184,.045)' : 'rgba(48,28,17,.045)'
    ctx.fillRect(0, top, TEXTURE_SIZE, 128)
    ctx.fillStyle = 'rgba(40,25,17,.34)'
    ctx.fillRect(0, top, TEXTURE_SIZE, 3)
    for (let i = 0; i < 80; i++) {
      const y = top + 8 + pseudo(plank * 1000 + i) * 110
      ctx.strokeStyle = i % 4 === 0 ? 'rgba(241,204,156,.13)' : 'rgba(54,32,19,.13)'
      ctx.lineWidth = 0.7 + pseudo(plank * 1000 + i + 17) * 1.4
      ctx.beginPath()
      ctx.moveTo(-20, y)
      ctx.bezierCurveTo(260, y + 7, 720, y - 8, TEXTURE_SIZE + 20, y + 3)
      ctx.stroke()
    }
    for (let knot = 0; knot < 2; knot++) {
      const x = pseudo(plank * 100 + knot + 8) * TEXTURE_SIZE
      const y = top + 64
      ctx.strokeStyle = 'rgba(49,28,18,.27)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.ellipse(x, y, 14 + knot * 7, 5 + knot * 3, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
  }
  return finishTexture(canvas, { repeat: [2, 2], colorSpace: THREE.SRGBColorSpace, name: 'wood-albedo-1k' })
}

function drawLeafShape(ctx: CanvasRenderingContext2D, x: number, y: number, length: number, width: number, angle: number, fill: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.bezierCurveTo(width, -length * 0.28, width * 0.85, -length * 0.82, 0, -length)
  ctx.bezierCurveTo(-width * 0.85, -length * 0.82, -width, -length * 0.28, 0, 0)
  ctx.fill()
  ctx.strokeStyle = 'rgba(233,241,194,.28)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(0, -3)
  ctx.lineTo(0, -length * 0.9)
  ctx.stroke()
  ctx.restore()
}

function createLeafTexture() {
  const canvas = createCanvas()
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE)
  ctx.lineCap = 'round'
  ctx.strokeStyle = 'rgba(88,105,57,.62)'
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.moveTo(512, 980)
  ctx.bezierCurveTo(470, 760, 540, 500, 510, 210)
  ctx.moveTo(500, 690)
  ctx.bezierCurveTo(360, 620, 260, 500, 150, 360)
  ctx.moveTo(510, 560)
  ctx.bezierCurveTo(650, 480, 760, 360, 870, 250)
  ctx.stroke()
  const leafColors = ['rgba(94,137,73,.96)', 'rgba(117,158,86,.96)', 'rgba(145,178,104,.96)', 'rgba(82,122,68,.96)']
  for (let i = 0; i < 54; i++) {
    const branch = i % 3
    const t = pseudo(i + 39)
    const x = branch === 0 ? 510 + (pseudo(i + 91) - 0.5) * 190 : branch === 1 ? 500 - t * 340 : 510 + t * 340
    const y = branch === 0 ? 850 - t * 640 : 670 - t * 310
    drawLeafShape(
      ctx,
      x,
      y,
      52 + pseudo(i + 171) * 72,
      18 + pseudo(i + 211) * 20,
      (pseudo(i + 251) - 0.5) * 1.7 + (branch === 1 ? -0.7 : branch === 2 ? 0.7 : 0),
      leafColors[i % leafColors.length],
    )
  }
  const texture = finishTexture(canvas, { colorSpace: THREE.SRGBColorSpace, name: 'leaf-cluster-alpha-1k' })
  texture.wrapS = THREE.ClampToEdgeWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  return texture
}

function createGrassBladeTexture() {
  const canvas = createCanvas()
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE)
  for (let i = 0; i < 22; i++) {
    const baseX = 180 + pseudo(i + 7) * 660
    const height = 280 + pseudo(i + 31) * 640
    const lean = (pseudo(i + 59) - 0.5) * 220
    const width = 10 + pseudo(i + 83) * 20
    const gradient = ctx.createLinearGradient(baseX, TEXTURE_SIZE, baseX + lean, TEXTURE_SIZE - height)
    gradient.addColorStop(0, 'rgba(69,111,53,.98)')
    gradient.addColorStop(1, i % 3 === 0 ? 'rgba(181,204,111,.96)' : 'rgba(119,159,76,.96)')
    ctx.fillStyle = gradient
    ctx.beginPath()
    ctx.moveTo(baseX - width, TEXTURE_SIZE)
    ctx.quadraticCurveTo(baseX + lean * 0.35 - width * 0.18, TEXTURE_SIZE - height * 0.55, baseX + lean, TEXTURE_SIZE - height)
    ctx.quadraticCurveTo(baseX + lean * 0.45 + width * 0.3, TEXTURE_SIZE - height * 0.45, baseX + width, TEXTURE_SIZE)
    ctx.closePath()
    ctx.fill()
  }
  const texture = finishTexture(canvas, { colorSpace: THREE.SRGBColorSpace, name: 'grass-tuft-alpha-1k' })
  texture.wrapS = THREE.ClampToEdgeWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  return texture
}

function createWaterBumpTexture() {
  const canvas = createCanvas()
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#777'
  ctx.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE)
  for (let i = 0; i < 90; i++) {
    const x = pseudo(i + 11) * TEXTURE_SIZE
    const y = pseudo(i + 47) * TEXTURE_SIZE
    const radius = 12 + pseudo(i + 89) * 90
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius)
    gradient.addColorStop(0, i % 2 ? 'rgba(225,225,225,.22)' : 'rgba(28,28,28,.2)')
    gradient.addColorStop(0.62, 'rgba(128,128,128,.02)')
    gradient.addColorStop(1, 'rgba(128,128,128,0)')
    ctx.fillStyle = gradient
    ctx.beginPath()
    ctx.ellipse(x, y, radius, radius * 0.22, pseudo(i + 131) * Math.PI, 0, Math.PI * 2)
    ctx.fill()
  }
  return finishTexture(canvas, { repeat: [7, 7], name: 'water-ripple-bump-1k' })
}

export interface WorldTextures {
  grass: THREE.Texture
  path: THREE.Texture
  bark: THREE.Texture
  stone: THREE.Texture
  wood: THREE.Texture
  leaves: THREE.Texture
  grassBlades: THREE.Texture
  waterBump: THREE.Texture
}

let cached: WorldTextures | null = null

export function getWorldTextures() {
  if (cached) return cached
  cached = {
    grass: createGrassTexture(),
    path: createPathTexture(),
    bark: createBarkTexture(),
    stone: createStoneTexture(),
    wood: createWoodTexture(),
    leaves: createLeafTexture(),
    grassBlades: createGrassBladeTexture(),
    waterBump: createWaterBumpTexture(),
  }
  return cached
}

export { TEXTURE_SIZE }
