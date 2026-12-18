import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Trash2, Eye, EyeOff, Pencil, ArrowUp, ArrowDown, X, Smartphone, LayoutTemplate } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { fetchAllPosters, createPoster, updatePoster, setPosterActive, deletePoster, movePoster } from '../lib/posters'

const PLACEMENTS = {
  home: { label: 'Home banner', icon: LayoutTemplate, hint: 'Featured banners in the Home screen carousel. They appear before events and Rank #1.', ratio: '16:10 image works best', fields: ['tag', 'title', 'subtitle', 'link'] },
  open: { label: 'Open-app banner', icon: Smartphone, hint: 'Full-screen poster shown when the app opens. It alternates with the Rank #1 artist.', ratio: 'Portrait 3:4 or 4:5 works best', fields: ['title', 'link'] }
}

export default function AdminPosterManager() {
  const { profile } = useApp()
  const [placement, setPlacement] = useState('home')
  const [items, setItems] = useState([])
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [editor, setEditor] = useState(null) // null | { poster|null, form, file, preview }
  const fileRef = useRef(null)
  const cfg = PLACEMENTS[placement]

  async function load(p = placement) {
    const { data, error } = await fetchAllPosters(p)
    if (error && /relation|does not exist/i.test(error.message)) setMsg('Run supabase/migrations/app_posters.sql in Supabase first.')
    setItems(data)
  }
  useEffect(() => { setMsg(''); setEditor(null); load(placement) }, [placement])

  function openEditor(poster) {
    setMsg('')
    setEditor({
      poster,
      form: { tag: poster?.tag || '', title: poster?.title || '', subtitle: poster?.subtitle || '', link: poster?.link || '' },
      file: null,
      preview: poster?.image_url || null
    })
  }

  function pickFile(e) {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) return setMsg('Please choose an image file.')
    if (file.size > 10 * 1024 * 1024) return setMsg('Image must be under 10 MB.')
    setMsg('')
    setEditor((ed) => ({ ...ed, file, preview: URL.createObjectURL(file) }))
    if (fileRef.current) fileRef.current.value = ''
  }

  async function save() {
    const { poster, form, file } = editor
    if (!poster && !file) return setMsg('Choose an image first.')
    setBusy(true); setMsg('')
    const fields = { title: form.title.trim() || null, link: form.link.trim() || null }
    if (cfg.fields.includes('tag')) fields.tag = form.tag.trim() || null
    if (cfg.fields.includes('subtitle')) fields.subtitle = form.subtitle.trim() || null
    const res = poster
      ? await updatePoster(poster, fields, file, profile.id)
      : await createPoster(file, { placement, userId: profile.id, ...fields })
    setBusy(false)
    if (res.error) return setMsg(res.error)
    setEditor(null)
    setMsg(poster ? 'Saved.' : 'Added.')
    load()
  }

  const set = (k) => (e) => setEditor((ed) => ({ ...ed, form: { ...ed.form, [k]: e.target.value } }))

  return (
    <div className="pm-card">
      <h3 style={{ marginBottom: 4 }}>Banners</h3>
      <div className="lb-tabs" style={{ gridTemplateColumns: '1fr 1fr', marginTop: 10 }} role="tablist">
        {Object.entries(PLACEMENTS).map(([id, c]) => (
          <button key={id} role="tab" aria-selected={placement === id} className={`lb-tab${placement === id ? ' active' : ''}`} onClick={() => setPlacement(id)}>
            <c.icon size={15} /> {c.label}
          </button>
        ))}
      </div>
      <p className="field-hint">{cfg.hint} <em>{cfg.ratio}.</em></p>

      <button className="btn btn-primary btn-block" style={{ marginTop: 12 }} onClick={() => openEditor(null)}>
        <ImagePlus size={18} /> Add {cfg.label.toLowerCase()}
      </button>
      {msg && !editor && <p className="field-hint" style={{ marginTop: 10 }} role="status">{msg}</p>}

      {items.length > 0 && (
        <div className="pm-grid">
          {items.map((p, i) => (
            <div key={p.id} className={`pm-item${p.active ? '' : ' off'}`}>
              {(p.title || p.tag) && <div className="pm-item__title">{p.tag ? `${p.tag} · ` : ''}{p.title}</div>}
              <img src={p.image_url} alt={p.title || 'Banner'} loading="lazy" />
              <div className="pm-item__bar">
                <button onClick={() => openEditor(p)} aria-label="Edit"><Pencil size={14} /></button>
                <button onClick={async () => { await setPosterActive(p.id, !p.active); load() }} aria-label={p.active ? 'Hide' : 'Show'}>
                  {p.active ? <Eye size={14} /> : <EyeOff size={14} />}
                </button>
                <button disabled={i === 0} onClick={async () => { await movePoster(items, i, -1); load() }} aria-label="Move up"><ArrowUp size={14} /></button>
                <button disabled={i === items.length - 1} onClick={async () => { await movePoster(items, i, 1); load() }} aria-label="Move down"><ArrowDown size={14} /></button>
                <button className="danger" onClick={async () => { if (confirm('Delete this banner?')) { await deletePoster(p); load() } }} aria-label="Delete"><Trash2 size={14} /></button>
              </div>
            </div>
          ))}
        </div>
      )}
      {!items.length && <p className="field-hint" style={{ marginTop: 14 }}>No {cfg.label.toLowerCase()}s yet.</p>}

      {editor && (
        <div className="pcx-sheet" onClick={() => !busy && setEditor(null)}>
          <div className="pcx-sheet__panel" onClick={(e) => e.stopPropagation()} style={{ maxHeight: '88vh', overflowY: 'auto' }}>
            <div className="pcx-sheet__head">
              <h3>{editor.poster ? 'Edit' : 'New'} {cfg.label.toLowerCase()}</h3>
              <button className="btn-ghost" onClick={() => setEditor(null)} aria-label="Close"><X size={20} /></button>
            </div>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={pickFile} />
            <button className="pm-drop" onClick={() => fileRef.current?.click()}>
              {editor.preview ? <img src={editor.preview} alt="Preview" /> : <span><ImagePlus size={26} /> Choose image</span>}
              {editor.preview && <em>Tap to replace image</em>}
            </button>
            {cfg.fields.includes('tag') && (
              <div className="field" style={{ marginTop: 12 }}><label>Tag (small pill)</label><input value={editor.form.tag} onChange={set('tag')} placeholder="NEW · EVENT · SPOTLIGHT" maxLength={24} /></div>
            )}
            <div className="field" style={{ marginTop: 12 }}><label>Title</label><input value={editor.form.title} onChange={set('title')} placeholder="Open Mic Night — Friday" maxLength={80} /></div>
            {cfg.fields.includes('subtitle') && (
              <div className="field" style={{ marginTop: 12 }}><label>Subtitle</label><input value={editor.form.subtitle} onChange={set('subtitle')} placeholder="Dec 20 · Santa Rosa" maxLength={90} /></div>
            )}
            <div className="field" style={{ marginTop: 12 }}><label>Link (optional)</label><input value={editor.form.link} onChange={set('link')} placeholder="https://… or /events" inputMode="url" /></div>
            {msg && <p className="field-hint" style={{ marginTop: 10, color: 'var(--danger)' }} role="alert">{msg}</p>}
            <button className="btn btn-primary btn-block" style={{ marginTop: 14 }} disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save banner'}</button>
          </div>
        </div>
      )}
    </div>
  )
}
