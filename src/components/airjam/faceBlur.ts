import type { FaceVisual } from './types'

// Face blur: crop the tracked face out of the (already mirrored) video, blur
// that small patch, then feather it back into the frame. Filtering a 128px
// scratch canvas is far cheaper than running a blur over the full preview.

const SCRATCH = 128
const DEFAULT_STRENGTH = 8

let sourceCanvas: HTMLCanvasElement | null = null
let blurCanvas: HTMLCanvasElement | null = null

export interface FaceBlurOptions {
  video: HTMLVideoElement
  face: FaceVisual
  /** Canvas-space placement of the mirrored video (same values as drawImage). */
  drawX: number
  drawY: number
  drawWidth: number
  drawHeight: number
  /** Blur radius in scratch pixels; scales with the face. */
  strength?: number
}

export function drawFaceBlur(
  ctx: CanvasRenderingContext2D,
  { video, face, drawX, drawY, drawWidth, drawHeight, strength = DEFAULT_STRENGTH }: FaceBlurOptions
): void {
  const videoWidth = video.videoWidth
  const videoHeight = video.videoHeight
  if (!videoWidth || !videoHeight || !drawWidth || !drawHeight) return

  // Slightly wider than the cheeks and taller than forehead-to-chin so hair,
  // ears and jaw all fall inside the blur.
  const radiusX = Math.max(12, face.widthPx * 0.74)
  const radiusY = Math.max(14, face.heightPx * 0.64)
  if (!Number.isFinite(radiusX) || !Number.isFinite(radiusY)) return

  if (!sourceCanvas) {
    sourceCanvas = document.createElement('canvas')
    sourceCanvas.width = SCRATCH
    sourceCanvas.height = SCRATCH
  }
  if (!blurCanvas) {
    blurCanvas = document.createElement('canvas')
    blurCanvas.width = SCRATCH
    blurCanvas.height = SCRATCH
  }
  const source = sourceCanvas.getContext('2d')
  const blur = blurCanvas.getContext('2d')
  if (!source || !blur) return

  // Map the oval in canvas space back to video pixels. The preview is
  // mirrored, so screen-left samples from the video's right edge.
  const u = (face.px - drawX) / drawWidth
  const v = (face.py - drawY) / drawHeight
  const sourceX = (1 - u) * videoWidth
  const sourceY = v * videoHeight
  const sourceRadiusX = (radiusX / drawWidth) * videoWidth
  const sourceRadiusY = (radiusY / drawHeight) * videoHeight
  if (sourceRadiusX < 2 || sourceRadiusY < 2) return

  const scaleX = SCRATCH / 2 / sourceRadiusX
  const scaleY = SCRATCH / 2 / sourceRadiusY

  source.setTransform(1, 0, 0, 1, 0, 0)
  source.clearRect(0, 0, SCRATCH, SCRATCH)
  source.save()
  source.translate(SCRATCH, 0)
  source.scale(-1, 1)
  source.drawImage(
    video,
    SCRATCH / 2 - scaleX * sourceX,
    SCRATCH / 2 - scaleY * sourceY,
    scaleX * videoWidth,
    scaleY * videoHeight
  )
  source.restore()

  blur.setTransform(1, 0, 0, 1, 0, 0)
  blur.clearRect(0, 0, SCRATCH, SCRATCH)
  blur.save()
  blur.filter = `blur(${strength}px)`
  blur.drawImage(sourceCanvas, 0, 0)
  blur.restore()

  // Soft oval mask so the blur melts into the sharp video at the edges.
  blur.globalCompositeOperation = 'destination-in'
  const feather = blur.createRadialGradient(
    SCRATCH / 2,
    SCRATCH / 2,
    SCRATCH * 0.28,
    SCRATCH / 2,
    SCRATCH / 2,
    SCRATCH * 0.5
  )
  feather.addColorStop(0, 'rgba(0, 0, 0, 1)')
  feather.addColorStop(0.62, 'rgba(0, 0, 0, 1)')
  feather.addColorStop(1, 'rgba(0, 0, 0, 0)')
  blur.fillStyle = feather
  blur.fillRect(0, 0, SCRATCH, SCRATCH)
  blur.globalCompositeOperation = 'source-over'

  ctx.save()
  ctx.translate(face.px, face.py)
  ctx.rotate(face.roll)
  ctx.drawImage(blurCanvas, -radiusX, -radiusY, radiusX * 2, radiusY * 2)
  ctx.restore()
}
