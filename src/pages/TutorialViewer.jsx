import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useState } from 'react'
import { ArrowLeft, Play, FileText, ExternalLink } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'

const TYPE_ICON = {
  video: <Play size={32} color="var(--amber)" />,
  article: <FileText size={32} color="var(--amber)" />,
  pdf: <FileText size={32} color="var(--amber)" />
}

export default function TutorialViewer() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { tutorials } = useApp()
  const tutorial = tutorials.find((t) => t.id === id)
  const [external, setExternal] = useState(false)

  if (!tutorial) return <Navigate to="/tutorials" replace />

  const isVideo = tutorial.type === 'video'
  const isYouTube = /youtube\.com\/embed\/|youtu\.be\//.test(tutorial.url || '')
  const embedUrl = isYouTube ? tutorial.url : null

  return (
    <div className="app-screen">
      <button className="btn btn-ghost" onClick={() => navigate('/tutorials')} style={{ padding: 4, marginBottom: 12 }}>
        <ArrowLeft size={22} />
      </button>

      <div style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 48, height: 48, borderRadius: 12, background: 'rgba(242,169,59,.12)', border: '1px solid rgba(242,169,59,.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            {TYPE_ICON[tutorial.type]}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 style={{ fontSize: 22, marginBottom: 4 }}>{tutorial.title}</h2>
            <div className="field-hint" style={{ fontSize: 12 }}>
              {tutorial.category} · {tutorial.type}
            </div>
          </div>
        </div>
        {tutorial.description && (
          <p style={{ marginTop: 8, fontSize: 14, lineHeight: 1.6 }}>{tutorial.description}</p>
        )}
      </div>

      <div style={{ background: '#000', borderRadius: 20, border: '1px solid var(--line-strong)', overflow: 'hidden', marginBottom: 16, minHeight: 300 }}>
        {isVideo && embedUrl ? (
          <iframe
            src={embedUrl}
            title={tutorial.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            style={{ width: '100%', height: 300, border: 'none', display: 'block' }}
          />
        ) : (
          <div style={{ width: '100%', height: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', background: 'var(--bg-elevated)' }}>
            <div style={{ textAlign: 'center' }}>
              {TYPE_ICON[tutorial.type]}
              <p className="field-hint" style={{ marginTop: 10 }}>
                {tutorial.type === 'pdf' ? 'PDF document' : 'Article'}
              </p>
            </div>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
        <button
          className="btn btn-primary"
          style={{ flex: 1 }}
          onClick={() => {
            if (isVideo && embedUrl) {
              window.open(tutorial.url, '_blank')
            } else {
              setExternal(true)
            }
          }}
        >
          {isVideo && embedUrl ? <><ExternalLink size={16} /> Open on YouTube</> : <><ExternalLink size={16} /> Open link</>}
        </button>
        <Link to="/tutorials" className="btn btn-ghost" style={{ flex: 1 }}>
          <ArrowLeft size={16} /> Back
        </Link>
      </div>

      {external && (
        <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 14, padding: 14, marginBottom: 14 }}>
          <p className="field-hint" style={{ marginBottom: 8 }}>Opening in a new tab…</p>
          <a href={tutorial.url} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-block">
            <ExternalLink size={16} /> Continue to {new URL(tutorial.url).hostname}
          </a>
        </div>
      )}

      <p className="field-hint" style={{ fontSize: 11 }}>
        Want more tutorials here? Ask an admin to add them in Supabase (table `tutorials`).
      </p>
    </div>
  )
}
