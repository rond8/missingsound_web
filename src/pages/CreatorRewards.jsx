import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  CalendarDays,
  ChevronLeft,
  Coins,
  Gift,
  Info,
  Lock,
  Percent,
  ShieldCheck,
  Sparkles,
  Trophy,
  Unlock,
  Wallet
} from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { supabase } from '../lib/supabaseClient'

function peso(value) {
  const n = Number(value) || 0
  return `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function manilaDayNumber() {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Manila',
      day: 'numeric'
    }).formatToParts(new Date())
    return Number(parts.find((p) => p.type === 'day')?.value || 0)
  } catch (e) {
    return new Date().getDate()
  }
}

export default function CreatorRewards() {
  const navigate = useNavigate()
  const {
    profile,
    fetchArtistRewards,
    requestCreatorPayout,
    updateArtistTipDetails
  } = useApp()

  const [rewards, setRewards] = useState(null)
  const [loading, setLoading] = useState(true)
  const [requests, setRequests] = useState([])
  const [payoutOpen, setPayoutOpen] = useState(false)
  const [tipOpen, setTipOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [form, setForm] = useState({
    amount: '',
    method: 'Maya',
    accountName: '',
    accountNumber: ''
  })
  const [tipForm, setTipForm] = useState({ qrUrl: '', number: '' })

  const isPayoutDay = manilaDayNumber() === 23

  async function load() {
    setLoading(true)
    const data = await fetchArtistRewards()
    setRewards(data)
    if (data?.found) {
      setTipForm({
        qrUrl: data.direct_tip_qr_url || '',
        number: data.direct_tip_number || ''
      })
      const { data: rows } = await supabase
        .from('creator_payout_requests')
        .select('id, amount_php, payout_method, status, reference_no, created_at')
        .order('created_at', { ascending: false })
        .limit(5)
      setRequests(rows || [])
    }
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const seasonPoints = Number(rewards?.season_points) || 0
  const balance = Number(rewards?.rewards_balance_php) || 0
  const sharePct = Number(rewards?.estimated_share_pct) || 0
  const qualified = seasonPoints >= 100
  const target = Number(rewards?.target_points) || 100000
  const total = Number(rewards?.total_community_points) || 0
  const canRequest = balance >= 50 && isPayoutDay

  let payoutLabel = 'Request Payout (Maya / GCash)'
  let payoutHint = ''
  if (balance < 50) {
    payoutLabel = 'Locked until 100,000 Pts & ₱50.00'
    payoutHint = 'Your balance unlocks only after the season reaches its goal and the Missing Sound team finalizes it.'
  } else if (!isPayoutDay) {
    payoutLabel = 'Payout Window Opens on the 23rd'
    payoutHint = 'Requests are accepted only on the 23rd of each month, Philippine Time, and process within 3 business days.'
  }

  async function submitPayout(e) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setMessage('')
    const res = await requestCreatorPayout({
      amountPhp: Number(form.amount),
      payoutMethod: form.method,
      accountName: form.accountName.trim(),
      accountNumber: form.accountNumber.trim()
    })
    setBusy(false)
    if (res.error) {
      setMessage(res.error)
      return
    }
    setMessage(res.message || 'Payout request submitted.')
    setPayoutOpen(false)
    setForm({ amount: '', method: 'Maya', accountName: '', accountNumber: '' })
    await load()
  }

  async function saveTipDetails(e) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setMessage('')
    const res = await updateArtistTipDetails({
      qrUrl: tipForm.qrUrl.trim(),
      number: tipForm.number.trim()
    })
    setBusy(false)
    if (res.error) {
      setMessage(res.error)
      return
    }
    setMessage('Direct tip details saved.')
    setTipOpen(false)
    await load()
  }

  if (loading) {
    return (
      <div className="app-screen">
        <div className="skeleton-ticket" style={{ height: 240 }} />
      </div>
    )
  }

  if (!rewards?.found) {
    return (
      <div className="app-screen empty-state">
        <h3>Creator Rewards unavailable</h3>
        <p className="field-hint">
          Run <code>supabase_artist_boost_schema.sql</code> in Supabase to create the season and artist tables.
        </p>
        <button className="btn btn-outline" onClick={() => navigate(-1)}>Go back</button>
      </div>
    )
  }

  return (
    <div className="app-screen creator-rewards">
      <div className="section-title">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button className="btn btn-ghost" onClick={() => navigate(-1)} style={{ padding: 4 }} aria-label="Go back">
            <ChevronLeft size={24} />
          </button>
          <div>
            <span className="eyebrow">Creator Rewards</span>
            <h2>{rewards.season_name || 'Season 1'}</h2>
          </div>
        </div>
        <span className={`cr-season-pill${qualified ? ' is-qualified' : ''}`}>
          {qualified ? <Sparkles size={13} /> : <Lock size={13} />}
          {qualified ? 'Qualified' : 'In progress'}
        </span>
      </div>

      <div className="cr-banner">
        <ShieldCheck size={18} />
        <div>
          <strong>Ad-supported, not cash-per-ad</strong>
          <p>
            Rewarded ads add in-app Support Points only. Creator Rewards are funded once per season after
            the community goal is reached and finalized. No live peso-per-ad earnings are shown.
          </p>
        </div>
      </div>

      {message && <div className="cr-message">{message}</div>}

      <div className="cr-cards">
        <div className="cr-card">
          <div className="cr-card__icon"><Trophy size={18} /></div>
          <span className="cr-card__label">{rewards.season_name || 'Season 1'} Support Points</span>
          <strong className="cr-card__value">{seasonPoints.toLocaleString('en-PH')}</strong>
          <span className={`cr-chip${qualified ? ' is-qualified' : ''}`}>
            {qualified ? 'Qualified · 100+ pts' : `${Math.max(0, 100 - seasonPoints)} pts to qualify`}
          </span>
          <p className="cr-card__hint">
            {total.toLocaleString('en-PH')} / {target.toLocaleString('en-PH')} combined community points
          </p>
        </div>

        <div className="cr-card">
          <div className="cr-card__icon"><Percent size={18} /></div>
          <span className="cr-card__label">Estimated Season Share</span>
          <strong className="cr-card__value">{sharePct.toFixed(2)}%</strong>
          <span className="cr-chip">Based on points so far</span>
          <p className="cr-card__hint">
            {qualified
              ? `Estimated ${peso(rewards.estimated_share_php)} if ${peso(rewards.pool_amount_php)} is unlocked and finalized.`
              : 'Artists need at least 100 season Support Points to receive a share.'}
          </p>
        </div>

        <div className="cr-card cr-card--balance">
          <div className="cr-card__icon"><Wallet size={18} /></div>
          <span className="cr-card__label">Unlocked Rewards Balance</span>
          <strong className="cr-card__value">{peso(balance)}</strong>
          <span className={`cr-chip${balance >= 50 ? ' is-qualified' : ''}`}>
            {balance >= 50 ? '₱50 minimum met' : '₱0.00 / ₱50.00 minimum'}
          </span>
          <p className="cr-card__hint">
            Stays {peso(0)} while the season is active. Updates only after admin finalization.
          </p>
        </div>
      </div>

      <div className="cr-payout">
        <div className="cr-payout__head">
          <div>
            <span className="eyebrow">Payout</span>
            <strong>Maya or GCash</strong>
          </div>
          <span className={isPayoutDay ? 'cr-window is-open' : 'cr-window'}>
            <CalendarDays size={13} />
            {isPayoutDay ? 'Payout day is open' : 'Opens every 23rd'}
          </span>
        </div>
        <p className="field-hint">
          {payoutHint || 'Requests are processed within 3 business days after the 23rd.'}
        </p>
        <button
          className={`btn btn-block ${canRequest ? 'btn-primary' : 'btn-outline'}`}
          disabled={!canRequest}
          onClick={() => {
            setForm((f) => ({
              ...f,
              amount: String(balance >= 50 ? balance.toFixed(2) : '')
            }))
            setPayoutOpen(true)
          }}
        >
          {balance >= 50 && isPayoutDay ? <Unlock size={16} /> : <Lock size={16} />}
          {payoutLabel}
        </button>
      </div>

      <div className="cr-payout">
        <div className="cr-payout__head">
          <div>
            <span className="eyebrow">Optional</span>
            <strong>Direct fan tips</strong>
          </div>
          <Gift size={18} />
        </div>
        <p className="field-hint">
          Add a Maya/GCash QR or number so fans can tip you directly outside the app. Missing Sound does not
          process or hold direct tips.
        </p>
        <button className="btn btn-outline btn-block" onClick={() => setTipOpen(true)}>
          <Gift size={16} /> Manage direct tip details
        </button>
      </div>

      {requests.length > 0 && (
        <div className="cr-history">
          <div className="cr-history__title">Recent payout requests</div>
          {requests.map((r) => (
            <div className="cr-history__row" key={r.id}>
              <div>
                <strong>{peso(r.amount_php)}</strong>
                <span>{r.payout_method} · {new Date(r.created_at).toLocaleDateString('en-PH')}</span>
              </div>
              <span className={`cr-status cr-status--${r.status}`}>{r.status}</span>
            </div>
          ))}
        </div>
      )}

      <div className="cr-rules">
        <Info size={15} />
        <div>
          <strong>Season rules</strong>
          <p>
            1 rewarded ad = +10 Support Points · max 5 boosts per listener per day · 100 Support Points
            minimum per artist · ₱50.00 minimum cashout · payout requests only on the 23rd (Asia/Manila),
            processed within 3 business days.
          </p>
        </div>
      </div>

      {payoutOpen && (
        <div className="season-modal-backdrop" role="dialog" aria-modal="true" aria-label="Request payout" onClick={() => setPayoutOpen(false)}>
          <form className="season-modal" onClick={(e) => e.stopPropagation()} onSubmit={submitPayout}>
            <div className="season-modal__head">
              <div>
                <span className="eyebrow">Payout request</span>
                <h3>Maya or GCash</h3>
              </div>
              <button type="button" className="season-modal__close" onClick={() => setPayoutOpen(false)} aria-label="Close payout form">
                <Lock size={17} />
              </button>
            </div>

            <label className="cr-field">
              Amount (min ₱50.00, available {peso(balance)})
              <input
                type="number"
                min="50"
                max={balance}
                step="0.01"
                required
                value={form.amount}
                onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
              />
            </label>

            <div className="cr-method">
              {['Maya', 'GCash'].map((method) => (
                <button
                  type="button"
                  key={method}
                  className={`cr-method__btn${form.method === method ? ' is-active' : ''}`}
                  onClick={() => setForm((f) => ({ ...f, method }))}
                >
                  {method}
                </button>
              ))}
            </div>

            <label className="cr-field">
              Account name
              <input
                type="text"
                required
                value={form.accountName}
                onChange={(e) => setForm((f) => ({ ...f, accountName: e.target.value }))}
                placeholder={profile?.name || 'Full name'}
              />
            </label>

            <label className="cr-field">
              Mobile number
              <input
                type="tel"
                required
                value={form.accountNumber}
                onChange={(e) => setForm((f) => ({ ...f, accountNumber: e.target.value }))}
                placeholder="09XX XXX XXXX"
              />
            </label>

            <p className="field-hint">
              Processed via {form.method} within 3 business days. Requests can only be submitted on the 23rd,
              Philippine Time.
            </p>

            <button className="btn btn-primary btn-block" type="submit" disabled={busy || !isPayoutDay || balance < 50}>
              {busy ? 'Submitting…' : <> <Coins size={15} /> Submit payout request</>}
            </button>
          </form>
        </div>
      )}

      {tipOpen && (
        <div className="season-modal-backdrop" role="dialog" aria-modal="true" aria-label="Direct tip details" onClick={() => setTipOpen(false)}>
          <form className="season-modal" onClick={(e) => e.stopPropagation()} onSubmit={saveTipDetails}>
            <div className="season-modal__head">
              <div>
                <span className="eyebrow">Optional</span>
                <h3>Direct tip details</h3>
              </div>
              <button type="button" className="season-modal__close" onClick={() => setTipOpen(false)} aria-label="Close tip form">
                <Gift size={17} />
              </button>
            </div>

            <label className="cr-field">
              Maya / GCash QR image URL
              <input
                type="url"
                value={tipForm.qrUrl}
                onChange={(e) => setTipForm((f) => ({ ...f, qrUrl: e.target.value }))}
                placeholder="https://…/my-qr.png"
              />
            </label>

            <label className="cr-field">
              Maya / GCash mobile number
              <input
                type="tel"
                value={tipForm.number}
                onChange={(e) => setTipForm((f) => ({ ...f, number: e.target.value }))}
                placeholder="09XX XXX XXXX"
              />
            </label>

            <p className="field-hint">
              Fans see these details on your public profile. Tips go straight to you outside Missing Sound.
            </p>

            <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Save tip details'}
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
