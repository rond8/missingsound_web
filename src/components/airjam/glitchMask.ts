// Procedural glitch-masked avatar. Everything is drawn on a cached
// offscreen canvas once, then composited with cyan/magenta chromatic
// offsets each frame. No external PNG is required.

const AVATAR_SIZE = 640
const U = AVATAR_SIZE

let avatarCanvas: HTMLCanvasElement | null = null
let cyanCanvas: HTMLCanvasElement | null = null
let magentaCanvas: HTMLCanvasElement | null = null

function ellipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rotation = 0
) {
  ctx.beginPath()
  ctx.ellipse(cx, cy, rx, ry, rotation, 0, Math.PI * 2)
}

function tint(source: HTMLCanvasElement, color: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = source.width
  canvas.height = source.height
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  ctx.drawImage(source, 0, 0)
  ctx.globalCompositeOperation = 'source-in'
  ctx.fillStyle = color
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  return canvas
}

function drawEye(ctx: CanvasRenderingContext2D, side: number) {
  const centerX = side * 0.148 * U
  const centerY = -0.075 * U
  const width = 0.17 * U
  const height = 0.145 * U

  const eyePath = new Path2D()
  eyePath.moveTo(centerX - width / 2, centerY + height * 0.05)
  eyePath.quadraticCurveTo(centerX, centerY - height * 0.95, centerX + width / 2, centerY - height * 0.1)
  eyePath.quadraticCurveTo(centerX + width * 0.08, centerY + height * 0.92, centerX - width / 2, centerY + height * 0.05)

  ctx.save()
  const eyeGradient = ctx.createLinearGradient(centerX, centerY - height / 2, centerX, centerY + height / 2)
  eyeGradient.addColorStop(0, '#fffaff')
  eyeGradient.addColorStop(1, '#d8e6ff')
  ctx.fillStyle = eyeGradient
  ctx.fill(eyePath)
  ctx.strokeStyle = '#120e18'
  ctx.lineWidth = 0.012 * U
  ctx.stroke(eyePath)

  // Iris, clipped to the eye shape.
  ctx.save()
  ctx.clip(eyePath)
  const iris = ctx.createLinearGradient(centerX, centerY - height * 0.6, centerX, centerY + height * 0.6)
  iris.addColorStop(0, '#00f0ff')
  iris.addColorStop(0.48, '#6a7dff')
  iris.addColorStop(1, '#ff2a6d')
  ctx.fillStyle = iris
  ellipse(ctx, centerX + side * 0.006 * U, centerY + height * 0.02, width * 0.26, height * 0.52)
  ctx.fill()

  ctx.fillStyle = '#0a0610'
  ellipse(ctx, centerX + side * 0.006 * U, centerY + height * 0.02, width * 0.105, height * 0.3)
  ctx.fill()

  ctx.fillStyle = '#ffffff'
  ellipse(ctx, centerX - width * 0.09, centerY - height * 0.16, width * 0.075, height * 0.16)
  ctx.fill()
  ctx.globalAlpha = 0.65
  ellipse(ctx, centerX + width * 0.12, centerY + height * 0.16, width * 0.035, height * 0.07)
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.restore()

  // Heavy upper eyelash.
  ctx.strokeStyle = '#0b0710'
  ctx.lineCap = 'round'
  ctx.lineWidth = 0.022 * U
  ctx.beginPath()
  ctx.moveTo(centerX - width / 2, centerY + height * 0.05)
  ctx.quadraticCurveTo(centerX, centerY - height * 0.98, centerX + width / 2, centerY - height * 0.09)
  ctx.stroke()

  // Small lash flick.
  ctx.lineWidth = 0.014 * U
  ctx.beginPath()
  ctx.moveTo(centerX + side * width * 0.36, centerY - height * 0.26)
  ctx.lineTo(centerX + side * width * 0.63, centerY - height * 0.48)
  ctx.stroke()
  ctx.restore()
}

