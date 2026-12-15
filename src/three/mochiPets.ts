import * as THREE from 'three'
import type { PartColor, PetCustom, Species } from '../types/pet'

export type MochiSpecies =
  | 'MochiOrange'
  | 'MochiCalico'
  | 'MochiCocoa'
  | 'MochiCheeseMouse'
  | 'MochiSilverMouse'
  | 'MochiBerryMouse'
  | 'MochiSamoyed'
  | 'MochiCorgi'
  | 'MochiCocoaPup'
  | 'MochiLopBunny'
  | 'MochiSnowBunny'
  | 'MochiCreamBunny'

type MochiArchetype = 'cat' | 'mouse' | 'puppy' | 'bunny'
type EyeStyle = 'happy' | 'winkL' | 'starry' | 'sleepy'
type EarStyle = 'integratedCat' | 'roundMouse' | 'floppyPup' | 'perkyPup' | 'lopBunny' | 'tallBunny'
type TailStyle = 'catBob' | 'mouseCurved' | 'pupPuff' | 'bunnyBall'

interface MochiSpec {
  archetype: MochiArchetype
  coatTop: string
  coatMid: string
  coatBot: string
  blushHex?: string
  muzzleHex?: string
  spots?: Array<[number, number, number, string]>
  earOuterHex: string
  earInnerHex: string
  tailHex: string
  noseHex?: string
  eyeStyle: EyeStyle
  earStyle: EarStyle
  tailStyle: TailStyle
  height: number
  furLen: number
}

