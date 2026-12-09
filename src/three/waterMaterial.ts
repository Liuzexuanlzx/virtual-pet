import * as THREE from 'three'

type StorybookWaterOptions = {
  tint: THREE.ColorRepresentation
  highlight: THREE.ColorRepresentation
  detailRepeat?: [number, number]
}

type ShaderLike = {
  uniforms: Record<string, { value: unknown }>
  vertexShader: string
  fragmentShader: string
}

/**
 * Adds a stylized Fresnel wash and a second, slower texture layer while
 * preserving MeshStandardMaterial lighting, shadows and existing physics.
 */
export function applyStorybookWater(
  material: THREE.MeshStandardMaterial,
  options: StorybookWaterOptions,
) {
  const tint = new THREE.Color(options.tint)
  const highlight = new THREE.Color(options.highlight)
  const detailMap = material.roughnessMap?.clone()
  if (detailMap) {
    detailMap.repeat.multiply(new THREE.Vector2(...(options.detailRepeat ?? [2.4, 3.1])))
    detailMap.needsUpdate = true
    material.roughnessMap = detailMap
    material.userData.detailWaterMap = detailMap
  }

  const shaderState: { shader: ShaderLike | null } = { shader: null }
  material.onBeforeCompile = shader => {
    shaderState.shader = shader
    shader.uniforms.uStorybookWaterTime = { value: 0 }
    shader.uniforms.uStorybookWaterTint = { value: tint }
    shader.uniforms.uStorybookWaterHighlight = { value: highlight }
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vStorybookWaterWorld;\nvarying vec3 vStorybookWaterNormal;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvStorybookWaterWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvStorybookWaterNormal = normalize(mat3(modelMatrix) * objectNormal);`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vStorybookWaterWorld;\nvarying vec3 vStorybookWaterNormal;\nuniform float uStorybookWaterTime;\nuniform vec3 uStorybookWaterTint;\nuniform vec3 uStorybookWaterHighlight;`,
      )
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>\nvec3 storybookNormal = normalize(vStorybookWaterNormal);\nif (!gl_FrontFacing) storybookNormal = -storybookNormal;\nvec3 storybookView = normalize(cameraPosition - vStorybookWaterWorld);\nfloat storybookFresnel = pow(1.0 - clamp(dot(storybookNormal, storybookView), 0.0, 1.0), 2.35);\nfloat storybookWaveA = sin(vStorybookWaterWorld.x * 1.45 + vStorybookWaterWorld.z * 0.62 + uStorybookWaterTime * 0.72);\nfloat storybookWaveB = sin(vStorybookWaterWorld.z * 1.9 - vStorybookWaterWorld.x * 0.41 + uStorybookWaterTime * 0.44);\nfloat storybookSparkle = smoothstep(0.72, 1.0, storybookWaveA * 0.55 + storybookWaveB * 0.45);\ngl_FragColor.rgb = mix(gl_FragColor.rgb, uStorybookWaterTint, 0.12 + storybookFresnel * 0.28);\ngl_FragColor.rgb += uStorybookWaterHighlight * (storybookFresnel * 0.12 + storybookSparkle * 0.035);`,
      )
  }
  material.customProgramCacheKey = () => 'storybook-water-v1'
  material.userData.preservePbr = true
  material.userData.storybookWater = true
  material.userData.updateWater = (elapsed: number) => {
    if (shaderState.shader) shaderState.shader.uniforms.uStorybookWaterTime.value = elapsed
    if (detailMap) {
      detailMap.offset.x = -elapsed * 0.006
      detailMap.offset.y = elapsed * 0.013
    }
  }
  material.needsUpdate = true
  return material
}