function drawMask(ctx: CanvasRenderingContext2D) {
  const top = 0.075 * U
  const bottom = 0.395 * U
  const halfTop = 0.285 * U
  const halfBottom = 0.225 * U

  const mask = new Path2D()
  mask.moveTo(-halfTop, top)
  mask.quadraticCurveTo(0, top - 0.045 * U, halfTop, top)
  mask.lineTo(halfBottom + 0.035 * U, 0.3 * U)
  mask.quadraticCurveTo(halfBottom, bottom - 0.02 * U, 0, bottom)
  mask.quadraticCurveTo(-halfBottom, bottom - 0.02 * U, -halfBottom - 0.035 * U, 0.3 * U)
  mask.closePath()

  ctx.save()
  const white = ctx.createLinearGradient(0, top, 0, bottom)
  white.addColorStop(0, '#ffffff')
  white.addColorStop(0.55, '#f7fbff')
  white.addColorStop(1, '#dfe8f4')
  ctx.fillStyle = white
  ctx.fill(mask)

  // Pleats.
  ctx.save()
  ctx.clip(mask)
  for (let i = -2; i <= 2; i += 1) {
    const x = i * 0.088 * U
    const curve = i * 0.012 * U
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(104, 128, 158, 0.38)' : 'rgba(104, 128, 158, 0.2)'
    ctx.lineWidth = 0.006 * U
    ctx.beginPath()
    ctx.moveTo(x, top + 0.012 * U)
    ctx.quadraticCurveTo(x + curve, 0.24 * U, x + curve * 1.8, bottom - 0.012 * U)
    ctx.stroke()
  }
  // Soft side shading.
  const shade = ctx.createLinearGradient(-halfTop, 0, halfTop, 0)
  shade.addColorStop(0, 'rgba(40, 70, 110, 0.18)')
  shade.addColorStop(0.28, 'rgba(40, 70, 110, 0)')
  shade.addColorStop(0.72, 'rgba(40, 70, 110, 0)')
  shade.addColorStop(1, 'rgba(40, 70, 110, 0.18)')
  ctx.fillStyle = shade
  ctx.fillRect(-halfTop, top, halfTop * 2, bottom - top)
  ctx.restore()

  // Rainbow / chromatic edge shading around the pleated mask.
  const rainbow = ctx.createLinearGradient(-halfTop, 0, halfTop, 0)
  rainbow.addColorStop(0, '#ff2a6d')
  rainbow.addColorStop(0.2, '#ffb000')
  rainbow.addColorStop(0.4, '#4dff88')
  rainbow.addColorStop(0.6, '#00f0ff')
  rainbow.addColorStop(0.8, '#8a5cff')
  rainbow.addColorStop(1, '#ff2a6d')
  ctx.strokeStyle = rainbow
  ctx.lineWidth = 0.012 * U
  ctx.shadowColor = '#00f0ff'
  ctx.shadowBlur = 10
  ctx.stroke(mask)
  ctx.shadowBlur = 0

  // Crisp white inner lip.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)'
  ctx.lineWidth = 0.006 * U
  ctx.stroke(mask)

  // Nose bridge shadow above the mask.
  ctx.strokeStyle = 'rgba(180, 150, 140, 0.4)'
  ctx.lineWidth = 0.006 * U
  ctx.beginPath()
  ctx.moveTo(0, -0.09 * U)
  ctx.quadraticCurveTo(0.035 * U, -0.02 * U, 0, top + 0.005 * U)
  ctx.stroke()
  ctx.restore()
}

