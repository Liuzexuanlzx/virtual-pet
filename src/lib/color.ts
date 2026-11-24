/** Derive a full material palette from one user-picked hex color. */

export function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const m = hex.replace('#', '')
  const r = parseInt(m.slice(0, 2), 16) / 255
  const g = parseInt(m.slice(2, 4), 16) / 255
  const b = parseInt(m.slice(4, 6), 16) / 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  let h = 0, s = 0
  const l = (max + min) / 2
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break
      case g: h = (b - r) / d + 2; break
      default: h = (r - g) / d + 4
    }
    h /= 6
  }
  return { h: h * 360, s: s * 100, l: l * 100 }
}

export function hslToHex(h: number, s: number, l: number): string {
  h = ((h % 360) + 360) % 360
  s = Math.min(100, Math.max(0, s)) / 100
  l = Math.min(100, Math.max(0, l)) / 100
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  let r = 0, g = 0, b = 0
  if (h < 60) { r = c; g = x } else if (h < 120) { r = x; g = c }
  else if (h < 180) { g = c; b = x } else if (h < 240) { g = x; b = c }
  else if (h < 300) { r = x; b = c } else { r = c; b = x }
  const to = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0')
  return `#${to(r)}${to(g)}${to(b)}`
}

export interface PetPalette {
  /** main body color */
  base: string
  /** belly / muzzle, lighter */
  light: string
  /** outline / paws shade, darker */
  dark: string
  /** inner ear / blush tint */
  tint: string
}

export function paletteFrom(hex: string): PetPalette {
  const { h, s, l } = hexToHsl(hex)
  return {
    base: hslToHex(h, s, l),
    light: hslToHex(h, Math.max(4, s * 0.55), Math.min(93, l + 16)),
    dark: hslToHex(h, Math.min(100, s * 1.05 + 6), Math.max(14, l - 26)),
    tint: hslToHex((h + 340) % 360, Math.max(18, s), Math.min(88, l + 8)),
  }
}

export function isValidHex(v: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(v)
}

// ———————————————————————— part dye resolution ————————————————————————

import type { PartColor, PartId, PetCustom } from '../types/pet'

const solid = (c: string): PartColor => ({ mode: 'solid', c1: c, c2: c })

/** the color a part falls back to when the user has not dyed it */
export function defaultPartColor(pal: PetPalette, part: PartId): PartColor {
  switch (part) {
    case 'head': return solid(pal.base)
    case 'body': return solid(pal.base)
    case 'belly': return solid(pal.light)
    case 'ears': return solid(pal.base)
    case 'muzzle': return solid(pal.light)
    case 'tail': return solid(pal.base)
    case 'cheeks': return solid('#e8a79b')
    case 'pillow': return solid('#f0d2cc')
    case 'accent': return solid('#f49c93')
    case 'fish': return solid('#eceae4')
    case 'eyes': return solid('#f5f3ee')
  }
}

export function resolvePart(custom: PetCustom, part: PartId): PartColor {
  return custom.parts?.[part] ?? defaultPartColor(paletteFrom(custom.color), part)
}

export function lighten(hex: string, dl: number): string {
  const { h, s, l } = hexToHsl(hex)
  return hslToHex(h, s, Math.min(95, l + dl))
}

export function darken(hex: string, dl: number): string {
  const { h, s, l } = hexToHsl(hex)
  return hslToHex(h, s, Math.max(8, l - dl))
}
