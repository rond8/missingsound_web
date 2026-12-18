import { useEffect } from 'react'
import { ArrowRight, Flame, RotateCcw, Sparkles, X } from 'lucide-react'
import Confetti from './Confetti.jsx'
import { formatSeconds, gradeForAccuracy } from '../lib/vocal'

export default function LessonSummaryModal({
  open,
  lesson,
  result,
  isNewBest = false,
  bestScore = null,
  streak = 0,
  newBadges = [],
  onClose,
  onRetry,
  onNext
}) {
  useEffect(() => {
    if (!open) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKey = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', handleKey)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKey)
    }
  }, [onClose, open])

  if (!open || !result) return null

  const grade = gradeForAccuracy(result.accuracy)
  const ringDegrees = Math.max(0, Math.min(100, result.accuracy)) * 3.6

  return (
    <div className="vocal-modal-backdrop" onClick={onClose}>
      <div
        className="vocal-modal vocal-summary-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="vocal-summary-title"
        onClick={(event) => event.stopPropagation()}
      >
        <button className="vocal-icon-btn vocal-summary-close" onClick={onClose} aria-label="Close summary">
          <X size={20} />
        </button>

        <div className="vocal-summary-hero">
          {result.accuracy >= 80 && <Confetti count={18} colors={['#FF4D4D', '#FF7A7A', '#FB7185', '#FFD1D1']} />}
          <div
            className="vocal-summary-ring"
            style={{
              '--summary-color': grade.color,
              '--summary-progress': `${ringDegrees}deg`
            }}
          >
            <div className="vocal-summary-ring-inner">
              <strong>{result.accuracy}%</strong>
              <span>accuracy</span>
            </div>
          </div>
          <div className="vocal-summary-grade" style={{ color: grade.color }}>
            Grade {grade.letter}
          </div>
          <h3 id="vocal-summary-title">
            {isNewBest ? 'New personal best!' : 'Lesson complete'}
          </h3>
          <p>{lesson?.title || 'Vocal lesson'} · {grade.label}</p>
        </div>

        <div className="vocal-summary-grid">
          <div>
            <span>Notes hit</span>
            <strong>{result.notesHit}/{result.notesTotal}</strong>
          </div>
          <div>
            <span>Time singing</span>
            <strong>{formatSeconds(result.durationSeconds)}</strong>
          </div>
          <div>
            <span>Best score</span>
            <strong>{bestScore != null ? `${bestScore}%` : '—'}</strong>
          </div>
        </div>

        {isNewBest && (
          <div className="vocal-summary-highlight">
            🏆 New best for this lesson — the gold standard just moved.
          </div>
        )}

        {streak > 0 && (
          <div className="vocal-summary-streak">
            <Flame size={17} />
            <span><strong>{streak}-day</strong> vocal streak — keep the voice warm tomorrow.</span>
          </div>
        )}

        {newBadges.length > 0 && (
          <div className="vocal-summary-badges">
            <div className="vocal-summary-badges-title">
              <Sparkles size={14} /> Badges unlocked
            </div>
            {newBadges.map((badge) => (
              <div key={badge.id} className="vocal-summary-badge-row">
                <span className="vocal-summary-badge-icon">{badge.icon}</span>
                <div>
                  <strong>{badge.title}</strong>
                  <small>{badge.description}</small>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="vocal-summary-actions">
          <button className="btn btn-outline" onClick={onRetry}>
            <RotateCcw size={15} /> Retry
          </button>
          {onNext ? (
            <button className="btn vocal-btn-primary" onClick={onNext}>
              Next lesson <ArrowRight size={15} />
            </button>
          ) : (
            <button className="btn vocal-btn-primary" onClick={onClose}>
              Back to lessons
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
