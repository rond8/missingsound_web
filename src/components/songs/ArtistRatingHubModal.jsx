import { useEffect, useState } from 'react'
import { X, ArrowUpDown, Disc3, Music2, Trophy, ExternalLink } from 'lucide-react'
import AppleMusicBadge from './AppleMusicBadge.jsx'
import { fetchArtistHub, getScoreTier } from '../../lib/songRatings.js'

function formatRatingDate(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  })
}

export default function ArtistRatingHubModal({
  artistId,
  artistName,
  onClose,
  onSelectTrack
}) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [hub, setHub] = useState(null)
  const [sortDir, setSortDir] = useState('desc')

  useEffect(() => {
    if (!artistName && !artistId) return undefined
    let alive = true
    setLoading(true)
    setError('')

    fetchArtistHub(artistId, artistName)
      .then((data) => {
        if (alive) setHub(data)
      })
      .catch((err) => {
        if (alive) setError(err?.message || 'Could not load artist stats.')
      })
      .finally(() => {
        if (alive) setLoading(false)
      })

    return () => {
      alive = false
    }
  }, [artistId, artistName])

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  if (!artistName && !artistId) return null

  const artistStats = hub?.artistStats
  const topSong = hub?.topSong
  const topAlbum = hub?.topAlbum
  const songs = hub?.songs || []
  const ratings = hub?.ratings || []

  const sortedSongs =
    sortDir === 'desc'
      ? songs
      : [...songs].sort((a, b) => {
          const diff = (a.stats?.average || 0) - (b.stats?.average || 0)
          if (diff !== 0) return diff
          return (b.stats?.count || 0) - (a.stats?.count || 0)
        })

  const heroAvg = Number(artistStats?.artist_avg_score || 0)
  const heroTier = getScoreTier(heroAvg)

  return (
    <div
      className="sr-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${artistName || 'Artist'} Rating Hub`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
    >
      <div className="sr-modal sr-hub">
        <div className="sr-modal__handle" aria-hidden="true" />
        <button
          type="button"
          className="sr-modal__close"
          onClick={onClose}
          aria-label="Close artist hub"
        >
          <X size={18} />
        </button>

        {/* Hero Scoreboard */}
        <div className="sr-hub__hero">
          <div className="sr-hub__eyebrow">
            <span>ARTIST RATING HUB</span>
            {artistStats?.is_opm && <span className="sr-opm-pill">OPM</span>}
          </div>
          <h3 className="sr-hub__name">
            {artistStats?.artist_name || artistName || 'Artist'}
          </h3>

          {loading ? (
            <div className="sr-hub__skel" />
          ) : artistStats ? (
            <div className="sr-hub__scoreboard">
              <div className="sr-hub__stat">
                <strong style={{ color: heroTier.color }}>
                  {heroAvg.toFixed(1)}
                  <span>/100</span>
                </strong>
                <small>Artist Avg</small>
              </div>
              <div className="sr-hub__stat">
                <strong>{artistStats.total_ratings}</strong>
                <small>Total Ratings</small>
              </div>
              <div className="sr-hub__stat">
                <strong>{artistStats.rated_songs_count}</strong>
                <small>Rated Tracks</small>
              </div>
            </div>
          ) : (
            <p className="sr-hub__empty-hero">
              No community ratings for this artist yet. Be the first to rate one of their tracks!
            </p>
          )}
        </div>

        {error && <div className="sr-error">{error}</div>}

        {/* 2-Column Spotlight Cards */}
        {!loading && (topSong || topAlbum) && (
          <div className="sr-hub__spotlights">
            <div className="sr-spotlight">
              <div className="sr-spotlight__label">
                <Trophy size={12} />
                <span>Highest Rated Song</span>
              </div>
              {topSong ? (
                <button
                  type="button"
                  className="sr-spotlight__card"
                  onClick={() => onSelectTrack?.(topSong.track, topSong.stats)}
                >
                  {topSong.track.image ? (
                    <img
                      src={topSong.track.image}
                      alt={topSong.track.name}
                      className="sr-spotlight__art"
                    />
                  ) : (
                    <div className="sr-spotlight__art sr-spotlight__art--empty">
                      <Music2 size={20} />
                    </div>
                  )}
                  <div className="sr-spotlight__meta">
                    <strong>{topSong.track.name}</strong>
                    <span
                      className="sr-score-pill"
                      style={{
                        color: getScoreTier(topSong.stats.average).color,
                        borderColor: `${getScoreTier(topSong.stats.average).color}55`,
                        background: `${getScoreTier(topSong.stats.average).color}18`
                      }}
                    >
                      {topSong.stats.average.toFixed(1)}
                    </span>
                  </div>
                </button>
              ) : (
                <div className="sr-spotlight__empty">No tracks yet</div>
              )}
            </div>

            <div className="sr-spotlight">
              <div className="sr-spotlight__label">
                <Disc3 size={12} />
                <span>Highest Rated Album</span>
              </div>
              {topAlbum ? (
                <div className="sr-spotlight__card">
                  {topAlbum.artwork_url ? (
                    <img
                      src={topAlbum.artwork_url}
                      alt={topAlbum.collection_name}
                      className="sr-spotlight__art"
                    />
                  ) : (
                    <div className="sr-spotlight__art sr-spotlight__art--empty">
                      <Disc3 size={20} />
                    </div>
                  )}
                  <div className="sr-spotlight__meta">
                    <strong>{topAlbum.collection_name}</strong>
                    <span
                      className="sr-score-pill"
                      style={{
                        color: getScoreTier(topAlbum.album_avg_score).color,
                        borderColor: `${getScoreTier(topAlbum.album_avg_score).color}55`,
                        background: `${getScoreTier(topAlbum.album_avg_score).color}18`
                      }}
                    >
                      {Number(topAlbum.album_avg_score).toFixed(1)}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="sr-spotlight__empty">No album data yet</div>
              )}
            </div>
          </div>
        )}

        {/* Discography Leaderboard */}
        {!loading && songs.length > 0 && (
          <div className="sr-hub__discog">
            <div className="sr-hub__discog-head">
              <h4>Discography Leaderboard</h4>
              <button
                type="button"
                className="sr-sort-btn"
                onClick={() =>
                  setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'))
                }
              >
                <ArrowUpDown size={13} />
                <span>
                  {sortDir === 'desc' ? 'Highest → Lowest' : 'Lowest → Highest'}
                </span>
              </button>
            </div>

            <div className="sr-hub__list">
              {sortedSongs.map(({ track, stats }, idx) => {
                const rank = sortDir === 'desc' ? idx + 1 : sortedSongs.length - idx
                const tier = getScoreTier(stats.average)
                return (
                  <div
                    key={track.id}
                    className="sr-hub__row"
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectTrack?.(track, stats)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onSelectTrack?.(track, stats)
                      }
                    }}
                  >
                    <span className={`sr-rank${rank <= 3 ? ' is-top' : ''}`}>
                      #{rank}
                    </span>

                    {track.image ? (
                      <img
                        src={track.image}
                        alt={track.name}
                        className="sr-hub__row-art"
                      />
                    ) : (
                      <div className="sr-hub__row-art sr-hub__row-art--empty">
                        <Music2 size={15} />
                      </div>
                    )}

                    <div className="sr-hub__row-info">
                      <strong>{track.name}</strong>
                      <span>
                        {stats.count} rating{stats.count === 1 ? '' : 's'}
                        {track.album ? ` · ${track.album}` : ''}
                      </span>
                    </div>

                    <div className="sr-hub__row-actions">
                      <span
                        className="sr-score-pill"
                        style={{
                          color: tier.color,
                          borderColor: `${tier.color}55`,
                          background: `${tier.color}18`
                        }}
                      >
                        {stats.average.toFixed(1)}
                      </span>

                      {track.trackViewUrl && (
                        <a
                          className="sr-apple-icon-btn"
                          href={track.trackViewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`Open ${track.name} in Apple Music`}
                          title="Open in Apple Music"
                        >
                          <AppleMusicBadge size={16} />
                          <ExternalLink size={10} />
                        </a>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Every rating for this artist */}
        {!loading && ratings.length > 0 && (
          <div className="sr-hub__discog">
            <div className="sr-hub__discog-head">
              <h4>All Ratings</h4>
              <span className="sr-hub__ratings-count">
                {ratings.length} rating{ratings.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="sr-hub__ratings-list">
              {ratings.map((rating) => {
                const tier = getScoreTier(rating.score)
                const canOpen = Boolean(rating.track)
                const canOpenProps = canOpen
                  ? {
                      role: 'button',
                      tabIndex: 0,
                      onClick: () =>
                        onSelectTrack?.(rating.track, undefined),
                      onKeyDown: (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          onSelectTrack?.(rating.track, undefined)
                        }
                      }
                    }
                  : {}
                return (
                  <div
                    key={rating.id}
                    className={`sr-hub__rating${canOpen ? ' is-clickable' : ''}`}
                    {...canOpenProps}
                  >
                    {rating.track?.image ? (
                      <img
                        src={rating.track.image}
                        alt={rating.trackName}
                        className="sr-hub__rating-art"
                      />
                    ) : (
                      <div className="sr-hub__rating-art sr-hub__rating-art--empty">
                        <Music2 size={15} />
                      </div>
                    )}

                    <div className="sr-hub__rating-body">
                      <div className="sr-hub__rating-top">
                        <strong>{rating.trackName}</strong>
                        <span
                          className="sr-score-pill"
                          style={{
                            color: tier.color,
                            borderColor: `${tier.color}55`,
                            background: `${tier.color}18`
                          }}
                        >
                          {rating.score}
                        </span>
                      </div>

                      <div className="sr-hub__rating-meta">
                        <span>{rating.artistName}</span>
                        {rating.contextTag && (
                          <span className="sr-hub__rating-tag">
                            {rating.contextTag}
                          </span>
                        )}
                        {rating.isOpm && (
                          <span className="sr-hub__rating-tag">OPM</span>
                        )}
                        {formatRatingDate(rating.updatedAt) && (
                          <span>{formatRatingDate(rating.updatedAt)}</span>
                        )}
                      </div>

                      {rating.reviewNote && (
                        <p className="sr-hub__rating-note">
                          “{rating.reviewNote}”
                        </p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
