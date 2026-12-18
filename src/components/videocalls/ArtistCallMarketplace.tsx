import { useEffect, useState } from 'react'
import {
  BadgeCheck,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Loader2,
  Music2,
  Plus,
  Radio,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Video
} from 'lucide-react'
import {
  callCountdown,
  formatSlotWindow,
  initials,
  joinState,
  peso,
  statusLabel,
  statusTone
} from '../../lib/videoCalls'

function Avatar({ person, size = 42 }) {
  if (person?.avatarUrl) {
    return (
      <img
        className="vc-avatar"
        style={{ width: size, height: size }}
        src={person.avatarUrl}
        alt=""
      />
    )
  }
  return (
    <span
      className="vc-avatar vc-avatar--fallback"
      style={{ width: size, height: size, background: person?.swatch || '#c1443c' }}
      aria-hidden="true"
    >
      {initials(person?.name || 'Missing Sound')}
    </span>
  )
}

function StatusPill({ status }) {
  return <span className={`vc-pill vc-pill--${statusTone(status)}`}>{statusLabel(status)}</span>
}

export default function ArtistCallMarketplace({
  openSlots = [],
  upcoming = [],
  people = {},
  userId,
  loading = false,
  refreshing = false,
  onBook,
  onJoin,
  onCreate,
  onRefresh,
  onCancel
}) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  return (
    <div className="vc-market">
      <div className="vc-safety-strip">
        <ShieldCheck size={16} />
        <span>
          Live-only 1-on-1 music sessions. Never recorded or replayed. 18+ only.
        </span>
      </div>

      <section className="vc-section">
        <div className="vc-section-head">
          <div>
            <span className="eyebrow">Your calendar</span>
            <h2>My Upcoming Sessions</h2>
            <p>Rooms open 5 minutes before the start time.</p>
          </div>
          <button
            type="button"
            className="btn btn-outline vc-refresh"
            onClick={() => onRefresh?.()}
            disabled={refreshing}
            aria-label="Refresh 1-on-1 sessions"
          >
            {refreshing ? <Loader2 size={15} className="cb-spin" /> : <RefreshCw size={15} />}
          </button>
        </div>

        {upcoming.length === 0 ? (
          <div className="vc-empty vc-empty--compact">
            <CalendarClock size={22} />
            <div>
              <strong>No upcoming sessions yet.</strong>
              <p>Book an open slot below, or post your own 1-on-1 slot.</p>
            </div>
          </div>
        ) : (
          <div className="vc-upcoming">
            {upcoming.map((slot) => {
              const artist = people[slot.artistId]
              const fan = slot.fanId ? people[slot.fanId] : null
              const iAmArtist = slot.artistId === userId
              const other = iAmArtist ? fan : artist
              const join = joinState(slot, now)
              const live = join.canJoin

              return (
                <article key={slot.id} className={`vc-upcoming-card${live ? ' is-live' : ''}`}>
                  <div className="vc-upcoming-card__top">
                    <Avatar person={other || artist} size={46} />
                    <div className="vc-upcoming-card__identity">
                      <div className="vc-upcoming-card__labels">
                        <StatusPill status={slot.status} />
                        {live && (
                          <span className="vc-live-badge">
                            <Radio size={11} /> Live now
                          </span>
                        )}
                      </div>
                      <h3>{slot.sessionTitle}</h3>
                      <p>
                        {iAmArtist
                          ? other
                            ? `With ${other.name}`
                            : 'Waiting for a fan to reserve'
                          : `With ${artist?.name || 'Artist'}`}
                        {' · '}
                        {slot.durationMinutes} mins
                      </p>
                    </div>
                  </div>

                  <div className="vc-upcoming-card__when">
                    <Clock3 size={14} />
                    <span>{formatSlotWindow(slot)}</span>
                    <em>{callCountdown(slot, now)}</em>
                  </div>

                  {slot.status === 'verifying' && (
                    <p className="vc-upcoming-card__note">
                      Maya reference <strong>{slot.mayaReferenceNumber || '—'}</strong> is
                      waiting for admin verification. The slot is held for{' '}
                      {callCountdown(slot, now).replace('Maya hold · ', '')}.
                    </p>
                  )}

                  {slot.status === 'booked' && (
                    <p className="vc-upcoming-card__note">
                      {peso(slot.grossPrice)} paid via Maya · artist receives{' '}
                      {peso(slot.artistNet)} net. The room is live-only and never recorded.
                    </p>
                  )}

                  <div className="vc-upcoming-card__actions">
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={!join.canJoin}
                      onClick={() => onJoin?.(slot)}
                    >
                      <Video size={15} />
                      {join.label}
                    </button>
                    {(slot.status === 'verifying' || slot.status === 'booked') && (
                      <button
                        type="button"
                        className="btn btn-ghost vc-cancel-link"
                        onClick={() => onCancel?.(slot)}
                      >
                        {iAmArtist ? 'Cancel session' : 'Cancel / no-show'}
                      </button>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      <section className="vc-section">
        <div className="vc-section-head">
          <div>
            <span className="eyebrow">Book a 1-on-1</span>
            <h2>Open Artist Slots</h2>
            <p>Pick a time, pay the artist’s exact price via Maya, then join live.</p>
          </div>
          <button type="button" className="btn btn-outline vc-refresh" onClick={() => onCreate?.()}>
            <Plus size={15} /> Post slot
          </button>
        </div>

        {loading ? (
          <div className="vc-empty">
            <Loader2 size={24} className="cb-spin" />
            <p>Loading open slots…</p>
          </div>
        ) : openSlots.length === 0 ? (
          <div className="vc-empty">
            <Music2 size={26} />
            <h3>No open slots right now.</h3>
            <p>Be the first artist to offer a 5, 10, or 15-minute live session.</p>
            <button type="button" className="btn btn-primary" onClick={() => onCreate?.()}>
              <Plus size={16} /> Create a 1-on-1 slot
            </button>
          </div>
        ) : (
          <div className="vc-grid">
            {openSlots.map((slot) => {
              const artist = people[slot.artistId]
              const mine = slot.artistId === userId
              return (
                <article key={slot.id} className="vc-slot-card">
                  <div className="vc-slot-card__head">
                    <Avatar person={artist} size={44} />
                    <div>
                      <h3>{artist?.name || 'Missing Sound artist'}</h3>
                      <p>
                        {artist?.isVerified && (
                          <span className="vc-verified">
                            <BadgeCheck size={13} /> Verified artist
                          </span>
                        )}
                        {!artist?.isVerified && 'Live music coaching'}
                      </p>
                    </div>
                    <span className="vc-duration">{slot.durationMinutes} mins</span>
                  </div>

                  <h4 className="vc-slot-card__title">{slot.sessionTitle}</h4>

                  <div className="vc-slot-card__meta">
                    <span>
                      <CalendarClock size={14} /> {formatSlotWindow(slot)}
                    </span>
                    <span>
                      <Clock3 size={14} /> Manila time
                    </span>
                  </div>

                  <div className="vc-slot-card__price">
                    <div>
                      <span>Fan pays</span>
                      <strong>{peso(slot.grossPrice)}</strong>
                      <em>via Maya</em>
                    </div>
                    <div className="vc-slot-card__net">
                      <span>Artist net</span>
                      <strong>{peso(slot.artistNet)}</strong>
                      <em>after 10% fee</em>
                    </div>
                  </div>

                  <div className="vc-slot-card__footer">
                    <span className="vc-slot-card__safety">
                      <ShieldCheck size={13} /> 1-on-1 · no recording
                    </span>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={mine}
                      onClick={() => onBook?.(slot)}
                    >
                      {mine ? (
                        'Your slot'
                      ) : (
                        <>
                          <Sparkles size={15} /> Book with Maya
                        </>
                      )}
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      <div className="vc-info-card">
        <CheckCircle2 size={18} />
        <div>
          <strong>What counts as a 1-on-1 session?</strong>
          <p>
            Live human music coaching, songwriting feedback, or an acoustic jam between
            two people. No recordings, replays, or stored call media. Sessions are not
            available after they end.
          </p>
        </div>
      </div>
    </div>
  )
}
