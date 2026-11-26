import * as THREE from 'three'

export type SurfaceDetailKind = 'fur' | 'fabric' | 'skin' | 'leather' | 'granular' | 'stone' | 'bark' | 'wood'

const TEXTURE_SIZE = 256
const textureCache = new Map<string, THREE.Texture>()

function pseudo(x: number, y: number, seed: number) {
  const value = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453
  return value - Math.floor(value)
}

function wave(u: number, v: number, seed: number) {
  return (
    Math.sin(u * Math.PI * 18 + v * Math.PI * 7 + seed) * 0.45 +
    Math.sin(u * Math.PI * 43 - v * Math.PI * 11 + seed * 1.7) * 0.3 +
    Math.sin(u * Math.PI * 91 + v * Math.PI * 29 - seed * 2.3) * 0.25
  )
}

function heightAt(kind: SurfaceDetailKind, x: number, y: number, seed: number) {
  const u = x / TEXTURE_SIZE
  const v = y / TEXTURE_SIZE
  const fine = pseudo(x, y, seed) - 0.5
  const broad = wave(u, v, seed)

  if (kind === 'fur') {
    const strand = pseudo(Math.floor(x / 1.4), Math.floor(y / 5), seed + 13) - 0.5
    return fine * 0.16 + strand * 0.48 + Math.sin(v * Math.PI * 29 + seed) * 0.08 + broad * 0.12
  }
  if (kind === 'fabric') {
    const weave = Math.sin(u * Math.PI * 56) * Math.sin(v * Math.PI * 56)
    return weave * 0.38 + fine * 0.28 + broad * 0.16
  }
  if (kind === 'skin') {
    const pore = pseudo(Math.floor(x / 2), Math.floor(y / 2), seed + 19) > 0.985 ? -0.55 : 0
    return fine * 0.12 + broad * 0.42 + pore
  }
  if (kind === 'leather') {
    const cells = Math.sin((u + Math.sin(v * Math.PI * 6) * 0.035) * Math.PI * 34) *
      Math.sin((v + Math.sin(u * Math.PI * 5) * 0.04) * Math.PI * 31)
    return cells * 0.36 + fine * 0.3 + broad * 0.2
  }
  if (kind === 'stone') {
    return fine * 0.62 + broad * 0.34 + (fine > 0.31 ? -0.42 : 0)
  }
  if (kind === 'bark') {
    const grooves = Math.sin(u * Math.PI * 34 + Math.sin(v * Math.PI * 5 + seed) * 3.2)
    return grooves * 0.46 + fine * 0.38 + broad * 0.14
  }
  if (kind === 'wood') {
    const grain = Math.sin(v * Math.PI * 28 + Math.sin(u * Math.PI * 7 + seed) * 2.4)
    return grain * 0.32 + fine * 0.32 + broad * 0.2
  }
  return fine * 0.58 + broad * 0.3
}

function normalTexture(kind: SurfaceDetailKind, repeat: [number, number], seed: number) {
  const key = `${kind}:${repeat[0]}:${repeat[1]}:${seed}`
  const cached = textureCache.get(key)
  if (cached) return cached

  const heights = new Float32Array(TEXTURE_SIZE * TEXTURE_SIZE)
  const data = new Uint8Array(TEXTURE_SIZE * TEXTURE_SIZE * 4)
  for (let y = 0; y < TEXTURE_SIZE; y++) {
    for (let x = 0; x < TEXTURE_SIZE; x++) {
      heights[y * TEXTURE_SIZE + x] = heightAt(kind, x, y, seed)
    }
  }

  const strength = kind === 'skin' ? 1.5 : kind === 'fabric' ? 2.1 : 2.8
  for (let y = 0; y < TEXTURE_SIZE; y++) {
    for (let x = 0; x < TEXTURE_SIZE; x++) {
      const left = heights[y * TEXTURE_SIZE + (x - 1 + TEXTURE_SIZE) % TEXTURE_SIZE]
      const right = heights[y * TEXTURE_SIZE + (x + 1) % TEXTURE_SIZE]
      const up = heights[((y - 1 + TEXTURE_SIZE) % TEXTURE_SIZE) * TEXTURE_SIZE + x]
      const down = heights[((y + 1) % TEXTURE_SIZE) * TEXTURE_SIZE + x]
      const nx = (left - right) * strength
      const ny = (up - down) * strength
      const length = Math.hypot(nx, ny, 1)
      const offset = (y * TEXTURE_SIZE + x) * 4
      data[offset] = Math.round((nx / length * 0.5 + 0.5) * 255)
      data[offset + 1] = Math.round((ny / length * 0.5 + 0.5) * 255)
      data[offset + 2] = Math.round((1 / length * 0.5 + 0.5) * 255)
      data[offset + 3] = 255
    }
  }

  const texture = new THREE.DataTexture(data, TEXTURE_SIZE, TEXTURE_SIZE, THREE.RGBAFormat)
  texture.name = `surface-${kind}-normal`
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(repeat[0], repeat[1])
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.colorSpace = THREE.NoColorSpace
  texture.needsUpdate = true
  textureCache.set(key, texture)
  return texture
}

export function getSurfaceNormalTexture(
  kind: SurfaceDetailKind,
  repeat: [number, number] = [1, 1],
  seed = 1,
) {
  return normalTexture(kind, repeat, seed)
}

export function auditSurfaceMaterials(root: THREE.Object3D) {
  type LitMaterial = THREE.MeshStandardMaterial | THREE.MeshLambertMaterial
  const materials = new Set<LitMaterial>()
  const normalMapped = new Set<LitMaterial>()
  root.traverse(object => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh) return
    const entries = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const material of entries) {
      if (!(material instanceof THREE.MeshStandardMaterial) && !(material instanceof THREE.MeshLambertMaterial)) continue
      const lit = material as LitMaterial
      materials.add(lit)
      if (lit.normalMap) normalMapped.add(lit)
    }
  })
  return {
    materials: materials.size,
    normalMapped: normalMapped.size,
    coverage: materials.size ? Number((normalMapped.size / materials.size).toFixed(3)) : 0,
    detailMaterials: [...normalMapped].map(material => material.userData.surfaceDetail ?? material.name),
  }
}
