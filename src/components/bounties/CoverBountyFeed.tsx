import { useRef, useState } from 'react'
import {
  ChevronDown,
  Clock3,
  ExternalLink,
  Music2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Sparkles
} from 'lucide-react'
import { netPayout, peso } from '../../lib/bounties'

export default function CoverBountyFeed({
  bounties = [],
  loading = false,
  profileId = null,
  onCreate,
  onCover,
  onRefresh
}) {
  const [playingId, setPlayingId] = useState(null)
  const [expandedId, setExpandedId] = useState(null)
  const audioRef = useRef(null)

  function togglePreview(bounty) {
    const audio = audioRef.current
    if (!audio || !bounty.referenceAudioUrl) return
    if (playingId === bounty.id) {
      audio.pause()
      setPlayingId(null)
      return
    }
    audio.pause()
    audio.src = bounty.referenceAudioUrl
    audio.currentTime = 0
    audio
      .play()
      .then(() => setPlayingId(bounty.id))
      .catch(() => setPlayingId(null))
  }

  if (loading) {
    return (
      <div className="cb-list">
        {[0, 1, 2].map((n) => (
          <div key={n} className="cb-card cb-skeleton">
            <div className="cb-skeleton__art" />
            <div className="cb-skeleton__line" style={{ width: '62%' }} />
            <div className="cb-skeleton__line" style={{ width: '40%' }} />
          </div>
        ))}
      </div>
    )
  }

  if (!bounties.length) {
    return (
      <div className="cb-empty">
        <Music2 size={44} style={{ opacity: 0.25 }} />
        <h3>No funded bounties yet</h3>
        <p>
          When an original singer funds a cover campaign, it shows up here.
          Be the first artist to claim a paid slot.
        </p>
        <div className="cb-empty__actions">
          {onRefresh && (
            <button type="button" className="btn btn-outline" onClick={onRefresh}>
              <RefreshCw size={15} /> Refresh
            </button>
          )}
          {onCreate && (
            <button type="button" className="btn btn-primary" onClick={onCreate}>
              <Plus size={16} /> Start a bounty
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="cb-list">
      <audio
        ref={audioRef}
        preload="none"
        onEnded={() => setPlayingId(null)}
        onPause={() => setPlayingId((cur) => cur)}
        style={{ display: 'none' }}
      />

      {bounties.map((bounty) => {
        const remaining = Math.max(0, bounty.maxSlots - bounty.filledSlots)
        const progress = bounty.maxSlots > 0
          ? Math.min(100, Math.round((bounty.filledSlots / bounty.maxSlots) * 100))
          : 0
        const isMine = profileId && bounty.sponsorId === profileId
        const full = remaining <= 0
        const expanded = expandedId === bounty.id
        const isPlaying = playingId === bounty.id
        const split = netPayout(bounty.payoutPerCover)

        return (
          <article key={bounty.id} className="cb-card">
            <div className="cb-card__art">
              {bounty.coverArtUrl ? (
                <img src={bounty.coverArtUrl} alt="" loading="lazy" />
              ) : (
                <div className="cb-card__art-fallback">
                  <Music2 size={42} />
                  <span>{bounty.artistName}</span>
                </div>
              )}
              <div className="cb-card__payout">
                <Sparkles size={14} />
                {peso(bounty.payoutPerCover)} bounty
              </div>
              <div className="cb-card__remaining">
                {full ? 'FULL' : `${remaining} slot${remaining === 1 ? '' : 's'} left`}
              </div>
            </div>

            <div className="cb-card__body">
              <div>
                <h3 className="cb-card__title">{bounty.songTitle}</h3>
                <p className="cb-card__artist">by {bounty.artistName}</p>
                <p className="cb-card__net">
                  You earn <strong>{peso(split.net)}</strong> net ·{' '}
                  {peso(split.fee)} Missing Sound fee
                </p>
              </div>

              <div className="cb-slots">
                <div className="cb-slots__row">
                  <span>{bounty.filledSlots}/{bounty.maxSlots} slots filled</span>
                  <span className={full ? 'cb-slots__full' : 'cb-slots__open'}>
                    {full ? 'Closed' : `${progress}% claimed`}
                  </span>
                </div>
                <div className="cb-progress" aria-hidden="true">
                  <div
                    className="cb-progress__bar"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>

              <div className="cb-card__tools">
                {bounty.referenceAudioUrl && (
                  <button
                    type="button"
                    className={`cb-tool${isPlaying ? ' is-active' : ''}`}
                    onClick={() => togglePreview(bounty)}
                  >
                    {isPlaying ? <Pause size={15} /> : <Play size={15} />}
                    {isPlaying ? 'Pause preview' : 'Preview track'}
                  </button>
                )}
                {bounty.originalSongLink && (
                  <a
                    className="cb-tool"
                    href={bounty.originalSongLink}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink size={15} /> Original song
                  </a>
                )}
                {bounty.chordChart && (
                  <button
                    type="button"
                    className={`cb-tool${expanded ? ' is-active' : ''}`}
                    onClick={() => setExpandedId(expanded ? null : bounty.id)}
                    aria-expanded={expanded}
                  >
                    <ChevronDown
                      size={15}
                      style={{ transform: expanded ? 'rotate(180deg)' : 'none' }}
                    />
                    Chord chart
                  </button>
                )}
              </div>

              {expanded && bounty.chordChart && (
                <pre className="cb-chord-chart">{bounty.chordChart}</pre>
              )}

              {bounty.requirements && (
                <p className="cb-requirements">{bounty.requirements}</p>
              )}

              <div className="cb-card__footer">
                <span className="cb-deadline">
                  <Clock3 size={13} /> 48h auto-approve after submission
                </span>
                <button
                  type="button"
                  className="btn btn-primary cb-cover-btn"
                  disabled={isMine || full}
                  onClick={() => onCover?.(bounty)}
                >
                  {isMine ? 'Your bounty' : full ? 'All slots claimed' : 'Cover & Earn'}
                </button>
              </div>
            </div>
          </article>
        )
      })}
    </div>
  )
}
