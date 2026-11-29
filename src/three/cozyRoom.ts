import * as THREE from 'three'
import { mergeStaticChildren } from './mergeStaticChildren'

/** Fixed architectural details, separate from the user's movable furniture. */
export function buildCozyRoom(backZ: number, leftX: number): THREE.Group {
  const root = new THREE.Group()
  const material = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: .9 })
  const cream = material('#fff0d2'), wood = material('#bd9166'), sage = material('#b4c5a0')
  const leaf = material('#819e70'), pink = material('#dcab9a'), gold = material('#dfbb77')
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true
    root.add(mesh); return mesh
  }
  const box = (x: number,y: number,z: number,w: number,h: number,d: number,m: THREE.Material) => add(new THREE.BoxGeometry(w,h,d),m,x,y,z)
  const ball = (x: number,y: number,z: number,r: number,m: THREE.Material) => add(new THREE.SphereGeometry(r,16,12),m,x,y,z)
  const z = backZ + .03

  // Sage wainscoting and fine cream trim wrap around both walls.
  box(0,.35,z,4.6,.7,.035,sage)
  box(leftX+.02,.35,-.1,.035,.7,3.2,sage)
  box(0,.72,z+.02,4.6,.055,.055,cream)
  box(leftX+.04,.72,-.1,.055,.055,3.2,cream)
  for (let x=-2.1; x<2.3; x+=.42) box(x,.34,z+.025,.018,.58,.025,cream)
  for (let p=-1.5; p<1.5; p+=.42) box(leftX+.045,.34,p,.025,.58,.018,cream)
  // Tiny raised flower motifs on the upper wall, like a quiet cottage wallpaper.
  const motif = material('#e4d5b6')
  for (let x=-2.05; x<2.3; x+=.35) for (let y=.93; y<2.9; y+=.32) {
    const dot=ball(x,y,z+.007,.012,motif); dot.scale.z=.3; dot.castShadow=false
  }

  // A small reading cabinet at the back left keeps the central care area open.
  box(-1.63,.34,backZ+.27,.87,.55,.39,cream)
  box(-1.63,.64,backZ+.27,.96,.055,.45,wood)
  for (const x of [-1.96,-1.3]) box(x,.07,backZ+.27,.06,.14,.27,wood)
  box(-1.63,.35,backZ+.48,.022,.48,.02,wood)
  for (const x of [-1.78,-1.48]) ball(x,.36,backZ+.5,.023,gold)
  const pot = (x:number,y:number,pz:number,scale=1) => {
    add(new THREE.CylinderGeometry(.075*scale,.055*scale,.13*scale,18),pink,x,y+.065*scale,pz)
    add(new THREE.CylinderGeometry(.008*scale,.009*scale,.24*scale,8),leaf,x,y+.23*scale,pz)
    for(let i=0;i<5;i++) {
      const a=i*2.4, l=ball(x+Math.cos(a)*.07*scale,y+(.24+i*.022)*scale,pz+Math.sin(a)*.05*scale,.065*scale,leaf)
      l.scale.set(.7,1.4,.45); l.rotation.z=Math.cos(a)*.7
    }
  }
  pot(-1.88,.67,backZ+.25,1.1)
  for (let i=0;i<3;i++) box(-1.43,.685+i*.045,backZ+.25,.28,.04,.18,[sage,pink,gold][i])

  // Floating shelf: books, a round clock, and a trailing plant.
  const shelfStart = root.children.length
  box(-.73,2.01,backZ+.16,1.45,.065,.31,wood)
  for (const x of [-1.25,-.2]) box(x,1.92,backZ+.1,.035,.16,.13,gold)
  for (let i=0;i<5;i++) {
    const h=.19+(i%3)*.045
    const book=box(-1.29+i*.09,2.045+h/2,backZ+.13,.065,h,.18,[pink,sage,gold,cream,leaf][i])
    if(i===4) book.rotation.z=-.15
    box(-1.29+i*.09,2.10,backZ+.225,.045,.014,.005,cream)
  }
  const clock=add(new THREE.CylinderGeometry(.14,.14,.045,32),wood,-.57,2.19,backZ+.16)
  clock.rotation.x=Math.PI/2
  const face=add(new THREE.CylinderGeometry(.116,.116,.05,32),cream,-.57,2.19,backZ+.17)
  face.rotation.x=Math.PI/2
  box(-.57,2.225,backZ+.2,.012,.075,.012,leaf)
  const hand=box(-.54,2.185,backZ+.2,.065,.012,.012,leaf); hand.rotation.z=-.3
  pot(-.17,2.045,backZ+.13,.8)
  for(let i=0;i<6;i++) {
    const l=ball(-.12+Math.sin(i)*.025,2.03-i*.065,backZ+.31,.037,leaf)
    l.scale.set(1,.7,.45)
  }
  // Keep the shelf below the room title at the default care camera angle.
  root.children.slice(shelfStart).forEach(item => { item.position.y -= .22 })

  // A soft string of little pastel pennants across the high wall.
  const points=[]
  for(let i=0;i<=24;i++) { const t=i/24; points.push(new THREE.Vector3(-1.9+t*3.8,2.46-Math.sin(t*Math.PI)*.12,backZ+.085)) }
  const line=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),32,.006,5,false),wood)
  root.add(line)
  for(let i=0;i<11;i++) {
    const t=(i+.5)/11, x=-1.9+t*3.8, y=2.46-Math.sin(t*Math.PI)*.12
    const shape=new THREE.Shape(); shape.moveTo(-.075,0); shape.lineTo(.075,0); shape.lineTo(0,-.13); shape.closePath()
    const flag=add(new THREE.ShapeGeometry(shape),[pink,sage,gold,cream][i%4],x,y,backZ+.095)
    flag.material = (flag.material as THREE.Material).clone(); flag.material.side=THREE.DoubleSide
  }
  mergeStaticChildren(root)
  return root
}
