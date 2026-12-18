import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  ChevronLeft,
  Play,
  Pause,
  ExternalLink,
  Share2,
  EyeOff,
  Sparkles,
  Music2,
  MessageSquareQuote,
  Disc3
} from 'lucide-react'
import { supabase } from '../lib/supabaseClient'
import ScorePicker from '../components/songs/ScorePicker.jsx'
import AppleMusicBadge from '../components/songs/AppleMusicBadge.jsx'
import {
  artistHubPath,
  CONTEXT_TAGS,
  fetchMyRatings,
  fetchRecentTrackNotes,
  fetchTrackById,
  fetchTrackRatingBreakdown,
  fetchTrackStats,
  getCommunityMatchLabel,
  getScoreTier,
  optimisticStats,
  upsertRating
} from '../lib/songRatings.js'
import { shareOrDownloadScoreCard } from '../lib/shareScoreCard.js'
import '../components/songs/songs.css'

export default function SongRate() {
  const { trackId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()

  const initialTrack = location.state?.track || null
  const initialStats = location.state?.stats || null

  const [track, setTrack] = useState(initialTrack)
  const [stats, setStats] = useState(initialStats)
  const [myRating, setMyRating] = useState(null)
  const [notes, setNotes] = useState([])
  const [userId, setUserId] = useState(null)
  const [loading, setLoading] = useState(!initialTrack)
  const [error, setError] = useState('')

  const [score, setScore] = useState(0)
  const [contextTag, setContextTag] = useState('')
  const [reviewNote, setReviewNote] = useState('')
  const [isOpm, setIsOpm] = useState(Boolean(initialTrack?.isOpm))
  const [justSubmitted, setJustSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [toast, setToast] = useState('')

  const [playingPreview, setPlayingPreview] = useState(false)
  const [previewProgress, setPreviewProgress] = useState(0)
  const audioRef = useRef(null)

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

  // Load track metadata (if not passed via router state or missing previewUrl),
  // plus stats, user's own rating, and community liner notes.
  useEffect(() => {
    let alive = true
    const idNum = Number(trackId)
    if (!Number.isFinite(idNum) || idNum <= 0) {
      setError('Invalid song ID.')
      setLoading(false)
      return undefined
    }

    ;(async () => {
      try {
        let resolvedTrack = initialTrack
        if (!resolvedTrack || String(resolvedTrack.trackId) !== String(trackId)) {
          setLoading(true)
          resolvedTrack = await fetchTrackById(idNum)
        } else if (!resolvedTrack.preview) {
          // Enrich with previewUrl from iTunes if navigated from a chart row
          fetchTrackById(idNum)
            .then((full) => {
              if (alive && full?.preview) {
                setTrack((prev) => ({ ...(prev || full), preview: full.preview }))
              }
            })
            .catch(() => {})
        }

        if (!alive) return
        if (!resolvedTrack) {
          setError('Song not found.')
          setLoading(false)
          return
        }

        setTrack(resolvedTrack)
        setIsOpm((prev) => Boolean(prev || resolvedTrack.isOpm))

        const [trackStats, recentNotes] = await Promise.all([
          fetchTrackStats(idNum).catch(() => null),
          fetchRecentTrackNotes(idNum, 6).catch(() => [])
        ])
        if (!alive) return
        if (trackStats) setStats(trackStats)
        setNotes(recentNotes)
      } catch (err) {
        if (alive) setError(err?.message || 'Could not load song details.')
      } finally {
        if (alive) setLoading(false)
      }
    })()

    return () => {
      alive = false
    }
  }, [trackId])

  useEffect(() => {
    if (!userId || !trackId) return undefined
    let alive = true
    fetchMyRatings(userId, [trackId])
      .then((mine) => {
        if (!alive) return
        const existing = mine[String(trackId)] || null
        setMyRating(existing)
        if (existing) {
          setScore(existing.score)
          setContextTag(existing.contextTag || '')
          setReviewNote(existing.reviewNote || '')
          setIsOpm(Boolean(existing.isOpm || track?.isOpm))
        }
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [userId, trackId])

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current = null
      }
    }
  }, [trackId])

  useEffect(() => {
    if (!toast) return undefined
    const timer = setTimeout(() => setToast(''), 2800)
    return () => clearTimeout(timer)
  }, [toast])

  function togglePreview() {
    if (!track?.preview) return
    if (!audioRef.current) {
      const audio = new Audio(track.preview)
      audio.ontimeupdate = () => {
        if (audio.duration) {
          setPreviewProgress((audio.currentTime / audio.duration) * 100)
        }
      }
      audio.onended = () => {
        setPlayingPreview(false)
        setPreviewProgress(0)
      }
      audio.onerror = () => {
        setPlayingPreview(false)
        setToast('30s preview unavailable for this track.')
      }
      audioRef.current = audio
    }

    if (playingPreview) {
      audioRef.current.pause()
      setPlayingPreview(false)
    } else {
      audioRef.current
        .play()
        .then(() => setPlayingPreview(true))
        .catch(() => {
          setPlayingPreview(false)
          setToast('Tap again to play preview.')
        })
    }
  }

  async function handleSave() {
    if (!track || !userId || !score || submitting) return
    const noteTrimmed = reviewNote.trim()
    if ((score < 30 || score > 95) && noteTrimmed.length === 0) {
      setToast('Add a liner note for scores below 30 or above 95.')
      return
    }

    const previous = myRating?.score ?? null
    const current = stats || null

    setSubmitting(true)
    setStats(optimisticStats(current, previous, score))

    try {
      await upsertRating({
        userId,
        track,
        score,
        contextTag: contextTag || null,
        reviewNote: noteTrimmed,
        isOpm
      })

      setMyRating({
        score,
        contextTag: contextTag || '',
        reviewNote: noteTrimmed,
        isOpm
      })
      setJustSubmitted(true)
      setToast(previous ? 'Rating updated!' : 'Score locked in — community revealed!')

      const [realStats, freshNotes] = await Promise.all([
        fetchTrackStats(track.trackId).catch(() => null),
        fetchRecentTrackNotes(track.trackId, 6).catch(() => [])
      ])
      if (realStats) setStats(realStats)
      setNotes(freshNotes)
    } catch (err) {
      setStats(current)
      setToast(err?.message || 'Could not save your rating.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleShareCard() {
    if (!track || !score || sharing) return
    setSharing(true)
    try {
      const breakdown = await fetchTrackRatingBreakdown(track.trackId, {
        stats,
        score
      })
      const outcome = await shareOrDownloadScoreCard({
        track,
        score,
        contextTag,
        reviewNote: reviewNote.trim(),
        isOpm,
        stats: breakdown
      })
      setToast(outcome === 'shared' ? 'Score card shared!' : 'Score card saved!')
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setToast(err?.message || 'Could not create score card.')
      }
    } finally {
      setSharing(false)
    }
  }

  const hasRatedBefore = Boolean(myRating?.score)
  const isRevealed = hasRatedBefore || justSubmitted
  const requiresNote = score > 0 && (score < 30 || score > 95)
  const missingRequiredNote = requiresNote && reviewNote.trim().length === 0
  const tier = getScoreTier(score)

  const communityAvg = stats?.average || 0
  const communityCount = stats?.count || 0
  const matchInfo =
    isRevealed && (score || myRating?.score)
      ? getCommunityMatchLabel(score || myRating?.score, communityAvg, communityCount)
      : null

  return (
    <div className="sr-page">
      {/* Blurred Album Art Backdrop */}
      {track?.image && (
        <div
          className="sr-page__backdrop"
          style={{ backgroundImage: `url(${track.image})` }}
          aria-hidden="true"
        />
      )}

      <div className="sr-page__inner">
        {/* Sticky Header */}
        <header className="sr-page__nav">
          <button
            type="button"
            className="sr-page__back"
            onClick={() => navigate(-1)}
            aria-label="Back to songs"
          >
            <ChevronLeft size={20} />
            <span>Back</span>
          </button>

          <span className="sr-page__eyebrow">LISTENING DIARY</span>

          {score > 0 ? (
            <button
              type="button"
              className="sr-page__share-mini"
              onClick={handleShareCard}
              disabled={sharing}
              aria-label="Share Score Card"
            >
              <Share2 size={16} />
            </button>
          ) : (
            <span style={{ width: 36 }} />
          )}
        </header>

        {toast && <div className="sr-toast">{toast}</div>}

        {loading ? (
          <div className="sr-page__loading">
            <div className="sr-page__art-skel" />
            <div className="sr-skel" />
            <div className="sr-skel" />
          </div>
        ) : error ? (
          <div className="sr-error">
            <p>{error}</p>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => navigate('/songs')}
            >
              Back to Song Charts
            </button>
          </div>
        ) : track ? (
          <>
            {/* Hero Cover & Track Info */}
            <section className="sr-hero">
              <div
                className="sr-hero__art-wrap"
                style={{
                  boxShadow: score
                    ? `0 22px 54px ${tier.color}40`
                    : '0 20px 50px rgba(0, 0, 0, 0.65)'
                }}
              >
                {track.image ? (
                  <img
                    src={track.image}
                    alt={`${track.name} album cover`}
                    className="sr-hero__art"
                  />
                ) : (
                  <div className="sr-hero__art sr-hero__art--empty">
                    <Music2 size={48} />
                  </div>
                )}

                {score > 0 && (
                  <div
                    className="sr-hero__score-chip"
                    style={{
                      borderColor: tier.color,
                      color: tier.color
                    }}
                  >
                    <strong>{score}</strong>
                    <span>{tier.label}</span>
                  </div>
                )}
              </div>

              <div className="sr-hero__meta">
                <div className="sr-hero__badges">
                  {isOpm && <span className="sr-opm-pill">OPM</span>}
                  {track.primaryGenreName && (
                    <span className="sr-genre-pill">{track.primaryGenreName}</span>
                  )}
                </div>

                <h1 className="sr-hero__title">{track.name}</h1>

                <button
                  type="button"
                  className="sr-hero__artist"
                  onClick={() =>
                    navigate(artistHubPath(track.artistId, track.artists), {
                      state: {
                        artistId: track.artistId,
                        artistName: track.artists
                      }
                    })
                  }
                >
                  <span>{track.artists}</span>
                  <small>View Artist Hub →</small>
                </button>

                {track.album && (
                  <div className="sr-hero__album">
                    <Disc3 size={13} />
                    <span>{track.album}</span>
                  </div>
                )}
              </div>

              {/* 30s Store Preview + Apple Music Attribution */}
              <div className="sr-hero__store">
                {track.preview && (
                  <button
                    type="button"
                    className={`sr-preview-btn sr-preview-btn--lg${playingPreview ? ' is-playing' : ''}`}
                    onClick={togglePreview}
                  >
                    {playingPreview ? <Pause size={15} /> : <Play size={15} />}
                    <span>{playingPreview ? 'Pause 30s Preview' : '30s Preview'}</span>
                    {playingPreview && (
                      <span
                        className="sr-preview-bar"
                        style={{ width: `${previewProgress}%` }}
                      />
                    )}
                  </button>
                )}

                {track.trackViewUrl && (
                  <a
                    className="sr-apple-link sr-apple-link--lg"
                    href={track.trackViewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <AppleMusicBadge size={16} />
                    <span>Open in Apple Music</span>
                    <ExternalLink size={12} />
                  </a>
                )}
              </div>
            </section>

            {/* Blind Rating vs Community Reveal */}
            {isRevealed ? (
              <section className="sr-reveal-card sr-reveal-card--page">
                <div className="sr-reveal-card__scores">
                  <div>
                    <span className="sr-label">Community Average</span>
                    <div className="sr-reveal-card__avg">
                      {communityCount > 0 ? `${communityAvg.toFixed(1)}` : `${score}.0`}
                      <span>/ 100</span>
                    </div>
                    <span className="sr-reveal-card__votes">
                      {communityCount > 0
                        ? `Based on ${communityCount} rating${communityCount === 1 ? '' : 's'}`
                        : 'First rating recorded'}
                    </span>
                  </div>

                  {matchInfo && (
                    <div className={`sr-match-badge sr-match-badge--${matchInfo.tone}`}>
                      <Sparkles size={15} />
                      <div>
                        <strong>{matchInfo.label}</strong>
                        <span>{matchInfo.detail}</span>
                      </div>
                    </div>
                  )}
                </div>

                {notes.length > 0 && (
                  <div className="sr-notes-feed">
                    <div className="sr-notes-feed__head">
                      <MessageSquareQuote size={13} />
                      <span>Community Liner Notes</span>
                    </div>
                    <div className="sr-notes-feed__list">
                      {notes.map((n) => (
                        <div className="sr-note-pill" key={n.id}>
                          <div className="sr-note-pill__top">
                            <strong>{n.score}/100</strong>
                            {n.context_tag && <span>{n.context_tag}</span>}
                          </div>
                          <p>“{n.review_note}”</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            ) : (
              <section className="sr-blind-card sr-blind-card--page">
                <EyeOff size={18} />
                <div>
                  <strong>Blind Rating Active</strong>
                  <span>
                    Community score & liner notes stay hidden until you lock in your 1–100 rating.
                  </span>
                </div>
              </section>
            )}

            {/* Rating Studio Card */}
            {userId ? (
              <section className="sr-studio-card">
                <ScorePicker
                  value={score}
                  onChange={setScore}
                  label={`Your score for ${track.name}`}
                />

                <div className="sr-field-block">
                  <span className="sr-label">Listening Context</span>
                  <div className="sr-chips">
                    {CONTEXT_TAGS.map((tag) => {
                      const active = contextTag === tag
                      return (
                        <button
                          key={tag}
                          type="button"
                          className={`sr-chip${active ? ' is-active' : ''}`}
                          onClick={() => setContextTag(active ? '' : tag)}
                          aria-pressed={active}
                        >
                          {tag}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="sr-opm-row">
                  <button
                    type="button"
                    className={`sr-opm-toggle${isOpm ? ' is-active' : ''}`}
                    onClick={() => setIsOpm((prev) => !prev)}
                    aria-pressed={isOpm}
                  >
                    <span className="sr-opm-toggle__dot" />
                    <span>OPM / Pinoy Artist</span>
                  </button>
                  <span className="sr-opm-hint">
                    {isOpm ? 'Included in OPM Top Rated' : 'Tag if Filipino artist'}
                  </span>
                </div>

                <div className="sr-field-block">
                  <div className="sr-note-head">
                    <span className="sr-label">
                      Liner Note {requiresNote ? '(Required for <30 or >95)' : '(Optional)'}
                    </span>
                    <span className="sr-note-count">{reviewNote.length}/140</span>
                  </div>
                  <textarea
                    className={`sr-note-input${missingRequiredNote ? ' is-required' : ''}`}
                    rows={3}
                    maxLength={140}
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                    placeholder={
                      requiresNote
                        ? `Drop a quick reason for your ${score} (${tier.label}) score…`
                        : 'What did this track make you feel? (140 chars)'
                    }
                  />
                </div>

                <div className="sr-modal__actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-block"
                    disabled={!score || missingRequiredNote || submitting}
                    onClick={handleSave}
                  >
                    {submitting
                      ? 'Saving…'
                      : hasRatedBefore
                        ? 'Update Rating'
                        : 'Submit & Reveal Community'}
                  </button>

                  {score > 0 && (
                    <button
                      type="button"
                      className="sr-share-btn"
                      disabled={sharing}
                      onClick={handleShareCard}
                    >
                      <Share2 size={15} />
                      <span>{sharing ? 'Rendering Score Card…' : 'Share Score Card'}</span>
                    </button>
                  )}
                </div>
              </section>
            ) : (
              <section className="sr-studio-card">
                <p className="sr-panel__fine">
                  Sign in to rate this track, unlock community averages, and build your listening diary.
                </p>
                <button
                  type="button"
                  className="btn btn-primary btn-block"
                  onClick={() => navigate('/login')}
                >
                  Sign in to rate
                </button>
              </section>
            )}
          </>
        ) : null}
      </div>
    </div>
  )
}
