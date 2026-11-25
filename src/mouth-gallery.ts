import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { GLB_SPECIES } from './three/pet'
import { SPECIES_DEFAULT_COLOR, type Species } from './types/pet'
for (const species of Object.keys(SPECIES_DEFAULT_COLOR) as Species[]) {
  const article = document.createElement('article'), canvas = document.createElement('canvas')
  article.append(canvas, document.createTextNode(species)); document.querySelector('main')!.append(article)
  const r = new T.WebGLRenderer({canvas, antialias:true, alpha:true}); r.setSize(260,260,false); r.setPixelRatio(1.5)
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(36,1,0.01,100)
  scene.add(new T.HemisphereLight(0xffffff,0xa9a0a0,2.8)); const sun = new T.DirectionalLight(0xffffff,3); sun.position.set(3,5,4);scene.add(sun)
  const gltf = await new GLTFLoader().loadAsync(`/models/open-mouth/${species}.mouth.glb`)
  const model = gltf.scene; model.rotation.y = GLB_SPECIES[species]?.defaultRotationY ?? 0.12; scene.add(model)
  const bb = new T.Box3().setFromObject(model), size = bb.getSize(new T.Vector3()), center = bb.getCenter(new T.Vector3())
  camera.position.set(center.x,center.y + size.y * 0.06,center.z + Math.max(size.y,size.x) * 2.1);camera.lookAt(center);r.render(scene,camera)
}
