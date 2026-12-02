export const CAPTURE_FRAME = 'momo-capture-frame'

export async function saveScenePhoto(box: HTMLElement, color: string, name: string) {
  const bounds = box.getBoundingClientRect()
  const output = document.createElement('canvas')
  const scale = Math.min(window.devicePixelRatio || 1, 2)
  output.width = Math.round(bounds.width * scale)
  output.height = Math.round(bounds.height * scale)
  const ctx = output.getContext('2d')
  if (!ctx || !output.width || !output.height) throw new Error('No photo area')
  ctx.scale(scale, scale)
  ctx.fillStyle = color
  ctx.fillRect(0, 0, bounds.width, bounds.height)
  const canvases = box.querySelectorAll('canvas')
  let drawn = 0
  for (const canvas of canvases) {
    const frame = canvas.getBoundingClientRect()
    canvas.dispatchEvent(new CustomEvent(CAPTURE_FRAME, { detail: (source: HTMLCanvasElement) => {
      ctx.drawImage(source, frame.left - bounds.left, frame.top - bounds.top, frame.width, frame.height)
      drawn++
    } }))
  }
  if (drawn !== canvases.length || !drawn) throw new Error('3D frame is not ready')
  const blob = await new Promise<Blob | null>(resolve => output.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('Photo encoding failed')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = `momo-${name}-${new Date().toISOString().slice(0, 10)}.png`
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
