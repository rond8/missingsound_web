import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ChevronLeft, Circle, Square, Play, Pause, Upload, Trash2, Timer,
  Download, X, Plus, Mic, MicOff, Piano, AudioWaveform, SlidersHorizontal, Gauge, Scissors,
  LayoutGrid, Wrench, Menu, Copy, SkipBack, Repeat, Undo2, Redo2, MoreVertical, Save
} from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { supabase } from '../lib/supabaseClient'
import StudioMixer from '../components/StudioMixer.jsx'
import Timeline from '../components/Timeline.jsx'
import { ENHANCER_PRESETS } from '../lib/audioEnhancer.js'
import {
  decodeAudioData,
  computePeaks,
  renderEdits,
  bufferToWavBlob,
  formatTime,
  correctPitch,
  PITCH_KEYS,
  PITCH_SCALES
} from '../lib/soundEditor.js'
import {
  KEY_VOICES,
  DRUM_PADS,
  midiName,
  isBlackKey,
  playKey,
  playDrum,
  playClick,
  setStudioVolume,
  getBusLevel,
  getStudioTime,
  getFxState,
  setFx,
  setFxPreset,
  FX_PRESETS,
  startStudioRecording,
  stopStudioRecording
} from '../lib/virtualInstruments.js'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const RED = '#f12b3e'
const BASE_MIDI = 60
const OCTAVES_SHOWN = 2
const KEY_LABELS = { a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12 }
const SEQ_STEPS = 16
const MAX_LAYERS = 32
const TRACK_KIND_COLORS = { vocal: '#5CA595', bass: '#8A5A44', keys: '#F2A93B' }
const LAYER_KIND_COLORS = { vocal: '#5CA595', import: '#8A5A44', instrument: '#F2A93B' }

// Step patterns written as 16-char strings (1 = hit)
const SEQ_PATTERN_DEFS = {
  'Boom Bap': {
    kick: '1000001000100000', snare: '0000100000001000', hihat: '1011101011101010',
    clap: '0000000000000000', tom: '0000000000000000', crash: '1000000000000000'
  },
  House: {
    kick: '1000100010001000', snare: '0000100000001001', hihat: '0010001000100010',
    clap: '0000100000001000', tom: '0000000000000000', crash: '1000000000000000'
  },
  Trap: {
    kick: '1000000100100000', snare: '0000000010000000', hihat: '1111111111111111',
    clap: '0000000000000000', tom: '0000000000000101', crash: '0000000000000000'
  },
  Rock: {
    kick: '1000001010000000', snare: '0000100000001000', hihat: '1010101010101011',
    clap: '0000000000000000', tom: '0000000000100000', crash: '1000000000000000'
  }
}

function buildPattern(name) {
  const def = SEQ_PATTERN_DEFS[name]
  const p = {}
  Object.keys(def).forEach((k) => { p[k] = def[k].split('').map(Number) })
  return p
}

function emptyPattern() {
  const p = {}
  DRUM_PADS.forEach((d) => { p[d.id] = Array(SEQ_STEPS).fill(0) })
  return p
}

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function fmtPos(sec) {
  const s = Math.max(0, sec || 0)
  const m = Math.floor(s / 60)
  const r = Math.floor(s % 60)
  const t = Math.floor((s * 10) % 10)
  return `${m}:${String(r).padStart(2, '0')}.${t}`
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// What each entry in the Tools sheet opens
const TOOLS = [
  { id: 'keys', title: 'Keyboard & Tracks', desc: 'Play instruments, manage tracks', icon: <Piano size={24} color="var(--amber)" />, open: { overlay: 'keys' } },
  { id: 'drums', title: 'Drum Pads', desc: 'Tap-to-play drum kit + click track', icon: <Circle size={24} color="var(--amber)" />, open: { overlay: 'drums' } },
  { id: 'beat', title: 'Beat Maker', desc: '16-step drum sequencer', icon: <Timer size={24} color="var(--amber)" />, open: { overlay: 'beat' } },
  { id: 'mixer', title: 'Mixer', desc: 'Faders, pan, mute/solo, meters', icon: <SlidersHorizontal size={24} color="var(--amber)" />, open: { overlay: 'console', tab: 'mixer' } },
  { id: 'fx', title: 'Effects', desc: 'Reverb, echo, dirt presets', icon: <AudioWaveform size={24} color="var(--amber)" />, open: { overlay: 'console', tab: 'fx' } },
  { id: 'pitch', title: 'AutoPitch', desc: 'Snap a layer to a key & scale', icon: <Gauge size={24} color="var(--amber)" />, open: { overlay: 'console', tab: 'pitch' } },
  { id: 'edit', title: 'Layer Editor', desc: 'Trim, fade, speed, EQ, normalize', icon: <Scissors size={24} color="var(--amber)" />, open: { overlay: 'console', tab: 'edit' } },
  { id: 'input', title: 'Mic Input', desc: 'Pick a mic, check levels, monitor', icon: <Mic size={24} color="var(--amber)" />, open: { overlay: 'console', tab: 'input' } },
  { id: 'tuner', title: 'Tuner', desc: 'Quick pitch reference', icon: <Gauge size={24} color="var(--amber)" />, open: { overlay: 'tuner' } }
]

const CONSOLE_TABS = [
  { id: 'mixer', label: 'Mixer' },
  { id: 'input', label: 'Input' },
  { id: 'pitch', label: 'AutoPitch' },
  { id: 'fx', label: 'Effects' },
  { id: 'edit', label: 'Editor' }
]

const OVERLAY_TITLES = { keys: 'Keyboard & Tracks', drums: 'Drum Pads', beat: 'Beat Maker', tuner: 'Tuner', console: 'Console' }

// ---------------------------------------------------------------------------
// Small shared pieces
// ---------------------------------------------------------------------------
function Sheet({ title, onClose, children, z = 950, bg = 'var(--bg)', maxWidth = 640 }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: z, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }} onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ background: bg, borderRadius: '24px 24px 0 0', width: '100%', maxWidth, maxHeight: '88vh', overflowY: 'auto', padding: '0 16px calc(20px + env(safe-area-inset-bottom))' }}
      >
        <div style={{ position: 'sticky', top: 0, background: bg, zIndex: 2, display: 'flex', alignItems: 'center', gap: 8, padding: '14px 0 10px' }}>
          <span style={{ fontSize: 13, fontWeight: 900, letterSpacing: 1, textTransform: 'uppercase' }}>{title}</span>
          <button className="btn-ghost" style={{ marginLeft: 'auto', padding: 6 }} onClick={onClose}><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

function drawPeaks(canvas, peaks, trimStart, trimEnd, markers = false) {
  if (!canvas || !peaks || peaks.length === 0) return
  const dpr = window.devicePixelRatio || 1
  const w = canvas.clientWidth
  const h = canvas.clientHeight
  if (!w || !h) return
  canvas.width = w * dpr
  canvas.height = h * dpr
  const g = canvas.getContext('2d')
  g.scale(dpr, dpr)
  g.clearRect(0, 0, w, h)
  const n = peaks.length
  const bw = w / n
  const s1 = Math.floor(trimStart * n)
  const s2 = Math.ceil(trimEnd * n)
  for (let i = 0; i < n; i++) {
    const p = peaks[i]
    g.fillStyle = i >= s1 && i < s2 ? 'rgba(242, 169, 59, 0.9)' : 'rgba(255,255,255,0.15)'
    const y1 = ((1 - p.max) / 2) * h
    const y2 = ((1 - p.min) / 2) * h
    g.fillRect(i * bw, y1, Math.max(1, bw * 0.7), Math.max(1, y2 - y1))
  }
  if (markers) {
    g.fillStyle = '#F2A93B'
    g.fillRect(trimStart * w - 1, 0, 3, h)
    g.fillRect(trimEnd * w - 1, 0, 3, h)
  }
}

function TransportMeter() {
  const fill = useRef(null)
  useEffect(() => {
    let raf = null
    const loop = () => {
      if (fill.current) {
        const v = getBusLevel('master')
        fill.current.style.width = `${Math.round(v * 100)}%`
        fill.current.style.background = v > 0.85 ? '#ff4d4d' : v > 0.6 ? '#F2A93B' : '#4CAF50'
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])
  return (
    <div title="Master level" style={{ width: 56, height: 8, background: 'rgba(0,0,0,0.6)', borderRadius: 4, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.1)', flexShrink: 0 }}>
      <div ref={fill} style={{ height: '100%', width: '0%', background: '#4CAF50' }} />
    </div>
  )
}

// Reads the playback position straight from the engine so the whole page
// doesn't re-render 60 times a second.
function TransportClock({ engine }) {
  const el = useRef(null)
  useEffect(() => {
    let raf = null
    const loop = () => {
      if (el.current) el.current.textContent = fmtPos(engine.current.pos)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [engine])
  return <span ref={el} style={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 18, fontWeight: 800, letterSpacing: 1, minWidth: 62, textAlign: 'center' }}>0:00.0</span>
}

// Rotary knob (drag vertically) for AutoPitch snap strength
function Knob({ value, onChange }) {
  const dragging = useRef(null)
  const angle = -135 + Math.max(0, Math.min(100, value)) * 2.7
  return (
    <div
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture?.(e.pointerId)
        dragging.current = { y: e.clientY, v: value }
      }}
      onPointerMove={(e) => {
        if (!dragging.current) return
        const dv = (dragging.current.y - e.clientY) * 0.5
        onChange(Math.max(0, Math.min(100, Math.round(dragging.current.v + dv))))
      }}
      onPointerUp={() => { dragging.current = null }}
      style={{
        width: 84, height: 84, borderRadius: '50%', cursor: 'ns-resize', touchAction: 'none',
        background: 'conic-gradient(from 210deg, #3a362e, #171512 70%, #3a362e)',
        border: '2px solid var(--line-strong)',
        position: 'relative', flexShrink: 0,
        boxShadow: '0 4px 14px rgba(0,0,0,0.5), inset 0 2px 4px rgba(255,255,255,0.1)'
      }}
    >
      <div style={{
        position: 'absolute', left: '50%', top: '50%', width: 3, height: 30,
        background: 'var(--amber)', borderRadius: 2,
        transformOrigin: '50% 100%',
        transform: `translate(-50%, -100%) rotate(${angle}deg) translateY(-6px)`
      }} />
      <div style={{ position: 'absolute', bottom: -18, left: 0, right: 0, textAlign: 'center', fontSize: 11, fontWeight: 800 }}>{value}%</div>
    </div>
  )
}

function FxPanel({ fxPreset, fxState, onPreset, onTweak }) {
  return (
    <div>
      <div className="chip-select" style={{ marginBottom: 12 }}>
        {Object.keys(FX_PRESETS).map((name) => (
          <button key={name} type="button" className={`chip${fxPreset === name ? ' selected' : ''}`} onClick={() => onPreset(name)}>{name}</button>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 12 }}>
        {[
          { label: 'Reverb', key: 'reverb', value: fxState.reverb },
          { label: 'Echo', key: 'echo', value: fxState.echo },
          { label: 'Dirt', key: 'dirt', value: fxState.dirt }
        ].map((f) => (
          <div key={f.key} style={{ flex: 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 2 }}>
              <span style={{ opacity: 0.7 }}>{f.label}</span>
              <span style={{ fontWeight: 700 }}>{Math.round(f.value * 100)}</span>
            </div>
            <input type="range" min={0} max={100} value={Math.round(f.value * 100)} onChange={(e) => onTweak({ [f.key]: Number(e.target.value) / 100 })} style={{ width: '100%', accentColor: 'var(--amber)' }} />
          </div>
        ))}
      </div>
    </div>
  )
}

// Full page for one layer
// Compact playable instrument for an instrument layer's page.
function InstrumentPlayer({ voice, onVoice }) {
  const [octave, setOctave] = useState(0)
  const [sustain, setSustain] = useState(false)
  const [active, setActive] = useState(null)
  const base = 60 + octave * 12
  const notes = Array.from({ length: 13 }, (_, i) => base + i)
  const whites = notes.filter((m) => !isBlackKey(m))

  function hit(m) {
    playKey(m, voice || 'Piano', sustain)
    setActive(m)
    setTimeout(() => setActive((cur) => (cur === m ? null : cur)), 160)
  }

  return (
    <div style={{ background: 'rgba(0,0,0,0.3)', border: '1px solid var(--line)', borderRadius: 12, padding: 12, marginBottom: 12 }}>
      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 8, marginBottom: 4 }}>
        {KEY_VOICES.filter((v) => v !== 'Guitar').map((v) => (
          <button
            key={v}
            type="button"
            className={`chip${voice === v ? ' selected' : ''}`}
            onClick={() => onVoice(v)}
            style={{ whiteSpace: 'nowrap', fontSize: 11 }}
          >
            {v}
          </button>
        ))}
      </div>
      <div style={{ position: 'relative', display: 'flex', height: 110, userSelect: 'none', touchAction: 'none' }}>
        {whites.map((m) => (
          <button
            key={m}
            onPointerDown={() => hit(m)}
            style={{
              flex: 1, borderRadius: '0 0 8px 8px', border: '1px solid #999',
              background: active === m ? 'var(--amber)' : '#f5f2ea', color: '#333',
              fontSize: 9, fontWeight: 700, display: 'flex', alignItems: 'flex-end',
              justifyContent: 'center', paddingBottom: 6, cursor: 'pointer'
            }}
          >
            {midiName(m)}
          </button>
        ))}
        <div style={{ position: 'absolute', inset: 0, display: 'flex', pointerEvents: 'none' }}>
          {whites.map((m) => {
            const sharp = m + 1
            if (sharp > notes[notes.length - 1] || !isBlackKey(sharp)) return <div key={m} style={{ flex: 1 }} />
            return (
              <div key={m} style={{ flex: 1, position: 'relative' }}>
                <button
                  onPointerDown={() => hit(sharp)}
                  style={{
                    pointerEvents: 'auto', position: 'absolute', right: -13, top: 0, width: 26, height: 68,
                    borderRadius: '0 0 6px 6px', background: active === sharp ? 'var(--amber)' : '#1c1a17',
                    color: '#fff', border: '1px solid #000', zIndex: 2, cursor: 'pointer', fontSize: 8, fontWeight: 700
                  }}
                >
                  {midiName(sharp).replace(/\d/, '')}
                </button>
              </div>
            )
          })}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 10, alignItems: 'center' }}>
        <button className="btn btn-outline" style={{ padding: '4px 12px', fontSize: 11 }} disabled={octave <= -2} onClick={() => setOctave((o) => o - 1)}>− Oct</button>
        <button className="btn btn-outline" style={{ padding: '4px 12px', fontSize: 11 }} disabled={octave >= 2} onClick={() => setOctave((o) => o + 1)}>+ Oct</button>
        <button className={`chip${sustain ? ' selected' : ''}`} onClick={() => setSustain((s) => !s)}>Sustain</button>
      </div>
    </div>
  )
}