export const MOCHI_SPECS: Record<MochiSpecies, MochiSpec> = {
  MochiOrange: {
    archetype: 'cat',
    coatTop: '#f8861e',
    coatMid: '#ffa834',
    coatBot: '#fff0d8',
    blushHex: '#ff968a',
    noseHex: '#ec8d88',
    earOuterHex: '#f8861e',
    earInnerHex: '#ffd8b0',
    tailHex: '#f49234',
    eyeStyle: 'winkL',
    earStyle: 'integratedCat',
    tailStyle: 'catBob',
    height: 1.12,
    furLen: 0.070,
  },
  MochiCalico: {
    archetype: 'cat',
    coatTop: '#fff3de',
    coatMid: '#fff5e4',
    coatBot: '#fff8ec',
    blushHex: '#f99d99',
    noseHex: '#e9908b',
    spots: [
      [155, 145, 190, '#fa861c'],
      [360, 140, 180, '#8e7060'],
    ],
    earOuterHex: '#fff1d8',
    earInnerHex: '#ffd8c4',
    tailHex: '#f49234',
    eyeStyle: 'happy',
    earStyle: 'integratedCat',
    tailStyle: 'catBob',
    height: 1.12,
    furLen: 0.070,
  },
  MochiCocoa: {
    archetype: 'cat',
    coatTop: '#8a6c5a',
    coatMid: '#a88c7a',
    coatBot: '#f5ebdf',
    blushHex: '#e99c94',
    noseHex: '#d98f88',
    earOuterHex: '#8a6c5a',
    earInnerHex: '#d8c4b6',
    tailHex: '#987a68',
    eyeStyle: 'sleepy',
    earStyle: 'integratedCat',
    tailStyle: 'catBob',
    height: 1.12,
    furLen: 0.070,
  },
  MochiCheeseMouse: {
    archetype: 'mouse',
    coatTop: '#f5bd48',
    coatMid: '#ffd978',
    coatBot: '#fff5da',
    blushHex: '#ff9ea6',
    earOuterHex: '#f6c256',
    earInnerHex: '#f9b8c8',
    tailHex: '#f6b8c4',
    noseHex: '#f08ea4',
    eyeStyle: 'happy',
    earStyle: 'roundMouse',
    tailStyle: 'mouseCurved',
    height: 1.18,
    furLen: 0.068,
  },
  MochiSilverMouse: {
    archetype: 'mouse',
    coatTop: '#8c94a0',
    coatMid: '#b8c0ca',
    coatBot: '#f3f5f8',
    blushHex: '#f6a8b8',
    earOuterHex: '#9ba3af',
    earInnerHex: '#f5beca',
    tailHex: '#dcb6c2',
    noseHex: '#ec8fa4',
    eyeStyle: 'starry',
    earStyle: 'roundMouse',
    tailStyle: 'mouseCurved',
    height: 1.18,
    furLen: 0.070,
  },
  MochiBerryMouse: {
    archetype: 'mouse',
    coatTop: '#f59ab2',
    coatMid: '#ffc8d6',
    coatBot: '#fff6f8',
    blushHex: '#ff8da4',
    earOuterHex: '#f7a6bc',
    earInnerHex: '#ffe4ec',
    tailHex: '#f69eb4',
    noseHex: '#e87a96',
    eyeStyle: 'winkL',
    earStyle: 'roundMouse',
    tailStyle: 'mouseCurved',
    height: 1.18,
    furLen: 0.068,
  },
  MochiSamoyed: {
    archetype: 'puppy',
    coatTop: '#fffcf6',
    coatMid: '#fff6ea',
    coatBot: '#ffebd4',
    blushHex: '#ffb8be',
    earOuterHex: '#fffaf0',
    earInnerHex: '#ffd8de',
    tailHex: '#fffaf2',
    noseHex: '#4a3228',
    eyeStyle: 'starry',
    earStyle: 'floppyPup',
    tailStyle: 'pupPuff',
    height: 1.16,
    furLen: 0.076,
  },
  MochiCorgi: {
    archetype: 'puppy',
    coatTop: '#e88a38',
    coatMid: '#f6ad5e',
    coatBot: '#fff3de',
    muzzleHex: '#fffaf0',
    earOuterHex: '#ec9648',
    earInnerHex: '#ffe5c8',
    tailHex: '#f4a254',
    noseHex: '#4a3228',
    eyeStyle: 'happy',
    earStyle: 'perkyPup',
    tailStyle: 'pupPuff',
    height: 1.20,
    furLen: 0.072,
  },
  MochiCocoaPup: {
    archetype: 'puppy',
    coatTop: '#8e6c58',
    coatMid: '#b59078',
    coatBot: '#f3e4d4',
    muzzleHex: '#faf0e4',
    earOuterHex: '#765645',
    earInnerHex: '#c8a692',
    tailHex: '#9a7763',
    noseHex: '#4a3228',
    eyeStyle: 'happy',
    earStyle: 'floppyPup',
    tailStyle: 'pupPuff',
    height: 1.16,
    furLen: 0.072,
  },
  MochiLopBunny: {
    archetype: 'bunny',
    coatTop: '#ffb4c6',
    coatMid: '#ffd8e2',
    coatBot: '#fff5f7',
    blushHex: '#ff9cb4',
    earOuterHex: '#ffc2d0',
    earInnerHex: '#ffe8ee',
    tailHex: '#fff8fa',
    noseHex: '#f28fa2',
    eyeStyle: 'happy',
    earStyle: 'lopBunny',
    tailStyle: 'bunnyBall',
    height: 1.14,
    furLen: 0.072,
  },
  MochiSnowBunny: {
    archetype: 'bunny',
    coatTop: '#f2efea',
    coatMid: '#faf8f4',
    coatBot: '#ffffff',
    blushHex: '#ffb0bc',
    earOuterHex: '#f5f2ed',
    earInnerHex: '#ffd2dc',
    tailHex: '#ffffff',
    noseHex: '#f294a6',
    eyeStyle: 'starry',
    earStyle: 'tallBunny',
    tailStyle: 'bunnyBall',
    height: 1.32,
    furLen: 0.074,
  },
  MochiCreamBunny: {
    archetype: 'bunny',
    coatTop: '#d7b58f',
    coatMid: '#ebd4b8',
    coatBot: '#fdf5e8',
    blushHex: '#f4a8a2',
    earOuterHex: '#dfc09c',
    earInnerHex: '#fbead6',
    tailHex: '#faf0e2',
    noseHex: '#e68c8c',
    eyeStyle: 'sleepy',
    earStyle: 'tallBunny',
    tailStyle: 'bunnyBall',
    height: 1.32,
    furLen: 0.072,
  },
}

