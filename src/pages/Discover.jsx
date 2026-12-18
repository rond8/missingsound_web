import { useMemo, useRef, useState, useEffect } from 'react'
import { X, Heart, PartyPopper, SlidersHorizontal, ChevronDown, Plus } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import TicketCard from '../components/TicketCard.jsx'
import AvatarCircle from '../components/AvatarCircle.jsx'
import StoryViewer from '../components/StoryViewer.jsx'
import { INSTRUMENTS, GENRES } from '../data/options.js'
import { prepareInterstitial, showInterstitial } from '../lib/adMob'

const THRESHOLD = 100
const FLY_DISTANCE = 700

export default function Discover() {
  const { musicians, musiciansLoading, swipesMap, swipe, profile, fetchActiveStories, deleteStory, userId } = useApp()

  const [dragX, setDragX] = useState(0)
  const [dragY, setDragY] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const [exiting, setExiting] = useState(null) // 'left' | 'right' | null
  const startRef = useRef({ x: 0, y: 0 })
  const swipeCountRef = useRef(0)

  const [showFilters, setShowFilters] = useState(false)
  const [instrumentFilter, setInstrumentFilter] = useState('All')
  const [genreFilter, setGenreFilter] = useState('All')
  const [openClientsOnly, setOpenClientsOnly] = useState(false)
  const [locationFilter, setLocationFilter] = useState('')
  const [sortByDistance, setSortByDistance] = useState(false)
  const [storyGroups, setStoryGroups] = useState([])
  const [viewerIndex, setViewerIndex] = useState(null)

  useEffect(() => {
    prepareInterstitial().catch(err => console.error('Interstitial prep failed:', err))
    fetchActiveStories().then(setStoryGroups).catch(err => console.error('Stories failed:', err))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const activeFilterCount =
    (instrumentFilter !== 'All' ? 1 : 0) +
    (genreFilter !== 'All' ? 1 : 0) +
    (openClientsOnly ? 1 : 0) +
    (locationFilter.trim() ? 1 : 0) +
    (sortByDistance ? 1 : 0)

  function clearFilters() {
    setInstrumentFilter('All')
    setGenreFilter('All')
    setOpenClientsOnly(false)
    setLocationFilter('')
    setSortByDistance(false)
  }

  function getDistance(lat1, lon1, lat2, lon2) {
    if (!lat1 || !lon1 || !lat2 || !lon2) return Infinity
    const R = 6371 // Radius of the earth in km
    const dLat = (lat2 - lat1) * Math.PI / 180
    const dLon = (lon2 - lon1) * Math.PI / 180
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2)
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
    return R * c
  }

  const queue = useMemo(() => {
    const loc = locationFilter.trim().toLowerCase()
    let filtered = musicians.filter((m) => {
      if ((m.accountType || 'Band Member') !== 'Band Member') return false
      if (swipesMap[m.id]) return false
      if (instrumentFilter !== 'All' && !m.instruments.includes(instrumentFilter)) return false
      if (genreFilter !== 'All' && !m.genres.includes(genreFilter)) return false
      if (openClientsOnly && !m.openForClients) return false
      if (loc && !(m.location.toLowerCase().includes(loc) || m.name.toLowerCase().includes(loc))) return false
      return true
    })

    if (sortByDistance && profile?.latitude && profile?.longitude) {
      filtered.sort((a, b) => {
        const distA = getDistance(profile.latitude, profile.longitude, a.latitude, a.longitude)
        const distB = getDistance(profile.latitude, profile.longitude, b.latitude, b.longitude)
        return distA - distB
      })
    }
    return filtered
  }, [musicians, swipesMap, instrumentFilter, genreFilter, openClientsOnly, locationFilter, sortByDistance, profile])
  const current = queue[0]

  function commitSwipe(direction) {
    if (!current || exiting) return
    setExiting(direction)
    setIsDragging(false)
    setDragX(direction === 'right' ? FLY_DISTANCE : -FLY_DISTANCE)

    swipeCountRef.current += 1
    if (swipeCountRef.current >= 5) {
      swipeCountRef.current = 0
      showInterstitial()
        .then(() => prepareInterstitial())
        .catch(err => console.error('Interstitial show failed:', err))
    }

    setTimeout(() => {
      swipe(current.id, direction === 'right' ? 'liked' : 'passed')
      setExiting(null)
      setDragX(0)
      setDragY(0)
    }, 260)
  }

  function onPointerDown(e) {
    if (exiting || !current) return
    startRef.current = { x: e.clientX, y: e.clientY }
    setIsDragging(true)
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }

  function onPointerMove(e) {
    if (!isDragging) return
    setDragX(e.clientX - startRef.current.x)
    setDragY(e.clientY - startRef.current.y)
  }

  function endDrag() {
    if (!isDragging) return
    setIsDragging(false)
    if (dragX > THRESHOLD) commitSwipe('right')
    else if (dragX < -THRESHOLD) commitSwipe('left')
    else {
      setDragX(0)
      setDragY(0)
    }
  }

  const likeOpacity = Math.min(Math.max(dragX, 0) / 90, 1)
  const passOpacity = Math.min(Math.max(-dragX, 0) / 90, 1)
  const cardTransform = `translate(${dragX}px, ${dragY * 0.18}px) rotate(${dragX / 14}deg)`

  return (
    <div className="app-screen">
      <div className="top-bar">
        <div>
          <span className="eyebrow">The noticeboard</span>
          <h2 style={{ fontSize: 26 }}>Discover</h2>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {!musiciansLoading && <span className="field-hint">{queue.length} left</span>}
          <button
            className="btn btn-outline filter-toggle"
            style={{ padding: '8px 12px', fontSize: 13 }}
            onClick={() => setShowFilters((v) => !v)}
          >
            <SlidersHorizontal size={14} />
            Filters
            {activeFilterCount > 0 && <span className="filter-count">{activeFilterCount}</span>}
            <ChevronDown
              size={14}
              style={{ transform: showFilters ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }}
            />
          </button>
        </div>
      </div>

      {/* Stories rail */}
      {storyGroups.length > 0 && (
        <div style={{ display: 'flex', gap: 14, overflowX: 'auto', padding: '4px 2px 14px', scrollbarWidth: 'none' }}>
          {storyGroups.map((g, i) => (
            <button
              key={g.userId}
              onClick={() => setViewerIndex(i)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, flexShrink: 0 }}
            >
              <div style={{ borderRadius: '50%', padding: 3, background: 'conic-gradient(from 120deg, var(--amber), var(--venue-red), #FFD700, var(--amber))' }}>
                <AvatarCircle url={g.author?.avatarUrl} name={g.author?.name} swatch={g.author?.swatch} size={58} style={{ border: '3px solid var(--bg)' }} />
              </div>
              <span style={{ fontSize: 11, color: 'var(--paper)', maxWidth: 66, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {g.userId === userId ? 'You' : g.author?.name}
              </span>
            </button>
          ))}
        </div>
      )}
      {viewerIndex !== null && storyGroups[viewerIndex] && (
        <StoryViewer
          groups={storyGroups}
          startIndex={viewerIndex}
          userId={userId}
          onClose={() => setViewerIndex(null)}
          onDelete={async (storyId) => {
            await deleteStory(storyId)
            setStoryGroups((prev) =>
              prev
                .map((g) => ({ ...g, items: g.items.filter((s) => s.id !== storyId) }))
                .filter((g) => g.items.length > 0)
            )
          }}
        />
      )}

      {showFilters && (
        <div className="filter-panel">
          <div className="field">
            <label htmlFor="loc-search">Search by name or location</label>
            <input
              id="loc-search"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              placeholder="e.g. Austin, TX"
            />
          </div>

          <div className="field">
            <label>Instrument</label>
            <div className="chip-select">
              {['All', ...INSTRUMENTS].map((i) => (
                <button
                  key={i}
                  className={`chip${instrumentFilter === i ? ' selected' : ''}`}
                  onClick={() => setInstrumentFilter(i)}
                >
                  {i}
                </button>
              ))}
            </div>
          </div>

          <div className="field" style={{ marginBottom: 6 }}>
            <label>Availability</label>
            <button
              className={`chip${openClientsOnly ? ' selected' : ''}`}
              onClick={() => setOpenClientsOnly((v) => !v)}
            >
              Open for clients only
            </button>
          </div>

          <div className="field" style={{ marginBottom: 6 }}>
            <label>Genre</label>
            <div className="chip-select">
              {['All', ...GENRES].map((g) => (
                <button
                  key={g}
                  className={`chip${genreFilter === g ? ' selected' : ''}`}
                  onClick={() => setGenreFilter(g)}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          <div className="field" style={{ marginBottom: 12 }}>
            <label>Sort order</label>
            <button
              className={`chip${sortByDistance ? ' selected' : ''}`}
              onClick={() => setSortByDistance(!sortByDistance)}
              disabled={!profile?.latitude}
            >
              {profile?.latitude ? 'Nearby first' : 'Nearby (location required)'}
            </button>
          </div>

          {activeFilterCount > 0 && (
            <button className="btn btn-outline btn-block" style={{ marginTop: 14 }} onClick={clearFilters}>
              Clear filters
            </button>
          )}
        </div>
      )}

      <div className="deck">
        {musiciansLoading && (
          <div className="deck-card">
            <div className="skeleton-ticket">
              <div className="skeleton skeleton-line" style={{ width: '55%', height: 22 }} />
              <div className="skeleton skeleton-line" style={{ width: '75%' }} />
              <div style={{ display: 'flex', gap: 8 }}>
                <div className="skeleton skeleton-line" style={{ width: 70, height: 22, borderRadius: 999 }} />
                <div className="skeleton skeleton-line" style={{ width: 90, height: 22, borderRadius: 999 }} />
              </div>
              <div className="skeleton skeleton-line" style={{ width: '100%' }} />
              <div className="skeleton skeleton-line" style={{ width: '90%' }} />
              <div className="skeleton skeleton-line" style={{ width: '60%' }} />
            </div>
          </div>
        )}

        {!musiciansLoading && !current && (
          <div className="deck-empty">
            <PartyPopper size={34} color="var(--amber)" />
            {activeFilterCount > 0 ? (
              <>
                <h3 style={{ color: 'var(--paper)', fontSize: 20 }}>No one matches these filters</h3>
                <p>Try widening your search, or clear filters to see everyone.</p>
                <button className="btn btn-outline" onClick={clearFilters}>
                  Clear filters
                </button>
              </>
            ) : (
              <>
                <h3 style={{ color: 'var(--paper)', fontSize: 20 }}>You've seen all Band Members for now</h3>
                <p>Check back later for more Band Member profiles, or go post a gig of your own.</p>
              </>
            )}
          </div>
        )}

        {!musiciansLoading && current && (
          <div
            className={`deck-card${isDragging ? ' dragging' : ''}`}
            style={{
              transform: cardTransform,
              transition: isDragging ? 'none' : 'transform 0.28s cubic-bezier(0.22, 0.8, 0.36, 1)',
              opacity: exiting ? 0.4 : 1
            }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onPointerLeave={isDragging ? endDrag : undefined}
          >
            {likeOpacity > 0 && (
              <span className="swipe-stamp like" style={{ opacity: likeOpacity }}>
                Like
              </span>
            )}
            {passOpacity > 0 && (
              <span className="swipe-stamp pass" style={{ opacity: passOpacity }}>
                Pass
              </span>
            )}
            <TicketCard musician={current} />
          </div>
        )}
      </div>

      {!musiciansLoading && current && (
        <>
          <div className="swipe-controls">
            <button aria-label="Pass" className="btn btn-icon pass" onClick={() => commitSwipe('left')}>
              <X size={24} />
            </button>
            <button aria-label="Like" className="btn btn-icon like" onClick={() => commitSwipe('right')}>
              <Heart size={24} />
            </button>
          </div>
          <p className="swipe-hint">Drag the card, or tap a button</p>
        </>
      )}
    </div>
  )
}
