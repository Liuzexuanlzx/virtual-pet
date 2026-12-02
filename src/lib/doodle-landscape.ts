import { meadowGrass, parkPond } from './doodle-ecosystem'

export const LANDSCAPE_WIDTH = 900
export const LANDSCAPE_HEIGHT = 520

const palettes = [
  { sky: '#c9e1de', horizon: '#fcf0d6', distant: '#adcbc1', hedge: '#91aea0', grass: '#c4d298', shade: '#7fa58c', path: '#e9d6ac', bark: '#89686a', barkLight: '#b79180', flower: '#e6a6ac', blush: '#cab0bf', pale: '#fbe3d5', water: '#7bbdb8', waterDeep: '#478e98', light: '#fff0cf', ink: '#415451' },
  { sky: '#a5a6bd', horizon: '#f5c6a0', distant: '#b8a9b3', hedge: '#929699', grass: '#c3b995', shade: '#8b929d', path: '#dac39b', bark: '#745b6f', barkLight: '#ab7d79', flower: '#d291a3', blush: '#aa8da9', pale: '#ffd2be', water: '#8aadb7', waterDeep: '#647a9e', light: '#ffe1ae', ink: '#533d4f' },
  { sky: '#24334c', horizon: '#657188', distant: '#52617b', hedge: '#495a70', grass: '#85988b', shade: '#566c7e', path: '#a1a298', bark: '#4d4556', barkLight: '#79697c', flower: '#9f779a', blush: '#776f93', pale: '#dbb9cc', water: '#527f92', waterDeep: '#344a6a', light: '#e9ecdb', ink: '#ffefe4' },
]

type Palette = typeof palettes[number]

export function landscapeColors(hour: number) {
  const first = hour <= 18 ? 0 : 1
  const amount = hour <= 18 ? (hour - 7) / 11 : (hour - 18) / 4
  const a = palettes[first]
  const b = palettes[first + 1]
  const cache = new Map<keyof Palette, string>()
  const color = (key: keyof Palette) => {
    const cached = cache.get(key)
    if (cached) return cached
    const left = Number.parseInt(a[key].slice(1), 16)
    const right = Number.parseInt(b[key].slice(1), 16)
    const channels = [16, 8, 0].map(shift => {
      const start = (left >> shift) & 255
      const lighting = start + (((right >> shift) & 255) - start) * amount
      return Math.round(lighting)
    })
    const result = `rgb(${channels.join(', ')})`
    cache.set(key, result)
    return result
  }
  return color
}

export function landscapeFit(width: number, height: number) {
  const scale = Math.max(width / LANDSCAPE_WIDTH, height / LANDSCAPE_HEIGHT)
  return { scale, left: (width - LANDSCAPE_WIDTH * scale) / 2, top: (height - LANDSCAPE_HEIGHT * scale) / 2 }
}

type Context = CanvasRenderingContext2D
type Shape = (path: Path2D) => void
type Colors = ReturnType<typeof landscapeColors>

function path(draw: Shape) {
  const result = new Path2D()
  draw(result)
  return result
}

function ellipse(ctx: Context, x: number, y: number, w: number, h: number, color: string, angle = 0) {
  ctx.beginPath()
  ctx.ellipse(x, y, w, h, angle, 0, Math.PI * 2)
  ctx.fillStyle = color
  ctx.fill()
}

function gradient(ctx: Context, y: number, bottom: number, a: string, b: string) {
  const result = ctx.createLinearGradient(0, y, 0, bottom)
  result.addColorStop(0, a)
  result.addColorStop(1, b)
  return result
}

function fill(ctx: Context, shape: Path2D, color: string | CanvasGradient) {
  ctx.fillStyle = color
  ctx.fill(shape)
}

function stroke(ctx: Context, shape: Path2D, color: string, width: number) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke(shape)
}

const waterline = path(p => {
  p.ellipse(parkPond.x, parkPond.y, parkPond.width, parkPond.height, 0, 0, Math.PI * 2)
})

