import * as THREE from 'three'

export type FoodType = 'fish' | 'apple' | 'biscuit'

/** A colored food illustration inside the 3D scene, so it follows the pet and camera. */
export function foodSprite(type: FoodType) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const c = canvas.getContext('2d')!
  c.lineWidth = 8
  c.lineJoin = 'round'
  if (type === 'fish') {
    c.fillStyle = '#80c6d8'; c.strokeStyle = '#35697d'
    c.beginPath(); c.moveTo(180, 128); c.lineTo(235, 80); c.lineTo(235, 176); c.closePath(); c.fill(); c.stroke()
    c.beginPath(); c.ellipse(110, 128, 80, 49, 0, 0, Math.PI * 2); c.fill(); c.stroke()
    c.fillStyle = '#eef9f7'; c.beginPath(); c.ellipse(103, 143, 57, 21, 0, 0, Math.PI * 2); c.fill()
    c.fillStyle = '#243f50'; c.beginPath(); c.arc(65, 115, 8, 0, Math.PI * 2); c.fill()
    c.beginPath(); c.moveTo(118, 110); c.lineTo(147, 128); c.lineTo(118, 148); c.stroke()
  } else if (type === 'apple') {
    c.fillStyle = '#e46c53'; c.strokeStyle = '#963e37'
    c.beginPath(); c.moveTo(128, 76); c.bezierCurveTo(35, 26, 15, 148, 86, 213)
    c.bezierCurveTo(108, 232, 120, 214, 128, 217); c.bezierCurveTo(145, 217, 161, 234, 184, 208)
    c.bezierCurveTo(248, 128, 213, 28, 128, 76); c.fill(); c.stroke()
    c.strokeStyle = '#694b35'; c.beginPath(); c.moveTo(126, 83); c.quadraticCurveTo(120, 48, 141, 26); c.stroke()
    c.fillStyle = '#7eaa5d'; c.beginPath(); c.ellipse(165, 48, 32, 14, -.5, 0, Math.PI * 2); c.fill()
    c.strokeStyle = '#ffd8a9'; c.beginPath(); c.ellipse(74, 123, 9, 24, .25, 0, Math.PI * 2); c.stroke()
  } else {
    c.fillStyle = '#e9b86d'; c.strokeStyle = '#926336'
    c.beginPath(); c.arc(128, 128, 92, 0, Math.PI * 2); c.fill(); c.stroke()
    c.strokeStyle = '#f6d69b'; c.beginPath(); c.arc(128, 128, 76, 0, Math.PI * 2); c.stroke()
    c.fillStyle = '#76503a'
    for (const [x, y] of [[85, 96], [155, 80], [130, 135], [80, 158], [171, 160]]) {
      c.beginPath(); c.arc(x, y, 9, 0, Math.PI * 2); c.fill()
    }
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false }))
  sprite.renderOrder = 10
  return sprite
}
