import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Music, Upload, Trash2, ChevronLeft, Play, Pause, X, Type, Mic2, Mic, Plus } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { supabase } from '../lib/supabaseClient'
import { POST_CATEGORIES } from '../data/options.js'
import AudioEnhancerPanel from '../components/AudioEnhancerPanel.jsx'
import { attachEnhancer } from '../lib/audioEnhancer.js'

export default function PostManager() {
  const { session, createPost, logPractice, postStory } = useApp()
  const navigate = useNavigate()
  const [samples, setSamples] = useState([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [playingId, setPlayingId] = useState(null)
  const [audio] = useState(new Audio())

  // Form State
  const [postFormat, setPostFormat] = useState('audio') // 'audio' | 'banner' | 'story'
  const [selectedFile, setSelectedFile] = useState(null)
  const [storyFile, setStoryFile] = useState(null)
  const [storyUrl, setStoryUrl] = useState(null)
  const [title, setTitle] = useState('')
  const [caption, setCaption] = useState('')
  const [content, setContent] = useState('')
  const [category, setCategory] = useState('Instrument')

  // In-app recorder state
  const [audioMode, setAudioMode] = useState('upload') // 'upload' | 'record'
  const [recording, setRecording] = useState(false)
  const [recSecs, setRecSecs] = useState(0)
  const [recUrl, setRecUrl] = useState(null)
  const [recError, setRecError] = useState('')
  const recorderRef = useRef(null)
  const streamRef = useRef(null)
  const chunksRef = useRef([])
  const timerRef = useRef(null)

  useEffect(() => {
    if (session?.user?.id) {
      fetchSamples()
    }
  }, [session])

  useEffect(() => {
    audio.onended = () => setPlayingId(null)
    attachEnhancer(audio)
    return () => {
      audio.pause()
      audio.src = ''
      clearInterval(timerRef.current)
      streamRef.current?.getTracks().forEach(t => t.stop())
      if (recUrl) URL.revokeObjectURL(recUrl)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audio])

  async function fetchSamples() {
    try {
      setLoading(true)
      const { data, error } = await supabase
        .from('samples')
        .select('*')
        .eq('user_id', session.user.id)
        .order('created_at', { ascending: false })

      if (error) throw error
      setSamples(data || [])
    } catch (err) {
      console.error('Error fetching samples:', err)
      setError('Could not load samples.')
    } finally {
      setLoading(false)
    }
  }

  function handleFileSelect(e) {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 10 * 1024 * 1024) {
      setError('File is too large (max 10MB)')
      return
    }
    setSelectedFile(file)
    if (!title) setTitle(file.name.split('.').slice(0, -1).join('.'))
    setError('')
  }

  function handleStorySelect(e) {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 25 * 1024 * 1024) {
      setError('Story file is too large (max 25MB)')
      return
    }
    if (storyUrl) URL.revokeObjectURL(storyUrl)
    setStoryFile(file)
    setStoryUrl(URL.createObjectURL(file))
    setError('')
  }

  async function handleStoryPost() {
    if (!storyFile || uploading) return
    try {
      setUploading(true)
      setError('')
      const res = await postStory({ file: storyFile, caption })
      if (res.error) throw new Error(res.error)
      if (storyUrl) URL.revokeObjectURL(storyUrl)
      setStoryFile(null)
      setStoryUrl(null)
      setCaption('')
      setError('')
      navigate('/home')
    } catch (err) {
      console.error('Story post failed:', err)
      setError('Story failed. Check your connection.')
    } finally {
      setUploading(false)
    }
  }

  async function handlePost() {
    if (!title.trim()) {
      setError('Please add a title.')
      return
    }

    try {
      setUploading(true)
      setError('')

      let publicUrl = null
      let fileType = null

      if (postFormat === 'audio' && selectedFile) {
        const fileExt = selectedFile.name.split('.').pop()
        const fileName = `${session.user.id}/${Math.random()}.${fileExt}`
        const filePath = `${fileName}`

        const { error: uploadError } = await supabase.storage
          .from('samples')
          .upload(filePath, selectedFile)

        if (uploadError) throw uploadError

        const { data } = supabase.storage.from('samples').getPublicUrl(filePath)
        publicUrl = data.publicUrl
        fileType = selectedFile.type
      }

      const res = await createPost({
        name: title,
        caption: caption,
        content: postFormat === 'banner' ? content : null,
        category: category,
        url: publicUrl,
        type: fileType,
        post_format: postFormat
      })

      if (!res.success) throw new Error(res.error)

      // Reset form
      setSelectedFile(null)
      setTitle('')
      setCaption('')
      setContent('')
      await fetchSamples()
      // Posting audio counts as today's practice (best effort, silent)
      if (publicUrl) {
        try { await logPractice() } catch (e) { /* noop */ }
      }
    } catch (err) {
      console.error('Error creating post:', err)
      setError('Post failed. Check your connection.')
    } finally {
      setUploading(false)
    }
  }

  async function deleteSample(id) {
    if (!window.confirm('Delete this post?')) return
    try {
      const { error } = await supabase.from('samples').delete().eq('id', id)
      if (error) throw error
      setSamples(samples.filter(s => s.id !== id))
    } catch (err) {
      console.error('Error deleting post:', err)
      setError('Failed to delete post.')
    }
  }

  function formatRecTime(s) {
    const m = Math.floor(s / 60)
    return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
  }

  function pickMime() {
    const candidates = ['audio/webm', 'audio/mp4', 'audio/ogg', '']
    if (typeof MediaRecorder === 'undefined') return null
    for (const c of candidates) {
      if (!c) return ''
      try {
        if (MediaRecorder.isTypeSupported(c)) return c
      } catch (e) { /* ignore */ }
    }
    return ''
  }

  async function startRecording() {
    setRecError('')
    if (!navigator.mediaDevices?.getUserMedia) {
      setRecError('Recording is not supported on this device. Please upload a file instead.')
      return
    }
    const mime = pickMime()
    if (mime === null) {
      setRecError('Recording is not supported on this device. Please upload a file instead.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      chunksRef.current = []
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
      recorderRef.current = rec
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data)
      }
      rec.onstop = () => {
        stream.getTracks().forEach(t => t.stop())
        streamRef.current = null
        const type = rec.mimeType || mime || 'audio/webm'
        const blob = new Blob(chunksRef.current, { type })
        if (blob.size === 0) {
          setRecError('Nothing was captured. Please try again.')
          return
        }
        const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm'
        const name = `riff-${Date.now()}.${ext}`
        setSelectedFile(new File([blob], name, { type }))
        if (recUrl) URL.revokeObjectURL(recUrl)
        setRecUrl(URL.createObjectURL(blob))
        if (!title) setTitle('Fresh riff')
      }
      rec.start()
      setRecording(true)
      setRecSecs(0)
      timerRef.current = setInterval(() => setRecSecs(s => s + 1), 1000)
    } catch (err) {
      console.error('Mic error:', err)
      setRecError(err?.name === 'NotAllowedError'
        ? 'Microphone access was blocked. Allow it in your browser/app settings, or upload a file.'
        : 'Could not start recording. Please upload a file instead.')
    }
  }

  function stopRecording() {
    clearInterval(timerRef.current)
    setRecording(false)
    try { recorderRef.current?.stop() } catch (e) { /* noop */ }
    recorderRef.current = null
  }

  function discardRecording() {
    if (recUrl) URL.revokeObjectURL(recUrl)
    setRecUrl(null)
    setSelectedFile(null)
  }

  function togglePlay(sample) {
    if (playingId === sample.id) {
      audio.pause()
      setPlayingId(null)
    } else {
      audio.src = sample.url
      audio.play()
      setPlayingId(sample.id)
    }
  }

  return (
    <div className="app-screen">
      <div className="section-title">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn btn-ghost" onClick={() => navigate(-1)} style={{ padding: 4 }}>
            <ChevronLeft size={24} />
          </button>
          <h2>Manage Posts</h2>
        </div>
      </div>

      <div style={{ background: 'rgba(255,255,255,0.05)', padding: 16, borderRadius: 12, marginBottom: 20 }}>
        <p className="field-hint" style={{ marginBottom: 12 }}>Choose what you want to share:</p>
        <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
          <button
            type="button"
            className={`btn ${postFormat === 'audio' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setPostFormat('audio')}
            style={{ fontSize: 13, flex: 1, height: 44 }}
          >
            <Mic2 size={16} /> Audio
          </button>
          <button
            type="button"
            className={`btn ${postFormat === 'banner' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setPostFormat('banner')}
            style={{ fontSize: 13, flex: 1, height: 44 }}
          >
            <Type size={16} /> Banner
          </button>
          <button
            type="button"
            className={`btn ${postFormat === 'story' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setPostFormat('story')}
            style={{ fontSize: 13, flex: 1, height: 44 }}
          >
            <Plus size={16} /> Story
          </button>
        </div>

        {postFormat !== 'story' && (
          <div className="field">
            <label>Title</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={postFormat === 'audio' ? "E.g. Sweet Child O Mine Solo" : "E.g. Gig Announcement"}
            />
          </div>
        )}

        {postFormat === 'audio' && (
          <div className="field">
            <label>Audio source</label>
            <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
              <button
                type="button"
                className={`btn ${audioMode === 'upload' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => { setAudioMode('upload'); discardRecording() }}
                style={{ fontSize: 13, flex: 1, height: 44 }}
              >
                <Upload size={16} /> Upload
              </button>
              <button
                type="button"
                className={`btn ${audioMode === 'record' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => { setAudioMode('record'); setSelectedFile(null) }}
                style={{ fontSize: 13, flex: 1, height: 44 }}
              >
                <Mic size={16} /> Record
              </button>
            </div>
            {audioMode === 'upload' ? (
              !selectedFile ? (
                <label className="btn btn-outline btn-block" style={{ cursor: 'pointer', borderStyle: 'dashed' }}>
                  <Upload size={18} /> Choose Audio File
                  <input type="file" accept="audio/*" onChange={handleFileSelect} style={{ display: 'none' }} />
                </label>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'var(--bg-soft)', padding: '10px 14px', borderRadius: 8 }}>
                  <Music size={16} color="var(--amber)" />
                  <span style={{ flex: 1, fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{selectedFile.name}</span>
                  <button className="btn-ghost" onClick={() => setSelectedFile(null)}><X size={16} /></button>
                </div>
              )
            ) : (
              <div>
                {!recUrl ? (
                  <button
                    type="button"
                    className={`btn ${recording ? 'btn-danger-outline' : 'btn-primary'} btn-block`}
                    onClick={recording ? stopRecording : startRecording}
                    style={{ height: 56 }}
                  >
                    {recording ? (
                      <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span className="unread-dot" /> {formatRecTime(recSecs)} — Tap to stop
                      </span>
                    ) : (
                      <><Mic size={18} /> Start recording</>
                    )}
                  </button>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <audio src={recUrl} controls style={{ width: '100%' }} preload="metadata" />
                    <div style={{ display: 'flex', gap: 10 }}>
                      <button type="button" className="btn btn-outline" style={{ flex: 1 }} onClick={() => { discardRecording(); startRecording() }}>
                        Re-record
                      </button>
                      <button type="button" className="btn btn-ghost" style={{ color: 'var(--venue-red)' }} onClick={discardRecording}>
                        <Trash2 size={16} /> Discard
                      </button>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'var(--bg-soft)', padding: '10px 14px', borderRadius: 8 }}>
                      <Music size={16} color="var(--amber)" />
                      <span style={{ flex: 1, fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{selectedFile?.name}</span>
                    </div>
                  </div>
                )}
                {recording && <p className="field-hint" style={{ marginTop: 8 }}>Recording… play your riff, then stop.</p>}
                {recError && <p className="field-hint" style={{ color: 'var(--venue-red)', marginTop: 8 }}>{recError}</p>}
              </div>
            )}
          </div>
        )}

        {postFormat === 'banner' && (
          <div className="field">
            <label>Banner Text</label>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="E.g. Gig this Friday at The Roxy! All welcome!"
              rows={5}
            />
          </div>
        )}

        {postFormat === 'story' && (
          <div className="field">
            <label>Photo or short video (visible for 24 hours)</label>
            {!storyFile ? (
              <label className="btn btn-outline btn-block" style={{ cursor: 'pointer', borderStyle: 'dashed' }}>
                <Upload size={18} /> Choose photo / video
                <input type="file" accept="image/*,video/*" onChange={handleStorySelect} style={{ display: 'none' }} />
              </label>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {storyFile.type.startsWith('video/') ? (
                  <video src={storyUrl} controls playsInline style={{ width: '100%', borderRadius: 12, maxHeight: 320 }} />
                ) : (
                  <img src={storyUrl} alt="Story preview" style={{ width: '100%', borderRadius: 12, maxHeight: 320, objectFit: 'cover' }} />
                )}
                <button type="button" className="btn btn-ghost" style={{ color: 'var(--venue-red)' }} onClick={() => { if (storyUrl) URL.revokeObjectURL(storyUrl); setStoryUrl(null); setStoryFile(null) }}>
                  <Trash2 size={16} /> Remove
                </button>
              </div>
            )}
          </div>
        )}

        <div className="field">
          <label>Caption / Details (optional)</label>
          <textarea
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder={postFormat === 'story' ? 'Say something about this moment…' : 'Add more context...'}
            rows={2}
          />
        </div>

        {postFormat !== 'story' && (
          <div className="field">
            <label>Category</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} style={{ width: '100%', background: 'var(--bg-soft)', color: 'var(--paper)', borderRadius: 8, padding: '12px 14px', border: '1px solid var(--line-strong)' }}>
              {POST_CATEGORIES.map(c => <option key={c} value={c} style={{ background: 'var(--bg-soft)' }}>{c}</option>)}
            </select>
          </div>
        )}

        {postFormat !== 'story' && (
          <div className="field">
            <label>Audio enhancer (preview)</label>
            <AudioEnhancerPanel />
          </div>
        )}

        {postFormat === 'story' ? (
          <button className="btn btn-primary btn-block" onClick={handleStoryPost} disabled={uploading || !storyFile}>
            {uploading ? 'Posting…' : 'Share story (24h)'}
          </button>
        ) : (
          <button className="btn btn-primary btn-block" onClick={handlePost} disabled={uploading || !title.trim() || (postFormat === 'audio' && !selectedFile) || (postFormat === 'banner' && !content.trim())}>
            {uploading ? 'Posting...' : 'Share to Feed'}
          </button>
        )}
      </div>

      <div className="samples-list" style={{ marginTop: 24 }}>
        <h3 style={{ fontSize: 20, marginBottom: 16 }}>Your Posts</h3>
        {loading ? (
          <p className="field-hint">Loading...</p>
        ) : samples.length === 0 ? (
          <div className="empty-state">
            <p className="field-hint">No posts yet.</p>
          </div>
        ) : (
          samples.map(sample => (
            <div
              key={sample.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '12px 16px',
                background: 'rgba(255,255,255,0.05)',
                borderRadius: 12,
                marginBottom: 10
              }}
            >
              {sample.post_format === 'audio' ? (
                <button
                  className="btn btn-circle"
                  style={{ background: 'var(--amber)', color: '#000', width: 40, height: 40, padding: 0 }}
                  onClick={() => togglePlay(sample)}
                >
                  {playingId === sample.id ? <Pause size={20} /> : <Play size={20} fill="currentColor" />}
                </button>
              ) : (
                <div style={{ width: 40, height: 40, borderRadius: '50%', background: 'rgba(255,255,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Type size={20} />
                </div>
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {sample.name}
                </div>
                <div style={{ fontSize: 12, opacity: 0.6 }}>
                  {sample.post_format === 'audio' ? 'Audio' : 'Text'} &middot; {new Date(sample.created_at).toLocaleDateString()}
                </div>
              </div>
              <button
                className="btn btn-ghost"
                style={{ color: 'var(--venue-red)', padding: 8 }}
                onClick={() => deleteSample(sample.id)}
              >
                <Trash2 size={18} />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
