import { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { RefreshCw, ChevronRight, Crown, Layers, CalendarDays, Trophy } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { supabase } from '../lib/supabaseClient'
import { fetchActivePosters } from '../lib/posters'
import { fetchTopSongOfMonth } from '../lib/songRatings.js'
import cardBack from '../assets/card-back.jpg'
import Mascot from '../components/Mascot.jsx'

const pad = (n) => String(n).padStart(2, '0')
const fmtDate = (d) => {
  try { return new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) } catch { return '' }
}

/** Scroll-snap carousel hook: tracks the current page index. */
function usePager(count, step = null) {
  const ref = useRef(null)
  const [index, setIndex] = useState(0)
  const onScroll = useCallback(() => {
    const el = ref.current
    if (!el || !count) return
    const w = step || el.clientWidth || 1
    setIndex(Math.min(count - 1, Math.max(0, Math.round(el.scrollLeft / w))))
  }, [count, step])
  return { ref, index, onScroll }
}

function Counter({ index, total }) {
  return (
    <span className="wv-counter" aria-label={`Page ${index + 1} of ${total}`}>
      <b>{pad(index + 1)}</b><i /><span>{pad(total)}</span>
    </span>
  )
}

function Avatar({ person, size = 40, round = true }) {
  return (
    <span className={`wv-av${round ? '' : ' sq'}`} style={{ width: size, height: size, background: person.swatch || '#3a1a1f' }}>
      {person.avatar_url ? <img src={person.avatar_url} alt="" loading="lazy" /> : <b>{person.name?.[0] || '?'}</b>}
    </span>
  )
}

