import { useEffect, useRef } from 'react'
import * as T from 'three'

export type PlayPlace = 'garden' | 'room' | 'lake' | 'greenhouse' | 'terrace'
export const PLAY_PLACES: { id: PlayPlace; name: string; detail: string; mood: string; colors: string }[] = [
  { id: 'garden', name: 'Sunny Garden', detail: 'Flowers, fountains & a little sunshine', mood: 'A sunny afternoon', colors: '#c2d9ae,#7f9d64' },
  { id: 'room', name: 'Cozy Corner', detail: 'Warm wood & a soft place to land', mood: 'Home, sweet home', colors: '#ecd2ac,#bc8f66' },
  { id: 'lake', name: 'Lakeside Camp', detail: 'Still water & a tiny adventure', mood: 'A breath of fresh air', colors: '#b7dce2,#789e8a' },
  { id: 'greenhouse', name: 'Glasshouse', detail: 'Little blooms under a glass roof', mood: 'A slower kind of afternoon', colors: '#d9e7cc,#a8bb88' },
  { id: 'terrace', name: 'Starlit Terrace', detail: 'Lanterns, moonlight & good company', mood: 'One more moment together', colors: '#9dabc9,#4c5b7d' },
]

/** Original geometric scenery, rendered once per size/place change, with no animation loop. */
export default function PlayBackdrop({ place }: { place: PlayPlace }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    let r: T.WebGLRenderer
    try {
      r = new T.WebGLRenderer({canvas, antialias: true})
    } catch {
      canvas.hidden = true
      return
    }
    r.setPixelRatio(Math.min(devicePixelRatio, 2))
    r.outputColorSpace = T.SRGBColorSpace
    r.toneMapping = T.ACESFilmicToneMapping
    r.toneMappingExposure = place === 'terrace' ? 1.2 : 1.35
    r.shadowMap.enabled = true
    const scene = new T.Scene()
    const night = place === 'terrace'
    scene.background = new T.Color(night ? '#8995b8' : place === 'room' ? '#eadbc5' : place === 'lake' || place === 'garden' ? '#c2e1e8' : '#e6eddc')
    scene.fog = new T.Fog(scene.background, 13, 35)
    const camera = new T.PerspectiveCamera(43, 1, 0.1, 80)
    camera.position.set(0, 3.0, 9.5); camera.lookAt(0, 1.5, -2)
    scene.add(new T.HemisphereLight(night ? '#b9c9ee' : '#fff5df', night ? '#636c87' : '#abb99a', 2))
    const sun = new T.DirectionalLight(night ? '#dfdfef' : '#fff0cf', night ? 2 : 3)
    sun.position.set(-5, 9, 5); sun.castShadow = true; sun.shadow.mapSize.set(1024,1024)
    sun.shadow.camera.left = sun.shadow.camera.bottom = -12; sun.shadow.camera.right = sun.shadow.camera.top = 12
    scene.add(sun)
    const materials: T.Material[] = []
    const mat = (color: string, glow = false) => {
      const m = new T.MeshStandardMaterial({color, roughness:0.85, ...(glow ? {emissive:color, emissiveIntensity:0.8} : {})})
      materials.push(m); return m
    }
    const leaf = mat('#8da976'), darkLeaf = mat('#698968'), wood = mat('#b18b68'), cream = mat('#f1dfbc'), stone = mat('#c9c6b4'), pink = mat('#e7b2a5')
    const add = (geo: T.BufferGeometry, material: T.Material, x: number,y: number,z: number) => {
      const mesh = new T.Mesh(geo,material); mesh.position.set(x,y,z); mesh.castShadow = true; mesh.receiveShadow = true; scene.add(mesh); return mesh
    }
    const box = (x:number,y:number,z:number,w:number,h:number,d:number,m:T.Material) => add(new T.BoxGeometry(w,h,d),m,x,y,z)
    const ball = (x:number,y:number,z:number,s:number,m:T.Material) => add(new T.SphereGeometry(s,24,16),m,x,y,z)
    const beam = (a:T.Vector3,b:T.Vector3,width:number,m:T.Material) => {
      const mesh=add(new T.CylinderGeometry(width,width,a.distanceTo(b),10),m,0,0,0)
      mesh.position.copy(a).add(b).multiplyScalar(0.5); mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.clone().sub(a).normalize())
    }
    const tree = (x:number,z:number,s=1) => {
      add(new T.CylinderGeometry(0.10*s,0.16*s,2*s,12),wood,x,s,z)
      for (const [dx,dy,dz] of [[0,2.5,0],[-0.45,2.1,0.1],[0.48,2.2,0]]) ball(x+dx*s,dy*s,z+dz*s,0.85*s,leaf)
    }
    const pot = (x:number,z:number,s=1) => {
      add(new T.CylinderGeometry(.28*s,.2*s,.42*s,20),pink,x,.21*s,z)
      for(let i=0;i<5;i++) {
        const a=i*2.4; const stem = new T.Vector3(x+Math.cos(a)*.16*s,(.7+i*.07)*s,z+Math.sin(a)*.16*s)
        beam(new T.Vector3(x,.35*s,z),stem,.018*s,darkLeaf)
        const l=ball(stem.x,stem.y,stem.z,.22*s,leaf);l.scale.set(.65,1.3,.6);l.rotation.z=Math.sin(a)*.6
      }
    }
    box(0,-.15,-3,40,.3,40,mat(night?'#9f9eae':'#b7c79b'))
    if (place === 'garden') {
      const path = mat('#e6d5b4'), water = mat('#a6d3d0'), fence = mat('#ece4cb')
      // Trees frame the open foreground where the two pets play.
      tree(-5,-2.8,1.4);tree(5.4,-4,1.5);tree(-8,-9,1.7)
      for(let i=0;i<9;i++) {
        const shrub=ball(-8+i*2,.45,-8,1.15,i%2?leaf:darkLeaf);shrub.scale.y=.7
      }
      for(let i=0;i<9;i++)box(-7+i*1.75,.04,-5.3,.95,.07,1.1,path)
      for(const x of [-7,7])for(let i=0;i<6;i++) {
        box(x,.68,-6+i*.6,.1,1.3,.1,fence)
      }
      for(const x of [-7,7])box(x,.85,-4.5,.08,.1,4,fence)
      // Tiered fountain with a shallow pool and a small water jet.
      add(new T.CylinderGeometry(1.25,1.35,.22,48),stone,0,.11,-6.5)
      add(new T.CylinderGeometry(1.1,1.1,.025,48),water,0,.24,-6.5)
      add(new T.CylinderGeometry(.12,.22,.8,24),cream,0,.55,-6.5)
      add(new T.CylinderGeometry(.52,.25,.17,40),cream,0,.96,-6.5)
      add(new T.CylinderGeometry(.43,.43,.025,40),water,0,1.055,-6.5)
      beam(new T.Vector3(0,1.04,-6.5),new T.Vector3(0,1.6,-6.5),.025,water)
      ball(0,1.61,-6.5,.06,water)
      // Petal clusters and low borders add detail without filling the play area.
      for(const side of [-1,1])for(let i=0;i<8;i++) {
        const x=side*(3.7+(i%3)*.5),z=-3.7+Math.floor(i/3)*.7,y=.45+(i%2)*.15
        beam(new T.Vector3(x,.03,z),new T.Vector3(x,y,z),.02,darkLeaf)
        for(let p=0;p<5;p++){const a=p*Math.PI*2/5;ball(x+Math.cos(a)*.1,y+Math.sin(a)*.1,z,.085,i%2?pink:cream)}
        ball(x,y,z+.06,.055,mat('#ddbc73'))
      }
      for(const x of [-4.8,4.8]) {
        const b=ball(x,.12,-.4,.52,leaf);b.scale.set(1,.5,.7)
      }
      box(3.8,.62,-6,2,.14,.55,wood)
      box(3.8,1,-6.23,2,.6,.1,wood)
      for(const x of [3,4.6])box(x,.28,-6,.1,.6,.4,wood)
    } else if (place === 'room') {
      const wall=mat('#ead8be'), floor=mat('#c5a17c'), fabric=mat('#d3c1a7'), rug=mat('#e9decb'), sky=mat('#c1dce0'), trim=mat('#f3ead5')
      box(0,2.65,-6,15,5.3,.18,wall)
      box(-7.2,2.65,-1.5,.18,5.3,9,wall)
      box(0,.015,-2,15,.08,18,floor)
      for(let i=-10;i<=10;i++)box(i*.65,.061,-2,.015,.008,18,wood)
      for(let z=-6;z<=6;z+=1.8)box(0,.063,z,15,.008,.012,wood)
      box(0,.16,-5.85,14,.22,.1,wood)
      // Inset window, crossbars and soft curtains.
      box(-3.9,3.1,-5.85,2.7,2.6,.15,wood)
      box(-3.9,3.1,-5.74,2.45,2.35,.06,sky)
      for(const x of [-4.55,-3.25])ball(x,2.65,-5.67,.5,leaf)
      box(-3.9,3.1,-5.58,.065,2.35,.09,trim)
      box(-3.9,3.1,-5.58,2.45,.065,.09,trim)
      box(-3.9,1.83,-5.5,3,.13,.55,wood)
      for(const side of [-1,1])for(let i=0;i<4;i++){
        const curtain=add(new T.CylinderGeometry(.11,.15,2.8,16),trim,-3.9+side*(1.35+i*.12),3.1,-5.5)
        curtain.scale.z=.5
      }
      // Low sofa and cushions sit behind the pets.
      box(.3,.55,-4.5,3.7,.65,1.1,fabric)
      box(.3,1.05,-4.95,3.7,1.05,.3,fabric)
      for(const x of [-1.5,2.1])box(x,.85,-4.5,.35,.9,1.1,fabric)
      for(const x of [-.6,1.1]){const cushion=ball(x,1,-4.6,.42,pink);cushion.scale.set(1,1,.4)}
      for(const x of [-1,1.6])box(x,.17,-4.5,.12,.3,.8,wood)
      const carpet=add(new T.CylinderGeometry(3,3,.025,64),rug,0,.08,.3);carpet.scale.z=.68
      pot(4.6,-4,2)
      // Reading lamp and a small shelf with books and a pot.
      add(new T.CylinderGeometry(.4,.42,.07,32),wood,-5,.1,-3)
      add(new T.CylinderGeometry(.035,.035,2.1,16),wood,-5,1.15,-3)
      add(new T.ConeGeometry(.65,.7,32,1,true),cream,-5,2.4,-3)
      ball(-5,2.15,-3,.12,mat('#ffe6b7',true))
      box(4.2,2.7,-5.7,2.4,.12,.45,wood)
      for(let i=0;i<5;i++)box(3.45+i*.2,3,-5.67,.14,.5+(i%2)*.1,.24,i%2?leaf:pink)
      const art=box(.4,3.15,-5.78,1.5,1.1,.1,wood)
      box(art.position.x,3.15,-5.7,1.28,.88,.04,trim)
      const print=ball(.4,3.15,-5.65,.29,leaf);print.scale.z=.08
    } else if (place === 'lake') {
      box(0,-.03,-8,35,.08,9,mat('#85bdc5'))
      for(let i=0;i<12;i++) box(-7+i*1.25,.025,-6.2-(i%3)*1.7,.6,.008,.025,mat('#cee6df'))
      for(let i=0;i<5;i++) {const hill=ball(-11+i*5,.1,-15,4.2,mat(i%2?'#9ebca6':'#8baa9b'));hill.scale.y=.6}
      tree(-4.8,-2,1.3);tree(5.5,-5,1.5);tree(-7,-7,1.5)
      const tent = add(new T.ConeGeometry(1.25,1.8,3),mat('#dcaf79'),1.5,.9,-5)
      tent.rotation.y=Math.PI/6
      const door = add(new T.ConeGeometry(.53,1.25,3),mat('#715f50'),1.5,.64,-4.43);door.rotation.y=Math.PI/6
      for(let i=0;i<8;i++) box(-3.6+i*.23,.04,-4,.2,.08,1.7,wood)
      for(const x of [-3.65,-1.85]) add(new T.CylinderGeometry(.05,.05,.7,12),wood,x,.2,-4.7)
      for(const x of [-5,5]) for(let i=0;i<4;i++) {const rock=ball(x+i*.27,.05,-.7+i*.25,.28,stone);rock.scale.y=.55}
      pot(-4,-1,.75)
    } else if (place === 'greenhouse') {
      box(0,-.02,-2,13,.07,15,mat('#e4d9bd'))
      for(let i=-6;i<=6;i++)box(i,.025,-3,.015,.01,14,cream)
      for(let i=-7;i<=3;i++)box(0,.027,i,13,.01,.015,cream)
      const frame = mat('#e7e1cc')
      for(const x of [-5,5])for(const z of [-6,-3,0]) {
        beam(new T.Vector3(x,0,z),new T.Vector3(x,4,z),.06,frame)
        beam(new T.Vector3(x,4,z),new T.Vector3(0,5.8,z),.06,frame)
      }
      for(const y of [1.5,4]) beam(new T.Vector3(-5,y,-6),new T.Vector3(5,y,-6),.055,frame)
      for(const x of [-2.5,0,2.5])beam(new T.Vector3(x,0,-6),new T.Vector3(x,4.8,-6),.045,frame)
      beam(new T.Vector3(0,5.8,-6),new T.Vector3(0,5.8,1),.07,frame)
      for(const x of [-4.2,4.2]) {
        box(x,.65,-3,1.2,.12,3.8,wood)
        for(const z of [-4.4,-2])box(x,.3,z,.12,.7,.12,wood)
        for(let i=0;i<5;i++)pot(x,-4.4+i*.75,.85)
      }
      tree(-6,-8,1.7);tree(6,-8,1.8)
      for(const x of [-3.4,3.6])pot(x,-.4,1.4)
      for(let i=0;i<7;i++) {
        const flower=ball(-3+i*.95,1.05,-5,.17,i%2?pink:cream)
        beam(new T.Vector3(flower.position.x,.2,-5),flower.position,.02,darkLeaf)
      }
    } else {
      box(0,-.02,-2,16,.12,17,mat('#c5b3a7'))
      for(let i=-8;i<=8;i++)box(i*.6,.045,-3,.024,.01,16,wood)
      for(const x of [-6,6])box(x,.62,-4,.2,1.3,10,cream)
      box(0,.62,-6,12,1.3,.22,cream)
      for(let i=0;i<15;i++)box(-9+i*1.3,.5+Math.sin(i*2)*.3,-12,1,2+(i%3)*.6,1.3,mat(i%2?'#7889a5':'#667a98'))
      const moon=ball(3.7,5.1,-11,.65,mat('#fff0cc',true)); moon.castShadow=false
      const glow=mat('#ffe4a8',true)
      for(let i=0;i<11;i++) {
        const x=-5+i, y=4.1-.8*(1-(x/5)**2)
        if(i)beam(new T.Vector3(x-1,4.1-.8*(1-((x-1)/5)**2),-4.6),new T.Vector3(x,y,-4.6),.015,wood)
        ball(x,y-.12,-4.6,.11,glow)
      }
      for(const x of [-4.2,4.2]) {
        pot(x,-1,1.5)
        box(x,.3,1,.4,.6,.4,wood);ball(x,.68,1,.23,glow)
      }
      box(0,.6,-4.8,2.6,.17,.65,wood)
      for(const x of [-1,1])box(x,.28,-4.8,.12,.6,.45,wood)
      for(let i=0;i<35;i++)ball(Math.sin(i*8.1)*12,3+((i*7)%19)/4,-18,.025,glow)
    }
    const resize = () => {
      const {width,height}=canvas.getBoundingClientRect()
      if(!width||!height)return
      r.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();r.render(scene,camera)
    }
    const ro=new ResizeObserver(resize);ro.observe(canvas);resize()
    return () => {ro.disconnect();scene.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()});materials.forEach(m=>m.dispose());r.dispose()}
  }, [place])
  return <canvas ref={ref} aria-hidden="true" className="absolute inset-0 h-full w-full" />
}
