import { getScoreTier } from './songRatings.js'

const CARD_WIDTH = 1080
const CARD_HEIGHT = 1440
const MARGIN = 64
const CONTENT_WIDTH = CARD_WIDTH - MARGIN * 2
const FONT_STACK =
  'system-ui, -apple-system, "Segoe UI", "Helvetica Neue", Arial, sans-serif'

function loadImageCors(src) {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null)
      return
    }
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

/** #RRGGBB → rgba() so tier colours can tint panels safely. */
function withAlpha(color, alpha) {
  const match = /^#([0-9a-f]{6})$/i.exec(String(color || ''))
  if (!match) return `rgba(225, 29, 72, ${alpha})`
  const value = parseInt(match[1], 16)
  const r = (value >> 16) & 255
  const g = (value >> 8) & 255
  const b = value & 255
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function wrapWords(ctx, text, maxWidth) {
  const words = String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (words.length === 0) return []

  const lines = []
  let current = ''
  for (const word of words) {
    const test = current ? `${current} ${word}` : word
    if (!current || ctx.measureText(test).width <= maxWidth) {
      current = test
    } else {
      lines.push(current)
      current = word
    }
  }
  if (current) lines.push(current)
  return lines
}

/**
 * Fits text into a fixed number of lines by shrinking the font, never by
 * slicing a word in half. If the smallest size still overflows, the final
 * line is trimmed at a word boundary and ends with an ellipsis.
 */
function fitWrappedText(
  ctx,
  text,
  maxWidth,
  maxLines,
  { maxSize = 50, minSize = 36, weight = '800', lineHeightRatio = 1.12 } = {}
) {
  const content = String(text || '').trim()
  if (!content) {
    return {
      lines: [],
      size: maxSize,
      lineHeight: Math.round(maxSize * lineHeightRatio)
    }
  }

  for (let size = maxSize; size >= minSize; size -= 2) {
    ctx.font = `${weight} ${size}px ${FONT_STACK}`
    const lines = wrapWords(ctx, content, maxWidth)
    if (lines.length <= maxLines) {
      return { lines, size, lineHeight: Math.round(size * lineHeightRatio) }
    }
  }

  ctx.font = `${weight} ${minSize}px ${FONT_STACK}`
  const allLines = wrapWords(ctx, content, maxWidth)
  const lines = allLines.slice(0, maxLines)

  if (allLines.length > maxLines) {
    let last = lines[maxLines - 1] || ''
    const ellipsis = '…'
    while (last && ctx.measureText(`${last}${ellipsis}`).width > maxWidth) {
      const words = last.split(' ')
      words.pop()
      last = words.join(' ')
    }
    lines[maxLines - 1] = last ? `${last}${ellipsis}` : ellipsis
  }

  return { lines, size: minSize, lineHeight: Math.round(minSize * lineHeightRatio) }
}

function drawPill(ctx, text, x, y, options = {}) {
  const {
    color = '#FDA4AF',
    height = 40,
    fontSize = 18,
    weight = '800'
  } = options

  ctx.save()
  ctx.font = `${weight} ${fontSize}px ${FONT_STACK}`
  const paddingX = 18
  const width = Math.ceil(ctx.measureText(text).width) + paddingX * 2

  ctx.fillStyle = withAlpha(color, 0.12)
  drawRoundedRect(ctx, x, y, width, height, height / 2)
  ctx.fill()
  ctx.strokeStyle = withAlpha(color, 0.4)
  ctx.lineWidth = 1.5
  ctx.stroke()

  ctx.fillStyle = color
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + paddingX, y + height / 2 + 1)
  ctx.restore()

  return width
}

function drawTagRow(ctx, tags, x, y, maxWidth, gap = 10) {
  ctx.save()
  ctx.font = `800 18px ${FONT_STACK}`
  let cursorX = x
  let cursorY = y

  for (const tag of tags) {
    const width = Math.ceil(ctx.measureText(tag.label).width) + 36
    if (cursorX > x && cursorX + width > x + maxWidth) {
      cursorX = x
      cursorY += 50
    }
    drawPill(ctx, tag.label, cursorX, cursorY, { color: tag.color })
    cursorX += width + gap
  }

  ctx.restore()
  return cursorY + 40
}

