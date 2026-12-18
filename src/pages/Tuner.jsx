import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, Mic, MicOff } from 'lucide-react'

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

const INSTRUMENTS = {
  Chromatic: null,
  Guitar: [
    { label: 'E2', freq: 82.41 },
    { label: 'A2', freq: 110.0 },
    { label: 'D3', freq: 146.83 },
    { label: 'G3', freq: 196.0 },
    { label: 'B3', freq: 246.94 },
    { label: 'E4', freq: 329.63 }
  ],
  Bass: [
    { label: 'E1', freq: 41.2 },
    { label: 'A1', freq: 55.0 },
    { label: 'D2', freq: 73.42 },
    { label: 'G2', freq: 98.0 }
  ],
  Ukulele: [
    { label: 'G4', freq: 392.0 },
    { label: 'C4', freq: 261.63 },
    { label: 'E4', freq: 329.63 },
    { label: 'A4', freq: 440.0 }
  ]
}

function freqToNote(freq) {
  const n = 12 * Math.log2(freq / 440) + 69
  const rounded = Math.round(n)
  const cents = Math.round((n - rounded) * 100)
  return { name: NOTE_NAMES[((rounded % 12) + 12) % 12], octave: Math.floor(rounded / 12) - 1, cents, freq }
}

// Autocorrelation pitch detection. Returns Hz or -1 when unclear/silent.
function autoCorrelate(buf, sampleRate) {
  const SIZE = buf.length
  let rms = 0
  for (let i = 0; i < SIZE; i++) {
    const v = buf[i]
    rms += v * v
  }
  rms = Math.sqrt(rms / SIZE)
  if (rms < 0.01) return -1

  let r1 = 0
  let r2 = SIZE - 1
  const thres = 0.2
  for (let i = 0; i < SIZE / 2; i++) {
    if (Math.abs(buf[i]) < thres) { r1 = i; break }
  }
  for (let i = 1; i < SIZE / 2; i++) {
    if (Math.abs(buf[SIZE - i]) < thres) { r2 = SIZE - i; break }
  }
  const b = buf.slice(r1, r2)
  const N = b.length
  if (N < 32) return -1

  const c = new Array(N).fill(0)
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N - i; j++) c[i] += b[j] * b[j + i]
  }
  let d = 0
  while (d < N - 1 && c[d] > c[d + 1]) d++
  let maxVal = -1
  let maxPos = -1
  for (let i = d; i < N; i++) {
    if (c[i] > maxVal) { maxVal = c[i]; maxPos = i }
  }
  if (maxPos <= 0) return -1
  // Parabolic interpolation for sub-sample accuracy
  const x1 = c[maxPos - 1] || 0
  const x2 = c[maxPos]
  const x3 = c[maxPos + 1] || 0
  const a = (x1 + x3 - 2 * x2) / 2
  const b2 = (x3 - x1) / 2
  const shift = a !== 0 ? -b2 / (2 * a) : 0
  return sampleRate / (maxPos + shift)
}

