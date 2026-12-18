import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, Play, Square, Plus, Minus } from 'lucide-react'

// Pendulum-free metronome: WebAudio lookahead scheduler (25ms tick, 0.1s horizon).
export default function Metronome() {
  const navigate = useNavigate()
  const [bpm, setBpm] = useState(100)
  const [beatsPerBar, setBeatsPerBar] = useState(4)
  const [running, setRunning] = useState(false)
  const [beat, setBeat] = useState(0)

  const ctxRef = useRef(null)
  const timerRef = useRef(null)
  const nextTimeRef = useRef(0)
  const beatRef = useRef(0)
  const bpmRef = useRef(bpm)
  const beatsRef = useRef(beatsPerBar)
  const tapsRef = useRef([])

  bpmRef.current = bpm
  beatsRef.current = beatsPerBar

  function ensureCtx() {
    if (!ctxRef.current) {
      const AC = window.AudioContext || window.webkitAudioContext
      ctxRef.current = new AC()
    }
    if (ctxRef.current.state === 'suspended') ctxRef.current.resume().catch(() => {})
    return ctxRef.current
  }

  function click(when, accent) {
    const ctx = ctxRef.current
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = accent ? 2000 : 1200
    gain.gain.setValueAtTime(0.9, when)
    gain.gain.exponentialRampToValueAtTime(0.001, when + 0.05)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(when)
    osc.stop(when + 0.06)
  }

  function scheduler() {
    const ctx = ctxRef.current
    while (nextTimeRef.current < ctx.currentTime + 0.12) {
      const b = beatRef.current
      click(nextTimeRef.current, b === 0)
      const msUntil = Math.max(0, (nextTimeRef.current - ctx.currentTime) * 1000)
      const shown = b
      setTimeout(() => setBeat(shown), msUntil)
      nextTimeRef.current += 60 / bpmRef.current
      beatRef.current = (b + 1) % beatsRef.current
    }
  }

  function start() {
    const ctx = ensureCtx()
    beatRef.current = 0
    nextTimeRef.current = ctx.currentTime + 0.06
    timerRef.current = setInterval(scheduler, 25)
    setRunning(true)
  }

  function stop() {
    clearInterval(timerRef.current)
    timerRef.current = null
    setRunning(false)
    setBeat(0)
  }

  useEffect(() => {
    return () => {
      clearInterval(timerRef.current)
      ctxRef.current?.close().catch(() => {})
      ctxRef.current = null
    }
  }, [])

  function handleTap() {
    const now = performance.now()
    const taps = tapsRef.current.filter((t) => now - t < 2500)
    taps.push(now)
    tapsRef.current = taps
    if (taps.length >= 2) {
      const intervals = taps.slice(1).map((t, i) => t - taps[i])
      const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length
      const next = Math.round(60000 / avg)
      if (next >= 30 && next <= 240) setBpm(next)
    }
  }

  const clampBpm = (v) => setBpm(Math.min(240, Math.max(30, Math.round(v))))

  return (
    <div className="app-screen">
      <div className="section-title">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn-ghost" onClick={() => navigate(-1)} style={{ padding: 4 }}>
            <ChevronLeft size={24} />
          </button>
          <div>
            <span className="eyebrow">Musician toolkit</span>
            <h2>Metronome</h2>
          </div>
        </div>
      </div>

      {/* Beat dots */}
      <div style={{ display: 'flex', justifyContent: 'center', gap: 14, margin: '26px 0 8px' }}>
        {Array.from({ length: beatsPerBar }).map((_, i) => (
          <div
            key={i}
            style={{
              width: 26,
              height: 26,
              borderRadius: '50%',
              background: running && beat === i ? 'var(--amber)' : 'rgba(237,230,214,0.15)',
              boxShadow: running && beat === i ? '0 0 18px rgba(255,77,77,0.8)' : 'none',
              transition: 'background 0.05s linear'
            }}
          />
        ))}
      </div>

      <div style={{ textAlign: 'center', margin: '10px 0 4px' }}>
        <span style={{ fontFamily: 'var(--font-display)', fontSize: 84, lineHeight: 1 }}>{bpm}</span>
        <span className="field-hint" style={{ marginLeft: 8 }}>BPM</span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '18px 0' }}>
        <button className="btn btn-outline btn-icon" aria-label="Decrease tempo" onClick={() => clampBpm(bpm - 1)}>
          <Minus size={20} />
        </button>
        <input
          type="range"
          min={30}
          max={240}
          value={bpm}
          onChange={(e) => clampBpm(Number(e.target.value))}
          style={{ flex: 1, accentColor: 'var(--amber)' }}
          aria-label="Tempo"
        />
        <button className="btn btn-outline btn-icon" aria-label="Increase tempo" onClick={() => clampBpm(bpm + 1)}>
          <Plus size={20} />
        </button>
      </div>

      <div className="field">
        <label>Beats per bar</label>
        <div className="chip-select">
          {[2, 3, 4, 6].map((b) => (
            <button
              key={b}
              type="button"
              className={`chip${beatsPerBar === b ? ' selected' : ''}`}
              onClick={() => { setBeatsPerBar(b); setBeat(0) }}
            >
              {b}/4
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
        <button className={`btn ${running ? 'btn-outline' : 'btn-primary'} btn-block`} style={{ height: 60 }} onClick={running ? stop : start}>
          {running ? <><Square size={20} /> Stop</> : <><Play size={20} /> Start</>}
        </button>
        <button className="btn btn-outline" style={{ height: 60, padding: '0 26px' }} onClick={handleTap} title="Tap the tempo">
          Tap
        </button>
      </div>
      <p className="field-hint" style={{ textAlign: 'center', marginTop: 14 }}>
        First beat of each bar plays higher. Sound keeps time even with the screen open.
      </p>
    </div>
  )
}
