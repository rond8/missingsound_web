import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, Tv, Radio, Plus, X, ExternalLink, Trash2, Circle, CalendarClock, MonitorPlay } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { supabase } from '../lib/supabaseClient'
import AvatarCircle from '../components/AvatarCircle.jsx'

const PLATFORMS = [
  { value: 'hls', label: 'OBS direct (HLS)' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'twitch', label: 'Twitch' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'other', label: 'Other link' }
]

function platformLabel(p) {
  return PLATFORMS.find((x) => x.value === p)?.label || p
}

function youtubeId(url) {
  if (!url) return null
  // watch?v=, watch?si=..&v=, embed/, live/ID, shorts/, youtu.be/ID — any subdomain
  const m = /(?:youtube\.com\/(?:watch\?.*v=|embed\/|live\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i.exec(url)
  return m?.[1] || null
}

// Channel live pages (…/@handle/live) carry no video ID — YouTube won't let
// apps embed those. Only a direct video link can play inline.
function isChannelLiveLink(url) {
  return /youtube\.com\/(@[^/?#]+|channel\/[^/?#]+|user\/[^/?#]+|c\/[^/?#]+)\/live/i.test(url || '')
}

function twitchChannel(url) {
  const m = /twitch\.tv\/([A-Za-z0-9_]+)/i.exec(url || '')
  return m?.[1] || null
}

function embedUrl(slot) {
  const url = slot.stream_url || ''
  if (slot.platform === 'hls' || url.includes('.m3u8')) return null // handled by HlsPlayer
  // Sniff the URL itself, not just the platform label — a YouTube link
  // plays inline even if the slot was saved under another platform.
  const id = youtubeId(url)
  if (id) return `https://www.youtube.com/embed/${id}?rel=0`
  const ch = twitchChannel(url)
  if (ch) {
    const host = (typeof window !== 'undefined' && window.location.hostname) || 'localhost'
    return `https://player.twitch.tv/?channel=${ch}&parent=${host}&parent=localhost&muted=false`
  }
  return null
}

const OBS_STEPS = [
  'Create a live stream on an ingest service (Mux Live, AWS IVS, or Cloudflare Stream) and copy its RTMP server URL, stream key, and HLS playback URL (.m3u8).',
  'In OBS Studio: Settings → Stream → Service: Custom. Paste the RTMP server URL and stream key.',
  'Back in OBS main window: set up Sources (Video Capture + Audio), then press Start Streaming.',
  'Once you are live, tap Go Live below, pick "OBS direct (HLS)", and paste the HLS playback URL — fans watch right here, no YouTube needed.'
]

function HlsPlayer({ src, title }) {
  const videoRef = useRef(null)

  useEffect(() => {
    const video = videoRef.current
    if (!video || !src) return
    let hls = null
    let cancelled = false
    async function setup() {
      try {
        if (video.canPlayType('application/vnd.apple.mpegurl')) {
          if (!cancelled) video.src = src
          return
        }
        const { default: Hls } = await import('hls.js')
        if (cancelled) return
        if (Hls.isSupported()) {
          hls = new Hls({ maxBufferLength: 30 })
          hls.loadSource(src)
          hls.attachMedia(video)
        } else {
          video.src = src
        }
      } catch (e) {
        console.error('HLS setup failed', e)
        if (!cancelled) video.src = src
      }
    }
    setup()
    return () => {
      cancelled = true
      try { hls?.destroy() } catch (e) { console.error(e) }
    }
  }, [src])

  return (
    <video
      ref={videoRef}
      controls
      playsInline
      style={{ width: '100%', aspectRatio: '16/9', background: '#000', display: 'block' }}
      title={title}
    />
  )
}

export default function Mstv() {
  const navigate = useNavigate()
  const { userId, profile, fetchTvSlots, createTvSlot, setTvSlotLive, deleteTvSlot } = useApp()
  const isAdmin = profile?.role === 'admin'
  const [slots, setSlots] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedId, setSelectedId] = useState(null)
  const [showSetup, setShowSetup] = useState(false)

  // Go-live form
  const [showModal, setShowModal] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [platform, setPlatform] = useState('youtube')
  const [streamUrl, setStreamUrl] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    load()
    const channel = supabase
      .channel('tv_slots')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tv_slots' }, () => load())
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function load() {
    setLoading(true)
    const data = await fetchTvSlots()
    setSlots(data)
    setLoading(false)
  }

  const live = slots.filter((s) => s.is_live)
  const upcoming = slots.filter((s) => !s.is_live)
  const selected = slots.find((s) => s.id === selectedId) || live[0] || null
  const selectedEmbed = selected ? embedUrl(selected) : null

  async function handleCreate(e) {
    e.preventDefault()
    if (!title.trim() || !streamUrl.trim()) {
      setError('Title and stream URL are required.')
      return
    }
    setSaving(true)
    setError('')
    const res = await createTvSlot({
      title,
      description,
      platform,
      streamUrl,
      scheduledAt: null,
      isLive: true
    })
    setSaving(false)
    if (res.error) {
      setError(res.error)
      return
    }
    setShowModal(false)
    setTitle('')
    setDescription('')
    setStreamUrl('')
    setPlatform('youtube')
    load()
  }

  async function handleEndLive(slot) {
    if (!window.confirm(`End "${slot.title}"?`)) return
    const res = await setTvSlotLive(slot.id, false)
    if (res.error) alert(res.error)
    else load()
  }

  async function handleDelete(slot) {
    if (!window.confirm(`Delete "${slot.title}"?`)) return
    const res = await deleteTvSlot(slot.id)
    if (res.error) alert(res.error)
    else {
      if (selectedId === slot.id) setSelectedId(null)
      load()
    }
  }

  return (
    <div className="app-screen">
      <div className="section-title">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn btn-ghost" onClick={() => navigate(-1)} style={{ padding: 4 }}>
            <ChevronLeft size={24} />
          </button>
          <div>
            <span className="eyebrow" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Radio size={12} color="var(--venue-red)" /> Live now {live.length > 0 ? `(${live.length})` : ''}
            </span>
            <h2>Missing Sound TV</h2>
          </div>
        </div>
        {isAdmin ? (
          <button className="btn btn-primary" style={{ padding: '8px 16px', fontSize: 13, fontWeight: 700 }} onClick={() => setShowModal(true)}>
            <Plus size={16} /> Go Live
          </button>
        ) : (
          <span className="field-hint" style={{ fontSize: 11 }}>Official broadcasts only</span>
        )}
      </div>

      {loading ? (
        <div className="empty-state">
          <div className="spinner" style={{ width: 40, height: 40 }} />
        </div>
      ) : slots.length === 0 ? (
        <div className="empty-state">
          <Tv size={48} style={{ opacity: 0.2, marginBottom: 16 }} />
          <h3>There's no show right now</h3>
          <p>Only the Missing Sound team broadcasts here — check back soon.</p>
          {isAdmin && (
            <button className="btn btn-outline" style={{ marginTop: 12 }} onClick={() => setShowSetup((v) => !v)}>
              <MonitorPlay size={16} /> How to stream with OBS
            </button>
          )}
        </div>
      ) : (
        <div>
          {live.length === 0 && (
            <div style={{
              background: 'var(--bg-elevated)',
              border: '1px dashed var(--line-strong)',
              borderRadius: 20,
              padding: 28,
              textAlign: 'center',
              marginBottom: 14
            }}>
              <Tv size={36} style={{ opacity: 0.25, marginBottom: 10 }} />
              <h3 style={{ fontSize: 19, marginBottom: 6 }}>There's no show right now</h3>
              <p className="field-hint">The team is offline — check back soon or browse past streams below.</p>
            </div>
          )}
          {/* Featured player */}
          {selected && (
            <div style={{ background: '#000', borderRadius: 20, overflow: 'hidden', border: '1px solid var(--line-strong)', marginBottom: 14 }}>
              {selected.platform === 'hls' || selected.stream_url.includes('.m3u8') ? (
                <HlsPlayer key={selected.id} src={selected.stream_url} title={selected.title} />
              ) : selectedEmbed ? (
                <iframe
                  key={selected.id}
                  src={selectedEmbed}
                  title={selected.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  style={{ width: '100%', aspectRatio: '16/9', border: 'none', display: 'block' }}
                />
              ) : (
                <div style={{ padding: 32, textAlign: 'center' }}>
                  {isChannelLiveLink(selected.stream_url) ? (
                    <>
                      <p className="field-hint" style={{ marginBottom: 12 }}>
                        This link is a channel live page — YouTube doesn't allow apps to embed those.
                        {isAdmin
                          ? ' Open the stream, copy its direct video link (…watch?v=…), and update this slot URL.'
                          : ' You can still watch it directly:'}
                      </p>
                      <a href={selected.stream_url} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
                        <ExternalLink size={16} /> Watch {selected.title}
                      </a>
                    </>
                  ) : (
                    <>
                      <p className="field-hint" style={{ marginBottom: 12 }}>This platform can't embed — open it directly:</p>
                      <a href={selected.stream_url} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
                        <ExternalLink size={16} /> Watch {selected.title}
                      </a>
                    </>
                  )}
                </div>
              )}
              <div style={{ padding: 14, background: 'var(--bg-elevated)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  {selected.is_live && (
                    <span style={{ fontSize: 10, fontWeight: 900, background: 'var(--venue-red)', color: '#fff', padding: '2px 8px', borderRadius: 6, letterSpacing: 1 }}>LIVE</span>
                  )}
                  <span style={{ fontWeight: 800, fontSize: 15 }}>{selected.title}</span>
                </div>
                <div style={{ fontSize: 12, opacity: 0.65, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <AvatarCircle url={selected.streamer?.avatarUrl} name={selected.streamer?.name} swatch={selected.streamer?.swatch} size={20} />
                  {selected.streamer?.name} · {platformLabel(selected.platform)}
                </div>
                {selected.description ? <div style={{ fontSize: 13, opacity: 0.8, marginTop: 8 }}>{selected.description}</div> : null}
              </div>
            </div>
          )}

          {/* Live list */}
          {live.length > 0 && (
            <div style={{ marginBottom: 18 }}>
              <h3 style={{ fontSize: 16, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Circle size={12} color="var(--venue-red)" fill="var(--venue-red)" /> Live now
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {live.map((s) => (
                  <SlotRow key={s.id} slot={s} selected={selected?.id === s.id} userId={userId}
                    onSelect={() => setSelectedId(s.id)} onEnd={() => handleEndLive(s)} onDelete={() => handleDelete(s)} />
                ))}
              </div>
            </div>
          )}

          {/* Upcoming / past */}
          {upcoming.length > 0 && (
            <div style={{ marginBottom: 18 }}>
              <h3 style={{ fontSize: 16, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
                <CalendarClock size={16} color="var(--amber)" /> More streams
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {upcoming.map((s) => (
                  <SlotRow key={s.id} slot={s} selected={selected?.id === s.id} userId={userId}
                    onSelect={() => setSelectedId(s.id)} onEnd={() => handleEndLive(s)} onDelete={() => handleDelete(s)} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {isAdmin && (
        <button className="btn btn-outline btn-block" style={{ marginTop: 4 }} onClick={() => setShowSetup((v) => !v)}>
          <MonitorPlay size={16} /> {showSetup ? 'Hide OBS setup guide' : 'How to stream with OBS Studio'}
        </button>
      )}

      {isAdmin && showSetup && (
        <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 16, padding: 16, marginTop: 12 }}>
          <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 10 }}>Go live from OBS in 4 steps</div>
          {OBS_STEPS.map((step, i) => (
            <div key={i} style={{ display: 'flex', gap: 10, marginBottom: 10, fontSize: 13, lineHeight: 1.5 }}>
              <span style={{ width: 22, height: 22, borderRadius: '50%', background: 'var(--amber)', color: '#000', fontWeight: 900, fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{i + 1}</span>
              <span style={{ opacity: 0.85 }}>{step}</span>
            </div>
          ))}
          <p className="field-hint" style={{ fontSize: 11 }}>
            Recommended OBS output: 1280×720, 30fps, 4500 Kbps video + 160 Kbps audio. Keep your stream key secret — never paste it here, only the watch URL.
          </p>
        </div>
      )}

      {/* Go Live modal (admin only) */}
      {showModal && isAdmin && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(6px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 24, padding: 24, width: '100%', maxWidth: 440, maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ fontSize: 20, fontWeight: 900 }}>Go Live on MSTV</h3>
              <button className="btn-ghost" onClick={() => setShowModal(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="field">
                <label>Stream title *</label>
                <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Friday night OPM session" required />
              </div>
              <div className="field">
                <label>Platform</label>
                <div className="chip-select">
                  {PLATFORMS.map((p) => (
                    <button type="button" key={p.value} className={`chip${platform === p.value ? ' selected' : ''}`} onClick={() => setPlatform(p.value)}>
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field">
                <label>{platform === 'hls' ? 'HLS playback URL (.m3u8) *' : 'Watch URL * (not your stream key)'}</label>
                <input value={streamUrl} onChange={(e) => setStreamUrl(e.target.value)} placeholder={platform === 'hls' ? 'https://stream.mux.com/....m3u8' : 'https://youtube.com/watch?v=...'} required />
                {platform === 'youtube' && (
                  <p className="field-hint" style={{ marginTop: 6 }}>
                    Paste the video's direct link (…watch?v=…). A channel live page (…/@name/live) can't embed — open the live video first, then copy its URL.
                  </p>
                )}
              </div>
              <div className="field">
                <label>Description (optional)</label>
                <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="What are you playing tonight?" />
              </div>
              {error && <p className="field-hint" style={{ color: 'var(--venue-red)', marginBottom: 12 }}>{error}</p>}
              <button type="submit" className="btn btn-primary btn-block" disabled={saving}>
                {saving ? 'Publishing…' : 'Publish live stream'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

function SlotRow({ slot, selected, userId, onSelect, onEnd, onDelete }) {
  const mine = slot.user_id === userId
  return (
    <div
      onClick={onSelect}
      style={{
        background: selected ? 'rgba(242, 169, 59, 0.1)' : 'var(--bg-elevated)',
        border: selected ? '2px solid var(--amber)' : '1px solid var(--line-strong)',
        borderRadius: 16,
        padding: 12,
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        cursor: 'pointer'
      }}
    >
      <AvatarCircle url={slot.streamer?.avatarUrl} name={slot.streamer?.name} swatch={slot.streamer?.swatch} size={44} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {slot.is_live && (
            <span style={{ fontSize: 9, fontWeight: 900, background: 'var(--venue-red)', color: '#fff', padding: '1px 6px', borderRadius: 6, letterSpacing: 1 }}>LIVE</span>
          )}
          <span style={{ fontWeight: 800, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{slot.title}</span>
        </div>
        <div style={{ fontSize: 11, opacity: 0.6, marginTop: 2 }}>{slot.streamer?.name} · {platformLabel(slot.platform)}</div>
      </div>
      {mine && (
        <div style={{ display: 'flex', gap: 4 }} onClick={(e) => e.stopPropagation()}>
          {slot.is_live && (
            <button className="btn btn-outline" style={{ padding: '6px 10px', fontSize: 11 }} onClick={onEnd}>
              End
            </button>
          )}
          <button className="btn btn-ghost" style={{ color: 'var(--venue-red)', padding: 6 }} onClick={onDelete}>
            <Trash2 size={15} />
          </button>
        </div>
      )}
    </div>
  )
}