function buildAvatar(): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = AVATAR_SIZE
  canvas.height = AVATAR_SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  ctx.translate(U / 2, U / 2)

  // --- Hair silhouette behind the face -----------------------------------
  ctx.save()
  ctx.fillStyle = '#090b12'
  ctx.strokeStyle = '#1a2440'
  ctx.lineWidth = 0.008 * U

  ellipse(ctx, 0, -0.035 * U, 0.39 * U, 0.44 * U)
  ctx.fill()
  ctx.stroke()

  // Spiky crown.
  const spikes = [
    [-0.36, -0.3, -0.43, -0.56],
    [-0.25, -0.38, -0.3, -0.6],
    [-0.12, -0.42, -0.14, -0.62],
    [0.02, -0.43, 0.05, -0.64],
    [0.16, -0.41, 0.2, -0.6],
    [0.29, -0.36, 0.38, -0.52],
    [0.38, -0.25, 0.5, -0.34]
  ]
  ctx.beginPath()
  for (const [bx, by, tx, ty] of spikes) {
    ctx.moveTo(bx * U, by * U)
    ctx.quadraticCurveTo((bx + tx) * 0.5 * U, (by + ty) * 0.32 * U, tx * U, ty * U)
    ctx.quadraticCurveTo((bx + tx) * 0.55 * U, (by * 0.5 + ty * 0.2) * U, (bx + 0.08) * U, by * U)
    ctx.closePath()
  }
  ctx.fill()
  ctx.stroke()

  // Side locks.
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(side * 0.29 * U, -0.22 * U)
    ctx.quadraticCurveTo(side * 0.43 * U, -0.02 * U, side * 0.34 * U, 0.32 * U)
    ctx.quadraticCurveTo(side * 0.28 * U, 0.08 * U, side * 0.23 * U, -0.18 * U)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()

  // --- Face ----------------------------------------------------------------
  ctx.save()
  const skin = ctx.createLinearGradient(0, -0.32 * U, 0, 0.4 * U)
  skin.addColorStop(0, '#fbece4')
  skin.addColorStop(0.65, '#f1d9cc')
  skin.addColorStop(1, '#dfc0b1')
  ctx.fillStyle = skin
  ellipse(ctx, 0, 0.035 * U, 0.29 * U, 0.365 * U)
  ctx.fill()

  // Chin / jaw shadow.
  ctx.strokeStyle = 'rgba(160, 110, 100, 0.28)'
  ctx.lineWidth = 0.006 * U
  ctx.beginPath()
  ctx.ellipse(0, 0.035 * U, 0.29 * U, 0.365 * U, 0, Math.PI * 0.18, Math.PI * 0.82)
  ctx.stroke()
  ctx.restore()

  // --- Eyes ----------------------------------------------------------------
  drawEye(ctx, -1)
  drawEye(ctx, 1)

  // --- Mask ----------------------------------------------------------------
  drawMask(ctx)

  // --- Hair bangs over the forehead ---------------------------------------
  ctx.save()
  ctx.fillStyle = '#0a0c14'
  ctx.strokeStyle = '#232f52'
  ctx.lineWidth = 0.006 * U
  const bangs = [
    [-0.31, -0.24, -0.22, -0.02, -0.1, -0.17],
    [-0.22, -0.3, -0.1, -0.05, -0.01, -0.2],
    [-0.11, -0.33, 0.01, -0.09, 0.11, -0.22],
    [0.01, -0.34, 0.12, -0.07, 0.19, -0.2],
    [0.12, -0.32, 0.23, -0.04, 0.28, -0.18],
    [0.22, -0.28, 0.33, -0.02, 0.36, -0.18]
  ]
  for (const [x1, y1, x2, y2, x3, y3] of bangs) {
    ctx.beginPath()
    ctx.moveTo(x1 * U, y1 * U)
    ctx.quadraticCurveTo((x1 + x2) * 0.45 * U, (y1 + y2) * 0.2 * U, x3 * U, y3 * U)
    ctx.quadraticCurveTo((x2 + x3) * 0.55 * U, (y2 + y3) * 0.55 * U, (x1 + 0.07) * U, y1 * U)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }

  // Cyan / magenta hair rim highlights.
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.32)'
  ctx.lineWidth = 0.007 * U
  ctx.beginPath()
  ctx.moveTo(-0.38 * U, -0.28 * U)
  ctx.quadraticCurveTo(-0.2 * U, -0.56 * U, 0.04 * U, -0.6 * U)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(255, 42, 109, 0.3)'
  ctx.beginPath()
  ctx.moveTo(0.36 * U, -0.3 * U)
  ctx.quadraticCurveTo(0.46 * U, -0.08 * U, 0.33 * U, 0.28 * U)
  ctx.stroke()
  ctx.restore()

  // --- Subtle animated-looking glitch bands baked into the avatar ---------
  ctx.save()
  ctx.globalCompositeOperation = 'screen'
  ctx.globalAlpha = 0.12
  ctx.fillStyle = '#00f0ff'
  ctx.fillRect(-0.34 * U, -0.16 * U, 0.68 * U, 0.012 * U)
  ctx.fillStyle = '#ff2a6d'
  ctx.fillRect(-0.3 * U, 0.22 * U, 0.6 * U, 0.008 * U)
  ctx.globalAlpha = 0.08
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(-0.26 * U, 0.34 * U, 0.52 * U, 0.006 * U)
  ctx.restore()

  return canvas
}

