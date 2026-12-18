// Loads and slices the two AirJam HUD sprite sheets. Both sheets are
// processed once through an offscreen canvas: white pixels become
// transparent and each cell is trimmed to its visible glow.

export interface SpriteRect {
  sheet: HTMLCanvasElement
  sx: number
  sy: number
  sw: number
  sh: number
}

export interface AirJamSprites {
  chords: Record<string, SpriteRect>
  strum: SpriteRect[]
  chordReady: boolean
  strumReady: boolean
}

const CHORD_URLS = ['/assets/hud/chord-frames-sheet.png', '/assets/hud/chord-frames.png']
const STRUM_URLS = ['/assets/hud/strum-status-sheet.png']
const CHORD_ORDER = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'Am']

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.decoding = 'async'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error(`Could not load ${url}`))
    image.src = url
  })
}

async function firstImage(urls: string[]): Promise<HTMLImageElement | null> {
  for (const url of urls) {
    try {
      return await loadImage(url)
    } catch {
      /* try the next candidate */
    }
  }
  return null
}

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2))
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + width - r, y)
  ctx.quadraticCurveTo(x + width, y, x + width, y + r)
  ctx.lineTo(x + width, y + height - r)
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height)
  ctx.lineTo(x + r, y + height)
  ctx.quadraticCurveTo(x, y + height, x, y + height - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

interface CellBox {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/**
 * Key the near-white sheet background to transparent and measure a tight
 * bounding box for every sprite cell. Coloured neon glow is preserved.
 */
function keyAndSlice(image: HTMLImageElement, columns: number, rows: number): SpriteRect[] {
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return []

  ctx.drawImage(image, 0, 0)
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const data = pixels.data
  const width = canvas.width
  const height = canvas.height
  const cellWidth = width / columns
  const cellHeight = height / rows

  // Column and row occupancy let us find the real frames even when they
  // do not sit neatly inside equal cells (this chord sheet is inset).
  const columnCounts = new Array<number>(width).fill(0)
  const rowCounts = new Array<number>(height).fill(0)
  const gridBoxes: CellBox[] = Array.from({ length: columns * rows }, () => ({
    minX: Number.POSITIVE_INFINITY,
    minY: Number.POSITIVE_INFINITY,
    maxX: -1,
    maxY: -1
  }))
  const contentAlpha = 12

  for (let y = 0; y < height; y += 1) {
    const row = Math.min(rows - 1, Math.floor(y / cellHeight))
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4
      const alpha = data[offset + 3]
      if (alpha === 0) continue

      // Required white-background key. Keep the coloured glow around it.
      if (data[offset] > 240 && data[offset + 1] > 240 && data[offset + 2] > 240) {
        data[offset + 3] = 0
        continue
      }
      if (alpha <= contentAlpha) continue

      columnCounts[x] += 1
      rowCounts[y] += 1

      const column = Math.min(columns - 1, Math.floor(x / cellWidth))
      const box = gridBoxes[row * columns + column]
      if (x < box.minX) box.minX = x
      if (y < box.minY) box.minY = y
      if (x > box.maxX) box.maxX = x
      if (y > box.maxY) box.maxY = y
    }
  }

  ctx.putImageData(pixels, 0, 0)

  const xBands = bandsFrom(columnCounts)
  const yBands = bandsFrom(rowCounts)
  const pad = 8

  if (xBands.length === columns && yBands.length === rows) {
    const frames: SpriteRect[] = []
    for (const yBand of yBands) {
      for (const xBand of xBands) {
        const sx = Math.max(0, xBand.start - pad)
        const sy = Math.max(0, yBand.start - pad)
        const ex = Math.min(width, xBand.end + pad)
        const ey = Math.min(height, yBand.end + pad)
        frames.push({
          sheet: canvas,
          sx,
          sy,
          sw: Math.max(1, ex - sx),
          sh: Math.max(1, ey - sy)
        })
      }
    }
    return frames
  }

  // Fallback: equal grid plus a per-cell trim.
  return gridBoxes.map((box, index) => {
    const column = index % columns
    const row = Math.floor(index / columns)
    const fallbackX = Math.round(column * cellWidth)
    const fallbackY = Math.round(row * cellHeight)
    const hasPixels = box.maxX >= box.minX && box.maxY >= box.minY
    const sx = hasPixels ? Math.max(0, Math.floor(box.minX) - 6) : fallbackX
    const sy = hasPixels ? Math.max(0, Math.floor(box.minY) - 6) : fallbackY
    const ex = hasPixels ? Math.min(width, Math.ceil(box.maxX) + 6) : Math.round((column + 1) * cellWidth)
    const ey = hasPixels ? Math.min(height, Math.ceil(box.maxY) + 6) : Math.round((row + 1) * cellHeight)
    return {
      sheet: canvas,
      sx,
      sy,
      sw: Math.max(1, ex - sx),
      sh: Math.max(1, ey - sy)
    }
  })
}

interface Band {
  start: number
  end: number
}

/** Contiguous spans with at least `threshold` content pixels. */
function bandsFrom(counts: number[], threshold = 3): Band[] {
  const bands: Band[] = []
  let start = -1
  for (let index = 0; index < counts.length; index += 1) {
    if (counts[index] >= threshold) {
      if (start < 0) start = index
    } else if (start >= 0) {
      bands.push({ start, end: index - 1 })
      start = -1
    }
  }
  if (start >= 0) bands.push({ start, end: counts.length - 1 })
  return bands
}

function fallbackChordFrame(label: string): SpriteRect {
  const size = 360
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return { sheet: canvas, sx: 0, sy: 0, sw: size, sh: size }

  ctx.save()
  ctx.translate(size / 2, size / 2)
  ctx.shadowColor = '#ff2a3d'
  ctx.shadowBlur = 26
  ctx.strokeStyle = '#ff2a3d'
  ctx.lineWidth = 18
  ctx.lineJoin = 'round'
  roundRectPath(ctx, -size * 0.35, -size * 0.3, size * 0.7, size * 0.6, 20)
  ctx.stroke()
  ctx.shadowBlur = 0
  ctx.strokeStyle = 'rgba(100, 0, 10, 0.7)'
  ctx.lineWidth = 4
  roundRectPath(ctx, -size * 0.35, -size * 0.3, size * 0.7, size * 0.6, 20)
  ctx.stroke()

  const badgeWidth = size * 0.22
  const badgeHeight = size * 0.14
  const badgeX = size * 0.17
  const badgeY = -size * 0.35
  const gradient = ctx.createLinearGradient(0, badgeY, 0, badgeY + badgeHeight)
  gradient.addColorStop(0, '#ef3347')
  gradient.addColorStop(1, '#b31322')
  ctx.fillStyle = gradient
  roundRectPath(ctx, badgeX, badgeY, badgeWidth, badgeHeight, 10)
  ctx.fill()
  ctx.strokeStyle = 'rgba(86, 0, 8, 0.9)'
  ctx.lineWidth = 2.5
  ctx.stroke()
  ctx.fillStyle = '#3a0006'
  ctx.font = `900 ${Math.round(badgeHeight * 0.62)}px "Arial Black", system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, badgeX + badgeWidth / 2, badgeY + badgeHeight * 0.53)
  ctx.restore()

  return { sheet: canvas, sx: 0, sy: 0, sw: size, sh: size }
}

const STRUM_FALLBACK = [
  { label: 'ANALYZING', color: '#ffb020' },
  { label: 'NOT DETECTED', color: '#ff2a3d' },
  { label: 'STRUMMING', color: '#21e06f' },
  { label: 'STRUMMING', color: '#2bffb0' }
]

function fallbackStrumFrame(index: number): SpriteRect {
  const { label, color } = STRUM_FALLBACK[index] || STRUM_FALLBACK[1]
  const size = 380
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return { sheet: canvas, sx: 0, sy: 0, sw: size, sh: size }

  ctx.save()
  ctx.translate(size / 2, size / 2)
  ctx.shadowColor = color
  ctx.shadowBlur = 24
  ctx.strokeStyle = color
  ctx.lineWidth = 16
  ctx.lineJoin = 'round'
  roundRectPath(ctx, -size * 0.33, -size * 0.27, size * 0.66, size * 0.54, 18)
  ctx.stroke()
  ctx.shadowBlur = 0
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)'
  ctx.lineWidth = 3.5
  roundRectPath(ctx, -size * 0.33, -size * 0.27, size * 0.66, size * 0.54, 18)
  ctx.stroke()

  const tabWidth = size * 0.44
  const tabHeight = size * 0.12
  ctx.fillStyle = color
  roundRectPath(ctx, -tabWidth / 2, -size * 0.34, tabWidth, tabHeight, 9)
  ctx.fill()
  ctx.fillStyle = '#07100b'
  ctx.font = `900 ${Math.round(tabHeight * 0.5)}px system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, 0, -size * 0.34 + tabHeight * 0.53)
  ctx.restore()

  return { sheet: canvas, sx: 0, sy: 0, sw: size, sh: size }
}