function drawStatCell(ctx, x, y, width, height, cell) {
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'

  ctx.fillStyle = '#FDA4AF'
  ctx.font = `700 17px ${FONT_STACK}`
  ctx.fillText(cell.label, x + width / 2, y + 42)

  const valueText = cell.value == null ? '—' : String(cell.value)
  const suffix = cell.suffix || ''

  ctx.font = `800 42px ${FONT_STACK}`
  const valueWidth = ctx.measureText(valueText).width
  ctx.font = `700 18px ${FONT_STACK}`
  const suffixWidth = suffix ? ctx.measureText(suffix).width + 8 : 0
  const totalWidth = valueWidth + suffixWidth
  let cursorX = x + (width - totalWidth) / 2

  ctx.textAlign = 'left'
  ctx.fillStyle = cell.value == null ? '#8d7d80' : '#FFFFFF'
  ctx.font = `800 42px ${FONT_STACK}`
  ctx.fillText(valueText, cursorX, y + 106)

  if (suffix) {
    cursorX += valueWidth
    ctx.fillStyle = '#b78e95'
    ctx.font = `700 18px ${FONT_STACK}`
    ctx.fillText(suffix, cursorX + 8, y + 106)
  }

  ctx.textAlign = 'center'
  ctx.fillStyle = '#a78a90'
  ctx.font = `600 17px ${FONT_STACK}`
  ctx.fillText(cell.sub, x + width / 2, y + 143)
  ctx.restore()
}

function drawStatsPanel(ctx, top, breakdown) {
  const panelHeight = 178
  const gap = 14
  const cellWidth = (CONTENT_WIDTH - gap * 3) / 4

  ctx.save()
  ctx.fillStyle = 'rgba(20, 10, 13, 0.92)'
  drawRoundedRect(ctx, MARGIN, top, CONTENT_WIDTH, panelHeight, 28)
  ctx.fill()
  ctx.strokeStyle = 'rgba(244, 63, 94, 0.25)'
  ctx.lineWidth = 2
  ctx.stroke()

  const count = Number(breakdown?.count) || 0
  const average = Number(breakdown?.average)
  const highest = breakdown?.highest == null ? null : Number(breakdown.highest)
  const lowest = breakdown?.lowest == null ? null : Number(breakdown.lowest)
  const highestCount = Number(breakdown?.highestCount) || 0
  const lowestCount = Number(breakdown?.lowestCount) || 0

  const cells = [
    {
      label: 'COMMUNITY AVG',
      value: count > 0 && Number.isFinite(average) ? average.toFixed(1) : null,
      suffix: count > 0 ? '/ 100' : '',
      sub: count > 0 ? `${count} rating${count === 1 ? '' : 's'}` : 'No ratings yet'
    },
    {
      label: 'TOTAL RATINGS',
      value: count > 0 ? count : null,
      suffix: '',
      sub: count > 0 ? `${count} listener${count === 1 ? '' : 's'}` : 'Be the first'
    },
    {
      label: 'HIGHEST RATE',
      value: highest,
      suffix: highest == null ? '' : '/ 100',
      sub:
        highest == null
          ? 'No votes yet'
          : `${highestCount} voter${highestCount === 1 ? '' : 's'}`
    },
    {
      label: 'LOWEST RATE',
      value: lowest,
      suffix: lowest == null ? '' : '/ 100',
      sub:
        lowest == null
          ? 'No votes yet'
          : `${lowestCount} voter${lowestCount === 1 ? '' : 's'}`
    }
  ]

  cells.forEach((cell, index) => {
    const x = MARGIN + index * (cellWidth + gap) + 6
    const y = top + 6
    const width = cellWidth - 12
    const height = panelHeight - 12

    ctx.fillStyle = 'rgba(153, 27, 27, 0.16)'
    drawRoundedRect(ctx, x, y, width, height, 22)
    ctx.fill()
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.18)'
    ctx.lineWidth = 1.5
    ctx.stroke()

    drawStatCell(ctx, x, y, width, height, cell)
  })

  ctx.restore()
  return top + panelHeight
}