function ensureAvatar() {
  if (!avatarCanvas) {
    avatarCanvas = buildAvatar()
    cyanCanvas = tint(avatarCanvas, '#00f0ff')
    magentaCanvas = tint(avatarCanvas, '#ff2a6d')
  }
}

export interface GlitchMaskOptions {
  x: number
  y: number
  /** Overall avatar width in canvas pixels (faceWidth * 1.45). */
  size: number
  roll: number
  time: number
  image?: HTMLImageElement | null
}

export function drawGlitchMaskAvatar(
  ctx: CanvasRenderingContext2D,
  { x, y, size, roll, time, image }: GlitchMaskOptions
) {
  if (size < 12) return

  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(roll)

  if (image && image.naturalWidth > 0) {
    const width = size
    const height = size * (image.naturalHeight / image.naturalWidth)
    ctx.shadowColor = '#00f0ff'
    ctx.shadowBlur = 18
    ctx.globalAlpha = 0.35
    ctx.drawImage(image, -width / 2 + 5, -height / 2, width, height)
    ctx.shadowColor = '#ff2a6d'
    ctx.drawImage(image, -width / 2 - 5, -height / 2, width, height)
    ctx.globalAlpha = 1
    ctx.shadowBlur = 0
    ctx.drawImage(image, -width / 2, -height / 2, width, height)
    ctx.restore()
    return
  }

  ensureAvatar()
  if (!avatarCanvas || !cyanCanvas || !magentaCanvas) {
    ctx.restore()
    return
  }

  const jitter = Math.sin(time * 0.021) * 1.6 + Math.sin(time * 0.0073 + 1.7) * 1.1

  // Chromatic aberration aura.
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = 0.52
  ctx.shadowColor = '#00f0ff'
  ctx.shadowBlur = 16
  ctx.drawImage(cyanCanvas, -size / 2 + 5 + jitter, -size / 2, size, size)
  ctx.shadowColor = '#ff2a6d'
  ctx.drawImage(magentaCanvas, -size / 2 - 5 - jitter * 0.8, -size / 2, size, size)
  ctx.shadowBlur = 0
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'

  // Full-colour avatar.
  ctx.drawImage(avatarCanvas, -size / 2, -size / 2, size, size)

  // A moving horizontal slice sells the glitch.
  const sliceIndex = Math.floor(time / 110) % 7
  const sliceY = (0.22 + sliceIndex * 0.085) * AVATAR_SIZE
  const sliceHeight = AVATAR_SIZE * 0.045
  ctx.save()
  const destSliceY = -size / 2 + (sliceY / AVATAR_SIZE) * size
  const destSliceH = (sliceHeight / AVATAR_SIZE) * size
  ctx.beginPath()
  ctx.rect(-size / 2, destSliceY, size, destSliceH)
  ctx.clip()
  ctx.globalAlpha = 0.9
  ctx.drawImage(
    avatarCanvas,
    0,
    sliceY,
    AVATAR_SIZE,
    sliceHeight,
    -size / 2 + jitter * 3.2,
    destSliceY,
    size,
    destSliceH
  )
  ctx.restore()

  // Occasional neon scan bars.
  if (Math.sin(time * 0.0035) > 0.72) {
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    ctx.globalAlpha = 0.22
    ctx.fillStyle = '#00f0ff'
    ctx.fillRect(-size * 0.36, -size * 0.02 + Math.sin(time * 0.02) * size * 0.18, size * 0.72, 2)
    ctx.fillStyle = '#ff2a6d'
    ctx.fillRect(-size * 0.3, size * 0.22, size * 0.6, 1.5)
    ctx.restore()
  }

  ctx.restore()
}

export function resetGlitchAvatarCache() {
  avatarCanvas = null
  cyanCanvas = null
  magentaCanvas = null
}

export function loadGlitchMaskImage(): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image()
    image.decoding = 'async'
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = '/assets/hud/glitch-mask-avatar.png'
  })
}
