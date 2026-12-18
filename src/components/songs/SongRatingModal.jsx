import { useEffect, useRef, useState } from 'react'
import {
  X,
  Play,
  Pause,
  ExternalLink,
  Share2,
  EyeOff,
  Sparkles,
  Music2
} from 'lucide-react'
import ScorePicker from './ScorePicker.jsx'
import AppleMusicBadge from './AppleMusicBadge.jsx'
import {
  CONTEXT_TAGS,
  fetchTrackRatingBreakdown,
  getCommunityMatchLabel,
  getScoreTier
} from '../../lib/songRatings.js'
import { shareOrDownloadScoreCard } from '../../lib/shareScoreCard.js'

export default function SongRatingModal({
  track,
  stats,
  myRating,
  canRate,
  submitting,
  onClose,
  onSubmit,
  onLogin,
  onOpenArtist,
  onNotify
}) {
  const [score, setScore] = useState(myRating?.score || 0)
  const [contextTag, setContextTag] = useState(myRating?.contextTag || '')
  const [reviewNote, setReviewNote] = useState(myRating?.reviewNote || '')
  const [isOpm, setIsOpm] = useState(
    Boolean(myRating?.isOpm ?? track?.isOpm)
  )
  const [justSubmitted, setJustSubmitted] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [playingPreview, setPlayingPreview] = useState(false)
  const audioRef = useRef(null)

  useEffect(() => {
    setScore(myRating?.score || 0)
    setContextTag(myRating?.contextTag || '')
    setReviewNote(myRating?.reviewNote || '')
    setIsOpm(Boolean(myRating?.isOpm ?? track?.isOpm))
    setJustSubmitted(false)
  }, [track?.id, myRating?.score, myRating?.contextTag, myRating?.reviewNote, myRating?.isOpm, track?.isOpm])

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current = null
      }
    }
  }, [track?.id])

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  if (!track) return null

  const hasRatedBefore = Boolean(myRating?.score)
  const isRevealed = hasRatedBefore || justSubmitted
  const requiresNote = score > 0 && (score < 30 || score > 95)
  const noteTrimmed = reviewNote.trim()
  const missingRequiredNote = requiresNote && noteTrimmed.length === 0
  const tier = getScoreTier(score)

  const communityAvg = stats?.average || 0
  const communityCount = stats?.count || 0
  const matchInfo =
    isRevealed && (score || myRating?.score)
      ? getCommunityMatchLabel(score || myRating?.score, communityAvg, communityCount)
      : null

  function togglePreview() {
    if (!track.preview) return
    if (!audioRef.current) {
      const audio = new Audio(track.preview)
      audio.onended = () => setPlayingPreview(false)
      audio.onerror = () => {
        setPlayingPreview(false)
        onNotify?.('30s preview unavailable for this track.')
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
          onNotify?.('Tap again to play preview.')
        })
    }
  }

  async function handleSave() {
    if (!score || missingRequiredNote || submitting) return
    const ok = await onSubmit({
      track,
      score,
      contextTag: contextTag || null,
      reviewNote: noteTrimmed,
      isOpm
    })
    if (ok) {
      setJustSubmitted(true)
    }
  }

  async function handleShareCard() {
    if (!score || sharing) return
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
        reviewNote: noteTrimmed,
        isOpm,
        stats: breakdown
      })
      onNotify?.(outcome === 'shared' ? 'Score card shared!' : 'Score card saved!')
    } catch (err) {
      if (err?.name !== 'AbortError') {
        onNotify?.(err?.message || 'Could not create score card.')
      }
    } finally {
      setSharing(false)
    }
  }

  return (
    <div
      className="sr-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Rate ${track.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
    >
      <div className="sr-modal">
        <div className="sr-modal__handle" aria-hidden="true" />
        <button
          type="button"
          className="sr-modal__close"
          onClick={onClose}
          aria-label="Close rating sheet"
        >
          <X size={18} />
        </button>

        {/* Track Header */}
        <div className="sr-modal__head">
          <div className="sr-modal__artbox">
            {track.image ? (
              <img
                src={track.image}
                alt={`${track.name} cover`}
                className="sr-modal__art"
              />
            ) : (
              <Music2 size={28} className="sr-track__art--empty" />
            )}
          </div>

          <div className="sr-modal__info">
            <div className="sr-modal__badges">
              {isOpm && <span className="sr-opm-pill">OPM</span>}
              {track.primaryGenreName && (
                <span className="sr-genre-pill">{track.primaryGenreName}</span>
              )}
            </div>
            <h3 className="sr-modal__title">{track.name}</h3>
            <button
              type="button"
              className="sr-artist-link"
              onClick={() => {
                onClose?.()
                onOpenArtist?.(track.artistId, track.artists)
              }}
            >
              {track.artists}
            </button>
            {track.album && (
              <div className="sr-modal__album">{track.album}</div>
            )}
          </div>
        </div>

        {/* 30s Store Preview + Apple Music Attribution */}
        <div className="sr-store-bar">
          {track.preview && (
            <button
              type="button"
              className={`sr-preview-btn${playingPreview ? ' is-playing' : ''}`}
              onClick={togglePreview}
            >
              {playingPreview ? <Pause size={14} /> : <Play size={14} />}
              <span>{playingPreview ? 'Pause Preview' : '30s Preview'}</span>
            </button>
          )}
          {track.trackViewUrl && (
            <a
              className="sr-apple-link"
              href={track.trackViewUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <AppleMusicBadge size={15} />
              <span>Open in Apple Music</span>
              <ExternalLink size={12} />
            </a>
          )}
        </div>

        {/* Blind Rating vs Community Reveal */}
        {isRevealed ? (
          <div className="sr-reveal-card">
            <div className="sr-reveal-card__scores">
              <div>
                <span className="sr-label">Community Avg</span>
                <div className="sr-reveal-card__avg">
                  {communityCount > 0 ? `${communityAvg.toFixed(1)}` : `${score}.0`}
                  <span>/ 100</span>
                </div>
                <span className="sr-reveal-card__votes">
                  {communityCount > 0
                    ? `${communityCount} rating${communityCount === 1 ? '' : 's'}`
                    : '1 rating'}
                </span>
              </div>

              {matchInfo && (
                <div className={`sr-match-badge sr-match-badge--${matchInfo.tone}`}>
                  <Sparkles size={14} />
                  <div>
                    <strong>{matchInfo.label}</strong>
                    <span>{matchInfo.detail}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="sr-blind-card">
            <EyeOff size={16} />
            <div>
              <strong>Blind Rating Mode</strong>
              <span>
                Community average is hidden until you submit your 1–100 score.
              </span>
            </div>
          </div>
        )}

        {/* Rating Form */}
        {canRate ? (
          <div className="sr-modal__body">
            <ScorePicker
              value={score}
              onChange={setScore}
              label={`Your score for ${track.name}`}
            />

            {/* Listening Context Chips */}
            <div className="sr-field-block">
              <span className="sr-label">Listening context</span>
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

            {/* OPM / Pinoy Artist Toggle Pill */}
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

            {/* 140-char Micro-Review */}
            <div className="sr-field-block">
              <div className="sr-note-head">
                <span className="sr-label">
                  Liner note {requiresNote ? '(Required for <30 or >95)' : '(Optional)'}
                </span>
                <span className="sr-note-count">{reviewNote.length}/140</span>
              </div>
              <textarea
                className={`sr-note-input${missingRequiredNote ? ' is-required' : ''}`}
                rows={2}
                maxLength={140}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder={
                  requiresNote
                    ? `Drop a quick reason for your ${score} (${tier.label}) score…`
                    : 'Drop a 1-line listening note for your diary…'
                }
              />
            </div>

            {/* Actions */}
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
                    : 'Submit & Reveal'}
              </button>

              {score > 0 && (
                <button
                  type="button"
                  className="sr-share-btn"
                  disabled={sharing}
                  onClick={handleShareCard}
                >
                  <Share2 size={15} />
                  <span>{sharing ? 'Rendering Card…' : 'Share Score Card'}</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="sr-modal__guest">
            <p className="sr-panel__fine">
              Sign in to rate songs, unlock community averages, and build your listening diary.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={onLogin}
            >
              Sign in to rate
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