export function isMochiSpecies(species: Species): species is MochiSpecies {
  return species in MOCHI_SPECS
}

const FUR_VERT = `
  varying vec3 vNormalW;
  varying vec3 vViewDir;
  varying vec3 vNormPos;
  varying vec2 vUv;

  uniform float uShellH;
  uniform float uFurLenLocal;
  uniform float uModelScale;
  uniform vec3 uSwayLocal;
  uniform float uTime;

  void main() {
    vUv = uv;
    vNormPos = position * uModelScale;

    float h = uShellH;
    float h2 = h * h;
    vec3 n = normalize(normal);
    vec3 wind = vec3(
      sin(uTime * 2.2 + vNormPos.y * 4.0) * 0.006,
      -0.012,
      cos(uTime * 1.9 + vNormPos.x * 4.0) * 0.006
    ) / max(uModelScale, 0.0001);

    vec3 displaced = position + n * (h * uFurLenLocal) + (uSwayLocal + wind) * h2;
    vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * n);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`

const FUR_FRAG = `
  varying vec3 vNormalW;
  varying vec3 vViewDir;
  varying vec3 vNormPos;
  varying vec2 vUv;

  uniform float uShellH;
  uniform float uDensity;
  uniform float uAlphaScale;
  uniform vec3 uColor;
  uniform vec3 uLightDir;
  uniform vec3 uRimColor;
  uniform float uBrightness;
  #ifdef USE_MAP
    uniform sampler2D uMap;
  #endif

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float vnoise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
          mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
          mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  void main() {
    vec3 baseCol = uColor;
    #ifdef USE_MAP
      baseCol *= texture2D(uMap, vUv).rgb;
    #endif

    vec3 N = normalize(vNormalW);
    vec3 V = normalize(vViewDir);
    vec3 L = normalize(uLightDir);
    float ndotv = abs(dot(N, V));

    float edgeMask = smoothstep(0.72, 0.06, ndotv);
    float fineStrand = vnoise(vNormPos * uDensity) * 0.65 + vnoise(vNormPos * uDensity * 2.15) * 0.35;

    float heightFade = pow(1.0 - uShellH, 1.32);
    float strandSoft = smoothstep(0.18 + uShellH * 0.40, 0.82, fineStrand);
    float fuzzyHalo = mix(0.22 * heightFade, (0.36 + 0.64 * strandSoft) * heightFade, edgeMask);
    float alpha = min(0.85, fuzzyHalo * 0.24 * uAlphaScale);
    if (alpha < 0.008) discard;

    float halfLambert = dot(N, L) * 0.5 + 0.5;
    float rimGlow = pow(1.0 - ndotv, 1.8);
    vec3 col = baseCol * (0.76 + 0.32 * halfLambert) * mix(0.96, 1.12, uShellH);
    col += mix(baseCol, uRimColor, 0.42) * rimGlow * (0.28 + 0.44 * uShellH);
    col *= uBrightness;

    gl_FragColor = vec4(col, alpha);
  }
`

const coatTexCache = new Map<string, THREE.CanvasTexture>()

function radialSpot(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, hex: string) {
  const c = new THREE.Color(hex)
  const R = Math.round(c.r * 255)
  const G = Math.round(c.g * 255)
  const B = Math.round(c.b * 255)
  const g = ctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r)
  g.addColorStop(0, `rgba(${R},${G},${B},0.98)`)
  g.addColorStop(0.55, `rgba(${R},${G},${B},0.72)`)
  g.addColorStop(1, `rgba(${R},${G},${B},0)`)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 512, 512)
}

