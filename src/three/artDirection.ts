import { ACESFilmicToneMapping, SRGBColorSpace, type WebGLRenderer } from 'three'

/**
 * Shared art direction for the room, companion previews and every world scene.
 * Scene-specific assets may add detail, but these values keep lighting and
 * palette continuity across the product.
 */
export const STORYBOOK_ART = {
  palette: {
    cream: '#fff7e8',
    linen: '#f1e7d5',
    sage: '#7ea86e',
    sageDeep: '#3d6347',
    grass: '#90c26b',
    moss: '#638f59',
    sky: '#a4d9ec',
    horizon: '#f5eed8',
    water: '#56a8a4',
    waterDeep: '#347782',
    waterLight: '#b3e5dc',
    clay: '#cf8765',
    peach: '#f0b89e',
    blossom: '#e8b3bd',
    sun: '#ffd884',
    ink: '#2a453c',
  },
  lighting: {
    exposure: 1.04,
    previewExposure: 1.0,
    roomExposure: 1.08,
  },
  materials: {
    paintedRoughness: 0.84,
    clothRoughness: 0.92,
    waterRoughness: 0.24,
  },
} as const

export function applyStorybookRenderer(
  renderer: WebGLRenderer,
  exposure: number = STORYBOOK_ART.lighting.exposure,
) {
  renderer.outputColorSpace = SRGBColorSpace
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = exposure
}
