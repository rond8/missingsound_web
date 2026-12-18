import { useEffect, useState } from 'react'
import { CalendarDays, Info, Lock, ShieldCheck, Sparkles, Trophy, X } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'

const DEFAULT_TARGET = 100000
const DEFAULT_POOL = 2500

function peso(value) {
  const n = Number(value) || 0
  return `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export default function SeasonProgress({ compact = false }) {
  const { fetchSeasonOverview } = useApp()
  const [overview, setOverview] = useState(null)
  const [rulesOpen, setRulesOpen] = useState(false)

  useEffect(() => {
    let alive = true
    fetchSeasonOverview().then((data) => {
      if (alive) setOverview(data)
    })
    return () => { alive = false }
  }, [fetchSeasonOverview])

  const target = Number(overview?.target_points) || DEFAULT_TARGET
  const total = Number(overview?.total_community_points) || 0
  const pool = Number(overview?.pool_amount_php) || DEFAULT_POOL
  const pct = Math.min(100, target > 0 ? (total / target) * 100 : 0)
  const unlocked = total >= target
  const seasonName = overview?.season_name || 'Season 1'

  return (
    <section className={`season-card${compact ? ' season-card--compact' : ''}`}>
      <div className="season-card__top">
        <div className="season-card__title">
          <span className="season-card__badge"><Trophy size={13} /> {seasonName}</span>
          <strong>Creator Pool {peso(pool)}</strong>
        </div>
        <button className="season-rules-btn" onClick={() => setRulesOpen(true)}>
          <Info size={14} /> How it works
        </button>
      </div>

      <div className="season-card__bar" role="progressbar" aria-valuemin={0} aria-valuemax={target} aria-valuenow={total}>
        <span style={{ width: `${pct}%` }} />
      </div>

      <div className="season-card__meta">
        <span><strong>{total.toLocaleString('en-PH')}</strong> / {target.toLocaleString('en-PH')} Support Points</span>
        <span className={unlocked ? 'season-state is-unlocked' : 'season-state'}>
          {unlocked ? <Sparkles size={12} /> : <Lock size={12} />}
          {unlocked ? 'Goal reached — awaiting finalization' : `${Math.round(pct)}% funded`}
        </span>
      </div>

      <p className="season-card__note">
        Ads award non-transferable in-app Support Points only — never cash. Creator Rewards stay at
        {' '}{peso(0)} until the season goal is reached and finalized by the Missing Sound team.
      </p>

      {rulesOpen && (
        <div className="season-modal-backdrop" role="dialog" aria-modal="true" aria-label="Season rules" onClick={() => setRulesOpen(false)}>
          <div className="season-modal" onClick={(e) => e.stopPropagation()}>
            <div className="season-modal__head">
              <div>
                <span className="eyebrow">Ad-supported boosts</span>
                <h3>Season 1 rules</h3>
              </div>
              <button className="season-modal__close" onClick={() => setRulesOpen(false)} aria-label="Close rules">
                <X size={18} />
              </button>
            </div>

            <div className="season-rule">
              <Sparkles size={16} />
              <div>
                <strong>1 rewarded ad = +10 Support Points</strong>
                <p>Support points are in-app only, non-transferable, and never cash. They help your favorite artist climb the season leaderboard.</p>
              </div>
            </div>

            <div className="season-rule">
              <ShieldCheck size={16} />
              <div>
                <strong>Max 5 boosts per listener per day</strong>
                <p>That is up to 50 Support Points per day. The limit resets at midnight, Philippine Time.</p>
              </div>
            </div>

            <div className="season-rule">
              <Trophy size={16} />
              <div>
                <strong>100,000 combined points unlocks the {peso(pool)} pool</strong>
                <p>Artists need at least 100 Support Points in the season to qualify for a share.</p>
              </div>
            </div>

            <div className="season-rule">
              <Lock size={16} />
              <div>
                <strong>{peso(50)} minimum cashout</strong>
                <p>Creator Rewards only appear after the season is finalized. A finalized balance of at least {peso(50)} can be withdrawn.</p>
              </div>
            </div>

            <div className="season-rule">
              <CalendarDays size={16} />
              <div>
                <strong>Payout requests open every 23rd</strong>
                <p>Requests are accepted only on the 23rd of the month, Philippine Time, and are processed within 3 business days via Maya or GCash.</p>
              </div>
            </div>

            <button className="btn btn-primary btn-block" onClick={() => setRulesOpen(false)}>
              Got it
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