export default function Tuner() {
  const navigate = useNavigate()
  const [listening, setListening] = useState(false)
  const [instrument, setInstrument] = useState('Chromatic')
  const [targetIdx, setTargetIdx] = useState(-1) // -1 = auto
  const [reading, setReading] = useState(null) // { name, octave, cents, freq }
  const [error, setError] = useState('')
  const rafRef = useRef(null)
  const streamRef = useRef(null)
  const ctxRef = useRef(null)

  const strings = INSTRUMENTS[instrument]

  useEffect(() => () => stopMic(), [])

  async function startMic() {
    setError('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
      })
      const AC = window.AudioContext || window.webkitAudioContext
      const context = new AC()
      if (context.state === 'suspended') await context.resume()
      const src = context.createMediaStreamSource(stream)
      const analyser = context.createAnalyser()
      analyser.fftSize = 2048
      src.connect(analyser)

      streamRef.current = stream
      ctxRef.current = context

      const buf = new Float32Array(analyser.fftSize)
      const loop = () => {
        analyser.getFloatTimeDomainData(buf)
        const freq = autoCorrelate(buf, context.sampleRate)
        if (freq > 30 && freq < 2000) setReading(freqToNote(freq))
        rafRef.current = requestAnimationFrame(loop)
      }
      loop()
      setListening(true)
    } catch (e) {
      console.error(e)
      setError(e.name === 'NotAllowedError'
        ? 'Microphone blocked. Allow mic access in your browser settings, then try again.'
        : 'Could not access the microphone on this device.')
    }
  }

  function stopMic() {
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    rafRef.current = null
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    ctxRef.current?.close().catch(() => {})
    ctxRef.current = null
    setListening(false)
    setReading(null)
  }

  // Deviation display: vs selected string, or vs nearest note in auto
  let display = reading
  let target = null
  if (reading && strings && targetIdx >= 0) {
    target = strings[targetIdx]
    const cents = Math.round(1200 * Math.log2(reading.freq / target.freq))
    display = { ...reading, name: target.label.replace(/\d/, ''), cents }
  }

  const cents = display?.cents ?? 0
  const inTune = listening && display && Math.abs(cents) <= 5
  const close = listening && display && Math.abs(cents) <= 15
  const needlePct = Math.max(-50, Math.min(50, cents)) // -50..+50

  return (
    <div className="app-screen">
      <div className="section-title">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn btn-ghost" onClick={() => navigate(-1)} style={{ padding: 4 }}>
            <ChevronLeft size={24} />
          </button>
          <div>
            <span className="eyebrow">Pitch tool</span>
            <h2>Tuner</h2>
          </div>
        </div>
        <button
          className={`btn ${listening ? 'btn-danger-outline' : 'btn-primary'}`}
          style={{ padding: '8px 16px', fontSize: 13, fontWeight: 700 }}
          onClick={listening ? stopMic : startMic}
        >
          {listening ? <><MicOff size={16} /> Stop</> : <><Mic size={16} /> Start</>}
        </button>
      </div>

      <div className="chip-select" style={{ marginBottom: 14 }}>
        {Object.keys(INSTRUMENTS).map((k) => (
          <button
            key={k}
            type="button"
            className={`chip${instrument === k ? ' selected' : ''}`}
            onClick={() => { setInstrument(k); setTargetIdx(-1) }}
          >
            {k}
          </button>
        ))}
      </div>

      {strings && (
        <div className="chip-select" style={{ marginBottom: 14 }}>
          <button
            type="button"
            className={`chip${targetIdx === -1 ? ' selected' : ''}`}
            onClick={() => setTargetIdx(-1)}
          >
            Auto
          </button>
          {strings.map((s, i) => (
            <button
              key={s.label}
              type="button"
              className={`chip${targetIdx === i ? ' selected' : ''}`}
              onClick={() => setTargetIdx(i)}
            >
              {s.label}
            </button>
          ))}
        </div>
      )}

      <div style={{
        background: 'var(--bg-elevated)',
        border: `2px solid ${inTune ? '#4CAF50' : close ? 'var(--amber)' : 'var(--line-strong)'}`,
        boxShadow: inTune ? '0 0 30px rgba(76, 175, 80, 0.35)' : 'none',
        borderRadius: 24,
        padding: 28,
        textAlign: 'center',
        transition: 'all 0.15s ease'
      }}>
        {!listening ? (
          <div>
            <Mic size={40} style={{ opacity: 0.25, marginBottom: 12 }} />
            <p className="field-hint">Tap Start and play a string near your mic.</p>
          </div>
        ) : !display ? (
          <div>
            <div className="spinner" style={{ width: 36, height: 36, margin: '0 auto 12px' }} />
            <p className="field-hint">Listening… play a note.</p>
          </div>
        ) : (
          <div>
            <div style={{ fontSize: 72, fontWeight: 900, lineHeight: 1, color: inTune ? '#4CAF50' : close ? 'var(--amber)' : 'var(--paper)' }}>
              {display.name}
              <span style={{ fontSize: 24, opacity: 0.6 }}>{display.octave}</span>
            </div>
            <div style={{ fontSize: 13, opacity: 0.7, marginTop: 4 }}>
              {display.freq.toFixed(1)} Hz · {cents > 0 ? `+${cents}` : cents} cents
              {target ? ` vs ${target.label}` : ''}
            </div>
            {inTune && (
              <div style={{ marginTop: 8, fontWeight: 900, color: '#4CAF50', letterSpacing: 2, fontSize: 13 }}>
                ✓ IN TUNE
              </div>
            )}

            {/* Needle */}
            <div style={{ position: 'relative', height: 10, background: 'rgba(255,255,255,0.08)', borderRadius: 999, marginTop: 20 }}>
              <div style={{ position: 'absolute', left: '50%', top: -4, bottom: -4, width: 2, background: 'rgba(255,255,255,0.4)' }} />
              <div style={{
                position: 'absolute',
                top: -6,
                width: 4,
                height: 22,
                borderRadius: 2,
                background: inTune ? '#4CAF50' : close ? 'var(--amber)' : 'var(--venue-red)',
                left: `calc(${50 + needlePct}% - 2px)`,
                transition: 'left 0.08s linear',
                boxShadow: '0 0 8px rgba(0,0,0,0.5)'
              }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, opacity: 0.5, marginTop: 4 }}>
              <span>♭ flat</span>
              <span>sharp ♯</span>
            </div>
          </div>
        )}
      </div>

      {target && (
        <p className="field-hint" style={{ textAlign: 'center', marginTop: 12 }}>
          Targeting {target.label} ({target.freq.toFixed(2)} Hz) — tune until green.
        </p>
      )}
      {error && <p className="field-hint" style={{ color: 'var(--venue-red)', marginTop: 12 }}>{error}</p>}
      <p className="field-hint" style={{ fontSize: 11, marginTop: 12 }}>
        Tip: play single open strings in a quiet room. Mic access needs HTTPS or localhost.
      </p>
    </div>
  )
}