function random(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

function paintTree(ctx: Context, color: Colors, x: number, y: number, scale: number, mirror: boolean, seed: number, kind: 'cherry' | 'willow') {
  const rnd = random(seed)
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale * (mirror ? -1 : 1), scale)
  const trunk = path(p => {
    p.moveTo(-27, 4)
    p.bezierCurveTo(-8, -22, -12, -70, -16, -99)
    p.quadraticCurveTo(-19, -130, -88, -164)
    p.lineTo(-89, -174)
    p.quadraticCurveTo(-36, -154, -13, -135)
    p.quadraticCurveTo(-21, -163, 6, -222)
    p.lineTo(15, -220)
    p.quadraticCurveTo(-3, -171, 3, -149)
    p.quadraticCurveTo(36, -184, 110, -202)
    p.lineTo(116, -195)
    p.quadraticCurveTo(43, -169, 11, -129)
    p.quadraticCurveTo(12, -111, 5, -91)
    p.quadraticCurveTo(2, -23, 22, 4)
    p.quadraticCurveTo(6, -2, -27, 4)
    p.closePath()
  })
  fill(ctx, trunk, color('bark'))
  const clusters = [[-88, -180, 70, 33], [-36, -222, 87, 35], [39, -247, 87, 43], [100, -207, 87, 37], [159, -217, 60, 32], [118, -165, 51, 27], [-77, -251, 63, 30]]
  for (const [cx, cy] of clusters) {
    stroke(ctx, path(p => {
      p.moveTo(0, -126)
      p.quadraticCurveTo(cx * 0.44, cy + 30, cx, cy)
    }), color('bark'), 4)
  }
  ctx.globalAlpha = 0.46
  for (let i = 0; i < 10; i++) {
    const xx = -11 + rnd() * 23
    const yy = -18 - rnd() * 96
    stroke(ctx, path(p => {
      p.moveTo(xx, yy)
      p.quadraticCurveTo(xx - 3, yy - 13, xx + 1, yy - 25)
    }), color('barkLight'), 0.8 + rnd())
  }
  ctx.globalAlpha = 0.95
  if (kind === 'willow') {
    for (const [cx, cy, w] of clusters) {
      ellipse(ctx, cx, cy, w * 0.7, 23, color('hedge'))
      for (let i = 0; i < 22; i++) {
        const x = cx + (rnd() - 0.5) * w * 1.7
        const y = cy + rnd() * 21
        const length = 14 + rnd() * 56
        stroke(ctx, path(p => {
          p.moveTo(x - 6, y)
          p.quadraticCurveTo(x + 11, y + length * 0.42, x + 3, y + length)
        }), color(i % 3 ? 'hedge' : 'grass'), 1.2 + rnd() * 1.8)
      }
    }
    ctx.restore()
    return
  }
  for (const [cx, cy, w, h] of clusters) {
    for (let i = 0; i < 22; i++) {
      const angle = rnd() * Math.PI * 2
      const radius = Math.sqrt(rnd())
      const dx = Math.cos(angle) * w * radius
      const dy = Math.sin(angle) * h * radius
      ellipse(ctx, cx + dx, cy + dy, 12 + rnd() * 19, 7 + rnd() * 11, color(dy > 4 ? 'blush' : 'flower'), rnd() - 0.5)
    }
  }
  for (const [cx, cy, w, h] of clusters) {
    for (let i = 0; i < 70; i++) {
      const angle = rnd() * Math.PI * 2
      const radius = Math.sqrt(rnd())
      const xx = cx + Math.cos(angle) * (w + 7) * radius
      const yy = cy + Math.sin(angle) * (h + 6) * radius
      const size = 1.5 + rnd() * 4.8
      ctx.globalAlpha = 0.4 + rnd() * 0.5
      const tint = color(rnd() > 0.48 ? 'pale' : 'flower')
      for (let j = 0; j < 3; j++) {
        const theta = j * 2.094 + angle
        ellipse(ctx, xx + Math.cos(theta) * size * 0.57, yy + Math.sin(theta) * size * 0.58, size, size * 0.61, tint, theta)
      }
    }
  }
  ctx.restore()
}

