import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Play, FileText, Plus, Pencil, Trash2, ChevronLeft } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'

const TYPE_ICON = {
  video: <Play size={16} color="var(--amber)" />,
  article: <FileText size={16} color="var(--amber)" />,
  pdf: <FileText size={16} color="var(--amber)" />
}

export default function Tutorials() {
  const navigate = useNavigate()
  const { tutorials, tutorialsLoading, profile, createTutorial, updateTutorial, deleteTutorial } = useApp()
  const isAdmin = profile?.role === 'admin'
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [editingId, setEditingId] = useState(null)
  const [draft, setDraft] = useState({ title: '', type: 'video', url: '', category: '', description: '', thumbnailUrl: '' })
  const [formErr, setFormErr] = useState('')

  const categories = useMemo(() => [...new Set(tutorials.map((t) => t.category).filter(Boolean))], [tutorials])

  const filtered = useMemo(() => {
    return tutorials.filter((t) => categoryFilter === 'All' || t.category === categoryFilter)
  }, [tutorials, categoryFilter])

  function openNew() {
    setDraft({ title: '', type: 'video', url: '', category: '', description: '', thumbnailUrl: '' })
    setEditingId(null)
    setFormErr('')
  }

  function openEdit(t) {
    setDraft({ ...t, type: t.type || 'video' })
    setEditingId(t.id)
    setFormErr('')
  }

  async function handleSave() {
    if (!draft.title.trim()) { setFormErr('Title is required.'); return }
    if (!draft.url.trim()) { setFormErr('Link is required.'); return }
    if (draft.type === 'video') {
      const id = extractYouTubeId(draft.url)
      if (!id) { setFormErr('Paste a valid YouTube link or video ID.'); return }
      draft.url = `https://www.youtube.com/embed/${id}`
    }
    setFormErr('')
    if (editingId) {
      await updateTutorial(editingId, { ...draft })
    } else {
      await createTutorial(draft)
    }
    setEditingId(null)
    setDraft({ title: '', type: 'video', url: '', category: '', description: '', thumbnailUrl: '' })
  }

  function handleDelete(id) {
    if (!window.confirm('Remove this tutorial?')) return
    deleteTutorial(id)
  }

  return (
    <div className="app-screen">
      <div className="section-title">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn btn-ghost" onClick={() => navigate(-1)} style={{ padding: 4 }}>
            <ChevronLeft size={24} />
          </button>
          <div>
            <span className="eyebrow">Learn</span>
            <h2>Tutorials</h2>
          </div>
        </div>
        {isAdmin && (
          <button className="btn btn-outline" style={{ padding: '8px 14px', fontSize: 13 }} onClick={openNew}>
            <Plus size={16} /> Add tutorial
          </button>
        )}
      </div>

      <div className="filter-row">
        {['All', ...categories].map((c) => (
          <button
            key={c}
            className={`chip${categoryFilter === c ? ' selected' : ''}`}
            onClick={() => setCategoryFilter(c)}
          >
            {c}
          </button>
        ))}
      </div>

      {tutorialsLoading &&
        [0, 1, 2].map((i) => (
          <div className="skeleton-row" key={i} style={{ display: 'block', padding: 16 }}>
            <div className="skeleton skeleton-line" style={{ width: '70%', height: 18, marginBottom: 10 }} />
            <div className="skeleton skeleton-line" style={{ width: '45%', height: 10, marginBottom: 10 }} />
            <div className="skeleton skeleton-line" style={{ width: '95%' }} />
          </div>
        ))}

      {!tutorialsLoading && filtered.length === 0 && (
        <div style={{ textAlign: 'center', padding: '32px 8px' }}>
          <FileText size={44} style={{ opacity: 0.25, marginBottom: 12 }} />
          <h3 style={{ fontSize: 20, marginBottom: 6 }}>No tutorials yet</h3>
          <p className="field-hint" style={{ marginBottom: 14 }}>
            Guides for musicians, producers, and songwriters will appear here.
          </p>
          {isAdmin && <button className="btn btn-primary" onClick={openNew}>
            <Plus size={16} /> Add your first tutorial
          </button>}
        </div>
      )}

      {!tutorialsLoading &&
        filtered.map((t) => (
          <div key={t.id} style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 16, padding: 16, marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 44, height: 44, borderRadius: 10, background: 'rgba(242,169,59,.12)', border: '1px solid rgba(242,169,59,.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {TYPE_ICON[t.type] || <Play size={16} color="var(--amber)" />}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 900, fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.title}</div>
                <div className="field-hint" style={{ fontSize: 12 }}>
                  {[t.category, t.type].filter(Boolean).join(' · ')}
                </div>
              </div>
              {isAdmin && (
                <div style={{ display: 'flex', gap: 6 }}>
                  <button className="btn btn-ghost" style={{ color: 'var(--amber)' }} onClick={() => openEdit(t)} title="Edit">
                    <Pencil size={15} />
                  </button>
                  <button className="btn btn-ghost" style={{ color: 'var(--venue-red)' }} onClick={() => handleDelete(t.id)} title="Delete">
                    <Trash2 size={15} />
                  </button>
                </div>
              )}
            </div>
            {t.description && (
              <p className="field-hint" style={{ marginTop: 8, marginBottom: 12 }}>{t.description}</p>
            )}
            <button
              className="btn btn-outline"
              style={{ width: '100%', padding: '12px 14px', fontSize: 14, textAlign: 'left' }}
              onClick={() => navigate(`/tutorials/${t.id}`)}
            >
              {t.type === 'video' ? <><Play size={16} /> Watch video</> : <><FileText size={16} /> Read {t.type}</>}
            </button>
            {isAdmin && editingId === t.id && (
              <div style={{ marginTop: 12, background: 'var(--bg-soft)', border: '1px solid var(--line-strong)', borderRadius: 12, padding: 14 }}>
                <div className="field">
                  <label>Title</label>
                  <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
                </div>
                <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                  {['video', 'article', 'pdf'].map((type) => (
                    <button
                      key={type}
                      type="button"
                      className={`chip${draft.type === type ? ' selected' : ''}`}
                      onClick={() => setDraft({ ...draft, type })}
                    >
                      {type}
                    </button>
                  ))}
                </div>
                <div className="field">
                  <label>Link</label>
                  <input value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} placeholder="https://youtube.com/watch?v=..." />
                </div>
                <div className="field">
                  <label>Category</label>
                  <input value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })} placeholder="e.g. Mixing, Vocals" />
                </div>
                <div className="field">
                  <label>Description</label>
                  <textarea value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} rows={2} />
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-primary" disabled={formErr ? true : false} onClick={handleSave}>Save</button>
                  <button className="btn btn-ghost" onClick={() => { setEditingId(null); setFormErr('') }}>Cancel</button>
                </div>
                {formErr && <p className="field-hint" style={{ color: 'var(--venue-red)', marginTop: 8 }}>{formErr}</p>}
              </div>
            )}
          </div>
        ))}

      <p className="field-hint" style={{ fontSize: 11, marginTop: 10 }}>
        Admin: add tutorials in Supabase (table `tutorials`) or tap “Add tutorial” above. Video links open on YouTube; articles/PDFs open in-app.
      </p>
    </div>
  )
}
