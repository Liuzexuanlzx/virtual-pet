import { ACESFilmicToneMapping, SRGBColorSpace, type WebGLRenderer } from 'three'

/**
 * Shared art direction for the room, companion previews and every world scene.
 * Scene-specific assets may add detail, but these values keep lighting and
 * palette continuity across the product.
 */
export const STORYBOOK_ART = {
  palette: {
    cream: '#f6f0e2',
    linen: '#e9e0cf',
    sage: '#7f9b74',
    sageDeep: '#45634f',
    grass: '#9fb87b',
    moss: '#6e8b68',
    sky: '#c7ded8',
    horizon: '#e7edda',
    water: '#5b9d98',
    waterDeep: '#39717b',
    waterLight: '#a8d6ce',
    clay: '#c98668',
    peach: '#e6b49f',
    blossom: '#dbaeb5',
    sun: '#f1ca83',
    ink: '#2d463e',
  },
  lighting: {
    exposure: 1,
    previewExposure: 1.02,
    roomExposure: 1.1,
  },
  materials: {
    paintedRoughness: 0.88,
    clothRoughness: 0.96,
    waterRoughness: 0.3,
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
