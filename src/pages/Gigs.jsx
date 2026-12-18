import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Speaker } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { INSTRUMENTS } from '../data/options.js'

export default function Gigs() {
  const { gigs, gigsLoading } = useApp()
  const [filter, setFilter] = useState('All')

  const filtered = useMemo(() => {
    if (filter === 'All') return gigs
    return gigs.filter((g) => g.instrumentNeeded.toLowerCase().includes(filter.toLowerCase()))
  }, [gigs, filter])

  return (
    <div className="app-screen">
      <div className="section-title">
        <div>
          <span className="eyebrow">Open calls</span>
          <h2>Gigs</h2>
        </div>
      </div>

      <div className="filter-row">
        {['All', ...INSTRUMENTS].map((i) => (
          <button
            key={i}
            className={`chip${filter === i ? ' selected' : ''}`}
            onClick={() => setFilter(i)}
          >
            {i}
          </button>
        ))}
      </div>

      {gigsLoading &&
        [0, 1, 2].map((i) => (
          <div className="skeleton-row" key={i} style={{ display: 'block', padding: 16 }}>
            <div className="skeleton skeleton-line" style={{ width: '70%', height: 18, marginBottom: 10 }} />
            <div className="skeleton skeleton-line" style={{ width: '45%', height: 10, marginBottom: 10 }} />
            <div className="skeleton skeleton-line" style={{ width: '95%' }} />
          </div>
        ))}

      {!gigsLoading && filtered.length === 0 && (
        <EmptyState
          icon={<Speaker size={32} color="var(--amber)" />}
          title="No open calls for this instrument"
          subtitle="Try a different filter, or post one yourself."
        />
      )}

      {!gigsLoading &&
        filtered.map((g, i) => (
          <Link
            to={`/gigs/${g.id}`}
            className="gig-card"
            key={g.id}
            style={{ animationDelay: `${i * 45}ms` }}
          >
            <div className="gig-card__title">
              {g.boosted && <span style={{ color: 'var(--amber)', marginRight: 8 }}>▲</span>}
              {g.title}
            </div>
            <div className="gig-card__meta">
              {g.instrumentNeeded} &middot; {g.location} &middot; {g.postedAgo}{g.boosted ? ' · BOOSTED' : ''}
            </div>
            <div className="gig-card__desc">{g.description}</div>
          </Link>
        ))}

      <Link to="/gigs/new" className="fab" aria-label="Post a gig">
        <Plus size={22} />
      </Link>
    </div>
  )
}
