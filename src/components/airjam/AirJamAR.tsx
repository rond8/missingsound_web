import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  AudioLines,
  BookOpen,
  Camera,
  ChevronDown,
  Circle,
  Download,
  EyeOff,
  Gauge,
  Guitar,
  Hand,
  Loader2,
  ScanFace,
  Square,
  Volume2,
  VolumeX,
  X
} from 'lucide-react'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import {
  assignHandRoles,
  CHORD_GUIDE,
  CHORD_ROOTS,
  chordFromFingerStates,
  chordLabel,
  chordQualityFor,
  faceVisualFrom,
  getFingerStates,
  mirrorLandmarks,
  readFace,
  readHand,
  smoothFace,
  smoothHand,
  smoothTipY,
  strumTravel,
  toCanvasPoint
} from './chords'
import type { FingerStates } from './chords'
import type { ChordQuality, ChordRoot, FaceVisual, HandReading, HudState, StrumStatus } from './types'
import type { LandmarkRect } from './chords'
import { airjamAudio, DEFAULT_VOLUME, MAX_VOLUME } from './airjamAudio'
import {
  drawSpriteFrame,
  loadAirJamSprites,
  roundRectPath,
  type AirJamSprites
} from './spriteSheets'
import { drawFaceBlur } from './faceBlur'
import { createAirJamVision, type AirJamVision } from './vision'
import './airjam.css'

type Phase = 'idle' | 'starting' | 'ready' | 'error'

const DEFAULT_HUD: HudState = {
  label: '',
  root: '',
  quality: 'major',
  status: 'not-detected',
  face: false,
  hands: 0
}

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [0, 17]
]

/** Tiny SVG hand sign for the Chord Guide: lit fingers are extended. */
function HandSignIcon({ fingers, active = false }: { fingers: FingerStates; active?: boolean }) {
  const onColor = active ? '#ff3b4e' : 'rgba(255, 255, 255, 0.8)'
  const offColor = 'rgba(255, 255, 255, 0.16)'
  const fingerX = [15, 21, 27, 33]

  return (
    <svg viewBox="0 0 44 48" className="aj-hand-sign" aria-hidden="true">
      <rect
        x="11.5"
        y="23.5"
        width="23"
        height="19"
        rx="8"
        fill="rgba(255, 255, 255, 0.06)"
        stroke="rgba(255, 255, 255, 0.22)"
        strokeWidth="1"
      />
      {fingers.slice(1).map((extended, index) => {
        const height = extended ? 15 : 6
        return (
          <rect
            key={index}
            x={fingerX[index] - 2.4}
            y={24 - height}
            width="4.8"
            height={height + 4}
            rx="2.4"
            fill={extended ? onColor : offColor}
          />
        )
      })}
      <rect
        x="2"
        y="28"
        width={fingers[0] ? 13 : 8}
        height="5"
        rx="2.5"
        fill={fingers[0] ? onColor : offColor}
        transform="rotate(-32 9 30)"
      />
    </svg>
  )
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function handSpanPx(hand: HandReading, rect: LandmarkRect) {
  const point = (index: number) => toCanvasPoint(hand.landmarks[index], rect)
  const pairs: Array<[number, number]> = [
    [0, 9],
    [0, 5],
    [0, 17],
    [5, 17]
  ]
  return Math.max(
    24,
    ...pairs.map(([a, b]) => {
      const pa = point(a)
      const pb = point(b)
      return Math.hypot(pa.x - pb.x, pa.y - pb.y)
    })
  )
}

function drawHandSkeleton(
  ctx: CanvasRenderingContext2D,
  hand: HandReading,
  rect: LandmarkRect,
  color: string
) {
  const points = hand.landmarks.map((landmark) => toCanvasPoint(landmark, rect))
  ctx.save()
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  ctx.beginPath()
  for (const [a, b] of HAND_CONNECTIONS) {
    ctx.moveTo(points[a].x, points[a].y)
    ctx.lineTo(points[b].x, points[b].y)
  }

  // Fast fake glow (no expensive software shadowBlur on mobile WebViews).
  ctx.globalAlpha = 0.22
  ctx.lineWidth = 6
  ctx.stroke()

  ctx.globalAlpha = 0.65
  ctx.lineWidth = 2
  ctx.stroke()

  ctx.globalAlpha = 0.92
  ctx.beginPath()
  for (const point of points) {
    ctx.moveTo(point.x + 2.5, point.y)
    ctx.arc(point.x, point.y, 2.5, 0, Math.PI * 2)
  }
  ctx.fill()
  ctx.restore()
}

function drawLaneGuide(
  ctx: CanvasRenderingContext2D,
  width: number,
  root: ChordRoot | null
) {
  const y = 104
  const margin = 12
  const barWidth = width - margin * 2
  const laneWidth = barWidth / CHORD_ROOTS.length
  const activeLane = root ? CHORD_ROOTS.indexOf(root) : -1

  ctx.save()
  ctx.fillStyle = 'rgba(17, 4, 7, 0.42)'
  roundRectPath(ctx, margin, y, barWidth, 25, 12)
  ctx.fill()

  if (activeLane >= 0) {
    ctx.fillStyle = 'rgba(255, 59, 78, 0.3)'
    roundRectPath(ctx, margin + activeLane * laneWidth, y, laneWidth, 25, 12)
    ctx.fill()
  }

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  CHORD_ROOTS.forEach((label, index) => {
    const active = index === activeLane
    ctx.fillStyle = active ? '#ffd9e1' : 'rgba(255, 255, 255, 0.42)'
    ctx.font = `${active ? 900 : 700} ${active ? 12 : 10}px system-ui, -apple-system, sans-serif`
    ctx.fillText(label, margin + (index + 0.5) * laneWidth, y + 13)
  })
  ctx.restore()
}

function drawQualityPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  quality: ChordQuality,
  width: number,
  height: number
) {
  const text = quality === 'major' ? 'MAJOR ▲' : 'MINOR ▼'
  const color = quality === 'major' ? '#ff3b4e' : '#ff2a6d'
  const fontSize = 12
  ctx.save()
  ctx.font = `900 ${fontSize}px system-ui, -apple-system, sans-serif`
  const pillWidth = ctx.measureText(text).width + 20
  const pillHeight = 24
  const px = clamp(x - pillWidth / 2, 8, width - pillWidth - 8)
  const py = clamp(y - pillHeight / 2, 138, height - pillHeight - 8)

  ctx.fillStyle = 'rgba(12, 2, 5, 0.86)'
  roundRectPath(ctx, px, py, pillWidth, pillHeight, 12)
  ctx.fill()
  ctx.strokeStyle = color
  ctx.lineWidth = 1.4
  ctx.stroke()
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, px + pillWidth / 2, py + pillHeight * 0.53)
  ctx.restore()
}

