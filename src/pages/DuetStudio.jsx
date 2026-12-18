import { useState, useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronLeft, Play, Pause, Circle, Square, Download, Upload, Mic, UserPlus, Check, Search } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { supabase } from '../lib/supabaseClient'
import AvatarCircle from '../components/AvatarCircle.jsx'
import { decodeAudioData, bufferToWavBlob, formatTime } from '../lib/soundEditor.js'

export default function DuetStudio() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const inviteBaseId = searchParams.get('base')
  const inviteFromId = searchParams.get('from')
  const { session, fetchAllSamples, createPost, musicians, sendDuetInvite, notifyDuetComplete, fetchProfileById } = useApp()

  // Base track picking
  const [tab, setTab] = useState('feed') // 'feed' | 'mine'
  const [tracks, setTracks] = useState([])
  const [loadingTracks, setLoadingTracks] = useState(true)
  const [base, setBase] = useState(null) // { id, name, url, authorName, userId }
  const [basePlaying, setBasePlaying] = useState(false)
  const baseAudio = useRef(null)

  // Invite another user
  const [inviterName, setInviterName] = useState('')
  const [showInvite, setShowInvite] = useState(false)
  const [inviteSearch, setInviteSearch] = useState('')
  const [invitingId, setInvitingId] = useState(null)
  const [invitedId, setInvitedId] = useState(null)

  // Mix levels
  const [baseGain, setBaseGain] = useState(80)
  const [micGain, setMicGain] = useState(100)
  const [micOffsetMs, setMicOffsetMs] = useState(0)

  // Recording
  const [countdown, setCountdown] = useState(0)
  const [recording, setRecording] = useState(false)
  const [micBlob, setMicBlob] = useState(null)
  const [baseBuf, setBaseBuf] = useState(null)
  const [micBuf, setMicBuf] = useState(null)
  const mediaRecorder = useRef(null)
  const micStream = useRef(null)
  const chunks = useRef([])

  // Result
  const [mixUrl, setMixUrl] = useState(null)
  const [mixBlob, setMixBlob] = useState(null)
  const [mixPlaying, setMixPlaying] = useState(false)
  const [mixInfo, setMixInfo] = useState(null)
  const [rendering, setRendering] = useState(false)
  const mixAudio = useRef(null)

  // Post
  const [takeTitle, setTakeTitle] = useState('')
  const [posting, setPosting] = useState(false)
  const [posted, setPosted] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    loadTracks()
    // Incoming duet invite: preload the base track + show who invited
    if (inviteBaseId) {
      supabase
        .from('samples')
        .select('id, name, url, user_id, profiles:user_id(name)')
        .eq('id', inviteBaseId)
        .maybeSingle()
        .then(({ data }) => {
          if (data?.url) {
            setBase({
              id: data.id,
              name: data.name,
              url: data.url,
              authorName: data.profiles?.name || 'Unknown',
              userId: data.user_id
            })
            setTakeTitle(`Duet with @${(data.profiles?.name || 'artist').replace(/\s/g, '')}`)
          }
        })
    }
    if (inviteFromId) {
      fetchProfileById(inviteFromId).then((p) => {
        if (p) setInviterName(p.name)
      })
    }
    return () => {
      baseAudio.current?.pause()
      mixAudio.current?.pause()
      micStream.current?.getTracks().forEach((t) => t.stop())
      if (mixUrl) URL.revokeObjectURL(mixUrl)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function loadTracks() {
    setLoadingTracks(true)
    try {
      if (tab === 'mine') {
        const { data } = await supabase
          .from('samples')
          .select('id, name, url, created_at')
          .eq('user_id', session.user.id)
          .not('url', 'is', null)
          .order('created_at', { ascending: false })
          .limit(30)
        setTracks((data || []).map((s) => ({ ...s, authorName: 'you' })))
      } else {
        const data = await fetchAllSamples()
        setTracks((data || []).filter((s) => s.url && s.post_format === 'audio').slice(0, 30).map((s) => ({
          id: s.id,
          name: s.name,
          url: s.url,
          authorName: s.author?.name || 'Unknown',
          userId: s.user_id
        })))
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoadingTracks(false)
    }
  }

  useEffect(() => { loadTracks() }, [tab])

  function toggleBasePreview() {
    if (!base) return
    if (!baseAudio.current) baseAudio.current = new Audio()
    if (basePlaying) {
      baseAudio.current.pause()
      setBasePlaying(false)
    } else {
      baseAudio.current.src = base.url
      baseAudio.current.play()
      setBasePlaying(true)
      baseAudio.current.onended = () => setBasePlaying(false)
    }
  }

  function pickBase(t) {
    baseAudio.current?.pause()
    setBasePlaying(false)
    setBase(t)
    setMicBlob(null)
    setMicBuf(null)
    setBaseBuf(null)
    setMixUrl(null)
    setMixBlob(null)
    setMixInfo(null)
    setPosted(false)
    setTakeTitle(`Duet with @${(t.authorName || 'artist').replace(/\s/g, '')}`)
  }

  async function startDuet() {
    if (!base) {
      setError('Pick a base track first.')
      return
    }
    setError('')
    setPosted(false)
    try {
      // Mic permission first
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      micStream.current = stream

      // Decode base for mixing
      if (!baseBuf) {
        const res = await fetch(base.url, { mode: 'cors' })
        if (!res.ok) throw new Error('fetch-base')
        setBaseBuf(await decodeAudioData(await res.arrayBuffer()))
      }

      // Countdown, then base + recorder start together
      setCountdown(3)
      for (let i = 3; i >= 1; i--) {
        setCountdown(i)
        await new Promise((r) => setTimeout(r, 800))
      }
      setCountdown(0)

      chunks.current = []
      const mime = window.MediaRecorder?.isTypeSupported('audio/webm') ? 'audio/webm' : ''
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream)
      rec.ondataavailable = (e) => { if (e.data?.size) chunks.current.push(e.data) }
      mediaRecorder.current = rec

      if (!baseAudio.current) baseAudio.current = new Audio()
      baseAudio.current.src = base.url
      rec.start()
      baseAudio.current.play()
      setBasePlaying(true)
      baseAudio.current.onended = () => setBasePlaying(false)
      setRecording(true)
    } catch (e) {
      console.error(e)
      micStream.current?.getTracks().forEach((t) => t.stop())
      if (e?.message === 'fetch-base') setError('Could not load that track. Try another one.')
      else if (e?.name === 'NotAllowedError') setError('Microphone blocked. Allow mic access, then try again.')
      else setError('Could not start. Check mic access and connection.')
      setCountdown(0)
    }
  }

  async function stopDuet() {
    if (!mediaRecorder.current) return
    baseAudio.current?.pause()
    setBasePlaying(false)
    setRecording(false)
    const rec = mediaRecorder.current
    mediaRecorder.current = null
    const blob = await new Promise((resolve) => {
      rec.onstop = () => resolve(new Blob(chunks.current, { type: rec.mimeType || 'audio/webm' }))
      try { rec.stop() } catch { resolve(null) }
    })
    micStream.current?.getTracks().forEach((t) => t.stop())
    if (!blob) {
      setError('Recording failed.')
      return
    }
    setMicBlob(blob)
    try {
      setMicBuf(await decodeAudioData(await blob.arrayBuffer()))
    } catch (e) {
      console.error(e)
      setError('Recorded audio could not be decoded on this device.')
    }
  }

  // Re-mix whenever inputs or levels change
  useEffect(() => {
    if (!baseBuf || !micBuf) return
    let cancelled = false
    setRendering(true)
    const t = setTimeout(async () => {
      try {
        const mix = await renderMix()
        if (cancelled) return
        if (mixUrl) URL.revokeObjectURL(mixUrl)
        const url = URL.createObjectURL(mix.blob)
        setMixUrl(url)
        setMixBlob(mix.blob)
        setMixInfo({ duration: mix.duration, sizeKb: Math.round(mix.blob.size / 1024) })
      } catch (e) {
        console.error(e)
        if (!cancelled) setError('Mix render failed.')
      } finally {
        if (!cancelled) setRendering(false)
      }
    }, 350)
    return () => { cancelled = true; clearTimeout(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseBuf, micBuf, baseGain, micGain, micOffsetMs])

  async function renderMix() {
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext
    if (!Offline) throw new Error('no-offline')
    const sr = 44100
    const offsetSec = Math.max(0, micOffsetMs / 1000)
    const dur = Math.max(baseBuf.duration, offsetSec + micBuf.duration) + 0.5
    const ctx = new Offline(2, Math.ceil(dur * sr), sr)

    const bSrc = ctx.createBufferSource()
    bSrc.buffer = baseBuf
    const bGain = ctx.createGain()
    bGain.gain.value = baseGain / 100
    bSrc.connect(bGain)
    bGain.connect(ctx.destination)
    bSrc.start(0)

    const mSrc = ctx.createBufferSource()
    mSrc.buffer = micBuf
    const mGain = ctx.createGain()
    mGain.gain.value = (micGain / 100) * 1.5
    mSrc.connect(mGain)
    mGain.connect(ctx.destination)
    mSrc.start(offsetSec)

    const out = await ctx.startRendering()
    // Normalize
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
    return { blob: bufferToWavBlob(out), duration: out.duration }
  }

  function toggleMixPlay() {
    if (!mixUrl) return
    if (!mixAudio.current) mixAudio.current = new Audio()
    if (mixPlaying) {
      mixAudio.current.pause()
      setMixPlaying(false)
    } else {
      mixAudio.current.src = mixUrl
      mixAudio.current.play()
      setMixPlaying(true)
      mixAudio.current.onended = () => setMixPlaying(false)
    }
  }

  function handleDownload() {
    if (!mixBlob) return
    const url = URL.createObjectURL(mixBlob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${(takeTitle.trim() || 'duet').replace(/[^\w\- ]+/g, '') || 'duet'}.wav`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
  }

  async function handlePost() {
    if (!mixBlob || !takeTitle.trim()) {
      setError('Add a title first.')
      return
    }
    try {
      setPosting(true)
      setError('')
      const path = `${session.user.id}/duet_${Date.now()}.wav`
      const { error: uploadError } = await supabase.storage.from('samples').upload(path, mixBlob)
      if (uploadError) throw uploadError
      const { data } = supabase.storage.from('samples').getPublicUrl(path)
      const res = await createPost({
        name: takeTitle.trim(),
        caption: `Duet with @${(base?.authorName || 'artist').replace(/\s/g, '')} on "${base?.name || ''}"`,
        content: null,
        category: 'Cover',
        url: data.publicUrl,
        type: 'audio/wav',
        post_format: 'audio'
      })
      if (!res.success) throw new Error(res.error)
      setPosted(true)
      // Tell the inviter their duet is done
      if (inviteFromId) notifyDuetComplete(inviteFromId, base?.name || takeTitle.trim())
    } catch (e) {
      console.error(e)
      setError('Post failed. Check your connection.')
    } finally {
      setPosting(false)
    }
  }

  async function handleInvite(targetUserId) {
    if (!base) {
      setError('Pick a base track first, then invite.')
      return
    }
    setInvitingId(targetUserId)
    setError('')
    const res = await sendDuetInvite(targetUserId, base.id)
    setInvitingId(null)
    if (res.error) {
      setError(res.error)
    } else {
      setInvitedId(targetUserId)
      setTimeout(() => setInvitedId((cur) => (cur === targetUserId ? null : cur)), 2500)
    }
  }

  const inviteCandidates = (musicians || []).filter((m) =>
    m.name?.toLowerCase().includes(inviteSearch.toLowerCase()) ||
    m.instruments?.join(' ').toLowerCase().includes(inviteSearch.toLowerCase())
  ).slice(0, 20)

  return (
    <div className="app-screen">
      <div className="section-title">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn btn-ghost" onClick={() => navigate(-1)} style={{ padding: 4 }}>
            <ChevronLeft size={24} />
          </button>
          <div>
            <span className="eyebrow">Sing or play along</span>
            <h2>Duet</h2>
          </div>
        </div>
      </div>

      {inviterName ? (
        <div style={{
          background: 'rgba(242, 169, 59, 0.12)',
          border: '2px solid var(--amber)',
          borderRadius: 16,
          padding: 14,
          marginBottom: 14,
          fontSize: 13
        }}>
          <strong>🎤 {inviterName} invited you to duet!</strong>
          <div style={{ opacity: 0.8, marginTop: 4 }}>Their track is pre-selected below — record your part and post it.</div>
        </div>
      ) : null}

      {/* 1. Pick base */}
      <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 20, padding: 16, marginBottom: 14 }}>
        <h3 style={{ fontSize: 15, marginBottom: 10 }}>1 · Pick a track to duet with</h3>
        <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
          {['feed', 'mine'].map((m) => (
            <button key={m} className={`chip${tab === m ? ' selected' : ''}`} onClick={() => setTab(m)}>
              {m === 'feed' ? 'Feed tracks' : 'My posts'}
            </button>
          ))}
        </div>
        {loadingTracks ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 16 }}>
            <div className="spinner" style={{ width: 28, height: 28 }} />
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 220, overflowY: 'auto' }}>
            {tracks.length === 0 && <p className="field-hint">No audio tracks found.</p>}
            {tracks.map((t) => (
              <button
                key={t.id}
                onClick={() => pickBase(t)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  textAlign: 'left',
                  padding: '10px 12px',
                  borderRadius: 12,
                  border: base?.id === t.id ? '2px solid var(--amber)' : '1px solid var(--line)',
                  background: base?.id === t.id ? 'rgba(242, 169, 59, 0.12)' : 'var(--bg-soft)',
                  color: 'var(--paper)',
                  cursor: 'pointer'
                }}
              >
                <AvatarCircle url={null} name={t.authorName} swatch="#F2A93B" size={32} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.name}</div>
                  <div style={{ fontSize: 11, opacity: 0.6 }}>@{(t.authorName || '').replace(/\s/g, '')}</div>
                </div>
                {base?.id === t.id && <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--amber)' }}>BASE</span>}
              </button>
            ))}
          </div>
        )}
        {base && (
          <button className="btn btn-outline btn-block" onClick={toggleBasePreview} style={{ marginTop: 10 }}>
            {basePlaying ? <><Pause size={16} /> Pause base</> : <><Play size={16} /> Preview base</>}
          </button>
        )}
      </div>

      {/* Invite a different user to duet */}
      <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 20, padding: 16, marginBottom: 14 }}>
        <button
          className="btn btn-outline btn-block"
          onClick={() => setShowInvite((v) => !v)}
          disabled={!base}
        >
          <UserPlus size={16} /> {showInvite ? 'Hide invites' : 'Invite a user to duet'}
        </button>
        {!base && <p className="field-hint" style={{ marginTop: 8 }}>Pick a base track first, then invite someone to sing it with you.</p>}
        {showInvite && base && (
          <div style={{ marginTop: 12 }}>
            <div style={{ position: 'relative', marginBottom: 10 }}>
              <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', opacity: 0.4 }} />
              <input
                placeholder="Search musicians..."
                value={inviteSearch}
                onChange={(e) => setInviteSearch(e.target.value)}
                style={{ paddingLeft: 36, marginBottom: 0, fontSize: 13 }}
              />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 220, overflowY: 'auto' }}>
              {inviteCandidates.length === 0 && <p className="field-hint">No musicians found.</p>}
              {inviteCandidates.map((m) => (
                <div
                  key={m.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 12,
                    border: '1px solid var(--line)',
                    background: 'var(--bg-soft)'
                  }}
                >
                  <AvatarCircle url={m.avatarUrl} name={m.name} swatch={m.swatch} size={32} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{m.name}</div>
                    <div style={{ fontSize: 11, opacity: 0.6 }}>{m.instruments?.slice(0, 2).join(', ')}</div>
                  </div>
                  <button
                    className="btn btn-outline"
                    style={{ padding: '6px 12px', fontSize: 12 }}
                    disabled={invitingId === m.id}
                    onClick={() => handleInvite(m.id)}
                  >
                    {invitedId === m.id ? <><Check size={14} /> Sent</> : invitingId === m.id ? 'Sending…' : 'Invite'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 2. Record */}
      <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 20, padding: 16, marginBottom: 14 }}>
        <h3 style={{ fontSize: 15, marginBottom: 10 }}>2 · Record your part</h3>
        {!recording && countdown === 0 && (
          <button className="btn btn-primary btn-block" onClick={startDuet} disabled={!base}>
            <Mic size={16} /> {micBlob ? 'Re-record duet' : 'Record duet'}
          </button>
        )}
        {countdown > 0 && (
          <div style={{ textAlign: 'center', fontSize: 56, fontWeight: 900, color: 'var(--amber)', padding: '8px 0' }}>
            {countdown}
          </div>
        )}
        {recording && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, color: 'var(--venue-red)', fontWeight: 700, fontSize: 13 }}>
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--venue-red)' }} />
              Recording… base track is playing
            </div>
            <button className="btn btn-danger-outline btn-block" onClick={stopDuet}>
              <Square size={16} /> Stop
            </button>
          </div>
        )}
        {!base && <p className="field-hint" style={{ marginTop: 8 }}>Use headphones to avoid bleed. Mic needs HTTPS or localhost.</p>}
      </div>

      {/* 3. Mix + post */}
      {(micBuf || mixUrl) && (
        <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 20, padding: 16, marginBottom: 14 }}>
          <h3 style={{ fontSize: 15, marginBottom: 10 }}>3 · Mix & post</h3>
          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 11, opacity: 0.7, marginBottom: 2 }}>Base {baseGain}%</div>
              <input type="range" min={0} max={150} value={baseGain} onChange={(e) => setBaseGain(Number(e.target.value))} style={{ width: '100%', accentColor: 'var(--amber)' }} />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 11, opacity: 0.7, marginBottom: 2 }}>My mic {micGain}%</div>
              <input type="range" min={0} max={200} value={micGain} onChange={(e) => setMicGain(Number(e.target.value))} style={{ width: '100%', accentColor: 'var(--amber)' }} />
            </div>
          </div>
          <div style={{ marginTop: 8 }}>
            <div style={{ fontSize: 11, opacity: 0.7, marginBottom: 2 }}>Mic delay {micOffsetMs}ms</div>
            <input type="range" min={0} max={1000} step={25} value={micOffsetMs} onChange={(e) => setMicOffsetMs(Number(e.target.value))} style={{ width: '100%', accentColor: 'var(--amber)' }} />
          </div>

          {mixUrl ? (
            <div>
              <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                <button className="btn btn-outline" onClick={toggleMixPlay} style={{ flex: 1 }}>
                  {mixPlaying ? <><Pause size={16} /> Pause</> : <><Play size={16} /> Play duet</>}
                </button>
                <button className="btn btn-outline" onClick={handleDownload} title="Download duet">
                  <Download size={16} />
                </button>
              </div>
              {mixInfo && <p className="field-hint" style={{ marginTop: 8 }}>{formatTime(mixInfo.duration)} · {mixInfo.sizeKb} KB WAV{rendering ? ' · mixing…' : ''}</p>}
              <div className="field" style={{ marginTop: 12, marginBottom: 0 }}>
                <label>Title</label>
                <input value={takeTitle} onChange={(e) => setTakeTitle(e.target.value)} placeholder="Name your duet" />
              </div>
              <button className="btn btn-primary btn-block" onClick={handlePost} disabled={posting || !takeTitle.trim()} style={{ marginTop: 10 }}>
                <Upload size={16} /> {posting ? 'Posting…' : 'Post duet to feed'}
              </button>
              {posted && <p className="field-hint" style={{ color: 'var(--amber)', marginTop: 8 }}>Posted! Find it in the feed. 🎶</p>}
            </div>
          ) : (
            <p className="field-hint" style={{ marginTop: 10 }}>{rendering ? 'Mixing…' : 'Mix will appear here.'}</p>
          )}
        </div>
      )}

      {error && <p className="field-hint" style={{ color: 'var(--venue-red)', marginBottom: 12 }}>{error}</p>}
    </div>
  )
}
