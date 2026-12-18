import { useState } from 'react'
import {
  BadgeCheck,
  CalendarClock,
  Check,
  Clock3,
  ExternalLink,
  Loader2,
  Music2,
  ShieldCheck,
  Wallet,
  X
} from 'lucide-react'
import {
  ESCROW_LABELS,
  PAYMENT_ACCOUNTS,
  escrowTone,
  formatDate,
  isAudioUrl,
  isVideoUrl,
  netPayout,
  peso,
  timeUntil
} from '../../lib/bounties'

function StatusPill({ status }) {
  return <span className={`cb-pill cb-pill--${status}`}>{status}</span>
}

function MediaProof({ url }) {
  if (!url) return null
  if (isAudioUrl(url)) {
    return <audio controls preload="none" src={url} className="cb-proof-audio" />
  }
  if (isVideoUrl(url)) {
    return <video controls preload="metadata" src={url} className="cb-proof-video" />
  }
  return (
    <a className="cb-tool" href={url} target="_blank" rel="noopener noreferrer">
      <ExternalLink size={15} /> Open cover
    </a>
  )
}

function SubmissionRow({ submission, creator, busy, onReview }) {
  const pending = submission.status === 'pending'
  return (
    <div className="cb-submission">
      <div className="cb-submission__head">
        <div className="cb-submission__creator">
          {creator?.avatarUrl ? (
            <img src={creator.avatarUrl} alt="" />
          ) : (
            <span
              className="cb-avatar"
              style={{ background: creator?.swatch || 'var(--amber)' }}
            >
              {(creator?.name || '?')[0]}
            </span>
          )}
          <div>
            <strong>{creator?.name || 'Cover artist'}</strong>
            <span>
              {formatDate(submission.createdAt)} · {peso(submission.grossPayout)} bounty
              {' · '}{peso(submission.netPayout)} net
            </span>
          </div>
        </div>
        <StatusPill status={submission.status} />
      </div>

      <MediaProof url={submission.coverMediaUrl} />

      <div className="cb-submission__links">
        {submission.socialPostUrl && (
          <a
            className="cb-tool"
            href={submission.socialPostUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink size={15} /> Social post
          </a>
        )}
        {pending && (
          <span className="cb-deadline">
            <Clock3 size={13} /> Auto-approves in {timeUntil(submission.autoApproveAt)}
          </span>
        )}
      </div>

      {submission.notes && <p className="cb-submission__notes">{submission.notes}</p>}

      {pending && (
        <div className="cb-submission__actions">
          <button
            type="button"
            className="btn btn-outline"
            disabled={busy}
            onClick={() => onReview?.(submission, 'rejected')}
          >
            <X size={15} /> Reject
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => onReview?.(submission, 'approved')}
          >
            {busy ? <Loader2 size={15} className="cb-spin" /> : <Check size={15} />}
            Approve & release {peso(submission.netPayout)} net
          </button>
        </div>
      )}
    </div>
  )
}