export function paintLandscape(ctx: Context, hour: number) {
  const color = landscapeColors(hour)
  const rnd = random(178)
  ctx.clearRect(0, 0, LANDSCAPE_WIDTH, LANDSCAPE_HEIGHT)
  ctx.fillStyle = gradient(ctx, 0, 286, color('sky'), color('horizon'))
  ctx.fillRect(0, 0, LANDSCAPE_WIDTH, 288)
  const glow = ctx.createRadialGradient(640, 105, 24, 640, 105, 120)
  glow.addColorStop(0, color('light'))
  glow.addColorStop(1, '#fff5dd00')
  ellipse(ctx, 640, 105, 120, 120, '#ffffff00')
  ctx.fillStyle = glow
  ctx.fill()
  ellipse(ctx, 640, 105, 27, 27, color('light'))

  for (let index = 0; index < 3; index++) {
    const ridge = path(p => {
      p.moveTo(0, 159 + index * 30)
      for (let x = 0; x <= 930; x += 8) {
        const y = 169 + index * 35 + Math.sin(x / (106 - index * 19) + index * 2) * (24 - index * 6)
          + Math.sin(x / (34 + index * 12) + index) * (4 + index * 2)
        p.lineTo(x, y)
      }
      p.lineTo(930, 310)
      p.lineTo(0, 310)
      p.closePath()
    })
    ctx.globalAlpha = [0.41, 0.68, 1][index]
    fill(ctx, ridge, color(index === 2 ? 'hedge' : 'distant'))
  }
  ctx.globalAlpha = 1

  const floor = path(p => {
    p.moveTo(0, 279)
    p.bezierCurveTo(185, 243, 264, 268, 404, 256)
    p.quadraticCurveTo(770, 214, 910, 272)
    p.lineTo(910, 520)
    p.lineTo(0, 520)
    p.closePath()
  })
  fill(ctx, floor, gradient(ctx, 245, 520, color('grass'), color('shade')))
  ctx.save()
  ctx.clip(floor)
  for (let i = 0; i < 42; i++) {
    ctx.globalAlpha = 0.04 + rnd() * 0.11
    ellipse(ctx, rnd() * 900, 251 + rnd() * 269, 24 + rnd() * 128, 4 + rnd() * 21, color(i % 2 ? 'grass' : 'shade'), (rnd() - 0.5) * 0.46)
  }
  ctx.restore()

  stroke(ctx, waterline, color('path'), 11)
  stroke(ctx, waterline, color('hedge'), 4)
  fill(ctx, waterline, gradient(ctx, 300, 506, color('water'), color('waterDeep')))
  ctx.save()
  ctx.clip(waterline)
  for (let i = 0; i < 140; i++) {
    ctx.globalAlpha = 0.08 + rnd() * 0.17
    ellipse(ctx, 480 + rnd() * 360, 310 + rnd() * 195, 1 + rnd() * 24, 0.35 + rnd() * 1.4, color(i % 4 ? 'light' : 'waterDeep'))
  }
  ctx.restore()

  const bridge = path(p => {
    p.moveTo(565, 281)
    p.quadraticCurveTo(659, 242, 753, 282)
  })
  ctx.save()
  ctx.lineCap = 'round'
  stroke(ctx, bridge, color('bark'), 9)
  ctx.translate(0, -4)
  stroke(ctx, bridge, color('barkLight'), 3)
  ctx.translate(0, -16)
  stroke(ctx, bridge, color('bark'), 2.3)
  for (let i = 0; i <= 8; i++) {
    const fraction = i / 8
    const x = (565) + 188 * fraction
    const y = 281 - 78 * fraction * (1 - fraction)
    stroke(ctx, path(p => {
      p.moveTo(x, y - 1)
      p.lineTo(x, y + 20)
    }), color('bark'), 2.5)
  }
  ctx.restore()

  for (let i = 0; i < 640; i++) {
    const x = rnd() * 900
    const y = 257 + rnd() * 266
    if (ctx.isPointInPath(waterline, x, y)) continue
    if (x > 220 && x < 640 && y > 318 && y < 450 && rnd() < 0.8) continue
    const size = 1 + (y / 520) ** 3 * (2 + rnd() * 6)
    ctx.globalAlpha = 0.23 + rnd() * 0.37
    if (i % 5 === 0) {
      ellipse(ctx, x, y, size, size * 0.36, color(i % 2 ? 'pale' : 'flower'), rnd())
    } else {
      stroke(ctx, path(p => {
        p.moveTo(x, y)
        p.quadraticCurveTo(x - size * 0.5, y - size * 0.63, x - size, y - size)
        p.moveTo(x, y)
        p.quadraticCurveTo(x + size * 0.25, y - size, x + size * 0.65, y - size * 1.25)
      }), color(i % 2 ? 'shade' : 'grass'), 0.5 + size * 0.1)
    }
  }
  ctx.globalAlpha = 1
  for (const [x, y, size] of [[318, 277, 85], [360, 268, 105], [398, 272, 74]]) {
    stroke(ctx, path(p => {
      p.moveTo(x, y)
      p.lineTo(x, y - size)
    }), color('barkLight'), 3)
    for (let layer = 0; layer < 4; layer++) {
      const top = y - size + layer * size * 0.17
      const span = size * (0.11 + layer * 0.055)
      fill(ctx, path(p => {
        p.moveTo(x, top)
        p.quadraticCurveTo(x - span * 0.57, top + 22, x - span, top + size * 0.34)
        p.quadraticCurveTo(x, top + size * 0.26, x + span, top + size * 0.34)
        p.quadraticCurveTo(x + span * 0.55, top + 18, x, top)
        p.closePath()
      }), color(layer % 2 ? 'hedge' : 'shade'))
    }
  }
  paintTree(ctx, color, 117, 300, 0.93, false, 32, 'cherry')
  paintTree(ctx, color, 789, 311, 0.78, true, 91, 'willow')
  for (const [x, y, size] of [[507, 423, 12], [529, 453, 9], [794, 449, 14], [811, 425, 10]]) {
    ellipse(ctx, x, y, size, size * 0.34, color('hedge'))
    stroke(ctx, path(p => { p.moveTo(x, y); p.lineTo(x + size * 0.83, y - 2) }), color('waterDeep'), 1)
    if (size > 10) {
      for (let j = -1; j <= 1; j++) ellipse(ctx, x + j * 2.7, y - 4, 2.4, 4.7, color('pale'), j * 0.46)
    }
  }

  for (let i = 0; i < 31; i++) {
    const x = i < 17 ? rnd() * 124 : 797 + rnd() * 103
    const y = 475 + rnd() * 54
    const size = 10 + rnd() * 23
    stroke(ctx, path(p => {
      p.moveTo(x, y + 14)
      p.quadraticCurveTo(x - size * 0.32, y - size * 0.58, x + (rnd() - 0.5) * size, y - size)
    }), color('hedge'), 1.4)
    if (i % 3 === 0) ellipse(ctx, x, y - size, 3.5, 1.9, color('pale'), 0.25)
  }
  for (let i = 0; i < 14000; i++) {
    const x = rnd() * 900
    const y = rnd() * 520
    ctx.fillStyle = i % 2 ? '#fff8e60f' : '#372b390b'
    ctx.fillRect(x, y, 0.55 + rnd() * 0.9, 0.65)
  }
}

