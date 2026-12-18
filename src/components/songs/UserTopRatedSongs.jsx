import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Music2, Disc3 } from 'lucide-react'
import {
  artistHubPath,
  fetchUserTopRatedSongs,
  getScoreTier
} from '../../lib/songRatings.js'
import './songs.css'

export default function UserTopRatedSongs({ userId, isOwnProfile = false }) {
  const navigate = useNavigate()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!userId) {
      setItems([])
      setLoading(false)
      return undefined
    }
    let alive = true
    setLoading(true)
    fetchUserTopRatedSongs(userId, 5)
      .then((rows) => {
        if (alive) setItems(rows)
      })
      .catch(() => {
        if (alive) setItems([])
      })
      .finally(() => {
        if (alive) setLoading(false)
      })

    return () => {
      alive = false
    }
  }, [userId])

  if (!loading && items.length === 0 && !isOwnProfile) {
    return null
  }

  return (
    <section className="ticket-card" style={{ marginBottom: 16, marginTop: isOwnProfile ? 0 : 14 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          marginBottom: 10
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Disc3 size={16} color="var(--amber)" />
          <span style={{ fontWeight: 800, fontSize: 15 }}>Highest Rated Songs</span>
        </div>
        {isOwnProfile && (
          <button
            type="button"
            className="btn btn-ghost"
            style={{ padding: '4px 8px', fontSize: 12, color: 'var(--amber)' }}
            onClick={() => navigate('/songs')}
          >
            {items.length ? 'Rate more →' : 'Rate songs →'}
          </button>
        )}
      </div>

      {loading ? (
        <div className="sr-skel" style={{ height: 56 }} />
      ) : items.length === 0 ? (
        <div className="field-hint">
          No songs rated yet. Score your favorite OPM &amp; global tracks from 1–100!
        </div>
      ) : (
        <div className="sr-hub__list">
          {items.map((item, idx) => {
            const tier = getScoreTier(item.score)
            const rank = idx + 1
            const medalClass =
              rank === 1
                ? ' is-gold'
                : rank === 2
                  ? ' is-silver'
                  : rank === 3
                    ? ' is-bronze'
                    : ''

            return (
              <div
                key={item.id || item.track.id}
                className="sr-hub__row"
                role="button"
                tabIndex={0}
                onClick={() =>
                  navigate(`/songs/rate/${item.track.trackId || item.track.id}`, {
                    state: { track: item.track }
                  })
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    navigate(`/songs/rate/${item.track.trackId || item.track.id}`, {
                      state: { track: item.track }
                    })
                  }
                }}
              >
                <span className={`sr-rank${rank <= 3 ? ' is-top' : ''}${medalClass}`}>
                  #{rank}
                </span>

                {item.track.image ? (
                  <img
                    src={item.track.image}
                    alt={item.track.name}
                    className="sr-hub__row-art"
                  />
                ) : (
                  <div className="sr-hub__row-art sr-hub__row-art--empty">
                    <Music2 size={15} />
                  </div>
                )}

                <div className="sr-hub__row-info">
                  <strong>{item.track.name}</strong>
                  <button
                    type="button"
                    className="sr-artist-link sr-artist-link--card"
                    style={{ fontSize: 11.5 }}
                    onClick={(e) => {
                      e.stopPropagation()
                      navigate(
                        artistHubPath(item.track.artistId, item.track.artists),
                        {
                          state: {
                            artistId: item.track.artistId,
                            artistName: item.track.artists
                          }
                        }
                      )
                    }}
                  >
                    {item.track.artists}
                    {item.contextTag ? ` · ${item.contextTag}` : ''}
                  </button>
                </div>

                <span
                  className="sr-score-pill"
                  style={{
                    color: tier.color,
                    borderColor: `${tier.color}55`,
                    background: `${tier.color}18`
                  }}
                >
                  {item.score}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
