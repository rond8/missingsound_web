import { useNavigate } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { useState } from 'react'

const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
const STRINGS = [4, 9, 2, 7, 11, 4]
const MIDI = [40, 45, 50, 55, 59, 64]
const INTERVALS = { 0: 'Root', 1: '♭2', 2: '2', 3: '♭3', 4: '3', 5: '4', 6: '♭5', 7: '5', 8: '♯5', 9: '6', 10: '♭7', 11: '7' }
const TYPES = [
  { id: 'maj', label: 'Major', sym: '', iv: [0, 4, 7], E: [0, 2, 2, 1, 0, 0], A: [-1, 0, 2, 2, 2, 0], al: ['', 'maj', 'M', 'major'] },
  { id: 'min', label: 'Minor', sym: 'm', iv: [0, 3, 7], E: [0, 2, 2, 0, 0, 0], A: [-1, 0, 2, 2, 1, 0], al: ['m', 'min', '-', 'minor'] },
  { id: '7', label: '7', sym: '7', iv: [0, 4, 7, 10], E: [0, 2, 0, 1, 0, 0], A: [-1, 0, 2, 0, 2, 0], al: ['7', 'dom7'] },
  { id: 'maj7', label: 'Maj7', sym: 'maj7', iv: [0, 4, 7, 11], E: [0, 2, 1, 1, 0, 0], A: [-1, 0, 2, 1, 2, 0], al: ['maj7', 'M7', 'Δ', 'Δ7'] },
  { id: 'm7', label: 'm7', sym: 'm7', iv: [0, 3, 7, 10], E: [0, 2, 0, 0, 0, 0], A: [-1, 0, 2, 0, 1, 0], al: ['m7', 'min7', '-7'] },
  { id: '6', label: '6', sym: '6', iv: [0, 4, 7, 9], E: [0, 2, 2, 1, 2, 0], A: [-1, 0, 2, 2, 2, 2], al: ['6'] },
  { id: 'm6', label: 'm6', sym: 'm6', iv: [0, 3, 7, 9], E: [0, 2, 2, 0, 2, 0], A: [-1, 0, 2, 2, 1, 2], al: ['m6'] },
  { id: 'sus2', label: 'sus2', sym: 'sus2', iv: [0, 2, 7], E: [0, 2, 4, 4, 0, 0], A: [-1, 0, 2, 2, 0, 0], al: ['sus2'] },
  { id: 'sus4', label: 'sus4', sym: 'sus4', iv: [0, 5, 7], E: [0, 2, 2, 2, 0, 0], A: [-1, 0, 2, 2, 3, 0], al: ['sus4', 'sus'] },
  { id: 'dim', label: 'dim', sym: 'dim', iv: [0, 3, 6], E: [0, 1, 2, 0, -1, -1], A: [-1, 0, 1, 2, 1, -1], al: ['dim', '°', 'o'] },
  { id: 'aug', label: 'aug', sym: 'aug', iv: [0, 4, 8], E: [0, 3, 2, 1, 1, 0], A: [-1, 0, 3, 2, 2, 1], al: ['aug', '+'] },
  { id: 'm7b5', label: 'm7♭5', sym: 'm7♭5', iv: [0, 3, 6, 10], E: [0, 1, 0, 0, -1, -1], A: [-1, 0, 1, 0, 1, -1], al: ['m7b5', 'm7♭5', 'ø'] },
  { id: '5', label: 'Power (5)', sym: '5', iv: [0, 7], E: [0, 2, 2, -1, -1, -1], A: [-1, 0, 2, 2, -1, -1], al: ['5'] }
]
const OPEN = {
  '0|maj': [-1, 3, 2, 0, 1, 0], '2|maj': [-1, -1, 0, 2, 3, 2], '4|maj': [0, 2, 2, 1, 0, 0], '7|maj': [3, 2, 0, 0, 0, 3], '9|maj': [-1, 0, 2, 2, 2, 0],
  '9|min': [-1, 0, 2, 2, 1, 0], '2|min': [-1, -1, 0, 2, 3, 1], '4|min': [0, 2, 2, 0, 0, 0],
  '4|7': [0, 2, 0, 1, 0, 0], '9|7': [-1, 0, 2, 0, 2, 0], '2|7': [-1, -1, 0, 2, 1, 2], '7|7': [3, 2, 0, 0, 0, 1], '0|7': [-1, 3, 2, 3, 1, 0], '11|7': [-1, 2, 1, 2, 0, 2],
  '0|maj7': [-1, 3, 2, 0, 0, 0], '5|maj7': [-1, -1, 3, 2, 1, 0], '9|maj7': [-1, 0, 2, 1, 2, 0], '2|maj7': [-1, -1, 0, 2, 2, 2],
  '4|m7': [0, 2, 0, 0, 0, 0], '9|m7': [-1, 0, 2, 0, 1, 0], '2|m7': [-1, -1, 0, 2, 1, 1],
  '9|sus2': [-1, 0, 2, 2, 0, 0], '9|sus4': [-1, 0, 2, 2, 3, 0], '2|sus2': [-1, -1, 0, 2, 3, 0], '2|sus4': [-1, -1, 0, 2, 3, 3], '4|sus4': [0, 2, 2, 2, 0, 0]
}
const typeById = (id) => TYPES.find((type) => type.id === id)

