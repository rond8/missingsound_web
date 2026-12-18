import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, Plus, Search, Pencil, Trash2, Music2, X, Heart } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { supabase } from '../lib/supabaseClient'

const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const FLAT_KEYS = ['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm']
const EMPTY_DRAFT = { title: '', artist: '', key: '', chart: '' }

function rootPc(root) { return (PC[root[0]] + (root[1] === '#' ? 1 : root[1] === 'b' ? -1 : 0) + 12) % 12 }
function transposeChord(chord, amount, flat) {
  const match = chord.trim().match(/^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/)
  if (!match) return chord
  const names = flat ? FLAT : SHARP
  const move = (root) => names[(rootPc(root) + amount + 120) % 12]
  return `${move(match[1])}${match[2]}${match[3] ? `/${move(match[3])}` : ''}`
}
function prefersFlat(key, amount) {
  const moved = transposeChord(key || 'C', amount, true)
  return FLAT_KEYS.includes(moved) || (amount === 0 && /^[A-G]b/.test(key || ''))
}
function chordList(chart, amount, flat) {
  return [...new Set((chart.match(/\[[^\]]+\]/g) || []).map((part) => transposeChord(part.slice(1, -1), amount, flat)))]
}

function ChartText({ chart, amount, flat, fontSize }) {
  return <div style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize, lineHeight: 1.8, overflowWrap: 'anywhere' }}>
    {chart.split('\n').map((line, index) => {
      if (/^#/.test(line)) return <div key={index} style={{ color: 'var(--amber)', fontFamily: 'inherit', fontWeight: 800, fontSize: 12, letterSpacing: 1, textTransform: 'uppercase', marginTop: 16 }}>{line.replace(/^#\s*/, '')}</div>
      if (!line.trim()) return <div key={index} style={{ height: 10 }} />
      const pieces = line.split(/(\[[^\]]+\])/)
      let chord = ''
      return <div key={index} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', minHeight: '2.6em' }}>{pieces.map((piece, partIndex) => {
        const match = piece.match(/^\[([^\]]+)\]$/)
        if (match) { chord = transposeChord(match[1], amount, flat); return null }
        if (!piece) return null
        const shown = chord
        chord = ''
        return <span key={partIndex} style={{ display: 'inline-flex', flexDirection: 'column', whiteSpace: 'pre' }}><b style={{ minHeight: '1.3em', paddingRight: '.45em', color: 'var(--amber)' }}>{shown || '\u00a0'}</b><span>{piece}</span></span>
      })}</div>
    })}
  </div>
}

