import { useCallback, useEffect, useRef, useState } from 'react'
import { Headphones, Mic, RotateCcw, Square, X } from 'lucide-react'
import usePitchDetector from '../hooks/usePitchDetector'
import { classifyVoiceType, midiToFreq, midiToLabel } from '../lib/vocal'

const CAPTURE_SECONDS = 5

function summarizeSamples(samples) {
  if (!samples || samples.length < 8) return null
  const sorted = samples.map((sample) => sample.midiFloat).sort((a, b) => a - b)
  const trim = Math.floor(sorted.length * 0.1)
  const stable = sorted.slice(trim, Math.max(trim + 1, sorted.length - trim))
  if (stable.length < 4) return null

  const median = stable[Math.floor(stable.length / 2)]
  const spread = stable[stable.length - 1] - stable[0]
  if (spread > 7) return { unstable: true, spread }

  const midi = Math.round(median)
  return {
    midi,
    midiFloat: median,
    freq: midiToFreq(median),
    label: midiToLabel(midi),
    spread,
    count: samples.length
  }
}

export default function VocalRangeFinder({ open, onClose, onSave, initialRange }) {
  const { error: micError, pitch, pitchRef, start, stop } = usePitchDetector({
    rmsThreshold: 0.01
  })

  const [step, setStep] = useState(0)
  const [recording, setRecording] = useState(false)
  const [countdown, setCountdown] = useState(CAPTURE_SECONDS)
  const [lowResult, setLowResult] = useState(null)
  const [highResult, setHighResult] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveMessage, setSaveMessage] = useState('')

  const samplesRef = useRef([])
  const rafRef = useRef(null)
  const recordingRef = useRef(false)
  const busyRef = useRef(false)
  const countdownRef = useRef(CAPTURE_SECONDS)
  const lowRef = useRef(null)
  const highRef = useRef(null)
  const openRef = useRef(open)
  openRef.current = open

  const stopAll = useCallback(() => {
    recordingRef.current = false
    busyRef.current = false
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    rafRef.current = null
    stop()
    setRecording(false)
  }, [stop])

  const reset = useCallback(() => {
    stopAll()
    setStep(0)
    setLowResult(null)
    setHighResult(null)
    lowRef.current = null
    highRef.current = null
    setError('')
    setSaveMessage('')
    setCountdown(CAPTURE_SECONDS)
    countdownRef.current = CAPTURE_SECONDS
  }, [stopAll])

  const handleClose = useCallback(() => {
    stopAll()
    onClose?.()
  }, [onClose, stopAll])

  // Stop the mic if the modal closes or the component unmounts.
  useEffect(() => {
    if (!open) stopAll()
  }, [open, stopAll])

  useEffect(() => {
    return () => {
      recordingRef.current = false
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [])

  useEffect(() => {
    if (!open) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    const handleKey = (event) => {
      if (event.key === 'Escape') handleClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [handleClose, open])

  function finishStep(targetStep) {
    stopAll()
    const summary = summarizeSamples(samplesRef.current)

    if (!summary) {
      setError('We could not hear a steady note. Move closer to the mic and hold one comfortable note for the full 5 seconds.')
      return
    }
    if (summary.unstable) {
      setError('That note moved around a lot. Take a breath and hold one steady pitch — comfort over power.')
      return
    }

    if (targetStep === 0) {
      lowRef.current = summary
      setLowResult(summary)
      setStep(1)
      setError('')
      setSaveMessage('')
      setCountdown(CAPTURE_SECONDS)
      countdownRef.current = CAPTURE_SECONDS
      return
    }

    const low = lowRef.current
    if (!low) {
      setError('Record your lowest note first.')
      setStep(0)
      return
    }
    if (summary.midi <= low.midi + 4) {
      setError('Your highest note should be at least a few semitones above your lowest note. Try a higher comfortable note.')
      return
    }

    highRef.current = summary
    setHighResult(summary)
    setStep(2)
    setError('')
    setSaveMessage('')
  }

  async function beginStep(targetStep) {
    if (busyRef.current) return
    busyRef.current = true
    setError('')
    setSaveMessage('')
    samplesRef.current = []
    setCountdown(CAPTURE_SECONDS)
    countdownRef.current = CAPTURE_SECONDS

    const ok = await start()
    busyRef.current = false
    // The modal may have been closed while the browser was prompting for mic
    // permission. Tear the stream down instead of starting a hidden capture.
    if (!openRef.current) {
      stopAll()
      return
    }
    if (!ok) return

    recordingRef.current = true
    setRecording(true)
    const startedAt = performance.now()

    const tick = () => {
      if (!recordingRef.current) return
      if (!openRef.current) {
        stopAll()
        return
      }
      const elapsed = (performance.now() - startedAt) / 1000
      const nextCountdown = Math.max(0, CAPTURE_SECONDS - elapsed)
      if (Math.ceil(nextCountdown) !== Math.ceil(countdownRef.current)) {
        countdownRef.current = nextCountdown
        setCountdown(nextCountdown)
      }

      const reading = pitchRef.current
      if (reading && elapsed >= 0.35 && elapsed <= CAPTURE_SECONDS - 0.15) {
        const last = samplesRef.current[samplesRef.current.length - 1]
        if (!last || last.ts !== reading.ts) {
          samplesRef.current.push({
            midiFloat: reading.midiFloat,
            midi: reading.midi,
            freq: reading.freq,
            rms: reading.rms,
            confidence: reading.confidence,
            ts: reading.ts
          })
        }
      }

      if (elapsed >= CAPTURE_SECONDS) {
        finishStep(targetStep)
        return
      }
      rafRef.current = requestAnimationFrame(tick)
    }

    rafRef.current = requestAnimationFrame(tick)
  }

  async function handleSave() {
    if (!lowResult || !highResult) return
    const voice = classifyVoiceType(lowResult.midi, highResult.midi)
    const payload = {
      lowMidi: lowResult.midi,
      highMidi: highResult.midi,
      lowLabel: lowResult.label,
      highLabel: highResult.label,
      lowFreq: lowResult.freq,
      highFreq: highResult.freq,
      voiceType: voice.name,
      confidence: voice.confidence,
      updatedAt: new Date().toISOString()
    }

    setSaving(true)
    try {
      const result = await onSave?.(payload)
      if (result?.error) {
        setSaveMessage('Saved on this device — we will sync it next time you are online.')
      } else if (result?.local) {
        setSaveMessage('Saved on this device. Connect to sync it to your profile.')
      } else {
        setSaveMessage('Saved to your profile. Lessons will now transpose to your range.')
      }
    } catch (err) {
      console.error('Failed to save vocal range', err)
      setSaveMessage('Saved on this device — we will sync it next time you are online.')
    } finally {
      setSaving(false)
    }
  }

  if (!open) return null

  const voice = lowResult && highResult
    ? classifyVoiceType(lowResult.midi, highResult.midi)
    : null
  const stepLabels = ['Low note', 'High note', 'Result']
  const isLowStep = step === 0
  const currentResult = isLowStep ? lowResult : highResult
  const progressDegrees = ((CAPTURE_SECONDS - countdown) / CAPTURE_SECONDS) * 360

  return (
    <div className="vocal-modal-backdrop" onClick={handleClose}>
      <div
        className="vocal-modal vocal-range-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="vocal-range-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="vocal-modal-head">
          <div>
            <div className="vocal-eyebrow">Calibrate your voice</div>
            <h3 id="vocal-range-title">Vocal Range Finder</h3>
          </div>
          <button className="vocal-icon-btn" onClick={handleClose} aria-label="Close range finder">
            <X size={20} />
          </button>
        </div>

        <div className="vocal-steps" aria-label="Range finder progress">
          {stepLabels.map((label, index) => (
            <div
              key={label}
              className={`vocal-step${step === index ? ' is-active' : ''}${step > index ? ' is-done' : ''}`}
            >
              <span>{step > index ? '✓' : index + 1}</span>
              {label}
            </div>
          ))}
        </div>

        {initialRange?.lowMidi && step === 0 && (
          <div className="vocal-current-range">
            Current saved range: <strong>{initialRange.lowLabel}–{initialRange.highLabel}</strong>
            {initialRange.voiceType ? ` · ${initialRange.voiceType}` : ''}
          </div>
        )}

        {step < 2 && (
          <div className="vocal-range-body">
            <div className="vocal-range-prompt">
              <div className="vocal-range-arrow">{isLowStep ? '↓' : '↑'}</div>
              <h4>Sing your {isLowStep ? 'lowest' : 'highest'} comfortable note</h4>
              <p>
                Hold a steady “ah” or “oo” for five seconds. Don’t push, strain, or slide —
                comfort is more useful than an extreme note.
              </p>
            </div>

            <div
              className={`vocal-countdown-ring${recording ? ' is-recording' : ''}`}
              style={{ '--vocal-progress': `${progressDegrees}deg` }}
              aria-hidden="true"
            >
              <div className="vocal-countdown-inner">
                <strong>{recording ? Math.max(0, Math.ceil(countdown)) : CAPTURE_SECONDS}</strong>
                <span>{recording ? 'sec' : 'seconds'}</span>
              </div>
            </div>

            <div className="vocal-range-live">
              <span className="vocal-hud-label">Hearing</span>
              <strong style={{ color: pitch ? '#FF4D4D' : 'rgba(246,233,234,0.4)' }}>
                {pitch ? pitch.label : '—'}
              </strong>
              <span>{pitch ? `${pitch.freq.toFixed(1)} Hz` : recording ? 'listening…' : 'waiting for the mic'}</span>
            </div>

            {!isLowStep && lowResult && (
              <div className="vocal-range-chip">
                Low note captured: <strong>{lowResult.label}</strong> · {lowResult.freq.toFixed(1)} Hz
              </div>
            )}

            {(error || micError) && (
              <p className="vocal-error" role="alert">{error || micError}</p>
            )}

            <button
              className="btn vocal-btn-primary btn-block"
              onClick={() => (recording ? stopAll() : beginStep(step))}
              disabled={saving}
            >
              {recording ? (
                <><Square size={16} /> Stop early</>
              ) : (
                <><Mic size={16} /> {isLowStep ? 'Record lowest note' : 'Record highest note'}</>
              )}
            </button>

            {currentResult && !recording && (
              <p className="vocal-fineprint">
                Last reading: <strong>{currentResult.label}</strong>. Re-record if that was not comfortable.
              </p>
            )}

            <p className="vocal-fineprint">
              <Headphones size={13} /> Quiet room, headphones if possible. Mic access needs HTTPS or localhost.
            </p>
          </div>
        )}

        {step === 2 && lowResult && highResult && voice && (
          <div className="vocal-range-body">
            <div
              className="vocal-voice-type"
              style={{ borderColor: `${voice.color}66`, background: `${voice.color}12` }}
            >
              <div className="vocal-voice-icon">🎙️</div>
              <div>
                <div className="vocal-hud-label">Your voice type</div>
                <h4 style={{ color: voice.color }}>{voice.name}</h4>
                <p>Typical range: {voice.range} · {voice.confidence}% confidence</p>
              </div>
            </div>

            <div className="vocal-range-notes">
              <div className="vocal-range-note-card">
                <span>Lowest</span>
                <strong>{lowResult.label}</strong>
                <small>{lowResult.freq.toFixed(1)} Hz</small>
              </div>
              <div className="vocal-range-note-card">
                <span>Highest</span>
                <strong>{highResult.label}</strong>
                <small>{highResult.freq.toFixed(1)} Hz</small>
              </div>
              <div className="vocal-range-note-card">
                <span>Span</span>
                <strong>{highResult.midi - lowResult.midi} semitones</strong>
                <small>{((highResult.midi - lowResult.midi) / 12).toFixed(1)} octaves</small>
              </div>
            </div>

            {saveMessage && <p className="vocal-save-message" role="status">{saveMessage}</p>}
            {error && <p className="vocal-error" role="alert">{error}</p>}

            <button
              className="btn vocal-btn-primary btn-block"
              onClick={handleSave}
              disabled={saving}
            >
              {saving ? 'Saving…' : saveMessage ? 'Save again' : 'Save to my profile'}
            </button>

            <div className="vocal-range-actions">
              <button className="btn btn-outline" onClick={reset}>
                <RotateCcw size={15} /> Re-measure
              </button>
              <button className="btn btn-outline" onClick={handleClose}>
                Done
              </button>
            </div>

            <p className="vocal-fineprint">
              Your range is stored on your profile when online, with an on-device fallback so
              lessons still transpose correctly offline.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
