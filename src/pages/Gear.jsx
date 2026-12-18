import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Guitar } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { GEAR_CATEGORIES, GEAR_TYPES } from '../data/options.js'

export function peso(price) {
  if (price == null) return null
  return `₱${Number(price).toLocaleString()}`
}

export function gearBadge(listing) {
  if (listing.listingType === 'sell') return peso(listing.price) || 'For sale'
  if (listing.listingType === 'trade') return 'For trade'
  return peso(listing.price) ? `${peso(listing.price)} / trade` : 'Sale or trade'
}

export default function Gear() {
  const { gearListings, gearLoading } = useApp()
  const [typeFilter, setTypeFilter] = useState('all') // 'all' | 'sell' | 'trade'
  const [catFilter, setCatFilter] = useState('All')
  const [showSold, setShowSold] = useState(false)

  const filtered = useMemo(() => {
    return gearListings.filter((g) => {
      if (!showSold && g.isSold) return false
      if (typeFilter === 'sell' && !(g.listingType === 'sell' || g.listingType === 'either')) return false
      if (typeFilter === 'trade' && !(g.listingType === 'trade' || g.listingType === 'either')) return false
      if (catFilter !== 'All' && g.category !== catFilter) return false
      return true
    })
  }, [gearListings, typeFilter, catFilter, showSold])

  return (
    <div className="app-screen">
      <div className="section-title">
        <div>
          <span className="eyebrow">Buy · sell · trade</span>
          <h2>Gear Exchange</h2>
        </div>
      </div>

      <div className="filter-row">
        {[{ id: 'all', label: 'All' }, ...GEAR_TYPES.map((t) => ({ id: t.id, label: t.label }))].map((t) => (
          <button
            key={t.id}
            className={`chip${typeFilter === t.id ? ' selected' : ''}`}
            onClick={() => setTypeFilter(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="filter-row">
        {['All', ...GEAR_CATEGORIES].map((c) => (
          <button
            key={c}
            className={`chip${catFilter === c ? ' selected' : ''}`}
            onClick={() => setCatFilter(c)}
          >
            {c}
          </button>
        ))}
      </div>
      <button
        className={`chip${showSold ? ' selected' : ''}`}
        style={{ marginBottom: 14 }}
        onClick={() => setShowSold((v) => !v)}
      >
        {showSold ? 'Showing sold ✓' : 'Show sold'}
      </button>

      {gearLoading &&
        [0, 1, 2].map((i) => (
          <div className="skeleton-row" key={i} style={{ display: 'block', padding: 16 }}>
            <div className="skeleton skeleton-line" style={{ width: '70%', height: 18, marginBottom: 10 }} />
            <div className="skeleton skeleton-line" style={{ width: '45%', height: 10, marginBottom: 10 }} />
            <div className="skeleton skeleton-line" style={{ width: '95%' }} />
          </div>
        ))}

      {!gearLoading && filtered.length === 0 && (
        <EmptyState
          icon={<Guitar size={32} color="var(--amber)" />}
          title="No gear matches"
          subtitle="Try other filters — or list your own instrument."
        />
      )}

      {!gearLoading &&
        filtered.map((g, i) => (
          <Link
            to={`/gear/${g.id}`}
            className="gig-card"
            key={g.id}
            style={{ animationDelay: `${i * 45}ms`, opacity: g.isSold ? 0.65 : 1 }}
          >
            <div style={{ display: 'flex', gap: 12 }}>
              {g.photoUrl ? (
                <img
                  src={g.photoUrl}
                  alt=""
                  style={{ width: 72, height: 72, borderRadius: 12, objectFit: 'cover', flexShrink: 0, background: 'var(--bg-soft)' }}
                />
              ) : (
                <div style={{ width: 72, height: 72, borderRadius: 12, background: 'var(--bg-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Guitar size={28} style={{ opacity: 0.4 }} />
                </div>
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="gig-card__title">
                  {g.isSold && <span style={{ color: 'var(--venue-red)', marginRight: 8, fontSize: 12 }}>SOLD</span>}
                  {g.title}
                </div>
                <div className="gig-card__meta">
                  {gearBadge(g)} &middot; {g.condition}
                </div>
                <div className="gig-card__meta">
                  {g.category}{g.location ? ` · ${g.location}` : ''} &middot; {g.sellerName} &middot; {g.postedAgo}
                </div>
              </div>
            </div>
          </Link>
        ))}

      <p className="field-hint" style={{ fontSize: 11, marginTop: 8 }}>
        Meet in a public place, test before paying. Never send deposits to strangers.
      </p>

      <Link to="/gear/new" className="fab" aria-label="List your gear">
        <Plus size={22} />
      </Link>
    </div>
  )
}