export default function SongChords() {
  const navigate = useNavigate()
  const { session } = useApp()
  const userId = session?.user?.id
  const [songs, setSongs] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [query, setQuery] = useState('')
  const [keyFilter, setKeyFilter] = useState('')
  const [sortBy, setSortBy] = useState('title')
  const [favoriteBusy, setFavoriteBusy] = useState(null)
  const [selected, setSelected] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [draft, setDraft] = useState(EMPTY_DRAFT)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [transpose, setTranspose] = useState(0)
  const [fontSize, setFontSize] = useState(16)
  const [autoScroll, setAutoScroll] = useState(false)
  const [scrollSpeed, setScrollSpeed] = useState(35)
  const scrollRef = useRef(null)

  useEffect(() => {
    let active = true
    Promise.all([
      supabase.from('song_charts').select('id, title, artist, song_key, chart, submitted_by, created_at'),
      supabase.rpc('song_chart_favorite_stats')
    ]).then(([{ data, error }, { data: stats, error: statsError }]) => {
        if (!active) return
        setLoading(false)
        if (error || statsError) setLoadError('Could not load the songbook. Apply the latest Supabase schema and try again.')
        else {
          const byId = new Map((stats || []).map((item) => [item.chart_id, item]))
          setSongs((data || []).map((song) => ({ ...song, favoriteCount: byId.get(song.id)?.favorite_count || 0, isFavorite: byId.get(song.id)?.is_favorite || false })))
        }
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!autoScroll) return undefined
    const timer = setInterval(() => {
      window.scrollBy(0, 1)
      if (window.innerHeight + window.scrollY >= document.body.scrollHeight - 2) setAutoScroll(false)
    }, Number(scrollSpeed))
    return () => clearInterval(timer)
  }, [autoScroll, scrollSpeed])

  const keys = useMemo(() => [...new Set(songs.map((song) => song.song_key).filter(Boolean))].sort(), [songs])
  const filteredSongs = useMemo(() => songs
    .filter((song) => (!keyFilter || song.song_key === keyFilter) && `${song.title} ${song.artist}`.toLowerCase().includes(query.toLowerCase().trim()))
    .sort((a, b) => sortBy === 'favorites' ? b.favoriteCount - a.favoriteCount || a.title.localeCompare(b.title) : a.title.localeCompare(b.title)), [songs, query, keyFilter, sortBy])
  const flat = selected ? prefersFlat(selected.song_key, transpose) : false
  const displayKey = selected?.song_key ? transposeChord(selected.song_key, transpose, flat) : ''

  function openCreate() { setEditing(null); setDraft(EMPTY_DRAFT); setFormError(''); setFormOpen(true) }
  function openEdit(song) { setEditing(song); setDraft({ title: song.title, artist: song.artist, key: song.song_key || '', chart: song.chart }); setFormError(''); setFormOpen(true) }

  async function toggleFavorite(song) {
    if (!userId || favoriteBusy) return
    setFavoriteBusy(song.id)
    const { data: isFavorite, error } = await supabase.rpc('toggle_song_chart_favorite', { p_chart_id: song.id })
    if (error) setLoadError('Could not update favorite. Apply the latest Supabase schema and try again.')
    else {
      const update = (item) => item.id === song.id ? { ...item, isFavorite, favoriteCount: Math.max(0, item.favoriteCount + (isFavorite ? 1 : -1)) } : item
      setSongs((current) => current.map(update))
      setSelected((current) => current ? update(current) : current)
    }
    setFavoriteBusy(null)
  }

  async function saveSong(e) {
    e.preventDefault()
    setFormError('')
    const payload = { title: draft.title.trim(), artist: draft.artist.trim() || 'Unknown', song_key: draft.key.trim() || null, chart: draft.chart.trim() }
    if (!payload.title || !payload.chart) { setFormError('Add a title and chord chart.'); return }
    setSaving(true)
    const result = editing
      ? await supabase.from('song_charts').update(payload).eq('id', editing.id).eq('submitted_by', userId).select('id, title, artist, song_key, chart, submitted_by, created_at').single()
      : await supabase.from('song_charts').insert({ ...payload, submitted_by: userId }).select('id, title, artist, song_key, chart, submitted_by, created_at').single()
    setSaving(false)
    if (result.error) { setFormError(result.error.code === '23505' ? 'That artist and song are already in the library.' : 'Could not save this song.'); return }
    const song = result.data
    const savedSong = { ...song, favoriteCount: editing?.favoriteCount || 0, isFavorite: editing?.isFavorite || false }
    setSongs((current) => editing ? current.map((item) => item.id === song.id ? savedSong : item) : [...current, savedSong].sort((a, b) => a.title.localeCompare(b.title)))
    setSelected(savedSong)
    setTranspose(0)
    setFormOpen(false)
  }

  async function deleteSong(song) {
    if (!window.confirm(`Delete “${song.title}” from the songbook?`)) return
    const { error } = await supabase.from('song_charts').delete().eq('id', song.id).eq('submitted_by', userId)
    if (error) { setLoadError('Could not delete this song.'); return }
    setSongs((current) => current.filter((item) => item.id !== song.id))
    setSelected(null)
  }

  return <div className="app-screen" ref={scrollRef}>
    <div className="section-title">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button className="btn btn-ghost" onClick={() => navigate(-1)} style={{ padding: 4 }}>
          <ChevronLeft size={24} />
        </button>
        <div>
          <span className="eyebrow">Musician toolkit</span>
          <h2>Song Chords</h2>
        </div>
      </div>
      {!selected && (
        <button className="btn btn-primary" onClick={openCreate} style={{ padding: '8px 14px', fontSize: 13, fontWeight: 800, flexShrink: 0 }}>
          <Plus size={16} /> Add song
        </button>
      )}
    </div>
    {!selected ? <>
      <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flex: '1 1 180px', gap: 8, minWidth: 0 }}><Search size={18} style={{ flexShrink: 0, alignSelf: 'center', color: 'var(--amber)' }} /><input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search title or artist" aria-label="Search title or artist" /></div>
        <select className="input" value={keyFilter} onChange={(e) => setKeyFilter(e.target.value)} aria-label="Filter by key" style={{ width: 'auto', minWidth: 110 }}><option value="">All keys</option>{keys.map((key) => <option key={key}>{key}</option>)}</select>
        <select className="input" value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Sort songs" style={{ width: 'auto', minWidth: 145 }}><option value="title">Sort: A–Z</option><option value="favorites">Most favorited</option></select>
      </div>
      {loading && <p className="field-hint">Loading songbook…</p>}{loadError && <p role="alert" className="field-hint">{loadError}</p>}
      {!loading && !loadError && filteredSongs.length === 0 && (
        <div className="empty-state">
          <Music2 size={38} color="var(--amber)" />
          <h3>No songs found</h3>
          <p>Add a chord chart to start your library.</p>
          <button className="btn btn-primary" onClick={openCreate} style={{ marginTop: 8 }}>
            <Plus size={16} /> Add song
          </button>
        </div>
      )}
      <div style={{ display: 'grid', gap: 10 }}>{filteredSongs.map((song) => <div key={song.id} style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 14, padding: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
        <button type="button" onClick={() => { setSelected(song); setTranspose(0); setAutoScroll(false) }} style={{ flex: 1, minWidth: 0, background: 'transparent', border: 0, padding: 4, cursor: 'pointer', color: 'var(--paper)', display: 'flex', alignItems: 'center', textAlign: 'left', gap: 12 }}><Music2 size={20} color="var(--amber)" /><span style={{ flex: 1, minWidth: 0 }}><strong style={{ display: 'block', fontSize: 16 }}>{song.title}</strong><small style={{ opacity: .7 }}>{song.artist}</small></span>{song.song_key && <span className="chip selected">{song.song_key}</span>}</button>
        <button type="button" className="btn btn-ghost" onClick={() => toggleFavorite(song)} disabled={favoriteBusy !== null || !userId} aria-label={song.isFavorite ? 'Remove favorite' : 'Favorite song'} style={{ display: 'flex', flexDirection: 'column', gap: 2, padding: '5px 8px', color: song.isFavorite ? 'var(--venue-red)' : 'var(--paper)', flexShrink: 0 }}><Heart size={19} fill={song.isFavorite ? 'currentColor' : 'none'} /><small>{song.favoriteCount}</small></button>
      </div>)}</div>
    </> : <>
      <button className="btn btn-outline" onClick={() => { setSelected(null); setAutoScroll(false) }} style={{ marginBottom: 10 }}><ChevronLeft size={16} /> Library</button>
      <article style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 18, padding: 16 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}><div style={{ flex: 1 }}><h2 style={{ margin: 0, fontSize: 24 }}>{selected.title}</h2><p className="field-hint" style={{ marginTop: 3 }}>{selected.artist}{displayKey && <> ? Key of {displayKey}</>}</p></div><button type="button" className="btn btn-outline" onClick={() => toggleFavorite(selected)} disabled={favoriteBusy !== null || !userId} style={{ flexShrink: 0, color: selected.isFavorite ? 'var(--venue-red)' : undefined }}><Heart size={16} fill={selected.isFavorite ? 'currentColor' : 'none'} /> {selected.favoriteCount} {selected.isFavorite ? 'Favorited' : 'Favorite'}</button></div>
        <div style={{ position: 'sticky', top: 0, zIndex: 2, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', padding: 8, margin: '12px -4px', background: 'var(--bg)', borderRadius: 12 }}>
          <span className="field-hint">Transpose</span><button className="btn btn-outline" onClick={() => setTranspose((n) => n - 1)}>−</button><strong>{transpose > 0 ? '+' : ''}{transpose}</strong><button className="btn btn-outline" onClick={() => setTranspose((n) => n + 1)}>+</button>
          <button className="btn btn-outline" onClick={() => setFontSize((n) => Math.max(11, n - 2))}>A−</button><button className="btn btn-outline" onClick={() => setFontSize((n) => Math.min(30, n + 2))}>A+</button>
          <button className="btn btn-outline" onClick={() => setAutoScroll((v) => !v)}>{autoScroll ? 'Stop scroll' : 'Auto-scroll'}</button><select className="input" aria-label="Auto-scroll speed" value={scrollSpeed} onChange={(e) => setScrollSpeed(e.target.value)} style={{ width: 'auto', padding: '7px' }}><option value="60">Slow</option><option value="35">Medium</option><option value="18">Fast</option></select>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>{chordList(selected.chart, transpose, flat).map((name) => <span key={name} className="chip selected">{name}</span>)}</div>
        <ChartText chart={selected.chart} amount={transpose} flat={flat} fontSize={fontSize} />
        {selected.submitted_by === userId && <div style={{ display: 'flex', gap: 8, marginTop: 18 }}><button className="btn btn-outline" onClick={() => openEdit(selected)}><Pencil size={15} /> Edit</button><button className="btn btn-ghost" onClick={() => deleteSong(selected)} style={{ color: 'var(--venue-red)' }}><Trash2 size={15} /> Delete</button></div>}
      </article>
    </>}
    {formOpen && (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={editing ? 'Edit song' : 'Add a song'}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 1200,
          background: 'rgba(0, 0, 0, 0.82)',
          backdropFilter: 'blur(6px)',
          WebkitBackdropFilter: 'blur(6px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16
        }}
        onClick={() => setFormOpen(false)}
      >
        <form
          onSubmit={saveSong}
          onClick={(e) => e.stopPropagation()}
          style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--line-strong)',
            borderRadius: 16,
            width: '100%',
            maxWidth: 500,
            maxHeight: '90vh',
            overflowY: 'auto',
            padding: 20,
            boxShadow: '0 20px 50px rgba(0, 0, 0, 0.75)',
            display: 'flex',
            flexDirection: 'column',
            gap: 14
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 6, borderBottom: '1px dashed var(--line-strong)' }}>
            <h3 style={{ margin: 0, fontSize: 20 }}>{editing ? 'Edit song' : 'Add a song'}</h3>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setFormOpen(false)}
              aria-label="Close"
              style={{ padding: 4 }}
            >
              <X size={20} />
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="song-title">Title *</label>
              <input
                id="song-title"
                className="input"
                maxLength={120}
                value={draft.title}
                onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                placeholder="Song title"
                required
              />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="song-artist">Artist</label>
              <input
                id="song-artist"
                className="input"
                maxLength={120}
                value={draft.artist}
                onChange={(e) => setDraft((d) => ({ ...d, artist: e.target.value }))}
                placeholder="Artist or Unknown"
              />
            </div>
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="song-key">Key</label>
            <input
              id="song-key"
              className="input"
              maxLength={12}
              value={draft.key}
              onChange={(e) => setDraft((d) => ({ ...d, key: e.target.value }))}
              placeholder="e.g. G, Am, C#m"
              style={{ maxWidth: 180 }}
            />
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="song-chart">ChordPro Chart *</label>
            <textarea
              id="song-chart"
              className="input"
              rows={5}
              maxLength={12000}
              value={draft.chart}
              onChange={(e) => setDraft((d) => ({ ...d, chart: e.target.value }))}
              placeholder={'# Verse\n[C]Put a chord [Am]before a word\n# Chorus\n[F]Chord-only lines [G]also work'}
              required
              style={{ fontFamily: 'var(--font-mono)', fontSize: 13, lineHeight: 1.45, resize: 'vertical' }}
            />
          </div>

          <p className="field-hint" style={{ fontSize: 11, margin: 0, lineHeight: 1.35 }}>
            Put chords in square brackets before words where they change. Start a line with # for section headers.
          </p>

          {formError && <p role="alert" style={{ color: 'var(--venue-red)', fontSize: 13, margin: 0 }}>{formError}</p>}

          <button className="btn btn-primary btn-block" type="submit" disabled={saving || !userId} style={{ marginTop: 2 }}>
            <Plus size={16} /> {saving ? 'Saving…' : 'Save song'}
          </button>
          {!userId && <p className="field-hint" style={{ textAlign: 'center', margin: 0 }}>Sign in to add songs.</p>}
        </form>
      </div>
    )}
  </div>
}