function makeMochiCoatTexture(
  species: MochiSpecies,
  spec: MochiSpec,
  wholeColor: string,
  bodyPart?: PartColor,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const dyeKey = bodyPart ? `${bodyPart.mode}:${bodyPart.c1}:${bodyPart.c2}` : `whole:${wholeColor}`
  const cacheKey = `${species}|${dyeKey}`
  const hit = coatTexCache.get(cacheKey)
  if (hit) return hit

  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  const grad = ctx.createLinearGradient(0, 0, 0, 512)
  grad.addColorStop(0, spec.coatTop)
  grad.addColorStop(0.56, spec.coatMid)
  grad.addColorStop(0.88, spec.coatBot)
  grad.addColorStop(1, spec.coatBot)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 512, 512)

  if (spec.muzzleHex) radialSpot(ctx, 256, 358, 108, spec.muzzleHex)
  if (spec.spots) {
    for (const [cx, cy, r, hex] of spec.spots) radialSpot(ctx, cx, cy, r, hex)
  }
  if (spec.blushHex) {
    ctx.save()
    ctx.globalAlpha = 0.42
    radialSpot(ctx, 146, 352, 36, spec.blushHex)
    radialSpot(ctx, 366, 352, 36, spec.blushHex)
    ctx.restore()
  }

  // Layer user-chosen solid or gradient dye on top of the base coat while keeping patches & shading
  const hasWholeTint = wholeColor.toLowerCase() !== '#ffffff'
  if (bodyPart || hasWholeTint) {
    let dyeFill: string | CanvasGradient
    if (bodyPart && bodyPart.mode !== 'solid') {
      const g = bodyPart.mode === 'vertical'
        ? ctx.createLinearGradient(0, 0, 0, 512)
        : ctx.createLinearGradient(0, 0, 512, 0)
      g.addColorStop(0, bodyPart.c1)
      g.addColorStop(1, bodyPart.c2)
      dyeFill = g
    } else {
      dyeFill = bodyPart ? bodyPart.c1 : wholeColor
    }
    ctx.save()
    ctx.globalCompositeOperation = 'multiply'
    ctx.globalAlpha = 0.78
    ctx.fillStyle = dyeFill
    ctx.fillRect(0, 0, 512, 512)
    ctx.globalCompositeOperation = 'source-atop'
    ctx.globalAlpha = 0.28
    ctx.fillStyle = dyeFill
    ctx.fillRect(0, 0, 512, 512)
    ctx.restore()
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.userData.shared = true
  if (coatTexCache.size > 48) coatTexCache.clear()
  coatTexCache.set(cacheKey, tex)
  return tex
}

function makePartGradientTexture(c1: string, c2: string, dir: 'v' | 'h'): THREE.Texture | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const grad = dir === 'v' ? ctx.createLinearGradient(0, 0, 0, 256) : ctx.createLinearGradient(0, 0, 256, 0)
  grad.addColorStop(0, c1)
  grad.addColorStop(1, c2)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 256, 256)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function plushMaterial(color: THREE.ColorRepresentation, map: THREE.Texture | null): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    map,
    roughness: 0.9,
    sheen: 0.72,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(0xfff5e8),
  })
}

export interface FurUniformSet {
  uFurLenLocal: { value: number }
  uModelScale: { value: number }
  uDensity: { value: number }
  uAlphaScale: { value: number }
  uColor: { value: THREE.Color }
  uLightDir: { value: THREE.Vector3 }
  uRimColor: { value: THREE.Color }
  uSwayLocal: { value: THREE.Vector3 }
  uTime: { value: number }
  uBrightness: { value: number }
  uMap: { value: THREE.Texture | null }
}