export default function ManageBountiesPanel({
  bounties = [],
  submissions = [],
  creators = {},
  isAdmin = false,
  verifyingBounties = [],
  payoutRequests = [],
  onReview,
  onVerify,
  onSubmitPayment,
  onProcessPayout,
  onCancel
}) {
  const [busyKey, setBusyKey] = useState('')
  const [references, setReferences] = useState({})
  const [payoutRefs, setPayoutRefs] = useState({})

  async function run(key, task) {
    if (busyKey) return
    setBusyKey(key)
    try {
      await task()
    } finally {
      setBusyKey('')
    }
  }

  return (
    <div className="cb-manage">
      {isAdmin && (
        <section className="cb-admin">
          <div className="cb-admin__head">
            <div>
              <span className="eyebrow">Admin tools</span>
              <h3>Escrow & payout review</h3>
            </div>
            <span className="cb-pill cb-pill--funded">{verifyingBounties.length + payoutRequests.length} pending</span>
          </div>

          <h4 className="cb-section-title">
            <ShieldCheck size={15} /> Verify escrow payments
          </h4>
          {verifyingBounties.length === 0 ? (
            <p className="field-hint">No payment references waiting for verification.</p>
          ) : (
            verifyingBounties.map((bounty) => (
              <div key={bounty.id} className="cb-admin__row">
                <div>
                  <strong>“{bounty.songTitle}”</strong>
                  <span>
                    {bounty.paymentMethod || 'Payment'} · ref {bounty.paymentReference || '—'} ·{' '}
                    {peso(bounty.totalEscrow)}
                  </span>
                </div>
                <div className="cb-admin__actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!!busyKey}
                    onClick={() => run(`verify-${bounty.id}`, () => onVerify?.(bounty, true))}
                  >
                    {busyKey === `verify-${bounty.id}` ? <Loader2 size={15} className="cb-spin" /> : <BadgeCheck size={15} />}
                    Mark funded
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    disabled={!!busyKey}
                    onClick={() => run(`reject-${bounty.id}`, () => onVerify?.(bounty, false))}
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))
          )}

          <h4 className="cb-section-title" style={{ marginTop: 18 }}>
            <Wallet size={15} /> Payout requests
          </h4>
          {payoutRequests.length === 0 ? (
            <p className="field-hint">No pending cover payout requests.</p>
          ) : (
            payoutRequests.map((request) => (
              <div key={request.id} className="cb-admin__row cb-admin__row--stack">
                <div>
                  <strong>{peso(request.amount)} via {request.method}</strong>
                  <span>
                    {request.accountName} · {request.accountNumber} · {formatDate(request.createdAt)}
                  </span>
                </div>
                <div className="cb-admin__actions">
                  <input
                    className="cb-ref-input"
                    value={payoutRefs[request.id] || ''}
                    onChange={(e) =>
                      setPayoutRefs((old) => ({ ...old, [request.id]: e.target.value }))
                    }
                    placeholder="Maya reference"
                  />
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!!busyKey}
                    onClick={() =>
                      run(`payout-${request.id}`, () =>
                        onProcessPayout?.(request, 'paid', payoutRefs[request.id] || '')
                      )
                    }
                  >
                    {busyKey === `payout-${request.id}` ? <Loader2 size={15} className="cb-spin" /> : <Check size={15} />}
                    Mark paid
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    disabled={!!busyKey}
                    onClick={() => run(`payout-reject-${request.id}`, () => onProcessPayout?.(request, 'rejected', ''))}
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {bounties.length === 0 ? (
        <div className="cb-empty">
          <Music2 size={40} style={{ opacity: 0.25 }} />
          <h3>No campaigns yet</h3>
          <p>Create a bounty to invite cover artists and promote your original song.</p>
        </div>
      ) : (
        bounties.map((bounty) => {
          const rows = submissions.filter((s) => s.bountyId === bounty.id)
          const pendingCount = rows.filter((s) => s.status === 'pending').length
          const needsPayment = bounty.escrowStatus === 'unpaid' || bounty.escrowStatus === 'verifying'
          const method = 'Maya'
          const account = PAYMENT_ACCOUNTS[method]
          const split = netPayout(bounty.payoutPerCover)

          return (
            <section key={bounty.id} className="cb-manage-card">
              <div className="cb-manage-card__head">
                <div className="cb-manage-card__identity">
                  {bounty.coverArtUrl ? (
                    <img src={bounty.coverArtUrl} alt="" />
                  ) : (
                    <span className="cb-manage-card__art"><Music2 size={22} /></span>
                  )}
                  <div>
                    <h3>{bounty.songTitle}</h3>
                    <p>
                      {peso(bounty.payoutPerCover)} bounty · {peso(split.net)} net per
                      cover · {bounty.filledSlots}/{bounty.maxSlots} slots
                    </p>
                  </div>
                </div>
                <span className={`cb-status cb-status--${escrowTone(bounty.escrowStatus)}`}>
                  {bounty.escrowStatus === 'funded' && bounty.filledSlots >= bounty.maxSlots
                    ? 'Funded · full'
                    : ESCROW_LABELS[bounty.escrowStatus] || bounty.escrowStatus}
                </span>
              </div>

              {needsPayment && (
                <div className="cb-escrow">
                  <div className="cb-escrow__amount">
                    <span>Total escrow due</span>
                    <strong>{peso(bounty.totalEscrow)}</strong>
                    <em>
                      10% Missing Sound fee ({peso(bounty.platformFee)}) is deducted
                      from creator payouts — not added to your total.
                    </em>
                  </div>

                  <div className="cb-pay-account cb-pay-account--compact">
                    <span className="eyebrow">{method} details</span>
                    <div className="cb-pay-account__row">
                      <div>
                        <div className="cb-pay-account__name">{account?.name}</div>
                        <div className="cb-pay-account__number">{account?.number}</div>
                      </div>
                    </div>
                    <p className="field-hint">{account?.hint}</p>
                  </div>

                  {bounty.escrowStatus === 'verifying' ? (
                    <div className="cb-notice">
                      <Clock3 size={15} />
                      <span>
                        Reference <strong>{bounty.paymentReference || '—'}</strong> is being verified.
                        {isAdmin ? ' Use the admin tools above to mark it funded.' : ' We’ll notify you when it clears.'}
                      </span>
                    </div>
                  ) : (
                    <form
                      className="cb-pay-form"
                      onSubmit={(e) => {
                        e.preventDefault()
                        const ref = references[bounty.id] || ''
                        if (!ref.trim()) return
                        run(`pay-${bounty.id}`, () =>
                          onSubmitPayment?.(bounty, method, ref.trim())
                        )
                      }}
                    >
                      <label className="field">
                        Maya payment reference number
                        <input
                          value={references[bounty.id] || ''}
                          onChange={(e) =>
                            setReferences((old) => ({ ...old, [bounty.id]: e.target.value }))
                          }
                          placeholder="Paste your Maya reference"
                          required
                        />
                      </label>
                      <button type="submit" className="btn btn-primary" disabled={!!busyKey}>
                        {busyKey === `pay-${bounty.id}` ? <Loader2 size={15} className="cb-spin" /> : <ShieldCheck size={15} />}
                        Mark payment sent
                      </button>
                    </form>
                  )}

                  <button
                    type="button"
                    className="btn btn-danger-outline cb-cancel-bounty"
                    disabled={!!busyKey}
                    onClick={() => {
                      if (window.confirm('Cancel this unpaid bounty? This removes the campaign.')) {
                        run(`cancel-${bounty.id}`, () => onCancel?.(bounty))
                      }
                    }}
                  >
                    Cancel bounty
                  </button>
                </div>
              )}

              <div className="cb-submissions">
                <h4 className="cb-section-title">
                  <CalendarClock size={15} /> Incoming covers
                  {pendingCount > 0 && <span className="cb-pill cb-pill--pending">{pendingCount} pending</span>}
                </h4>

                {rows.length === 0 ? (
                  <p className="field-hint">
                    {bounty.escrowStatus === 'funded'
                      ? 'No covers yet. Share your bounty link to invite artists.'
                      : 'Covers appear after escrow is funded.'}
                  </p>
                ) : (
                  rows
                    .slice()
                    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
                    .map((submission) => (
                      <SubmissionRow
                        key={submission.id}
                        submission={submission}
                        creator={creators[submission.creatorId]}
                        busy={busyKey === `review-${submission.id}`}
                        onReview={(sub, decision) =>
                          run(`review-${sub.id}`, () => onReview?.(sub, decision))
                        }
                      />
                    ))
                )}
              </div>
            </section>
          )
        })
      )}
    </div>
  )
}
