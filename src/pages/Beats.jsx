import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Music } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import EmptyState from '../components/EmptyState.jsx'

export function beatPrice(b) {
  const parts = []
  if (b.priceLease != null) parts.push(`Lease ₱${Number(b.priceLease).toLocaleString()}`)
  if (b.priceExclusive != null) parts.push(`Excl. ₱${Number(b.priceExclusive).toLocaleString()}`)
  return parts.length ? parts.join(' / ') : 'Contact for price'
}

export default function Beats() {
  const { beats, beatsLoading } = useApp()
  const [genreFilter, setGenreFilter] = useState('All')

  const genres = useMemo(() => [...new Set(beats.map((b) => b.genre).filter(Boolean))], [beats])

  const filtered = useMemo(() => {
    return beats.filter((b) => {
      if (genreFilter !== 'All' && b.genre !== genreFilter) return false
      return true
    })
  }, [beats, genreFilter])

  return (
    <div className="app-screen">
      <div className="section-title">
        <div>
          <span className="eyebrow">Producer marketplace</span>
          <h2>Beats & Instrumentals</h2>
        </div>
        <Link to="/beats/new" className="fab" aria-label="Upload a beat">
          <Plus size={22} />
        </Link>
      </div>

      <div className="filter-row">
        {['All', ...genres].map((g) => (
          <button
            key={g}
            className={`chip${genreFilter === g ? ' selected' : ''}`}
            onClick={() => setGenreFilter(g)}
          >
            {g}
          </button>
        ))}
      </div>

      {beatsLoading &&
        [0, 1, 2].map((i) => (
          <div className="skeleton-row" key={i} style={{ display: 'block', padding: 16 }}>
            <div className="skeleton skeleton-line" style={{ width: '70%', height: 18, marginBottom: 10 }} />
            <div className="skeleton skeleton-line" style={{ width: '45%', height: 10, marginBottom: 10 }} />
            <div className="skeleton skeleton-line" style={{ width: '95%' }} />
          </div>
        ))}

      {!beatsLoading && filtered.length === 0 && (
        <EmptyState
          icon={<Music size={32} color="var(--amber)" />}
          title="No beats yet"
          subtitle="Be the first producer to upload a beat."
        />
      )}

      {!beatsLoading &&
        filtered.map((b, i) => (
          <Link
            to={`/beats/${b.id}`}
            className="gig-card"
            key={b.id}
            style={{ animationDelay: `${i * 45}ms`, opacity: b.isSold ? 0.65 : 1 }}
          >
            <div style={{ position: 'relative', borderRadius: 12, overflow: 'hidden', border: '1px solid var(--line-strong)', background: '#000' }}>
              {b.coverUrl ? (
                <img src={b.coverUrl} alt={b.title} style={{ width: '100%', height: 140, objectFit: 'cover', display: 'block' }} />
              ) : (
                <div style={{ width: '100%', height: 140, background: 'var(--bg-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Music size={40} style={{ opacity: 0.3 }} />
                </div>
              )}
              {b.isSold && <span style={{ position: 'absolute', top: 8, left: 8, background: 'rgba(193,68,60,.8)', color: '#fff', fontSize: 11, fontWeight: 900, padding: '2px 8px', borderRadius: 6 }}>SOLD</span>}
            </div>
            <div className="gig-card__title">{b.title}</div>
            <div className="gig-card__meta">
              {beatPrice(b)} &middot; {b.genre || ''}{b.bpm ? ` · ${b.bpm} BPM` : ''}{b.mood ? ` · ${b.mood}` : ''}
            </div>
            <div className="gig-card__meta">
              {b.producerName} &middot; {b.postedAgo}
            </div>
          </Link>
        ))}

      <p className="field-hint" style={{ fontSize: 11, marginTop: 8 }}>
        Preview in-app, contact the producer, agree on lease vs exclusive rights outside the app. No in-app payments.
      </p>
    </div>
  )
}