function voicings(root, typeId) {
  const type = typeById(typeId), found = [], seen = new Set()
  const add = (frets, label) => { const key = frets.join(','); if (!seen.has(key)) { seen.add(key); found.push({ frets, label }) } }
  if (OPEN[`${root}|${typeId}`]) add(OPEN[`${root}|${typeId}`], 'Open')
  if (type.E) { const fret = (root - 4 + 12) % 12; add(type.E.map((n) => n < 0 ? -1 : n + fret), fret ? `Barre · fret ${fret}` : 'Open shape') }
  if (type.A) { const fret = (root - 9 + 12) % 12; add(type.A.map((n) => n < 0 ? -1 : n + fret), fret ? `Barre · fret ${fret}` : 'Open shape') }
  const lowestFret = (shape) => { const positive = shape.frets.filter((n) => n > 0); return positive.length ? Math.min(...positive) : 0 }
  return found.sort((a, b) => lowestFret(a) - lowestFret(b))
}
function parseChord(input) {
  const match = input.trim().match(/^([A-Ga-g])([#b♯♭]?)(.*)$/)
  if (!match) return null
  const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[match[1].toUpperCase()]
  const alter = ['#', '♯'].includes(match[2]) ? 1 : ['b', '♭'].includes(match[2]) ? -1 : 0
  const suffix = match[3].trim()
  const type = TYPES.find((item) => item.al.includes(suffix))
  return type ? { root: (base + alter + 12) % 12, type: type.id } : null
}

function ChordDiagram({ frets }) {
  const xs = [20, 36, 52, 68, 84, 100], top = 34, fh = 20
  const positive = frets.filter((f) => f > 0), min = positive.length ? Math.min(...positive) : 1, max = positive.length ? Math.max(...positive) : 1
  const start = max <= 5 ? 1 : min
  return <svg viewBox="0 0 130 150" role="img" aria-label={`Guitar fingering ${frets.map((f) => f < 0 ? 'muted' : f === 0 ? 'open' : f).join(', ')}`} style={{ width: '100%', maxWidth: 130, height: 'auto' }}>
    {Array.from({ length: 6 }, (_, i) => <line key={`h${i}`} x1="20" x2="100" y1={top + i * fh} y2={top + i * fh} stroke="var(--line-strong)" />)}
    {xs.map((x) => <line key={x} x1={x} x2={x} y1={top} y2={top + 5 * fh} stroke="var(--paper)" opacity=".5" />)}
    {start === 1 ? <line x1="20" x2="100" y1={top} y2={top} stroke="var(--paper)" strokeWidth="4" /> : <text x="108" y={top + fh / 2 + 4} fill="var(--paper)" fontSize="11">{start}fr</text>}
    {frets.map((f, i) => f < 0 ? <text key={i} x={xs[i]} y="25" textAnchor="middle" fill="var(--paper)" fontSize="13">×</text> : f === 0 ? <circle key={i} cx={xs[i]} cy="21" r="4" fill="none" stroke="var(--paper)" strokeWidth="1.5" /> : <circle key={i} cx={xs[i]} cy={top + (f - start + .5) * fh} r="7" fill="var(--amber)" />)}
  </svg>
}

function Piano({ tones, root }) {
  const whites = [0, 2, 4, 5, 7, 9, 11], blacks = [[1, 0], [3, 1], [6, 3], [8, 4], [10, 5]], width = 22, height = 82
  const fill = (note) => note === root ? 'var(--amber)' : tones.includes(note) ? 'var(--venue-red)' : 'var(--paper)'
  return <svg viewBox={`0 0 ${width * 14} ${height}`} style={{ minWidth: 300, width: '100%', maxWidth: 520, height: 'auto' }} aria-label="Piano notes in this chord">
    {Array.from({ length: 2 }, (_, octave) => whites.map((note, i) => <rect key={`w${octave}-${i}`} x={(octave * 7 + i) * width} y="0" width={width} height={height} fill={fill(note)} stroke="var(--bg)" strokeWidth="1.5" rx="2" />))}
    {Array.from({ length: 2 }, (_, octave) => blacks.map(([note, after], i) => <rect key={`b${octave}-${i}`} x={(octave * 7 + after + 1) * width - 7} y="0" width="14" height="50" fill={tones.includes(note) ? (note === root ? 'var(--amber)' : 'var(--venue-red)') : 'var(--bg)'} stroke="var(--bg)" rx="2" />))}
  </svg>
}

function playShape(frets) {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext
  if (!AudioContextClass) return
  const context = new AudioContextClass(), now = context.currentTime
  let noteIndex = 0
  frets.forEach((fret, string) => {
    if (fret < 0) return
    const frequency = 440 * Math.pow(2, (MIDI[string] + fret - 69) / 12)
    const oscillator = context.createOscillator(), gain = context.createGain(), start = now + noteIndex++ * .05
    oscillator.type = 'triangle'; oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(0, start); gain.gain.linearRampToValueAtTime(.22, start + .01); gain.gain.exponentialRampToValueAtTime(.0001, start + 1.8)
    oscillator.connect(gain); gain.connect(context.destination); oscillator.start(start); oscillator.stop(start + 1.9)
  })
  window.setTimeout(() => context.close(), 2200)
}

export default function ChordsLibrary() {
  const navigate = useNavigate()
  const [root, setRoot] = useState(0)
  const [type, setType] = useState('maj')
  const [flat, setFlat] = useState(false)
  const [query, setQuery] = useState('')
  const names = flat ? FLAT : SHARP
  const selectedType = typeById(type)
  const tones = selectedType.iv.map((interval) => (root + interval) % 12)
  const chordVoicings = voicings(root, type)

  function changeSearch(value) {
    setQuery(value)
    const match = parseChord(value)
    if (match) { setRoot(match.root); setType(match.type); if (/[b♭]/.test(value.slice(1, 2))) setFlat(true); if (/[#♯]/.test(value.slice(1, 2))) setFlat(false) }
  }

  return <div className="app-screen">
    <div className="section-title"><div style={{ display: 'flex', alignItems: 'center', gap: 12 }}><button className="btn btn-ghost" onClick={() => navigate(-1)} style={{ padding: 4 }}><ChevronLeft size={24} /></button><div><span className="eyebrow">Musician toolkit</span><h2>Chords Library</h2></div></div></div>
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10 }}><input className="input" value={query} onChange={(e) => changeSearch(e.target.value)} placeholder="Search a chord… e.g. Am7, F#m, Bbmaj7" aria-label="Search chord" />{['#', '♭'].map((accidental, index) => <button key={accidental} className={`chip${flat === (index === 1) ? ' selected' : ''}`} onClick={() => setFlat(index === 1)} aria-label={`Use ${index ? 'flat' : 'sharp'} note names`}>{accidental}</button>)}</div>
    <div className="chip-select" style={{ flexWrap: 'wrap', marginBottom: 8 }}>{names.map((note, index) => <button key={note} className={`chip${root === index ? ' selected' : ''}`} onClick={() => setRoot(index)} style={{ minWidth: 42, justifyContent: 'center' }}>{note}</button>)}</div>
    <div className="chip-select" style={{ flexWrap: 'wrap', marginBottom: 14 }}>{TYPES.map((item) => <button key={item.id} className={`chip${type === item.id ? ' selected' : ''}`} onClick={() => setType(item.id)}>{item.label}</button>)}</div>
    <section style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 18, padding: 18, marginBottom: 14 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}><h2 style={{ margin: 0, fontSize: 32 }}>{names[root]}{selectedType.sym}</h2><span className="field-hint">{selectedType.label}{type === '5' ? '' : ' chord'}</span></div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '12px 0' }}>{selectedType.iv.map((interval) => <div key={interval} style={{ minWidth: 54, borderRadius: 10, padding: 8, textAlign: 'center', background: interval === 0 ? 'rgba(242,169,59,.18)' : 'rgba(0,0,0,.2)', border: `1px solid ${interval === 0 ? 'var(--amber)' : 'var(--line-strong)'}` }}><strong style={{ display: 'block', fontSize: 18 }}>{names[(root + interval) % 12]}</strong><small className="field-hint">{INTERVALS[interval]}</small></div>)}</div>
      <h3 style={{ margin: '18px 0 10px', fontSize: 13, letterSpacing: 1, textTransform: 'uppercase', color: 'var(--amber)' }}>Guitar voicings</h3>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(145px, 1fr))', gap: 10 }}>{chordVoicings.map((item, index) => <div key={`${item.label}-${index}`} style={{ background: 'rgba(0,0,0,.2)', border: '1px solid var(--line-strong)', borderRadius: 12, padding: 10, textAlign: 'center' }}><ChordDiagram frets={item.frets} /><div className="field-hint" style={{ margin: '2px 0 8px' }}>{item.label}</div><button className="btn btn-primary" onClick={() => playShape(item.frets)} style={{ padding: '6px 14px', fontSize: 12 }}>▶ Play</button></div>)}</div>
      <h3 style={{ margin: '20px 0 10px', fontSize: 13, letterSpacing: 1, textTransform: 'uppercase', color: 'var(--amber)' }}>Piano notes</h3><div style={{ overflowX: 'auto' }}><Piano tones={tones} root={root} /></div>
    </section>
    <section style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 18, padding: 16 }}><h3 style={{ margin: '0 0 12px', fontSize: 13, letterSpacing: 1, textTransform: 'uppercase', color: 'var(--amber)' }}>All {names[root]} chords</h3><div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(105px, 1fr))', gap: 8 }}>{TYPES.map((item) => { const first = voicings(root, item.id)[0]; return <button key={item.id} type="button" onClick={() => { setType(item.id); window.scrollTo({ top: 0, behavior: 'smooth' }) }} className={`chip${item.id === type ? ' selected' : ''}`} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: 10 }}><strong>{names[root]}{item.sym}</strong>{first && <ChordDiagram frets={first.frets} />}</button> })}</div></section>
  </div>
}
