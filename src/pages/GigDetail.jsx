import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useState, useEffect } from 'react'
import { ArrowLeft, CheckCircle2, Pencil, Trash2, Users, Star, Rocket, CalendarCheck } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import AvatarCircle from '../components/AvatarCircle.jsx'
import ShareButton from '../components/ShareButton.jsx'
import { publicUrl } from '../lib/appLinks.js'

function Stars({ value, onPick, size }) {
  return (
    <div style={{ display: 'flex', gap: 6 }}>
      {[1, 2, 3, 4, 5].map((s) => (
        <button
          key={s}
          type="button"
          className="btn-ghost"
          style={{ padding: 2, color: s <= value ? 'var(--amber)' : 'rgba(237,230,214,0.25)' }}
          onClick={() => onPick && onPick(s)}
          aria-label={`${s} star${s > 1 ? 's' : ''}`}
        >
          <Star size={size || 28} fill={s <= value ? 'currentColor' : 'none'} />
        </button>
      ))}
    </div>
  )
}

export default function GigDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { gigs, applications, applyToGig, fetchGigApplicants, deleteGig, session, profile, leaveGigReview, fetchGigReviews, fetchMyGigReview, boostGig, fetchRsvps, rsvpGig, unrsvpGig } = useApp()
  const gig = gigs.find((g) => g.id === id)
  const [deleting, setDeleting] = useState(false)
  const [applying, setApplying] = useState(false)
  const [applyError, setApplyError] = useState('')
  const [applicants, setApplicants] = useState([])
  const [loadingApplicants, setLoadingApplicants] = useState(false)
  const [reviews, setReviews] = useState([])
  const [reviewedIds, setReviewedIds] = useState([])
  const [rateTarget, setRateTarget] = useState('')
  const [rating, setRating] = useState(5)
  const [reviewText, setReviewText] = useState('')
  const [savingReview, setSavingReview] = useState(false)
  const [reviewMsg, setReviewMsg] = useState('')
  const [rsvps, setRsvps] = useState({ count: 0, mine: false, list: [] })
  const [rsvpLoading, setRsvpLoading] = useState(false)
  const [boosting, setBoosting] = useState(false)
  const [boostMsg, setBoostMsg] = useState('')

  const applied = !!applications[id]
  const isOwner = gig?.postedById && gig.postedById === session?.user?.id

  useEffect(() => {
    if (isOwner && id) {
      setLoadingApplicants(true)
      fetchGigApplicants(id).then((data) => {
        setApplicants(data)
        setLoadingApplicants(false)
      })
    }
  }, [isOwner, id])

  useEffect(() => {
    if (id) {
      fetchGigReviews(id).then(setReviews)
      fetchMyGigReview(id).then(setReviewedIds)
      fetchRsvps(id).then(setRsvps)
    }
  }, [id])

  // Who can the viewer review? Owner → applicants; applicant → poster.
  const reviewables = isOwner
    ? applicants.map((a) => a.applicant).filter((p) => p && !reviewedIds.includes(p.id))
    : (applied && gig?.postedById && !reviewedIds.includes(gig.postedById)
      ? [{ id: gig.postedById, name: gig.postedBy }]
      : [])

  useEffect(() => {
    if (!rateTarget && reviewables.length > 0) setRateTarget(reviewables[0].id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reviewables.length])

  async function handleBoost() {
    if (boosting) return
    if (!window.confirm('Boost this gig to the top of the board for 7 days? (15 coins)')) return
    setBoosting(true)
    setBoostMsg('')
    const res = await boostGig(id)
    setBoosting(false)
    setBoostMsg(res.error || 'Boosted! Your gig now floats to the top for 7 days. 🚀')
  }

  async function handleRsvpToggle() {
    if (rsvpLoading) return
    setRsvpLoading(true)
    const res = rsvps.mine ? await unrsvpGig(id) : await rsvpGig(id)
    if (!res.error) {
      setRsvps(await fetchRsvps(id))
    }
    setRsvpLoading(false)
  }

  async function handleReviewSubmit(e) {    e.preventDefault()
    if (!rateTarget || savingReview) return
    setSavingReview(true)
    setReviewMsg('')
    const res = await leaveGigReview({ gigId: id, revieweeId: rateTarget, rating, comment: reviewText })
    setSavingReview(false)
    if (res.error) {
      setReviewMsg(res.error)
      return
    }
    setReviewText('')
    setRating(5)
    setReviewedIds((prev) => [...prev, rateTarget])
    setRateTarget('')
    fetchGigReviews(id).then(setReviews)
    setReviewMsg('Review posted. Thanks!')
  }

  if (!gig) return <Navigate to="/gigs" replace />

  async function handleApply() {
    setApplying(true)
    setApplyError('')
    const res = await applyToGig(id)
    setApplying(false)
    if (res?.error) {
      setApplyError(res.error)
    }
  }

  async function handleDelete() {
    if (!window.confirm('Delete this gig posting? This can\'t be undone.')) return
    setDeleting(true)
    const { error } = await deleteGig(id)
    setDeleting(false)
    if (!error) navigate('/gigs')
  }

  return (
    <div className="app-screen">
      <div className="top-bar" style={{ marginBottom: 0 }}>
        <Link to="/gigs" className="back-link">
          <ArrowLeft size={16} />
          All gigs
        </Link>
        <div style={{ display: 'flex', gap: 8 }}>
          <ShareButton
            title={gig.title}
            text={`Gig on Missing Sound: ${gig.title} (${gig.location})`}
            url={publicUrl(`/gigs/${id}`)}
          />
          {isOwner && (
            <>
              <Link to={`/gigs/${id}/edit`} className="btn btn-outline" style={{ padding: '8px 12px', fontSize: 13 }}>
                <Pencil size={14} />
                Edit
              </Link>
              {!gig.boosted && (
                <button
                  className="btn btn-outline"
                  style={{ padding: '8px 12px', fontSize: 13, borderColor: 'var(--amber)', color: 'var(--amber)' }}
                  onClick={handleBoost}
                  disabled={boosting}
                  title="Boost to top for 7 days (15 coins)"
                >
                  <Rocket size={14} />
                  {boosting ? '…' : 'Boost'}
                </button>
              )}
              <button
                className="btn btn-danger-outline"
                style={{ padding: '8px 12px', fontSize: 13 }}
                onClick={handleDelete}
                disabled={deleting}
              >
                <Trash2 size={14} />
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </>
          )}
        </div>
      </div>

      <span className="eyebrow" style={{ display: 'block', marginTop: 18 }}>
        {gig.instrumentNeeded} wanted
      </span>
      <h2 style={{ fontSize: 26, margin: '8px 0 14px' }}>{gig.title}</h2>
      {gig.boosted && (
        <div className="applied-badge" style={{ marginBottom: 12 }}>
          <Rocket size={14} />
          Boosted · top of the board
        </div>
      )}
      {boostMsg && (
        <p className="field-hint" style={{ color: boostMsg.startsWith('Boosted') ? 'var(--amber)' : 'var(--venue-red)', marginBottom: 12 }}>
          {boostMsg}
        </p>
      )}

      <div className="tag-row">
        {gig.genres.map((genre) => (
          <span className="tag-pill genre" key={genre}>
            {genre}
          </span>
        ))}
      </div>

      <div className="detail-block">
        <h4>Posted by</h4>
        <div
          onClick={() => !isOwner && navigate(`/profile/${gig.postedById}`)}
          style={{ cursor: isOwner ? 'default' : 'pointer', color: isOwner ? 'inherit' : 'var(--amber)' }}
        >
          <p>{gig.postedBy} &middot; {gig.location} &middot; {gig.postedAgo}</p>
        </div>
      </div>

      <div className="detail-block">
        <h4>Commitment</h4>
        <p>{gig.commitment}</p>
      </div>

      <div className="detail-block">
        <h4>About the gig</h4>
        <p style={{ lineHeight: 1.6, color: '#cbc0a3' }}>{gig.description}</p>
      </div>

      {isOwner ? (
        <div style={{ marginTop: 8 }}>
          <h3 style={{ fontSize: 18, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Users size={18} color="var(--amber)" />
            Applicants ({applicants.length})
          </h3>
          {loadingApplicants ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: 20 }}>
              <div className="spinner" style={{ width: 28, height: 28 }} />
            </div>
          ) : applicants.length === 0 ? (
            <p className="field-hint">No applications yet — applicants will appear here and as notifications.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {applicants.map((a) => (
                <div
                  key={a.applicant?.id || a.created_at}
                  onClick={() => a.applicant?.id && navigate(`/profile/${a.applicant.id}`)}
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--line-strong)',
                    borderRadius: 16,
                    padding: '12px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    cursor: 'pointer'
                  }}
                >
                  <AvatarCircle url={a.applicant?.avatarUrl} name={a.applicant?.name} swatch={a.applicant?.swatch} size={40} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{a.applicant?.name || 'Musician'}</div>
                    <div style={{ fontSize: 11, opacity: 0.6 }}>
                      {(a.applicant?.accountType || '') + (a.applicant?.instruments?.length ? ` · ${a.applicant.instruments.slice(0, 2).join(', ')}` : '')}
                    </div>
                  </div>
                  <span style={{ fontSize: 10, opacity: 0.5 }}>{new Date(a.created_at).toLocaleDateString()}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : applied ? (
        <span className="applied-badge">
          <CheckCircle2 size={14} />
          You applied
        </span>
      ) : (
        <div>
          <button className="btn btn-primary btn-block" onClick={handleApply} disabled={applying}>
            {applying ? 'Applying…' : 'Apply for this gig'}
          </button>
          {applyError && (
            <p className="field-hint" style={{ color: 'var(--venue-red)', marginTop: 10 }}>
              Couldn't apply: {applyError}
            </p>
          )}
        </div>
      )}

      {/* Who's going */}
      <div style={{ marginTop: 8 }}>
        <h3 style={{ fontSize: 18, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
          <CalendarCheck size={18} color="var(--amber)" />
          Going ({rsvps.count})
        </h3>
        {rsvps.list.length > 0 && (
          <div style={{ display: 'flex', marginBottom: 12 }}>
            {rsvps.list.slice(0, 8).map((r, i) => (
              <div key={r.user_id} style={{ marginLeft: i === 0 ? 0 : -10, border: '2px solid var(--bg)', borderRadius: '50%' }} title={r.profile?.name}>
                <AvatarCircle url={r.profile?.avatarUrl} name={r.profile?.name} swatch={r.profile?.swatch} size={36} />
              </div>
            ))}
            {rsvps.count > 8 && (
              <div style={{ marginLeft: -10, width: 36, height: 36, borderRadius: '50%', background: 'var(--bg-soft)', border: '2px solid var(--bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800 }}>
                +{rsvps.count - 8}
              </div>
            )}
          </div>
        )}
        {!isOwner && (
          <button
            className={`btn ${rsvps.mine ? 'btn-outline' : 'btn-primary'} btn-block`}
            onClick={handleRsvpToggle}
            disabled={rsvpLoading}
          >
            {rsvpLoading ? '…' : rsvps.mine ? "You're going ✓ (tap to cancel)" : "I'm going"}
          </button>
        )}
      </div>

      {/* Reviews */}
      <div style={{ marginTop: 28 }}>
        <h3 style={{ fontSize: 18, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Star size={18} color="var(--amber)" />
          Gig reviews ({reviews.length})
        </h3>
        <p className="field-hint" style={{ marginBottom: 14 }}>
          {isOwner ? 'Rate the musicians who played your gig.' : applied ? 'Played this gig? Rate the poster.' : 'Reviews appear here after the gig.'}
        </p>

        {reviewables.length > 0 && (
          <form onSubmit={handleReviewSubmit} style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 16, padding: 16, marginBottom: 16 }}>
            {reviewables.length > 1 && (
              <div className="field">
                <label>Reviewing</label>
                <select value={rateTarget} onChange={(e) => setRateTarget(e.target.value)} style={{ width: '100%', background: 'var(--bg-soft)', color: 'var(--paper)', borderRadius: 8, padding: '12px 14px', border: '1px solid var(--line-strong)' }}>
                  {reviewables.map((p) => (
                    <option key={p.id} value={p.id} style={{ background: 'var(--bg-soft)' }}>{p.name}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="field">
              <label>Rating{reviewables.length === 1 ? ` — ${reviewables[0].name}` : ''}</label>
              <Stars value={rating} onPick={setRating} />
            </div>
            <div className="field">
              <label>Comment (optional)</label>
              <textarea value={reviewText} onChange={(e) => setReviewText(e.target.value)} rows={2} placeholder="How did it go?" />
            </div>
            <button className="btn btn-primary btn-block" disabled={savingReview || !rateTarget}>
              {savingReview ? 'Posting…' : 'Post review'}
            </button>
            {reviewMsg && (
              <p className="field-hint" style={{ marginTop: 10, color: reviewMsg.includes('Thanks') ? 'var(--amber)' : 'var(--venue-red)' }}>
                {reviewMsg}
              </p>
            )}
          </form>
        )}

        {reviews.length === 0 ? (
          <p className="field-hint">No reviews yet.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {reviews.map((r) => (
              <div key={r.id} style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line)', borderRadius: 12, padding: '12px 14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <AvatarCircle url={r.reviewer?.avatar_url} name={r.reviewer?.name} size={26} />
                  <span style={{ fontWeight: 700, fontSize: 13 }}>{r.reviewer?.name || 'Musician'}</span>
                  <span style={{ fontSize: 11, opacity: 0.5 }}>→ {r.reviewee?.name}</span>
                  <span style={{ marginLeft: 'auto', color: 'var(--amber)', fontSize: 13, fontWeight: 800 }}>
                    {'★'.repeat(r.rating)}<span style={{ opacity: 0.25 }}>{'★'.repeat(5 - r.rating)}</span>
                  </span>
                </div>
                {r.comment && <div style={{ fontSize: 13, lineHeight: 1.5 }}>{r.comment}</div>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
