import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Video,
  VideoOff,
  X
} from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'
import {
  formatCountdown,
  formatSlotWindow,
  joinState,
  slotEndMs
} from '../../lib/videoCalls'
import {
  usePeerSession,
  VIDEO_CALL_CONSTRAINTS
} from '../../hooks/usePeerSession'

const REPORT_REASONS = [
  'Harassment or threats',
  'Sexual or inappropriate content',
  'Hate speech',
  'Spam or scam',
  'Other safety concern'
]

export default function LiveOneOnOneRoom({ open, slot, userId, onClose, onEnded }) {
  const remoteVideoRef = useRef(null)
  const localVideoRef = useRef(null)
  const autoEndRef = useRef(false)
  const endedRef = useRef(false)

  const [entered, setEntered] = useState(false)
  const [ack, setAck] = useState(false)
  const [ending, setEnding] = useState(false)
  const [endError, setEndError] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const [reportOpen, setReportOpen] = useState(false)
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0])
  const [reportDetails, setReportDetails] = useState('')
  const [reportBusy, setReportBusy] = useState(false)
  const [reportError, setReportError] = useState('')

  const endMs = slot ? slotEndMs(slot) : NaN

  const markJoined = useCallback(() => {
    if (!slot?.id) return
    supabase
      .rpc('mark_call_joined', { p_slot_id: slot.id })
      .then(({ error: joinError }) => {
        if (joinError) console.error('Failed to record join', joinError)
      })
  }, [slot?.id])

  const {
    status,
    error,
    localStream,
    remoteStream,
    remotePresent,
    muted,
    cameraOff,
    retry,
    toggleAudio,
    toggleCamera
  } = usePeerSession({
    roomId: slot?.roomName || '',
    userId,
    active: open && entered && !!slot?.roomName,
    mediaConstraints: VIDEO_CALL_CONSTRAINTS,
    onJoined: markJoined
  })

  const mediaReady = !!localStream
  const hasVideo = !!localStream?.getVideoTracks().length

  useEffect(() => {
    if (!open) return
    setEntered(false)
    setAck(false)
    setEnding(false)
    setEndError('')
    setReportOpen(false)
    setReportError('')
    setReportDetails('')
    setReportReason(REPORT_REASONS[0])
    autoEndRef.current = false
    endedRef.current = false
    setNow(Date.now())
  }, [open, slot?.id])

  useEffect(() => {
    if (!open || !entered) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [open, entered])

  // Attach the P2P streams to the <video> elements.
  useEffect(() => {
    const el = remoteVideoRef.current
    if (!el) return
    el.srcObject = remoteStream || null
    if (remoteStream) el.play().catch(() => {})
  }, [remoteStream])

  useEffect(() => {
    const el = localVideoRef.current
    if (!el) return
    el.srcObject = localStream || null
    if (localStream) el.play().catch(() => {})
  }, [localStream])

  // If either participant reports or an admin cancels/completes, close.
  useEffect(() => {
    if (!open || !slot?.id) return
    const channel = supabase
      .channel(`call-slot-status:${slot.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'artist_call_slots', filter: `id=eq.${slot.id}` },
        (payload) => {
          const next = payload.new?.status
          if (
            (next === 'cancelled' || next === 'completed') &&
            !endedRef.current
          ) {
            endedRef.current = true
            onClose?.()
          }
        }
      )
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [open, slot?.id, onClose])

  const finishSession = useCallback(
    async ({ automatic = false } = {}) => {
      if (!slot?.id || ending || endedRef.current) return
      setEnding(true)
      setEndError('')
      // Re-record the join before completing. The first mark_call_joined
      // can fail on a flaky connection, and a real session must not be
      // mistaken for a no-show later. Ignore errors here.
      await supabase.rpc('mark_call_joined', { p_slot_id: slot.id })
      const { data, error: completeError } = await supabase.rpc('complete_call_slot', {
        p_slot_id: slot.id
      })
      setEnding(false)
      if (completeError && !automatic) {
        setEndError(completeError.message)
        return
      }
      endedRef.current = true
      if (!completeError) onEnded?.(data, slot)
      onClose?.()
    },
    [slot, ending, onEnded, onClose]
  )

  // Timer-driven close when the booked minutes run out. Only auto-complete
  // when the other participant was actually present, so an empty room can
  // never generate artist earnings.
  useEffect(() => {
    if (!open || !entered || !remotePresent) return
    if (!Number.isFinite(endMs)) return
    if (now >= endMs && !autoEndRef.current) {
      autoEndRef.current = true
      finishSession({ automatic: true })
    }
  }, [now, endMs, open, entered, remotePresent, finishSession])

  if (!open || !slot) return null

  const remaining = Number.isFinite(endMs) ? endMs - now : NaN
  const join = joinState(slot, now)
  const overtime = Number.isFinite(remaining) && remaining <= 0
  const waiting = !mediaReady && status !== 'error'
  const canControl = mediaReady && status !== 'error'

  async function submitReport() {
    if (reportBusy) return
    setReportBusy(true)
    setReportError('')
    const detail = reportDetails.trim()
    const reason = detail ? `${reportReason}: ${detail}` : reportReason
    const { error: reportErr } = await supabase.rpc('report_call_slot', {
      p_slot_id: slot.id,
      p_reason: reason
    })
    setReportBusy(false)
    if (reportErr) {
      setReportError(reportErr.message)
      return
    }
    endedRef.current = true
    onEnded?.(null, slot, { reported: true })
    onClose?.()
  }

  function handleClose() {
    // The X leaves quietly unless the call was actually connected. The
    // explicit "End session" button completes and credits the session.
    if (status === 'connected' && !endedRef.current) {
      finishSession()
      return
    }
    onClose?.()
  }

  return (
    <div className="vc-room-overlay" role="dialog" aria-modal="true" aria-label="1-on-1 live session">
      <div className="vc-room">
        <div className="vc-room__head">
          <div className="vc-room__title">
            <span className="vc-live-dot" />
            <div>
              <strong>{slot.sessionTitle}</strong>
              <span>{formatSlotWindow(slot)} · {slot.durationMinutes} mins</span>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost vc-room__close"
            onClick={handleClose}
            disabled={ending}
            aria-label="Leave room"
          >
            <X size={20} />
          </button>
        </div>

        {!entered ? (
          <div className="vc-room-gate">
            <div className="vc-room-gate__icon">
              <ShieldCheck size={30} />
            </div>
            <h2>Before you join</h2>
            <p>This is a live 1-on-1 music session. Please read and confirm:</p>
            <ul>
              <li>You are 18 years or older.</li>
              <li>You agree to the Community Safety Guidelines and respectful conduct.</li>
              <li>This call is live-only. It is never recorded, stored, or replayed.</li>
              <li>Use “End &amp; Report” immediately if you feel unsafe.</li>
            </ul>
            <label className="vc-ack">
              <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
              <span>
                I confirm I am 18+ and agree to the 18+ &amp; Community Safety Guidelines.
              </span>
            </label>
            <button
              type="button"
              className="btn btn-primary btn-block"
              disabled={!ack}
              onClick={() => setEntered(true)}
            >
              <Video size={16} /> Enter live room
            </button>
            <button type="button" className="btn btn-outline btn-block" onClick={handleClose}>
              Not now
            </button>
          </div>
        ) : (
          <>
            <div className="vc-room__statusbar">
              <span className={`vc-room__connection${remotePresent ? ' is-connected' : ''}`}>
                <Radio size={13} />
                {status === 'connected'
                  ? 'Both participants connected'
                  : remotePresent
                    ? 'Other participant is here — connecting…'
                    : 'Waiting for the other participant…'}
              </span>
              <span className="vc-room__timer">
                {Number.isFinite(remaining) ? (
                  overtime ? (
                    <>Time’s up</>
                  ) : (
                    <>{formatCountdown(remaining)} left</>
                  )
                ) : (
                  'Live'
                )}
              </span>
            </div>

            <div className="vc-room__stage">
              <video
                ref={remoteVideoRef}
                className="vc-room__remote"
                autoPlay
                playsInline
              />
              {!remoteStream && mediaReady && (
                <div className="vc-room__waiting">
                  <Radio size={22} />
                  <p>
                    {status === 'connecting'
                      ? 'Connecting to the other participant…'
                      : 'You are in the room. Waiting for the other participant to join…'}
                  </p>
                </div>
              )}
              {localStream && (
                <video
                  ref={localVideoRef}
                  className="vc-room__local"
                  autoPlay
                  playsInline
                  muted
                />
              )}

              {(waiting || status === 'error') && (
                <div className="vc-room__loading">
                  {status === 'error' ? (
                    <>
                      <AlertTriangle size={28} />
                      <h3>Could not open the room</h3>
                      <p>{error}</p>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={retry}
                      >
                        Try again
                      </button>
                      <button type="button" className="btn btn-outline" onClick={handleClose}>
                        Leave
                      </button>
                    </>
                  ) : (
                    <>
                      <Loader2 size={28} className="cb-spin" />
                      <h3>Connecting to your live room…</h3>
                      <p>Allow camera and microphone access when prompted.</p>
                    </>
                  )}
                </div>
              )}
            </div>

            {error && status !== 'error' && mediaReady && (
              <p className="form-error">{error}</p>
            )}

            <div className="vc-room__badges">
              <span><ShieldCheck size={13} /> Peer-to-peer · live-only · never recorded</span>
              <span><CheckCircle2 size={13} /> 1-on-1 · max 2 people</span>
            </div>

            {endError && (
              <p className="form-error" style={{ padding: '0 13px' }}>{endError}</p>
            )}

            <div className="vc-room__controls">
              <button
                type="button"
                className={`vc-ctrl${muted ? ' is-off' : ''}`}
                onClick={toggleAudio}
                disabled={!canControl}
                aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
              >
                {muted ? <MicOff size={21} /> : <Mic size={21} />}
                <span>{muted ? 'Unmute' : 'Mute'}</span>
              </button>
              <button
                type="button"
                className={`vc-ctrl${cameraOff ? ' is-off' : ''}`}
                onClick={toggleCamera}
                disabled={!canControl || !hasVideo}
                aria-label={cameraOff ? 'Turn camera on' : 'Turn camera off'}
              >
                {cameraOff ? <VideoOff size={21} /> : <Video size={21} />}
                <span>{cameraOff ? 'Camera on' : 'Camera off'}</span>
              </button>
              <button
                type="button"
                className="vc-ctrl"
                onClick={() => finishSession()}
                disabled={ending || !canControl}
              >
                {ending ? <Loader2 size={21} className="cb-spin" /> : <PhoneOff size={21} />}
                <span>{ending ? 'Ending…' : 'End session'}</span>
              </button>
              <button
                type="button"
                className="vc-ctrl vc-ctrl--danger"
                onClick={() => setReportOpen(true)}
                disabled={!canControl}
              >
                <ShieldAlert size={21} />
                <span>End &amp; Report</span>
              </button>
            </div>

            {!join.canJoin && !mediaReady && (
              <p className="vc-room__hint">
                <AlertTriangle size={13} /> {join.label}. You can join from 5 minutes
                before the start time.
              </p>
            )}
          </>
        )}

        {reportOpen && (
          <div className="vc-report">
            <div className="vc-report__panel">
              <div className="vc-report__head">
                <div>
                  <span className="eyebrow">Safety</span>
                  <h3>End &amp; Report Call</h3>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setReportOpen(false)}
                  aria-label="Close report"
                >
                  <X size={18} />
                </button>
              </div>
              <p>
                This immediately closes the room for both people and alerts Missing Sound.
                No recording is ever attached.
              </p>

              <div className="vc-report__reasons">
                {REPORT_REASONS.map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    className={`chip${reportReason === reason ? ' selected' : ''}`}
                    onClick={() => setReportReason(reason)}
                  >
                    {reason}
                  </button>
                ))}
              </div>

              <label className="field">
                What happened? (optional)
                <textarea
                  rows={3}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  maxLength={800}
                  placeholder="Add any details that help us review this session."
                />
              </label>

              {reportError && <p className="form-error">{reportError}</p>}

              <div className="cb-modal__actions">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setReportOpen(false)}
                  disabled={reportBusy}
                >
                  Keep talking
                </button>
                <button
                  type="button"
                  className="btn btn-danger-outline"
                  onClick={submitReport}
                  disabled={reportBusy}
                >
                  {reportBusy ? (
                    <>
                      <Loader2 size={15} className="cb-spin" /> Ending…
                    </>
                  ) : (
                    <>
                      <ShieldAlert size={15} /> End &amp; Report Call
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