/** Presentational — receives everything as props so it is easy to preview/test. */
export function HomeView({ name, slides, topArtists, newArtists, events, onGo, onShuffle }) {
  const hero = usePager(slides.length)
  const newCols = useMemo(() => {
    const cols = []
    for (let i = 0; i < newArtists.length; i += 3) cols.push(newArtists.slice(i, i + 3))
    return cols
  }, [newArtists])
  const nu = usePager(newCols.length, 240)

  return (
    <div className="app-screen wv">
      {/* ---------- Hero carousel ---------- */}
      <section className="wv-hero" aria-label="Featured">
        <div className="wv-hero__track" ref={hero.ref} onScroll={hero.onScroll}>
          {slides.map((s) => (
            <button key={s.id} className="wv-slide" onClick={() => onGo(s.to, s.href)}>
              <span className={`wv-slide__art${s.card ? ' wv-slide__art--card' : ''}`} style={s.image ? { backgroundImage: `url(${s.image})` } : undefined}>
                {!s.image && !s.card && <span className="wv-slide__glyph">{s.glyph || '♪'}</span>}
              </span>
              <span className="wv-slide__text">
                {s.tag && <span className="wv-pill">{s.tag}</span>}
                <strong>{s.title}</strong>
                {s.subtitle && <small>{s.subtitle}</small>}
              </span>
            </button>
          ))}
        </div>
        <Counter index={hero.index} total={slides.length || 1} />
      </section>

      {/* ---------- Mascot greeting ---------- */}
      <section className="wv-hello">
        <Mascot pose="welcome" size={116} />
        <div>
          <strong>Hi{name ? `, ${name.split(' ')[0]}` : ''}!</strong>
          <span>Ready to jam? Meet new artists and scratch your free card today.</span>
          <button className="wv-hello__cta" onClick={() => onGo('/cards')}>Scratch free card</button>
        </div>
      </section>

      {/* ---------- Meet your artists ---------- */}
      <section className="wv-panel">
        <header className="wv-panel__head">
          <h3>Jam with your Artists!</h3>
          <button className="wv-icon-btn" onClick={onShuffle} aria-label="Shuffle artists"><RefreshCw size={14} /></button>
        </header>
        <div className="wv-chips">
          {topArtists.map((a) => (
            <button key={a.id} className="wv-chip" onClick={() => onGo(`/profile/${a.id}`)}>
              <Avatar person={a} size={28} />
              <span>{a.name}</span>
            </button>
          ))}
        </div>
      </section>

      {/* ---------- New artists ---------- */}
      <section className="wv-panel wv-panel--flush">
        <header className="wv-panel__head">
          <h3>Looking for new artists?</h3>
          {newCols.length > 0 && <Counter index={nu.index} total={newCols.length} />}
        </header>
        <div className="wv-cols" ref={nu.ref} onScroll={nu.onScroll}>
          {newCols.map((col, i) => (
            <div className="wv-col" key={i}>
              {col.map((a) => (
                <button key={a.id} className="wv-row" onClick={() => onGo(`/profile/${a.id}`)}>
                  <span className="wv-row__av">
                    <Avatar person={a} size={58} round={false} />
                    <span className="wv-badge" title={a.instruments?.[0] || ''}>{(a.instruments?.[0] || a.genres?.[0] || '♪')[0]}</span>
                  </span>
                  <span className="wv-row__name">{a.name}</span>
                </button>
              ))}
            </div>
          ))}
          {newCols.length === 0 && <p className="field-hint" style={{ padding: 16 }}>New artists will show up here.</p>}
        </div>
      </section>

      {/* ---------- Upcoming events ---------- */}
      {events.length > 0 && (
        <section className="wv-panel wv-panel--flush">
          <header className="wv-panel__head">
            <h3>Upcoming events</h3>
            <button className="wv-more" onClick={() => onGo('/events')}>See all <ChevronRight size={14} /></button>
          </header>
          <div className="wv-strip">
            {events.map((e) => (
              <button key={e.id} className="wv-event" onClick={() => onGo('/events')}>
                <span className="wv-event__img" style={e.imageUrl ? { backgroundImage: `url(${e.imageUrl})` } : undefined}>
                  {!e.imageUrl && <CalendarDays size={26} />}
                  <span className="wv-event__date">{fmtDate(e.eventDate)}</span>
                </span>
                <strong>{e.title}</strong>
                <small>{e.venue || e.location}</small>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* ---------- Quick links ---------- */}
      <section className="wv-links">
        <button className="wv-link" onClick={() => onGo('/cards')}><Layers size={20} /><span><strong>Artist Cards</strong><small>Scratch your free daily card</small></span><ChevronRight size={16} /></button>
        <button className="wv-link" onClick={() => onGo('/leaderboard')}><Trophy size={20} /><span><strong>Leaderboard</strong><small>Top artists by region &amp; city</small></span><ChevronRight size={16} /></button>
        <button className="wv-link" onClick={() => onGo('/feed')}><Crown size={20} /><span><strong>Audio Feed</strong><small>Fresh samples &amp; covers</small></span><ChevronRight size={16} /></button>
      </section>
      <div style={{ height: 100 }} />
    </div>
  )
}

export default function Home() {
  const navigate = useNavigate()
  const { events, billboard, profile } = useApp()
  const [posters, setPosters] = useState([])
  const [people, setPeople] = useState([])
  const [topSong, setTopSong] = useState(null)
  const [seed, setSeed] = useState(0)

  useEffect(() => {
    let alive = true
    ;(async () => {
      const [p, res, top] = await Promise.all([
        fetchActivePosters('home').catch(() => []),
        supabase.from('profiles').select('id, name, avatar_url, swatch, instruments, genres, recommend_points, created_at').order('created_at', { ascending: false }).limit(300),
        fetchTopSongOfMonth().catch(() => null)
      ])
      if (!alive) return
      setPosters(p)
      setPeople(res.data || [])
      setTopSong(top)
    })()
    return () => { alive = false }
  }, [])

  const upcoming = useMemo(() => {
    const now = Date.now() - 86400000
    return (events || []).filter((e) => e.isPublished !== false && new Date(e.eventDate).getTime() >= now).slice(0, 8)
  }, [events])

  const ranked = useMemo(() => [...people].sort((a, b) => (b.recommend_points || 0) - (a.recommend_points || 0)), [people])

  const slides = useMemo(() => {
    const out = []
    posters.forEach((p) => {
      const internal = p.link && p.link.startsWith('/')
      out.push({ id: `p${p.id}`, image: p.image_url, tag: p.tag || 'MISSING SOUND', title: p.title || 'Featured', subtitle: p.subtitle || '', to: internal ? p.link : undefined, href: !internal ? p.link : undefined })
    })
    if (ranked[0]?.recommend_points > 0) {
      const r = ranked[0]
      out.push({ id: 'rank1', image: r.avatar_url, glyph: r.name?.[0], tag: 'RANK #1', title: r.name, subtitle: `${r.recommend_points} points`, to: `/profile/${r.id}` })
    }
    upcoming.slice(0, 4).forEach((e) => out.push({ id: `e${e.id}`, image: e.imageUrl, glyph: '🎤', tag: 'EVENT', title: e.title, subtitle: [fmtDate(e.eventDate), e.venue].filter(Boolean).join(' · '), to: '/events' }))
    if (billboard?.image_url) out.push({ id: 'bb', image: billboard.image_url, tag: 'SPOTLIGHT', title: billboard.author?.name || 'Spotlight', subtitle: 'Featured artist', href: billboard.link })
    out.push({ id: 'cards', image: cardBack, card: true, tag: 'DAILY', title: 'SCRATCH YOUR FREE CARD', subtitle: 'Collect every artist in your binder', to: '/cards' })

    const songSlide = topSong?.track
      ? {
          id: 'song-ratings',
          image: topSong.track.image,
          glyph: '🎧',
          tag: 'TOP SONG OF THE MONTH',
          title: topSong.track.name,
          subtitle: `${topSong.track.artists} · ${topSong.stats.average.toFixed(1)}/100 (${topSong.stats.count} ${topSong.stats.count === 1 ? 'rating' : 'ratings'})`,
          to: '/songs'
        }
      : {
          id: 'song-ratings',
          glyph: '🎧',
          tag: 'TOP SONG OF THE MONTH',
          title: 'RATE SONGS & OPM HITS',
          subtitle: 'Be the first to crown this month’s #1 track',
          to: '/songs'
        }

    out.splice(Math.min(2, out.length), 0, songSlide)
    return out.slice(0, 12)
  }, [posters, ranked, upcoming, billboard, topSong])

  const topArtists = useMemo(() => {
    const pool = ranked.slice(0, 24)
    // deterministic-ish shuffle on refresh
    const arr = [...pool].sort((a, b) => ((a.id.charCodeAt(0) * (seed + 3)) % 17) - ((b.id.charCodeAt(0) * (seed + 3)) % 17))
    return arr.slice(0, 6)
  }, [ranked, seed])

  const newArtists = useMemo(() => people.slice(0, 15), [people])

  const go = (to, href) => {
    if (href) return window.open(href, '_blank', 'noopener')
    if (to) navigate(to)
  }

  return <HomeView name={profile?.name} slides={slides} topArtists={topArtists} newArtists={newArtists} events={upcoming} onGo={go} onShuffle={() => setSeed((s) => s + 1)} />
}
