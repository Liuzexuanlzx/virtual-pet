import * as THREE from 'three'

export type FoodType = 'fish' | 'apple' | 'biscuit'

export interface MealRig {
  group: THREE.Group
  foodPivot: THREE.Group
  sparks: Array<{ mesh: THREE.Mesh; baseX: number; baseZ: number; phase: number; speed: number; isHeart: boolean }>
  dispose: () => void
}

function buildFoodProp(type: FoodType): THREE.Group {
  const g = new THREE.Group()
  if (type === 'fish') {
    const bodyMat = new THREE.MeshPhysicalMaterial({ color: '#79c2d6', roughness: 0.35, clearcoat: 0.45 })
    const bellyMat = new THREE.MeshStandardMaterial({ color: '#eef8f6', roughness: 0.55 })
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#243f50', roughness: 0.2 })

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.088, 22, 16), bodyMat)
    body.scale.set(1.38, 0.58, 0.72)
    body.castShadow = true
    g.add(body)

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 12), bellyMat)
    belly.scale.set(1.22, 0.36, 0.68)
    belly.position.set(-0.01, -0.018, 0.01)
    g.add(belly)

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.085, 12), bodyMat)
    tail.rotation.z = -Math.PI / 2
    tail.scale.set(0.35, 1, 1)
    tail.position.set(0.135, 0.004, 0)
    tail.castShadow = true
    g.add(tail)

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), eyeMat)
    eye.position.set(-0.068, 0.015, 0.048)
    g.add(eye)
  } else if (type === 'apple') {
    const skinMat = new THREE.MeshPhysicalMaterial({ color: '#e25d47', roughness: 0.25, clearcoat: 0.65, clearcoatRoughness: 0.14 })
    const stemMat = new THREE.MeshStandardMaterial({ color: '#6b4b35', roughness: 0.8 })
    const leafMat = new THREE.MeshStandardMaterial({ color: '#7faa5c', roughness: 0.6 })
    const sliceMat = new THREE.MeshStandardMaterial({ color: '#fff3d6', roughness: 0.65 })

    const apple = new THREE.Mesh(new THREE.SphereGeometry(0.078, 22, 18), skinMat)
    apple.scale.set(1.06, 0.94, 1.04)
    apple.position.set(-0.02, 0.02, 0)
    apple.castShadow = true
    g.add(apple)

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.045, 8), stemMat)
    stem.position.set(-0.02, 0.095, 0)
    stem.rotation.z = 0.18
    g.add(stem)

    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), leafMat)
    leaf.scale.set(1.4, 0.35, 0.72)
    leaf.position.set(0.012, 0.095, 0.008)
    leaf.rotation.z = -0.35
    g.add(leaf)

    // Crisp cut slice tucked beside the apple
    const slice = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.022, 16, 1, false, 0, Math.PI), sliceMat)
    slice.position.set(0.068, 0.002, 0.03)
    slice.rotation.set(0.35, 0.6, -0.4)
    slice.castShadow = true
    g.add(slice)
  } else {
    const doughMat = new THREE.MeshStandardMaterial({ color: '#e5b268', roughness: 0.78 })
    const chipMat = new THREE.MeshStandardMaterial({ color: '#5c3c29', roughness: 0.5 })
    const offsets: Array<[number, number, number, number]> = [
      [-0.03, 0.0, 0.01, 0.14],
      [0.04, 0.024, -0.02, -0.22],
      [-0.01, 0.048, 0.015, 0.08],
    ]
    for (const [x, y, z, tilt] of offsets) {
      const cookie = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.024, 20), doughMat)
      cookie.position.set(x, y, z)
      cookie.rotation.z = tilt
      cookie.castShadow = true
      g.add(cookie)
      for (const [cx, cz] of [[-0.024, 0.02], [0.026, 0.012], [0.0, -0.028]] as const) {
        const chip = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), chipMat)
        chip.position.set(x + cx, y + 0.013, z + cz)
        g.add(chip)
      }
    }
  }
  return g
}

/** Build a cozy 3D ceramic meal bowl with food props and floating nibble/heart particles. */
export function createMealStage(type: FoodType, distanceZ: number): MealRig {
  const group = new THREE.Group()
  group.position.set(0, 0, distanceZ)

  const bowlOuterMat = new THREE.MeshPhysicalMaterial({ color: '#f6efe4', roughness: 0.35, clearcoat: 0.45 })
  const bowlRimMat = new THREE.MeshPhysicalMaterial({ color: '#d48462', roughness: 0.38, clearcoat: 0.4 })
  const bowlInnerMat = new THREE.MeshStandardMaterial({ color: '#e9dcc9', roughness: 0.75 })

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.175, 0.105, 32), bowlOuterMat)
  base.position.y = 0.0525
  base.castShadow = true
  base.receiveShadow = true
  group.add(base)

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.022, 12, 36), bowlRimMat)
  rim.rotation.x = Math.PI / 2
  rim.position.y = 0.102
  rim.castShadow = true
  group.add(rim)

  const bed = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.18, 0.02, 28), bowlInnerMat)
  bed.position.y = 0.078
  bed.receiveShadow = true
  group.add(bed)

  const foodPivot = new THREE.Group()
  foodPivot.position.set(0, 0.105, 0)
  foodPivot.add(buildFoodProp(type))
  group.add(foodPivot)

  const crumbHex = type === 'fish' ? '#9ed8e6' : type === 'apple' ? '#f48670' : '#f0c47a'
  const crumbMat = new THREE.MeshBasicMaterial({ color: crumbHex, transparent: true, opacity: 0 })
  const heartMat = new THREE.MeshBasicMaterial({ color: '#eb7d73', transparent: true, opacity: 0 })
  const sparks: MealRig['sparks'] = []

  const heartShape = new THREE.Shape()
  heartShape.moveTo(0, 0.015)
  heartShape.bezierCurveTo(0, 0.032, -0.028, 0.032, -0.028, 0.01)
  heartShape.bezierCurveTo(-0.028, -0.012, 0, -0.022, 0, -0.036)
  heartShape.bezierCurveTo(0, -0.022, 0.028, -0.012, 0.028, 0.01)
  heartShape.bezierCurveTo(0.028, 0.032, 0, 0.032, 0, 0.015)
  const heartGeo = new THREE.ExtrudeGeometry(heartShape, { depth: 0.012, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 })

  for (let i = 0; i < 6; i++) {
    const isHeart = i >= 4
    const mesh = new THREE.Mesh(
      isHeart ? heartGeo : new THREE.SphereGeometry(0.018, 8, 6),
      (isHeart ? heartMat : crumbMat).clone(),
    )
    mesh.visible = false
    group.add(mesh)
    const ang = (i / 6) * Math.PI * 2
    sparks.push({
      mesh,
      baseX: Math.cos(ang) * (isHeart ? 0.16 : 0.11),
      baseZ: Math.sin(ang) * (isHeart ? 0.10 : 0.08),
      phase: i * 0.28,
      speed: isHeart ? 0.65 : 1.35,
      isHeart,
    })
  }

  const dispose = () => {
    group.traverse(obj => {
      const m = obj as THREE.Mesh
      if (!m.isMesh) return
      m.geometry.dispose()
      const mats = Array.isArray(m.material) ? m.material : [m.material]
      mats.forEach(mat => mat.dispose())
    })
  }

  return { group, foodPivot, sparks, dispose }
}
