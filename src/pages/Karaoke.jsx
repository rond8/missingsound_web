import { useEffect, useMemo, useRef, useState, forwardRef, useImperativeHandle } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ChevronLeft, Mic, Play, Pause, Plus, Pencil, Trash2, Send,
  Music, ExternalLink, RotateCcw, ListMusic, TimerReset
} from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { supabase } from '../lib/supabaseClient'
import { autoCorrelate, freqToNote, rmsOf } from '../lib/pitch.js'

const STORE_KEY = 'ms-karaoke-songs'
const VOICE_RMS = 0.04 // mic level that counts as "singing"

// ---------- helpers ----------

function uid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function loadSongs() {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    const arr = JSON.parse(raw || '[]')
    return Array.isArray(arr) ? arr : []
  } catch {
    return []
  }
}

function saveSongs(songs) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(songs))
  } catch { /* storage full — ignore */ }
}

function extractYouTubeId(input) {
  const s = (input || '').trim()
  if (!s) return ''
  const patterns = [
    /(?:youtube\.com\/watch\?.*v=|youtube\.com\/embed\/|youtube\.com\/shorts\/|youtu\.be\/)([\w-]{11})/,
    /^([\w-]{11})$/
  ]
  for (const p of patterns) {
    const m = s.match(p)
    if (m) return m[1]
  }
  return ''
}

function parseLRC(text) {
  const out = []
  const re = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/
  for (const raw of String(text || '').split('\n')) {
    const m = raw.match(re)
    if (!m) continue
    const secs = (+m[1]) * 60 + (+m[2]) + (m[3] ? +(`0.${m[3].padEnd(3, '0').slice(0, 3)}`) : 0)
    const line = raw.replace(re, '').trim()
    if (line) out.push({ t: secs, text: line })
  }
  return out.sort((a, b) => a.t - b.t)
}

function formatLRC(lines) {
  return lines.map((l) => {
    const mm = String(Math.floor(l.t / 60)).padStart(2, '0')
    const ss = (l.t % 60).toFixed(2).padStart(5, '0')
    return `[${mm}:${ss}]${l.text}`
  }).join('\n')
}

