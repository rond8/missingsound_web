import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Camera, X, Mic2 } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { supabase } from '../lib/supabaseClient'

export default function NewBeat() {
  const navigate = useNavigate()
  const { session, profile, postBeat } = useApp()
  const [title, setTitle] = useState('')
  const [genre, setGenre] = useState('')
  const [bpm, setBpm] = useState('')
  const [mood, setMood] = useState('')
  const [priceLease, setPriceLease] = useState('')
  const [priceExclusive, setPriceExclusive] = useState('')
  const [audio, setAudio] = useState(null)
  const [audioUrl, setAudioUrl] = useState(null)
  const [cover, setCover] = useState(null)
  const [coverUrl, setCoverUrl] = useState(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  const canSubmit = title.trim().length >= 3

  function pickFile(e, kind) {
    const file = e.target.files?.[0]
    if (!file) return
    const maxMB = kind === 'audio' ? 25 : 10
    if (kind === 'audio' && !file.type.startsWith('audio/')) {
      setError('Please choose an audio file.')
      return
    }
    if (kind === 'cover' && !file.type.startsWith('image/')) {
      setError('Please choose an image file.')
      return
    }
    if (file.size > maxMB * 1024 * 1024) {
      setError(`File is too large (max ${maxMB}MB).`)
      return
    }
    const url = URL.createObjectURL(file)
    if (kind === 'audio') { setAudio(file); setAudioUrl(url); setError('') }
    else { setCover(file); setCoverUrl(url); setError('') }
  }

  function removeFile(kind) {
    if (kind === 'audio') { URL.revokeObjectURL(audioUrl); setAudio(null); setAudioUrl(null) }
    else { URL.revokeObjectURL(coverUrl); setCover(null); setCoverUrl(null) }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!canSubmit || pending) return
    setPending(true)
    setError('')
    try {
      let publicAudio = null
      let publicCover = null
      if (audio) {
        const ext = (audio.name.split('.').pop() || 'mp3').toLowerCase()
        const path = `${session.user.id}/beat_${Date.now()}.${ext}`
        const { error: upErr } = await supabase.storage.from('samples').upload(path, audio)
        if (upErr) throw upErr
        const { data } = supabase.storage.from('samples').getPublicUrl(path)
        publicAudio = data.publicUrl
      }
      if (cover) {
        const ext = (cover.name.split('.').pop() || 'jpg').toLowerCase()
        const path = `${session.user.id}/beat_cover_${Date.now()}.${ext}`
        const { error: upErr } = await supabase.storage.from('samples').upload(path, cover)
        if (upErr) throw upErr
        const { data } = supabase.storage.from('samples').getPublicUrl(path)
        publicCover = data.publicUrl
      }
      const id = await postBeat({
        title: title.trim(),
        genre: genre.trim(),
        bpm: bpm.trim(),
        mood: mood.trim(),
        priceLease: priceLease.trim(),
        priceExclusive: priceExclusive.trim(),
        audioUrl: publicAudio,
        coverUrl: publicCover
      })
      if (!id) throw new Error('Could not post beat. Please try again.')
      navigate(`/beats/${id}`)
    } catch (err) {
      console.error(err)
      setError(err.message || 'Something went wrong.')
      setPending(false)
    }
  }

  return (
    <div className="app-screen">
      <span className="eyebrow">Upload beat</span>
      <h2 style={{ fontSize: 26, margin: '8px 0 20px' }}>New instrumental</h2>

      <form onSubmit={handleSubmit}>
        <div className="field">
          <label>Beat title</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Midnight OPM Type Beat" />
        </div>

        <div className="field">
          <label>Genre</label>
          <input value={genre} onChange={(e) => setGenre(e.target.value)} placeholder="e.g. OPM Hip Hop, R&B, Pop" />
        </div>

        <div className="field">
          <label>BPM (optional)</label>
          <input value={bpm} onChange={(e) => setBpm(e.target.value.replace(/[^\d]/g, ''))} placeholder="92" inputMode="numeric" />
        </div>

        <div className="field">
          <label>Mood / vibe (optional)</label>
          <input value={mood} onChange={(e) => setMood(e.target.value)} placeholder="e.g. Chill, Dark, Upbeat" />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
          <div className="field">
            <label>Lease price (₱)</label>
            <input value={priceLease} onChange={(e) => setPriceLease(e.target.value.replace(/[^\d]/g, ''))} placeholder="1500" inputMode="numeric" />
          </div>
          <div className="field">
            <label>Exclusive price (₱)</label>
            <input value={priceExclusive} onChange={(e) => setPriceExclusive(e.target.value.replace(/[^\d]/g, ''))} placeholder="8000" inputMode="numeric" />
          </div>
        </div>

        <div className="field">
          <label>Audio preview (MP3 / WAV)</label>
          {audioUrl ? (
            <div style={{ position: 'relative', borderRadius: 12, overflow: 'hidden', border: '1px solid var(--line-strong)' }}>
              <audio controls style={{ width: '100%', display: 'block' }} src={audioUrl} />
              <button
                type="button"
                className="btn btn-ghost"
                style={{ position: 'absolute', top: 8, right: 8, background: 'rgba(0,0,0,.6)', borderRadius: '50%', padding: 8 }}
                onClick={() => removeFile('audio')}
              >
                <X size={16} />
              </button>
            </div>
          ) : (
            <label className="btn btn-outline btn-block" style={{ cursor: 'pointer' }}>
              <Mic2 size={16} /> Choose audio file
              <input type="file" accept="audio/*" style={{ display: 'none' }} onChange={(e) => pickFile(e, 'audio')} />
            </label>
          )}
        </div>

        <div className="field">
          <label>Cover art (optional)</label>
          {coverUrl ? (
            <div style={{ position: 'relative', borderRadius: 12, overflow: 'hidden', border: '1px solid var(--line-strong)', width: 140, height: 140 }}>
              <img src={coverUrl} alt="Cover" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              <button
                type="button"
                className="btn btn-ghost"
                style={{ position: 'absolute', top: 8, right: 8, background: 'rgba(0,0,0,.6)', borderRadius: '50%', padding: 6 }}
                onClick={() => removeFile('cover')}
              >
                <X size={14} />
              </button>
            </div>
          ) : (
            <label className="btn btn-outline btn-block" style={{ cursor: 'pointer' }}>
              <Camera size={16} /> Choose cover art
              <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => pickFile(e, 'cover')} />
            </label>
          )}
        </div>

        <button type="submit" className="btn btn-primary btn-block" disabled={!canSubmit || pending}>
          {pending ? 'Posting…' : 'Post beat'}
        </button>

        {error && <p className="field-hint" style={{ color: 'var(--venue-red)', marginTop: 10 }}>{error}</p>}
        <p className="field-hint" style={{ marginTop: 10, fontSize: 11 }}>
          Buyers contact you directly. Agree on lease vs exclusive rights, then meet up or transfer files privately. No in-app payments.
        </p>
      </form>
    </div>
  )
}
