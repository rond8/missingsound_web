import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronLeft,
  Headphones,
  Mic,
  MicOff,
  Music2,
  Play,
  RotateCcw,
  Square,
  Volume2
} from 'lucide-react'
import usePitchDetector from '../hooks/usePitchDetector'
import {
  buildTimeline,
  formatSeconds,
  gradeForAccuracy,
  midiToLabel,
  pitchTone
} from '../lib/vocal'

const PAST_SECONDS = 3.2
const FUTURE_SECONDS = 4.8
const RED = '#FF4D4D'
const RED_SOFT = '#FF7A7A'

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

function roundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + width, y, x + width, y + height, r)
  ctx.arcTo(x + width, y + height, x, y + height, r)
  ctx.arcTo(x, y + height, x, y, r)
  ctx.arcTo(x, y, x + width, y, r)
  ctx.closePath()
}

export default function VocalPracticeCanvas({ lesson, range, onComplete, onExit }) {
  const { timeline, noteDuration, leadIn, totalDuration } = useMemo(
    () => buildTimeline(lesson, range),
    [lesson, range]
  )

  const {
    listening,
    error: micError,
    pitch,
    pitchRef,
    level,
    start,
    stop,
    synth,
    supported
  } = usePitchDetector({ rmsThreshold: 0.01 })

  const [phase, setPhase] = useState('ready')
  const [guideTones, setGuideTones] = useState(true)
  const [elapsed, setElapsed] = useState(0)
  const [accuracy, setAccuracy] = useState(0)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [previewing, setPreviewing] = useState(false)
  const [sessionError, setSessionError] = useState('')
  const [lastResult, setLastResult] = useState(null)

  const canvasRef = useRef(null)
  const phaseRef = useRef('ready')
  const guideRef = useRef(true)
  const timelineRef = useRef(timeline)
  const noteDurationRef = useRef(noteDuration)
  const totalDurationRef = useRef(totalDuration)
  const leadInRef = useRef(leadIn)
  const onCompleteRef = useRef(onComplete)
  const sessionRafRef = useRef(null)
  const previewTimerRef = useRef(null)
  const historyRef = useRef([])
  const lastHistoryTsRef = useRef(0)
  const sessionRef = useRef({
    active: false,
    startAt: 0,
    finalElapsed: 0,
    lastIndex: -1,
    lastCountdown: null,
    lastUi: 0,
    scores: null
  })

  phaseRef.current = phase
  guideRef.current = guideTones
  timelineRef.current = timeline
  noteDurationRef.current = noteDuration
  totalDurationRef.current = totalDuration
  leadInRef.current = leadIn
  onCompleteRef.current = onComplete

  const setPhaseSafe = useCallback((next) => {
    phaseRef.current = next
    setPhase(next)
  }, [])

  const freshScores = () => ({
    weighted: 0,
    count: 0,
    good: 0,
    voiced: 0,
    perNote: new Map(),
    lastScoredTs: 0,
    lastMissTs: 0
  })

  const resetVisuals = useCallback(() => {
    historyRef.current = []
    lastHistoryTsRef.current = 0
    setElapsed(0)
    setAccuracy(0)
    setActiveIndex(-1)
    setLastResult(null)
  }, [])

  const finishSession = useCallback(() => {
    const session = sessionRef.current
    if (!session.active) return
    session.active = false
    session.finalElapsed = Math.max(0, (performance.now() - session.startAt) / 1000)
    if (sessionRafRef.current) cancelAnimationFrame(sessionRafRef.current)
    sessionRafRef.current = null
    stop()
    synth.stopTones()

    const scores = session.scores || freshScores()
    const finalAccuracy = scores.count
      ? Math.round((scores.weighted / scores.count) * 100)
      : 0
    let notesHit = 0
    for (let i = 0; i < timelineRef.current.length; i++) {
      const noteScore = scores.perNote.get(i)
      if (noteScore && noteScore.count && noteScore.weighted / noteScore.count >= 0.5) {
        notesHit++
      }
    }

    const result = {
      accuracy: finalAccuracy,
      durationSeconds: Math.max(1, Math.round(session.finalElapsed)),
      notesHit,
      notesTotal: timelineRef.current.length,
      goodRatio: scores.count ? Math.round((scores.good / scores.count) * 100) : 0,
      totalSamples: scores.count
    }

    setAccuracy(finalAccuracy)
    setElapsed(Math.max(session.finalElapsed + leadIn, totalDurationRef.current))
    setActiveIndex(timelineRef.current.length - 1)
    setLastResult(result)
    setPhaseSafe('complete')
    onCompleteRef.current?.(result)
  }, [leadIn, setPhaseSafe, stop, synth])

  const loop = useCallback(
    (now) => {
      const session = sessionRef.current
      if (!session.active) return

      const timelineNow = timelineRef.current
      const durationNow = noteDurationRef.current
      const rawElapsed = (now - session.startAt) / 1000

      if (rawElapsed < 0) {
        const countdown = Math.ceil(-rawElapsed)
        if (session.lastCountdown !== countdown) {
          session.lastCountdown = countdown
          setPhaseSafe('countdown')
        }
        sessionRafRef.current = requestAnimationFrame(loop)
        return
      }

      if (phaseRef.current !== 'singing') setPhaseSafe('singing')

      const index = Math.floor(rawElapsed / durationNow)
      if (index >= timelineNow.length) {
        finishSession()
        return
      }

      const target = timelineNow[index]
      if (index !== session.lastIndex) {
        session.lastIndex = index
        setActiveIndex(index)
        if (guideRef.current) {
          synth.playTone(target.midi, {
            duration: Math.min(durationNow * 0.92, 1.35),
            gain: 0.085,
            type: 'triangle'
          })
        }
      }

      const scores = session.scores
      const noteElapsed = rawElapsed - index * durationNow

      if (scores && noteElapsed > 0.08) {
        const reading = pitchRef.current
        // A reading is fresh for a short window. Frames between detector
        // updates must NOT count as misses, or holding a clean note would be
        // punished for the detector's ~30ms throttle.
        const fresh = reading && now - reading.ts < 90
        if (fresh && reading.ts > scores.lastScoredTs) {
          scores.lastScoredTs = reading.ts
          const cents = (reading.midiFloat - target.midi) * 100
          const abs = Math.abs(cents)
          const weight = abs <= 15 ? 1 : abs <= 35 ? 0.55 : abs <= 60 ? 0.15 : 0
          scores.weighted += weight
          scores.count++
          if (abs <= 15) scores.good++
          scores.voiced++

          let noteScore = scores.perNote.get(index)
          if (!noteScore) {
            noteScore = { weighted: 0, count: 0, good: 0 }
            scores.perNote.set(index, noteScore)
          }
          noteScore.weighted += weight
          noteScore.count++
          if (abs <= 15) noteScore.good++
        } else if (!fresh && now - scores.lastMissTs > 120) {
          scores.lastMissTs = now
          scores.count++
          let noteScore = scores.perNote.get(index)
          if (!noteScore) {
            noteScore = { weighted: 0, count: 0, good: 0 }
            scores.perNote.set(index, noteScore)
          }
          noteScore.count++
        }
      }

      if (now - session.lastUi > 120) {
        session.lastUi = now
        setElapsed(rawElapsed + leadInRef.current)
        setAccuracy(scores?.count ? Math.round((scores.weighted / scores.count) * 100) : 0)
      }

      sessionRafRef.current = requestAnimationFrame(loop)
    },
    [finishSession, pitchRef, setPhaseSafe, synth]
  )

  const startSession = useCallback(async () => {
    if (phaseRef.current === 'singing' || phaseRef.current === 'countdown') return
    setSessionError('')
    setLastResult(null)

    const ok = await start()
    if (!ok) return

    synth.ensureContext()
    if (sessionRafRef.current) cancelAnimationFrame(sessionRafRef.current)
    historyRef.current = []
    lastHistoryTsRef.current = 0
    sessionRef.current = {
      active: true,
      startAt: performance.now() + leadIn * 1000,
      finalElapsed: 0,
      lastIndex: -1,
      lastCountdown: null,
      lastUi: 0,
      scores: freshScores()
    }
    setAccuracy(0)
    setActiveIndex(-1)
    setElapsed(0)
    setPhaseSafe('countdown')
    sessionRafRef.current = requestAnimationFrame(loop)
  }, [leadIn, loop, setPhaseSafe, start, synth])

  const cancelSession = useCallback(() => {
    const session = sessionRef.current
    session.active = false
    if (sessionRafRef.current) cancelAnimationFrame(sessionRafRef.current)
    sessionRafRef.current = null
    stop()
    synth.stopTones()
    setPhaseSafe('ready')
    resetVisuals()
  }, [resetVisuals, setPhaseSafe, stop, synth])

  const handleExit = useCallback(() => {
    cancelSession()
    onExit?.()
  }, [cancelSession, onExit])

  const previewMelody = useCallback(() => {
    if (previewing) {
      synth.stopTones()
      setPreviewing(false)
      clearTimeout(previewTimerRef.current)
      return
    }
    if (phaseRef.current === 'singing' || phaseRef.current === 'countdown') return

    synth.ensureContext()
    const timelineNow = timelineRef.current
    const firstRoundLength = Math.max(
      1,
      Array.isArray(lesson?.sequence) && lesson.sequence.length
        ? lesson.sequence.length
        : Math.round(timelineNow.length / Math.max(1, Number(lesson?.rounds) || 1))
    )
    const midis = timelineNow.slice(0, firstRoundLength).map((note) => note.midi)
    const duration = noteDurationRef.current
    synth.playSequence(midis, {
      noteDuration: duration,
      gap: 0.03,
      gain: 0.1,
      type: 'triangle'
    })
    setPreviewing(true)
    clearTimeout(previewTimerRef.current)
    previewTimerRef.current = setTimeout(
      () => setPreviewing(false),
      (midis.length * (duration + 0.03) + 0.35) * 1000
    )
  }, [lesson, previewing, synth])

  // ---- Canvas animation ---------------------------------------------------
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let raf = 0
    let lastPitchTs = 0

    const draw = (now) => {
      raf = requestAnimationFrame(draw)
      const rect = canvas.getBoundingClientRect()
      const width = Math.max(1, Math.round(rect.width))
      const height = Math.max(1, Math.round(rect.height))
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr)
        canvas.height = Math.round(height * dpr)
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      const session = sessionRef.current
      const notes = timelineRef.current
      const durationNow = noteDurationRef.current
      const totalNow = totalDurationRef.current
      const leadInNow = leadInRef.current
      const isComplete = phaseRef.current === 'complete'
      const isRunning = session.active

      let elapsedNow = 0
      if (isRunning) {
        // Musical time includes the lead-in so it lines up with note.start.
        elapsedNow = Math.max(0, (now - session.startAt) / 1000) + leadInNow
      } else if (isComplete) {
        elapsedNow = (session.finalElapsed || 0) + leadInNow
      } else {
        // A slow idle scroll makes the highway feel alive before the singer
        // starts. It has no effect on scoring or timing.
        elapsedNow = ((now / 1000) * 0.42) % Math.max(1, totalNow)
      }

      // Record pitch history for the glowing trail (only once singing starts).
      const reading = pitchRef.current
      if (isRunning && now >= session.startAt && reading && reading.ts !== lastPitchTs) {
        lastPitchTs = reading.ts
        historyRef.current.push({ t: elapsedNow, midi: reading.midiFloat, ts: reading.ts })
        const cutoff = elapsedNow - 8
        while (historyRef.current.length && historyRef.current[0].t < cutoff) {
          historyRef.current.shift()
        }
      }
      if (!isRunning && !isComplete && historyRef.current.length) {
        historyRef.current = []
      }

      // ---- Background ------------------------------------------------
      const bg = ctx.createLinearGradient(0, 0, 0, height)
      bg.addColorStop(0, '#0C0709')
      bg.addColorStop(0.55, '#160A0D')
      bg.addColorStop(1, '#080405')
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, width, height)

      const glow = ctx.createRadialGradient(
        width * 0.55,
        height * 0.45,
        0,
        width * 0.55,
        height * 0.45,
        width * 0.7
      )
      glow.addColorStop(0, 'rgba(255, 77, 77, 0.1)')
      glow.addColorStop(1, 'rgba(255, 77, 77, 0)')
      ctx.fillStyle = glow
      ctx.fillRect(0, 0, width, height)

      // ---- Pitch range mapping --------------------------------------
      const midis = notes.map((note) => note.midi)
      const minNote = Math.min(...midis)
      const maxNote = Math.max(...midis)
      let low = minNote - 5
      let high = maxNote + 5
      if (high - low < 14) {
        const mid = (high + low) / 2
        low = Math.round(mid - 7)
        high = low + 14
      }
      const padTop = 18
      const padBottom = 18
      const plotHeight = Math.max(40, height - padTop - padBottom)
      const yForMidi = (midi) =>
        padTop + ((high - midi) / Math.max(1, high - low)) * plotHeight

      const nowX = width * (PAST_SECONDS / (PAST_SECONDS + FUTURE_SECONDS))
      const pxPerSecond = width / (PAST_SECONDS + FUTURE_SECONDS)
      const xForTime = (time) => nowX + (time - elapsedNow) * pxPerSecond

      // ---- Time grid -------------------------------------------------
      ctx.lineWidth = 1
      const firstGrid = Math.floor(elapsedNow - PAST_SECONDS)
      const lastGrid = Math.ceil(elapsedNow + FUTURE_SECONDS)
      for (let second = firstGrid; second <= lastGrid; second++) {
        const x = xForTime(second)
        if (x < 0 || x > width) continue
        ctx.strokeStyle = second % 2 === 0 ? 'rgba(255,255,255,0.055)' : 'rgba(255,255,255,0.025)'
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x, height)
        ctx.stroke()
      }

      // ---- Semitone lanes -------------------------------------------
      ctx.font = '10px "Space Mono", monospace'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      for (let midi = Math.ceil(low); midi <= Math.floor(high); midi++) {
        const y = yForMidi(midi)
        const isC = ((midi % 12) + 12) % 12 === 0
        ctx.strokeStyle = isC ? 'rgba(255,77,77,0.18)' : 'rgba(255,255,255,0.045)'
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(width, y)
        ctx.stroke()

        if (isC || midi % 2 === 0) {
          ctx.fillStyle = isC ? 'rgba(255,77,77,0.72)' : 'rgba(246,233,234,0.26)'
          ctx.fillText(midiToLabel(midi), 8, y)
        }
      }

      // ---- Target note bars -----------------------------------------
      const activeIdx = isRunning
        ? Math.max(0, Math.floor((elapsedNow - leadInNow) / durationNow))
        : -1
      const barHeight = Math.max(12, Math.min(26, (plotHeight / Math.max(1, high - low)) * 0.66))

      for (const note of notes) {
        const x1 = xForTime(note.start)
        const x2 = xForTime(note.end)
        if (x2 < -30 || x1 > width + 30) continue
        const barWidth = Math.max(4, x2 - x1)
        const y = yForMidi(note.midi) - barHeight / 2
        const active = note.index === activeIdx

        ctx.save()
        if (active) {
          ctx.shadowColor = 'rgba(255, 77, 77, 0.7)'
          ctx.shadowBlur = 18
          ctx.fillStyle = 'rgba(255, 77, 77, 0.24)'
          ctx.strokeStyle = RED
        } else {
          ctx.fillStyle = 'rgba(255, 122, 122, 0.13)'
          ctx.strokeStyle = 'rgba(255, 122, 122, 0.55)'
        }
        ctx.lineWidth = active ? 2 : 1.25
        roundedRect(ctx, x1, y, barWidth, barHeight, 6)
        ctx.fill()
        ctx.stroke()
        ctx.restore()

        if (barWidth > 28) {
          ctx.save()
          ctx.beginPath()
          ctx.rect(x1 + 4, y, barWidth - 8, barHeight)
          ctx.clip()
          ctx.fillStyle = active ? '#FFF5F5' : 'rgba(255, 122, 122, 0.92)'
          ctx.font = '700 11px "Space Mono", monospace'
          ctx.textAlign = 'center'
          ctx.fillText(note.label, x1 + barWidth / 2, y + barHeight / 2 + 0.5)
          ctx.restore()
        }
      }

      // ---- Pitch trail ----------------------------------------------
      const history = historyRef.current
      if (history.length > 1) {
        const targetAt = (time) => {
          for (const note of notes) {
            if (time >= note.start && time < note.end) return note
          }
          return null
        }
        const groups = new Map()
        let previous = null
        for (const point of history) {
          const x = xForTime(point.t)
          const y = clamp(yForMidi(point.midi), padTop - 6, height - padBottom + 6)
          if (previous) {
            const target = targetAt(point.t)
            const tone =
              target == null
                ? { color: RED, glow: 'rgba(255,77,77,0.5)' }
                : pitchTone((point.midi - target.midi) * 100)
            const key = tone.color
            if (!groups.has(key)) groups.set(key, { tone, segments: [] })
            groups.get(key).segments.push([previous.x, previous.y, x, y])
          }
          previous = { x, y }
        }

        for (const { tone, segments } of groups.values()) {
          ctx.save()
          ctx.strokeStyle = tone.color
          ctx.shadowColor = tone.glow
          ctx.shadowBlur = 14
          ctx.lineWidth = 4
          ctx.lineCap = 'round'
          ctx.lineJoin = 'round'
          ctx.beginPath()
          for (const [x1, y1, x2, y2] of segments) {
            ctx.moveTo(x1, y1)
            ctx.lineTo(x2, y2)
          }
          ctx.stroke()
          ctx.restore()
        }
      }

      // ---- Live pitch head ------------------------------------------
      if (isRunning && reading) {
        const target =
          activeIdx >= 0 && activeIdx < notes.length ? notes[activeIdx] : null
        const tone = target
          ? pitchTone((reading.midiFloat - target.midi) * 100)
          : pitchTone(reading.cents)
        const x = nowX
        const y = clamp(yForMidi(reading.midiFloat), padTop - 6, height - padBottom + 6)
        ctx.save()
        ctx.shadowColor = tone.glow
        ctx.shadowBlur = 24
        ctx.fillStyle = tone.color
        ctx.beginPath()
        ctx.arc(x, y, 7, 0, Math.PI * 2)
        ctx.fill()
        ctx.shadowBlur = 0
        ctx.fillStyle = '#FFFFFF'
        ctx.beginPath()
        ctx.arc(x, y, 2.4, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }

      // ---- Now line -------------------------------------------------
      ctx.save()
      const nowGradient = ctx.createLinearGradient(0, 0, 0, height)
      nowGradient.addColorStop(0, 'rgba(255,77,77,0)')
      nowGradient.addColorStop(0.15, 'rgba(255,77,77,0.6)')
      nowGradient.addColorStop(0.85, 'rgba(255,77,77,0.6)')
      nowGradient.addColorStop(1, 'rgba(255,77,77,0)')
      ctx.strokeStyle = nowGradient
      ctx.lineWidth = 1.5
      ctx.setLineDash([5, 5])
      ctx.beginPath()
      ctx.moveTo(nowX, 0)
      ctx.lineTo(nowX, height)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = 'rgba(255,77,77,0.85)'
      ctx.font = '700 9px "Space Mono", monospace'
      ctx.textAlign = 'center'
      ctx.fillText('NOW', nowX, 10)
      ctx.restore()

      // ---- Idle hint -------------------------------------------------
      if (!isRunning && !isComplete && history.length === 0) {
        ctx.save()
        ctx.fillStyle = 'rgba(246,233,234,0.34)'
        ctx.font = '600 11px "Work Sans", system-ui, sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText('Press Start, then match the gold target bars', width / 2, height - 9)
        ctx.restore()
      }
    }

    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [pitchRef])

  useEffect(() => {
    return () => {
      if (sessionRafRef.current) cancelAnimationFrame(sessionRafRef.current)
      clearTimeout(previewTimerRef.current)
    }
  }, [])

  const activeTarget =
    activeIndex >= 0 && activeIndex < timeline.length ? timeline[activeIndex] : null
  const meterCents = activeTarget && pitch
    ? (pitch.midiFloat - activeTarget.midi) * 100
    : pitch?.cents ?? 0
  const liveTone = pitchTone(meterCents)
  const isSessionActive = phase === 'countdown' || phase === 'singing'
  const progress = totalDuration > 0 ? clamp((elapsed / totalDuration) * 100, 0, 100) : 0
  const grade = lastResult ? gradeForAccuracy(lastResult.accuracy) : null

  return (
    <div className="vocal-studio">
      <div className="vocal-studio__top">
        <button className="btn btn-ghost vocal-back" onClick={handleExit} aria-label="Back to lessons">
          <ChevronLeft size={22} />
        </button>
        <div style={{ minWidth: 0 }}>
          <div className="vocal-eyebrow">{lesson.category}</div>
          <h2 className="vocal-studio__title">{lesson.title}</h2>
        </div>
        <span className="vocal-level-pill">{lesson.level}</span>
      </div>

      <div className="vocal-headphone-tip">
        <Headphones size={16} />
        <span>Use headphones — the reference tones can leak into your mic and confuse pitch detection.</span>
      </div>

      <div className="vocal-canvas-shell">
        <canvas
          ref={canvasRef}
          className="vocal-canvas"
          role="img"
          aria-label={`Pitch highway for ${lesson.title}. Target notes are shown as bars; your live pitch is a glowing trail.`}
        />
        <div className="vocal-canvas-hud">
          <div>
            <div className="vocal-hud-label">Target</div>
            <div className="vocal-hud-target" style={{ color: activeTarget ? RED : 'rgba(246,233,234,0.55)' }}>
              {activeTarget ? activeTarget.label : phase === 'complete' ? 'Done' : '—'}
            </div>
          </div>
          <div className="vocal-hud-right">
            <div className="vocal-hud-label">Accuracy</div>
            <div className="vocal-hud-accuracy" style={{ color: accuracy >= 80 ? RED_SOFT : liveTone.color }}>
              {accuracy}%
            </div>
          </div>
        </div>
      </div>

      <div className="vocal-progress-track" aria-hidden="true">
        <div className="vocal-progress-fill" style={{ width: `${progress}%` }} />
      </div>
      <div className="vocal-progress-meta">
        <span>{formatSeconds(Math.min(elapsed, totalDuration))} / {formatSeconds(totalDuration)}</span>
        <span>{isSessionActive ? (phase === 'countdown' ? 'Get ready…' : 'Sing now') : phase === 'complete' ? 'Session complete' : 'Ready when you are'}</span>
      </div>

      <div className="vocal-readout-grid">
        <div className="vocal-live-card" style={{ borderColor: `${liveTone.color}55` }}>
          <div className="vocal-hud-label">Your voice</div>
          <div className="vocal-live-note" style={{ color: pitch ? liveTone.color : 'rgba(246,233,234,0.4)' }}>
            {pitch ? pitch.label : '—'}
          </div>
          <div className="vocal-live-sub">
            {pitch ? `${pitch.freq.toFixed(1)} Hz · ${Math.abs(pitch.cents) <= 50 ? `${pitch.cents > 0 ? '+' : ''}${pitch.cents.toFixed(0)}¢` : '…'}` : 'Waiting for your voice'}
          </div>
        </div>

        <div className="vocal-cents-card">
          <div className="vocal-cents-head">
            <span className="vocal-hud-label">Cents</span>
            <span style={{ color: liveTone.color, fontWeight: 800 }}>
              {pitch ? `${meterCents > 0 ? '+' : ''}${Math.round(meterCents)}` : '—'}
            </span>
          </div>
          <div className="vocal-cents-meter" aria-hidden="true">
            <span className="vocal-cents-zone vocal-cents-zone--bad" />
            <span className="vocal-cents-zone vocal-cents-zone--okay" />
            <span className="vocal-cents-zone vocal-cents-zone--good" />
            <span className="vocal-cents-zone vocal-cents-zone--okay" />
            <span className="vocal-cents-zone vocal-cents-zone--bad" />
            <span
              className="vocal-cents-marker"
              style={{
                left: `${50 + clamp(meterCents, -50, 50)}%`,
                background: liveTone.color,
                boxShadow: `0 0 12px ${liveTone.glow}`
              }}
            />
          </div>
          <div className="vocal-cents-scale">
            <span>♭ flat</span>
            <span>0</span>
            <span>sharp ♯</span>
          </div>
        </div>
      </div>

      <div className="vocal-input-row">
        <div className="vocal-input-label">
          {listening ? <Mic size={14} /> : <MicOff size={14} />}
          <span>{listening ? 'Mic live' : 'Mic off'}</span>
        </div>
        <div className="vocal-input-meter" aria-hidden="true">
          <div style={{ width: `${Math.round(level * 100)}%` }} />
        </div>
        <span className="vocal-input-hint">{supported ? 'Sing “ah” or “oo”' : 'Mic not supported'}</span>
      </div>

      {(micError || sessionError) && (
        <p className="vocal-error" role="alert">{sessionError || micError}</p>
      )}

      {phase === 'complete' && lastResult && (
        <div className="vocal-complete-strip">
          <div>
            <div className="vocal-hud-label">Last take</div>
            <strong style={{ color: grade?.color }}>{lastResult.accuracy}% · Grade {grade?.letter}</strong>
          </div>
          <span>{lastResult.notesHit}/{lastResult.notesTotal} notes hit</span>
        </div>
      )}

      <div className="vocal-controls">
        <button
          className={`btn ${isSessionActive ? 'vocal-btn-stop' : 'vocal-btn-primary'}`}
          onClick={isSessionActive ? cancelSession : startSession}
          disabled={!supported && !isSessionActive}
        >
          {isSessionActive ? <><Square size={16} /> Stop session</> : <><Mic size={16} /> {phase === 'complete' ? 'Practice again' : 'Start singing'}</>}
        </button>

        <button
          className="btn vocal-btn-secondary"
          onClick={previewMelody}
          disabled={isSessionActive}
        >
          {previewing ? <><Square size={15} /> Stop melody</> : <><Play size={15} /> Hear melody</>}
        </button>

        <button
          className={`btn vocal-btn-ghost${guideTones ? ' is-on' : ''}`}
          onClick={() => setGuideTones((value) => !value)}
          aria-pressed={guideTones}
          title="Play the target note as you sing"
        >
          <Volume2 size={15} /> Guide {guideTones ? 'on' : 'off'}
        </button>
      </div>

      <div className="vocal-tips">
        <div className="vocal-tip-title"><Music2 size={14} /> Coach cue</div>
        <p>{lesson.tips || 'Relax your jaw, breathe low, and aim for the centre of each target bar.'}</p>
        <div className="vocal-tip-meta">
          <span>{lesson.focus || 'Pitch accuracy'}</span>
          <span>{lesson.bpm} BPM</span>
          <span>{noteDuration.toFixed(2)}s per note</span>
        </div>
      </div>

      {phase === 'complete' && (
        <button className="btn btn-outline btn-block" onClick={startSession} style={{ marginTop: 12 }}>
          <RotateCcw size={16} /> Run it again
        </button>
      )}
    </div>
  )
}