function fmtClock(s) {
  const v = Math.max(0, s || 0)
  return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(Math.floor(v % 60)).padStart(2, '0')}`
}

// ---------- YouTube IFrame API ----------

let ytAPIPromise = null
function loadYouTubeAPI() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'))
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT)
  if (ytAPIPromise) return ytAPIPromise
  ytAPIPromise = new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      try { prev && prev() } catch { /* ignore */ }
      resolve(window.YT)
    }
    const tag = document.createElement('script')
    tag.src = 'https://www.youtube.com/iframe_api'
    tag.onerror = () => {
      ytAPIPromise = null
      reject(new Error('Could not load the YouTube player. Check your connection and retry.'))
    }
    document.head.appendChild(tag)
  })
  return ytAPIPromise
}

// YT player states: -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued
const YouTubeEmbed = forwardRef(function YouTubeEmbed({ videoId, onState, onError, height = 220 }, ref) {
  const holderRef = useRef(null)
  const playerRef = useRef(null)
  const cbRef = useRef({ onState, onError })
  cbRef.current = { onState, onError }
  const [apiError, setApiError] = useState('')

  useImperativeHandle(ref, () => ({
    play: () => { try { playerRef.current?.playVideo() } catch { /* ignore */ } },
    pause: () => { try { playerRef.current?.pauseVideo() } catch { /* ignore */ } },
    seekTo: (s) => { try { playerRef.current?.seekTo(s, true) } catch { /* ignore */ } },
    getTime: () => { try { return playerRef.current?.getCurrentTime() || 0 } catch { return 0 } },
    getState: () => { try { return playerRef.current?.getPlayerState() ?? -1 } catch { return -1 } }
  }))

  useEffect(() => {
    let cancelled = false
    let player = null
    setApiError('')
    loadYouTubeAPI().then((YT) => {
      if (cancelled || !holderRef.current) return
      player = new YT.Player(holderRef.current, {
        videoId,
        playerVars: { playsinline: 1, rel: 0 },
        events: {
          onStateChange: (e) => cbRef.current.onState?.(e.data),
          onError: (e) => cbRef.current.onError?.(e.data)
        }
      })
      playerRef.current = player
    }).catch((e) => {
      if (!cancelled) setApiError(e.message || 'YouTube player failed to load.')
    })
    return () => {
      cancelled = true
      try { player?.destroy() } catch { /* ignore */ }
      playerRef.current = null
    }
  }, [videoId])

  if (apiError) {
    return <p className="field-hint" style={{ color: 'var(--venue-red)' }}>{apiError}</p>
  }
  return <div ref={holderRef} style={{ width: '100%', height, borderRadius: 12, overflow: 'hidden', background: '#000' }} />
})

function ytErrorText(code) {
  if (code === 101 || code === 150) return 'This video blocks embedding. Open it on YouTube, or pick a karaoke upload that allows embeds.'
  if (code === 100) return 'Video not found or deleted. Check the link.'
  return `YouTube player error (${code}). Try another video.`
}

// ---------- main page ----------

export default function Karaoke() {
  const navigate = useNavigate()
  const { session, userId, createPost } = useApp()
  const [songs, setSongs] = useState(loadSongs)
  const [view, setView] = useState('library') // 'library' | 'edit' | 'sing' | 'result'
  const [activeId, setActiveId] = useState(null)
  const [draft, setDraft] = useState(null) // song being edited
  const [result, setResult] = useState(null) // last performance

  const activeSong = useMemo(
    () => songs.find((s) => s.id === activeId) || null,
    [songs, activeId]
  )

  function persist(next) {
    setSongs(next)
    saveSongs(next)
  }

  function openNew() {
    setDraft({ id: null, title: '', artist: '', youtube: '', lrc: '' })
    setView('edit')
  }

  function openEdit(song) {
    setDraft({ ...song, youtube: song.youtubeId ? `https://youtu.be/${song.youtubeId}` : '' })
    setView('edit')
  }

  function removeSong(id) {
    if (!window.confirm('Delete this karaoke song?')) return
    persist(songs.filter((s) => s.id !== id))
  }

  function startSing(song) {
    setActiveId(song.id)
    setResult(null)
    setView('sing')
  }

  return (
    <div className="app-screen">
      <div className="section-title">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn btn-ghost" onClick={() => (view === 'library' ? navigate(-1) : setView('library'))} style={{ padding: 4 }}>
            <ChevronLeft size={24} />
          </button>
          <div>
            <span className="eyebrow">Sing along</span>
            <h2>Karaoke</h2>
          </div>
        </div>
        {view === 'library' && (
          <button className="btn btn-primary" style={{ padding: '8px 14px', fontSize: 13, fontWeight: 800 }} onClick={openNew}>
            <Plus size={16} /> New song
          </button>
        )}
      </div>

      {view === 'library' && (
        <SongLibrary songs={songs} onSing={startSing} onEdit={openEdit} onDelete={removeSong} onNew={openNew} />
      )}
      {view === 'edit' && (
        <SongEditor
          draft={draft}
          setDraft={setDraft}
          onSave={(song) => {
            if (song.id) persist(songs.map((s) => (s.id === song.id ? song : s)))
            else persist([...songs, song])
            setView('library')
          }}
          onCancel={() => setView('library')}
        />
      )}
      {view === 'sing' && activeSong && (
        <SingStage
          key={activeSong.id}
          song={activeSong}
          onFinish={(res) => {
            setResult(res)
            setView('result')
          }}
          onExit={() => setView('library')}
        />
      )}
      {view === 'result' && result && (
        <ResultStage
          result={result}
          session={session}
          userId={userId}
          createPost={createPost}
          onAgain={() => setView('sing')}
          onLibrary={() => setView('library')}
        />
      )}
    </div>
  )
}

// ---------- library ----------

