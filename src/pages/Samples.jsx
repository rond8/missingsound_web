import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Music, Upload, Trash2, ChevronLeft, Play, Pause, X, Type, Mic2 } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { supabase } from '../lib/supabaseClient'
import { POST_CATEGORIES } from '../data/options.js'
import AudioEnhancerPanel from '../components/AudioEnhancerPanel.jsx'
import { attachEnhancer } from '../lib/audioEnhancer.js'

export default function Samples() {
  const { session, createPost } = useApp()
  const navigate = useNavigate()
  const [samples, setSamples] = useState([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [playingId, setPlayingId] = useState(null)
  const [audio] = useState(new Audio())

  // Form State
  const [postFormat, setPostFormat] = useState('audio') // 'audio' | 'text'
  const [selectedFile, setSelectedFile] = useState(null)
  const [title, setTitle] = useState('')
  const [caption, setCaption] = useState('')
  const [content, setContent] = useState('')
  const [category, setCategory] = useState('Instrument')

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
    }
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
        content: postFormat === 'text' ? content : null,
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
            className={`btn ${postFormat === 'text' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setPostFormat('text')}
            style={{ fontSize: 13, flex: 1, height: 44 }}
          >
            <Type size={16} /> Text
          </button>
        </div>

        <div className="field">
          <label>Title</label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={postFormat === 'audio' ? "E.g. Sweet Child O Mine Solo" : "E.g. Looking for a drummer"}
          />
        </div>

        {postFormat === 'audio' && (
          <div className="field">
            <label>Audio File</label>
            {!selectedFile ? (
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
            )}
          </div>
        )}

        {postFormat === 'text' && (
          <div className="field">
            <label>Post Content</label>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="What's on your mind? Share lyrics, updates, or requests..."
              rows={5}
            />
          </div>
        )}

        <div className="field">
          <label>Caption / Details (optional)</label>
          <textarea
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Add more context..."
            rows={2}
          />
        </div>

        <div className="field">
          <label>Category</label>
          <select value={category} onChange={(e) => setCategory(e.target.value)} style={{ width: '100%', background: 'var(--bg-soft)', color: 'var(--paper)', borderRadius: 8, padding: '12px 14px', border: '1px solid var(--line-strong)' }}>
            {POST_CATEGORIES.map(c => <option key={c} value={c} style={{ background: 'var(--bg-soft)' }}>{c}</option>)}
          </select>
        </div>

        <div className="field">
          <label>Audio enhancer (preview)</label>
          <AudioEnhancerPanel />
        </div>

        <button className="btn btn-primary btn-block" onClick={handlePost} disabled={uploading || !title.trim() || (postFormat === 'audio' && !selectedFile) || (postFormat === 'text' && !content.trim())}>
          {uploading ? 'Posting...' : 'Share to Feed'}
        </button>
      </div>

      {error && (
        <p style={{ color: 'var(--venue-red)', fontSize: 13, marginBottom: 16, textAlign: 'center' }}>
          {error}
        </p>
      )}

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
