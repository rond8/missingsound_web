import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Video,
  Wallet
} from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { supabase } from '../lib/supabaseClient'
import ArtistCallMarketplace from '../components/videocalls/ArtistCallMarketplace'
import CreateCallSlotModal from '../components/videocalls/CreateCallSlotModal'
import BookSlotMayaModal from '../components/videocalls/BookSlotMayaModal'
import LiveOneOnOneRoom from '../components/videocalls/LiveOneOnOneRoom'
import AdminMayaVerificationPanel from '../components/videocalls/AdminMayaVerificationPanel'
import ArtistCallEarnings from '../components/videocalls/ArtistCallEarnings'
import {
  CALL_JOIN_GRACE_MS,
  callCountdown,
  earningFromRow,
  formatSlotWindow,
  initials,
  isSetupError,
  joinState,
  payoutProfileFromRow,
  payoutRequestFromRow,
  peso,
  profileMapFromRows,
  slotFromRow,
  slotEndMs,
  statusLabel,
  statusTone
} from '../lib/videoCalls'

function dedupeById(rows) {
  return [...new Map(rows.map((row) => [row.id, row])).values()]
}

export default function VideoCalls() {
  const navigate = useNavigate()
  const { profile } = useApp()
  const userId = profile?.id || null
  const isAdmin = profile?.role === 'admin'

  const [tab, setTab] = useState('explore')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [setupError, setSetupError] = useState('')
  const [loadError, setLoadError] = useState('')

  const [openSlots, setOpenSlots] = useState([])
  const [mySlots, setMySlots] = useState([])
  const [people, setPeople] = useState({})
  const [earnings, setEarnings] = useState([])
  const [payoutRequests, setPayoutRequests] = useState([])
  const [payoutProfile, setPayoutProfile] = useState(null)
  const [adminVerifying, setAdminVerifying] = useState([])
  const [adminPayouts, setAdminPayouts] = useState([])

  const [createOpen, setCreateOpen] = useState(false)
  const [bookingSlot, setBookingSlot] = useState(null)
  const [roomSlot, setRoomSlot] = useState(null)
  const [adminBusyId, setAdminBusyId] = useState('')
  const [payoutBusyId, setPayoutBusyId] = useState('')

  const [toast, setToast] = useState(null)
  const toastTimer = useRef(null)
  const realtimeTimer = useRef(null)
  const [now, setNow] = useState(() => Date.now())

  const showToast = useCallback((message, tone = 'success') => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    setToast({ message, tone })
    toastTimer.current = setTimeout(() => setToast(null), 4600)
  }, [])

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current)
      if (realtimeTimer.current) clearTimeout(realtimeTimer.current)
    }
  }, [])

  const loadAll = useCallback(
    async ({ silent = false } = {}) => {
      if (!userId) return
      if (silent) setRefreshing(true)
      else setLoading(true)

      try {
        // Free expired holds and settle sessions that are already over.
        // Ignore individual failures so a missing cron helper never blocks
        // the marketplace itself.
        await Promise.allSettled([
          supabase.rpc('release_expired_call_holds'),
          supabase.rpc('settle_due_call_slots')
        ])

        const [openRes, mineRes, earningRes, requestRes, payoutProfileRes] =
          await Promise.all([
            supabase
              .from('artist_call_slots')
              .select('*')
              .eq('status', 'open')
              .gte('starts_at', new Date(Date.now() - 5 * 60 * 1000).toISOString())
              .order('starts_at', { ascending: true })
              .limit(80),
            supabase
              .from('artist_call_slots')
              .select('*')
              .or(`artist_id.eq.${userId},fan_id.eq.${userId}`)
              .order('starts_at', { ascending: false })
              .limit(100),
            supabase
              .from('artist_call_earnings')
              .select('*')
              .eq('artist_id', userId)
              .order('created_at', { ascending: false })
              .limit(100),
            supabase
              .from('artist_call_payout_requests')
              .select('*')
              .eq('artist_id', userId)
              .order('created_at', { ascending: false })
              .limit(40),
            supabase
              .from('artist_payout_profiles')
              .select('*')
              .eq('user_id', userId)
              .maybeSingle()
          ])

        const firstError =
          openRes.error || mineRes.error || earningRes.error || requestRes.error

        if (firstError) {
          const setup = isSetupError(firstError.message)
          setSetupError(setup ? firstError.message : '')
          setLoadError(setup ? '' : firstError.message)
        } else {
          setSetupError('')
          setLoadError('')
        }

        const openRows = (openRes.data || []).map(slotFromRow).filter(Boolean)
        const mineRows = (mineRes.data || []).map(slotFromRow).filter(Boolean)
        const earningRows = (earningRes.data || []).map(earningFromRow).filter(Boolean)
        const requestRows = (requestRes.data || [])
          .map(payoutRequestFromRow)
          .filter(Boolean)

        let verifyingRows = []
        let adminPayoutRows = []
        if (isAdmin) {
          const [verifyRes, payoutRes] = await Promise.all([
            supabase
              .from('artist_call_slots')
              .select('*')
              .eq('status', 'verifying')
              .order('starts_at', { ascending: true })
              .limit(60),
            supabase
              .from('artist_call_payout_requests')
              .select('*')
              .eq('status', 'pending')
              .order('created_at', { ascending: true })
              .limit(60)
          ])

          verifyingRows = (verifyRes.data || []).map(slotFromRow).filter(Boolean)
          adminPayoutRows = (payoutRes.data || [])
            .map(payoutRequestFromRow)
            .filter(Boolean)
        }

        const allSlots = dedupeById([...openRows, ...mineRows, ...verifyingRows])
        const profileIds = [
          ...new Set(
            allSlots
              .flatMap((slot) => [slot.artistId, slot.fanId])
              .concat(adminPayoutRows.map((row) => row.artistId))
              .filter(Boolean)
          )
        ]

        let profileMap = {}
        if (profileIds.length) {
          const { data: profileRows } = await supabase
            .from('profiles')
            .select('id,name,avatar_url,swatch,is_verified,role')
            .in('id', profileIds)
          profileMap = profileMapFromRows(profileRows)
        }
        if (profile) {
          profileMap[profile.id] = {
            id: profile.id,
            name: profile.name || 'You',
            avatarUrl: profile.avatarUrl || '',
            swatch: profile.swatch || '#c1443c',
            isVerified: !!profile.isVerified,
            role: profile.role || 'user'
          }
        }

        setOpenSlots(openRows)
        setMySlots(mineRows)
        setPeople(profileMap)
        setEarnings(earningRows)
        setPayoutRequests(requestRows)
        setPayoutProfile(payoutProfileFromRow(payoutProfileRes.data))
        setAdminVerifying(verifyingRows)
        setAdminPayouts(adminPayoutRows)
      } catch (err) {
        const setup = isSetupError(err?.message)
        setSetupError(setup ? err.message : '')
        setLoadError(setup ? '' : err?.message || 'Could not load 1-on-1 sessions.')
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [userId, isAdmin, profile]
  )

  useEffect(() => {
    if (!userId) return
    loadAll()
  }, [userId, loadAll])

  useEffect(() => {
    if (!userId) return
    const channel = supabase
      .channel(`artist-calls:${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'artist_call_slots' },
        () => {
          if (realtimeTimer.current) clearTimeout(realtimeTimer.current)
          realtimeTimer.current = setTimeout(() => loadAll({ silent: true }), 500)
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'artist_call_payout_requests' },
        () => {
          if (realtimeTimer.current) clearTimeout(realtimeTimer.current)
          realtimeTimer.current = setTimeout(() => loadAll({ silent: true }), 500)
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
      if (realtimeTimer.current) clearTimeout(realtimeTimer.current)
    }
  }, [userId, loadAll])

  const upcoming = useMemo(() => {
    return mySlots
      .filter((slot) => {
        if (slot.status !== 'booked' && slot.status !== 'verifying') return false
        const end = slotEndMs(slot)
        return Number.isFinite(end) && end + CALL_JOIN_GRACE_MS > Date.now()
      })
      .sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt))
  }, [mySlots])

  const totals = useMemo(() => {
    const credited = earnings.reduce((sum, row) => sum + (Number(row.amount) || 0), 0)
    const reserved = payoutRequests
      .filter((row) => row.status === 'pending' || row.status === 'paid')
      .reduce((sum, row) => sum + (Number(row.amount) || 0), 0)
    return {
      credited: Math.round(credited * 100) / 100,
      available: Math.max(0, Math.round((credited - reserved) * 100) / 100)
    }
  }, [earnings, payoutRequests])

  function handleCreated(data) {
    showToast(
      `Slot published. You will receive ${peso(data?.artist_net_php || 0)} net per completed session.`
    )
    loadAll({ silent: true })
  }

  function handleReserved(slot, hold) {
    showToast(
      `Maya reference submitted. ${peso(slot.grossPrice)} is held for 15 minutes while an admin verifies your payment.`
    )
    loadAll({ silent: true })
  }

  const closeRoom = useCallback(() => setRoomSlot(null), [])

  const handleEnded = useCallback(
    (data, slot, extra) => {
      if (extra?.reported) {
        showToast('Session ended and reported. Missing Sound will review it.', 'error')
      } else if (data?.credited_php) {
        showToast(`Session complete. ${peso(data.credited_php)} net credited to the artist.`)
      } else {
        showToast('Session ended.')
      }
      loadAll({ silent: true })
    },
    [showToast, loadAll]
  )
  async function handleCancel(slot) {
    const iAmArtist = slot.artistId === userId
    const message =
      slot.status === 'verifying'
        ? 'Release this unpaid Maya hold? The slot will be open again.'
        : iAmArtist
          ? 'Cancel this booked session? The fan will be contacted for a manual Maya refund.'
          : 'Report this artist as a no-show? Missing Sound will process a manual Maya refund.'
    if (!window.confirm(message)) return

    const { error } = await supabase.rpc('cancel_call_slot', {
      p_slot_id: slot.id,
      p_reason: iAmArtist ? 'Cancelled by artist.' : 'Artist no-show reported by fan.'
    })
    if (error) {
      showToast(error.message, 'error')
      return
    }
    showToast('Session cancelled.')
    loadAll({ silent: true })
  }

  async function handleVerify(slot) {
    if (adminBusyId) return
    setAdminBusyId(slot.id)
    try {
      // The room is a plain UUID. Signaling happens peer-to-peer over
      // Supabase Realtime, so no external room service is involved.
      const { data, error: confirmError } = await supabase.rpc('confirm_call_booking', {
        p_slot_id: slot.id
      })
      if (confirmError) throw confirmError
      if (!data?.room_name) throw new Error('The room id was not generated.')

      showToast('Maya verified. The peer-to-peer room is ready and both users were notified.')
      await loadAll({ silent: true })
    } catch (err) {
      showToast(err?.message || 'Could not verify this payment.', 'error')
    } finally {
      setAdminBusyId('')
    }
  }

  async function handleRejectVerifying(slot) {
    if (!window.confirm('Reject this Maya payment and release the slot?')) return
    setAdminBusyId(slot.id)
    const { error } = await supabase.rpc('cancel_call_slot', {
      p_slot_id: slot.id,
      p_reason: 'Maya payment could not be verified.'
    })
    setAdminBusyId('')
    if (error) {
      showToast(error.message, 'error')
      return
    }
    showToast('Payment rejected. The fan and artist were notified.', 'error')
    loadAll({ silent: true })
  }

  async function handleProcessPayout(request, action, reference) {
    if (action === 'rejected' && !window.confirm('Reject this payout request?')) return
    setPayoutBusyId(request.id)
    const { error } = await supabase.rpc('process_call_payout', {
      p_request_id: request.id,
      p_action: action,
      p_reference_no: reference || null,
      p_note: action === 'rejected' ? 'Rejected by admin.' : null
    })
    setPayoutBusyId('')
    if (error) {
      showToast(error.message, 'error')
      return
    }
    showToast(action === 'paid' ? 'Payout marked as paid.' : 'Payout request rejected.', action === 'paid' ? 'success' : 'error')
    loadAll({ silent: true })
  }

  const setupBanner = setupError ? (
    <div className="cb-setup-banner">
      <AlertTriangle size={18} />
      <div>
        <strong>1-on-1 Live needs one SQL step.</strong>
        <p>
          Run <code>supabase/migrations/artist_video_calls.sql</code> in the Supabase SQL
          Editor, then refresh this page. <em>{setupError}</em>
        </p>
      </div>
    </div>
  ) : null

  const loadBanner = loadError ? (
    <div className="cb-setup-banner cb-setup-banner--soft">
      <RefreshCw size={18} />
      <div>
        <strong>Could not load 1-on-1 sessions.</strong>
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
    <div className="app-screen cb-page vc-page">
      <div className="cb-page-head">
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => navigate(-1)}
          aria-label="Back"
          style={{ padding: 6 }}
        >
          <ArrowLeft size={22} />
        </button>
        <div className="cb-page-head__title">
          <span className="eyebrow">Live Acoustic / Music Session</span>
          <h1>1-on-1 Live</h1>
        </div>
        <button
          type="button"
          className="btn btn-primary cb-create-btn"
          onClick={() => setCreateOpen(true)}
        >
          <Plus size={16} /> Slot
        </button>
      </div>

      <p className="cb-page-lead">
        Book a private 1-on-1 live music session with an artist — coaching, songwriting
        feedback, or an acoustic jam. Pay the exact price via Maya; the artist receives
        90% net after the 10% Missing Sound fee. Live-only, never recorded.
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
          {openSlots.length > 0 && <span className="cb-tab__count">{openSlots.length}</span>}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'sessions'}
          className={`cb-tab${tab === 'sessions' ? ' is-active' : ''}`}
          onClick={() => setTab('sessions')}
        >
          <CalendarClock size={15} /> My Sessions
          {upcoming.length > 0 && <span className="cb-tab__count">{upcoming.length}</span>}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'earnings'}
          className={`cb-tab${tab === 'earnings' ? ' is-active' : ''}`}
          onClick={() => setTab('earnings')}
        >
          <Wallet size={15} /> Earnings
          {totals.available > 0 && (
            <span className="cb-tab__count">{peso(totals.available)}</span>
          )}
        </button>
        {isAdmin && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'admin'}
            className={`cb-tab${tab === 'admin' ? ' is-active' : ''}`}
            onClick={() => setTab('admin')}
          >
            <ShieldCheck size={15} /> Admin
            {adminVerifying.length > 0 && (
              <span className="cb-tab__count">{adminVerifying.length}</span>
            )}
          </button>
        )}
      </div>

      {tab === 'explore' && (
        <ArtistCallMarketplace
          openSlots={openSlots}
          upcoming={upcoming}
          people={people}
          userId={userId}
          loading={loading}
          refreshing={refreshing}
          onBook={setBookingSlot}
          onJoin={setRoomSlot}
          onCreate={() => setCreateOpen(true)}
          onRefresh={() => loadAll({ silent: true })}
          onCancel={handleCancel}
        />
      )}

      {tab === 'sessions' && (
        <section className="vc-section">
          <div className="vc-section-head">
            <div>
              <span className="eyebrow">Your calendar</span>
              <h2>My Sessions</h2>
              <p>Upcoming bookings and past 1-on-1 sessions.</p>
            </div>
            <button
              type="button"
              className="btn btn-outline vc-refresh"
              onClick={() => loadAll({ silent: true })}
              disabled={refreshing}
            >
              {refreshing ? <Loader2 size={15} className="cb-spin" /> : <RefreshCw size={15} />}
            </button>
          </div>

          {loading ? (
            <div className="vc-empty">
              <Loader2 size={24} className="cb-spin" />
              <p>Loading your sessions…</p>
            </div>
          ) : mySlots.length === 0 ? (
            <div className="vc-empty">
              <Video size={26} />
              <h3>No sessions yet.</h3>
              <p>Book an open slot or publish your own 1-on-1 session.</p>
              <div className="vc-empty__actions">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setTab('explore')}
                >
                  Browse slots
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setCreateOpen(true)}
                >
                  <Plus size={16} /> Post a slot
                </button>
              </div>
            </div>
          ) : (
            <div className="vc-history">
              {mySlots.map((slot) => {
                const artist = people[slot.artistId]
                const fan = slot.fanId ? people[slot.fanId] : null
                const iAmArtist = slot.artistId === userId
                const other = iAmArtist ? fan : artist
                const join = joinState(slot, now)
                return (
                  <article key={slot.id} className="vc-history-card">
                    <div className="vc-history-card__head">
                      <span
                        className="vc-admin-person__avatar"
                        style={{ background: other?.swatch || '#5d5344' }}
                      >
                        {initials(other?.name || (iAmArtist ? 'Fan' : 'Artist'))}
                      </span>
                      <div>
                        <h3>{slot.sessionTitle}</h3>
                        <p>
                          {iAmArtist
                            ? other
                              ? `With ${other.name}`
                              : 'Waiting for a fan'
                            : `With ${artist?.name || 'Artist'}`}
                          {' · '}
                          {slot.durationMinutes} mins
                        </p>
                      </div>
                      <span className={`vc-pill vc-pill--${statusTone(slot.status)}`}>
                        {statusLabel(slot.status)}
                      </span>
                    </div>
                    <div className="vc-history-card__meta">
                      <span>
                        <Clock3 size={13} /> {formatSlotWindow(slot)}
                      </span>
                      <strong>{peso(slot.grossPrice)}</strong>
                    </div>
                    <div className="vc-history-card__foot">
                      <em>{callCountdown(slot, now)}</em>
                      <div>
                        {slot.status === 'booked' && (
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={!join.canJoin}
                            onClick={() => setRoomSlot(slot)}
                          >
                            <Video size={14} /> {join.label}
                          </button>
                        )}
                        {(slot.status === 'verifying' || slot.status === 'booked') && (
                          <button
                            type="button"
                            className="btn btn-ghost vc-cancel-link"
                            onClick={() => handleCancel(slot)}
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                    {slot.cancelledReason && slot.status === 'cancelled' && (
                      <p className="vc-history-card__note">{slot.cancelledReason}</p>
                    )}
                  </article>
                )
              })}
            </div>
          )}
        </section>
      )}

      {tab === 'earnings' && (
        <ArtistCallEarnings
          userId={userId}
          profile={profile}
          payoutProfile={payoutProfile}
          earnings={earnings}
          payoutRequests={payoutRequests}
          onRefresh={() => loadAll({ silent: true })}
          onToast={showToast}
        />
      )}

      {tab === 'admin' && isAdmin && (
        <AdminMayaVerificationPanel
          requests={adminVerifying}
          loading={loading}
          busyId={adminBusyId}
          onVerify={handleVerify}
          onReject={handleRejectVerifying}
          payoutRequests={adminPayouts}
          payoutBusyId={payoutBusyId}
          onProcessPayout={handleProcessPayout}
          people={people}
        />
      )}

      <div className="vc-info-card vc-info-card--compliance">
        <CheckCircle2 size={18} />
        <div>
          <strong>Google Play 1:1 service compliance</strong>
          <p>
            These are live 1-on-1 human music services. Recording and replay are disabled
            for every room. Users must confirm 18+ and Community Safety Guidelines before
            booking and again before joining. The in-room End &amp; Report button closes
            the room immediately.
          </p>
        </div>
      </div>

      <CreateCallSlotModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        userId={userId}
        profile={profile}
        onCreated={handleCreated}
      />

      <BookSlotMayaModal
        open={!!bookingSlot}
        slot={bookingSlot}
        onClose={() => setBookingSlot(null)}
        onReserved={handleReserved}
        profile={profile}
      />

      <LiveOneOnOneRoom
        open={!!roomSlot}
        slot={roomSlot}
        userId={userId}
        onClose={closeRoom}
        onEnded={handleEnded}
      />

      {toast && (
        <div className={`cb-toast${toast.tone === 'error' ? ' cb-toast--error' : ''}`}>
          <span>{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}
    </div>
  )
}
