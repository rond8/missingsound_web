import { useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  Clock3,
  Loader2,
  RefreshCw,
  Smartphone,
  Wallet
} from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'
import {
  MIN_CALL_WITHDRAWAL,
  formatManilaLongDate,
  peso
} from '../../lib/videoCalls'

export default function ArtistCallEarnings({
  userId,
  profile,
  payoutProfile,
  earnings = [],
  payoutRequests = [],
  onRefresh,
  onToast
}) {
  const [mayaNumber, setMayaNumber] = useState('')
  const [mayaName, setMayaName] = useState('')
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    setMayaNumber(payoutProfile?.mayaNumber || '')
    setMayaName(payoutProfile?.mayaAccountName || profile?.name || '')
  }, [payoutProfile?.mayaNumber, payoutProfile?.mayaAccountName, profile?.name])

  const totals = useMemo(() => {
    const credited = earnings.reduce((sum, row) => sum + (Number(row.amount) || 0), 0)
    const reserved = payoutRequests
      .filter((row) => row.status === 'pending' || row.status === 'paid')
      .reduce((sum, row) => sum + (Number(row.amount) || 0), 0)
    const paid = payoutRequests
      .filter((row) => row.status === 'paid')
      .reduce((sum, row) => sum + (Number(row.amount) || 0), 0)
    return {
      credited: Math.round(credited * 100) / 100,
      reserved: Math.round(reserved * 100) / 100,
      paid: Math.round(paid * 100) / 100,
      available: Math.max(0, Math.round((credited - reserved) * 100) / 100)
    }
  }, [earnings, payoutRequests])

  useEffect(() => {
    if (!amount && totals.available > 0) setAmount(totals.available.toFixed(2))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totals.available])

  async function saveProfile(event) {
    event.preventDefault()
    if (busy) return
    setBusy('profile')
    setError('')
    const { error: rpcError } = await supabase.rpc('save_artist_payout_profile', {
      p_maya_number: mayaNumber.trim(),
      p_maya_account_name: mayaName.trim()
    })
    setBusy('')
    if (rpcError) {
      setError(rpcError.message)
      return
    }
    onToast?.('Maya payout details saved.')
    await onRefresh?.()
  }

  async function requestPayout(event) {
    event.preventDefault()
    if (busy) return
    setError('')
    const value = Number(amount)
    if (!Number.isFinite(value) || value < MIN_CALL_WITHDRAWAL) {
      setError(`The minimum withdrawal is ${peso(MIN_CALL_WITHDRAWAL)}.`)
      return
    }
    if (value > totals.available) {
      setError(`You can withdraw up to ${peso(totals.available)}.`)
      return
    }
    setBusy('withdraw')
    const { error: rpcError } = await supabase.rpc('request_call_payout', {
      p_amount_php: value,
      p_maya_number: mayaNumber.trim(),
      p_maya_account_name: mayaName.trim()
    })
    setBusy('')
    if (rpcError) {
      setError(rpcError.message)
      return
    }
    setAmount('')
    onToast?.('Maya payout request submitted.')
    await onRefresh?.()
  }

  if (!userId) return null

  return (
    <div className="vc-earnings">
      <div className="cb-balance">
        <div className="cb-balance__main">
          <span className="eyebrow">Available 1-on-1 earnings</span>
          <strong>{peso(totals.available)}</strong>
          <p>
            Net of the 10% Missing Sound fee. Minimum withdrawal{' '}
            {peso(MIN_CALL_WITHDRAWAL)} via Maya. Sessions must be completed before
            earnings are credited.
          </p>
        </div>
        <div className="cb-balance__side">
          <div>
            <span>Total earned</span>
            <strong>{peso(totals.credited)}</strong>
          </div>
          <div>
            <span>Pending payout</span>
            <strong>{peso(Math.max(0, totals.reserved - totals.paid))}</strong>
          </div>
          <div>
            <span>Paid out</span>
            <strong>{peso(totals.paid)}</strong>
          </div>
        </div>
        <button
          type="button"
          className="btn btn-outline cb-block"
          onClick={() => onRefresh?.()}
        >
          <RefreshCw size={15} /> Refresh earnings
        </button>
      </div>

      <div className="vc-earnings-grid">
        <section className="vc-panel">
          <div className="vc-panel__head">
            <div>
              <span className="eyebrow">Payout profile</span>
              <h2>Maya details</h2>
            </div>
            <Wallet size={18} />
          </div>
          <p className="vc-panel__lead">
            Artist payouts are sent via Maya only. Use the exact name on your Maya
            account.
          </p>
          <form className="cb-form" onSubmit={saveProfile}>
            <label className="field">
              Maya mobile number
              <input
                value={mayaNumber}
                onChange={(e) => setMayaNumber(e.target.value)}
                placeholder="09XX XXX XXXX"
                inputMode="tel"
                required
              />
            </label>
            <label className="field">
              Maya account name
              <input
                value={mayaName}
                onChange={(e) => setMayaName(e.target.value)}
                placeholder="Full name on Maya"
                required
              />
            </label>
            <button type="submit" className="btn btn-primary" disabled={!!busy}>
              {busy === 'profile' ? (
                <>
                  <Loader2 size={15} className="cb-spin" /> Saving…
                </>
              ) : (
                <>
                  <CheckCircle2 size={15} /> Save Maya details
                </>
              )}
            </button>
          </form>
        </section>

        <section className="vc-panel">
          <div className="vc-panel__head">
            <div>
              <span className="eyebrow">Withdraw</span>
              <h2>Request a Maya payout</h2>
            </div>
            <Smartphone size={18} />
          </div>
          <p className="vc-panel__lead">
            Available balance: <strong>{peso(totals.available)}</strong>. Missing Sound
            sends payouts manually within 3 business days.
          </p>
          <form className="cb-form" onSubmit={requestPayout}>
            <label className="field">
              Amount (₱)
              <input
                type="number"
                min={MIN_CALL_WITHDRAWAL}
                max={totals.available || MIN_CALL_WITHDRAWAL}
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </label>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!!busy || totals.available < MIN_CALL_WITHDRAWAL}
            >
              {busy === 'withdraw' ? (
                <>
                  <Loader2 size={15} className="cb-spin" /> Submitting…
                </>
              ) : (
                <>
                  <Wallet size={15} /> Request via Maya
                </>
              )}
            </button>
            {totals.available < MIN_CALL_WITHDRAWAL && (
              <p className="field-hint">
                Withdraw unlocks at {peso(MIN_CALL_WITHDRAWAL)}.
              </p>
            )}
          </form>
        </section>
      </div>

      {error && <p className="form-error">{error}</p>}

      <section className="vc-panel vc-panel--wide">
        <div className="vc-panel__head">
          <div>
            <span className="eyebrow">History</span>
            <h2>Payout requests</h2>
          </div>
          <Clock3 size={18} />
        </div>
        {payoutRequests.length === 0 ? (
          <p className="field-hint">No payout requests yet.</p>
        ) : (
          <div className="vc-request-list">
            {payoutRequests.map((request) => (
              <div key={request.id} className="vc-request-row">
                <div>
                  <strong>{peso(request.amount)}</strong>
                  <span>
                    Maya {request.mayaNumber} · {formatManilaLongDate(request.createdAt)}
                  </span>
                </div>
                <span className={`vc-pill vc-pill--${request.status === 'paid' ? 'good' : request.status === 'rejected' ? 'bad' : 'warn'}`}>
                  {request.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="vc-earning-list">
        <div className="vc-panel__head">
          <div>
            <span className="eyebrow">Credits</span>
            <h2>Completed session earnings</h2>
          </div>
        </div>
        {earnings.length === 0 ? (
          <p className="field-hint">No completed sessions have been credited yet.</p>
        ) : (
          earnings.map((earning) => (
            <div key={earning.id} className="vc-request-row">
              <div>
                <strong>{peso(earning.amount)} net</strong>
                <span>{formatManilaLongDate(earning.createdAt)}</span>
              </div>
              <CheckCircle2 size={16} />
            </div>
          ))
        )}
      </div>
    </div>
  )
}