function drawFaceThreshold(
  ctx: CanvasRenderingContext2D,
  width: number,
  lineY: number,
  hasFace: boolean
) {
  ctx.save()
  ctx.setLineDash([7, 8])
  ctx.strokeStyle = hasFace ? 'rgba(255, 59, 78, 0.3)' : 'rgba(255, 42, 109, 0.28)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(0, lineY)
  ctx.lineTo(width, lineY)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = hasFace ? 'rgba(255, 192, 200, 0.72)' : 'rgba(255, 150, 170, 0.7)'
  ctx.font = '800 9px system-ui, -apple-system, sans-serif'
  ctx.textBaseline = 'bottom'
  ctx.fillText(hasFace ? 'FACE HEIGHT · MAJOR ABOVE' : 'FALLBACK · MAJOR ABOVE', 12, lineY - 4)
  ctx.restore()
}

function drawVisualizer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  data: Uint8Array | null,
  time: number
) {
  const margin = clamp(width * 0.05, 14, 34)
  const panelWidth = width - margin * 2
  const panelHeight = 56
  const panelY = height - 160
  const barCount = Math.min(56, Math.max(28, Math.floor(panelWidth / 9)))
  const gap = 3
  const barWidth = (panelWidth - 24 - gap * (barCount - 1)) / barCount
  const baseY = panelY + panelHeight - 12
  const maxBar = 34

  ctx.save()
  ctx.fillStyle = 'rgba(17, 4, 7, 0.5)'
  ctx.strokeStyle = 'rgba(255, 59, 78, 0.16)'
  ctx.lineWidth = 1
  roundRectPath(ctx, margin, panelY, panelWidth, panelHeight, 16)
  ctx.fill()
  ctx.stroke()

  const gradient = ctx.createLinearGradient(0, panelY, width, panelY)
  gradient.addColorStop(0, '#ff3b4e')
  gradient.addColorStop(0.55, '#ff7a52')
  gradient.addColorStop(1, '#ff9a5c')
  ctx.fillStyle = gradient

  for (let i = 0; i < barCount; i += 1) {
    let value: number
    if (data && data.length) {
      const index = Math.min(
        data.length - 1,
        Math.floor(Math.pow(i / barCount, 1.55) * data.length * 0.72)
      )
      value = data[index] / 255
    } else {
      value = 0.5 + 0.5 * Math.sin(time * 0.0022 + i * 0.55)
      value *= 0.18
    }
    const level = Math.max(0.035, Math.min(1, value))
    const barHeight = level * maxBar
    const x = margin + 12 + i * (barWidth + gap)
    ctx.globalAlpha = 0.45 + level * 0.55
    roundRectPath(ctx, x, baseY - barHeight, Math.max(1.6, barWidth), barHeight, Math.max(1, barWidth / 2))
    ctx.fill()
  }
  ctx.restore()
}

function pickMimeType(): string | null {
  if (typeof MediaRecorder === 'undefined') return null
  // MP4 first: Chrome 126+ and Safari can record H.264/AAC straight to .mp4.
  // WebM stays as the fallback for older Android WebViews.
  const candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm'
  ]
  for (const type of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(type)) return type
    } catch {
      /* keep trying */
    }
  }
  return null
}

function describeStartError(error: unknown): string {
  const name = (error as DOMException | undefined)?.name
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Camera permission was blocked. Allow camera access for this site, then try again.'
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'No camera was found on this device.'
  }
  if (name === 'NotReadableError') {
    return 'The camera is busy in another app or tab. Close it and try again.'
  }
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return 'This browser does not expose a camera API. AirJam needs HTTPS or localhost.'
  }
  const message = (error as Error | undefined)?.message
  return message || 'AirJam could not start the camera or download the tracking models.'
}

function formatClock(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

function waitForVideo(video: HTMLVideoElement): Promise<void> {
  if (video.readyState >= 2 && video.videoWidth > 0) return Promise.resolve()
  return new Promise((resolve) => {
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      video.removeEventListener('loadeddata', finish)
      window.clearTimeout(timer)
      resolve()
    }
    const timer = window.setTimeout(finish, 5000)
    video.addEventListener('loadeddata', finish)
  })
}

