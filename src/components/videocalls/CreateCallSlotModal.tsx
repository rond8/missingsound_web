import { useEffect, useMemo, useState } from 'react'
import {
  CalendarClock,
  CheckCircle2,
  Clock3,
  Loader2,
  ShieldCheck,
  Sparkles,
  Video,
  Wallet,
  X
} from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'
import {
  CALL_DURATIONS,
  MIN_CALL_PRICE,
  computeCallPrice,
  defaultSlotStartInput,
  manilaInputToIso,
  peso,
  toManilaInput
} from '../../lib/videoCalls'

const DEFAULT_TITLE = '1-on-1 Acoustic Jam & Song Feedback'

function initialForm() {
  return {
    sessionTitle: DEFAULT_TITLE,
    startsAt: defaultSlotStartInput(),
    durationMinutes: 5,
    grossPrice: 150
  }
}

export default function CreateCallSlotModal({ open, onClose, userId, profile, onCreated }) {
  const [form, setForm] = useState(initialForm)
  const [payoutProfile, setPayoutProfile] = useState(null)
  const [loadingProfile, setLoadingProfile] = useState(false)
  const [mayaNumber, setMayaNumber] = useState('')
  const [mayaName, setMayaName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const split = useMemo(() => computeCallPrice(form.grossPrice), [form.grossPrice])
  const minStart = useMemo(() => toManilaInput(new Date(Date.now() + 5 * 60 * 1000)), [])

  useEffect(() => {
    if (!open) return
    setForm(initialForm())
    setPayoutProfile(null)
    // Maya and GCash are different rails: never prefill the Maya field from
    // the legacy GCash number on the profile. Only a saved Maya payout
    // profile can prefill these inputs.
    setMayaNumber('')
    setMayaName(profile?.name || '')
    setBusy(false)
    setError('')
    if (!userId) return
    let cancelled = false
    setLoadingProfile(true)
    supabase
      .from('artist_payout_profiles')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data, error: loadError }) => {
        if (cancelled) return
        if (loadError) console.error('Failed to load Maya payout profile', loadError)
        setPayoutProfile(data || null)
        if (data) {
          setMayaNumber(data.maya_number || '')
          setMayaName(data.maya_account_name || '')
        }
        setLoadingProfile(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, userId, profile?.name])

  if (!open) return null

  function setField(key, value) {
    setForm((old) => ({ ...old, [key]: value }))
  }

  async function savePayoutProfile() {
    const { data, error: saveError } = await supabase.rpc('save_artist_payout_profile', {
      p_maya_number: mayaNumber.trim(),
      p_maya_account_name: mayaName.trim()
    })
    if (saveError) throw saveError
    setPayoutProfile({
      user_id: userId,
      maya_number: mayaNumber.trim(),
      maya_account_name: mayaName.trim()
    })
    return data
  }

  async function submit(event) {
    event.preventDefault()
    if (busy || !userId) return
    setError('')

    const title = form.sessionTitle.trim()
    if (!title) {
      setError('Add a session title.')
      return
    }
    if (!Number.isFinite(Number(form.grossPrice)) || Number(form.grossPrice) < MIN_CALL_PRICE) {
      setError(`The minimum slot price is ${peso(MIN_CALL_PRICE)}.`)
      return
    }
    const startsAt = manilaInputToIso(form.startsAt)
    if (!startsAt || new Date(startsAt).getTime() < Date.now() + 5 * 60 * 1000) {
      setError('Schedule the session at least 5 minutes from now.')
      return
    }
    if (!payoutProfile) {
      if (!mayaNumber.trim() || !mayaName.trim()) {
        setError('Save your Maya mobile number and account name first.')
        return
      }
    }

    setBusy(true)
    try {
      if (!payoutProfile) {
        await savePayoutProfile()
      }
      const { data, error: rpcError } = await supabase.rpc('create_call_slot', {
        p_session_title: title,
        p_starts_at: startsAt,
        p_duration_minutes: Number(form.durationMinutes),
        p_gross_price_php: Number(form.grossPrice)
      })
      if (rpcError) throw rpcError
      onCreated?.(data)
      onClose?.()
    } catch (err) {
      setError(err?.message || 'Could not create the slot. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose?.()
      }}
    >
      <div className="modal-panel cb-modal vc-modal" role="dialog" aria-modal="true">
        <div className="modal-panel__head">
          <div>
            <span className="eyebrow">Artist studio</span>
            <h3>Offer a 1-on-1 session</h3>
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => !busy && onClose?.()}
            aria-label="Close"
            style={{ padding: 6 }}
          >
            <X size={20} />
          </button>
        </div>

        <form className="cb-form" onSubmit={submit}>
          <label className="field">
            Session title
            <input
              value={form.sessionTitle}
              onChange={(e) => setField('sessionTitle', e.target.value)}
              maxLength={140}
              required
              placeholder="e.g. 1-on-1 Acoustic Jam & Song Feedback"
            />
          </label>

          <div className="cb-two">
            <label className="field">
              Date &amp; time (Manila)
              <input
                type="datetime-local"
                value={form.startsAt}
                min={minStart}
                onChange={(e) => setField('startsAt', e.target.value)}
                required
              />
            </label>
            <label className="field">
              Duration
              <select
                value={form.durationMinutes}
                onChange={(e) => setField('durationMinutes', e.target.value)}
              >
                {CALL_DURATIONS.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes} minutes
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="chip-select" style={{ marginTop: -4, marginBottom: 8 }}>
            {CALL_DURATIONS.map((minutes) => (
              <button
                key={minutes}
                type="button"
                className={`chip${Number(form.durationMinutes) === minutes ? ' selected' : ''}`}
                onClick={() => setField('durationMinutes', minutes)}
              >
                <Clock3 size={13} /> {minutes} mins
              </button>
            ))}
          </div>

          <label className="field">
            Gross slot price (₱) — what the fan pays via Maya
            <input
              type="number"
              min={MIN_CALL_PRICE}
              step="1"
              value={form.grossPrice}
              onChange={(e) => setField('grossPrice', e.target.value)}
              required
            />
          </label>

          <div className="cb-cost">
            <div className="cb-cost__row">
              <span>Fan pays (Maya)</span>
              <strong>{peso(split.gross)}</strong>
            </div>
            <div className="cb-cost__row">
              <span>Missing Sound fee (10%)</span>
              <strong className="cb-cost__deduct">−{peso(split.fee)}</strong>
            </div>
            <div className="cb-cost__row cb-cost__total">
              <span>Your net payout</span>
              <strong>{peso(split.net)}</strong>
            </div>
            <p className="field-hint" style={{ margin: '6px 0 0' }}>
              The fan pays the exact price. The 10% fee is deducted from your payout
              when the session completes. Payouts are sent via Maya.
            </p>
          </div>

          <div className="vc-inline-note">
            <ShieldCheck size={16} />
            <p>
              Sessions are live-only 1-on-1 music coaching, songwriting feedback, or
              acoustic jams. Never record or replay the call.
            </p>
          </div>

          {loadingProfile ? (
            <div className="vc-profile-loading">
              <Loader2 size={15} className="cb-spin" /> Checking Maya payout details…
            </div>
          ) : payoutProfile ? (
            <div className="vc-payout-saved">
              <Wallet size={16} />
              <div>
                <span>Payouts via Maya</span>
                <strong>{payoutProfile.maya_number}</strong>
                <em>{payoutProfile.maya_account_name}</em>
              </div>
              <CheckCircle2 size={16} />
            </div>
          ) : (
            <div className="vc-payout-setup">
              <div className="vc-payout-setup__head">
                <Wallet size={17} />
                <div>
                  <strong>Save your Maya payout details</strong>
                  <p>Required before your first paid session. Maya only.</p>
                </div>
              </div>
              <div className="cb-two">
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
              </div>
            </div>
          )}

          {error && <p className="form-error">{error}</p>}

          <div className="cb-modal__actions">
            <button type="button" className="btn btn-outline" onClick={() => onClose?.()} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy || loadingProfile}>
              {busy ? (
                <>
                  <Loader2 size={15} className="cb-spin" /> Publishing…
                </>
              ) : (
                <>
                  <Video size={15} /> Publish slot
                </>
              )}
            </button>
          </div>
        </form>

        <p className="vc-modal-foot">
          <CalendarClock size={13} /> Times are shown in Asia/Manila. 18+ only.
          <Sparkles size={13} /> Keep the session live and human.
        </p>
      </div>
    </div>
  )
}