function SongLibrary({ songs, onSing, onEdit, onDelete, onNew }) {
  if (songs.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '32px 8px' }}>
        <Mic size={44} style={{ opacity: 0.25, marginBottom: 12 }} />
        <h3 style={{ fontSize: 20, marginBottom: 6 }}>No karaoke songs yet</h3>
        <p className="field-hint" style={{ marginBottom: 18 }}>
          Add a song with a YouTube karaoke link + lyrics, then sing, score, and post your take.
        </p>
        <button className="btn btn-primary btn-block" onClick={onNew}>
          <Plus size={16} /> Add your first song
        </button>
        <p className="field-hint" style={{ marginTop: 14, fontSize: 11 }}>
          Tip: on YouTube, search "<em>song title</em> karaoke" and copy the video link.
        </p>
      </div>
    )
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {songs.map((s) => {
        const lines = parseLRC(s.lrc)
        return (
          <div key={s.id} style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 16, padding: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ width: 46, height: 46, borderRadius: 12, background: 'rgba(242,169,59,.12)', border: '1px solid rgba(242,169,59,.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Music size={22} color="var(--amber)" />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 900, fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.title}</div>
                <div className="field-hint" style={{ fontSize: 12 }}>
                  {[s.artist, `${lines.length} lines`].filter(Boolean).join(' · ')}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => onSing(s)}>
                <Mic size={15} /> Sing
              </button>
              <button className="btn btn-outline" onClick={() => onEdit(s)} title="Edit">
                <Pencil size={15} />
              </button>
              <button className="btn btn-ghost" style={{ color: 'var(--venue-red)' }} onClick={() => onDelete(s.id)} title="Delete">
                <Trash2 size={15} />
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ---------- editor (LRC paste + tap-to-sync) ----------

function SongEditor({ draft, setDraft, onSave, onCancel }) {
  const [tab, setTab] = useState('paste') // 'paste' | 'tap'
  const [plain, setPlain] = useState(() => parseLRC(draft?.lrc || '').map((l) => l.text).join('\n'))
  const [stamps, setStamps] = useState({})
  const [ytErr, setYtErr] = useState('')
  const [err, setErr] = useState('')
  const tapPlayer = useRef(null)
  const [tapNow, setTapNow] = useState(0)

  const youtubeId = extractYouTubeId(draft?.youtube || '')
  const parsed = parseLRC(draft?.lrc || '')
  const tapLines = useMemo(
    () => String(plain).split('\n').map((t) => t.replace(/\[.*?\]/g, '').trim()).filter(Boolean),
    [plain]
  )

  useEffect(() => {
    if (tab !== 'tap' || !youtubeId) return
    const t = setInterval(() => {
      try { setTapNow(tapPlayer.current?.getTime() || 0) } catch { /* ignore */ }
    }, 500)
    return () => clearInterval(t)
  }, [tab, youtubeId])

  function tapLine(i) {
    const t = tapPlayer.current?.getTime() || 0
    setStamps((prev) => ({ ...prev, [i]: t }))
  }

  function saveTapAsLRC() {
    const stamped = tapLines
      .map((text, i) => ({ t: stamps[i], text }))
      .filter((l) => typeof l.t === 'number')
      .sort((a, b) => a.t - b.t)
    if (stamped.length === 0) {
      setErr('Tap at least one line while the music plays.')
      return
    }
    setDraft({ ...draft, lrc: formatLRC(stamped) })
    setTab('paste')
    setErr('')
  }

  function handleSave() {
    const title = (draft?.title || '').trim()
    const lrcLines = parseLRC(draft?.lrc || '')
    if (!title) { setErr('Give the song a title.'); return }
    if (!youtubeId) { setErr('Paste a valid YouTube link or video ID.'); return }
    if (lrcLines.length === 0) { setErr('Add lyrics with timing — paste LRC or use Tap to sync.'); return }
    setErr('')
    onSave({
      id: draft?.id || uid(),
      title,
      artist: (draft?.artist || '').trim(),
      youtubeId,
      lrc: formatLRC(lrcLines),
      createdAt: Date.now()
    })
  }

  const ytSearch = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${draft?.title || ''} ${draft?.artist || ''} karaoke`.trim())}`

  return (
    <div>
      <div className="field">
        <label>Song title</label>
        <input value={draft?.title || ''} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="e.g. Huling El Bimbo" />
      </div>
      <div className="field">
        <label>Artist (optional)</label>
        <input value={draft?.artist || ''} onChange={(e) => setDraft({ ...draft, artist: e.target.value })} placeholder="e.g. Eraserheads" />
      </div>
      <div className="field">
        <label>YouTube link (karaoke version)</label>
        <input value={draft?.youtube || ''} onChange={(e) => { setDraft({ ...draft, youtube: e.target.value }); setYtErr('') }} placeholder="Paste YouTube link or video ID" inputMode="url" />
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
          {youtubeId
            ? <span className="field-hint" style={{ color: '#4CAF50' }}>✓ Video detected</span>
            : <span className="field-hint">Use an upload that allows embedding.</span>}
          <a href={ytSearch} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: 'var(--amber)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <ExternalLink size={12} /> Find karaoke on YouTube
          </a>
        </div>
      </div>

      <div className="chip-select" style={{ marginBottom: 12 }}>
        {[
          { id: 'paste', label: 'Paste LRC' },
          { id: 'tap', label: 'Tap to sync' }
        ].map((t) => (
          <button key={t.id} type="button" className={`chip${tab === t.id ? ' selected' : ''}`} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'paste' ? (
        <div className="field">
          <label>Timed lyrics (LRC — [mm:ss.xx] line)</label>
          <textarea
            value={draft?.lrc || ''}
            onChange={(e) => setDraft({ ...draft, lrc: e.target.value })}
            placeholder={'[00:12.50]First line of the song\n[00:17.20]Second line goes here'}
            rows={8}
            style={{ fontFamily: 'var(--font-mono)', fontSize: 13 }}
          />
          <p className="field-hint" style={{ marginTop: 6 }}>
            {parsed.length > 0 ? `${parsed.length} timed lines ✓` : 'Each line needs a timestamp like [01:23.45].'}
          </p>
        </div>
      ) : (
        <div>
          {!youtubeId ? (
            <p className="field-hint">Paste the YouTube link above first, then tap each lyric line as you hear it.</p>
          ) : (
            <>
              <YouTubeEmbed
                ref={tapPlayer}
                videoId={youtubeId}
                height={180}
                onError={(code) => setYtErr(ytErrorText(code))}
              />
              {ytErr && <p className="field-hint" style={{ color: 'var(--venue-red)', marginTop: 8 }}>{ytErr}</p>}
              <div className="field" style={{ marginTop: 12 }}>
                <label>Plain lyrics (one line per row) — {fmtClock(tapNow)}</label>
                <textarea
                  value={plain}
                  onChange={(e) => { setPlain(e.target.value); setStamps({}) }}
                  placeholder={'First line of the song\nSecond line goes here'}
                  rows={5}
                />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
                {tapLines.map((text, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => tapLine(i)}
                    style={{
                      textAlign: 'left', borderRadius: 12, padding: '10px 12px', cursor: 'pointer',
                      border: stamps[i] !== undefined ? '1px solid #4CAF50' : '1px solid var(--line-strong)',
                      background: stamps[i] !== undefined ? 'rgba(76,175,80,.1)' : 'var(--bg-elevated)',
                      color: 'var(--paper)', fontSize: 13
                    }}
                  >
                    <span style={{ opacity: 0.55, marginRight: 8, fontFamily: 'var(--font-mono)', fontSize: 11 }}>
                      {stamps[i] !== undefined ? fmtClock(stamps[i]) : 'tap'}
                    </span>
                    {text}
                  </button>
                ))}
                {tapLines.length === 0 && <p className="field-hint">Paste plain lyrics above to start tapping.</p>}
              </div>
              <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                <button type="button" className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setStamps({})}>
                  <TimerReset size={15} /> Clear times
                </button>
                <button type="button" className="btn btn-outline" style={{ flex: 2 }} onClick={saveTapAsLRC}>
                  Use these times ✓
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {err && <p className="field-hint" style={{ color: 'var(--venue-red)', marginBottom: 10 }}>{err}</p>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn btn-ghost" style={{ flex: 1 }} onClick={onCancel}>Cancel</button>
        <button className="btn btn-primary" style={{ flex: 2 }} onClick={handleSave}>Save song</button>
      </div>
    </div>
  )
}

// ---------- sing stage ----------

function SingStage({ song, onFinish, onExit }) {
  const lines = useMemo(() => parseLRC(song.lrc), [song.lrc])
  const player = useRef(null)
  const [phase, setPhase] = useState('ready') // 'ready' | 'countdown' | 'live' | 'finishing'
  const [count, setCount] = useState(3)
  const [now, setNow] = useState(0)
  const [offset, setOffset] = useState(0)
  const [micError, setMicError] = useState('')
  const [ytErr, setYtErr] = useState('')
  const [liveNote, setLiveNote] = useState(null)
  const [liveVol, setLiveVol] = useState(0)
  const [liveScore, setLiveScore] = useState(0)
  const [paused, setPaused] = useState(false)

  const micRef = useRef({ stream: null, ctx: null, analyser: null, buf: null, timer: null })
  const recRef = useRef({ recorder: null, chunks: [], mime: '' })
  const statRef = useRef({ total: 0, voiced: 0, steady: 0, hist: [] })
  const lineRefs = useRef({})
  const doneRef = useRef(false)

  const adjNow = now + offset
  let activeIdx = -1
  lines.forEach((l, i) => {
    if (adjNow >= l.t) activeIdx = i
  })

  useEffect(() => {
    const el = lineRefs.current[activeIdx]
    if (el && phase === 'live') {
      try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }) } catch { /* ignore */ }
    }
  }, [activeIdx, phase])

  useEffect(() => () => teardownMic(), [])

  function teardownMic() {
    const m = micRef.current
    if (m.timer) { clearInterval(m.timer); m.timer = null }
    try { m.stream?.getTracks().forEach((t) => t.stop()) } catch { /* ignore */ }
    try { m.ctx?.close() } catch { /* ignore */ }
    micRef.current = { stream: null, ctx: null, analyser: null, buf: null, timer: null }
    const r = recRef.current
    try { r.recorder?.state !== 'inactive' && r.recorder?.stop() } catch { /* ignore */ }
  }

  function pickMime() {
    if (typeof MediaRecorder === 'undefined') return null
    for (const c of ['audio/webm', 'audio/mp4', 'audio/ogg', '']) {
      if (!c) return ''
      try { if (MediaRecorder.isTypeSupported(c)) return c } catch { /* ignore */ }
    }
    return ''
  }

  async function begin() {
    setMicError('')
    setYtErr('')
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError('Mic recording is not supported on this device.')
      return
    }
    setPhase('countdown')
    setCount(3)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      })
      const AC = window.AudioContext || window.webkitAudioContext
      const ctx = new AC()
      if (ctx.state === 'suspended') await ctx.resume()
      const src = ctx.createMediaStreamSource(stream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 2048
      src.connect(analyser)
      micRef.current = { stream, ctx, analyser, buf: new Float32Array(analyser.fftSize), timer: null }
      // Recorder (voice track for posting later)
      const mime = pickMime()
      if (mime !== null) {
        try {
          const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
          recRef.current = { recorder: rec, chunks: [], mime: mime || 'audio/webm' }
          rec.ondataavailable = (e) => { if (e.data?.size) recRef.current.chunks.push(e.data) }
          rec.start(500)
        } catch { /* recording optional — scoring still works */ }
      }
    } catch (e) {
      console.error(e)
      setPhase('ready')
      setMicError(e?.name === 'NotAllowedError'
        ? 'Microphone blocked. Allow mic access, then try again.'
        : 'Could not access the microphone on this device.')
      return
    }
    // Countdown, then go live
    let c = 3
    const tick = setInterval(() => {
      c -= 1
      if (c <= 0) {
        clearInterval(tick)
        goLive()
      } else {
        setCount(c)
      }
    }, 800)
  }

  function goLive() {
    doneRef.current = false
    statRef.current = { total: 0, voiced: 0, steady: 0, hist: [] }
    setPhase('live')
    setPaused(false)
    try { player.current?.seekTo(0) } catch { /* ignore */ }
    player.current?.play()
    const m = micRef.current
    if (m.analyser) {
      m.timer = setInterval(() => sampleFrame(), 120)
    }
    pollRef.current = setInterval(() => {
      const t = player.current?.getTime() || 0
      setNow(t)
      const st = player.current?.getState()
      if (st === 0) finish() // video ended
    }, 200)
  }
  const pollRef = useRef(null)

  function sampleFrame() {
    if (doneRef.current) return
    const m = micRef.current
    if (!m.analyser) return
    m.analyser.getFloatTimeDomainData(m.buf)
    const rms = rmsOf(m.buf)
    setLiveVol(Math.min(1, rms * 4))
    const freq = autoCorrelate(m.buf, m.ctx.sampleRate)
    const st = statRef.current
    // Only score while the backing plays and we're inside the song's vocal window
    const playing = player.current?.getState() === 1
    const t = player.current?.getTime() || 0
    const inWindow = lines.length === 0
      || (t >= lines[0].t - 3 && t <= lines[lines.length - 1].t + 5)
    if (playing && inWindow && !paused) {
      st.total += 1
      if (rms >= VOICE_RMS && freq > 60 && freq < 1200) {
        st.voiced += 1
        st.hist.push(freq)
        if (st.hist.length > 8) st.hist.shift()
        const med = [...st.hist].sort((a, b) => a - b)[Math.floor(st.hist.length / 2)]
        if (Math.abs(freq - med) / med < 0.06) st.steady += 1
        setLiveNote(freqToNote(freq))
      } else {
        setLiveNote(null)
      }
      const coverage = st.voiced / Math.max(1, st.total)
      const steadiness = st.steady / Math.max(1, st.voiced)
      setLiveScore(Math.round(100 * (0.55 * coverage + 0.45 * steadiness)))
    } else if (rms >= VOICE_RMS && freq > 60 && freq < 1200) {
      setLiveNote(freqToNote(freq))
    } else {
      setLiveNote(null)
    }
  }

  function togglePause() {
    if (phase !== 'live') return
    if (paused) {
      player.current?.play()
      setPaused(false)
    } else {
      player.current?.pause()
      setPaused(true)
    }
  }

  function finish() {
    if (doneRef.current) return
    doneRef.current = true
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null }
    if (micRef.current.timer) { clearInterval(micRef.current.timer); micRef.current.timer = null }
    try { player.current?.pause() } catch { /* ignore */ }
    setPhase('finishing')
    const st = statRef.current
    const coverage = st.voiced / Math.max(1, st.total)
    const steadiness = st.steady / Math.max(1, st.voiced)
    const score = Math.round(100 * (0.55 * coverage + 0.45 * steadiness))
    const rec = recRef.current
    const finalize = (blob) => {
      const url = blob ? URL.createObjectURL(blob) : null
      teardownMic()
      onFinish({
        song, score,
        voicedPct: Math.round(coverage * 100),
        steadyPct: Math.round(steadiness * 100),
        blob, url, mime: rec.mime || 'audio/webm'
      })
    }
    if (rec.recorder && rec.recorder.state !== 'inactive') {
      rec.recorder.onstop = () => finalize(new Blob(rec.chunks, { type: rec.mime || 'audio/webm' }))
      try { rec.recorder.stop() } catch { finalize(null) }
    } else if (rec.chunks.length > 0) {
      finalize(new Blob(rec.chunks, { type: rec.mime || 'audio/webm' }))
    } else {
      // Recorder never started — keep mic closed, no take to post
      try { micRef.current.stream?.getTracks().forEach((t) => t.stop()) } catch { /* ignore */ }
      try { micRef.current.ctx?.close() } catch { /* ignore */ }
      onFinish({ song, score, voicedPct: Math.round(coverage * 100), steadyPct: Math.round(steadiness * 100), blob: null, url: null, mime: '' })
    }
  }

  return (
    <div>
      <YouTubeEmbed
        ref={player}
        videoId={song.youtubeId}
        height={200}
        onState={(s) => { if (s === 0 && phase === 'live') finish() }}
        onError={(code) => setYtErr(ytErrorText(code))}
      />
      {ytErr && (
        <div style={{ marginTop: 10, background: 'rgba(193,68,60,.12)', border: '1px solid var(--venue-red)', borderRadius: 12, padding: 12 }}>
          <p className="field-hint" style={{ color: 'var(--venue-red)' }}>{ytErr}</p>
          <a href={`https://youtu.be/${song.youtubeId}`} target="_blank" rel="noreferrer" style={{ fontSize: 13, color: 'var(--amber)' }}>
            Open on YouTube instead →
          </a>
        </div>
      )}

      {/* live meter */}
      {(phase === 'live' || phase === 'countdown' || phase === 'finishing') && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 14, padding: '10px 14px', marginTop: 12 }}>
          <div style={{ fontWeight: 900, fontSize: 22, minWidth: 64, textAlign: 'center', color: liveNote ? '#4CAF50' : 'rgba(255,255,255,.3)' }}>
            {liveNote ? `${liveNote.name}${liveNote.octave}` : '—'}
          </div>
          <div style={{ flex: 1, height: 10, background: 'rgba(255,255,255,.08)', borderRadius: 999, overflow: 'hidden' }}>
            <div style={{ width: `${Math.round(liveVol * 100)}%`, height: '100%', background: 'var(--amber)', transition: 'width .12s linear' }} />
          </div>
          <div style={{ fontWeight: 900, fontSize: 18, color: 'var(--amber)', minWidth: 44, textAlign: 'right' }}>
            {liveScore}
          </div>
        </div>
      )}

      {/* lyrics */}
      <div style={{ background: '#0d0b09', border: '1px solid var(--line-strong)', borderRadius: 16, marginTop: 12, height: 300, overflowY: 'auto', padding: '16px 14px' }}>
        {lines.length === 0 && <p className="field-hint">No timed lyrics on this song.</p>}
        {lines.map((l, i) => {
          const isActive = i === activeIdx
          const isPast = i < activeIdx
          return (
            <div
              key={i}
              ref={(el) => { if (el) lineRefs.current[i] = el }}
              style={{
                padding: '10px 12px',
                borderRadius: 12,
                marginBottom: 6,
                fontSize: isActive ? 22 : 15,
                fontWeight: isActive ? 900 : 400,
                textAlign: 'center',
                lineHeight: 1.4,
                color: isActive ? 'var(--amber)' : isPast ? 'rgba(255,255,255,.35)' : 'var(--paper)',
                background: isActive ? 'rgba(242,169,59,.1)' : 'transparent',
                transition: 'all .2s ease'
              }}
            >
              {l.text}
            </div>
          )
        })}
      </div>

      {/* transport */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12 }}>
        <span className="field-hint" style={{ fontFamily: 'var(--font-mono)' }}>{fmtClock(adjNow)}</span>
        <div style={{ display: 'flex', gap: 4, marginLeft: 'auto', alignItems: 'center' }}>
          <span className="field-hint" style={{ fontSize: 11 }}>Lyrics offset</span>
          <button className="btn btn-ghost" style={{ padding: '6px 10px' }} onClick={() => setOffset((o) => +(o - 0.5).toFixed(1))}>−0.5s</button>
          <span className="field-hint" style={{ fontSize: 11, minWidth: 40, textAlign: 'center' }}>{offset > 0 ? `+${offset}` : offset}s</span>
          <button className="btn btn-ghost" style={{ padding: '6px 10px' }} onClick={() => setOffset((o) => +(o + 0.5).toFixed(1))}>+0.5s</button>
        </div>
      </div>

      {phase === 'ready' && (
        <button className="btn btn-primary btn-block" style={{ marginTop: 12, height: 54, fontSize: 16 }} onClick={begin}>
          <Mic size={18} /> Start singing
        </button>
      )}
      {phase === 'countdown' && (
        <div style={{ textAlign: 'center', marginTop: 12, padding: 16, background: 'var(--bg-elevated)', borderRadius: 16, border: '1px solid var(--line-strong)' }}>
          <div style={{ fontSize: 56, fontWeight: 900, color: 'var(--amber)' }}>{count}</div>
          <p className="field-hint">Get ready… mic is live</p>
        </div>
      )}
      {phase === 'live' && (
        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <button className="btn btn-outline" style={{ flex: 1 }} onClick={togglePause}>
            {paused ? <><Play size={15} /> Resume</> : <><Pause size={15} /> Pause</>}
          </button>
          <button className="btn btn-primary" style={{ flex: 2 }} onClick={finish}>
            Finish & score
          </button>
        </div>
      )}
      {phase === 'finishing' && <p className="field-hint" style={{ textAlign: 'center', marginTop: 12 }}>Wrapping up your take…</p>}

      {micError && <p className="field-hint" style={{ color: 'var(--venue-red)', marginTop: 10 }}>{micError}</p>}
      <button className="btn btn-ghost btn-block" style={{ marginTop: 10 }} onClick={() => { teardownMic(); if (pollRef.current) clearInterval(pollRef.current); onExit() }}>
        <RotateCcw size={14} /> Back to songs
      </button>
      <p className="field-hint" style={{ fontSize: 11, marginTop: 10 }}>
        Style score is for fun — it rates confident, steady singing, not pitch accuracy against the original.
      </p>
    </div>
  )
}

