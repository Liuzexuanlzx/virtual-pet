import * as T from 'three'
import { animatePoint, bounds, headSideOf, movementFacing, trace, type Animal } from '../lib/doodle'
import { createEcosystem, inParkPond, meadowGrass, parkPond, speciesLabel, stepEcosystem, syncEcosystem, type ParkMeal } from '../lib/doodle-ecosystem'

export type DoodleLayout = {
  terrainHeight: (x: number, z: number) => number
  water: { x: number; z: number; rx: number; rz: number; y: number }
  land: { x: number; z: number; width: number; depth: number }
}
export type ModelLayer = (scene: T.Object3D, camera: T.Camera, layout: DoodleLayout) => {
  update: (time: number, dt: number) => void
  dispose: () => void
}

export function createDoodleResidents(scene: T.Object3D, camera: T.Camera, layout: DoodleLayout, landOnly = false) {
  const world = createEcosystem()
  const root = new T.Group()
  scene.add(root)
  const sprites = new Map<string, ReturnType<typeof createSprite>>()
  const water = layout.water
  const land = layout.land
  const place = (x: number, y: number) => {
    const lateral = Math.max(0, (x - 473) / (parkPond.x - 473))
    const blend = T.MathUtils.smoothstep(x, 473, parkPond.x - parkPond.width * 0.75)
    const leftEdge = water.x - water.rx
    return {
      x: x <= 473
        ? land.x + (x - 149) / 324 * land.width
        : T.MathUtils.lerp(land.x + land.width, leftEdge, Math.min(1, lateral * 3))
          + Math.max(0, lateral - 1 / 3) * 1.5 * water.rx,
      z: T.MathUtils.lerp(land.z + (y - 334) / 131 * land.depth, water.z + (y - parkPond.y) / parkPond.height * water.rz, blend),
    }
  }
  const grassGeometry = new T.ConeGeometry(0.13, 0.28, 5)
  const grassMaterial = new T.MeshStandardMaterial({ color: '#657b39', roughness: 1 })
  const patches = (landOnly ? [] : meadowGrass).map(point => {
    const { x, z } = place(point.x, point.y)
    const patch = new T.Mesh(grassGeometry, grassMaterial)
    patch.position.set(x, layout.terrainHeight(x, z) + 0.1, z)
    root.add(patch)
    return patch
  })
  const screenRight = new T.Vector3()
  const shadowCanvas = document.createElement('canvas')
  shadowCanvas.width = shadowCanvas.height = 64
  const shadowCtx = shadowCanvas.getContext('2d')!
  const falloff = shadowCtx.createRadialGradient(32, 32, 0, 32, 32, 32)
  falloff.addColorStop(0, '#3830266b')
  falloff.addColorStop(1, '#38302600')
  shadowCtx.fillStyle = falloff
  shadowCtx.fillRect(0, 0, 64, 64)
  const shadowTexture = new T.CanvasTexture(shadowCanvas)
  shadowTexture.colorSpace = T.SRGBColorSpace
  const shadowGeometry = new T.PlaneGeometry(1, 1)
  const shadowMaterial = new T.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1 })
  let time = 0
  let translate = (text: string) => text
  let handleMeal: (meal: ParkMeal) => boolean = () => false
  function createSprite(animal: Animal, title: string) {
    const box = bounds(animal.strokes)
    const canvas = document.createElement('canvas')
    const longestSide = Math.max(box.height, box.width, 1)
    const inkWidth = Math.max(5, longestSide * 0.042)
    const padding = Math.max(22, Math.ceil(longestSide * 0.09))
    canvas.width = Math.ceil(box.width + padding * 2)
    canvas.height = Math.ceil(box.height + padding * 2)
    const ctx = canvas.getContext('2d')!
    const texture = new T.CanvasTexture(canvas)
    texture.colorSpace = T.SRGBColorSpace
    const art = new T.Sprite(new T.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }))
    art.center.set(0.5, padding / canvas.height)
    const name = document.createElement('canvas')
    name.width = 448
    name.height = 64
    const labelCtx = name.getContext('2d')!
    const labelTexture = new T.CanvasTexture(name)
    labelTexture.colorSpace = T.SRGBColorSpace
    const label = new T.Sprite(new T.SpriteMaterial({ map: labelTexture, transparent: true, depthWrite: false, toneMapped: false }))
    label.center.set(0.5, 0)
    const shadow = new T.Mesh(shadowGeometry, shadowMaterial)
    shadow.rotation.x = -Math.PI / 2
    root.add(shadow, art, label)
    let lastLabel = ''
    const labelText = (text: string) => {
      if (text === lastLabel) return
      lastLabel = text
      labelCtx.clearRect(0, 0, name.width, name.height)
      labelCtx.font = '600 39px system-ui, sans-serif'
      labelCtx.textAlign = 'center'
      labelCtx.textBaseline = 'middle'
      const width = Math.min(name.width - 4, labelCtx.measureText(text).width + 35)
      labelCtx.beginPath()
      labelCtx.roundRect((name.width - width) / 2, 4, width, 56, 23)
      labelCtx.fillStyle = '#fffbf6'
      labelCtx.fill()
      labelCtx.lineWidth = 2
      labelCtx.strokeStyle = '#b9a2cf'
      labelCtx.stroke()
      labelCtx.fillStyle = '#3c2b50'
      labelCtx.fillText(text, name.width / 2, 32, width - 24)
      labelTexture.needsUpdate = true
    }
    labelText(title)
    return {
      animal, title, art, label, shadow, box, ctx, texture, labelText, canvas, longestSide, inkWidth, padding,
      ink: animal.strokes.map(stroke => ({
        ...stroke,
        color: new T.Color(stroke.color).multiplyScalar(0.46).getStyle(),
      })),
      outline: animal.strokes.map(stroke => ({ ...stroke, color: '#fff7e7' })),
      head: headSideOf(animal.strokes, animal.rig),
      dispose() {
        root.remove(shadow, art, label)
        texture.dispose()
        labelTexture.dispose()
        art.material.dispose()
        label.material.dispose()
      },
    }
  }

  return {
    sync(animals: Animal[], localize: (text: string) => string, onMeal: (meal: ParkMeal) => boolean) {
      handleMeal = onMeal
      translate = localize
      syncEcosystem(world, animals, time)
      const byId = new Map(animals.map(animal => [animal.id, animal]))
      for (const [id, sprite] of sprites) {
        const animal = byId.get(id)
        if (animal && world.residents.has(id)) continue
        sprite.dispose()
        sprites.delete(id)
      }
      for (const animal of animals) {
        if (!world.residents.has(animal.id)) continue
        const existing = sprites.get(animal.id)
        const title = animal.name ?? translate(speciesLabel[world.residents.get(animal.id)!.kind])
        if (existing?.animal === animal && existing.title === title) continue
        existing?.dispose()
        sprites.set(animal.id, createSprite(animal, title))
      }
    },
    update(nextTime: number, dt: number) {
      time = nextTime
      if (dt > 0) stepEcosystem(world, time, dt, handleMeal)
      camera.updateMatrixWorld()
      screenRight.setFromMatrixColumn(camera.matrixWorld, 0)
      patches.forEach((patch, index) => { patch.scale.y = time < world.growingUntil[index] ? 0.23 : 1 })
      for (const [id, sprite] of sprites) {
        const resident = world.residents.get(id)
        const { art, label, shadow, canvas, ctx, box, animal, head, texture, title, longestSide, inkWidth, padding } = sprite
        art.visible = label.visible = !!resident
        if (!resident) {
          shadow.visible = false
          continue
        }
        const fish = resident.kind === 'fish'
        const swimming = !landOnly && (fish || (resident.kind === 'duck' && inParkPond(resident.position)))
        const { x, z } = fish && swimming ? {
          x: water.x + (resident.position.x - parkPond.x) / parkPond.width * water.rx,
          z: water.z + (resident.position.y - parkPond.y) / parkPond.height * water.rz,
        } : place(landOnly ? Math.min(resident.position.x, 473) : resident.position.x, resident.position.y)
        const y = swimming ? Math.max(water.y, layout.terrainHeight(x, z)) + 0.055 : layout.terrainHeight(x, z)
        const scale = (fish ? 0.6888 : 0.8774) / longestSide
        shadow.visible = !swimming
        shadow.position.set(x, y + 0.025, z)
        shadow.scale.set(Math.max(0.35, box.width * scale), 0.38, 1)
        const facing = movementFacing(head, resident.facing * (screenRight.x < 0 ? -1 : 1))
        art.position.set(x, y + (swimming ? 0.05 : 0.12), z)
        art.scale.set(canvas.width * scale, canvas.height * scale, 1)
        label.position.set(x, art.position.y + box.height * scale + 0.10, z)
        label.scale.set(2.8, 0.4, 1)
        sprite.labelText(time < resident.grazedUntil ? title + ' \u00b7 ' + translate('Eating') : title)
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        ctx.translate(canvas.width / 2, padding)
        ctx.scale(facing, 1)
        ctx.translate(-(box.left + box.width / 2), -box.top)
        const deform = (point: { x: number; y: number }) =>
          time === 0 ? point : animatePoint(point, animal.rig, time + resident.phase)
        trace(ctx, sprite.outline, deform, inkWidth * 1.8)
        trace(ctx, sprite.ink, deform, inkWidth)
        texture.needsUpdate = true
      }
    },
    dispose() {
      sprites.forEach(sprite => sprite.dispose())
      root.removeFromParent()
      grassGeometry.dispose()
      grassMaterial.dispose()
      shadowGeometry.dispose()
      shadowMaterial.dispose()
      shadowTexture.dispose()
    },
  }
}