function LayerPage({ layer, peaks, playing, onRename, onTogglePlay, onMute, onSolo, onGain, onPan, onOffset, onTrim, onSplit, onDuplicate, onDelete, onEditInEditor, onClose, onOptions, voice, onVoice }) {
  const [nameDraft, setNameDraft] = useState(layer.name)
  const [editingName, setEditingName] = useState(false)
  const [splitAt, setSplitAt] = useState(layer.duration ? layer.duration / 2 : 2)
  const [showInstrument, setShowInstrument] = useState(layer.kind === 'instrument')
  const canvasRef = useRef(null)
  const dur = layer.duration || 0

  useEffect(() => { setNameDraft(layer.name) }, [layer.id, layer.name])
  useEffect(() => { if (layer.duration) setSplitAt(Math.round((layer.duration / 2) * 10) / 10) }, [layer.id, layer.duration])
  useEffect(() => {
    drawPeaks(canvasRef.current, peaks, layer.trimStart, layer.trimEnd)
  }, [peaks, layer.trimStart, layer.trimEnd, layer.id])

  const kindColor = layer.color || LAYER_KIND_COLORS[layer.kind] || '#F2A93B'

  return (
    <Sheet
      z={960}
      onClose={onClose}
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <span style={{ width: 10, height: 10, borderRadius: 2, background: kindColor }} />
          Layer
        </span>
      }
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        <button className="btn btn-ghost" style={{ padding: 8, flexShrink: 0 }} onClick={onOptions} title="Layer options">
          <MoreVertical size={18} />
        </button>
        {editingName ? (          <input
            value={nameDraft}
            autoFocus
            onChange={(e) => setNameDraft(e.target.value)}
            onBlur={() => { onRename(nameDraft.trim() || layer.name); setEditingName(false) }}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
            style={{ flex: 1, minWidth: 0, background: 'var(--bg-elevated)', border: '1px solid var(--amber)', borderRadius: 8, color: 'var(--paper)', fontSize: 16, fontWeight: 800, padding: '6px 10px' }}
          />
        ) : (
          <h3 onClick={() => setEditingName(true)} title="Tap to rename" style={{ fontSize: 18, fontWeight: 900, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'text' }}>
            {layer.name}
          </h3>
        )}
      </div>
      <div style={{ fontSize: 10, fontWeight: 900, letterSpacing: 1, opacity: 0.55, textTransform: 'uppercase', marginBottom: 8 }}>
        {layer.kind}{layer.reversed ? ' · reversed' : ''} · {dur ? `${dur.toFixed(1)}s` : 'decoding…'} · starts at {layer.offset.toFixed(1)}s
      </div>

      <canvas ref={canvasRef} style={{ width: '100%', height: 90, background: 'rgba(0,0,0,0.4)', borderRadius: 12, display: 'block', marginBottom: 12 }} />

      {layer.kind === 'instrument' && (
        <div style={{ marginBottom: 4 }}>
          <button className="btn btn-outline btn-block" onClick={() => setShowInstrument((v) => !v)} style={{ marginBottom: showInstrument ? 10 : 12 }}>
            <Piano size={15} /> {showInstrument ? `Hide ${voice || 'Piano'}` : `Play ${voice || 'Piano'}`}
          </button>
          {showInstrument && <InstrumentPlayer voice={voice || 'Piano'} onVoice={onVoice} />}
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <button className="btn btn-outline" onClick={onTogglePlay} style={{ flex: 1 }}>
          {playing ? <><Pause size={15} /> Pause</> : <><Play size={15} /> Preview</>}
        </button>
        <button className={`btn ${layer.muted ? '' : 'btn-outline'}`} onClick={onMute} style={layer.muted ? { flex: 1, background: '#ff4d4d', color: '#000', fontWeight: 800 } : { flex: 1 }}>
          {layer.muted ? 'Unmute' : 'Mute'}
        </button>
        <button className={`btn ${layer.solo ? '' : 'btn-outline'}`} onClick={onSolo} style={layer.solo ? { flex: 1, background: 'var(--amber)', color: '#000', fontWeight: 800 } : { flex: 1 }}>
          {layer.solo ? 'Unsolo' : 'Solo'}
        </button>
      </div>

      <div className="field">
        <label>Volume {Math.round(layer.gain * 100)}%</label>
        <input type="range" min={0} max={200} value={Math.round(layer.gain * 100)} onChange={(e) => onGain(Number(e.target.value) / 100)} style={{ width: '100%', accentColor: 'var(--amber)' }} />
      </div>
      <div className="field">
        <label>{(layer.pan || 0) < -0.05 ? '◀ Left' : (layer.pan || 0) > 0.05 ? 'Right ▶' : 'Center'} {Math.abs(Math.round((layer.pan || 0) * 100))}</label>
        <input type="range" min={-50} max={50} value={Math.round((layer.pan || 0) * 50)} onChange={(e) => onPan(Number(e.target.value) / 50)} style={{ width: '100%', accentColor: 'var(--amber)' }} />
      </div>
      <div className="field">
        <label>Position on timeline {layer.offset.toFixed(1)}s</label>
        <input type="range" min={0} max={60} step={0.1} value={Math.min(60, layer.offset)} onChange={(e) => onOffset(Number(e.target.value))} style={{ width: '100%', accentColor: 'var(--amber)' }} />
      </div>
      <div className="field">
        <label>Keep {Math.round(layer.trimStart * 100)}–{Math.round(layer.trimEnd * 100)}%</label>
        <div style={{ display: 'flex', gap: 8 }}>
          <input type="range" min={0} max={100} value={Math.round(layer.trimStart * 100)} onChange={(e) => onTrim({ trimStart: Math.min(Number(e.target.value) / 100, layer.trimEnd - 0.01) })} style={{ flex: 1, accentColor: 'var(--amber)' }} />
          <input type="range" min={0} max={100} value={Math.round(layer.trimEnd * 100)} onChange={(e) => onTrim({ trimEnd: Math.max(Number(e.target.value) / 100, layer.trimStart + 0.01) })} style={{ flex: 1, accentColor: 'var(--amber)' }} />
        </div>
      </div>
      <div className="field">
        <label>Split at (seconds into layer)</label>
        <div style={{ display: 'flex', gap: 8 }}>
          <input type="number" min={0.1} step={0.1} value={splitAt} onChange={(e) => setSplitAt(Number(e.target.value))} style={{ width: 80 }} />
          <button className="btn btn-outline" onClick={() => onSplit(splitAt)} style={{ flex: 1 }}>
            <Scissors size={14} /> Split into two
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
        <button className="btn btn-outline btn-block" onClick={onDuplicate} style={{ flex: 1 }}>
          <Copy size={15} /> Duplicate
        </button>
        <button className="btn btn-outline btn-block" onClick={onEditInEditor} style={{ flex: 1 }}>
          <SlidersHorizontal size={15} /> Layer Editor
        </button>
        <button className="btn btn-ghost" style={{ color: 'var(--venue-red)' }} onClick={onDelete} title="Delete layer">
          <Trash2 size={16} />
        </button>
      </div>
    </Sheet>
  )
}

// ---------------------------------------------------------------------------
// Jam Lab
// ---------------------------------------------------------------------------
export default function JamLab() {
  const navigate = useNavigate()
  const { session, createPost } = useApp()

  // --- Project ---------------------------------------------------------------
  const [projectName, setProjectName] = useState(() => localStorage.getItem('jamlab_name') || 'My Jam')
  const [tracks, setTracks] = useState(() => loadJSON('jamlab_tracks', [
    { id: 't-1', name: 'Keys 1', kind: 'keys', voice: 'Piano', octave: 0 }
  ]).map((t) => ({ kind: 'keys', octave: 0, gain: 1, ...t, recorded: false, voice: t.voice === 'Guitar' ? 'Piano' : (t.voice || 'Piano') })))
  const [selectedTrack, setSelectedTrack] = useState(null)
  const [vocalTrackId, setVocalTrackId] = useState(null)

  // Overlays / sheets
  const [overlay, setOverlay] = useState(null) // 'keys' | 'drums' | 'beat' | 'tuner' | 'console' | null
  const [consoleTab, setConsoleTab] = useState('mixer')
  const [showTools, setShowTools] = useState(false)
  const [showAddLayer, setShowAddLayer] = useState(false)
  const [showDrawer, setShowDrawer] = useState(false)
  const [projects, setProjects] = useState([])
  const [projectsLoading, setProjectsLoading] = useState(false)
  const [currentProjectId, setCurrentProjectId] = useState(null)
  const [savingProject, setSavingProject] = useState(false)
  const [showLayers, setShowLayers] = useState(false)
  const [showTakeModal, setShowTakeModal] = useState(false)
  const [layerPageId, setLayerPageId] = useState(null)

  // --- Input / mic -----------------------------------------------------------
  const [micDevices, setMicDevices] = useState([])
  const [micDeviceId, setMicDeviceId] = useState('')
  const [micLive, setMicLive] = useState(false)
  const [inputLevel, setInputLevel] = useState(0)
  const [monitoring, setMonitoring] = useState(false)
  const dockMic = useRef({ stream: null, ctx: null, analyser: null, monGain: null, raf: null })

  // --- Shared music state ----------------------------------------------------
  const [volume, setVolumeState] = useState(80)
  const [sustain, setSustain] = useState(false)
  const [activeKey, setActiveKey] = useState(null)
  const [activePad, setActivePad] = useState(null)
  const [bpm, setBpm] = useState(() => Number(localStorage.getItem('jamlab_bpm')) || 100)
  const [bpmDraft, setBpmDraft] = useState(String(Number(localStorage.getItem('jamlab_bpm')) || 100))
  const [beat, setBeat] = useState(0)
  const [metroOn, setMetroOn] = useState(false)
  const [countIn, setCountIn] = useState(() => localStorage.getItem('jamlab_countin') === '1')
  const [loopOn, setLoopOn] = useState(false)
  const metroTimer = useRef(null)
  const bpmRef = useRef(bpm)
  bpmRef.current = bpm
  const loopRef = useRef(false)
  loopRef.current = loopOn

  // --- FX / sequencer / MIDI -------------------------------------------------
  const [fxState, setFxState] = useState(() => getFxState())
  const [fxPreset, setFxPresetName] = useState('Clean')
  const [pattern, setPattern] = useState(() => buildPattern('Boom Bap'))
  const patternRef = useRef(pattern)
  patternRef.current = pattern
  const [seqPlaying, setSeqPlaying] = useState(false)
  const [seqStep, setSeqStep] = useState(-1)
  const seqTimer = useRef(null)
  const seqNextTime = useRef(0)
  const seqStepRef = useRef(0)
  const [midiStatus, setMidiStatus] = useState('off')
  const [midiLabel, setMidiLabel] = useState('')

  // --- Layers: non-destructive stems. Nothing merges until Mix Export. ------
  const [layers, setLayers] = useState([])
  const [buffers, setBuffers] = useState({})
  const [peaks, setPeaks] = useState({})
  const [selectedLayer, setSelectedLayer] = useState(null)
  const [recKind, setRecKind] = useState(null)
  const [posting, setPosting] = useState(false)
  const [posted, setPosted] = useState(false)
  const [error, setError] = useState('')
  const [mixUrl, setMixUrl] = useState(null)
  const [mixPlaying, setMixPlaying] = useState(false)
  const [mixRendering, setMixRendering] = useState(false)
  const [mixInfo, setMixInfo] = useState(null)
  const [toast, setToast] = useState(null)
  const [hideArrangerHint, setHideArrangerHint] = useState(() => {
    try { return localStorage.getItem('jamlab_arranger_hint') === '1' } catch { return false }
  })
  const [playingLayerId, setPlayingLayerId] = useState(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const importInput = useRef(null)
  const micRec = useRef(null)
  const micStream = useRef(null)
  const micChunks = useRef([])
  const recTrackId = useRef(null)
  const revBufs = useRef({})
  const layerAudio = useRef({})
  const mixAudio = useRef(null)

  // Playback engine: schedules every audible layer on its own AudioContext
  // with offset / trim / gain / pan, so what you hear matches the final mix.
  const engine = useRef({ ctx: null, sources: [], startedAt: 0, from: 0, pos: 0, raf: null, playing: false })
  const startPlaybackRef = useRef(null)

  // --- Transport -------------------------------------------------------------
  const [recording, setRecording] = useState(false)
  const [recSeconds, setRecSeconds] = useState(0)
  const [countdown, setCountdown] = useState(0)
  const [takeTitle, setTakeTitle] = useState('')

  // --- Editor state (edits apply to the SELECTED layer only) -----------------
  const [editBusy, setEditBusy] = useState(false)
  const [tuning, setTuning] = useState(null)
  const [edEdits, setEdEdits] = useState({
    trimStart: 0, trimEnd: 1, gain: 1, fadeIn: 0, fadeOut: 0,
    normalize: true, speed: 1, eqPreset: 'Normal',
    denoise: { enabled: false, strength: 0.6 },
    autopitch: { enabled: false, key: 0, scale: 'Chromatic', strength: 0.9 }
  })
  const editCanvas = useRef(null)
  const dragAnchor = useRef(null)

  const track = tracks.find((t) => t.id === (selectedTrack || tracks[0]?.id)) || tracks[0]
  const base = BASE_MIDI + (track?.octave || 0) * 12
  const midis = Array.from({ length: OCTAVES_SHOWN * 12 + 1 }, (_, i) => base + i)
  const whites = midis.filter((m) => !isBlackKey(m))

  const editLayer = layers.find((l) => l.id === selectedLayer) || layers[0] || null
  const editBuffer = editLayer ? buffers[editLayer.id] : null
  const editPeaks = editLayer ? (peaks[editLayer.id] || []) : []
  const eqNames = Array.isArray(ENHANCER_PRESETS)
    ? ENHANCER_PRESETS.map((p) => (typeof p === 'string' ? p : p?.name)).filter(Boolean)
    : Object.keys(ENHANCER_PRESETS || {})

  // --- Persistence & housekeeping ---------------------------------------------
  useEffect(() => { localStorage.setItem('jamlab_name', projectName) }, [projectName])
  useEffect(() => { localStorage.setItem('jamlab_tracks', JSON.stringify(tracks)) }, [tracks])
  useEffect(() => { localStorage.setItem('jamlab_bpm', String(bpm)) }, [bpm])
  useEffect(() => { localStorage.setItem('jamlab_countin', countIn ? '1' : '0') }, [countIn])
  useEffect(() => { setStudioVolume(volume / 100) }, [volume])

  useEffect(() => {
    if (!recording) return
    const t = setInterval(() => setRecSeconds((s) => s + 1), 1000)
    return () => clearInterval(t)
  }, [recording])

  useEffect(() => {
    if (!error) return
    const t = setTimeout(() => setError(''), 6000)
    return () => clearTimeout(t)
  }, [error])

  // Layers live only in memory — warn before the tab closes with unsaved audio
  useEffect(() => {
    if (layers.length === 0) return
    const warn = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [layers.length])

  useEffect(() => () => {
    if (metroTimer.current) clearInterval(metroTimer.current)
    if (seqTimer.current) clearInterval(seqTimer.current)
    Object.values(layerAudio.current).forEach((a) => { try { a.pause() } catch { /* noop */ } })
    mixAudio.current?.pause()
    micStream.current?.getTracks().forEach((t) => t.stop())
    const e = engine.current
    if (e.raf) cancelAnimationFrame(e.raf)
    e.sources.forEach((s) => { try { s.stop() } catch { /* noop */ } })
    e.ctx?.close?.().catch(() => {})
    stopDockMic()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Load the selected layer's trim into the editor when the selection changes
  useEffect(() => {
    if (!editLayer) return
    setEdEdits((p) => ({ ...p, trimStart: editLayer.trimStart, trimEnd: editLayer.trimEnd }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editLayer?.id])

  // --- Playback engine --------------------------------------------------------
  function trackAudible(trackId) {
    const t = tracks.find((x) => x.id === trackId)
    if (!t) return true
    const anySolo = tracks.some((x) => x.solo)
    return !t.muted && (!anySolo || t.solo)
  }

  function audibleLayers() {
    const anySolo = layers.some((l) => l.solo)
    return layers.filter((l) => trackAudible(l.trackId) && !l.muted && (!anySolo || l.solo))
  }

  function arrangementLength() {
    let end = 0
    audibleLayers().forEach((l) => {
      const d = buffers[l.id]?.duration || l.duration || 0
      end = Math.max(end, l.offset + (l.trimEnd - l.trimStart) * d)
    })
    return end
  }

  function stopPlayback() {
    const e = engine.current
    e.sources.forEach((s) => { try { s.stop() } catch { /* noop */ } })
    e.sources = []
    if (e.raf) cancelAnimationFrame(e.raf)
    e.raf = null
    e.playing = false
    setIsPlaying(false)
  }

  async function startPlayback(from = 0, opts = {}) {
    stopPlayback()
    mixAudio.current?.pause()
    setMixPlaying(false)
    Object.values(layerAudio.current).forEach((a) => { try { a.pause() } catch { /* noop */ } })
    layerAudio.current = {}
    setPlayingLayerId(null)

    const e = engine.current
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) { setError('Audio playback is not supported here.'); return false }
    if (!e.ctx || e.ctx.state === 'closed') e.ctx = new AC()
    const ctx = e.ctx
    if (ctx.state === 'suspended') await ctx.resume()

    const t0 = ctx.currentTime + 0.05
    let count = 0
    audibleLayers().forEach((l) => {
      const b = getPlayBuf(l)
      if (!b) return
      const len = (l.trimEnd - l.trimStart) * b.duration
      if (l.offset + len <= from) return
      const src = ctx.createBufferSource()
      src.buffer = b
      const g = ctx.createGain()
      const tr = tracks.find((t) => t.id === l.trackId)
      g.gain.value = l.gain * (tr?.gain ?? 1)
      src.connect(g)
      if (typeof ctx.createStereoPanner === 'function' && l.pan) {
        const p = ctx.createStereoPanner()
        p.pan.value = Math.max(-1, Math.min(1, l.pan))
        g.connect(p)
        p.connect(ctx.destination)
      } else {
        g.connect(ctx.destination)
      }
      const skip = Math.max(0, from - l.offset)
      const when = t0 + Math.max(0, l.offset - from)
      try {
        src.start(when, l.trimStart * b.duration + skip, Math.max(0.05, len - skip))
        e.sources.push(src)
        count += 1
      } catch (err) { console.error('layer start failed', err) }
    })
    if (count === 0) {
      if (!opts.silent) setError('Nothing to play yet — record or import a layer.')
      return false
    }
    e.startedAt = t0
    e.from = from
    e.pos = from
    e.playing = true
    setIsPlaying(true)
    const total = arrangementLength()
    const loop = () => {
      if (!e.playing) return
      const pos = e.from + (ctx.currentTime - e.startedAt)
      e.pos = Math.max(0, pos)
      if (pos >= total) {
        if (loopRef.current && !opts.noLoop) {
          startPlaybackRef.current?.(0, opts)
        } else {
          stopPlayback()
          e.pos = opts.keepEnd ? total : 0
        }
        return
      }
      e.raf = requestAnimationFrame(loop)
    }
    e.raf = requestAnimationFrame(loop)
    return true
  }
  startPlaybackRef.current = startPlayback

  function togglePlay() {
    if (engine.current.playing) {
      stopPlayback()
      return
    }
    const total = arrangementLength()
    const from = engine.current.pos >= total - 0.05 ? 0 : engine.current.pos
    startPlayback(from)
  }

  function rewind() {
    const wasPlaying = engine.current.playing
    engine.current.pos = 0
    if (wasPlaying) startPlayback(0)
  }

  // Keep playback in sync when mute / solo / gain / clips change while playing
  useEffect(() => {
    if (!engine.current.playing) return
    const t = setTimeout(() => {
      const e = engine.current
      if (!e.playing || !e.ctx) return
      startPlaybackRef.current?.(Math.max(0, e.from + e.ctx.currentTime - e.startedAt), { silent: true })
    }, 180)
    return () => clearTimeout(t)
  }, [layers, tracks, buffers])

  function stopAllLayerAudio() {
    Object.values(layerAudio.current).forEach((a) => {
      try { a.pause() } catch { /* noop */ }
    })
    layerAudio.current = {}
    setPlayingLayerId(null)
    stopPlayback()
  }

  // --- Mic dock ---------------------------------------------------------------
  async function enableDockMic() {
    setError('')
    try {
      const AC = window.AudioContext || window.webkitAudioContext
      const ctx = new AC()
      if (ctx.state === 'suspended') await ctx.resume()
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: micDeviceId ? { deviceId: { exact: micDeviceId }, echoCancellation: false, noiseSuppression: false } : { echoCancellation: false, noiseSuppression: false }
      })
      // Labels are only available after permission is granted
      const devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput')
      setMicDevices(devices)
      const src = ctx.createMediaStreamSource(stream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 512
      const monGain = ctx.createGain()
      monGain.gain.value = 0
      src.connect(analyser)
      src.connect(monGain)
      monGain.connect(ctx.destination)
      dockMic.current = { stream, ctx, analyser, monGain, raf: null }
      const buf = new Uint8Array(analyser.fftSize)
      const loop = () => {
        analyser.getByteTimeDomainData(buf)
        let peak = 0
        for (let i = 0; i < buf.length; i++) {
          const v = Math.abs(buf[i] - 128) / 128
          if (v > peak) peak = v
        }
        setInputLevel(Math.min(1, peak))
        dockMic.current.raf = requestAnimationFrame(loop)
      }
      loop()
      setMicLive(true)
    } catch (e) {
      console.error(e)
      setError(e?.name === 'NotAllowedError' ? 'Microphone blocked. Allow mic access, then try again.' : 'Could not open mic input.')
    }
  }

  function stopDockMic() {
    const d = dockMic.current
    if (d.raf) cancelAnimationFrame(d.raf)
    d.stream?.getTracks().forEach((t) => t.stop())
    d.ctx?.close?.().catch(() => {})
    dockMic.current = { stream: null, ctx: null, analyser: null, monGain: null, raf: null }
    setMicLive(false)
    setMonitoring(false)
    setInputLevel(0)
  }

  function toggleMonitoring() {
    const d = dockMic.current
    if (!d.ctx || !d.monGain) return
    const next = !monitoring
    d.monGain.gain.setTargetAtTime(next ? 0.8 : 0, d.ctx.currentTime, 0.02)
    setMonitoring(next)
  }

  // --- Tracks ------------------------------------------------------------------
  function addTrack(kind = 'keys') {
    const n = tracks.filter((t) => t.kind === kind).length + 1
    const label = kind === 'bass' ? 'Bass' : kind === 'vocal' ? 'Vocal' : 'Keys'
    const t = {
      id: `t-${Date.now()}`,
      name: `${label} ${n}`,
      kind,
      voice: kind === 'bass' ? 'Bass' : 'Piano',
      octave: kind === 'bass' ? -1 : 0,
      gain: 1,
      recorded: false
    }
    setTracks((prev) => [...prev, t])
    setSelectedTrack(t.id)
    pushHistory()
    return t
  }

  function duplicateTrack(id) {
    const t = tracks.find((x) => x.id === id)
    if (!t) return
    const copy = { ...t, id: `t-${Date.now()}`, name: `${t.name} copy`, recorded: false }
    pushHistory()
    setTracks((prev) => [...prev, copy])
    setSelectedTrack(copy.id)
    showToast(`${copy.name} added`)
  }

  function removeTrack(id) {
    if (tracks.length <= 1) return
    const doomed = layers.filter((l) => (l.trackId || tracks[0]?.id) === id)
    if (doomed.length > 0 && !window.confirm(`Delete track and its ${doomed.length} layer${doomed.length > 1 ? 's' : ''}? Export first to keep the audio.`)) return
    pushHistory()
    const doomedIds = new Set(doomed.map((l) => l.id))
    doomed.forEach((l) => {
      releaseUrl(l.url, doomedIds)
      if (l.revUrl && !layers.some((x) => !doomedIds.has(x.id) && x.revUrl === l.revUrl)) {
        try { URL.revokeObjectURL(l.revUrl) } catch { /* noop */ }
      }
      delete revBufs.current[l.id]
    })
    setLayers((prev) => prev.filter((l) => !doomedIds.has(l.id)))
    // Keep decoded buffers/peaks cached so Undo restores audio instantly
    setTracks((prev) => prev.filter((t) => t.id !== id))
    if (selectedTrack === id) setSelectedTrack(null)
    invalidateMix()
    setPosted(false)
  }

  function updateTrack(id, patch) {
    if (Object.keys(patch).some((k) => k !== 'name')) pushHistory('tweak')
    setTracks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)))
  }

  const playableTrack = track?.kind === 'vocal'
    ? [...tracks].reverse().find((t) => t.kind !== 'vocal') || { voice: 'Piano' }
    : track

  function hitKey(midi) {
    playKey(midi, playableTrack?.voice || 'Piano', sustain)
    setActiveKey(midi)
    setTimeout(() => setActiveKey((cur) => (cur === midi ? null : cur)), 160)
  }

  function hitPad(padId) {
    playDrum(padId)
    setActivePad(padId)
    setTimeout(() => setActivePad((cur) => (cur === padId ? null : cur)), 140)
  }

  // Keyboard: Space = play/pause, A–K = piano
  useEffect(() => {
    const isField = (el) => ['INPUT', 'TEXTAREA', 'SELECT'].includes(el?.tagName)
    function onKeyDown(e) {
      if (e.repeat || isField(e.target)) return
      if (e.code === 'Space') { e.preventDefault(); togglePlay(); return }
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const offset = KEY_LABELS[e.key.toLowerCase()]
      if (offset === undefined) return
      hitKey(base + offset)
    }
    function onKeyUp(e) {
      if (e.code === 'Space' && !isField(e.target)) e.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  })

  // --- Metronome / sequencer ---------------------------------------------------
  function toggleMetro() {
    if (metroOn) {
      clearInterval(metroTimer.current)
      metroTimer.current = null
      setMetroOn(false)
      return
    }
    let b = 0
    const tick = () => {
      playClick(b % 4 === 0)
      setBeat(b % 4)
      b += 1
    }
    tick()
    metroTimer.current = setInterval(tick, 60000 / bpm)
    setMetroOn(true)
  }

  useEffect(() => {
    if (!metroOn) return
    clearInterval(metroTimer.current)
    let b = beat
    metroTimer.current = setInterval(() => {
      playClick(b % 4 === 0)
      setBeat(b % 4)
      b += 1
    }, 60000 / bpm)
    return () => clearInterval(metroTimer.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bpm])

  function commitBpm(raw) {
    const n = Math.max(40, Math.min(240, Math.round(Number(raw) || bpm)))
    setBpm(n)
    setBpmDraft(String(n))
  }

  function toggleStep(padId, step) {
    setPattern((prev) => ({
      ...prev,
      [padId]: (prev[padId] || Array(SEQ_STEPS).fill(0)).map((v, i) => (i === step ? (v ? 0 : 1) : v))
    }))
  }

  function toggleSequencer() {
    if (seqPlaying) {
      clearInterval(seqTimer.current)
      seqTimer.current = null
      setSeqPlaying(false)
      setSeqStep(-1)
      return
    }
    seqNextTime.current = getStudioTime() + 0.06
    seqStepRef.current = 0
    setSeqPlaying(true)
    // Reads pattern/bpm from refs so edits apply live while it plays
    seqTimer.current = setInterval(() => {
      const ahead = getStudioTime() + 0.12
      while (seqNextTime.current < ahead) {
        const step = seqStepRef.current % SEQ_STEPS
        DRUM_PADS.forEach((d) => {
          if (patternRef.current[d.id]?.[step]) {
            try { playDrum(d.id, seqNextTime.current) } catch (e) { console.error(e) }
          }
        })
        setSeqStep(step)
        seqNextTime.current += 60 / bpmRef.current / 4
        seqStepRef.current += 1
      }
    }, 25)
  }

  async function toggleMidi() {
    if (midiStatus === 'on') {
      setMidiStatus('off')
      return
    }
    if (!navigator.requestMIDIAccess) {
      setMidiStatus('unsupported')
      return
    }
    try {
      const access = await navigator.requestMIDIAccess()
      const inputs = Array.from(access.inputs.values())
      setMidiLabel(inputs.length ? inputs.map((i) => i.name).join(', ') : 'ready')
      inputs.forEach((inp) => {
        inp.onmidimessage = (e) => {
          const [status, note, vel] = e.data
          const cmd = status & 0xf0
          if (cmd === 0x90 && vel > 0) hitKey(note)
          else if (cmd === 0xb0 && note === 64) setSustain(vel >= 64)
        }
      })
      access.onstatechange = () => {
        const ins = Array.from(access.inputs.values())
        setMidiLabel(ins.length ? ins.map((i) => i.name).join(', ') : 'ready')
      }
      setMidiStatus('on')
    } catch (e) {
      console.error(e)
      setMidiStatus('denied')
    }
  }

  function applyFxPreset(name) {
    setFxPreset(name)
    setFxPresetName(name)
    setFxState(getFxState())
  }

  function tweakFx(patch) {
    setFx(patch)
    setFxPresetName('Custom')
    setFxState(getFxState())
  }

  // --- Layers engine -------------------------------------------------------------
  function makeLayer(blob, mime, kind, name, opts = {}) {
    const id = `l-${Date.now()}-${Math.floor(Math.random() * 1e6)}`
    return {
      id,
      name: name || `${kind === 'vocal' ? 'Vocal' : kind === 'import' ? 'Import' : 'Layer'} ${layers.length + 1}`,
      kind,
      voice: opts.voice || null, // virtual-instrument voice for instrument layers
      blob,
      mime: mime || blob.type || 'audio/webm',
      url: URL.createObjectURL(blob),
      duration: 0,
      offset: 0,
      trimStart: 0,
      trimEnd: 1,
      gain: 1,
      pan: 0,
      color: null, // custom clip color (null = kind color)
      reversed: false,
      revBlob: null, // rendered backwards mix used when reversed
      muted: false,
      solo: false
    }
  }

  const COLOR_SWATCHES = ['#F2A93B', '#5CA595', '#8A5A44', '#B3122A', '#C1443C', '#3F6B63', '#FFD700', '#FF4D6D']

  function layerColor(l) {
    return l.color || LAYER_KIND_COLORS[l.kind] || '#F2A93B'
  }

  const [optionsLayerId, setOptionsLayerId] = useState(null)
  const [optionsTrackId, setOptionsTrackId] = useState(null)

  // Clear all layers on one track (keeps the track)
  function clearTrackLayers(id) {
    const doomed = layers.filter((l) => (l.trackId || tracks[0]?.id) === id)
    if (doomed.length === 0) return
    if (!window.confirm(`Remove all ${doomed.length} layer${doomed.length > 1 ? 's' : ''} on this track? Export first to keep the audio.`)) return
    pushHistory()
    const doomedIds = new Set(doomed.map((l) => l.id))
    doomed.forEach((l) => {
      releaseUrl(l.url, doomedIds)
      if (l.revUrl && !layers.some((x) => !doomedIds.has(x.id) && x.revUrl === l.revUrl)) {
        try { URL.revokeObjectURL(l.revUrl) } catch { /* noop */ }
      }
    })
    setLayers((prev) => prev.filter((l) => !doomedIds.has(l.id)))
    if (selectedLayer && doomedIds.has(selectedLayer)) setSelectedLayer(null)
    if (layerPageId && doomedIds.has(layerPageId)) setLayerPageId(null)
    invalidateMix()
    setPosted(false)
  }

  // Per-track options sheet content (duplicate / clear layers / delete)

  // Per-layer options sheet content (delete / color / reverse / duplicate)
  function layerOptionsSheet() {
    const l = layers.find((x) => x.id === optionsLayerId)
    if (!l) return null
    return (
      <Sheet title={l.name} onClose={() => setOptionsLayerId(null)}>
        <button className="btn btn-outline btn-block" style={{ marginBottom: 10 }} onClick={() => { duplicateLayer(l.id); setOptionsLayerId(null) }}>
          <Copy size={15} /> Duplicate layer
        </button>
        <button
          className="btn btn-outline btn-block"
          style={{ marginBottom: 10 }}
          disabled={editBusy}
          onClick={() => { applyDenoiseToLayer(l.id) }}
        >
          <AudioWaveform size={15} /> {editBusy ? 'Cleaning…' : 'Remove noise'}
        </button>
        <button
          className="btn btn-outline btn-block"
          style={{ marginBottom: 14, borderColor: l.reversed ? 'var(--amber)' : undefined }}
          onClick={() => { toggleReverse(l.id); }}
        >
          <Repeat size={15} /> {l.reversed ? 'Un-reverse (play forward)' : 'Reverse (play backwards)'}
        </button>
        <div style={{ fontSize: 11, fontWeight: 900, letterSpacing: 1, opacity: 0.6, marginBottom: 8 }}>CLIP COLOR</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
          <button
            onClick={() => updateLayer(l.id, { color: null })}
            title="Default"
            style={{
              width: 36, height: 36, borderRadius: '50%', cursor: 'pointer',
              background: `conic-gradient(${LAYER_KIND_COLORS[l.kind] || '#F2A93B'}, var(--bg-soft))`,
              border: !l.color ? '3px solid #fff' : '1px solid var(--line-strong)'
            }}
          />
          {COLOR_SWATCHES.map((c) => (
            <button
              key={c}
              onClick={() => updateLayer(l.id, { color: c })}
              title={c}
              style={{
                width: 36, height: 36, borderRadius: '50%', cursor: 'pointer', background: c,
                border: l.color === c ? '3px solid #fff' : '1px solid var(--line-strong)'
              }}
            />
          ))}
        </div>
        <button
          className="btn btn-block"
          style={{ background: 'rgba(255,77,77,0.15)', color: 'var(--venue-red)', border: '1px solid var(--venue-red)' }}
          onClick={() => { deleteLayer(l.id); setOptionsLayerId(null); setLayerPageId((cur) => (cur === l.id ? null : cur)) }}
        >
          <Trash2 size={15} /> Delete layer
        </button>
      </Sheet>
    )
  }

  function layerColor(l) {
    return l.color || LAYER_KIND_COLORS[l.kind] || '#F2A93B'
  }

  // Per-track options sheet content (duplicate / clear layers / delete)
  function trackOptionsSheet() {
    const t = tracks.find((x) => x.id === optionsTrackId)
    if (!t) return null
    const count = layers.filter((l) => (l.trackId || tracks[0]?.id) === t.id).length
    return (
      <Sheet title="Track options" onClose={() => setOptionsTrackId(null)}>
        <div className="field" style={{ marginBottom: 12 }}>
          <label>Rename track</label>
          <input
            value={t.name}
            onChange={(e) => updateTrack(t.id, { name: e.target.value })}
            placeholder="Track name"
            maxLength={40}
          />
        </div>
        <p className="field-hint" style={{ fontSize: 12, marginBottom: 12 }}>
          {t.kind} · {count} layer{count === 1 ? '' : 's'}
        </p>
        <button className="btn btn-outline btn-block" style={{ marginBottom: 10 }} onClick={() => { duplicateTrack(t.id); setOptionsTrackId(null) }}>
          <Copy size={15} /> Duplicate track
        </button>
        <button
          className="btn btn-outline btn-block"
          style={{ marginBottom: 10, borderColor: count > 0 && layers.some((l) => (l.trackId || tracks[0]?.id) === t.id && l.reversed) ? 'var(--amber)' : undefined }}
          disabled={count === 0}
          onClick={async () => { await toggleReverseTrack(t.id); setOptionsTrackId(null) }}
        >
          <Repeat size={15} /> Reverse {count} layer{count === 1 ? '' : 's'}
        </button>
        <button
          className="btn btn-outline btn-block"
          style={{ marginBottom: 10 }}
          disabled={count === 0}
          onClick={() => { clearTrackLayers(t.id); setOptionsTrackId(null) }}
        >
          <Trash2 size={15} /> Clear {count} layer{count === 1 ? '' : 's'} (keep track)
        </button>
        <button
          className="btn btn-block"
          style={{ background: 'rgba(255,77,77,0.15)', color: 'var(--venue-red)', border: '1px solid var(--venue-red)' }}
          disabled={tracks.length <= 1}
          onClick={() => { removeTrack(t.id); setOptionsTrackId(null) }}
        >
          <Trash2 size={15} /> Delete track{count > 0 ? ` + ${count} layers` : ''}
        </button>
        {tracks.length <= 1 && (
          <p className="field-hint" style={{ fontSize: 11, marginTop: 8 }}>The last track cannot be deleted.</p>
        )}
      </Sheet>
    )
  }

  // Blob / URL actually heard for a layer (reversed render when flipped)
  function playBlob(l) {
    return l.reversed && l.revBlob ? l.revBlob : l.blob
  }

  function makeReversedBuffer(buf) {
    const AC = window.AudioContext || window.webkitAudioContext
    let out = null
    try {
      out = new AudioBuffer({ numberOfChannels: buf.numberOfChannels, length: buf.length, sampleRate: buf.sampleRate })
    } catch {
      const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext
      out = new Offline(buf.numberOfChannels, buf.length, buf.sampleRate).createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate)
    }
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const src = buf.getChannelData(c)
      const dst = out.getChannelData(c)
      for (let i = 0; i < src.length; i++) dst[i] = src[src.length - 1 - i]
    }
    return out
  }

  async function toggleReverse(id, silent = false) {
    const l = layers.find((x) => x.id === id)
    if (!l) return
    if (l.reversed) {
      if (l.revUrl) { try { URL.revokeObjectURL(l.revUrl) } catch { /* noop */ } }
      delete revBufs.current[id]
      updateLayer(id, { reversed: false, revBlob: null, revUrl: null, revPeaks: null })
      return
    }
    try {
      setEditBusy(true)
      const buf = buffers[id] || await decodeAudioData(await l.blob.arrayBuffer())
      if (!buffers[id]) setBuffers((prev) => ({ ...prev, [id]: buf }))
      const rev = makeReversedBuffer(buf)
      revBufs.current[id] = rev
      const blob = bufferToWavBlob(rev)
      updateLayer(id, {
        reversed: true,
        revBlob: blob,
        revUrl: URL.createObjectURL(blob),
        revPeaks: computePeaks(rev, 120)
      })
      if (!silent) showToast(`"${l.name}" plays backwards now`)
    } catch (e) {
      console.error('reverse failed', e)
      setError('Could not reverse that layer on this device.')
    } finally {
      setEditBusy(false)
    }
  }

  // Reverse every layer on a track at once (from track options)
  async function toggleReverseTrack(trackId) {
    const tls = layers.filter((l) => (l.trackId || tracks[0]?.id) === trackId)
    if (tls.length === 0) return
    const target = tls.some((l) => !l.reversed) // if any forward, reverse all; else un-reverse all
    for (const l of tls) {
      const isRev = !!l.reversed
      if ((target && !isRev) || (!target && isRev)) {
        await toggleReverse(l.id, true)
      }
    }
    const t = tracks.find((x) => x.id === trackId)
    showToast(target ? `Reversed ${tls.length} layer${tls.length > 1 ? 's' : ''} on "${t?.name || 'track'}"` : `Playing "${t?.name || 'track'}" forward again`)
  }

  // Buffer actually heard for a layer (reversed render when flipped)
  function getPlayBuf(l) {
    if (!l) return null
    if (l.reversed) return revBufs.current[l.id] || buffers[l.id] || null
    return buffers[l.id] || null
  }

  function getPlayPeaks(l) {
    if (!l) return []
    if (l.reversed && l.revPeaks) return l.revPeaks
    return peaks[l.id] || []
  }

  function decodeLayer(layer) {
    layer.blob.arrayBuffer().then((ab) => decodeAudioData(ab)).then((buf) => {
      setBuffers((prev) => ({ ...prev, [layer.id]: buf }))
      setPeaks((prev) => ({ ...prev, [layer.id]: computePeaks(buf, 120) }))
      if (layer.reversed) {
        try {
          const rev = makeReversedBuffer(buf)
          revBufs.current[layer.id] = rev
        } catch (e) { console.error('reverse rebuild failed', e) }
      }
      setLayers((prev) => prev.map((l) => (l.id === layer.id ? { ...l, duration: buf.duration } : l)))
    }).catch((e) => {
      console.error('layer decode failed', e)
      setError('Could not read that audio file.')
    })
  }

  function showToast(msg) {
    const id = Date.now()
    setToast({ id, msg })
    setTimeout(() => setToast((cur) => (cur?.id === id ? null : cur)), 2600)
  }

  // --- Undo / redo -----------------------------------------------------------
  // Snapshots hold tracks + layer metadata only; audio blobs/buffers are
  // shared by reference and cached by layer id, so undo is cheap.
  const history = useRef({ stack: [], index: -1, lastPush: 0, lastKind: '' })
  const [, setHistTick] = useState(0)

  function snapState() {
    return {
      tracks: tracks.map((t) => ({ ...t })),
      layers: layers.map((l) => ({ ...l }))
    }
  }

  function pushHistory(kind = 'edit') {
    const h = history.current
    const now = Date.now()
    // Coalesce rapid tweaks (sliders, typing) into one step
    if (kind === 'tweak' && h.lastKind === 'tweak' && now - h.lastPush < 2000) return
    h.stack = h.stack.slice(0, h.index + 1)
    h.stack.push(snapState())
    if (h.stack.length > 50) h.stack.shift()
    h.index = h.stack.length - 1
    h.lastPush = now
    h.lastKind = kind
    setHistTick((t) => t + 1)
  }

  function applySnapshot(s) {
    // Fresh object URLs — blobs survive in history by reference, but their
    // old URLs may have been revoked by delete/clear.
    const revived = s.layers.map((l) => {
      try { URL.revokeObjectURL(l.url) } catch { /* noop */ }
      return { ...l, url: l.blob ? URL.createObjectURL(l.blob) : l.url }
    })
    setTracks(s.tracks.map((t) => ({ ...t })))
    setLayers(revived)
    // Re-decode anything missing from cache (undo after cache clear, etc.)
    revived.forEach((l) => {
      if (!buffers[l.id] && l.blob) decodeLayer(l)
    })
    if (selectedLayer && !s.layers.some((l) => l.id === selectedLayer)) setSelectedLayer(null)
    if (selectedTrack && !s.tracks.some((t) => t.id === selectedTrack)) setSelectedTrack(null)
    if (layerPageId && !s.layers.some((l) => l.id === layerPageId)) setLayerPageId(null)
    invalidateMix()
    setPosted(false)
    setHistTick((t) => t + 1)
  }

  function undoJam() {
    const h = history.current
    if (h.index <= 0 || recording) return
    stopAllLayerAudio()
    h.index -= 1
    applySnapshot(h.stack[h.index])
  }

  function redoJam() {
    const h = history.current
    if (h.index >= h.stack.length - 1 || recording) return
    stopAllLayerAudio()
    h.index += 1
    applySnapshot(h.stack[h.index])
  }

  const canUndo = history.current.index > 0
  const canRedo = history.current.index < history.current.stack.length - 1

  useEffect(() => {
    // Seed with the opening state
    if (history.current.stack.length === 0) {
      history.current.stack.push(snapState())
      history.current.index = 0
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Ctrl/Cmd+Z = undo, Ctrl/Cmd+Shift+Z or Ctrl+Y = redo (not while typing)
  useEffect(() => {
    function onKey(e) {
      const tag = e.target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      const mod = e.ctrlKey || e.metaKey
      if (!mod) return
      const k = e.key.toLowerCase()
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault()
        undoJam()
      } else if ((k === 'z' && e.shiftKey) || k === 'y') {
        e.preventDefault()
        redoJam()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recording, layers, tracks])

  // Only revoke an object URL when no remaining layer still uses it
  // (split halves and duplicates share one URL).
  function releaseUrl(url, removedIds) {
    if (!url) return
    const ids = removedIds instanceof Set ? removedIds : new Set(removedIds)
    if (layers.some((x) => !ids.has(x.id) && x.url === url)) return
    try { URL.revokeObjectURL(url) } catch { /* noop */ }
  }

  // SHA-256 of the raw bytes — identical audio, identical hash.
  // Null when SubtleCrypto is unavailable (non-secure context).
  async function hashBlob(blob) {
    try {
      if (!crypto?.subtle) return null
      const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
      return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('')
    } catch {
      return null
    }
  }

  function addLayer(blob, mime, kind, name, trackId = null, opts = {}) {
    if (layers.length >= MAX_LAYERS) {
      setError('Track limit reached (32 layers). Export or post first.')
      return null
    }
    const layer = makeLayer(blob, mime, kind, name, opts)
    layer.trackId = trackId || selectedTrack || tracks[0]?.id || null
    pushHistory()
    setLayers((prev) => [...prev, layer])
    setSelectedLayer(layer.id)
    decodeLayer(layer)
    setPosted(false)
    invalidateMix()
    if (!takeTitle) setTakeTitle(`${projectName} ${new Date().toLocaleDateString()}`)
    showToast(`${layer.name} added · ${layers.length + 1}/${MAX_LAYERS}`)
    return layer
  }

  // Adds a layer, but if the EXACT same audio already exists as a layer,
  // it selects that layer instead of duplicating it.
  async function addLayerUnique(blob, mime, kind, name, trackId = null, opts = {}) {
    const hash = await hashBlob(blob)
    if (hash) {
      const dup = layers.find((l) => l.hash === hash)
      if (dup) {
        setSelectedLayer(dup.id)
        showToast(`Same audio already exists as "${dup.name}" — selected it`)
        return dup
      }
    }
    const layer = addLayer(blob, mime, kind, name, trackId, opts)
    if (layer && hash) {
      layer.hash = hash
      setLayers((prev) => prev.map((l) => (l.id === layer.id ? { ...l, hash } : l)))
    }
    return layer
  }

  function normalizeRendered(out) {
    let peak = 0
    for (let c = 0; c < out.numberOfChannels; c++) {
      const d = out.getChannelData(c)
      for (let i = 0; i < d.length; i++) {
        const a = Math.abs(d[i])
        if (a > peak) peak = a
      }
    }
    if (peak > 0.001) {
      const mul = 0.89 / peak
      for (let c = 0; c < out.numberOfChannels; c++) {
        const d = out.getChannelData(c)
        for (let i = 0; i < d.length; i++) d[i] = Math.max(-1, Math.min(1, d[i] * mul))
      }
    }
    return out
  }

  // Final mixdown — the ONLY place layers combine into one file.
  async function renderMixdown() {
    const aud = audibleLayers()
    if (aud.length === 0) throw new Error('No audible layers')
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext
    if (!Offline) throw new Error('no-offline')
    const sr = 44100
    const bufs = {}
    await Promise.all(aud.map(async (l) => {
      const cached = getPlayBuf(l)
      if (cached) {
        bufs[l.id] = cached
        return
      }
      const blob = l.reversed && l.revBlob ? l.revBlob : l.blob
      const buf = await decodeAudioData(await blob.arrayBuffer())
      if (l.reversed) revBufs.current[l.id] = buf
      else setBuffers((prev) => ({ ...prev, [l.id]: buf }))
      bufs[l.id] = buf
    }))
    let dur = 0
    aud.forEach((l) => {
      const b = bufs[l.id]
      dur = Math.max(dur, l.offset + (l.trimEnd - l.trimStart) * b.duration)
    })
    dur += 0.5
    const ctx = new Offline(2, Math.ceil(dur * sr), sr)
    aud.forEach((l) => {
      const b = bufs[l.id]
      const src = ctx.createBufferSource()
      src.buffer = b
      const g = ctx.createGain()
      const tr = tracks.find((t) => t.id === l.trackId)
      g.gain.value = l.gain * (tr?.gain ?? 1)
      src.connect(g)
      if (typeof ctx.createStereoPanner === 'function' && l.pan) {
        const p = ctx.createStereoPanner()
        p.pan.value = Math.max(-1, Math.min(1, l.pan))
        g.connect(p)
        p.connect(ctx.destination)
      } else {
        g.connect(ctx.destination)
      }
      try {
        src.start(Math.max(0, l.offset), l.trimStart * b.duration, Math.max(0.05, (l.trimEnd - l.trimStart) * b.duration))
      } catch (e) { console.error('mix clip failed', e) }
    })
    const out = normalizeRendered(await ctx.startRendering())
    return { blob: bufferToWavBlob(out), duration: out.duration }
  }

  async function renderMixPreview() {
    if (mixUrl) return mixUrl
    setMixRendering(true)
    try {
      const { blob, duration } = await renderMixdown()
      const url = URL.createObjectURL(blob)
      setMixUrl(url)
      setMixInfo({ duration, sizeKb: Math.round(blob.size / 1024) })
      return url
    } finally {
      setMixRendering(false)
    }
  }

  function invalidateMix() {
    if (mixUrl) URL.revokeObjectURL(mixUrl)
    mixAudio.current?.pause()
    setMixUrl(null)
    setMixPlaying(false)
    setMixInfo(null)
  }

  // --- Recording ---------------------------------------------------------------
  async function runCountIn() {
    if (!countIn) return
    for (let i = 4; i >= 1; i--) {
      setCountdown(i)
      playClick(i === 4)
      await sleep(60000 / bpmRef.current)
    }
    setCountdown(0)
  }

  // Record adds a new layer to the armed track. Vocal tracks record the mic;
  // instrument tracks capture what you play on the keys / pads.
  async function handleRecord() {
    if (countdown > 0) return
    setError('')
    setPosted(false)
    if (recording) {
      if (recKind === 'vocal') {
        await stopVocalLayer()
        return
      }
      const res = await stopStudioRecording()
      setRecording(false)
      setRecKind(null)
      stopAllLayerAudio()
      if (res.success) {
        const tid = recTrackId.current || track?.id
        const recTrack = tracks.find((t) => t.id === tid) || track
        const n = layers.filter((l) => l.trackId === tid).length + 1
        await addLayerUnique(res.blob, res.mimeType, 'instrument', `${recTrack?.name || 'Layer'} take ${n}`, tid, { voice: recTrack?.voice || playableTrack?.voice || 'Piano' })
        if (recTrack) updateTrack(recTrack.id, { recorded: true })
        recTrackId.current = null
      } else {
        setError(res.error || 'Recording failed.')
      }
      return
    }
    if (track?.kind === 'vocal') {
      await handleVocalLayer(track.id)
      return
    }
    await startInstrumentRecording(track?.id)
  }

  // Start an instrument recording pinned to a specific track.
  // Opens the keys overlay so the instrument is visible while recording.
  async function startInstrumentRecording(trackId) {
    if (recording || layers.length >= MAX_LAYERS) {
      if (layers.length >= MAX_LAYERS) setError('Track limit reached (32 layers). Export or post first.')
      return
    }
    setError('')
    setPosted(false)
    if (trackId) setSelectedTrack(trackId)
    setOverlay('keys')
    await runCountIn()
    if (layers.length > 0) await startPlayback(0, { silent: true, noLoop: true })
    const res = startStudioRecording()
    if (res.success) {
      recTrackId.current = trackId || selectedTrack || tracks[0]?.id || null
      setRecording(true)
      setRecKind('instrument')
      setRecSeconds(0)
    } else {
      stopAllLayerAudio()
      setError(res.error || 'Recording failed.')
    }
  }

  // Vocal layer: the mic is recorded ALONE as its own layer (no merging)
  async function handleVocalLayer(trackId = null) {
    if (layers.length >= MAX_LAYERS) {
      setError('Track limit reached (32 layers). Export or post first.')
      return
    }
    setError('')
    setPosted(false)
    setVocalTrackId(trackId)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      micStream.current = stream
      await runCountIn()
      if (layers.length > 0) await startPlayback(0, { silent: true, noLoop: true })
      micChunks.current = []
      const mime = window.MediaRecorder?.isTypeSupported('audio/webm') ? 'audio/webm' : ''
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream)
      rec.ondataavailable = (e) => { if (e.data?.size) micChunks.current.push(e.data) }
      micRec.current = rec
      rec.start()
      setRecording(true)
      setRecKind('vocal')
      setRecSeconds(0)
    } catch (e) {
      console.error(e)
      micStream.current?.getTracks().forEach((t) => t.stop())
      stopAllLayerAudio()
      setCountdown(0)
      setVocalTrackId(null)
      setError(e?.name === 'NotAllowedError' ? 'Microphone blocked. Allow mic access, then try again.' : 'Could not start vocal layer.')
    }
  }

  async function stopVocalLayer() {
    const rec = micRec.current
    micRec.current = null
    stopAllLayerAudio()
    setRecording(false)
    setRecKind(null)
    const blob = await new Promise((resolve) => {
      if (!rec) return resolve(null)
      rec.onstop = () => resolve(new Blob(micChunks.current, { type: rec.mimeType || 'audio/webm' }))
      try { rec.stop() } catch { resolve(null) }
    })
    micStream.current?.getTracks().forEach((t) => t.stop())
    if (!blob) {
      setVocalTrackId(null)
      setError('Vocal recording failed.')
      return
    }
    const targetId = vocalTrackId || selectedTrack || tracks[0]?.id
    const layer = await addLayerUnique(blob, blob.type, 'vocal', `Vocal ${layers.filter((l) => l.kind === 'vocal').length + 1}`, targetId)
    if (layer && targetId) updateTrack(targetId, { recorded: true })
    setVocalTrackId(null)
  }

  async function handleImportFile(file) {
    if (!file) return
    if (file.size > 15 * 1024 * 1024) {
      setError('File is too large (max 15MB)')
      return
    }
    setError('')
    setPosted(false)
    await addLayerUnique(file, file.type || 'audio/mpeg', 'import', file.name.split('.').slice(0, -1).join('.') || file.name)
  }

  // Solo-preview one layer
  function toggleLayerSoloPlay(id) {
    if (playingLayerId === id) {
      stopAllLayerAudio()
      return
    }
    stopAllLayerAudio()
    mixAudio.current?.pause()
    setMixPlaying(false)
    const l = layers.find((x) => x.id === id)
    if (!l) return
    const a = new Audio(l.reversed && l.revUrl ? l.revUrl : l.url)
    a.play().catch(() => {})
    layerAudio.current[id] = a
    setPlayingLayerId(id)
    a.onended = () => setPlayingLayerId((cur) => (cur === id ? null : cur))
  }

  function duplicateLayer(id) {
    const l = layers.find((x) => x.id === id)
    if (!l) return null
    if (layers.length >= MAX_LAYERS) {
      setError('Track limit reached (32 layers). Export or post first.')
      return null
    }
    const dur = buffers[l.id]?.duration || l.duration || 4
    const clipLen = Math.max(0.2, (l.trimEnd - l.trimStart) * dur)
    const copy = {
      ...l,
      id: `l-${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
      name: `${l.name} copy`,
      offset: l.offset + clipLen
    }
    pushHistory()
    setLayers((prev) => {
      const i = prev.findIndex((x) => x.id === id)
      const next = [...prev]
      next.splice(i + 1, 0, copy)
      return next
    })
    if (buffers[l.id]) setBuffers((prev) => ({ ...prev, [copy.id]: buffers[l.id] }))
    if (peaks[l.id]) setPeaks((prev) => ({ ...prev, [copy.id]: peaks[l.id] }))
    if (revBufs.current[l.id]) revBufs.current[copy.id] = revBufs.current[l.id]
    setSelectedLayer(copy.id)
    invalidateMix()
    setPosted(false)
    showToast(`${copy.name} added`)
    return copy
  }

  function deleteLayer(id) {
    const l = layers.find((x) => x.id === id)
    if (l) releaseUrl(l.url, [id])
    if (l?.revUrl && !layers.some((x) => x.id !== id && x.revUrl === l.revUrl)) {
      try { URL.revokeObjectURL(l.revUrl) } catch { /* noop */ }
    }
    // Keep revBufs cached so Undo restores reversed audio instantly
    try { layerAudio.current[id]?.pause() } catch { /* noop */ }
    delete layerAudio.current[id]
    // Keep decoded buffers/peaks cached so Undo restores audio instantly
    pushHistory()
    setLayers((prev) => prev.filter((x) => x.id !== id))
    if (selectedLayer === id) setSelectedLayer(null)
    invalidateMix()
    setPosted(false)
  }

  function updateLayer(id, patch) {
    if (Object.keys(patch).some((k) => k !== 'name')) pushHistory('tweak')
    setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)))
    if (Object.keys(patch).some((k) => k !== 'name')) invalidateMix()
  }

  // Cut a layer in two at seconds-from-layer-start
  function splitLayer(id, atSec) {
    const l = layers.find((x) => x.id === id)
    if (!l || !l.duration) return
    if (layers.length >= MAX_LAYERS) {
      setError('Track limit reached (32 layers). Export or post first.')
      return
    }
    pushHistory()
    const rel = Math.max(0.1, Math.min(l.duration - 0.1, atSec))
    if (rel <= 0.1 || rel >= l.duration - 0.1) return
    const mid = l.trimStart + (rel / l.duration) * (l.trimEnd - l.trimStart)
    const left = { ...l, id: `${l.id}-a`, name: `${l.name} A`, trimEnd: mid }
    const right = { ...l, id: `${l.id}-b`, name: `${l.name} B`, trimStart: mid, offset: l.offset + rel }
    setLayers((prev) => {
      const i = prev.findIndex((x) => x.id === id)
      const next = [...prev]
      next.splice(i, 1, left, right)
      return next
    })
    const buf = buffers[id]
    const pk = peaks[id]
    if (buf) setBuffers((prev) => ({ ...prev, [left.id]: buf, [right.id]: buf }))
    if (pk) setPeaks((prev) => ({ ...prev, [left.id]: pk, [right.id]: pk }))
    if (revBufs.current[id]) { revBufs.current[left.id] = revBufs.current[id]; revBufs.current[right.id] = revBufs.current[id] }
    setSelectedLayer(right.id)
    invalidateMix()
    setPosted(false)
  }

  function clearLayers() {
    if (layers.length === 0) return
    if (!window.confirm('Remove all layers? Export first if you want to keep the mix.')) return
    pushHistory()
    stopAllLayerAudio()
    new Set(layers.map((l) => l.url)).forEach((u) => { try { URL.revokeObjectURL(u) } catch { /* noop */ } })
    new Set(layers.map((l) => l.revUrl).filter(Boolean)).forEach((u) => { try { URL.revokeObjectURL(u) } catch { /* noop */ } })
    // Keep all decoded caches so Undo restores audio instantly
    setLayers([])
    // Keep decoded buffers/peaks cached so Undo restores audio instantly
    setSelectedLayer(null)
    engine.current.pos = 0
    invalidateMix()
    setPosted(false)
  }

  // Pre-render the mix when the popup opens so Play is instant
  useEffect(() => {
    if (showTakeModal && layers.length > 0 && !mixUrl && !mixRendering) {
      renderMixPreview().catch((e) => console.error('mix pre-render failed', e))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showTakeModal])

  async function toggleMixPreview() {
    if (mixPlaying) {
      mixAudio.current?.pause()
      setMixPlaying(false)
      return
    }
    if (audibleLayers().length === 0) {
      setError('No audible layers — unmute something first.')
      return
    }
    try {
      stopAllLayerAudio()
      setMixRendering(true)
      const url = await renderMixPreview()
      if (!mixAudio.current) mixAudio.current = new Audio()
      mixAudio.current.src = url
      await mixAudio.current.play()
      setMixPlaying(true)
      mixAudio.current.onended = () => setMixPlaying(false)
    } catch (e) {
      console.error(e)
      setError('Mix preview failed: ' + (e.message || 'no audible layers'))
    } finally {
      setMixRendering(false)
    }
  }

  // --- Cloud projects: save / load / delete (Supabase) -------------------------
  function extOf(blob, fallback = 'webm') {
    const t = blob?.type || ''
    if (t.includes('wav')) return 'wav'
    if (t.includes('ogg')) return 'ogg'
    if (t.includes('mpeg') || t.includes('mp3')) return 'mp3'
    if (t.includes('webm')) return 'webm'
    if (t.includes('mp4') || t.includes('m4a')) return 'm4a'
    return fallback
  }

  async function fetchProjects() {
    if (!session?.user?.id) return
    setProjectsLoading(true)
    const { data, error } = await supabase
      .from('projects')
      .select('id, name, bpm, updated_at')
      .eq('owner_id', session.user.id)
      .order('updated_at', { ascending: false })
    setProjectsLoading(false)
    if (error) {
      console.error('Fetch projects error', error)
      setError('Could not load saved projects. Run the latest schema.sql first.')
      return
    }
    setProjects(data || [])
  }

  useEffect(() => {
    if (session?.user?.id) fetchProjects()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user?.id])

  async function saveProject() {
    if (!session?.user?.id) return
    try {
      setSavingProject(true)
      setError('')
      const uid = session.user.id
      let projectId = currentProjectId
      if (projectId) {
        const { error } = await supabase
          .from('projects')
          .update({ name: projectName.trim() || 'Untitled project', bpm, updated_at: new Date().toISOString() })
          .eq('id', projectId)
        if (error) throw error
        // Replace tracks (clips cascade away)
        const { error: delErr } = await supabase.from('project_tracks').delete().eq('project_id', projectId)
        if (delErr) throw delErr
      } else {
        const { data, error } = await supabase
          .from('projects')
          .insert({ owner_id: uid, name: projectName.trim() || 'Untitled project', bpm })
          .select('id')
          .single()
        if (error) throw error
        projectId = data.id
        setCurrentProjectId(projectId)
      }

      // Upload every layer's heard audio as a stem
      for (const l of layers) {
        const blob = l.reversed && l.revBlob ? l.revBlob : l.blob
        if (!blob) continue
        const path = `${uid}/${projectId}/${l.id}.${extOf(blob, 'webm')}`
        const { error: upErr } = await supabase.storage.from('stems').upload(path, blob, { upsert: true, contentType: blob.type || 'audio/webm' })
        if (upErr) throw upErr
        l._stemPath = path
      }

      // Insert tracks + clips
      for (let ti = 0; ti < tracks.length; ti++) {
        const t = tracks[ti]
        const { data: trow, error: tErr } = await supabase
          .from('project_tracks')
          .insert({
            project_id: projectId, name: t.name, kind: t.kind || 'keys',
            voice: t.voice || null, volume: t.volume ?? 0.8,
            muted: !!t.muted, solo: !!t.solo,
            fx: { eq: [0, 0, 0, 0, 0], verb: 0, echo: 0 },
            position: ti
          })
          .select('id')
          .single()
        if (tErr) throw tErr
        const tls = layers.filter((l) => (l.trackId || tracks[0]?.id) === t.id)
        for (const l of tls) {
          if (!l._stemPath) continue
          const dur = buffers[l.id]?.duration || l.duration || 0
          const { error: cErr } = await supabase.from('project_clips').insert({
            track_id: trow.id,
            name: l.name,
            storage_path: l._stemPath,
            start_sec: l.offset || 0,
            offset_sec: (l.trimStart || 0) * dur,
            duration_sec: Math.max(0.2, ((l.trimEnd ?? 1) - (l.trimStart || 0)) * dur),
            gain: l.gain ?? 1,
            loop_clip: false,
            midi: null
          })
          if (cErr) throw cErr
        }
      }
      layers.forEach((l) => delete l._stemPath)
      showToast(`Saved "${projectName.trim() || 'Untitled project'}" to the cloud`)
      fetchProjects()
    } catch (e) {
      console.error('Save project error', e)
      setError(e.message?.includes('schema cache') || e.message?.includes('does not exist')
        ? 'Project tables missing — run the latest supabase/schema.sql first.'
        : (e.message || 'Save failed. Check your connection.'))
    } finally {
      setSavingProject(false)
    }
  }

  async function loadProject(p) {
    try {
      setError('')
      stopAllLayerAudio()
      const { data: trows, error: tErr } = await supabase
        .from('project_tracks')
        .select('id, name, kind, voice, volume, muted, solo, position')
        .eq('project_id', p.id)
        .order('position', { ascending: true })
      if (tErr) throw tErr
      const { data: crows, error: cErr } = await supabase
        .from('project_clips')
        .select('id, track_id, name, storage_path, start_sec, offset_sec, duration_sec, gain')
        .in('track_id', (trows || []).map((t) => t.id))
        .order('start_sec', { ascending: true })
      if (cErr) throw cErr

      const newTracks = (trows || []).map((t, i) => ({
        id: `t-${Date.now()}-${i}`,
        name: t.name, kind: t.kind || 'keys', voice: t.voice || 'Piano',
        octave: 0, gain: t.volume ?? 1, muted: !!t.muted, solo: !!t.solo, recorded: true
      }))
      const byOldTrack = {}
      ;(trows || []).forEach((t, i) => { byOldTrack[t.id] = newTracks[i] })
      const newLayers = []
      for (const c of crows || []) {
        const host = byOldTrack[c.track_id]
        if (!host || !c.storage_path) continue
        const { data: blob, error: dlErr } = await supabase.storage.from('stems').download(c.storage_path)
        if (dlErr || !blob) { console.error('Stem download failed', c.storage_path, dlErr); continue }
        const url = URL.createObjectURL(blob)
        newLayers.push({
          id: `l-${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
          name: c.name, kind: 'import', voice: null,
          blob, mime: blob.type || 'audio/mpeg', url,
          duration: 0, offset: c.start_sec || 0,
          trimStart: 0, trimEnd: 1, gain: c.gain ?? 1, pan: 0,
          color: null, reversed: false, revBlob: null, revUrl: null, revPeaks: null,
          muted: false, solo: false, trackId: host.id,
          _co: c.offset_sec || 0, _cl: c.duration_sec || 0
        })
      }
      // Re-apply trims now that audio will decode
      setTracks(newTracks.length ? newTracks : tracks)
      setLayers([])
      setBuffers({})
      setPeaks({})
      setSelectedLayer(null)
      setLayerPageId(null)
      setProjectName(p.name || 'Untitled project')
      setCurrentProjectId(p.id)
      localStorage.setItem('jamlab_name', p.name || 'Untitled project')
      invalidateMix()
      setPosted(false)
      // Stage layers then decode with trims
      const staged = newLayers.map((l) => ({ ...l }))
      setLayers(staged)
      staged.forEach((l) => {
        l.blob.arrayBuffer().then((ab) => decodeAudioData(ab)).then((buf) => {
          const total = buf.duration || 1
          const ts = Math.max(0, Math.min(0.99, (l._co || 0) / total))
          const te = Math.max(ts + 0.01, Math.min(1, ((l._co || 0) + (l._cl || total)) / total))
          setBuffers((prev) => ({ ...prev, [l.id]: buf }))
          setPeaks((prev) => ({ ...prev, [l.id]: computePeaks(buf, 120) }))
          setLayers((prev) => prev.map((x) => {
            if (x.id !== l.id) return x
            const { _co, _cl, ...rest } = x
            return { ...rest, duration: buf.duration, trimStart: ts, trimEnd: te }
          }))
        }).catch((e) => console.error('Stem decode failed', e))
      })
      setBpm(p.bpm || 100)
      showToast(`Loaded "${p.name}"`)
      setShowDrawer(false)
    } catch (e) {
      console.error('Load project error', e)
      setError(e.message || 'Load failed. Check your connection.')
    }
  }

  async function deleteProject(p) {
    if (!window.confirm(`Delete saved project "${p.name}"? This removes its cloud stems too.`)) return
    try {
      const { data: files } = await supabase.storage.from('stems').list(`${session.user.id}/${p.id}`)
      if (files?.length) {
        await supabase.storage.from('stems').remove(files.map((f) => `${session.user.id}/${p.id}/${f.name}`))
      }
      const { error } = await supabase.from('projects').delete().eq('id', p.id)
      if (error) throw error
      if (currentProjectId === p.id) setCurrentProjectId(null)
      fetchProjects()
      showToast('Project deleted')
    } catch (e) {
      console.error('Delete project error', e)
      setError(e.message || 'Delete failed.')
    }
  }

  async function handleExportMix() {    if (audibleLayers().length === 0) {
      setError('Nothing to export — record or import a layer first.')
      return
    }
    try {
      setMixRendering(true)
      setError('')
      const { blob } = await renderMixdown()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${(takeTitle.trim() || projectName).replace(/[^\w\- ]+/g, '') || 'jam'}.wav`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 5000)
    } catch (e) {
      console.error(e)
      setError('Export failed on this device.')
    } finally {
      setMixRendering(false)
    }
  }

  function closeTakeModal() {
    mixAudio.current?.pause()
    setMixPlaying(false)
    stopAllLayerAudio()
    setShowTakeModal(false)
  }

  async function handlePostTake() {
    if (!takeTitle.trim()) {
      setError('Add a title first.')
      return
    }
    if (audibleLayers().length === 0) {
      setError('Nothing to post — record or import a layer first.')
      return
    }
    if (!session?.user?.id) {
      setError('Sign in to post to the feed.')
      return
    }
    try {
      setPosting(true)
      setError('')
      const { blob } = await renderMixdown()
      const path = `${session.user.id}/jam_${Date.now()}.wav`
      const { error: uploadError } = await supabase.storage.from('samples').upload(path, blob)
      if (uploadError) throw uploadError
      const { data } = supabase.storage.from('samples').getPublicUrl(path)
      const res = await createPost({
        name: takeTitle.trim(),
        caption: `Made in Jam Lab (${layers.length} layer${layers.length > 1 ? 's' : ''})`,
        content: null,
        category: 'Instrument',
        url: data.publicUrl,
        type: 'audio/wav',
        post_format: 'audio'
      })
      if (!res.success) throw new Error(res.error)
      setPosted(true)
    } catch (err) {
      console.error('Post take failed', err)
      setError('Post failed. Check your connection.')
    } finally {
      setPosting(false)
    }
  }

  // --- Arranger adapters: JamLab tracks <-> Timeline tracks, layers <-> clips ---
  const tlTracks = tracks.map((t) => ({
    id: t.id, name: t.name, color: TRACK_KIND_COLORS[t.kind] || '#F2A93B',
    volume: t.gain ?? 1, muted: !!t.muted, solo: !!t.solo
  }))
  const tlClips = layers
    .filter((l) => tracks.some((t) => t.id === (l.trackId || tracks[0]?.id)))
    .map((l) => {
      const trackId = l.trackId || tracks[0]?.id
      const dur = buffers[l.id]?.duration || l.duration || 4
      return {
        id: `${l.id}-clip`, layerId: l.id, trackId, name: l.name,
        start: l.offset, duration: Math.max(0.2, (l.trimEnd - l.trimStart) * dur),
        offset: l.trimStart * dur, gain: 1, loop: false,
        color: l.color ? l.color + 'B3' : 'rgba(225, 29, 56, 0.5)'
      }
    })
  const tlBuffers = {}
  const tlPeaks = {}
  layers.forEach((l) => {
    const pb = getPlayBuf(l)
    if (pb) tlBuffers[`${l.id}-clip`] = pb
    tlPeaks[`${l.id}-clip`] = getPlayPeaks(l)
  })

  function handleTimelineTracks(nextTracks) {
    setTracks((prev) => prev.map((t) => {
      const nt = nextTracks.find((x) => x.id === t.id)
      if (!nt) return t
      return { ...t, muted: nt.muted, solo: nt.solo, gain: nt.volume }
    }))
    invalidateMix()
    setPosted(false)
  }

  function handleTimelineClips(nextClips) {
    const durs = {}
    layers.forEach((l) => { durs[l.id] = buffers[l.id]?.duration || l.duration || 4 })
    const seen = new Set()
    const next = []
    const extraBufs = {}
    const extraPeaks = {}
    const byLayer = {}
    nextClips.forEach((c) => {
      if (!c.layerId) return
      if (!byLayer[c.layerId]) byLayer[c.layerId] = []
      byLayer[c.layerId].push(c)
    })
    layers.forEach((l) => {
      const cs = byLayer[l.id] || []
      const dur = durs[l.id] || 4
      cs.forEach((c, i) => {
        const trackId = tracks.some((t) => t.id === c.trackId) ? c.trackId : l.trackId
        const trimStart = Math.max(0, Math.min(0.99, c.offset / dur))
        const trimEnd = Math.max(trimStart + 0.01, Math.min(1, (c.offset + c.duration) / dur))
        if (i === 0 && !seen.has(l.id)) {
          seen.add(l.id)
          next.push({ ...l, trackId, offset: Math.max(0, c.start), trimStart, trimEnd, name: c.name || l.name })
        } else {
          const nl = {
            ...l,
            id: `${l.id}-copy-${Date.now()}-${i}`,
            name: `${c.name || l.name}`,
            trackId,
            offset: Math.max(0, c.start),
            trimStart, trimEnd
          }
          next.push(nl)
          if (buffers[l.id]) extraBufs[nl.id] = buffers[l.id]
          if (peaks[l.id]) extraPeaks[nl.id] = peaks[l.id]
        }
      })
    })
    // Layers whose clips were deleted on the lane: free their audio
    layers.forEach((l) => {
      if (!next.some((n) => n.id === l.id) && !next.some((n) => n.url === l.url)) {
        try { URL.revokeObjectURL(l.url) } catch { /* noop */ }
      }
    })
    if (Object.keys(extraBufs).length) {
      setBuffers((prev) => ({ ...prev, ...extraBufs }))
      setPeaks((prev) => ({ ...prev, ...extraPeaks }))
    }
    setLayers(next)
    invalidateMix()
    setPosted(false)
  }

  function handleArrangerDrop(e) {
    e.preventDefault()
    const files = Array.from(e.dataTransfer?.files || []).filter((f) => f.type.startsWith('audio/'))
    files.slice(0, Math.max(0, MAX_LAYERS - layers.length)).forEach((f) => handleImportFile(f))
  }

  // --- Editor ------------------------------------------------------------------
  function setEd(patch) {
    setEdEdits((prev) => ({ ...prev, ...patch }))
  }

  function setEdAuto(patch) {
    setEdEdits((prev) => ({ ...prev, autopitch: { ...prev.autopitch, ...patch } }))
  }

  // One-tap denoise for a layer (used by the layer options sheet).
  // Renders the ORIGINAL audio with only noise removal applied.
  async function applyDenoiseToLayer(id) {
    const l = layers.find((x) => x.id === id)
    if (!l) return
    pushHistory()
    try {
      setEditBusy(true)
      setError('')
      const buf = buffers[id] || await decodeAudioData(await l.blob.arrayBuffer())
      if (!buffers[id]) setBuffers((prev) => ({ ...prev, [id]: buf }))
      const out = await renderEdits(buf, {
        trimStart: 0, trimEnd: 1, gain: 1, fadeIn: 0, fadeOut: 0,
        normalize: false, speed: 1, eqPreset: 'Normal',
        denoise: { enabled: true, strength: 0.6 }
      })
      const blob = bufferToWavBlob(out)
      const url = URL.createObjectURL(blob)
      releaseUrl(l.url, [id])
      if (l.revUrl) { try { URL.revokeObjectURL(l.revUrl) } catch { /* noop */ } }
      delete revBufs.current[id]
      setLayers((prev) => prev.map((x) => (x.id === id ? { ...x, blob, url, mime: 'audio/wav', duration: out.duration, trimStart: 0, trimEnd: 1, reversed: false, revBlob: null, revUrl: null, revPeaks: null } : x)))
      setBuffers((prev) => ({ ...prev, [id]: out }))
      setPeaks((prev) => ({ ...prev, [id]: computePeaks(out, 120) }))
      invalidateMix()
      setPosted(false)
      showToast(`Cleaned "${l.name}"`)
    } catch (e) {
      console.error(e)
      setError('Denoise failed on this device.')
    } finally {
      setEditBusy(false)
    }
  }

  async function handleApplyEdits() {
    if (!editLayer || !editBuffer) return
    pushHistory()
    try {
      setEditBusy(true)
      setError('')
      let buf = editBuffer
      const ap = edEdits.autopitch
      if (ap?.enabled) {
        setTuning(0)
        buf = await correctPitch(buf, ap, (p) => setTuning(p))
        setTuning(null)
      }
      const out = await renderEdits(buf, edEdits)
      const blob = bufferToWavBlob(out)
      const url = URL.createObjectURL(blob)
      releaseUrl(editLayer.url, [editLayer.id])
      if (editLayer.revUrl) { try { URL.revokeObjectURL(editLayer.revUrl) } catch { /* noop */ } }
      delete revBufs.current[editLayer.id]
      setLayers((prev) => prev.map((l) => (l.id === editLayer.id ? { ...l, blob, url, mime: 'audio/wav', duration: out.duration, trimStart: 0, trimEnd: 1, reversed: false, revBlob: null, revUrl: null, revPeaks: null } : l)))
      setBuffers((prev) => ({ ...prev, [editLayer.id]: out }))
      setPeaks((prev) => ({ ...prev, [editLayer.id]: computePeaks(out, 120) }))
      setEdEdits((p) => ({ ...p, trimStart: 0, trimEnd: 1 }))
      invalidateMix()
      setPosted(false)
      showToast(`${editLayer.name} updated`)
    } catch (e) {
      console.error(e)
      setError('Edit failed on this device.')
    } finally {
      setEditBusy(false)
      setTuning(null)
    }
  }

  // Redraw the editor waveform whenever it is visible and data changes
  useEffect(() => {
    if (overlay !== 'console' || consoleTab !== 'edit') return
    drawPeaks(editCanvas.current, editPeaks, edEdits.trimStart, edEdits.trimEnd, true)
  }, [overlay, consoleTab, editPeaks, edEdits.trimStart, edEdits.trimEnd])

  function waveFrac(e) {
    const rect = editCanvas.current.getBoundingClientRect()
    return Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
  }

  // --- Navigation helpers ------------------------------------------------------
  function openTool(def) {
    setShowTools(false)
    setShowDrawer(false)
    if (def.tab) setConsoleTab(def.tab)
    setOverlay(def.overlay)
  }

  function addFromChooser(kind) {
    setShowAddLayer(false)
    if (kind === 'vocal') {
      addTrack('vocal')
      showToast('Vocal track armed — press ● to record')
    } else if (kind === 'keys' || kind === 'bass') {
      addTrack(kind)
      setOverlay('keys')
    } else if (kind === 'drums') {
      setOverlay('drums')
    } else if (kind === 'import') {
      importInput.current?.click()
    }
  }

  const card = {
    background: 'var(--bg-elevated)',
    border: '1px solid var(--line-strong)',
    borderRadius: 20,
    padding: 16,
    marginBottom: 14
  }

  const iconBtn = (active, color = 'var(--paper)') => ({
    width: 38, height: 38, borderRadius: 10, flexShrink: 0, cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    border: '1px solid var(--line-strong)',
    background: active ? 'var(--amber)' : 'transparent',
    color: active ? '#000' : color
  })

  const chooserRow = (icon, tint, title, desc, onClick, disabled = false) => (
    <button
      disabled={disabled}
      onClick={onClick}
      style={{ display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left', padding: 14, borderRadius: 16, background: 'var(--bg-soft)', border: '1px solid var(--line-strong)', color: 'var(--paper)', cursor: 'pointer', opacity: disabled ? 0.45 : 1, width: '100%' }}
    >
      <span style={{ width: 46, height: 46, borderRadius: 14, background: tint, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{icon}</span>
      <span style={{ flex: 1 }}>
        <span style={{ fontWeight: 800, fontSize: 14, display: 'block' }}>{title}</span>
        <span style={{ fontSize: 12, opacity: 0.65 }}>{desc}</span>
      </span>
    </button>
  )

  // --- Panels ------------------------------------------------------------------
  const keysPanel = (
    <div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
        {tracks.map((t) => {
          const active = (track?.id || tracks[0]?.id) === t.id
          return (
            <div
              key={t.id}
              onClick={() => setSelectedTrack(t.id)}
              style={{
                display: 'flex', alignItems: 'center', gap: 8, borderRadius: 12, padding: '8px 10px', cursor: 'pointer',
                border: active ? '2px solid var(--amber)' : '1px solid var(--line)',
                background: active ? 'rgba(242, 169, 59, 0.08)' : 'var(--bg-soft)'
              }}
            >
              {t.kind === 'vocal'
                ? <Mic size={16} color="var(--amber)" style={{ flexShrink: 0 }} />
                : <Piano size={16} color={t.kind === 'bass' ? '#8A5A44' : 'var(--amber)'} style={{ flexShrink: 0 }} />}
              <input
                value={t.name}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => updateTrack(t.id, { name: e.target.value })}
                style={{ flex: 1, minWidth: 0, background: 'transparent', border: 'none', outline: 'none', color: 'var(--paper)', fontWeight: 700, fontSize: 13 }}
              />
              <span style={{ fontSize: 9, fontWeight: 900, letterSpacing: 1, opacity: 0.55, textTransform: 'uppercase' }}>
                {t.kind}{t.recorded ? ' ✓' : ''} · {layers.filter((l) => (l.trackId || tracks[0]?.id) === t.id).length}
              </span>
              {t.kind === 'vocal' ? (
                <button
                  className="btn btn-outline"
                  style={{ padding: '6px 12px', fontSize: 12, flexShrink: 0 }}
                  disabled={recording}
                  onClick={(e) => { e.stopPropagation(); setSelectedTrack(t.id); setOverlay(null); handleVocalLayer(t.id) }}
                >
                  <Circle size={12} /> Rec
                </button>
              ) : (
                <>
                  <select
                    value={t.voice}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => updateTrack(t.id, { voice: e.target.value })}
                    style={{ background: 'var(--bg-elevated)', color: 'var(--paper)', borderRadius: 8, padding: '6px 8px', border: '1px solid var(--line-strong)', fontSize: 12 }}
                  >
                    {KEY_VOICES.filter((v) => v !== 'Guitar').map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                  {recording && recKind === 'instrument' && recTrackId.current === t.id ? (
                    <button
                      className="btn"
                      style={{ background: 'var(--venue-red)', color: '#fff', fontSize: 12, fontWeight: 800, padding: '6px 12px', flexShrink: 0 }}
                      onClick={(e) => { e.stopPropagation(); handleRecord() }}
                    >
                      <Square size={12} fill="currentColor" /> Stop
                    </button>
                  ) : (
                    <button
                      className="btn btn-outline"
                      style={{ borderColor: 'var(--venue-red)', color: 'var(--venue-red)', padding: '6px 12px', fontSize: 12, flexShrink: 0 }}
                      disabled={recording}
                      title="Show the instrument and record a layer on this track"
                      onClick={(e) => { e.stopPropagation(); startInstrumentRecording(t.id) }}
                    >
                      <Circle size={12} /> Rec
                    </button>
                  )}
                </>
              )}
              <button className="btn-ghost" style={{ padding: 4 }} title="Duplicate track" onClick={(e) => { e.stopPropagation(); duplicateTrack(t.id) }}>
                <Copy size={14} />
              </button>
              <button className="btn-ghost" style={{ padding: 4 }} title="Track options" onClick={(e) => { e.stopPropagation(); setOptionsTrackId(t.id) }}>
                <MoreVertical size={15} />
              </button>
              <button
                className="btn-ghost"
                style={{
                  padding: 6,
                  borderRadius: 8,
                  background: tracks.length > 1 ? 'rgba(255,77,77,0.15)' : 'transparent',
                  border: tracks.length > 1 ? '1px solid var(--venue-red)' : '1px solid transparent',
                  opacity: tracks.length > 1 ? 1 : 0.35,
                  cursor: tracks.length > 1 ? 'pointer' : 'default'
                }}
                title={tracks.length > 1 ? `Delete ${t.name} and its layers` : 'Cannot delete the last track'}
                onClick={(e) => { e.stopPropagation(); if (tracks.length > 1) removeTrack(t.id) }}
              >
                <Trash2 size={14} color={tracks.length > 1 ? 'var(--venue-red)' : undefined} />
              </button>
            </div>
          )
        })}
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-outline btn-block" onClick={() => addTrack('keys')} style={{ flex: 1 }}><Plus size={14} /> Instrument</button>
          <button className="btn btn-outline btn-block" onClick={() => addTrack('bass')} style={{ flex: 1 }}><Plus size={14} /> Bass</button>
          <button className="btn btn-outline btn-block" onClick={() => addTrack('vocal')} style={{ flex: 1 }}><Plus size={14} /> Vocal</button>
        </div>
      </div>

      <div style={{ position: 'relative', display: 'flex', height: 150, userSelect: 'none', touchAction: 'none' }}>
        {whites.map((m) => (
          <button
            key={m}
            onPointerDown={() => hitKey(m)}
            style={{
              flex: 1, borderRadius: '0 0 8px 8px', border: '1px solid #999',
              background: activeKey === m ? 'var(--amber)' : '#f5f2ea', color: '#333',
              fontSize: 10, fontWeight: 700, display: 'flex', alignItems: 'flex-end',
              justifyContent: 'center', paddingBottom: 8, cursor: 'pointer'
            }}
          >
            {midiName(m)}
          </button>
        ))}
        <div style={{ position: 'absolute', inset: 0, display: 'flex', pointerEvents: 'none' }}>
          {whites.map((m) => {
            const sharp = m + 1
            if (sharp > midis[midis.length - 1] || !isBlackKey(sharp)) return <div key={m} style={{ flex: 1 }} />
            return (
              <div key={m} style={{ flex: 1, position: 'relative' }}>
                <button
                  onPointerDown={() => hitKey(sharp)}
                  style={{
                    pointerEvents: 'auto', position: 'absolute', right: -16, top: 0, width: 32, height: 92,
                    borderRadius: '0 0 6px 6px', background: activeKey === sharp ? 'var(--amber)' : '#1c1a17',
                    color: '#fff', border: '1px solid #000', zIndex: 2, cursor: 'pointer', fontSize: 9, fontWeight: 700
                  }}
                >
                  {midiName(sharp).replace(/\d/, '')}
                </button>
              </div>
            )
          })}
        </div>
      </div>
      <p className="field-hint" style={{ marginTop: 8, fontSize: 11 }}>
        Playing <strong>{playableTrack?.name || track?.name}</strong> ({playableTrack?.voice || 'Piano'}) · tap keys, A–K, or a MIDI keyboard. Octave {Math.floor(base / 12) - 1}. Close this and press ● to record.
      </p>
      <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <button className="btn btn-outline" style={{ padding: '6px 14px', fontSize: 12 }} disabled={(track?.octave || 0) <= -2} onClick={() => updateTrack(track.id, { octave: (track.octave || 0) - 1 })}>− Oct</button>
        <button className="btn btn-outline" style={{ padding: '6px 14px', fontSize: 12 }} disabled={(track?.octave || 0) >= 2} onClick={() => updateTrack(track.id, { octave: (track.octave || 0) + 1 })}>+ Oct</button>
        <button className={`chip${sustain ? ' selected' : ''}`} onClick={() => setSustain((s) => !s)}>Sustain</button>
        <button className={`chip${midiStatus === 'on' ? ' selected' : ''}`} onClick={toggleMidi} title={midiStatus === 'on' && midiLabel ? midiLabel : 'USB / Bluetooth MIDI keyboard'}>
          MIDI{midiStatus === 'on' ? ' ●' : ''}
        </button>
      </div>
      {midiStatus === 'on' && <p className="field-hint" style={{ marginTop: 6, fontSize: 11 }}>MIDI in: {midiLabel || 'connected'}.</p>}
      {midiStatus === 'unsupported' && <p className="field-hint" style={{ marginTop: 6, fontSize: 11 }}>Web MIDI needs Chrome or Edge.</p>}
      {midiStatus === 'denied' && <p className="field-hint" style={{ marginTop: 6, fontSize: 11, color: 'var(--venue-red)' }}>MIDI access was blocked.</p>}
    </div>
  )

  const drumsPanel = (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
        {DRUM_PADS.map((p) => (
          <button
            key={p.id}
            onPointerDown={() => hitPad(p.id)}
            style={{
              height: 72, borderRadius: 16,
              border: activePad === p.id ? '2px solid var(--amber)' : '1px solid var(--line-strong)',
              background: activePad === p.id ? 'var(--amber)' : `${p.color}33`,
              color: activePad === p.id ? '#000' : 'var(--paper)',
              fontWeight: 800, fontSize: 13, cursor: 'pointer',
              transform: activePad === p.id ? 'scale(0.95)' : 'none', touchAction: 'none'
            }}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 14, background: 'var(--bg-soft)', borderRadius: 12, padding: '10px 12px' }}>
        <button className={`chip${metroOn ? ' selected' : ''}`} onClick={toggleMetro} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Timer size={13} /> {metroOn ? `${bpm} BPM` : 'Click'}
        </button>
        <input type="range" min={40} max={240} value={bpm} onChange={(e) => commitBpm(e.target.value)} style={{ flex: 1, accentColor: 'var(--amber)' }} />
        <div style={{ display: 'flex', gap: 4 }}>
          {[0, 1, 2, 3].map((bt) => (
            <div key={bt} style={{ width: 8, height: 8, borderRadius: '50%', background: metroOn && beat === bt ? 'var(--amber)' : 'rgba(255,255,255,0.15)' }} />
          ))}
        </div>
      </div>
    </div>
  )

  const beatPanel = (
    <div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <button className={`btn ${seqPlaying ? 'btn-danger-outline' : 'btn-primary'}`} style={{ padding: '6px 16px', fontSize: 12, fontWeight: 800 }} onClick={toggleSequencer}>
          {seqPlaying ? <><Square size={13} /> Stop</> : <><Play size={13} /> Play · {bpm} BPM</>}
        </button>
        {Object.keys(SEQ_PATTERN_DEFS).map((name) => (
          <button key={name} type="button" className="chip" onClick={() => setPattern(buildPattern(name))}>{name}</button>
        ))}
        <button type="button" className="chip" onClick={() => { setPattern(emptyPattern()); setSeqStep(-1) }}>Clear</button>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, overflowX: 'auto' }}>
        {DRUM_PADS.map((p) => (
          <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              onPointerDown={() => hitPad(p.id)}
              style={{ width: 52, flexShrink: 0, fontSize: 10, fontWeight: 800, padding: '8px 4px', borderRadius: 8, border: '1px solid var(--line-strong)', background: `${p.color}33`, color: 'var(--paper)', cursor: 'pointer' }}
            >
              {p.label}
            </button>
            <div style={{ display: 'flex', gap: 4, flex: 1 }}>
              {Array.from({ length: SEQ_STEPS }, (_, i) => {
                const on = pattern[p.id]?.[i]
                const isNow = seqPlaying && seqStep === i
                const isBeat = i % 4 === 0
                return (
                  <button
                    key={i}
                    onClick={() => toggleStep(p.id, i)}
                    style={{
                      flex: 1, minWidth: 0, height: 30, borderRadius: 6,
                      border: isNow ? '2px solid #fff' : `1px solid ${isBeat ? 'var(--amber)' : 'var(--line-strong)'}`,
                      background: on ? p.color : 'rgba(255,255,255,0.05)',
                      opacity: on ? 1 : 0.55, cursor: 'pointer'
                    }}
                  />
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="field-hint" style={{ fontSize: 11, marginTop: 10 }}>Edits apply live while it plays. Press ● to record the beat into the armed track.</p>
    </div>
  )

  const tunerPanel = (
    <div style={{ textAlign: 'center', padding: '8px 0' }}>
      <div style={{ fontSize: 44, fontWeight: 900 }}>{activeKey !== null ? midiName(activeKey) : '--'}</div>
      <p className="field-hint" style={{ fontSize: 11 }}>Last played key — full tuner lives in Tools.</p>
      <button className="btn btn-outline" onClick={() => navigate('/tuner')}>
        <Gauge size={15} /> Open tuner
      </button>
    </div>
  )

  const applyBtn = (label) => (
    <button className="btn btn-primary btn-block" onClick={handleApplyEdits} disabled={editBusy || !editBuffer} style={{ marginTop: 12 }}>
      {editBusy ? (tuning !== null ? `Tuning… ${Math.round(tuning * 100)}%` : 'Applying…') : label}
    </button>
  )

  const layerPicker = layers.length > 0 && (
    <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 8, marginBottom: 4 }}>
      {layers.map((l) => (
        <button
          key={l.id}
          onClick={() => setSelectedLayer(l.id)}
          onDoubleClick={() => setLayerPageId(l.id)}
          className={`chip${editLayer?.id === l.id ? ' selected' : ''}`}
          style={{ whiteSpace: 'nowrap', fontSize: 11 }}
        >
          {l.name}
        </button>
      ))}
    </div>
  )

  const consoleBody = () => {
    if (consoleTab === 'mixer') return <StudioMixer masterVolume={volume} onMasterVolume={setVolumeState} />

    if (consoleTab === 'input') {
      return (
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ flex: 1, minWidth: 180 }}>
            <div style={{ fontSize: 11, opacity: 0.7, marginBottom: 4 }}>Input</div>
            <select
              value={micDeviceId}
              onChange={(e) => setMicDeviceId(e.target.value)}
              disabled={micLive}
              style={{ width: '100%', background: 'var(--bg-soft)', color: 'var(--paper)', borderRadius: 8, padding: '10px 12px', border: '1px solid var(--line-strong)', fontSize: 13 }}
            >
              <option value="">Default microphone</option>
              {micDevices.map((d, i) => (
                <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Microphone ${i + 1}`}</option>
              ))}
            </select>
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              {!micLive ? (
                <button className="btn btn-outline" onClick={enableDockMic} style={{ flex: 1 }}><Mic size={15} /> Enable input</button>
              ) : (
                <button className="btn btn-danger-outline" onClick={stopDockMic} style={{ flex: 1 }}><MicOff size={15} /> Disable</button>
              )}
              <button className={`chip${monitoring ? ' selected' : ''}`} disabled={!micLive} onClick={toggleMonitoring}>
                Monitoring {monitoring ? 'on' : 'off'}
              </button>
            </div>
            <p className="field-hint" style={{ fontSize: 11, marginTop: 8 }}>
              {monitoring ? 'You hear yourself live — wear headphones.' : 'Monitoring plays your mic through the speakers.'}
            </p>
          </div>
          <div style={{ flex: 1, minWidth: 140 }}>
            <div style={{ fontSize: 11, opacity: 0.7, marginBottom: 4 }}>Input level</div>
            <div style={{ height: 14, background: 'rgba(0,0,0,0.6)', borderRadius: 7, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.1)' }}>
              <div style={{
                height: '100%', width: `${Math.round(inputLevel * 100)}%`,
                background: inputLevel > 0.85 ? '#ff4d4d' : inputLevel > 0.6 ? '#F2A93B' : '#4CAF50',
                transition: 'width 0.05s linear'
              }} />
            </div>
            <p className="field-hint" style={{ fontSize: 11, marginTop: 8 }}>
              {micLive ? 'Sing or tap the mic — aim for green, not red.' : 'Enable input to see your level.'}
            </p>
          </div>
        </div>
      )
    }

    if (consoleTab === 'pitch') {
      return (
        <div style={{ display: 'flex', gap: 18, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, paddingBottom: 18 }}>
            <Knob value={Math.round(edEdits.autopitch.strength * 100)} onChange={(v) => setEdAuto({ strength: Math.max(10, v) / 100, enabled: true })} />
            <div style={{ fontSize: 10, opacity: 0.6, marginTop: 20 }}>SNAP</div>
          </div>
          <div style={{ flex: 1, minWidth: 200 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 800 }}>AutoPitch</span>
              <button className={`chip${edEdits.autopitch?.enabled ? ' selected' : ''}`} onClick={() => setEdAuto({ enabled: !edEdits.autopitch?.enabled })}>
                {edEdits.autopitch?.enabled ? 'On' : 'Off'}
              </button>
            </div>
            <div style={{ fontSize: 11, opacity: 0.7, marginBottom: 4 }}>Key</div>
            <div className="chip-select" style={{ marginBottom: 8 }}>
              {PITCH_KEYS.map((k, i) => (
                <button key={k} type="button" className={`chip${edEdits.autopitch.key === i ? ' selected' : ''}`} onClick={() => setEdAuto({ key: i, enabled: true })}>{k}</button>
              ))}
            </div>
            <div className="chip-select">
              {Object.keys(PITCH_SCALES).map((s) => (
                <button key={s} type="button" className={`chip${edEdits.autopitch.scale === s ? ' selected' : ''}`} onClick={() => setEdAuto({ scale: s, enabled: true })}>{s}</button>
              ))}
            </div>
            {layerPicker}
            {editLayer && editBuffer
              ? applyBtn(`Tune ${editLayer.name} now`)
              : <p className="field-hint" style={{ fontSize: 11, marginTop: 8 }}>Record or import a layer, then tune it here.</p>}
          </div>
        </div>
      )
    }

    if (consoleTab === 'fx') {
      return <FxPanel fxPreset={fxPreset} fxState={fxState} onPreset={applyFxPreset} onTweak={tweakFx} />
    }

    // editor
    if (layers.length === 0) {
      return <p className="field-hint">Record or import a layer first — trim, volume, fades, EQ and AutoPitch apply to the selected layer.</p>
    }
    return (
      <div>
        {layerPicker}
        {editLayer && (
          <button className="btn btn-ghost btn-block" style={{ fontSize: 12, marginBottom: 8 }} onClick={() => { setOverlay(null); setLayerPageId(editLayer.id) }}>
            Open {editLayer.name} page
          </button>
        )}
        {!editBuffer ? (
          <p className="field-hint">Loading layer audio…</p>
        ) : (
          <div>
            <div style={{ fontSize: 12, opacity: 0.7, marginBottom: 6 }}>
              Keep {formatTime(edEdits.trimStart * editBuffer.duration)} – {formatTime(edEdits.trimEnd * editBuffer.duration)} of {formatTime(editBuffer.duration)} · drag on the wave to select
            </div>
            <canvas
              ref={editCanvas}
              style={{ width: '100%', height: 90, background: 'rgba(0,0,0,0.35)', borderRadius: 12, touchAction: 'none', cursor: 'crosshair' }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture?.(e.pointerId)
                const f = waveFrac(e)
                dragAnchor.current = f
                setEd({ trimStart: f, trimEnd: f })
              }}
              onPointerMove={(e) => {
                if (dragAnchor.current === null) return
                const f = waveFrac(e)
                setEd({ trimStart: Math.min(dragAnchor.current, f), trimEnd: Math.max(dragAnchor.current, f) })
              }}
              onPointerUp={(e) => {
                if (dragAnchor.current === null) return
                const f = waveFrac(e)
                let a = Math.min(dragAnchor.current, f)
                let bb = Math.max(dragAnchor.current, f)
                if (bb - a < 0.01) { a = 0; bb = 1 }
                dragAnchor.current = null
                setEd({ trimStart: a, trimEnd: bb })
              }}
            />
            <div style={{ display: 'flex', gap: 12, marginTop: 10 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 11, opacity: 0.7 }}>Volume {Math.round(edEdits.gain * 100)}%</div>
                <input type="range" min={0} max={200} value={Math.round(edEdits.gain * 100)} onChange={(e) => setEd({ gain: Number(e.target.value) / 100 })} style={{ width: '100%', accentColor: 'var(--amber)' }} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 11, opacity: 0.7 }}>Speed {edEdits.speed.toFixed(2)}×</div>
                <input type="range" min={50} max={150} value={Math.round(edEdits.speed * 100)} onChange={(e) => setEd({ speed: Number(e.target.value) / 100 })} style={{ width: '100%', accentColor: 'var(--amber)' }} />
              </div>
            </div>
            <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 11, opacity: 0.7 }}>Fade in {edEdits.fadeIn.toFixed(1)}s</div>
                <input type="range" min={0} max={50} value={Math.round(edEdits.fadeIn * 10)} onChange={(e) => setEd({ fadeIn: Number(e.target.value) / 10 })} style={{ width: '100%', accentColor: 'var(--amber)' }} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 11, opacity: 0.7 }}>Fade out {edEdits.fadeOut.toFixed(1)}s</div>
                <input type="range" min={0} max={50} value={Math.round(edEdits.fadeOut * 10)} onChange={(e) => setEd({ fadeOut: Number(e.target.value) / 10 })} style={{ width: '100%', accentColor: 'var(--amber)' }} />
              </div>
            </div>
            {eqNames.length > 0 && (
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 11, opacity: 0.7, marginBottom: 4 }}>EQ</div>
                <div className="chip-select">
                  {eqNames.map((n) => (
                    <button key={n} type="button" className={`chip${edEdits.eqPreset === n ? ' selected' : ''}`} onClick={() => setEd({ eqPreset: n })}>{n}</button>
                  ))}
                </div>
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
              <button className={`chip${edEdits.normalize ? ' selected' : ''}`} onClick={() => setEd({ normalize: !edEdits.normalize })}>Normalize</button>
              <button className={`chip${edEdits.autopitch?.enabled ? ' selected' : ''}`} onClick={() => setEdAuto({ enabled: !edEdits.autopitch?.enabled })}>
                AutoPitch {edEdits.autopitch?.enabled ? 'on' : 'off'}
              </button>
              <button className="chip" onClick={() => { setConsoleTab('pitch') }}>AutoPitch settings →</button>
            </div>
            {applyBtn(`Apply edits to ${editLayer?.name || 'layer'}`)}
          </div>
        )}
      </div>
    )
  }

  const navBtn = (active) => ({
    background: 'none', border: 'none', cursor: 'pointer',
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3,
    color: active ? RED : 'var(--paper)', opacity: active ? 1 : 0.65,
    padding: '4px 6px', minWidth: 46
  })
  const navLabel = { fontSize: 9, fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase' }

  return (
    <div className="app-screen" style={{ display: 'flex', flexDirection: 'column', height: '100dvh', overflow: 'hidden', paddingBottom: 'calc(78px + env(safe-area-inset-bottom))' }}>
      {/* Header */}
      <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px 6px' }}>
        <button className="btn btn-ghost" onClick={() => navigate(-1)} style={{ padding: 4 }}>
          <ChevronLeft size={24} />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <span className="eyebrow">Jam Lab · Studio</span>
          <input
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            style={{ background: 'transparent', border: 'none', outline: 'none', color: 'var(--paper)', fontSize: 20, fontWeight: 900, width: '100%', padding: 0 }}
          />
        </div>
        <button
          className="btn btn-outline"
          style={{ padding: '6px 12px', fontSize: 12 }}
          disabled={layers.length === 0}
          onClick={() => { invalidateMix(); setShowTakeModal(true) }}
        >
          <Download size={14} /> Export
        </button>
        <button className="btn btn-ghost" onClick={() => setShowDrawer(true)} title="Menu" style={{ padding: 6 }}>
          <Menu size={24} />
        </button>
      </div>

      {/* Transport bar */}
      <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', overflowX: 'auto', background: '#0e0d0c', borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)' }}>
        <button onClick={rewind} title="Back to start" style={iconBtn(false)}><SkipBack size={17} /></button>
        <button
          onClick={togglePlay}
          title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
          style={{ ...iconBtn(isPlaying), width: 46, height: 46, borderRadius: '50%', background: isPlaying ? 'var(--amber)' : '#1c1a17', border: '1px solid var(--line-strong)' }}
        >
          {isPlaying ? <Pause size={20} /> : <Play size={20} />}
        </button>
        <div style={{ background: 'rgba(0,0,0,0.5)', border: '1px solid var(--line)', borderRadius: 10, padding: '6px 10px', flexShrink: 0 }}>
          <TransportClock engine={engine} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          <input
            type="number"
            value={bpmDraft}
            min={40}
            max={240}
            onChange={(e) => setBpmDraft(e.target.value)}
            onBlur={() => commitBpm(bpmDraft)}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
            style={{ width: 54, background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 8, color: 'var(--paper)', fontSize: 13, fontWeight: 800, padding: '8px 6px', textAlign: 'center' }}
            title="Tempo"
          />
          <span style={{ fontSize: 9, fontWeight: 900, opacity: 0.55, letterSpacing: 1 }}>BPM</span>
        </div>
        <button onClick={toggleMetro} title="Metronome" style={iconBtn(metroOn)}><Timer size={17} /></button>
        <button onClick={() => setCountIn((v) => !v)} title="Count-in before recording" style={{ ...iconBtn(countIn), fontSize: 11, fontWeight: 900 }}>1·2</button>
        <button onClick={() => setLoopOn((v) => !v)} title="Loop playback" style={iconBtn(loopOn)}><Repeat size={17} /></button>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <TransportMeter />
        </div>
      </div>

      {/* Armed-track strip */}
      <div style={{ flexShrink: 0, display: 'flex', gap: 6, overflowX: 'auto', padding: '8px 12px' }}>
        {tracks.map((t) => {
          const active = (track?.id || tracks[0]?.id) === t.id
          return (
            <button
              key={t.id}
              onClick={() => setSelectedTrack(t.id)}
              className={`chip${active ? ' selected' : ''}`}
              style={{ whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}
              title={active ? 'Armed — ● records into this track' : 'Tap to arm this track'}
            >
              {active && <span style={{ width: 7, height: 7, borderRadius: '50%', background: RED }} />}
              {t.kind === 'vocal' ? <Mic size={12} /> : <Piano size={12} />}
              {t.name}
            </button>
          )
        })}
        <button className="chip" onClick={() => setShowAddLayer(true)} style={{ whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 4, fontSize: 12 }}>
          <Plus size={12} /> Track
        </button>
      </div>

      {countdown > 0 && (
        <div style={{ textAlign: 'center', fontSize: 56, fontWeight: 900, color: 'var(--amber)', lineHeight: 1, padding: '4px 0' }}>{countdown}</div>
      )}

      {recording && (
        <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px 8px', color: 'var(--venue-red)', fontWeight: 700, fontSize: 13 }}>
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--venue-red)', animation: 'popIn 1s infinite alternate' }} />
          REC {fmtPos(recSeconds).split('.')[0]} · {recKind === 'vocal' ? `vocals into ${tracks.find((t) => t.id === (vocalTrackId || track?.id))?.name || 'track'}` : `into ${track?.name || 'track'}`}
        </div>
      )}

      {error && (
        <div onClick={() => setError('')} style={{ flexShrink: 0, margin: '0 12px 8px', padding: '8px 12px', borderRadius: 10, background: 'rgba(255,77,77,0.12)', border: '1px solid rgba(255,77,77,0.4)', color: 'var(--venue-red)', fontSize: 12, cursor: 'pointer' }}>
          {error}
        </div>
      )}

      {/* Arranger */}
      <div style={{ ...card, flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', margin: '0 12px 10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: RED }} />
          <span style={{ fontSize: 10, fontWeight: 900, letterSpacing: 2, opacity: 0.7 }}>ARRANGER · {layers.length}/{MAX_LAYERS}</span>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
            <button className="btn btn-ghost" style={{ padding: '4px 8px', opacity: canUndo && !recording ? 1 : 0.35 }} disabled={!canUndo || recording} onClick={undoJam} title="Undo (Ctrl+Z)">
              <Undo2 size={14} />
            </button>
            <button className="btn btn-ghost" style={{ padding: '4px 8px', opacity: canRedo && !recording ? 1 : 0.35 }} disabled={!canRedo || recording} onClick={redoJam} title="Redo (Ctrl+Shift+Z)">
              <Redo2 size={14} />
            </button>
            <button className="btn btn-outline" style={{ padding: '4px 10px', fontSize: 11 }} onClick={() => setShowLayers(true)}>Layers</button>
            <button className="btn btn-outline" style={{ padding: '4px 10px', fontSize: 11 }} onClick={() => importInput.current?.click()} disabled={layers.length >= MAX_LAYERS}>
              <Upload size={12} /> Import
            </button>
            {layers.length > 0 && (
              <button className="btn-ghost" style={{ padding: 4, fontSize: 11, color: 'var(--venue-red)' }} onClick={clearLayers}>Clear</button>
            )}
          </div>
        </div>
        {layers.length === 0 && (
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleArrangerDrop}
            onClick={() => importInput.current?.click()}
            style={{
              border: '2px dashed var(--line-strong)', borderRadius: 16, padding: '14px 20px',
              textAlign: 'center', cursor: 'pointer', background: 'rgba(255,255,255,0.02)',
              marginBottom: 10, flexShrink: 0
            }}
          >
            <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 2 }}>🎵 Drop a loop or an audio file — or press ●</div>
            <p className="field-hint" style={{ fontSize: 12, margin: 0 }}>everything lands on the timeline as its own layer</p>
          </div>
        )}
        <div onDragOver={(e) => e.preventDefault()} onDrop={handleArrangerDrop} style={{ flex: 1, minHeight: 0, overflow: 'auto', borderRadius: 12 }}>
          <Timeline
            tracks={tlTracks}
            clips={tlClips}
            buffers={tlBuffers}
            peaks={tlPeaks}
            bpm={bpm}
            onChangeTracks={handleTimelineTracks}
            onChangeClips={handleTimelineClips}
            onSelectClip={(clip) => setSelectedLayer(clip.layerId || clip.trackId)}
            onOpenClip={(clip) => { const lid = clip.layerId || clip.trackId; setSelectedLayer(lid); setLayerPageId(lid) }}
            onOpenTrack={(t) => setOptionsTrackId(t.id)}
          />
        </div>
        {!hideArrangerHint && layers.length > 0 && (
          <p className="field-hint" style={{ fontSize: 11, marginTop: 8 }}>
            Drag clips to move · edge handles trim · toolbar splits, duplicates, loops. Double-tap a clip for its page. Nothing merges until Export.
            {' '}<button className="btn-ghost" style={{ fontSize: 11, color: 'var(--amber)', padding: 0 }} onClick={() => {
              try { localStorage.setItem('jamlab_arranger_hint', '1') } catch { /* noop */ }
              setHideArrangerHint(true)
            }}>Don't show again</button>
          </p>
        )}
      </div>

      {/* Tool sheets */}
      {overlay && overlay !== 'console' && (
        <Sheet title={OVERLAY_TITLES[overlay]} onClose={() => setOverlay(null)}>
          {overlay === 'keys' && keysPanel}
          {overlay === 'drums' && drumsPanel}
          {overlay === 'beat' && beatPanel}
          {overlay === 'tuner' && tunerPanel}
        </Sheet>
      )}

      {overlay === 'console' && (
        <Sheet title="Console" onClose={() => setOverlay(null)} bg="#0e0d0c">
          <div style={{ display: 'flex', borderBottom: '1px solid var(--line)', margin: '0 -16px 14px', padding: '0 8px' }}>
            {CONSOLE_TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setConsoleTab(t.id)}
                style={{
                  flex: 1, padding: '10px 4px', fontSize: 11, fontWeight: 900, letterSpacing: 0.5,
                  background: consoleTab === t.id ? 'rgba(241, 43, 62, 0.12)' : 'transparent',
                  color: consoleTab === t.id ? RED : 'var(--paper)',
                  border: 'none', borderBottom: consoleTab === t.id ? `2px solid ${RED}` : '2px solid transparent',
                  cursor: 'pointer'
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
          {consoleBody()}
        </Sheet>
      )}

      {/* Tools picker */}
      {showTools && (
        <Sheet title="Tools" onClose={() => setShowTools(false)} z={1000} bg="var(--bg-elevated)">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {TOOLS.map((d) => chooserRow(d.icon, 'rgba(242, 169, 59, 0.12)', d.title, d.desc, () => openTool(d.open)))}
          </div>
        </Sheet>
      )}

      {/* Add chooser */}
      {showAddLayer && (
        <Sheet title={`Add · ${layers.length}/${MAX_LAYERS} layers`} onClose={() => setShowAddLayer(false)} z={960}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {chooserRow(<Piano size={24} color="var(--amber)" />, 'rgba(242, 169, 59, 0.12)', 'Instrument track', 'Keys with switchable voices — play, then press ●', () => addFromChooser('keys'), recording)}
            {chooserRow(<Piano size={24} color="#8A5A44" />, 'rgba(138, 90, 68, 0.2)', 'Bass track', 'Low-octave keys for basslines', () => addFromChooser('bass'), recording)}
            {chooserRow(<Mic size={24} color="#5CA595" />, 'rgba(92, 165, 149, 0.15)', 'Vocal track', 'Sing over the mix — use headphones', () => addFromChooser('vocal'), recording)}
            {chooserRow(<Circle size={24} color="var(--amber)" />, 'rgba(242, 169, 59, 0.12)', 'Drum pads', 'Tap a kit; record it into the armed track', () => addFromChooser('drums'), recording)}
            {chooserRow(<Upload size={24} color="var(--amber)" />, 'rgba(138, 90, 68, 0.2)', 'Import audio', 'Pull in an MP3, WAV or M4A as its own layer', () => addFromChooser('import'), layers.length >= MAX_LAYERS)}
          </div>
        </Sheet>
      )}

      {/* Layer page */}
      {(() => {
        const l = layers.find((x) => x.id === layerPageId)
        if (!l) return null
        return (
          <LayerPage
            layer={l}
            peaks={getPlayPeaks(l)}
            playing={playingLayerId === l.id}
            voice={l.voice === 'Guitar' ? 'Piano' : (l.voice || 'Piano')}
            onVoice={(v) => updateLayer(l.id, { voice: v })}
            onRename={(name) => updateLayer(l.id, { name })}
            onTogglePlay={() => toggleLayerSoloPlay(l.id)}
            onMute={() => updateLayer(l.id, { muted: !l.muted })}
            onSolo={() => updateLayer(l.id, { solo: !l.solo })}
            onGain={(v) => updateLayer(l.id, { gain: v })}
            onPan={(v) => updateLayer(l.id, { pan: v })}
            onOffset={(v) => updateLayer(l.id, { offset: v })}
            onTrim={(patch) => updateLayer(l.id, patch)}
            onSplit={(at) => splitLayer(l.id, at)}
            onDuplicate={() => { duplicateLayer(l.id) }}
            onDelete={() => { deleteLayer(l.id); setLayerPageId(null) }}
            onOptions={() => setOptionsLayerId(l.id)}
            onEditInEditor={() => {
              setSelectedLayer(l.id)
              setLayerPageId(null)
              setConsoleTab('edit')
              setOverlay('console')
            }}
            onClose={() => setLayerPageId(null)}
          />
        )
      })()}

      {/* Layers overview */}
      {showLayers && (
        <Sheet title={`Layers · ${layers.length}/${MAX_LAYERS}`} onClose={() => setShowLayers(false)}>
          {layers.length === 0 ? (
            <p className="field-hint">No layers yet — hit ● or import audio to start.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {layers.map((l) => (
                <div
                  key={l.id}
                  onClick={() => { setSelectedLayer(l.id); setShowLayers(false); setLayerPageId(l.id) }}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 12, border: '1px solid var(--line)', background: 'var(--bg-soft)', cursor: 'pointer' }}
                >
                  <span style={{ width: 10, height: 10, borderRadius: 3, background: layerColor(l), flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.name}</div>
                    <div style={{ fontSize: 11, opacity: 0.6 }}>
                      {l.kind}{l.reversed ? ' · reversed' : ''} · {l.duration ? `${l.duration.toFixed(1)}s` : '…'} · {l.muted ? 'muted' : l.solo ? 'solo' : 'on'}
                    </div>
                  </div>
                  <button className="btn btn-ghost" style={{ padding: 8 }} onClick={(e) => { e.stopPropagation(); toggleLayerSoloPlay(l.id) }} title="Preview layer">
                    {playingLayerId === l.id ? <Pause size={15} /> : <Play size={15} />}
                  </button>
                  <button className="btn btn-ghost" style={{ padding: 8 }} onClick={(e) => { e.stopPropagation(); setOptionsLayerId(l.id) }} title="Layer options">
                    <MoreVertical size={16} />
                  </button>
                  <ChevronLeft size={15} style={{ transform: 'rotate(180deg)', opacity: 0.4 }} />
                </div>
              ))}
            </div>
          )}
          <p className="field-hint" style={{ fontSize: 11, marginTop: 10 }}>Tap a layer to open its page — rename, pan, move, trim, split and more.</p>
        </Sheet>
      )}

      {/* Layer options sheet */}
      {optionsLayerId && layers.some((x) => x.id === optionsLayerId) && layerOptionsSheet()}

      {/* Track options sheet */}
      {optionsTrackId && tracks.some((x) => x.id === optionsTrackId) && trackOptionsSheet()}

      <input
        ref={importInput}
        type="file"
        accept="audio/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          handleImportFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />

      {/* Export / mix popup */}
      {showTakeModal && layers.length > 0 && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }} onClick={closeTakeModal}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 20, padding: 20, width: '100%', maxWidth: 420, boxShadow: 'var(--shadow)', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <h3 style={{ fontSize: 18, fontWeight: 900 }}>Final mix · {layers.length} layer{layers.length > 1 ? 's' : ''}</h3>
              <button className="btn-ghost" onClick={closeTakeModal} style={{ padding: 4 }}><X size={20} /></button>
            </div>
            <p className="field-hint" style={{ fontSize: 11, marginBottom: 12 }}>
              {audibleLayers().length} audible · {mixInfo ? `${formatTime(mixInfo.duration)} · ${mixInfo.sizeKb} KB WAV` : 'not rendered yet'}
            </p>
            <button className="btn btn-outline btn-block" onClick={toggleMixPreview} style={{ marginBottom: 12 }} disabled={mixRendering}>
              {mixPlaying ? <><Pause size={16} /> Pause mix</> : <><Play size={16} /> {mixRendering ? 'Mixing…' : 'Play mix'}</>}
            </button>
            <button className="btn btn-primary btn-block" onClick={handleExportMix} disabled={mixRendering} style={{ height: 52, fontSize: 16, fontWeight: 900 }}>
              <Download size={18} /> {mixRendering ? 'Rendering…' : 'Export WAV'}
            </button>
            <div className="field" style={{ marginTop: 12 }}>
              <label>Title</label>
              <input value={takeTitle} onChange={(e) => setTakeTitle(e.target.value)} placeholder="Name your jam" />
            </div>
            <button className="btn btn-outline btn-block" onClick={handlePostTake} disabled={posting || !takeTitle.trim()}>
              <Upload size={16} /> {posting ? 'Posting mix…' : 'Post mix to feed'}
            </button>
            {posted && <p className="field-hint" style={{ color: 'var(--amber)', marginTop: 8 }}>Posted! Find it in the feed. 🎶</p>}
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              <button className="btn btn-outline btn-block" onClick={() => { closeTakeModal(); handleRecord() }} disabled={layers.length >= MAX_LAYERS || recording} style={{ flex: 1 }}>
                <Circle size={14} /> Record more
              </button>
              <button className="btn btn-outline btn-block" onClick={() => importInput.current?.click()} disabled={layers.length >= MAX_LAYERS} style={{ flex: 1 }}>
                <Upload size={15} /> Import
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div style={{
          position: 'fixed', left: '50%', bottom: 'calc(96px + env(safe-area-inset-bottom))', transform: 'translateX(-50%)',
          background: 'var(--bg-elevated)', border: '1px solid var(--amber)', color: 'var(--paper)',
          padding: '10px 18px', borderRadius: 999, fontSize: 13, fontWeight: 700,
          boxShadow: 'var(--shadow)', zIndex: 1200, maxWidth: '90%', textAlign: 'center'
        }}>
          {toast.msg}
        </div>
      )}

      {/* Side menu */}
      {showDrawer && (
        <div onClick={() => setShowDrawer(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 940, backdropFilter: 'blur(2px)' }} />
      )}
      <div style={{
        position: 'fixed', top: 0, right: 0, bottom: 0, width: 280, zIndex: 941,
        background: 'var(--bg-elevated)', borderLeft: '1px solid var(--line-strong)',
        transform: showDrawer ? 'translateX(0)' : 'translateX(100%)',
        transition: 'transform 0.28s cubic-bezier(0.22, 0.8, 0.36, 1)',
        display: 'flex', flexDirection: 'column'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '16px 16px 12px', borderBottom: '1px solid var(--line)' }}>
          <span style={{ fontSize: 13, fontWeight: 900, letterSpacing: 2 }}>JAM LAB</span>
          <button className="btn-ghost" style={{ marginLeft: 'auto', padding: 6 }} onClick={() => setShowDrawer(false)}><X size={20} /></button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '12px 16px 20px', display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div>
            <div style={{ fontSize: 10, fontWeight: 900, letterSpacing: 2, opacity: 0.55, marginBottom: 8 }}>PROJECT</div>
            <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{projectName}</div>
            <div className="field-hint" style={{ fontSize: 11, marginBottom: 10 }}>
              {layers.length}/{MAX_LAYERS} layers{layers.length > 0 ? ` · ${audibleLayers().length} audible` : ' · nothing yet'}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button className="btn btn-outline btn-block" onClick={() => { setShowDrawer(false); invalidateMix(); setShowTakeModal(true) }} disabled={layers.length === 0}>
                <Download size={15} /> Export / Post mix
              </button>
              <button className="btn btn-outline btn-block" onClick={() => importInput.current?.click()} disabled={layers.length >= MAX_LAYERS}>
                <Upload size={15} /> Import audio
              </button>
              <button className="btn btn-primary btn-block" onClick={saveProject} disabled={savingProject || layers.length === 0}>
                <Save size={15} /> {savingProject ? 'Saving…' : currentProjectId ? 'Save project' : 'Save as new project'}
              </button>
              {currentProjectId && (
                <button className="btn btn-ghost btn-block" style={{ fontSize: 12 }} onClick={() => { setCurrentProjectId(null); showToast('Unsaved changes will save as a new project') }}>
                  Detach (save as new next time)
                </button>
              )}
              {layers.length > 0 && (
                <button className="btn btn-ghost btn-block" style={{ color: 'var(--venue-red)' }} onClick={() => { clearLayers(); setShowDrawer(false) }}>
                  <Trash2 size={15} /> Clear all layers
                </button>
              )}
            </div>
          </div>

          <div>
            <div style={{ fontSize: 10, fontWeight: 900, letterSpacing: 2, opacity: 0.55, marginBottom: 8 }}>SAVED PROJECTS</div>
            {projectsLoading ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: 12 }}>
                <div className="spinner" style={{ width: 24, height: 24 }} />
              </div>
            ) : projects.length === 0 ? (
              <p className="field-hint" style={{ fontSize: 12 }}>No cloud saves yet — your work will appear here.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {projects.map((p) => (
                  <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 10, background: currentProjectId === p.id ? 'rgba(242, 169, 59, 0.1)' : 'var(--bg-soft)', border: currentProjectId === p.id ? '1px solid var(--amber)' : '1px solid var(--line)' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</div>
                      <div style={{ fontSize: 11, opacity: 0.6 }}>{p.bpm || 100} BPM · {p.updated_at ? new Date(p.updated_at).toLocaleDateString() : ''}</div>
                    </div>
                    <button className="btn btn-outline" style={{ padding: '4px 10px', fontSize: 11 }} onClick={() => loadProject(p)}>
                      Load
                    </button>
                    <button className="btn btn-ghost" style={{ color: 'var(--venue-red)', padding: 6 }} onClick={() => deleteProject(p)} title="Delete saved project">
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <div style={{ fontSize: 10, fontWeight: 900, letterSpacing: 2, opacity: 0.55, marginBottom: 8 }}>TOOLS</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {TOOLS.map((d) => (
                <button key={d.id} className="btn btn-ghost btn-block" style={{ justifyContent: 'flex-start', gap: 10, fontSize: 13 }} onClick={() => openTool(d.open)}>
                  <span style={{ display: 'flex', alignItems: 'center' }}>{d.icon}</span> {d.title}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div style={{ fontSize: 10, fontWeight: 900, letterSpacing: 2, opacity: 0.55, marginBottom: 8 }}>GO TO</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {[
                { label: 'Audio Feed', path: '/feed' },
                { label: 'Discover', path: '/discover' },
                { label: 'Tools', path: '/tools' },
                { label: 'Missing Sound TV', path: '/tv' },
                { label: 'My Profile', path: '/profile' },
                { label: 'Settings', path: '/settings' }
              ].map((l) => (
                <button key={l.path} className="btn btn-ghost btn-block" style={{ justifyContent: 'flex-start', fontSize: 13 }} onClick={() => { setShowDrawer(false); navigate(l.path) }}>
                  {l.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom nav */}
      <div style={{
        position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 900,
        background: 'rgba(14, 13, 12, 0.98)', borderTop: '1px solid var(--line-strong)',
        padding: '8px 8px calc(8px + env(safe-area-inset-bottom))',
        display: 'flex', alignItems: 'flex-end', justifyContent: 'space-around',
        backdropFilter: 'blur(8px)'
      }}>
        <button onClick={() => { setOverlay(null); setShowTakeModal(false) }} style={navBtn(!overlay && !showTakeModal && !showTools)}>
          <LayoutGrid size={21} />
          <span style={navLabel}>Arrange</span>
        </button>
        <button onClick={() => setShowTools(true)} style={navBtn(showTools)}>
          <Wrench size={21} />
          <span style={navLabel}>Tools</span>
        </button>
        <button onClick={() => setShowAddLayer(true)} style={navBtn(showAddLayer)}>
          <Plus size={21} />
          <span style={navLabel}>Add</span>
        </button>
        <button
          onClick={handleRecord}
          title={recording ? 'Stop' : `Record into ${track?.name || 'armed track'}`}
          style={{
            width: 60, height: 60, borderRadius: '50%', marginTop: -26,
            border: recording ? '3px solid #fff' : 'none',
            background: recording ? '#fff' : RED,
            display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0,
            boxShadow: recording ? 'none' : '0 0 18px rgba(241, 43, 62, 0.55)'
          }}
        >
          {recording
            ? <Square size={20} color={RED} fill={RED} />
            : <Circle size={22} color="#fff" fill="#fff" />}
        </button>
        <button onClick={() => { setConsoleTab('mixer'); setOverlay((cur) => (cur === 'console' ? null : 'console')) }} style={navBtn(overlay === 'console')}>
          <SlidersHorizontal size={21} />
          <span style={navLabel}>Console</span>
        </button>
        <button
          onClick={() => { if (layers.length > 0) { invalidateMix(); setShowTakeModal(true) } }}
          style={navBtn(showTakeModal)}
          disabled={layers.length === 0}
        >
          <Download size={21} />
          <span style={navLabel}>Mix</span>
        </button>
      </div>
    </div>
  )
}