// ---------- result + post ----------

function ResultStage({ result, session, userId, createPost, onAgain, onLibrary }) {
  const { song, score, voicedPct, steadyPct, blob, url, mime } = result
  const [title, setTitle] = useState(`${song.title} — karaoke 🎤`)
  const [caption, setCaption] = useState(`Sang "${song.title}"${song.artist ? ` by ${song.artist}` : ''} on Karaoke · score ${score}/100`)
  const [posting, setPosting] = useState(false)
  const [posted, setPosted] = useState(false)
  const [err, setErr] = useState('')

  const stars = score >= 85 ? 3 : score >= 65 ? 2 : score >= 40 ? 1 : 0

  async function handlePost() {
    if (!blob || posting) return
    if (!title.trim()) { setErr('Give your take a title.'); return }
    setPosting(true)
    setErr('')
    try {
      const ext = (mime || '').includes('mp4') ? 'm4a' : (mime || '').includes('ogg') ? 'ogg' : 'webm'
      const file = new File([blob], `karaoke.${ext}`, { type: mime || 'audio/webm' })
      const path = `${userId}/karaoke_${Date.now()}.${ext}`
      const { error: upErr } = await supabase.storage.from('samples').upload(path, file)
      if (upErr) throw upErr
      const { data } = supabase.storage.from('samples').getPublicUrl(path)
      const res = await createPost({
        name: title.trim(),
        caption: caption.trim(),
        content: null,
        category: 'Cover',
        url: data.publicUrl,
        type: file.type,
        post_format: 'audio'
      })
      if (!res.success) throw new Error(res.error)
      setPosted(true)
    } catch (e) {
      console.error(e)
      setErr(e.message || 'Post failed. Check your connection.')
    } finally {
      setPosting(false)
    }
  }

  return (
    <div style={{ textAlign: 'center' }}>
      <div style={{ background: 'var(--bg-elevated)', border: '2px solid var(--amber)', borderRadius: 20, padding: 24 }}>
        <div style={{ fontSize: 13, letterSpacing: 2, textTransform: 'uppercase', opacity: 0.7 }}>Style score</div>
        <div style={{ fontSize: 72, fontWeight: 900, color: 'var(--amber)', lineHeight: 1 }}>{score}</div>
        <div style={{ fontSize: 26, marginTop: 4 }}>
          {[0, 1, 2].map((i) => (
            <span key={i} style={{ color: i < stars ? '#FFD700' : 'rgba(255,255,255,.2)' }}>★</span>
          ))}
        </div>
        <div className="field-hint" style={{ marginTop: 10 }}>
          Sang {voicedPct}% of the song · steady tone {steadyPct}% of the time
        </div>
      </div>

      {url ? (
        <div style={{ marginTop: 14, background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 14, padding: 14 }}>
          <div className="field-hint" style={{ marginBottom: 8 }}>Your take (voice only)</div>
          <audio src={url} controls style={{ width: '100%' }} />
        </div>
      ) : (
        <p className="field-hint" style={{ marginTop: 14 }}>No recording captured on this device — score only this time.</p>
      )}

      {url && !posted && (
        <div style={{ marginTop: 14, textAlign: 'left' }}>
          <div className="field">
            <label>Title</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="field">
            <label>Caption</label>
            <input value={caption} onChange={(e) => setCaption(e.target.value)} />
          </div>
          <button className="btn btn-primary btn-block" disabled={posting} onClick={handlePost}>
            <Send size={15} /> {posting ? 'Posting…' : 'Post take to feed'}
          </button>
        </div>
      )}
      {posted && (
        <div style={{ marginTop: 14, background: 'rgba(76,175,80,.1)', border: '1px solid #4CAF50', borderRadius: 14, padding: 14 }}>
          <span style={{ fontWeight: 800, color: '#4CAF50' }}>Posted! +10 points 🎉</span>
        </div>
      )}
      {err && <p className="field-hint" style={{ color: 'var(--venue-red)', marginTop: 10 }}>{err}</p>}

      <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
        <button className="btn btn-outline" style={{ flex: 1 }} onClick={onAgain}>
          <Mic size={15} /> Sing again
        </button>
        <button className="btn btn-ghost" style={{ flex: 1 }} onClick={onLibrary}>
          <ListMusic size={15} /> Songs
        </button>
      </div>
      {!session && <p className="field-hint" style={{ marginTop: 10 }}>Log in to post your take.</p>}
    </div>
  )
}
