import { useId, useRef } from 'react'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import {
  clampScore,
  getScoreTier,
  MIN_SCORE,
  MAX_SCORE
} from '../../lib/songRatings.js'

const PRESETS = [25, 50, 75, 95, 100]

async function triggerMilestoneHaptic() {
  try {
    await Haptics.impact({ style: ImpactStyle.Light })
  } catch {
    // Web / unsupported devices gracefully no-op
  }
}

/**
 * 1–100 score picker with live dynamic tier badge and 10-point milestone haptics.
 */
export default function ScorePicker({
  value = 0,
  onChange,
  label = 'Score from 1 to 100'
}) {
  const id = useId()
  const score = Number(value) > 0 ? clampScore(value) : 0
  const tier = getScoreTier(score)
  const lastMilestoneRef = useRef(score ? Math.floor(score / 10) * 10 : null)

  function pick(next) {
    const clamped = clampScore(next)
    const milestone = Math.floor(clamped / 10) * 10
    if (
      milestone >= 10 &&
      milestone !== lastMilestoneRef.current &&
      (clamped % 10 === 0 || Math.abs(clamped - (score || 0)) >= 10)
    ) {
      lastMilestoneRef.current = milestone
      triggerMilestoneHaptic()
    } else if (clamped % 10 === 0 && clamped !== lastMilestoneRef.current) {
      lastMilestoneRef.current = clamped
      triggerMilestoneHaptic()
    }
    if (typeof onChange === 'function') onChange(clamped)
  }

  return (
    <div className="sr-score">
      <div className="sr-score__top">
        <div className="sr-score__readout" aria-live="polite">
          <span
            className={`sr-score__value${score ? '' : ' is-empty'}`}
            style={score ? { color: tier.color } : undefined}
          >
            {score || '—'}
          </span>
          <span className="sr-score__unit">/ 100</span>
        </div>

        <span
          className={`sr-tier-badge sr-tier-badge--${tier.key}`}
          style={{
            borderColor: `${tier.color}55`,
            backgroundColor: `${tier.color}1a`,
            color: tier.color
          }}
        >
          {tier.label}
        </span>
      </div>

      <input
        id={id}
        className="sr-score__range"
        type="range"
        min={MIN_SCORE}
        max={MAX_SCORE}
        step="1"
        value={score || 70}
        aria-label={label}
        aria-valuetext={score ? `${score} out of 100 — ${tier.label}` : 'No score chosen yet'}
        onChange={(event) => pick(event.target.value)}
        style={{
          '--sr-fill': `${score || MIN_SCORE}%`,
          '--sr-tier-color': tier.color
        }}
      />

      <div className="sr-score__scale" aria-hidden="true">
        <span>1 · Skip</span>
        <span>50 · Vibe</span>
        <span>70 · Repeat</span>
        <span>85 · Banger</span>
        <span>95+ · Grail</span>
      </div>

      <div className="sr-score__presets">
        {PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            className={`sr-score__preset${score === preset ? ' is-active' : ''}`}
            onClick={() => pick(preset)}
            aria-pressed={score === preset}
          >
            {preset}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Compact community-average bar shown on track cards. */
export function ScoreMeter({ value = 0 }) {
  const percent = Math.max(0, Math.min(100, Number(value) || 0))
  const tier = getScoreTier(percent)
  return (
    <span className="sr-meter" aria-hidden="true">
      <span
        className="sr-meter__fill"
        style={{ width: `${percent}%`, background: tier.color }}
      />
    </span>
  )
}