export async function loadAirJamSprites(): Promise<AirJamSprites> {
  const [chordImage, strumImage] = await Promise.all([
    firstImage(CHORD_URLS),
    firstImage(STRUM_URLS)
  ])

  const chords: Record<string, SpriteRect> = {}

  if (chordImage) {
    try {
      const frames = keyAndSlice(chordImage, 4, 2)
      CHORD_ORDER.forEach((label, index) => {
        chords[label] = frames[index] || fallbackChordFrame(label)
      })
    } catch {
      CHORD_ORDER.forEach((label) => {
        chords[label] = fallbackChordFrame(label)
      })
    }
  } else {
    CHORD_ORDER.forEach((label) => {
      chords[label] = fallbackChordFrame(label)
    })
  }

  let strum: SpriteRect[] = []
  if (strumImage) {
    try {
      strum = keyAndSlice(strumImage, 4, 1)
    } catch {
      strum = []
    }
  }
  if (strum.length !== 4) {
    strum = STRUM_FALLBACK.map((_, index) => fallbackStrumFrame(index))
  }

  return {
    chords,
    strum,
    chordReady: !!chordImage,
    strumReady: !!strumImage
  }
}

export function drawSpriteFrame(
  ctx: CanvasRenderingContext2D,
  frame: SpriteRect | undefined,
  centerX: number,
  centerY: number,
  targetHeight: number,
  minorLabel?: string | null
) {
  if (!frame || !frame.sheet || frame.sw <= 0 || frame.sh <= 0) return

  const scale = targetHeight / frame.sh
  const drawWidth = frame.sw * scale
  const drawHeight = targetHeight
  const drawX = centerX - drawWidth / 2
  const drawY = centerY - drawHeight / 2

  ctx.save()
  ctx.drawImage(
    frame.sheet,
    frame.sx,
    frame.sy,
    frame.sw,
    frame.sh,
    drawX,
    drawY,
    drawWidth,
    drawHeight
  )

  if (minorLabel) {
    // Cover the source frame's major badge and write the minor label in
    // its place, using the same top-right badge box.
    const badgeX = drawX + drawWidth * 0.685
    const badgeY = drawY + drawHeight * 0.016
    const badgeWidth = drawWidth * 0.285
    const badgeHeight = drawHeight * 0.205

    const gradient = ctx.createLinearGradient(badgeX, badgeY, badgeX, badgeY + badgeHeight)
    gradient.addColorStop(0, '#ef3347')
    gradient.addColorStop(1, '#b31322')
    ctx.fillStyle = gradient
    roundRectPath(ctx, badgeX, badgeY, badgeWidth, badgeHeight, badgeHeight * 0.3)
    ctx.fill()
    ctx.strokeStyle = 'rgba(86, 0, 8, 0.92)'
    ctx.lineWidth = Math.max(1.5, drawHeight * 0.009)
    ctx.stroke()

    ctx.fillStyle = '#390005'
    ctx.font = `900 ${Math.round(badgeHeight * 0.62)}px "Arial Black", system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(minorLabel, badgeX + badgeWidth / 2, badgeY + badgeHeight * 0.53)
  }

  ctx.restore()
}