function attachFurShells(
  mesh: THREE.Mesh,
  modelScale: number,
  furWorldLen: number,
  color: THREE.Color,
  map: THREE.Texture | null,
  shellCount: number,
  uniformPool: FurUniformSet[],
) {
  if (typeof document === 'undefined' || !mesh.parent) return
  const alphaScale = 28 / shellCount
  const baseUniforms: FurUniformSet = {
    uFurLenLocal: { value: furWorldLen / Math.max(modelScale, 0.0001) },
    uModelScale: { value: modelScale },
    uDensity: { value: 96.0 },
    uAlphaScale: { value: alphaScale },
    uColor: { value: color.clone() },
    uLightDir: { value: new THREE.Vector3(0.55, 0.85, 0.65).normalize() },
    uRimColor: { value: new THREE.Color(0xfff4e0) },
    uSwayLocal: { value: new THREE.Vector3() },
    uTime: { value: 0 },
    uBrightness: { value: 1.0 },
    uMap: { value: map },
  }
  uniformPool.push(baseUniforms)

  const defines: Record<string, number> = map ? { USE_MAP: 1 } : {}
  const group = new THREE.Group()
  for (let i = 1; i <= shellCount; i++) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: FUR_VERT,
      fragmentShader: FUR_FRAG,
      defines,
      uniforms: { ...baseUniforms, uShellH: { value: i / shellCount } },
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    })
    const shell = new THREE.Mesh(mesh.geometry, mat)
    shell.position.copy(mesh.position)
    shell.quaternion.copy(mesh.quaternion)
    shell.scale.copy(mesh.scale)
    shell.renderOrder = 2 + i
    shell.userData.isFurShell = true
    shell.raycast = () => {}
    group.add(shell)
  }
  mesh.parent.add(group)
}

export interface MochiBuilt {
  sculptRoot: THREE.Group
  eyes: THREE.Group[]
  ears: THREE.Object3D[]
  tailPivot: THREE.Group
  closedMouth: THREE.Object3D[]
  frame: { height: number; width: number; depth: number }
  furUniforms: FurUniformSet[]
}