/**
 * Renders a 1080×1440 (3:4) Missing Sound "Listening Receipt" card.
 * The featured score is the community average, not the sharer's own score.
 * Returns a PNG Blob.
 */
export async function renderScoreCardBlob({
  track,
  score,
  contextTag,
  reviewNote,
  isOpm,
  stats
}) {
  try {
    await document.fonts?.ready
  } catch {
    /* fonts are optional; system fallbacks still render */
  }

  const canvas = document.createElement('canvas')
  canvas.width = CARD_WIDTH
  canvas.height = CARD_HEIGHT
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  const communityAverage = Number(stats?.average)
  const displayScore =
    Number.isFinite(communityAverage) && communityAverage > 0
      ? communityAverage
      : Number(score) || 0
  const displayScoreText = displayScore > 0 ? displayScore.toFixed(1) : '—'
  const tier = getScoreTier(displayScore)
  const artwork = await loadImageCors(track?.image)

  // Deep obsidian base with two restrained crimson glows.
  ctx.fillStyle = '#0B0A0C'
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)

  const topGlow = ctx.createRadialGradient(880, 170, 0, 880, 170, 720)
  topGlow.addColorStop(0, 'rgba(225, 29, 72, 0.2)')
  topGlow.addColorStop(0.55, 'rgba(225, 29, 72, 0.07)')
  topGlow.addColorStop(1, 'rgba(225, 29, 72, 0)')
  ctx.fillStyle = topGlow
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)

  const bottomGlow = ctx.createRadialGradient(120, 1160, 0, 120, 1160, 820)
  bottomGlow.addColorStop(0, 'rgba(153, 27, 27, 0.24)')
  bottomGlow.addColorStop(0.6, 'rgba(153, 27, 27, 0.08)')
  bottomGlow.addColorStop(1, 'rgba(153, 27, 27, 0)')
  ctx.fillStyle = bottomGlow
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)

  // Header bar.
  ctx.save()
  ctx.fillStyle = '#FFFFFF'
  ctx.font = `italic 900 44px ${FONT_STACK}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText('MISSING SOUND', MARGIN, 76)

  ctx.fillStyle = '#FDA4AF'
  ctx.font = `700 20px ${FONT_STACK}`
  ctx.textAlign = 'right'
  ctx.fillText('LISTENING RECEIPT', CARD_WIDTH - MARGIN, 74)
  ctx.restore()

  ctx.strokeStyle = 'rgba(244, 63, 94, 0.25)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(MARGIN, 108)
  ctx.lineTo(CARD_WIDTH - MARGIN, 108)
  ctx.stroke()

  // Album art hero.
  const artSize = 560
  const artX = (CARD_WIDTH - artSize) / 2
  const artY = 138

  ctx.save()
  ctx.shadowColor = 'rgba(225, 29, 72, 0.38)'
  ctx.shadowBlur = 56
  ctx.shadowOffsetY = 22
  ctx.fillStyle = '#1A0E12'
  drawRoundedRect(ctx, artX, artY, artSize, artSize, 34)
  ctx.fill()
  ctx.restore()

  ctx.save()
  drawRoundedRect(ctx, artX, artY, artSize, artSize, 34)
  ctx.clip()
  if (artwork) {
    const scale = Math.min(artSize / artwork.width, artSize / artwork.height)
    const drawWidth = artwork.width * scale
    const drawHeight = artwork.height * scale
    ctx.drawImage(
      artwork,
      artX + (artSize - drawWidth) / 2,
      artY + (artSize - drawHeight) / 2,
      drawWidth,
      drawHeight
    )
  } else {
    const fallback = ctx.createLinearGradient(artX, artY, artX + artSize, artY + artSize)
    fallback.addColorStop(0, '#2C171D')
    fallback.addColorStop(1, '#120B0D')
    ctx.fillStyle = fallback
    ctx.fillRect(artX, artY, artSize, artSize)
    ctx.fillStyle = '#FDA4AF'
    ctx.font = `800 88px ${FONT_STACK}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('♪', CARD_WIDTH / 2, artY + artSize / 2 + 8)
  }
  ctx.restore()

  ctx.strokeStyle = 'rgba(244, 63, 94, 0.3)'
  ctx.lineWidth = 2
  drawRoundedRect(ctx, artX, artY, artSize, artSize, 34)
  ctx.stroke()

  // Community average + tier badge, bottom-right of the cover.
  const badgeWidth = 280
  const badgeHeight = 126
  const badgeX = artX + artSize - badgeWidth - 24
  const badgeY = artY + artSize - badgeHeight - 24

  ctx.save()
  ctx.shadowColor = 'rgba(225, 29, 72, 0.65)'
  ctx.shadowBlur = 28
  ctx.fillStyle = 'rgba(11, 10, 12, 0.92)'
  drawRoundedRect(ctx, badgeX, badgeY, badgeWidth, badgeHeight, 26)
  ctx.fill()
  ctx.restore()

  ctx.strokeStyle = '#E11D48'
  ctx.lineWidth = 3
  drawRoundedRect(ctx, badgeX, badgeY, badgeWidth, badgeHeight, 26)
  ctx.stroke()

  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'

  ctx.fillStyle = '#FDA4AF'
  ctx.font = `700 13px ${FONT_STACK}`
  ctx.fillText('COMMUNITY AVG', badgeX + badgeWidth / 2, badgeY + 28)

  ctx.font = `800 46px ${FONT_STACK}`
  const scoreWidth = ctx.measureText(displayScoreText).width
  ctx.font = `700 18px ${FONT_STACK}`
  const unitWidth = ctx.measureText('/ 100').width
  const scoreGroupWidth = scoreWidth + 10 + unitWidth
  let scoreX = badgeX + (badgeWidth - scoreGroupWidth) / 2

  ctx.fillStyle = '#FFFFFF'
  ctx.font = `800 46px ${FONT_STACK}`
  ctx.textAlign = 'left'
  ctx.fillText(displayScoreText, scoreX, badgeY + 74)
  scoreX += scoreWidth + 10

  ctx.fillStyle = '#b78e95'
  ctx.font = `700 18px ${FONT_STACK}`
  ctx.fillText('/ 100', scoreX, badgeY + 74)

  ctx.textAlign = 'center'
  ctx.fillStyle = tier.color
  ctx.font = `800 15px ${FONT_STACK}`
  ctx.fillText(tier.label.toUpperCase(), badgeX + badgeWidth / 2, badgeY + 104)
  ctx.restore()

  // Song title (up to two full lines) and artist.
  const titleFit = fitWrappedText(
    ctx,
    track?.name || 'Untitled Track',
    CONTENT_WIDTH,
    2,
    { maxSize: 50, minSize: 36, weight: '800', lineHeightRatio: 1.12 }
  )

  const titleBaseline = artY + artSize + 62
  ctx.save()
  ctx.fillStyle = '#FFFFFF'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.font = `800 ${titleFit.size}px ${FONT_STACK}`
  titleFit.lines.forEach((line, index) => {
    ctx.fillText(line, MARGIN, titleBaseline + index * titleFit.lineHeight)
  })
  ctx.restore()

  const titleBottom =
    titleBaseline + Math.max(0, titleFit.lines.length - 1) * titleFit.lineHeight

  const artistFit = fitWrappedText(ctx, track?.artists || '', CONTENT_WIDTH, 1, {
    maxSize: 28,
    minSize: 20,
    weight: '600',
    lineHeightRatio: 1.2
  })
  const artistBaseline = titleBottom + 46

  ctx.save()
  ctx.fillStyle = '#C9A7AE'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.font = `600 ${artistFit.size}px ${FONT_STACK}`
  artistFit.lines.forEach((line) => {
    ctx.fillText(line, MARGIN, artistBaseline)
  })
  ctx.restore()

  const statsTop = artistBaseline + 50
  const statsBottom = drawStatsPanel(ctx, statsTop, stats)

  // Liner note, if the member wrote one.
  const note = String(reviewNote || '').trim()
  let noteTop = null
  let noteHeight = 0
  if (note) {
    const noteFit = fitWrappedText(
      ctx,
      `“${note}”`,
      CONTENT_WIDTH - 64,
      2,
      { maxSize: 26, minSize: 20, weight: 'italic 500', lineHeightRatio: 1.3 }
    )
    noteHeight = Math.max(84, noteFit.lines.length * noteFit.lineHeight + 36)
    noteTop = 1264 - 16 - noteHeight

    ctx.save()
    ctx.fillStyle = 'rgba(153, 27, 27, 0.16)'
    drawRoundedRect(ctx, MARGIN, noteTop, CONTENT_WIDTH, noteHeight, 28)
    ctx.fill()
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.24)'
    ctx.lineWidth = 1.5
    ctx.stroke()

    const textHeight = noteFit.lines.length * noteFit.lineHeight
    let noteBaseline =
      noteTop + (noteHeight - textHeight) / 2 + noteFit.size
    ctx.fillStyle = '#F7EFEF'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.font = `italic 500 ${noteFit.size}px ${FONT_STACK}`
    noteFit.lines.forEach((line) => {
      ctx.fillText(line, MARGIN + 32, noteBaseline)
      noteBaseline += noteFit.lineHeight
    })
    ctx.restore()
  }

  // Tags: OPM, tier and listening context.
  const tags = []
  if (isOpm || track?.isOpm) tags.push({ label: 'OPM', color: '#FBBF24' })
  tags.push({ label: tier.label.toUpperCase(), color: tier.color })
  if (contextTag) {
    tags.push({ label: String(contextTag).toUpperCase(), color: '#FDA4AF' })
  }

  const tagsTop = note ? 1264 : statsBottom + 34
  drawTagRow(ctx, tags, MARGIN, tagsTop, CONTENT_WIDTH)

  // Footer.
  ctx.strokeStyle = 'rgba(244, 63, 94, 0.25)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(MARGIN, 1340)
  ctx.lineTo(CARD_WIDTH - MARGIN, 1340)
  ctx.stroke()

  ctx.save()
  ctx.fillStyle = '#B3A3A6'
  ctx.font = `600 20px ${FONT_STACK}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText('Missing Sound', MARGIN, 1392)

  ctx.fillStyle = '#FDA4AF'
  ctx.textAlign = 'right'
  ctx.fillText('Available on Apple Music / iTunes', CARD_WIDTH - MARGIN, 1392)
  ctx.restore()

  // Crisp inset border over the finished composition.
  ctx.strokeStyle = 'rgba(244, 63, 94, 0.25)'
  ctx.lineWidth = 2
  drawRoundedRect(ctx, 28, 28, CARD_WIDTH - 56, CARD_HEIGHT - 56, 48)
  ctx.stroke()

  return await new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('Could not generate score card image.'))
    }, 'image/png')
  })
}

export async function shareOrDownloadScoreCard(params) {
  const blob = await renderScoreCardBlob(params)
  const fileName = `missing-sound-${params?.track?.trackId || 'score'}.png`
  const file = new File([blob], fileName, { type: 'image/png' })
  const average = Number(params?.stats?.average)
  const count = Number(params?.stats?.count) || 0
  const personalScore = Number(params?.score) || 0
  const displayScore =
    count > 0 && Number.isFinite(average) && average > 0 ? average : personalScore
  const displayScoreText = displayScore > 0 ? displayScore.toFixed(1) : '—'
  const communityLine =
    count > 0 && Number.isFinite(average)
      ? ` Community average ${average.toFixed(1)}/100 from ${count} rating${count === 1 ? '' : 's'}.`
      : ''

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    await navigator.share({
      title: `${params.track?.name} — ${displayScoreText}/100`,
      text: `${params.track?.name} by ${params.track?.artists} — ${displayScoreText}/100 on Missing Sound!${communityLine}`,
      files: [file]
    })
    return 'shared'
  }

  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
  return 'downloaded'
}
