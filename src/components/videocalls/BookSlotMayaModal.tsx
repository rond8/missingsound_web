import { useEffect, useState } from 'react'
import {
  CheckCircle2,
  Copy,
  Clock3,
  Loader2,
  Lock,
  ShieldCheck,
  Smartphone,
  Video,
  X
} from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'
import {
  CALL_HOLD_MINUTES,
  MAYA_ACCOUNT,
  MAYA_QR_URL,
  formatCountdown,
  formatSlotWindow,
  peso
} from '../../lib/videoCalls'

export default function BookSlotMayaModal({ open, slot, onClose, onReserved, profile }) {
  const [ack, setAck] = useState(false)
  const [reference, setReference] = useState('')
  const [sender, setSender] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState('')
  const [held, setHeld] = useState(null)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!open) return
    setAck(false)
    setReference('')
    setSender(profile?.name || '')
    setBusy(false)
    setError('')
    setCopied('')
    setHeld(null)
    setNow(Date.now())
  }, [open, slot?.id, profile?.name])

  useEffect(() => {
    if (!held) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [held])

  if (!open || !slot) return null

  const holdExpiresMs = held?.hold_expires_at ? new Date(held.hold_expires_at).getTime() : 0

  async function copyText(value, key) {
    try {
      await navigator.clipboard.writeText(String(value))
      setCopied(key)
      setTimeout(() => setCopied(''), 1800)
    } catch {
      setCopied('')
    }
  }

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    setError('')
    if (!ack) {
      setError('Please confirm you are 18+ and agree to the Community Safety Guidelines.')
      return
    }
    if (!reference.trim()) {
      setError('Enter the Maya reference number from your receipt.')
      return
    }
    if (!sender.trim()) {
      setError('Enter the Maya sender name.')
      return
    }
    setBusy(true)
    const { data, error: rpcError } = await supabase.rpc('reserve_call_slot', {
      p_slot_id: slot.id,
      p_maya_reference: reference.trim(),
      p_sender_name: sender.trim()
    })
    setBusy(false)
    if (rpcError) {
      setError(rpcError.message)
      return
    }
    setHeld(data)
    onReserved?.(slot, data)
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
            <span className="eyebrow">Maya checkout</span>
            <h3>{held ? 'Slot held for you' : 'Book this 1-on-1'}</h3>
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

        <div className="vc-checkout-summary">
          <div className="vc-checkout-summary__icon">
            <Video size={20} />
          </div>
          <div>
            <strong>{slot.sessionTitle}</strong>
            <p>
              {formatSlotWindow(slot)} · {slot.durationMinutes} mins
            </p>
            <span>Asia/Manila · live-only · no recording</span>
          </div>
        </div>

        {held ? (
          <div className="vc-held">
            <div className="vc-held__icon">
              <Lock size={24} />
            </div>
            <h4>Maya payment submitted</h4>
            <p>
              We are holding this slot for{' '}
              <strong>
                {holdExpiresMs > now ? formatCountdown(holdExpiresMs - now) : '0:00'}
              </strong>{' '}
              while an admin verifies your reference.
            </p>
            <div className="vc-held__rows">
              <div>
                <span>Amount sent</span>
                <strong>{peso(slot.grossPrice)}</strong>
              </div>
              <div>
                <span>Maya reference</span>
                <strong>{reference.trim()}</strong>
              </div>
              <div>
                <span>Sender</span>
                <strong>{sender.trim()}</strong>
              </div>
            </div>
            <p className="field-hint">
              You will get a notification when it is verified. The Join button opens 5
              minutes before the start time.
            </p>
            <button type="button" className="btn btn-primary btn-block" onClick={() => onClose?.()}>
              Done
            </button>
          </div>
        ) : (
          <form className="cb-form" onSubmit={submit}>
            <div className="vc-maya-box">
              <div className="vc-maya-box__head">
                <Smartphone size={17} />
                <div>
                  <strong>Send {peso(slot.grossPrice)} via Maya</strong>
                  <p>Missing Sound Maya account</p>
                </div>
              </div>

              <div className="vc-maya-row">
                <span>Account name</span>
                <strong>{MAYA_ACCOUNT.name}</strong>
              </div>
              <div className="vc-maya-row">
                <span>Maya number</span>
                <div className="vc-maya-row__copy">
                  <strong>{MAYA_ACCOUNT.number}</strong>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => copyText(MAYA_ACCOUNT.number, 'number')}
                  >
                    {copied === 'number' ? <CheckCircle2 size={14} /> : <Copy size={14} />}
                    {copied === 'number' ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
              <div className="vc-maya-row">
                <span>Exact amount</span>
                <div className="vc-maya-row__copy">
                  <strong>{peso(slot.grossPrice)}</strong>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => copyText(slot.grossPrice.toFixed(2), 'amount')}
                  >
                    {copied === 'amount' ? <CheckCircle2 size={14} /> : <Copy size={14} />}
                    {copied === 'amount' ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>

              {MAYA_QR_URL ? (
                <div className="vc-maya-qr">
                  <img src={MAYA_QR_URL} alt="Missing Sound Maya QR code" />
                  <p>Scan with Maya, or use the number above.</p>
                </div>
              ) : (
                <p className="field-hint" style={{ margin: '8px 0 0' }}>
                  Open Maya → Send Money → paste the number above. Send the exact amount
                  and keep the receipt reference.
                </p>
              )}
            </div>

            <div className="vc-hold-note">
              <Clock3 size={15} />
              <span>
                This slot will be held for {CALL_HOLD_MINUTES} minutes while your Maya
                reference is verified. No one else can book it during the hold.
              </span>
            </div>

            <label className="field">
              Maya reference number
              <input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Paste the reference from your Maya receipt"
                maxLength={80}
                required
              />
            </label>

            <label className="field">
              Maya sender name
              <input
                value={sender}
                onChange={(e) => setSender(e.target.value)}
                placeholder="Name shown on the Maya transaction"
                maxLength={120}
                required
              />
            </label>

            <label className="vc-ack">
              <input
                type="checkbox"
                checked={ack}
                onChange={(e) => setAck(e.target.checked)}
              />
              <span>
                I confirm I am <strong>18 or older</strong> and agree to the{' '}
                <strong>Community Safety Guidelines</strong>. I understand this is a
                live 1-on-1 session that is not recorded or available for replay.
              </span>
            </label>

            <div className="vc-inline-note">
              <ShieldCheck size={16} />
              <p>
                If the artist does not show up, report it 10 minutes after the start
                time and Missing Sound will process a Maya refund manually.
              </p>
            </div>

            {error && <p className="form-error">{error}</p>}

            <div className="cb-modal__actions">
              <button type="button" className="btn btn-outline" onClick={() => onClose?.()} disabled={busy}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy || !ack}>
                {busy ? (
                  <>
                    <Loader2 size={15} className="cb-spin" /> Holding slot…
                  </>
                ) : (
                  <>
                    <Lock size={15} /> Submit & hold slot
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