export default function AirJamAR() {
  const navigate = useNavigate()
  const rootRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)

  const [phase, setPhase] = useState<Phase>('idle')
  const [error, setError] = useState('')
  const [maskOn, setMaskOn] = useState(true)
  const [visualizerOn, setVisualizerOn] = useState(true)
  const [recording, setRecording] = useState(false)
  const [micOn, setMicOn] = useState(false)
  const [recordSeconds, setRecordSeconds] = useState(0)
  const [clipUrl, setClipUrl] = useState<string | null>(null)
  const [clipExtension, setClipExtension] = useState('webm')
  const [notice, setNotice] = useState('')
  const [guideOpen, setGuideOpen] = useState(false)
  const [volume, setVolume] = useState<number>(() => {
    try {
      const stored = window.localStorage.getItem('airjam-volume')
      if (stored === null) return DEFAULT_VOLUME
      const parsed = Number(stored)
      if (!Number.isFinite(parsed)) return DEFAULT_VOLUME
      return Math.min(MAX_VOLUME, Math.max(0, parsed))
    } catch {
      return DEFAULT_VOLUME
    }
  })
  const [volumeOpen, setVolumeOpen] = useState(false)
  const [perfMode, setPerfMode] = useState<'auto' | 'lite' | 'hd'>('auto')
  const [hud, setHud] = useState<HudState>(DEFAULT_HUD)
  const maskOnRef = useRef(true)
  const visualizerOnRef = useRef(true)
  const perfModeRef = useRef<'auto' | 'lite' | 'hd'>('auto')
  const lowPowerRef = useRef(false)
  const frameTimeAvgRef = useRef(16)
  const lastFrameAtRef = useRef(0)
  const detectTickRef = useRef(0)
  const lastDetectAtRef = useRef(0)
  const fadeCacheRef = useRef<{
    w: number
    h: number
    top: CanvasGradient
    bottom: CanvasGradient
  } | null>(null)
  const hudRef = useRef<HudState>(DEFAULT_HUD)
  const chordHistoryRef = useRef<Array<ChordRoot | null>>([])
  const activeRootRef = useRef<ChordRoot | null>(null)
  const disposedRef = useRef(false)
  const startingRef = useRef(false)
  const sessionTokenRef = useRef(0)
  const renderFailedRef = useRef(false)
  const detectFailedRef = useRef(false)

  const visionRef = useRef<AirJamVision | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const rafRef = useRef(0)
  const spritesRef = useRef<AirJamSprites | null>(null)

  const faceVisualRef = useRef<FaceVisual | null>(null)
  const handReadingsRef = useRef<HandReading[]>([])
  const lastFaceAtRef = useRef(0)
  const lastHandsAtRef = useRef(0)
  const lastVideoTimeRef = useRef(-1)
  const lastTimestampRef = useRef(0)
  const strumSamplesRef = useRef<Array<{ y: number; t: number }>>([])
  const strumSmoothRef = useRef<number | null>(null)
  const strumAnchorRef = useRef<{ x: number; y: number } | null>(null)
  const strumStrokeRef = useRef<{ dir: 'down' | 'up'; extreme: number } | null>(null)
  const chordAnchorRef = useRef<{ x: number; y: number } | null>(null)
  const lastStrumAtRef = useRef(0)
  const qualityRef = useRef<ChordQuality>('major')
  const burstRef = useRef<{ start: number; until: number; direction: 'down' | 'up' } | null>(null)

  const recorderRef = useRef<MediaRecorder | null>(null)
  const recordingStartRef = useRef(false)
  const micStreamRef = useRef<MediaStream | null>(null)
  const mixContextRef = useRef<AudioContext | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const recordedUrlRef = useRef<string | null>(null)
  const discardRecordingRef = useRef(false)
  const recordTimerRef = useRef<number | null>(null)
  const recordStartRef = useRef(0)
  const noticeTimerRef = useRef<number | null>(null)

  useEffect(() => {
    maskOnRef.current = maskOn
  }, [maskOn])

  useEffect(() => {
    visualizerOnRef.current = visualizerOn
  }, [visualizerOn])

  // Keep the audio engine's master gain in sync and remember the level for
  // the next session. This runs before the first AudioContext exists, so the
  // stored value is already applied when the context is created.
  useEffect(() => {
    airjamAudio.setVolume(volume)
    try {
      window.localStorage.setItem('airjam-volume', String(volume))
    } catch {
      /* private mode: keep the in-memory level */
    }
  }, [volume])

  function toggleVolumePanel() {
    setVolumeOpen((open) => {
      const next = !open
      if (next) setGuideOpen(false)
      return next
    })
  }

  function toggleGuidePanel() {
    setGuideOpen((open) => {
      const next = !open
      if (next) setVolumeOpen(false)
      return next
    })
  }

  function notify(message: string) {
    setNotice(message)
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current)
    noticeTimerRef.current = window.setTimeout(() => setNotice(''), 3400)
  }

  function releaseRecordingInputs() {
    const mic = micStreamRef.current
    micStreamRef.current = null
    mic?.getTracks().forEach((track) => track.stop())

    const ctx = mixContextRef.current
    mixContextRef.current = null
    if (ctx && ctx.state !== 'closed') {
      ctx.close().catch(() => {})
    }
  }

  function stopActiveRecorder(discard: boolean) {
    const recorder = recorderRef.current
    if (!recorder) return
    discardRecordingRef.current = discard
    try {
      if (recorder.state !== 'inactive') recorder.stop()
    } catch {
      /* already stopped */
    }
    recorderRef.current = null
    releaseRecordingInputs()
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current)
      recordTimerRef.current = null
    }
  }

  function teardown({ updateState = false }: { updateState?: boolean } = {}) {
    sessionTokenRef.current += 1
    startingRef.current = false
    recordingStartRef.current = false
    cancelAnimationFrame(rafRef.current)
    rafRef.current = 0
    stopActiveRecorder(true)
    releaseRecordingInputs()

    visionRef.current?.close()
    visionRef.current = null

    const video = videoRef.current
    if (video) {
      try {
        video.pause()
      } catch {
        /* not playing */
      }
      video.srcObject = null
    }

    const stream = streamRef.current
    streamRef.current = null
    stream?.getTracks().forEach((track) => track.stop())

    airjamAudio.dispose()

    faceVisualRef.current = null
    handReadingsRef.current = []
    lastFaceAtRef.current = 0
    lastHandsAtRef.current = 0
    lastVideoTimeRef.current = -1
    lastTimestampRef.current = 0
    strumSamplesRef.current = []
    strumSmoothRef.current = null
    strumAnchorRef.current = null
    strumStrokeRef.current = null
    chordAnchorRef.current = null
    burstRef.current = null
    lastStrumAtRef.current = 0
    qualityRef.current = 'major'
    chordHistoryRef.current = []
    activeRootRef.current = null
    renderFailedRef.current = false
    detectFailedRef.current = false

    if (updateState) {
      setRecording(false)
      setMicOn(false)
      setRecordSeconds(0)
      hudRef.current = DEFAULT_HUD
      setHud(DEFAULT_HUD)
    }
  }

  useEffect(() => {
    disposedRef.current = false
    return () => {
      disposedRef.current = true
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current)
      teardown({ updateState: false })
      if (recordedUrlRef.current) {
        URL.revokeObjectURL(recordedUrlRef.current)
        recordedUrlRef.current = null
      }
    }
    // teardown only touches refs and stable setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function startLoop() {
    cancelAnimationFrame(rafRef.current)
    const tick = () => {
      if (disposedRef.current) return
      try {
        renderFrame()
      } catch (err) {
        if (!renderFailedRef.current) {
          renderFailedRef.current = true
          console.warn('AirJam: render loop error', err)
        }
      }
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
  }

  function renderFrame() {
    const canvas = canvasRef.current
    const video = videoRef.current
    const root = rootRef.current
    if (!canvas || !root) return

    const frameStart = performance.now()
    if (lastFrameAtRef.current > 0) {
      const dt = frameStart - lastFrameAtRef.current
      frameTimeAvgRef.current = frameTimeAvgRef.current * 0.88 + dt * 0.12
      if (perfModeRef.current === 'auto') {
        if (!lowPowerRef.current && frameTimeAvgRef.current > 40) {
          lowPowerRef.current = true
        } else if (lowPowerRef.current && frameTimeAvgRef.current < 24) {
          lowPowerRef.current = false
        }
      }
    }
    lastFrameAtRef.current = frameStart

    const isLite =
      perfModeRef.current === 'lite' ||
      (perfModeRef.current === 'auto' && lowPowerRef.current)

    const width = root.clientWidth || window.innerWidth
    const height = root.clientHeight || window.innerHeight
    const dpr = isLite ? 1 : Math.min(window.devicePixelRatio || 1, 1.5)
    const pixelWidth = Math.max(1, Math.round(width * dpr))
    const pixelHeight = Math.max(1, Math.round(height * dpr))
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth
      canvas.height = pixelHeight
      fadeCacheRef.current = null
    }

    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    if (!video || video.readyState < 2 || !video.videoWidth) {
      ctx.clearRect(0, 0, width, height)
      return
    }

    const videoWidth = video.videoWidth
    const videoHeight = video.videoHeight
    const scale = Math.max(width / videoWidth, height / videoHeight)
    const drawWidth = videoWidth * scale
    const drawHeight = videoHeight * scale
    const drawX = (width - drawWidth) / 2
    const drawY = (height - drawHeight) / 2

    // Mirrored selfie view.
    ctx.save()
    ctx.translate(width, 0)
    ctx.scale(-1, 1)
    ctx.drawImage(video, drawX, drawY, drawWidth, drawHeight)
    ctx.restore()

    // Cached readability fades (avoid allocating CanvasGradients every frame).
    let fades = fadeCacheRef.current
    if (!fades || fades.w !== width || fades.h !== height) {
      const top = ctx.createLinearGradient(0, 0, 0, height * 0.24)
      top.addColorStop(0, 'rgba(0, 0, 0, 0.58)')
      top.addColorStop(1, 'rgba(0, 0, 0, 0)')
      const bottom = ctx.createLinearGradient(0, height * 0.66, 0, height)
      bottom.addColorStop(0, 'rgba(0, 0, 0, 0)')
      bottom.addColorStop(1, 'rgba(0, 0, 0, 0.62)')
      fades = { w: width, h: height, top, bottom }
      fadeCacheRef.current = fades
    }
    ctx.fillStyle = fades.top
    ctx.fillRect(0, 0, width, height * 0.24)
    ctx.fillStyle = fades.bottom
    ctx.fillRect(0, height * 0.66, width, height * 0.34)

    const rect: LandmarkRect = {
      viewWidth: width,
      viewHeight: height,
      videoWidth,
      videoHeight,
      drawX,
      drawY,
      drawWidth,
      drawHeight
    }

    const now = frameStart
    let detectedThisFrame = false
    const vision = visionRef.current
    const minDetectGap = isLite ? 38 : 22

    if (
      vision &&
      video.currentTime !== lastVideoTimeRef.current &&
      now - lastDetectAtRef.current >= minDetectGap
    ) {
      lastVideoTimeRef.current = video.currentTime
      lastDetectAtRef.current = now
      const timestamp = Math.max(now, lastTimestampRef.current + 1)
      lastTimestampRef.current = timestamp
      detectTickRef.current += 1

      try {
        // Decimate FaceLandmarker (runs every 3rd or 4th tick) since smoothFace
        // interpolates smoothly; HandLandmarker runs on every detection tick.
        const faceEvery = isLite ? 4 : 3
        const runFace =
          detectTickRef.current % faceEvery === 1 || !faceVisualRef.current

        const handResult = vision.hand.detectForVideo(video, timestamp)
        detectedThisFrame = true
        detectFailedRef.current = false

        if (runFace) {
          const faceResult = vision.face.detectForVideo(video, timestamp)
          const rawFace = faceResult.faceLandmarks?.[0]
          if (rawFace?.length) {
            const faceReading = readFace(mirrorLandmarks(rawFace))
            const visual = faceVisualFrom(faceReading, rect)
            faceVisualRef.current = smoothFace(faceVisualRef.current, visual)
            lastFaceAtRef.current = now
          } else if (now - lastFaceAtRef.current > 420) {
            faceVisualRef.current = null
          }
        }

        const rawHands = (handResult.landmarks || []).map((landmarks, index) => ({
          ...readHand(mirrorLandmarks(landmarks)),
          handedness: handResult.handedness?.[index]?.[0]?.categoryName ?? null
        }))

        if (rawHands.length) {
          const previous = handReadingsRef.current
          if (previous.length === 0) {
            rawHands.sort((a, b) => a.centerX - b.centerX)
            handReadingsRef.current = rawHands.map((hand) => smoothHand(undefined, hand))
          } else {
            // Match each detected hand to its nearest previous hand so moving
            // a hand up/down never swaps hand indices or blurs them together.
            const used = new Set<number>()
            handReadingsRef.current = rawHands.map((hand) => {
              let bestIdx = -1
              let bestDist = Number.POSITIVE_INFINITY
              for (let i = 0; i < previous.length; i += 1) {
                if (used.has(i)) continue
                const d = Math.hypot(
                  hand.centerX - previous[i].centerX,
                  hand.centerY - previous[i].centerY
                )
                if (d < bestDist) {
                  bestDist = d
                  bestIdx = i
                }
              }
              if (bestIdx >= 0 && bestDist < 0.35) {
                used.add(bestIdx)
                return smoothHand(previous[bestIdx], hand)
              }
              return smoothHand(undefined, hand)
            })
          }
          lastHandsAtRef.current = now
        } else if (now - lastHandsAtRef.current > 240) {
          handReadingsRef.current = []
        }
      } catch (err) {
        if (!detectFailedRef.current) {
          detectFailedRef.current = true
          console.warn('AirJam: landmark detection error', err)
        }
      }
    }

    const faceVisual = faceVisualRef.current
    const hands = handReadingsRef.current

    // Roles follow the chord signs instead of a required strum gesture, so
    // right- and left-handed players get the same experience. The left side
    // frets when nothing is making a sign; the right side strums.
    const roles = assignHandRoles(hands, chordAnchorRef.current)
    const chordHand = roles.chord >= 0 ? hands[roles.chord] : null
    const strumHand = roles.strum >= 0 ? hands[roles.strum] : null

    if (chordHand) {
      const anchor = chordAnchorRef.current
      // A different fretting hand means a different sign history.
      if (
        anchor &&
        Math.hypot(chordHand.centerX - anchor.x, chordHand.centerY - anchor.y) > 0.3
      ) {
        chordHistoryRef.current = []
      }
      chordAnchorRef.current = { x: chordHand.centerX, y: chordHand.centerY }
    } else {
      chordAnchorRef.current = null
    }

    // Deterministic hand-sign detection with a 4-frame / 3-vote debounce.
    let chordRoot = activeRootRef.current
    if (detectedThisFrame && chordHand) {
      const candidate = chordFromFingerStates(
        getFingerStates(chordHand.landmarks, chordHand.handedness)
      )
      const history = [...chordHistoryRef.current, candidate].slice(-4)
      chordHistoryRef.current = history

      const counts = new Map<ChordRoot, number>()
      for (const entry of history) {
        if (entry) counts.set(entry, (counts.get(entry) || 0) + 1)
      }
      let winner: ChordRoot | null = null
      let best = 0
      counts.forEach((count, root) => {
        if (count > best) {
          best = count
          winner = root
        }
      })

      if (winner && best >= 3) chordRoot = winner
      // Ready state: a fretting hand with no sign yet still shows C.
      if (!chordRoot) chordRoot = 'C'
      activeRootRef.current = chordRoot
    } else if (!chordHand) {
      chordRoot = null
      activeRootRef.current = null
      chordHistoryRef.current = []
    }

    let quality: ChordQuality = qualityRef.current
    if (chordHand) {
      quality = chordQualityFor(chordHand.wristY, faceVisual ? faceVisual.centerY : null)
      qualityRef.current = quality
    }
    const label = chordRoot ? chordLabel(chordRoot, quality) : ''

    let burst = burstRef.current
    let burstActive = !!burst && now < burst.until
    if (burst && !burstActive) {
      burstRef.current = null
      burst = null
    }

    // Any assigned strum hand can strum; no gesture is required. A fast flick
    // is caught frame-to-frame, a slower musical strum over a ~70ms window,
    // so both tempos register at 24-60 fps.
    const canStrum = detectedThisFrame && !!strumHand && !!chordRoot

    if (canStrum && strumHand && chordRoot) {
      // If the role moved to the other hand, restart the motion track.
      const anchor = strumAnchorRef.current
      if (
        anchor &&
        Math.hypot(strumHand.centerX - anchor.x, strumHand.centerY - anchor.y) > 0.28
      ) {
        strumSamplesRef.current = []
        strumSmoothRef.current = null
        strumStrokeRef.current = null
      }
      strumAnchorRef.current = { x: strumHand.centerX, y: strumHand.centerY }

      const rawTipY =
        strumHand.landmarks[8]?.y ?? strumHand.landmarks[0]?.y ?? strumHand.centerY
      const tipY = smoothTipY(strumSmoothRef.current, rawTipY)
      strumSmoothRef.current = tipY

      // One strum per stroke: after a strum, the hand must pull back ~0.022
      // against that stroke before the same motion can fire again. Without
      // this, a slow drag keeps accumulating travel and machine-guns chords.
      const stroke = strumStrokeRef.current
      let armed = true
      if (stroke) {
        if (stroke.dir === 'down') {
          if (tipY > stroke.extreme) stroke.extreme = tipY
          armed = tipY <= stroke.extreme - 0.022
        } else {
          if (tipY < stroke.extreme) stroke.extreme = tipY
          armed = tipY >= stroke.extreme + 0.022
        }
        if (armed) strumStrokeRef.current = null
      }

      const samples = strumSamplesRef.current
      samples.push({ y: tipY, t: now })
      while (samples.length > 16 || (samples.length > 0 && now - samples[0].t > 220)) {
        samples.shift()
      }

      const deltaY = strumTravel(samples, tipY, now)

      if (armed && deltaY !== 0 && now - lastStrumAtRef.current > 160) {
        lastStrumAtRef.current = now
        const direction: 'down' | 'up' = deltaY > 0 ? 'down' : 'up'
        burstRef.current = { start: now, until: now + 350, direction }
        burst = burstRef.current
        burstActive = true
        airjamAudio.strum(chordRoot, quality, direction)
        try {
          void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
        } catch {
          /* haptics unsupported */
        }
        strumSamplesRef.current = []
        strumStrokeRef.current = { dir: direction, extreme: tipY }
      }
    } else {
      strumSamplesRef.current = []
      strumSmoothRef.current = null
      strumAnchorRef.current = null
      strumStrokeRef.current = null
    }

    const strumStatus: StrumStatus = burstActive
      ? 'strumming'
      : strumHand
        ? 'analyzing'
        : 'not-detected'

    const nextHud: HudState = {
      label,
      root: chordRoot || '',
      quality,
      status: strumStatus,
      face: !!faceVisual,
      hands: hands.length
    }
    const previousHud = hudRef.current
    if (
      previousHud.label !== nextHud.label ||
      previousHud.root !== nextHud.root ||
      previousHud.quality !== nextHud.quality ||
      previousHud.status !== nextHud.status ||
      previousHud.face !== nextHud.face ||
      previousHud.hands !== nextHud.hands
    ) {
      hudRef.current = nextHud
      setHud(nextHud)
    }

    // --- Canvas overlays ---------------------------------------------------
    // Blur the tracked face before any landmarks or HUD so the hand tracking
    // stays readable on top of it.
    if (faceVisual && maskOnRef.current) {
      drawFaceBlur(ctx, {
        video,
        face: faceVisual,
        drawX,
        drawY,
        drawWidth,
        drawHeight
      })
    }

    drawLaneGuide(ctx, width, chordRoot)

    if (faceVisual) {
      drawFaceThreshold(
        ctx,
        width,
        drawY + (faceVisual.centerY + 0.04) * drawHeight,
        true
      )
    } else if (chordHand) {
      drawFaceThreshold(ctx, width, height * 0.45, false)
    }

    hands.forEach((hand) => {
      drawHandSkeleton(ctx, hand, rect, hand === strumHand ? '#ff3b4e' : '#ffb84d')
    })

    const sprites = spritesRef.current

    // The assigned strum hand carries its own sprite, so the chord frame only
    // needs to stay clear when the same hand somehow fills both roles.
    if (chordHand && chordRoot && label && chordHand !== strumHand) {
      const chordPoint = toCanvasPoint(
        { x: chordHand.centerX, y: chordHand.centerY, z: 0 },
        rect
      )
      const frameSize = clamp(
        handSpanPx(chordHand, rect) * 1.9,
        130,
        Math.min(width, height) * 0.42
      )
      const frameKey = label === 'Am' ? 'Am' : chordRoot
      const minorOverlay = quality === 'minor' && label !== 'Am' ? label : null

      drawSpriteFrame(
        ctx,
        sprites?.chords[frameKey],
        chordPoint.x,
        chordPoint.y,
        frameSize,
        minorOverlay
      )

      let pillY = chordPoint.y - frameSize * 0.62
      if (pillY < 112) pillY = chordPoint.y + frameSize * 0.62
      drawQualityPill(ctx, chordPoint.x, pillY, quality, width, height)
    }

    let strumPoint = { x: width * 0.82, y: height * 0.66, z: 0 }
    let strumSize = clamp(Math.min(width, height) * 0.3, 130, 230)
    let strumColumn = 1

    if (strumHand) {
      strumPoint = toCanvasPoint(
        { x: strumHand.centerX, y: strumHand.centerY, z: 0 },
        rect
      )
      strumSize = clamp(
        handSpanPx(strumHand, rect) * 1.75,
        120,
        Math.min(width, height) * 0.36
      )
      if (strumStatus === 'strumming' && burst) {
        strumColumn = Math.floor((now - burst.start) / 60) % 2 === 0 ? 2 : 3
      } else {
        strumColumn = 0
      }
    } else {
      ctx.save()
      ctx.setLineDash([8, 8])
      ctx.strokeStyle = 'rgba(255, 59, 78, 0.24)'
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.arc(strumPoint.x, strumPoint.y, strumSize * 0.48, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }

    drawSpriteFrame(ctx, sprites?.strum[strumColumn], strumPoint.x, strumPoint.y, strumSize)

    if (visualizerOnRef.current) {
      drawVisualizer(ctx, width, height, airjamAudio.frequencyData(), now)
    }
  }

  async function startSession() {
    if (startingRef.current) return
    teardown({ updateState: false })
    startingRef.current = true
    const token = sessionTokenRef.current
    const stale = () => disposedRef.current || sessionTokenRef.current !== token
    setPhase('starting')
    setError('')

    try {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        throw new Error('This browser does not expose a camera API. AirJam needs HTTPS or localhost.')
      }

      const isTouchPhone =
        typeof window !== 'undefined' &&
        (window.matchMedia?.('(pointer: coarse)')?.matches || navigator.maxTouchPoints > 0)
      const useHd = perfModeRef.current === 'hd' && !isTouchPhone

      let stream: MediaStream
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: 'user',
            width: { ideal: useHd ? 960 : 640 },
            height: { ideal: useHd ? 540 : 480 },
            frameRate: { ideal: 30, max: 30 }
          }
        })
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: 'user' }
        })
      }

      if (stale()) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }

      streamRef.current = stream
      const video = videoRef.current
      if (!video) throw new Error('The camera preview is unavailable. Reload AirJam and try again.')

      video.srcObject = stream
      video.muted = true
      await video.play().catch(() => {})
      await waitForVideo(video)

      if (stale()) {
        if (streamRef.current === stream) teardown({ updateState: false })
        else stream.getTracks().forEach((track) => track.stop())
        return
      }
      startLoop()

      await airjamAudio.resume()
      // Samples stream in behind the camera; the synth covers the gap.
      void airjamAudio.preload()

      const sprites = await loadAirJamSprites()
      if (stale()) return
      spritesRef.current = sprites

      const vision = await createAirJamVision()
      if (stale()) {
        vision.close()
        return
      }

      visionRef.current = vision
      setPhase('ready')

      if (!sprites.chordReady || !sprites.strumReady) {
        notify('Using built-in HUD frames — add the sprite sheets for the full neon look.')
      }
    } catch (err) {
      if (stale()) return
      teardown({ updateState: false })
      setError(describeStartError(err))
      setPhase('error')
    } finally {
      startingRef.current = false
    }
  }

  function toggleMask() {
    setMaskOn((current) => {
      const next = !current
      maskOnRef.current = next
      return next
    })
  }

  function toggleVisualizer() {
    setVisualizerOn((current) => {
      const next = !current
      visualizerOnRef.current = next
      return next
    })
  }

  function closeClip() {
    if (recordedUrlRef.current) {
      URL.revokeObjectURL(recordedUrlRef.current)
      recordedUrlRef.current = null
    }
    setClipUrl(null)
  }

  function stopRecording() {
    const recorder = recorderRef.current
    if (!recorder) return
    discardRecordingRef.current = false
    try {
      if (recorder.state !== 'inactive') recorder.stop()
    } catch {
      /* already stopped */
    }
  }

  async function toggleRecording() {
    if (recorderRef.current) {
      stopRecording()
      return
    }
    if (recordingStartRef.current) return

    const canvas = canvasRef.current
    if (!canvas) return
    if (typeof MediaRecorder === 'undefined') {
      notify('Clip recording is not supported in this browser.')
      return
    }
    recordingStartRef.current = true

    await airjamAudio.resume()

    let canvasStream: MediaStream
    try {
      canvasStream = canvas.captureStream(30)
    } catch {
      recordingStartRef.current = false
      notify('This browser cannot capture the AR canvas.')
      return
    }

    const sessionToken = sessionTokenRef.current

    // Open the microphone only while recording. A denied or missing mic never
    // blocks the clip: the guitar still records through the shared audio bus.
    let micStream: MediaStream | null = null
    try {
      micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        },
        video: false
      })
    } catch {
      notify('Microphone blocked — recording the guitar only.')
    }
    if (disposedRef.current || sessionTokenRef.current !== sessionToken) {
      micStream?.getTracks().forEach((track) => track.stop())
      canvasStream.getTracks().forEach((track) => track.stop())
      recordingStartRef.current = false
      return
    }
    micStreamRef.current = micStream

    // Mix the guitar bus and the mic into one audio track; a MediaRecorder
    // only carries one audio track reliably.
    const airjamStream = airjamAudio.audioStream()
    let mixedAudio: MediaStream | null = null
    let mixContext: AudioContext | null = null
    if (micStream || airjamStream) {
      try {
        mixContext = new AudioContext()
        await mixContext.resume().catch(() => {})
        // Safari can keep a non-gesture context suspended; fall back rather
        // than recording a silent mix.
        if (mixContext.state !== 'running') throw new Error('mixer suspended')
        const destination = mixContext.createMediaStreamDestination()

        if (airjamStream) {
          const guitar = mixContext.createMediaStreamSource(airjamStream)
          const guitarGain = mixContext.createGain()
          guitarGain.gain.value = 1
          guitar.connect(guitarGain)
          guitarGain.connect(destination)
        }
        if (micStream) {
          const mic = mixContext.createMediaStreamSource(micStream)
          const micGain = mixContext.createGain()
          micGain.gain.value = 0.9
          mic.connect(micGain)
          micGain.connect(destination)
        }

        mixContextRef.current = mixContext
        mixedAudio = destination.stream
      } catch {
        if (mixContext && mixContext.state !== 'closed') mixContext.close().catch(() => {})
        mixContext = null
        mixedAudio = null
      }
    }

    const audioTracks = mixedAudio
      ? mixedAudio.getAudioTracks()
      : [
          ...(airjamStream?.getAudioTracks() ?? []),
          ...(micStream?.getAudioTracks() ?? [])
        ]
    for (const track of audioTracks) canvasStream.addTrack(track)

    const mimeType = pickMimeType()
    const options: MediaRecorderOptions = {
      videoBitsPerSecond: 6_000_000,
      audioBitsPerSecond: 128_000
    }
    if (mimeType) options.mimeType = mimeType

    let recorder: MediaRecorder
    try {
      recorder = new MediaRecorder(canvasStream, options)
    } catch {
      canvasStream.getTracks().forEach((track) => track.stop())
      releaseRecordingInputs()
      recordingStartRef.current = false
      notify('Clip recording could not start on this device.')
      return
    }

    const activeMime = recorder.mimeType || mimeType || 'video/webm'

    if (recordedUrlRef.current) {
      URL.revokeObjectURL(recordedUrlRef.current)
      recordedUrlRef.current = null
      setClipUrl(null)
    }

    chunksRef.current = []
    discardRecordingRef.current = false
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) chunksRef.current.push(event.data)
    }
    recorder.onstop = () => {
      recorderRef.current = null
      if (recordTimerRef.current) {
        window.clearInterval(recordTimerRef.current)
        recordTimerRef.current = null
      }
      setRecording(false)
      setMicOn(false)

      // Only stop the captured video tracks plus the mic/mix inputs. The
      // shared guitar bus must survive for the next clip.
      canvasStream.getVideoTracks().forEach((track) => track.stop())
      releaseRecordingInputs()

      if (discardRecordingRef.current) {
        discardRecordingRef.current = false
        chunksRef.current = []
        return
      }

      const blob = new Blob(chunksRef.current, { type: activeMime })
      chunksRef.current = []
      if (!blob.size) {
        notify('The clip was empty. Try recording again.')
        return
      }
      const url = URL.createObjectURL(blob)
      recordedUrlRef.current = url
      setClipExtension(activeMime.includes('mp4') ? 'mp4' : 'webm')
      setClipUrl(url)
    }

    recorder.start(250)
    recorderRef.current = recorder
    recordingStartRef.current = false
    recordStartRef.current = Date.now()
    setRecordSeconds(0)
    setRecording(true)
    setMicOn(!!micStream)
    recordTimerRef.current = window.setInterval(() => {
      setRecordSeconds(Math.floor((Date.now() - recordStartRef.current) / 1000))
    }, 500)
  }

  function cyclePerfMode() {
    setPerfMode((prev) => {
      const next = prev === 'auto' ? 'lite' : prev === 'lite' ? 'hd' : 'auto'
      perfModeRef.current = next
      lowPowerRef.current = next === 'lite'
      const label =
        next === 'lite'
          ? 'Smooth mode (60fps priority)'
          : next === 'hd'
            ? 'HD mode'
            : 'Auto performance mode'
      notify(label)
      return next
    })
  }

  function handleClose() {
    teardown({ updateState: true })
    setPhase('idle')
    if (window.history.length > 1) navigate(-1)
    else navigate('/')
  }

  const cameraLive = phase === 'starting' || phase === 'ready'
  const activeIndex = hud.root ? CHORD_ROOTS.indexOf(hud.root) : -1

  return (
    <div className="aj-root" ref={rootRef}>
      <video ref={videoRef} className="aj-video" playsInline muted autoPlay />
      <canvas ref={canvasRef} className="aj-canvas" />

      <div className="aj-top">
        <button type="button" className="aj-icon-btn" onClick={handleClose} aria-label="Back">
          <ArrowLeft size={20} />
        </button>
        <div className="aj-brand">
          <span>AIRJAM</span>
          <strong>AR</strong>
        </div>
        <div className="aj-chips">
          <button
            type="button"
            className={`aj-chip${perfMode === 'lite' ? ' is-on' : ''}`}
            onClick={cyclePerfMode}
            title="Switch performance mode"
          >
            <Gauge size={12} />
            {perfMode === 'lite' ? 'Smooth' : perfMode === 'hd' ? 'HD' : 'Auto'}
          </button>
          <span className={`aj-chip${hud.face ? ' is-on' : ''}`}>
            <ScanFace size={12} />
            {hud.face ? 'Face' : 'No face'}
          </span>
          <span className={`aj-chip${hud.hands > 0 ? ' is-on' : ''}`}>
            <Hand size={12} />
            {hud.hands}
          </span>
          {hud.label && (
            <span className={`aj-chip aj-chip--${hud.quality}`}>
              {hud.label}
              {hud.quality === 'major' ? ' ▲' : ' ▼'}
            </span>
          )}
        </div>
      </div>

      <div className={`aj-guide${cameraLive ? ' aj-guide--dock' : ''}`}>
        {!cameraLive && (
          <button
            type="button"
            className="aj-guide__toggle"
            onClick={toggleGuidePanel}
            aria-expanded={guideOpen}
            aria-controls="aj-chord-guide"
          >
            <Hand size={14} />
            <span>Chord Guide</span>
            <ChevronDown
              size={14}
              className={`aj-guide__chev${guideOpen ? ' is-open' : ''}`}
            />
          </button>
        )}

        {guideOpen && (
          <div className="aj-guide__panel" id="aj-chord-guide">
            <div className="aj-guide__grid">
              {CHORD_GUIDE.map((entry) => {
                const active = hud.root === entry.chord
                return (
                  <div
                    key={entry.chord}
                    className={`aj-guide__row${active ? ' is-active' : ''}`}
                  >
                    <HandSignIcon fingers={entry.fingers} active={active} />
                    <div className="aj-guide__copy">
                      <strong>{entry.chord}</strong>
                      <small>{entry.hint}</small>
                    </div>
                  </div>
                )
              })}
            </div>
            <div
              className={`aj-guide__strum${hud.status === 'strumming' ? ' is-active' : ''}`}
            >
              <HandSignIcon fingers={[1, 1, 0, 0, 0]} active={hud.status === 'strumming'} />
              <div className="aj-guide__copy">
                <strong>Strum hand</strong>
                <small>
                  The other hand, any shape. Move it up or down to strum the
                  active chord.
                </small>
              </div>
            </div>
            <p className="aj-guide__foot">
              Above face height = major. Drop the hand below the face line for{' '}
              <strong>Cm, Dm, Em…</strong>
            </p>
          </div>
        )}
      </div>

      {recording && (
        <div className="aj-rec" role="status">
          <span className="aj-rec__dot" />
          REC {formatClock(recordSeconds)}
          {micOn && <span className="aj-rec__mic">MIC</span>}
        </div>
      )}

      {phase === 'idle' || phase === 'error' ? (
        <div className="aj-gate">
          <div className="aj-gate__card">
            <div className="aj-gate__badge">
              <Guitar size={30} />
            </div>
            <span className="aj-eyebrow">Missing Sound Labs</span>
            <h1>AirJam AR</h1>
            <p>
              Air-guitar with your webcam. Show one of the seven hand signs to
              set the root chord, then move your other hand up or down to strum.
              Keep the chord hand at face height for <strong>major</strong>,
              drop it below for <strong>minor</strong>. Tap{' '}
              <strong>Chord Guide</strong> to learn the signs.
            </p>
            {phase === 'error' && error && <p className="aj-error">{error}</p>}
            <button type="button" className="aj-start" onClick={startSession}>
              <Camera size={18} />
              Start AirJam
            </button>
            <p className="aj-fineprint">
              Camera, guitar and mic stay on this device. The microphone is only
              used while a clip is recording. No uploads, and no recordings
              unless you tap Record.
            </p>
          </div>
        </div>
      ) : null}

      {phase === 'starting' && (
        <div className="aj-loading" role="status">
          <Loader2 size={16} className="aj-spin" />
          Loading face + hand tracking…
        </div>
      )}

      {notice && <div className="aj-notice">{notice}</div>}

      {clipUrl && (
        <div className="aj-clip">
          <div className="aj-clip__head">
            <strong>AirJam clip</strong>
            <button type="button" className="aj-icon-btn" onClick={closeClip} aria-label="Close clip">
              <X size={18} />
            </button>
          </div>
          <video className="aj-clip__video" src={clipUrl} controls playsInline />
          <div className="aj-clip__actions">
            <a
              className="aj-btn aj-btn--save"
              href={clipUrl}
              download={`airjam-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${clipExtension}`}
            >
              <Download size={18} />
              <span>Save clip</span>
            </a>
            <button type="button" className="aj-btn" onClick={closeClip}>
              <X size={18} />
              <span>Discard</span>
            </button>
          </div>
        </div>
      )}

      {cameraLive && volumeOpen && (
        <div className="aj-volume" id="aj-volume" role="group" aria-label="Output volume">
          <div className="aj-volume__head">
            <span>Output volume</span>
            <strong>{Math.round(volume * 100)}%</strong>
          </div>
          <input
            type="range"
            min={0}
            max={MAX_VOLUME}
            step={0.01}
            value={volume}
            onChange={(event) => setVolume(Number(event.target.value))}
            aria-label="Output volume"
          />
          <div className="aj-volume__foot">
            <button type="button" onClick={() => setVolume(0)}>
              Mute
            </button>
            <button type="button" onClick={() => setVolume(DEFAULT_VOLUME)}>
              Reset
            </button>
          </div>
        </div>
      )}

      {cameraLive && (
        <div className="aj-dock">
          <button
            type="button"
            className={`aj-btn${maskOn ? ' is-on' : ''}`}
            onClick={toggleMask}
            aria-pressed={maskOn}
          >
            <EyeOff size={20} />
            <span>Blur Face</span>
          </button>
          <button
            type="button"
            className={`aj-btn${visualizerOn ? ' is-on' : ''}`}
            onClick={toggleVisualizer}
            aria-pressed={visualizerOn}
          >
            <AudioLines size={20} />
            <span>Visualizer</span>
          </button>
          <button
            type="button"
            className={`aj-btn${guideOpen ? ' is-on' : ''}`}
            onClick={toggleGuidePanel}
            aria-expanded={guideOpen}
            aria-controls="aj-chord-guide"
          >
            <BookOpen size={20} />
            <span>Guide</span>
          </button>
          <button
            type="button"
            className={`aj-btn${volumeOpen ? ' is-on' : ''}${volume === 0 ? ' is-muted' : ''}`}
            onClick={toggleVolumePanel}
            aria-expanded={volumeOpen}
            aria-controls="aj-volume"
          >
            {volume === 0 ? <VolumeX size={20} /> : <Volume2 size={20} />}
            <span>{volume === 0 ? 'Muted' : `Vol ${Math.round(volume * 100)}%`}</span>
          </button>
          <button
            type="button"
            className={`aj-btn aj-btn--record${recording ? ' is-recording' : ''}`}
            onClick={toggleRecording}
            disabled={phase !== 'ready'}
            aria-pressed={recording}
            aria-label="Record clip"
          >
            {recording ? <Square size={18} /> : <Circle size={20} />}
            <span>{recording ? 'Stop' : 'Record'}</span>
          </button>
          <button type="button" className="aj-btn" onClick={handleClose}>
            <ArrowLeft size={20} />
            <span>Close</span>
          </button>
        </div>
      )}

      {phase === 'ready' && (
        <div className="aj-hint">
          <span className={activeIndex >= 0 ? 'is-live' : ''}>
            Chord {activeIndex >= 0 ? CHORD_ROOTS[activeIndex] : '—'}
          </span>
          <span>Face height = Major</span>
          <span>Below face = Minor</span>
        </div>
      )}
    </div>
  )
}
