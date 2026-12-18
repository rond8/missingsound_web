import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Search,
  X,
  Music2,
  RefreshCw,
  ArrowUpDown,
  SlidersHorizontal,
  ExternalLink
} from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'
import { ScoreMeter } from './ScorePicker.jsx'
import AppleMusicBadge from './AppleMusicBadge.jsx'
import {
  artistHubPath,
  searchTracks,
  fetchStatsForTracks,
  fetchMyRatings,
  fetchTopRatedCharts,
  fetchRecentlyRated,
  getScoreTier,
  toTrack,
  toStats
} from '../../lib/songRatings.js'
import './songs.css'

const TABS = [
  { id: 'search', label: 'Search' },
  { id: 'top', label: 'Top Rated Charts' },
  { id: 'recent', label: 'Recently Rated' }
]

const CHART_FILTERS = [
  { id: 'all', label: 'All Songs' },
  { id: 'opm', label: 'OPM Top Rated' },
  { id: 'gems', label: 'Hidden Gems' }
]

function TrackCard({
  track,
  stats,
  myRating,
  rank,
  isChart,
  onOpenTrack,
  onOpenArtist
}) {
  const count = stats?.count || 0
  const average = stats?.average || 0
  const isOpm = Boolean(track.isOpm || stats?.isOpm)
  const tier = getScoreTier(average)
  const myScore = myRating?.score || 0
  const medalClass =
    rank === 1 ? ' is-gold' : rank === 2 ? ' is-silver' : rank === 3 ? ' is-bronze' : ''

  return (
    <div className="sr-track sr-track--enhanced">
      <div
        className="sr-track__main"
        role="button"
        tabIndex={0}
        onClick={() => onOpenTrack(track)}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onOpenTrack(track)
          }
        }}
      >
        {typeof rank === 'number' && (
          <span className={`sr-rank${rank <= 3 ? ' is-top' : ''}${medalClass}`}>
            #{rank}
          </span>
        )}

        <div className="sr-track__artbox">
          {track.image ? (
            <img
              className="sr-track__art"
              src={track.image}
              alt={`${track.name} album cover`}
              loading="lazy"
            />
          ) : (
            <Music2 size={20} className="sr-track__art--empty" />
          )}
        </div>

        <div className="sr-track__body">
          <div className="sr-track__title-row">
            <span className="sr-track__title">{track.name}</span>
            {isOpm && <span className="sr-opm-pill sr-opm-pill--sm">OPM</span>}
          </div>

          <button
            type="button"
            className="sr-artist-link sr-artist-link--card"
            onClick={(event) => {
              event.stopPropagation()
              onOpenArtist(track.artistId, track.artists)
            }}
          >
            {track.artists}
          </button>

          <div className="sr-track__meta">
            {isChart && count > 0 ? (
              <>
                <span
                  className="sr-score-pill"
                  style={{
                    color: tier.color,
                    borderColor: `${tier.color}55`,
                    background: `${tier.color}18`
                  }}
                >
                  {average.toFixed(1)}
                </span>
                <span>
                  {count} rating{count === 1 ? '' : 's'}
                </span>
              </>
            ) : myScore > 0 && count > 0 ? (
              <>
                <ScoreMeter value={average} />
                <strong className="sr-track__avg">{average.toFixed(1)} / 100</strong>
                <span className="sr-dot">·</span>
                <span>
                  {count} rating{count === 1 ? '' : 's'}
                </span>
              </>
            ) : count > 0 ? (
              <span className="sr-blind-pill">
                Blind · {count} rating{count === 1 ? '' : 's'} (rate to reveal)
              </span>
            ) : (
              <strong className="sr-track__avg sr-track__avg--empty">
                No ratings yet
              </strong>
            )}

            {track.trackViewUrl && (
              <a
                className="sr-apple-chip"
                href={track.trackViewUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(event) => event.stopPropagation()}
                aria-label={`Open ${track.name} in Apple Music`}
                title="Open in Apple Music"
              >
                <AppleMusicBadge size={13} />
                <span>Apple Music</span>
                <ExternalLink size={10} />
              </a>
            )}
          </div>
        </div>

        <div className="sr-track__side">
          {myScore > 0 && (
            <span className="sr-mine" title="Your score">
              You: {myScore}
            </span>
          )}
          <button
            type="button"
            className="sr-rate-btn sr-rate-btn--pill"
            onClick={(event) => {
              event.stopPropagation()
              onOpenTrack(track)
            }}
          >
            {myScore > 0 ? 'Edit →' : 'Rate →'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function SongSearchAndRate() {
  const navigate = useNavigate()
  const [tab, setTab] = useState('top')
  const [chartFilter, setChartFilter] = useState('all')
  const [sortDir, setSortDir] = useState('desc')
  const [minVotes, setMinVotes] = useState(1)

  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [tracks, setTracks] = useState([])
  const [statsMap, setStatsMap] = useState({})
  const [myMap, setMyMap] = useState({})
  const [userId, setUserId] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [toast, setToast] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const requestRef = useRef(0)

  useEffect(() => {
    let alive = true
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (alive) setUserId(data?.user?.id ?? null)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  // 400 ms debounce on the search box.
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 400)
    return () => clearTimeout(timer)
  }, [query])

  // iTunes PH search + community stats.
  useEffect(() => {
    if (tab !== 'search') return undefined

    if (!debounced) {
      setTracks([])
      setStatsMap({})
      setMyMap({})
      setError('')
      setLoading(false)
      return undefined
    }

    const request = requestRef.current + 1
    requestRef.current = request
    setLoading(true)
    setError('')

    ;(async () => {
      try {
        const { tracks: found } = await searchTracks(debounced)
        if (requestRef.current !== request) return

        setTracks(found)

        const ids = found.map((track) => track.trackId).filter(Boolean)
        const [stats, mine] = await Promise.all([
          fetchStatsForTracks(ids).catch(() => ({})),
          fetchMyRatings(userId, ids).catch(() => ({}))
        ])
        if (requestRef.current !== request) return
        setStatsMap(stats)
        setMyMap(mine)
      } catch (err) {
        if (requestRef.current !== request) return
        setTracks([])
        setStatsMap({})
        setMyMap({})
        setError(err?.message || 'Search failed. Please try again.')
      } finally {
        if (requestRef.current === request) setLoading(false)
      }
    })()

    return undefined
  }, [debounced, tab, userId])

  // Top Rated Charts / Recently Rated feeds.
  useEffect(() => {
    if (tab === 'search') return undefined
    let alive = true
    setLoading(true)
    setError('')

    ;(async () => {
      try {
        const rows =
          tab === 'top'
            ? await fetchTopRatedCharts({
                filter: chartFilter,
                sort: sortDir,
                minVotes,
                limit: 40
              })
            : await fetchRecentlyRated(30)

        if (!alive) return

        const normalized = rows.map(toTrack).filter(Boolean)
        const stats = {}
        for (const row of rows) {
          if (row.track_id) stats[String(row.track_id)] = toStats(row)
        }

        setTracks(normalized)
        setStatsMap(stats)

        const ids = normalized.map((t) => t.trackId).filter(Boolean)
        if (userId && ids.length > 0) {
          const mine = await fetchMyRatings(userId, ids).catch(() => ({}))
          if (alive) setMyMap(mine)
        }
      } catch (err) {
        if (!alive) return
        setTracks([])
        setStatsMap({})
        setError(err?.message || 'Could not load the community charts.')
      } finally {
        if (alive) setLoading(false)
      }
    })()

    return () => {
      alive = false
    }
  }, [tab, chartFilter, sortDir, minVotes, userId, reloadKey])

  useEffect(() => {
    if (!toast) return undefined
    const timer = setTimeout(() => setToast(''), 2800)
    return () => clearTimeout(timer)
  }, [toast])

  function openRatePage(track, overrideStats = null) {
    if (!track) return
    const key = String(track.trackId || track.id)
    navigate(`/songs/rate/${key}`, {
      state: {
        track,
        stats: overrideStats || statsMap[key] || null
      }
    })
  }

  function openArtistPage(artistId, artistName) {
    navigate(artistHubPath(artistId, artistName), {
      state: { artistId, artistName }
    })
  }

  function retry() {
    if (tab === 'search' && debounced) {
      const next = debounced
      setDebounced('')
      setTimeout(() => setDebounced(next), 0)
    } else {
      setReloadKey((k) => k + 1)
    }
  }

  const showSearchHint = tab === 'search' && !debounced

  return (
    <div className="sr-shell">
      <div className="sr-tabs" role="tablist" aria-label="Song rating sections">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`sr-tab${tab === item.id ? ' is-active' : ''}`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'search' && (
        <div className="sr-search">
          <Search size={18} className="sr-search__icon" aria-hidden="true" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search OPM & global songs, artists, albums…"
            type="search"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            aria-label="Search songs"
          />
          {query && (
            <button
              type="button"
              className="sr-search__clear"
              onClick={() => setQuery('')}
              aria-label="Clear search"
            >
              <X size={15} />
            </button>
          )}
        </div>
      )}

      {tab === 'top' && (
        <div className="sr-chart-controls">
          <div className="sr-filter-pills" role="group" aria-label="Chart category">
            {CHART_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`sr-filter-pill${chartFilter === f.id ? ' is-active' : ''}`}
                onClick={() => setChartFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="sr-chart-toggles">
            <button
              type="button"
              className="sr-sort-btn"
              onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
            >
              <ArrowUpDown size={13} />
              <span>{sortDir === 'desc' ? 'Highest → Lowest' : 'Lowest → Highest'}</span>
            </button>

            <button
              type="button"
              className={`sr-sort-btn${minVotes >= 3 ? ' is-active' : ''}`}
              onClick={() => setMinVotes((v) => (v >= 3 ? 1 : 3))}
            >
              <SlidersHorizontal size={13} />
              <span>{minVotes >= 3 ? '3+ Ratings' : 'All Rated'}</span>
            </button>
          </div>
        </div>
      )}

      {toast && <div className="sr-toast">{toast}</div>}

      {showSearchHint ? (
        <div className="sr-empty">
          <div className="sr-empty__icon">
            <Music2 size={26} />
          </div>
          <h3>Find a song on iTunes PH</h3>
          <p>
            Search any OPM or global track, listen to a 30s preview, and drop a 1–100 rating.
          </p>
        </div>
      ) : loading ? (
        <div className="sr-list" aria-busy="true" aria-label="Loading songs">
          {[0, 1, 2, 3, 4].map((index) => (
            <div className="sr-skel" key={index} />
          ))}
        </div>
      ) : error ? (
        <div className="sr-error">
          <p>{error}</p>
          <button className="btn btn-outline" onClick={retry}>
            <RefreshCw size={15} /> Try again
          </button>
        </div>
      ) : tracks.length === 0 ? (
        <div className="sr-empty">
          <div className="sr-empty__icon">
            <Music2 size={26} />
          </div>
          <h3>
            {tab === 'search'
              ? 'No songs match that search'
              : chartFilter === 'opm'
                ? 'No OPM ratings match this filter yet'
                : 'No community ratings yet'}
          </h3>
          <p>
            {tab === 'search'
              ? 'Try a different title, artist, or album.'
              : 'Search for a song and be the first to rate it.'}
          </p>
        </div>
      ) : (
        <>
          {tab !== 'search' && (
            <div className="sr-list-head">
              <h3>
                {tab === 'top'
                  ? chartFilter === 'opm'
                    ? 'OPM Top Rated'
                    : chartFilter === 'gems'
                      ? 'Hidden Gems'
                      : 'Global Top Rated'
                  : 'Recently Rated'}
              </h3>
              <span>{tracks.length} songs</span>
            </div>
          )}

          <div className="sr-list">
            {tracks.map((track, idx) => (
              <TrackCard
                key={track.id}
                track={track}
                stats={statsMap[track.id]}
                myRating={myMap[track.id] || null}
                rank={tab === 'top' ? idx + 1 : undefined}
                isChart={tab !== 'search'}
                onOpenTrack={openRatePage}
                onOpenArtist={openArtistPage}
              />
            ))}
          </div>

          <p className="sr-attr">
            <AppleMusicBadge size={13} />
            <span>Catalogue & 30s previews via iTunes Search API (PH)</span>
          </p>
        </>
      )}
    </div>
  )
}
