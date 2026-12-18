import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Loader2,
  Radio,
  ShieldCheck,
  Smartphone,
  Video,
  Wallet,
  XCircle
} from 'lucide-react'
import {
  formatCountdown,
  formatManilaLongDate,
  formatSlotWindow,
  initials,
  peso
} from '../../lib/videoCalls'

function PersonLine({ person, fallback }) {
  return (
    <div className="vc-admin-person">
      <span className="vc-admin-person__avatar" style={{ background: person?.swatch || '#5d5344' }}>
        {initials(person?.name || fallback)}
      </span>
      <div>
        <strong>{person?.name || fallback}</strong>
        <span>{fallback}</span>
      </div>
    </div>
  )
}

export default function AdminMayaVerificationPanel({
  requests = [],
  loading = false,
  busyId = '',
  onVerify,
  onReject,
  payoutRequests = [],
  payoutBusyId = '',
  onProcessPayout,
  people = {}
}) {
  const [now, setNow] = useState(() => Date.now())
  const [payoutRefs, setPayoutRefs] = useState({})

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  return (
    <div className="vc-admin">
      <div className="vc-admin-head">
        <div>
          <span className="eyebrow">Admin tools</span>
          <h2>Maya verification queue</h2>
          <p>
            Confirm the Maya reference, then generate the session's private room ID.
            The call is a direct peer-to-peer WebRTC connection for exactly 2 people.
          </p>
        </div>
        <span className="vc-admin-count">{requests.length}</span>
      </div>

      {loading ? (
        <div className="vc-empty">
          <Loader2 size={24} className="cb-spin" />
          <p>Loading payment queue…</p>
        </div>
      ) : requests.length === 0 ? (
        <div className="vc-empty vc-empty--compact">
          <CheckCircle2 size={22} />
          <div>
            <strong>No Maya payments waiting.</strong>
            <p>New fan reservations will appear here for 15 minutes.</p>
          </div>
        </div>
      ) : (
        <div className="vc-admin-list">
          {requests.map((slot) => {
            const artist = people[slot.artistId]
            const fan = slot.fanId ? people[slot.fanId] : null
            const hold = slot.holdExpiresAt ? new Date(slot.holdExpiresAt).getTime() : 0
            const holdLeft = hold - now
            const busy = busyId === slot.id

            return (
              <article key={slot.id} className="vc-admin-card">
                <div className="vc-admin-card__top">
                  <div>
                    <span className="vc-pill vc-pill--warn">Payment verifying</span>
                    <h3>{slot.sessionTitle}</h3>
                    <p>{formatSlotWindow(slot)} · {slot.durationMinutes} mins</p>
                  </div>
                  <div className="vc-admin-amount">
                    <span>Fan paid</span>
                    <strong>{peso(slot.grossPrice)}</strong>
                    <em>Artist net {peso(slot.artistNet)}</em>
                  </div>
                </div>

                <div className="vc-admin-people">
                  <PersonLine person={artist} fallback="Artist" />
                  <PersonLine person={fan} fallback="Fan" />
                </div>

                <div className="vc-admin-proof">
                  <div>
                    <span>Maya reference</span>
                    <strong>{slot.mayaReferenceNumber || '—'}</strong>
                  </div>
                  <div>
                    <span>Sender name</span>
                    <strong>{slot.fanMayaSenderName || '—'}</strong>
                  </div>
                  <div>
                    <span>Hold expires</span>
                    <strong className={holdLeft < 0 ? 'vc-overdue' : ''}>
                      {holdLeft > 0 ? formatCountdown(holdLeft) : 'Expired'}
                    </strong>
                  </div>
                </div>

                <p className="vc-admin-note">
                  <ShieldCheck size={13} /> Verify the reference in your Maya app before
                  preparing the room. The fan and artist are notified automatically.
                </p>

                <div className="vc-admin-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy || holdLeft < 0}
                    onClick={() => onVerify?.(slot)}
                  >
                    {busy ? (
                      <>
                        <Loader2 size={15} className="cb-spin" /> Preparing room…
                      </>
                    ) : (
                      <>
                        <Video size={15} /> Verify Maya &amp; Prepare Room
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger-outline"
                    disabled={busy}
                    onClick={() => onReject?.(slot)}
                  >
                    <XCircle size={15} /> Reject
                  </button>
                </div>

                {holdLeft < 0 && (
                  <p className="vc-admin-warning">
                    <AlertTriangle size={13} /> The 15-minute hold expired, so this slot
                    was released. Ask the fan to reserve again if you did not already
                    receive the payment.
                  </p>
                )}
              </article>
            )
          })}
        </div>
      )}

      <div className="vc-admin-head vc-admin-head--payouts">
        <div>
          <span className="eyebrow">Maya payouts</span>
          <h2>Artist withdrawal requests</h2>
          <p>Send the exact amount via Maya, then mark it paid with your reference.</p>
        </div>
        <span className="vc-admin-count">{payoutRequests.length}</span>
      </div>

      {payoutRequests.length === 0 ? (
        <div className="vc-empty vc-empty--compact">
          <Wallet size={22} />
          <div>
            <strong>No pending payouts.</strong>
            <p>Completed sessions credit artist net pay automatically.</p>
          </div>
        </div>
      ) : (
        <div className="vc-admin-list">
          {payoutRequests.map((request) => {
            const person = people[request.artistId]
            const busy = payoutBusyId === request.id
            return (
              <article key={request.id} className="vc-admin-card">
                <div className="vc-admin-card__top">
                  <div>
                    <span className="vc-pill vc-pill--warn">Withdrawal pending</span>
                    <h3>{person?.name || 'Artist'}</h3>
                    <p>
                      Requested {formatManilaLongDate(request.createdAt)} · Maya{' '}
                      {request.mayaNumber || '—'}
                    </p>
                    <p>{request.mayaAccountName || ''}</p>
                  </div>
                  <div className="vc-admin-amount">
                    <span>Send</span>
                    <strong>{peso(request.amount)}</strong>
                    <em>Maya only</em>
                  </div>
                </div>

                <div className="vc-admin-payout-row">
                  <label className="field" style={{ marginBottom: 0 }}>
                    Maya reference (optional)
                    <input
                      value={payoutRefs[request.id] || ''}
                      onChange={(e) =>
                        setPayoutRefs((old) => ({ ...old, [request.id]: e.target.value }))
                      }
                      placeholder="Reference from your Maya transfer"
                    />
                  </label>
                  <div className="vc-admin-actions">
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={busy}
                      onClick={() =>
                        onProcessPayout?.(request, 'paid', payoutRefs[request.id] || '')
                      }
                    >
                      {busy ? (
                        <Loader2 size={15} className="cb-spin" />
                      ) : (
                        <Smartphone size={15} />
                      )}
                      Mark paid
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger-outline"
                      disabled={busy}
                      onClick={() => onProcessPayout?.(request, 'rejected', '')}
                    >
                      Reject
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <div className="vc-info-card">
        <Radio size={18} />
        <div>
          <strong>How the peer-to-peer room works</strong>
          <p>
            The room is a private UUID. Audio and video travel directly between
            the two participants over WebRTC using free STUN servers — there is
            no third-party room service and no server-side recording. The Join
            button stays locked outside the session window.
          </p>
        </div>
      </div>
    </div>
  )
}
