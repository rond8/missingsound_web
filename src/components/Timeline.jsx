import { useState, useEffect, useRef } from 'react'
import {
  Play, Square, Scissors, Copy, Repeat, Trash2, Magnet,
  Volume2, ZoomIn, ZoomOut, MoreVertical
} from 'lucide-react'

// ---------------------------------------------------------------------------
// Timeline — starter multi-track workspace (up to 16 tracks).
//
// Props:
//   tracks  [{ id, name, color, volume (0..1.2), muted, solo }]
//   clips   [{ id, trackId, name, start (sec), duration (sec), offset (sec),
//              gain (0..2), loop (bool), color }]
//   buffers { clipId: AudioBuffer } — decoded audio for audible clips
//   bpm     number (grid + ruler)
//   onChangeClips(nextClips), onChangeTracks(nextTracks) — persist to
//     project_tracks / project_clips (see supabase/schema.sql)
// ---------------------------------------------------------------------------

const TRACK_H = 64

function WaveCanvas({ peaks }) {
  const ref = useRef(null)
  useEffect(() => {
    const canvas = ref.current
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
    g.fillStyle = 'rgba(255,255,255,0.85)'
    peaks.forEach((p, i) => {
      const y1 = ((1 - p.max) / 2) * h
      const y2 = ((1 - p.min) / 2) * h
      g.fillRect(i * bw, y1, Math.max(1, bw * 0.6), Math.max(1, y2 - y1))
    })
  }, [peaks])
  if (!peaks || peaks.length === 0) return null
  return (
    <canvas
      ref={ref}
      style={{ position: 'absolute', left: 4, right: 4, top: 20, bottom: 4, width: 'calc(100% - 8px)', height: 'calc(100% - 24px)', pointerEvents: 'none', opacity: 0.9 }}
    />
  )
}

