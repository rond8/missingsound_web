import { useEffect, useState } from 'react'
import { X, Crown, ExternalLink, MapPin, Star } from 'lucide-react'
import { fetchActivePosters, fetchRankOne, nextSlot } from '../lib/posters'

/*
  Full-screen poster shown when the app opens.
  Alternates: Rank #1 musician  <->  photo(s) uploaded by an admin.
  Calls onDone() once it has closed (or if there is nothing to show).
*/
export default function AppPoster({ onDone, onOpenProfile, onNavigate }) {
  const [slot, setSlot] = useState(null)
  const [rank1, setRank1] = useState(null)
  const [closing, setClosing] = useState(false)

  useEffect(() => {
    let alive = true
    ;(async () => {
      const [admin, top] = await Promise.all([fetchActivePosters('open'), fetchRankOne()])
      if (!alive) return
      let s = nextSlot(admin)
      // Fall back to whichever side actually has content.
      if (s.kind === 'rank1' && !top && admin.length) s = { kind: 'admin', poster: admin[0] }
      if (s.kind === 'rank1' && !top) return onDone()
      setRank1(top)
      setSlot(s)
    })().catch(onDone)
    return () => { alive = false }
  }, [])

  function close() {
    setClosing(true)
    setTimeout(onDone, 220)
  }

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (!slot) return null

  const isRank = slot.kind === 'rank1'
  const photo = isRank ? rank1?.avatar_url : slot.poster.image_url

  return (
    <div className={`poster${closing ? ' is-closing' : ''}`} role="dialog" aria-modal="true" aria-label={isRank ? 'Rank number one' : slot.poster.title || 'Featured poster'}>
      <div className="poster__bg" style={photo ? { backgroundImage: `url(${photo})` } : { background: rank1?.swatch || '#c4162b' }} />
      <div className="poster__shade" />
      <button className="poster__close" onClick={close} aria-label="Close poster"><X size={22} /></button>

      {isRank ? (
        <div className="poster__card poster__card--rank">
          <div className="poster__kicker"><Crown size={14} /> Missing Sound · Rank</div>
          <div className="poster__no1">#1</div>
          <div className="poster__frame">
            {photo ? <img src={photo} alt={rank1.name} /> : <span style={{ background: rank1.swatch }}>{rank1.name?.[0]}</span>}
          </div>
          <h2 className="poster__name">{rank1.name}</h2>
          <div className="poster__meta">
            {rank1.instruments?.length ? <span>{rank1.instruments.slice(0, 2).join(' · ')}</span> : null}
            {rank1.location ? <span><MapPin size={12} /> {rank1.location}</span> : null}
          </div>
          <div className="poster__points"><Star size={16} fill="currentColor" /> {rank1.recommend_points} points</div>
          <div className="poster__actions">
            <button className="btn btn-primary" onClick={() => { close(); onOpenProfile?.(rank1.id) }}>View profile</button>
            <button className="btn btn-outline" onClick={close}>Continue</button>
          </div>
        </div>
      ) : (
        <div className="poster__card poster__card--admin">
          <img className="poster__image" src={slot.poster.image_url} alt={slot.poster.title || 'Featured'} />
          {slot.poster.title && <h2 className="poster__title">{slot.poster.title}</h2>}
          <div className="poster__actions">
            {slot.poster.link && (slot.poster.link.startsWith('/') ? (
              <button className="btn btn-primary" onClick={() => { close(); onNavigate?.(slot.poster.link) }}>
                <ExternalLink size={16} /> Learn more
              </button>
            ) : (
              <a className="btn btn-primary" href={slot.poster.link} target="_blank" rel="noopener noreferrer">
                <ExternalLink size={16} /> Learn more
              </a>
            ))}
            <button className="btn btn-outline" onClick={close}>Continue</button>
          </div>
        </div>
      )}
    </div>
  )
}