const drift = (() => {
  const rnd = random(53)
  return Array.from({ length: 34 }, () => ({
    x: rnd() * 900, y: rnd() * 520, speed: 7 + rnd() * 13, size: 1.7 + rnd() * 2.1, turn: rnd() * 6,
  }))
})()

export function paintLandscapeMotion(ctx: Context, t: number, color: Colors, growingUntil: number[],
  ripple: { x: number; y: number; time: number } | null, still: boolean) {
  ctx.save()
  {
    ctx.save()
    ctx.clip(waterline)
    for (let i = 0; i < 21; i++) {
      const x = ((i * 141.21 + t * 7) % 350) + 484
      const y = 310 + (i * 73.91) % 186
      const size = 5 + 11 * (1 + Math.sin(i + t * 1.3))
      ctx.globalAlpha = 0.09 + 0.07 * (1 + Math.sin(i + t * 1.9))
      ellipse(ctx, x, y, size, 0.85, color('light'))
    }
    const age = ripple ? (still ? 0.58 : t - ripple.time) : 3
    if (ripple && age < 1.55) {
      for (let i = 0; i < 2; i++) {
        const size = 4 + age * (22 - i * 9)
        ctx.globalAlpha = (1 - age / 1.55) * 0.6
        ctx.beginPath()
        ctx.ellipse(ripple.x, ripple.y, size, size * 0.35, 0, 0, Math.PI * 2)
        ctx.strokeStyle = color('light')
        ctx.lineWidth = 1
        ctx.stroke()
      }
    }
    ctx.restore()
  }
  meadowGrass.forEach(({ x, y }, index) => {
    const height = t < growingUntil[index] ? 3 : 11
    for (let j = -3; j <= 3; j++) {
      stroke(ctx, path(p => {
        p.moveTo(x + j * 2, y + 2)
        p.quadraticCurveTo(x + j * 2, y - height * 0.54, x + j * 4, y - height + Math.abs(j))
      }), color(j % 2 ? 'hedge' : 'shade'), 1.8)
    }
  })
  for (const petal of drift) {
    const x = ((petal.x + t * petal.speed * 1.5) % 950) - 25
    const y = (petal.y + t * petal.speed) % 538
    ctx.globalAlpha = 0.76
    ellipse(ctx, x + Math.sin(t + petal.turn) * 9, y, petal.size, petal.size * 0.48, color('pale'), petal.turn + t)
  }
  ctx.restore()
}

export function isPondWater(ctx: Context, x: number, y: number) {
  ctx.save()
  ctx.resetTransform()
  const hit = ctx.isPointInPath(waterline, x, y)
  ctx.restore()
  return hit
}