export function buildMochiPetModel(species: MochiSpecies, custom: PetCustom, forWorld: boolean): MochiBuilt {
  const spec = MOCHI_SPECS[species]
  const sculptRoot = new THREE.Group()
  const wholeTint = new THREE.Color(custom.color)
  const bodyPart = custom.parts?.body
  const coatTex = makeMochiCoatTexture(species, spec, custom.color, bodyPart)

  // Balanced daifuku plush silhouette: gently chubby lower cheeks, softly tapered crown, settled base (~1.22:1)
  const geo = new THREE.SphereGeometry(0.46, 56, 42)
  const pos = geo.attributes.position
  const uv = geo.attributes.uv
  for (let i = 0; i < pos.count; i++) {
    const rawY = pos.getY(i) / 0.46
    const cheekCurve = 1 + 0.055 * Math.exp(-Math.pow((rawY + 0.24) / 0.48, 2)) - 0.045 * Math.max(0, rawY)
    const x = pos.getX(i) * 1.09 * cheekCurve
    let y = pos.getY(i) * 0.935
    const z = pos.getZ(i) * (spec.earStyle === 'integratedCat' ? 1.02 : 1.03) * cheekCurve
    if (spec.earStyle === 'integratedCat' && y > 0) {
      const eL = Math.exp(-(Math.pow((x + 0.24) / 0.21, 2) + Math.pow((z + 0.02) / 0.21, 2)))
      const eR = Math.exp(-(Math.pow((x - 0.24) / 0.21, 2) + Math.pow((z + 0.02) / 0.21, 2)))
      y += (eL + eR) * 0.165
    }
    if (y < -0.30) y = -0.30 + (y + 0.30) * 0.48
    pos.setXYZ(i, x, y, z)
    uv.setXY(i, THREE.MathUtils.clamp((x / 1.12) + 0.5, 0, 1), THREE.MathUtils.clamp((y + 0.42) / 0.98, 0, 1))
  }
  geo.computeVertexNormals()

  const bodyTint = bodyPart ? new THREE.Color(bodyPart.c1) : wholeTint
  const bodyMap = coatTex
  const bodyMatColor = bodyMap ? new THREE.Color('#ffffff') : new THREE.Color(spec.coatTop).multiply(bodyTint)

  const bodyMesh = new THREE.Mesh(geo, plushMaterial(bodyMatColor, bodyMap))
  bodyMesh.castShadow = true
  bodyMesh.receiveShadow = true
  bodyMesh.userData.dyeZone = 'body'
  sculptRoot.add(bodyMesh)

  // Separate Ears group (supports independent Ears dyeing & playful animation)
  const earPart = custom.parts?.ears
  const earColor = earPart ? new THREE.Color(earPart.c1) : new THREE.Color(spec.earOuterHex).multiply(wholeTint)
  const earMap = earPart && earPart.mode !== 'solid'
    ? makePartGradientTexture(earPart.c1, earPart.c2, earPart.mode === 'vertical' ? 'v' : 'h')
    : null
  const earOuterTint = earMap ? new THREE.Color('#ffffff') : earColor
  const earInnerMat = plushMaterial(new THREE.Color(spec.earInnerHex).multiply(wholeTint), null)

  const ears: THREE.Object3D[] = []
  const furryParts: Array<{ mesh: THREE.Mesh; color: THREE.Color; map: THREE.Texture | null; lenMult?: number }> = [
    { mesh: bodyMesh, color: bodyMatColor, map: bodyMap },
  ]

  if (spec.earStyle !== 'integratedCat') for (const sx of [-1, 1]) {
    const ep = new THREE.Group()
    if (spec.earStyle === 'roundMouse') {
      ep.position.set(sx * 0.34, 0.32, 0.03)
      ep.rotation.set(0.08, sx * -0.18, sx * -0.28)
      const outer = new THREE.Mesh(new THREE.SphereGeometry(0.195, 24, 18), plushMaterial(earOuterTint, earMap))
      outer.scale.set(1.0, 1.0, 0.42)
      outer.castShadow = true
      outer.userData.dyeZone = 'ears'
      ep.add(outer)
      furryParts.push({ mesh: outer, color: earOuterTint, map: earMap, lenMult: 0.72 })

      const inner = new THREE.Mesh(new THREE.SphereGeometry(0.132, 18, 14), earInnerMat)
      inner.scale.set(1.0, 1.0, 0.32)
      inner.position.set(0, -0.01, 0.044)
      ep.add(inner)
    } else if (spec.earStyle === 'floppyPup') {
      ep.position.set(sx * 0.43, 0.23, 0.04)
      ep.rotation.set(0.10, 0, sx * -0.34)
      const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.132, 0.22, 10, 20), plushMaterial(earOuterTint, earMap))
      ear.scale.set(1.0, 1.0, 0.58)
      ear.position.set(sx * 0.05, -0.12, 0)
      ear.castShadow = true
      ear.userData.dyeZone = 'ears'
      ep.add(ear)
      furryParts.push({ mesh: ear, color: earOuterTint, map: earMap, lenMult: 0.85 })
    } else if (spec.earStyle === 'perkyPup') {
      ep.position.set(sx * 0.30, 0.32, 0.02)
      ep.rotation.set(0.06, sx * -0.14, sx * -0.44)
      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.145, 0.25, 22), plushMaterial(earOuterTint, earMap))
      outer.scale.set(1.0, 1.0, 0.48)
      outer.position.set(0, 0.10, 0)
      outer.castShadow = true
      outer.userData.dyeZone = 'ears'
      ep.add(outer)
      furryParts.push({ mesh: outer, color: earOuterTint, map: earMap, lenMult: 0.78 })

      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.082, 0.16, 16), earInnerMat)
      inner.scale.set(1.0, 1.0, 0.34)
      inner.position.set(0, 0.09, 0.036)
      ep.add(inner)
    } else if (spec.earStyle === 'lopBunny') {
      ep.position.set(sx * 0.42, 0.26, 0.02)
      ep.rotation.set(0.12, 0, sx * -0.28)
      const earGeo = new THREE.CapsuleGeometry(0.125, 0.34, 12, 24)
      earGeo.scale(0.95, 1.0, 0.56)
      const ear = new THREE.Mesh(earGeo, plushMaterial(earOuterTint, earMap))
      ear.position.set(sx * 0.06, -0.18, 0)
      ear.castShadow = true
      ear.userData.dyeZone = 'ears'
      ep.add(ear)
      furryParts.push({ mesh: ear, color: earOuterTint, map: earMap, lenMult: 0.85 })
    } else {
      ep.position.set(sx * 0.21, 0.35, -0.02)
      ep.rotation.set(-0.04, 0, sx * -0.18)
      const outer = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.28, 12, 20), plushMaterial(earOuterTint, earMap))
      outer.scale.set(0.96, 1.0, 0.54)
      outer.position.set(0, 0.20, 0)
      outer.castShadow = true
      outer.userData.dyeZone = 'ears'
      ep.add(outer)
      furryParts.push({ mesh: outer, color: earOuterTint, map: earMap, lenMult: 0.8 })

      const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.20, 8, 14), earInnerMat)
      inner.scale.set(0.9, 1.0, 0.34)
      inner.position.set(0, 0.19, 0.038)
      ep.add(inner)
    }
    ep.userData.baseRotZ = ep.rotation.z
    sculptRoot.add(ep)
    ears.push(ep)
  }

  // Tail pivots cleanly at its hip/back attachment point
  const tailPivot = new THREE.Group()
  const tailPart = custom.parts?.tail
  const tailColor = tailPart ? new THREE.Color(tailPart.c1) : new THREE.Color(spec.tailHex).multiply(wholeTint)
  const tailMap = tailPart && tailPart.mode !== 'solid'
    ? makePartGradientTexture(tailPart.c1, tailPart.c2, tailPart.mode === 'vertical' ? 'v' : 'h')
    : null
  const tailTint = tailMap ? new THREE.Color('#ffffff') : tailColor

  if (spec.tailStyle === 'catBob') {
    tailPivot.position.set(-0.46, -0.06, -0.04)
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.18, 28, 22), plushMaterial(tailTint, tailMap))
    puff.scale.set(1.18, 0.92, 0.88)
    puff.position.set(-0.10, 0, 0)
    puff.castShadow = true
    puff.userData.dyeZone = 'tail'
    tailPivot.add(puff)
    furryParts.push({ mesh: puff, color: tailTint, map: tailMap })
  } else if (spec.tailStyle === 'mouseCurved') {
    tailPivot.position.set(-0.46, -0.13, -0.14)
    const seg1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.22, 8, 14), plushMaterial(tailTint, tailMap))
    seg1.rotation.set(0.25, 0, 1.18)
    seg1.position.set(-0.11, 0.02, -0.06)
    seg1.castShadow = true
    seg1.userData.dyeZone = 'tail'
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 12), plushMaterial(tailTint, tailMap))
    tip.position.set(-0.24, 0.08, -0.12)
    tip.castShadow = true
    tip.userData.dyeZone = 'tail'
    tailPivot.add(seg1, tip)
    furryParts.push({ mesh: seg1, color: tailTint, map: tailMap, lenMult: 0.45 })
  } else if (spec.tailStyle === 'pupPuff') {
    tailPivot.position.set(-0.45, -0.04, -0.12)
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.175, 24, 18), plushMaterial(tailTint, tailMap))
    puff.scale.set(1.06, 1.0, 0.92)
    puff.position.set(-0.09, 0.06, -0.02)
    puff.castShadow = true
    puff.userData.dyeZone = 'tail'
    tailPivot.add(puff)
    furryParts.push({ mesh: puff, color: tailTint, map: tailMap, lenMult: 1.05 })
  } else {
    tailPivot.position.set(0, -0.10, -0.44)
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.15, 24, 18), plushMaterial(tailTint, tailMap))
    puff.position.set(0, 0, -0.06)
    puff.castShadow = true
    puff.userData.dyeZone = 'tail'
    tailPivot.add(puff)
    furryParts.push({ mesh: puff, color: tailTint, map: tailMap, lenMult: 1.05 })
  }
  sculptRoot.add(tailPivot)

  // Face features centered at x = 0
  const faceZ = 0.49
  const faceMat = new THREE.MeshPhysicalMaterial({ color: 0x3b241c, roughness: 0.12, clearcoat: 1.0, clearcoatRoughness: 0.08 })
  const eyeGlintMat = new THREE.MeshBasicMaterial({ color: 0xffffff })
  const noseMat = spec.noseHex ? new THREE.MeshPhysicalMaterial({ color: spec.noseHex, roughness: 0.22, clearcoat: 0.72 }) : null
  const faceGroup = new THREE.Group()
  sculptRoot.add(faceGroup)

  const eyes: THREE.Group[] = []
  for (const [ei, ex] of ([-0.142, 0.142] as const).entries()) {
    const eg = new THREE.Group()
    eg.position.set(ex, -0.072, faceZ)
    eg.userData.bx = ex
    const useWink = spec.eyeStyle === 'winkL' && ei === 0
    const useSleepy = spec.eyeStyle === 'sleepy'
    if (useWink) {
      const wink = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.052, 8, 12), faceMat)
      wink.rotation.z = 1.15
      eg.add(wink)
    } else if (useSleepy) {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.012, 8, 16, Math.PI), faceMat)
      arc.position.y = -0.008
      eg.add(arc)
    } else {
      const open = new THREE.Mesh(new THREE.SphereGeometry(0.043, 22, 18), faceMat)
      open.scale.set(0.95, 1.08, 0.72)
      eg.add(open)
      if (spec.eyeStyle === 'starry') {
        const starHi = new THREE.Mesh(new THREE.OctahedronGeometry(0.017, 0), new THREE.MeshBasicMaterial({ color: 0xfff4aa }))
        starHi.position.set(0.012, 0.016, 0.03)
        eg.add(starHi)
      } else {
        const mainGlint = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 10), eyeGlintMat)
        mainGlint.position.set(0.012, 0.015, 0.03)
        eg.add(mainGlint)
      }
    }
    faceGroup.add(eg)
    eyes.push(eg)
  }

  if (noseMat) {
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 12), noseMat)
    nose.scale.set(1.25, 0.84, 0.72)
    nose.position.set(0, -0.068, faceZ + 0.014)
    faceGroup.add(nose)
  }

  if (spec.archetype === 'mouse') {
    const whiskerMat = new THREE.MeshStandardMaterial({ color: 0x6b584d, roughness: 0.55 })
    if (spec.earStyle !== 'integratedCat') for (const sx of [-1, 1]) {
      for (const row of [0, 1]) {
        const w = new THREE.Mesh(new THREE.CapsuleGeometry(0.0055, 0.11, 4, 8), whiskerMat)
        w.position.set(sx * 0.20, -0.088 - row * 0.032, faceZ - 0.025)
        w.rotation.set(0, sx * 0.25, Math.PI / 2 - sx * (0.14 - row * 0.22))
        faceGroup.add(w)
      }
    }
  }

  const closedMouth: THREE.Object3D[] = []
  const mouthGroup = new THREE.Group()
  for (const mx of [-0.028, 0.028]) {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.0105, 8, 16, Math.PI * 0.9), faceMat)
    arc.position.set(mx, -0.106, faceZ + 0.008)
    arc.rotation.z = Math.PI * 1.05
    mouthGroup.add(arc)
  }
  faceGroup.add(mouthGroup)
  closedMouth.push(mouthGroup)

  // Ground y = 0 while keeping body center on x = 0, z = 0
  sculptRoot.updateMatrixWorld(true)
  const bb = new THREE.Box3().setFromObject(sculptRoot)
  const bodyBox = new THREE.Box3().setFromObject(bodyMesh)
  const sz = bb.getSize(new THREE.Vector3())
  const bodyCenter = bodyBox.getCenter(new THREE.Vector3())
  const modelScale = Math.min(spec.height / (sz.y || 1), 1.65 / (sz.x || 1))
  sculptRoot.scale.setScalar(modelScale)
  sculptRoot.position.set(-bodyCenter.x * modelScale, -bb.min.y * modelScale, -bodyCenter.z * modelScale)

  const furUniforms: FurUniformSet[] = []
  const shellCount = forWorld ? 10 : 20
  for (const part of furryParts) {
    attachFurShells(part.mesh, modelScale, spec.furLen * (part.lenMult ?? 1), part.color, part.map, shellCount, furUniforms)
  }

  const frame = {
    height: sz.y * modelScale,
    width: sz.x * modelScale,
    depth: sz.z * modelScale,
  }

  return { sculptRoot, eyes, ears, tailPivot, closedMouth, frame, furUniforms }
}
