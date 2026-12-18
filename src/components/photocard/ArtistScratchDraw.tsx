import { useCallback, useEffect, useRef, useState } from 'react'
import PhotoCard, { CardArtist } from './PhotoCard'
import { RARITIES } from '../../lib/photocards'
import cardBackUrl from '../../assets/card-back.jpg'

interface Props {
  artist: CardArtist
  rarity: keyof typeof RARITIES
  onRevealed: () => void
}

const BRUSH = 36
const REVEAL_AT = 0.55

/** Soft three-note chime via Web Audio (no asset needed). */
function playChime(rarity: string) {
  try {
    const AC = window.AudioContext || (window as any).webkitAudioContext
    if (!AC) return
    const ctx = new AC()
    const notes = rarity === 'ultra_rare' ? [659.25, 830.61, 987.77, 1318.5] : [523.25, 659.25, 783.99]
    notes.forEach((f, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = 'sine'
      o.frequency.value = f
      const t = ctx.currentTime + i * 0.11
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.03)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7)
      o.connect(g).connect(ctx.destination)
      o.start(t)
      o.stop(t + 0.75)
    })
    setTimeout(() => ctx.close().catch(() => {}), 1600)
  } catch {}
}

let backImg: HTMLImageElement | null = null
function loadBack(): Promise<HTMLImageElement | null> {
  if (backImg) return Promise.resolve(backImg)
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => { backImg = img; resolve(img) }
    img.onerror = () => resolve(null)
    img.src = cardBackUrl
  })
}

/** Paints the ornate card-back artwork (cover-fit) as the scratch-off foil. */
async function paintFoil(canvas: HTMLCanvasElement, w: number, h: number, dpr: number) {
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  const img = await loadBack()

  if (img) {
    const s = Math.max(w / img.width, h / img.height)
    const dw = img.width * s
    const dh = img.height * s
    ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh)
  } else {
    const base = ctx.createLinearGradient(0, 0, w, h)
    base.addColorStop(0, '#d9d6d2'); base.addColorStop(0.5, '#e8e6e3'); base.addColorStop(1, '#8f8b87')
    ctx.fillStyle = base
    ctx.fillRect(0, 0, w, h)
  }

  // metallic foil sheen over the artwork
  const sheen = ctx.createLinearGradient(0, 0, w, h)
  sheen.addColorStop(0, 'rgba(255,255,255,0.0)')
  sheen.addColorStop(0.42, 'rgba(255,255,255,0.16)')
  sheen.addColorStop(0.5, 'rgba(255,230,170,0.22)')
  sheen.addColorStop(0.58, 'rgba(255,255,255,0.12)')
  sheen.addColorStop(1, 'rgba(255,255,255,0.0)')
  ctx.fillStyle = sheen
  ctx.fillRect(0, 0, w, h)

  // label plate
  const lw = Math.min(w * 0.82, 260)
  const lh = Math.round(w * 0.13)
  const lx = (w - lw) / 2
  const ly = h * 0.5 + w * 0.32
  ctx.fillStyle = 'rgba(12,10,9,0.86)'
  ctx.strokeStyle = '#d9b45a'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ;(ctx as any).roundRect ? (ctx as any).roundRect(lx, ly, lw, lh, lh / 2) : ctx.rect(lx, ly, lw, lh)
  ctx.fill()
  ctx.stroke()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `700 ${Math.max(10, Math.round(w * 0.043))}px "Space Mono", ui-monospace, monospace`
  ctx.fillStyle = '#f2d27a'
  ctx.fillText('SCRATCH TO REVEAL ARTIST', w / 2, ly + lh / 2 + 1)
}

export default function ArtistScratchDraw({ artist, rarity, onRevealed }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const last = useRef<{ x: number; y: number } | null>(null)
  const lastCheck = useRef(0)
  const doneRef = useRef(false)
  const [revealed, setRevealed] = useState(false)
  const [progress, setProgress] = useState(0)
  const [size, setSize] = useState({ w: 0, h: 0 })

  // size + paint foil once the card has layout
  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const rect = wrap.getBoundingClientRect()
    const w = Math.round(rect.width)
    const h = Math.round(rect.height)
    canvas.width = w * dpr
    canvas.height = h * dpr
    canvas.style.width = `${w}px`
    canvas.style.height = `${h}px`
    setSize({ w, h })
    let cancelled = false
    paintFoil(canvas, w, h, dpr).catch(() => {})
    return () => { cancelled = true }
  }, [artist.id])

  const finish = useCallback(() => {
    if (doneRef.current) return
    doneRef.current = true
    setRevealed(true)
    playChime(rarity)
    onRevealed()
  }, [onRevealed, rarity])

  /** Sample every 8th pixel's alpha and return the cleared fraction. */
  const measure = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return 0
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
    let total = 0
    let clear = 0
    for (let i = 3; i < data.length; i += 4 * 8) {
      total++
      if (data[i] < 128) clear++
    }
    return total ? clear / total : 0
  }, [])

  const check = useCallback((force = false) => {
    const now = performance.now()
    if (!force && now - lastCheck.current < 90) return
    lastCheck.current = now
    const p = measure()
    setProgress(p)
    if (p >= REVEAL_AT) finish()
  }, [measure, finish])

  const pos = (e: React.PointerEvent) => {
    const r = canvasRef.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  const stroke = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const canvas = canvasRef.current!
    const ctx = canvas.getContext('2d')!
    const dpr = canvas.width / (size.w || canvas.width)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.globalCompositeOperation = 'destination-out'
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.lineWidth = BRUSH
    ctx.beginPath()
    ctx.moveTo(from.x, from.y)
    ctx.lineTo(to.x, to.y)
    ctx.stroke()
  }

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (revealed) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drawing.current = true
    const p = pos(e)
    last.current = p
    stroke(p, { x: p.x + 0.01, y: p.y + 0.01 }) // dot on tap
  }
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current || revealed) return
    const p = pos(e)
    stroke(last.current || p, p)
    last.current = p
    check()
  }
  const onUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return
    drawing.current = false
    last.current = null
    try { e.currentTarget.releasePointerCapture(e.pointerId) } catch {}
    check(true)
  }

  const revealNow = (e: React.MouseEvent) => {
    e.preventDefault()
    finish()
  }

  return (
    <div className="pcx-scratch">
      <div ref={wrapRef} className={`pcx-scratch__stage${revealed ? ' is-revealed' : ''}`}>
        <PhotoCard artist={artist} rarity={rarity} />
        <canvas
          ref={canvasRef}
          className="pcx-scratch__foil"
          aria-label="Scratch foil. Drag to reveal the artist card."
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        />
        {revealed && (
          <div className="pcx-sparkles" aria-hidden="true">
            {Array.from({ length: 16 }).map((_, i) => (
              <i key={i} style={{ left: `${(i * 37) % 100}%`, top: `${(i * 53) % 100}%`, animationDelay: `${(i % 8) * 60}ms` }} />
            ))}
          </div>
        )}
      </div>

      {!revealed ? (
        <>
          <div className="pcx-meter" aria-hidden="true"><i style={{ width: `${Math.min(100, (progress / REVEAL_AT) * 100)}%` }} /></div>
          <a href="#reveal" className="pcx-reveal-link" onClick={revealNow}>Reveal Now</a>
        </>
      ) : (
        <p className="pcx-revealed" role="status">
          {RARITIES[rarity].label}: {artist.name} added to your binder!
        </p>
      )}
    </div>
  )
}