export default function Timeline({
  tracks = [],
  clips = [],
  buffers = {},
  peaks = {},
  bpm = 100,
  onChangeClips = () => {},
  onChangeTracks = () => {},
  onSelectClip = null,
  onOpenClip = null,
  onOpenTrack = null
}) {
  const [playing, setPlaying] = useState(false)
  const [playhead, setPlayhead] = useState(0)
  const [selectedId, setSelectedId] = useState(null)
  const [snap, setSnap] = useState(true)
  const [pxPerSec, setPxPerSec] = useState(60)
  const [totalSec, setTotalSec] = useState(60)

  const ctxRef = useRef(null)
  const masterRef = useRef(null)
  const sourcesRef = useRef([])
  const rafRef = useRef(null)
  const startCtxTime = useRef(0)
  const startOffset = useRef(0)
  const dragRef = useRef(null)
  const lanesRef = useRef(null)
  const scrubbing = useRef(false)
  const tapRef = useRef({ id: null, t: 0 })

  const beatSec = 60 / bpm
  const snapGrid = beatSec / 2 // 8th notes
  const selected = clips.find((c) => c.id === selectedId)

  function snapT(t) {
    if (!snap) return Math.max(0, t)
    return Math.max(0, Math.round(t / snapGrid) * snapGrid)
  }

  function audibleTracks() {
    const anySolo = tracks.some((t) => t.solo)
    return new Set(
      tracks.filter((t) => !t.muted && (!anySolo || t.solo)).map((t) => t.id)
    )
  }

  // ---- Transport ------------------------------------------------------------
  function ensureCtx() {
    if (!ctxRef.current) {
      const AC = window.AudioContext || window.webkitAudioContext
      ctxRef.current = new AC()
      masterRef.current = ctxRef.current.createGain()
      masterRef.current.gain.value = 0.9
      masterRef.current.connect(ctxRef.current.destination)
    }
    if (ctxRef.current.state === 'suspended') ctxRef.current.resume()
    return ctxRef.current
  }

  function stopSources() {
    sourcesRef.current.forEach((s) => {
      try { s.stop() } catch { /* already stopped */ }
      try { s.disconnect() } catch { /* noop */ }
    })
    sourcesRef.current = []
  }

  function play(fromSec = playhead) {
    const ctx = ensureCtx()
    stopSources()
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    const audible = audibleTracks()
    const t0 = ctx.currentTime + 0.05
    startCtxTime.current = t0
    startOffset.current = fromSec

    clips.forEach((clip) => {
      const buf = buffers[clip.id]
      if (!buf || !audible.has(clip.trackId)) return
      const track = tracks.find((t) => t.id === clip.trackId)
      const repeats = clip.loop
        ? Math.max(1, Math.ceil((totalSec - clip.start) / clip.duration))
        : 1
      for (let r = 0; r < repeats; r++) {
        const at = clip.start + r * clip.duration
        if (at + clip.duration < fromSec) continue
        const skip = Math.max(0, fromSec - at)
        const src = ctx.createBufferSource()
        src.buffer = buf
        const g = ctx.createGain()
        g.gain.value = (clip.gain ?? 1) * (track?.volume ?? 0.8)
        src.connect(g)
        g.connect(masterRef.current)
        try {
          src.start(t0 + Math.max(0, at - fromSec), (clip.offset || 0) + skip, clip.duration - skip)
          sourcesRef.current.push(src)
        } catch (e) { console.error('clip start failed', e) }
      }
    })

    const tick = () => {
      setPlayhead(startOffset.current + (ctx.currentTime - startCtxTime.current))
      rafRef.current = requestAnimationFrame(tick)
    }
    tick()
    setPlaying(true)
  }

  function stop() {
    stopSources()
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    rafRef.current = null
    if (ctxRef.current) setPlayhead(startOffset.current + (ctxRef.current.currentTime - startCtxTime.current))
    setPlaying(false)
  }

  // Scrub: drag the ruler or playhead handle to move the playhead
  function scrubTo(clientX) {
    const el = lanesRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const sec = Math.max(0, Math.min(totalSec, (clientX - rect.left) / pxPerSec))
    setPlayhead(sec)
    return sec
  }

  function onScrubStart(e) {
    if (e.button !== undefined && e.button !== 0) return
    scrubbing.current = true
    e.currentTarget.setPointerCapture?.(e.pointerId)
    scrubTo(e.clientX)
  }

  function onScrubMove(e) {
    if (!scrubbing.current) return
    scrubTo(e.clientX)
  }

  function onScrubEnd(e) {
    if (!scrubbing.current) return
    scrubbing.current = false
    const sec = scrubTo(e.clientX)
    // If playing, jump playback to the new spot
    if (playing && sec !== undefined) play(sec)
  }

  useEffect(() => () => {
    stopSources()
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    ctxRef.current?.close().catch(() => {})
  }, [])

  // ---- Clip editing -----------------------------------------------------------
  function updateClip(id, patch) {
    onChangeClips(clips.map((c) => (c.id === id ? { ...c, ...patch } : c)))
  }

  function deleteSelected() {
    if (!selectedId) return
    onChangeClips(clips.filter((c) => c.id !== selectedId))
    setSelectedId(null)
  }

  function duplicateSelected() {
    if (!selected) return
    const copy = {
      ...selected,
      id: `c-${Date.now()}`,
      name: `${selected.name} copy`,
      start: snapT(selected.start + selected.duration)
    }
    onChangeClips([...clips, copy])
    setSelectedId(copy.id)
  }

  function splitSelected() {
    if (!selected) return
    const at = playhead - selected.start
    if (at <= 0.1 || at >= selected.duration - 0.1) return
    const a = { ...selected, duration: at }
    const b = {
      ...selected,
      id: `c-${Date.now()}`,
      start: selected.start + at,
      offset: (selected.offset || 0) + at,
      duration: selected.duration - at
    }
    onChangeClips([...clips.filter((c) => c.id !== selected.id), a, b])
    setSelectedId(b.id)
  }

  function toggleLoop() {
    if (!selected) return
    updateClip(selected.id, { loop: !selected.loop })
  }

  // Pointer drag: move body, trim edges; tap = select, double-tap = open
  function onClipPointerDown(e, clip, mode) {
    if (e.button !== undefined && e.button !== 0) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    setSelectedId(clip.id)
    if (onSelectClip) onSelectClip(clip)
    const startX = e.clientX
    const startY = e.clientY
    const startT = Date.now()
    const orig = { ...clip }
    dragRef.current = { id: clip.id, mode, startX, orig, moved: false }

    const onMove = (ev) => {
      const d = dragRef.current
      if (!d) return
      if (Math.abs(ev.clientX - d.startX) > 6 || Math.abs((ev.clientY || 0) - (d.startY || 0)) > 6) d.moved = true
      const dt = (ev.clientX - d.startX) / pxPerSec
      if (d.mode === 'move') {
        updateClip(d.id, { start: snapT(Math.max(0, d.orig.start + dt)) })
      } else if (d.mode === 'left') {
        const ns = Math.max(0, Math.min(d.orig.start + d.orig.duration - 0.1, d.orig.start + dt))
        const delta = ns - d.orig.start
        updateClip(d.id, { start: snapT(ns), offset: Math.max(0, (d.orig.offset || 0) + delta), duration: d.orig.duration - delta })
      } else {
        updateClip(d.id, { duration: Math.max(0.2, d.orig.duration + dt) })
      }
    }
    const onUp = () => {
      const d = dragRef.current
      if (d && !d.moved) {
        const now = Date.now()
        if (tapRef.current.id === d.id && now - tapRef.current.t < 350) {
          tapRef.current = { id: null, t: 0 }
          if (onOpenClip) onOpenClip(d.orig)
        } else {
          tapRef.current = { id: d.id, t: now }
        }
      }
      dragRef.current = null
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  function toggleMute(id) {
    onChangeTracks(tracks.map((t) => (t.id === id ? { ...t, muted: !t.muted } : t)))
  }

  function toggleSolo(id) {
    onChangeTracks(tracks.map((t) => (t.id === id ? { ...t, solo: !t.solo } : t)))
  }

  function setTrackVol(id, v) {
    onChangeTracks(tracks.map((t) => (t.id === id ? { ...t, volume: v } : t)))
  }

  // ---- Render ------------------------------------------------------------------
  const rulerMarks = []
  for (let s = 0; s <= totalSec; s += beatSec * 2) rulerMarks.push(s)

  return (
    <div style={{ background: '#141210', border: '1px solid var(--line-strong)', borderRadius: 20, overflow: 'hidden' }}>
      {/* Toolbar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', borderBottom: '1px solid var(--line)', flexWrap: 'wrap' }}>
        <button
          className="btn btn-primary"
          style={{ width: 42, height: 42, borderRadius: '50%', padding: 0 }}
          onClick={() => (playing ? stop() : play())}
        >
          {playing ? <Square size={16} /> : <Play size={16} style={{ marginLeft: 2 }} />}
        </button>
        <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 800, fontSize: 13, minWidth: 64 }}>
          {Math.floor(playhead / 60)}:{String(Math.floor(playhead % 60)).padStart(2, '0')}
        </span>
        <span style={{ width: 1, height: 24, background: 'var(--line)' }} />
        <button className="btn btn-ghost" title="Split selected at playhead" disabled={!selected} onClick={splitSelected}><Scissors size={16} /></button>
        <button className="btn btn-ghost" title="Duplicate selected" disabled={!selected} onClick={duplicateSelected}><Copy size={16} /></button>
        <button className="btn btn-ghost" title="Loop selected" disabled={!selected} onClick={toggleLoop} style={{ color: selected?.loop ? 'var(--amber)' : undefined }}>
          <Repeat size={16} />
        </button>
        <button className="btn btn-ghost" title="Delete selected" disabled={!selected} onClick={deleteSelected} style={{ color: 'var(--venue-red)' }}>
          <Trash2 size={16} />
        </button>
        <span style={{ flex: 1 }} />
        <button className={`chip${snap ? ' selected' : ''}`} onClick={() => setSnap((v) => !v)} title="Snap to grid">
          <Magnet size={12} /> Grid
        </button>
        <button className="btn btn-ghost" onClick={() => setPxPerSec((v) => Math.max(24, v - 12))}><ZoomOut size={15} /></button>
        <button className="btn btn-ghost" onClick={() => setPxPerSec((v) => Math.min(160, v + 12))}><ZoomIn size={15} /></button>
        <button className="btn btn-ghost" onClick={() => setTotalSec((v) => v + 30)} style={{ fontSize: 12 }}>+30s</button>
      </div>

      <div style={{ display: 'flex', overflowX: 'auto' }}>
        {/* Track headers */}
        <div style={{ width: 148, flexShrink: 0, borderRight: '1px solid var(--line)' }}>
          <div style={{ height: 28, borderBottom: '1px solid var(--line)', fontSize: 10, fontWeight: 900, letterSpacing: 1, opacity: 0.5, display: 'flex', alignItems: 'center', padding: '0 10px' }}>
            {tracks.length}/16 TRACKS
          </div>
          {tracks.map((t) => (
            <div key={t.id} style={{ height: TRACK_H, borderBottom: '1px solid var(--line)', padding: '6px 8px', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 4, background: 'rgba(255,255,255,0.02)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 8, height: 8, borderRadius: 2, background: t.color || 'var(--amber)', flexShrink: 0 }} />
                <span style={{ fontSize: 11, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>{t.name}</span>
                {onOpenTrack && (
                  <button onClick={() => onOpenTrack(t)} title="Track options" style={{ background: 'none', border: 'none', color: 'var(--paper)', opacity: 0.7, cursor: 'pointer', padding: 2, display: 'flex' }}>
                    <MoreVertical size={14} />
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <button onClick={() => toggleMute(t.id)} style={{ fontSize: 9, fontWeight: 900, width: 22, height: 18, borderRadius: 4, border: '1px solid var(--line-strong)', background: t.muted ? '#ff4d4d' : 'transparent', color: t.muted ? '#000' : 'var(--paper)', cursor: 'pointer' }}>M</button>
                <button onClick={() => toggleSolo(t.id)} style={{ fontSize: 9, fontWeight: 900, width: 22, height: 18, borderRadius: 4, border: '1px solid var(--line-strong)', background: t.solo ? 'var(--amber)' : 'transparent', color: t.solo ? '#000' : 'var(--paper)', cursor: 'pointer' }}>S</button>
                <Volume2 size={11} style={{ opacity: 0.5 }} />
                <input type="range" min={0} max={120} value={Math.round((t.volume ?? 0.8) * 100)} onChange={(e) => setTrackVol(t.id, Number(e.target.value) / 100)} style={{ flex: 1, minWidth: 0, accentColor: 'var(--amber)', height: 14 }} />
              </div>
            </div>
          ))}
        </div>

        {/* Lanes */}
        <div ref={lanesRef} style={{ flex: 1, minWidth: totalSec * pxPerSec, position: 'relative' }}>
          {/* Ruler — drag to scrub */}
          <div
            style={{ height: 28, borderBottom: '1px solid var(--line)', position: 'relative', background: 'rgba(255,255,255,0.02)', cursor: 'ew-resize', touchAction: 'none' }}
            onPointerDown={onScrubStart}
            onPointerMove={onScrubMove}
            onPointerUp={onScrubEnd}
            onPointerCancel={onScrubEnd}
          >
            {rulerMarks.map((s) => (
              <span key={s} style={{ position: 'absolute', left: s * pxPerSec + 4, top: 5, fontSize: 9, opacity: 0.5, fontVariantNumeric: 'tabular-nums' }}>
                {Math.floor(s / 60)}:{String(Math.floor(s % 60)).padStart(2, '0')}
              </span>
            ))}
            {/* Grid */}
            {Array.from({ length: Math.floor(totalSec / snapGrid) }, (_, i) => (
              <div key={i} style={{ position: 'absolute', left: i * snapGrid * pxPerSec, top: 0, bottom: 0, width: 1, background: i % 2 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.03)' }} />
            ))}
          </div>

          {tracks.map((t) => (
            <div key={t.id} style={{ height: TRACK_H, borderBottom: '1px solid var(--line)', position: 'relative' }}>
              {clips.filter((c) => c.trackId === t.id).map((c) => {
                const left = c.start * pxPerSec
                const width = Math.max(14, c.duration * pxPerSec)
                const isSel = c.id === selectedId
                return (
                  <div
                    key={c.id}
                    onPointerDown={(e) => onClipPointerDown(e, c, 'move')}
                    style={{
                      position: 'absolute', left, top: 8, height: TRACK_H - 16, width,
                      borderRadius: 8, cursor: 'grab', overflow: 'hidden',
                      background: c.color || 'rgba(242, 169, 59, 0.25)',
                      border: isSel ? '2px solid #fff' : '1px solid rgba(255,255,255,0.25)',
                      touchAction: 'none'
                    }}
                  >
                    <div style={{ fontSize: 10, fontWeight: 800, padding: '3px 8px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', pointerEvents: 'none', position: 'relative', zIndex: 1 }}>
                      {c.name}{c.loop ? ' ⟳' : ''}
                    </div>
                    <WaveCanvas peaks={peaks[c.id]} />
                    {/* Trim handles */}
                    <div
                      onPointerDown={(e) => onClipPointerDown(e, c, 'left')}
                      style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 12, cursor: 'ew-resize', background: 'rgba(255,255,255,0.18)' }}
                    />
                    <div
                      onPointerDown={(e) => onClipPointerDown(e, c, 'right')}
                      style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 12, cursor: 'ew-resize', background: 'rgba(255,255,255,0.18)' }}
                    />
                  </div>
                )
              })}
            </div>
          ))}

          {/* Playhead — drag the knob to scrub */}
          <div style={{ position: 'absolute', top: 0, bottom: 0, left: playhead * pxPerSec, width: 2, background: '#f12b3e', zIndex: 5, pointerEvents: 'none' }} />
          <div
            onPointerDown={(e) => { e.stopPropagation(); onScrubStart(e) }}
            onPointerMove={onScrubMove}
            onPointerUp={onScrubEnd}
            onPointerCancel={onScrubEnd}
            title="Drag to scrub"
            style={{
              position: 'absolute', top: 0, left: playhead * pxPerSec - 13, width: 26, height: 30,
              zIndex: 6, cursor: 'ew-resize', touchAction: 'none',
              display: 'flex', alignItems: 'flex-start', justifyContent: 'center'
            }}
          >
            <div style={{ width: 16, height: 16, borderRadius: '50%', background: '#f12b3e', border: '2px solid #fff', boxShadow: '0 2px 8px rgba(0,0,0,0.5)', marginTop: 2 }} />
          </div>
        </div>
      </div>
    </div>
  )
}
