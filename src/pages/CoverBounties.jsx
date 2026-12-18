import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  Check,
  Clock3,
  Coins,
  ExternalLink,
  Loader2,
  Music2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wallet,
  X
} from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { supabase } from '../lib/supabaseClient'
import CoverBountyFeed from '../components/bounties/CoverBountyFeed'
import CreateBountyModal from '../components/bounties/CreateBountyModal'
import SubmitCoverModal from '../components/bounties/SubmitCoverModal'
import ManageBountiesPanel from '../components/bounties/ManageBountiesPanel'
import {
  AUTO_APPROVE_HOURS,
  DEFAULT_PAYOUT_METHOD,
  MIN_COVER_WITHDRAWAL,
  PAYOUT_METHODS,
  bountyFromRow,
  earningFromRow,
  formatDate,
  payoutRequestFromRow,
  peso,
  submissionFromRow,
  timeUntil
} from '../lib/bounties'

function dedupeById(rows) {
  return [...new Map(rows.map((row) => [row.id, row])).values()]
}

function isSetupError(message) {
  return /does not exist|schema cache|could not find the table|function .* not exist/i.test(message || '')
}

export default function CoverBounties() {
  const navigate = useNavigate()
  const { profile } = useApp()

  const [tab, setTab] = useState('explore')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [setupError, setSetupError] = useState('')
  const [loadError, setLoadError] = useState('')

  const [feed, setFeed] = useState([])
  const [myBounties, setMyBounties] = useState([])
  const [mySubmissions, setMySubmissions] = useState([])
  const [sponsorSubmissions, setSponsorSubmissions] = useState([])
  const [relatedBounties, setRelatedBounties] = useState([])
  const [credits, setCredits] = useState([])
  const [requests, setRequests] = useState([])
  const [creators, setCreators] = useState({})
  const [adminVerifying, setAdminVerifying] = useState([])
  const [adminPayouts, setAdminPayouts] = useState([])

  const [createOpen, setCreateOpen] = useState(false)
  const [submitBounty, setSubmitBounty] = useState(null)
  const [toast, setToast] = useState(null)
  const toastTimer = useRef(null)
  const realtimeTimer = useRef(null)

  const [payoutOpen, setPayoutOpen] = useState(false)
  const [payoutBusy, setPayoutBusy] = useState(false)
  const [payoutError, setPayoutError] = useState('')
  const [payoutForm, setPayoutForm] = useState({
    amount: '',
    method: DEFAULT_PAYOUT_METHOD,
    accountName: '',
    accountNumber: ''
  })

  const isAdmin = profile?.role === 'admin'
  const userId = profile?.id || null

  const showToast = useCallback((message, tone = 'success') => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    setToast({ message, tone })
    toastTimer.current = setTimeout(() => setToast(null), 4200)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current)
      if (realtimeTimer.current) clearTimeout(realtimeTimer.current)
    }
  }, [])

  const loadAll = useCallback(async ({ silent = false } = {}) => {
    if (!userId) return
    if (silent) setRefreshing(true)
    else setLoading(true)

    try {
      const [feedRes, mineRes, mySubsRes, creditRes, requestRes] = await Promise.all([
        supabase
          .from('cover_bounties')
          .select('*')
          .eq('escrow_status', 'funded')
          .order('created_at', { ascending: false })
          .limit(60),
        supabase
          .from('cover_bounties')
          .select('*')
          .eq('sponsor_id', userId)
          .order('created_at', { ascending: false })
          .limit(60),
        supabase
          .from('bounty_submissions')
          .select('*')
          .eq('creator_id', userId)
          .order('created_at', { ascending: false })
          .limit(60),
        supabase
          .from('creator_payouts')
          .select('*')
          .eq('creator_id', userId)
          .order('created_at', { ascending: false })
          .limit(100),
        supabase
          .from('cover_payout_requests')
          .select('*')
          .eq('creator_id', userId)
          .order('created_at', { ascending: false })
          .limit(30)
      ])

      const firstError =
        feedRes.error || mineRes.error || mySubsRes.error || creditRes.error || requestRes.error
      const setupMessage = firstError && isSetupError(firstError.message)
      setSetupError(setupMessage ? firstError.message : '')
      setLoadError(firstError && !setupMessage ? firstError.message : '')

      const feedRows = (feedRes.data || []).map(bountyFromRow).filter(Boolean)
      const mineRows = (mineRes.data || []).map(bountyFromRow).filter(Boolean)
      const mySubs = (mySubsRes.data || []).map(submissionFromRow).filter(Boolean)
      const creditRows = (creditRes.data || []).map(earningFromRow).filter(Boolean)
      const requestRows = (requestRes.data || []).map(payoutRequestFromRow).filter(Boolean)

      const myIds = mineRows.map((b) => b.id)
      let sponsorSubs = []
      if (myIds.length) {
        const { data } = await supabase
          .from('bounty_submissions')
          .select('*')
          .in('bounty_id', myIds)
          .order('created_at', { ascending: false })
          .limit(200)
        sponsorSubs = (data || []).map(submissionFromRow).filter(Boolean)
      }

      const allSubs = dedupeById([...mySubs, ...sponsorSubs])
      const creatorIds = [...new Set(allSubs.map((s) => s.creatorId).filter(Boolean))]
      let creatorMap = {}
      if (creatorIds.length) {
        const { data } = await supabase
          .from('profiles')
          .select('id,name,avatar_url,swatch')
          .in('id', creatorIds)
        creatorMap = Object.fromEntries(
          (data || []).map((p) => [
            p.id,
            { name: p.name || 'Cover artist', avatarUrl: p.avatar_url || '', swatch: p.swatch || '' }
          ])
        )
      }

      // Bounties referenced by earnings/submissions but not already loaded
      // (for song titles in the Earnings tab).
      const knownIds = new Set([...feedRows, ...mineRows].map((b) => b.id))
      const relatedIds = [
        ...new Set(
          [...creditRows.map((c) => c.bountyId), ...allSubs.map((s) => s.bountyId)].filter(
            (id) => id && !knownIds.has(id)
          )
        )
      ]
      let relatedRows = []
      if (relatedIds.length) {
        const { data } = await supabase
          .from('cover_bounties')
          .select('*')
          .in('id', relatedIds)
        relatedRows = (data || []).map(bountyFromRow).filter(Boolean)
      }

      let verifyingRows = []
      let adminPayoutRows = []
      if (isAdmin) {
        const [verifyRes, adminPayoutRes] = await Promise.all([
          supabase
            .from('cover_bounties')
            .select('*')
            .eq('escrow_status', 'verifying')
            .order('created_at', { ascending: false })
            .limit(50),
          supabase
            .from('cover_payout_requests')
            .select('*')
            .eq('status', 'pending')
            .order('created_at', { ascending: true })
            .limit(50)
        ])
        verifyingRows = (verifyRes.data || []).map(bountyFromRow).filter(Boolean)
        adminPayoutRows = (adminPayoutRes.data || []).map(payoutRequestFromRow).filter(Boolean)
      }

      setFeed(feedRows)
      setMyBounties(mineRows)
      setMySubmissions(mySubs)
      setSponsorSubmissions(sponsorSubs)
      setRelatedBounties(relatedRows)
      setCredits(creditRows)
      setRequests(requestRows)
      setCreators(creatorMap)
      setAdminVerifying(verifyingRows)
      setAdminPayouts(adminPayoutRows)
    } catch (err) {
      setLoadError(err?.message || 'Could not load cover bounties.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [userId, isAdmin])

  // Initial load + auto-approval sweep, so 48h approvals happen even
  // when the sponsor never opens their dashboard.
  useEffect(() => {
    if (!userId) return
    let cancelled = false
    ;(async () => {
      setLoading(true)
      try {
        await supabase.rpc('process_due_bounty_submissions')
      } catch (err) {
        // The sweep is best-effort; loadAll below surfaces setup errors.
      }
      if (!cancelled) await loadAll()
    })()
    return () => {
      cancelled = true
    }
  }, [userId, loadAll])

  // Live updates: slots, submissions, and earnings.
  useEffect(() => {
    if (!userId) return
    const schedule = () => {
      if (realtimeTimer.current) clearTimeout(realtimeTimer.current)
      realtimeTimer.current = setTimeout(() => loadAll({ silent: true }), 500)
    }
    const channel = supabase
      .channel(`cover_bounties_live_${userId}_${Date.now()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cover_bounties' }, schedule)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bounty_submissions' }, schedule)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'creator_payouts' }, schedule)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cover_payout_requests' }, schedule)
      .subscribe()
    return () => {
      if (realtimeTimer.current) clearTimeout(realtimeTimer.current)
      supabase.removeChannel(channel)
    }
  }, [userId, loadAll])

  const bountyById = useMemo(() => {
    const all = [...feed, ...myBounties, ...relatedBounties]
    return Object.fromEntries(dedupeById(all).map((b) => [b.id, b]))
  }, [feed, myBounties, relatedBounties])

  const totalEarned = useMemo(
    () => credits.reduce((sum, c) => sum + c.amount, 0),
    [credits]
  )
  const reserved = useMemo(
    () =>
      requests
        .filter((r) => r.status === 'pending' || r.status === 'paid')
        .reduce((sum, r) => sum + r.amount, 0),
    [requests]
  )
  const available = Math.max(0, Math.round((totalEarned - reserved) * 100) / 100)
  const paidOut = useMemo(
    () => requests.filter((r) => r.status === 'paid').reduce((sum, r) => sum + r.amount, 0),
    [requests]
  )

  const fundedPool = useMemo(
    () =>
      feed.reduce(
        (sum, b) => sum + b.payoutPerCover * Math.max(0, b.maxSlots - b.filledSlots),
        0
      ),
    [feed]
  )

  async function handleReview(submission, decision) {
    const { error } = await supabase.rpc('review_bounty_submission', {
      p_submission_id: submission.id,
      p_decision: decision
    })
    if (error) {
      showToast(error.message, 'error')
      return
    }
    showToast(
      decision === 'approved'
        ? `Approved — ${peso(submission.payoutAmount)} net credited to the creator.`
        : 'Cover rejected. The slot is open again.'
    )
    await loadAll({ silent: true })
  }

  async function handleVerify(bounty, approve) {
    const { error } = await supabase.rpc('verify_bounty_escrow', {
      p_bounty_id: bounty.id,
      p_approve: approve
    })
    if (error) {
      showToast(error.message, 'error')
      return
    }
    showToast(approve ? 'Escrow verified — bounty is now live.' : 'Payment reference rejected.')
    await loadAll({ silent: true })
  }

  async function handleSubmitPayment(bounty, method, reference) {
    const { error } = await supabase.rpc('submit_cover_bounty_payment', {
      p_bounty_id: bounty.id,
      p_payment_method: method,
      p_payment_reference: reference
    })
    if (error) {
      showToast(error.message, 'error')
      return
    }
    showToast('Payment reference submitted. An admin will verify it shortly.')
    await loadAll({ silent: true })
  }

  async function handleProcessPayout(request, action, reference) {
    const { error } = await supabase.rpc('process_cover_payout_request', {
      p_request_id: request.id,
      p_action: action,
      p_reference_no: reference || null,
      p_note: null
    })
    if (error) {
      showToast(error.message, 'error')
      return
    }
    showToast(action === 'paid' ? 'Payout marked as sent.' : 'Payout request rejected.')
    await loadAll({ silent: true })
  }

  async function handleCancel(bounty) {
    const { error } = await supabase.rpc('cancel_cover_bounty', { p_bounty_id: bounty.id })
    if (error) {
      showToast(error.message, 'error')
      return
    }
    showToast('Bounty cancelled.')
    await loadAll({ silent: true })
  }

  function openPayout() {
    setPayoutError('')
    setPayoutForm({
      amount: available > 0 ? available.toFixed(2) : '',
      method: DEFAULT_PAYOUT_METHOD,
      accountName: profile?.name || '',
      accountNumber: profile?.gcashNumber || ''
    })
    setPayoutOpen(true)
  }

  async function submitPayout(event) {
    event.preventDefault()
    if (payoutBusy) return
    setPayoutError('')
    const amount = Number(payoutForm.amount)
    if (!Number.isFinite(amount) || amount < MIN_COVER_WITHDRAWAL) {
      setPayoutError(`The minimum payout is ${peso(MIN_COVER_WITHDRAWAL)}.`)
      return
    }
    if (amount > available + 0.001) {
      setPayoutError(`You only have ${peso(available)} available.`)
      return
    }
    setPayoutBusy(true)
    const { error } = await supabase.rpc('request_cover_payout', {
      p_amount_php: amount,
      p_payout_method: payoutForm.method,
      p_account_name: payoutForm.accountName.trim(),
      p_account_number: payoutForm.accountNumber.trim()
    })
    setPayoutBusy(false)
    if (error) {
      setPayoutError(error.message)
      return
    }
    setPayoutOpen(false)
    showToast('Payout request submitted. Payments are processed in 3 business days.')
    await loadAll({ silent: true })
  }

  const setupBanner = setupError ? (
    <div className="cb-setup-banner">
      <ShieldCheck size={18} />
      <div>
        <strong>This Cover needs its database setup.</strong>
        <p>
          Run <code>supabase/migrations/cover_bounties.sql</code> in the Supabase SQL
          Editor, then reload. <span>{setupError}</span>
        </p>
      </div>
    </div>
  ) : null

  const loadBanner = loadError ? (
    <div className="cb-setup-banner cb-setup-banner--soft">
      <RefreshCw size={18} />
      <div>
        <strong>Could not load cover bounties.</strong>
        <p>
          {loadError}{' '}
          <button
            type="button"
            className="cb-inline-retry"
            onClick={() => loadAll({ silent: true })}
          >
            Retry
          </button>
        </p>
      </div>
    </div>
  ) : null

  return (
    <div className="app-screen cb-page">
      <div className="cb-page-head">
        <button type="button" className="btn btn-ghost" onClick={() => navigate(-1)} aria-label="Back" style={{ padding: 6 }}>
          <ArrowLeft size={22} />
        </button>
        <div className="cb-page-head__title">
          <span className="eyebrow">Sponsored cover bounties</span>
          <h1>This Cover</h1>
        </div>
        <button
          type="button"
          className="btn btn-primary cb-create-btn"
          onClick={() => setCreateOpen(true)}
        >
          <Plus size={16} /> Create
        </button>
      </div>

      <p className="cb-page-lead">
        Original singers fund a bounty pool. Cover artists record, post, and take
        home 90% of each approved bounty (10% Missing Sound fee). Escrow-protected
        with {AUTO_APPROVE_HOURS}h auto-approval.
      </p>

      {setupBanner}
      {loadBanner}

      <div className="cb-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'explore'}
          className={`cb-tab${tab === 'explore' ? ' is-active' : ''}`}
          onClick={() => setTab('explore')}
        >
          <Sparkles size={15} /> Explore
          {feed.length > 0 && <span className="cb-tab__count">{feed.length}</span>}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'campaigns'}
          className={`cb-tab${tab === 'campaigns' ? ' is-active' : ''}`}
          onClick={() => setTab('campaigns')}
        >
          <Music2 size={15} /> My Campaigns
          {myBounties.length > 0 && <span className="cb-tab__count">{myBounties.length}</span>}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'earnings'}
          className={`cb-tab${tab === 'earnings' ? ' is-active' : ''}`}
          onClick={() => setTab('earnings')}
        >
          <Wallet size={15} /> Earnings
          {available > 0 && <span className="cb-tab__count">{peso(available)}</span>}
        </button>
      </div>

      {tab === 'explore' && (
        <>
          <div className="cb-stats">
            <div>
              <span>Open bounty pool</span>
              <strong>{peso(fundedPool)}</strong>
            </div>
            <div>
              <span>Funded campaigns</span>
              <strong>{feed.length}</strong>
            </div>
            <button
              type="button"
              className="btn btn-outline cb-refresh"
              onClick={() => loadAll({ silent: true })}
              disabled={refreshing}
              aria-label="Refresh bounties"
            >
              {refreshing ? <Loader2 size={15} className="cb-spin" /> : <RefreshCw size={15} />}
            </button>
          </div>

          <CoverBountyFeed
            bounties={feed}
            loading={loading}
            profileId={userId}
            onCreate={() => setCreateOpen(true)}
            onCover={setSubmitBounty}
            onRefresh={() => loadAll({ silent: true })}
          />
        </>
      )}

      {tab === 'campaigns' && (
        <>
          <div className="cb-section-head">
            <div>
              <h2>My Campaigns</h2>
              <p>Track escrow, listen to incoming covers, and release payouts.</p>
            </div>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => loadAll({ silent: true })}
              disabled={refreshing}
              aria-label="Refresh campaigns"
            >
              {refreshing ? <Loader2 size={15} className="cb-spin" /> : <RefreshCw size={15} />}
            </button>
          </div>

          <ManageBountiesPanel
            bounties={myBounties}
            submissions={sponsorSubmissions}
            creators={creators}
            isAdmin={isAdmin}
            verifyingBounties={adminVerifying}
            payoutRequests={adminPayouts}
            onReview={handleReview}
            onVerify={handleVerify}
            onSubmitPayment={handleSubmitPayment}
            onProcessPayout={handleProcessPayout}
            onCancel={handleCancel}
          />
        </>
      )}

      {tab === 'earnings' && (
        <>
          <div className="cb-balance">
            <div className="cb-balance__main">
              <span className="eyebrow">Available cover earnings</span>
              <strong>{peso(available)}</strong>
              <p>
                Minimum withdrawal {peso(MIN_COVER_WITHDRAWAL)} via Maya.
                Net of the 10% Missing Sound fee, paid out within 3 business days.
              </p>
            </div>
            <div className="cb-balance__side">
              <div>
                <span>Total earned</span>
                <strong>{peso(totalEarned)}</strong>
              </div>
              <div>
                <span>Paid out</span>
                <strong>{peso(paidOut)}</strong>
              </div>
              <div>
                <span>Pending payout</span>
                <strong>{peso(Math.max(0, reserved - paidOut))}</strong>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-primary cb-block"
              disabled={available < MIN_COVER_WITHDRAWAL}
              onClick={openPayout}
            >
              <Wallet size={16} />
              {available < MIN_COVER_WITHDRAWAL
                ? `Withdraw unlocks at ${peso(MIN_COVER_WITHDRAWAL)}`
                : 'Request payout'}
            </button>
          </div>

          <section className="cb-earnings-block">
            <h3 className="cb-section-title">
              <Coins size={16} /> Approved covers
            </h3>
            {credits.length === 0 ? (
              <p className="field-hint">
                No earnings yet. Submit a cover from the Explore tab to start earning.
              </p>
            ) : (
              credits.map((credit) => {
                const bounty = bountyById[credit.bountyId]
                return (
                  <div key={credit.id} className="cb-ledger-row">
                    <div>
                      <strong>{bounty?.songTitle || 'Cover payout'}</strong>
                      <span>{formatDate(credit.createdAt)} · Approved cover</span>
                    </div>
                    <strong className="cb-ledger-row__amount">+{peso(credit.amount)}</strong>
                  </div>
                )
              })
            )}
          </section>

          <section className="cb-earnings-block">
            <h3 className="cb-section-title">
              <Music2 size={16} /> My submissions
            </h3>
            {mySubmissions.length === 0 ? (
              <p className="field-hint">Your submitted covers and their status appear here.</p>
            ) : (
              mySubmissions.map((submission) => {
                const bounty = bountyById[submission.bountyId]
                return (
                  <div key={submission.id} className="cb-ledger-row cb-ledger-row--submission">
                    <div>
                      <strong>{bounty?.songTitle || 'Cover submission'}</strong>
                      <span>
                        {formatDate(submission.createdAt)} · {peso(submission.payoutAmount)}{' '}
                        net
                        {submission.status === 'pending' && submission.autoApproveAt
                          ? ` · auto in ${timeUntil(submission.autoApproveAt)}`
                          : ''}
                      </span>
                    </div>
                    <div className="cb-ledger-row__right">
                      <span className={`cb-pill cb-pill--${submission.status}`}>
                        {submission.status}
                      </span>
                      {submission.socialPostUrl && (
                        <a
                          className="cb-mini-link"
                          href={submission.socialPostUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Open submitted post"
                        >
                          <ExternalLink size={14} />
                        </a>
                      )}
                    </div>
                  </div>
                )
              })
            )}
          </section>

          <section className="cb-earnings-block">
            <h3 className="cb-section-title">
              <Clock3 size={16} /> Payout requests
            </h3>
            {requests.length === 0 ? (
              <p className="field-hint">No payout requests yet.</p>
            ) : (
              requests.map((request) => (
                <div key={request.id} className="cb-ledger-row">
                  <div>
                    <strong>{peso(request.amount)} via {request.method}</strong>
                    <span>
                      {request.accountName} · {formatDate(request.createdAt)}
                      {request.referenceNo ? ` · ref ${request.referenceNo}` : ''}
                    </span>
                  </div>
                  <span className={`cb-pill cb-pill--${request.status}`}>{request.status}</span>
                </div>
              ))
            )}
          </section>
        </>
      )}

      {toast && (
        <div className={`cb-toast cb-toast--${toast.tone}`}>
          {toast.tone === 'error' ? <X size={16} /> : <Check size={16} />}
          <span>{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Dismiss">
            <X size={14} />
          </button>
        </div>
      )}

      <CreateBountyModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        userId={userId}
        onCreated={() => {
          showToast('Bounty saved. Payment is pending admin verification.')
          setTab('campaigns')
          loadAll({ silent: true })
        }}
      />

      <SubmitCoverModal
        open={!!submitBounty}
        onClose={() => setSubmitBounty(null)}
        bounty={submitBounty}
        userId={userId}
        onSubmitted={() => {
          showToast('Cover submitted! Your slot is claimed.')
          loadAll({ silent: true })
        }}
      />

      {payoutOpen && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget && !payoutBusy) setPayoutOpen(false)
          }}
        >
          <div className="modal-panel cb-modal" role="dialog" aria-modal="true">
            <div className="modal-panel__head">
              <div>
                <span className="eyebrow">Cover earnings</span>
                <h3>Request payout</h3>
              </div>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => !payoutBusy && setPayoutOpen(false)}
                aria-label="Close"
                style={{ padding: 6 }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={submitPayout} className="cb-form">
              <div className="cb-cost">
                <div className="cb-cost__row">
                  <span>Available balance</span>
                  <strong>{peso(available)}</strong>
                </div>
                <div className="cb-cost__row cb-cost__total">
                  <span>Minimum payout</span>
                  <strong>{peso(MIN_COVER_WITHDRAWAL)}</strong>
                </div>
              </div>

              <label className="field">
                Amount to withdraw (₱)
                <input
                  type="number"
                  min={MIN_COVER_WITHDRAWAL}
                  max={available}
                  step="0.01"
                  value={payoutForm.amount}
                  onChange={(e) =>
                    setPayoutForm((old) => ({ ...old, amount: e.target.value }))
                  }
                  required
                />
              </label>

              <div className="cb-payout-method">
                <span className="eyebrow">Payout method</span>
                <strong>{PAYOUT_METHODS.join(' · ')}</strong>
                <em>Creator payouts are sent via Maya only for now.</em>
              </div>

              <label className="field">
                Account name
                <input
                  value={payoutForm.accountName}
                  onChange={(e) =>
                    setPayoutForm((old) => ({ ...old, accountName: e.target.value }))
                  }
                  required
                  placeholder="Full name on the account"
                />
              </label>

              <label className="field">
                {payoutForm.method} mobile number
                <input
                  value={payoutForm.accountNumber}
                  onChange={(e) =>
                    setPayoutForm((old) => ({ ...old, accountNumber: e.target.value }))
                  }
                  required
                  placeholder="09XX XXX XXXX"
                />
              </label>

              <div className="cb-notice">
                <Clock3 size={15} />
                <span>
                  Requests are reviewed by the Missing Sound team and paid within
                  3 business days. Double-check your number before submitting.
                </span>
              </div>

              {payoutError && <p className="form-error">{payoutError}</p>}

              <div className="cb-modal__actions">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setPayoutOpen(false)}
                  disabled={payoutBusy}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={payoutBusy}>
                  {payoutBusy
                    ? <><Loader2 size={15} className="cb-spin" /> Submitting…</>
                    : <><Wallet size={15} /> Request payout</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
