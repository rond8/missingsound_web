import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ChevronLeft, Play, Pause, Music, UserPlus, UserCheck, Trophy, Rocket, Coins, ShieldAlert, Briefcase, Users2, Star, Copy, Gift, X, Loader2, Sparkles } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { publicProfileUrl } from '../lib/appLinks.js'
import TicketCard from '../components/TicketCard.jsx'
import ShareButton from '../components/ShareButton.jsx'
import AvatarCircle from '../components/AvatarCircle.jsx'
import UserTopRatedSongs from '../components/songs/UserTopRatedSongs.jsx'

export default function UserProfile() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { fetchProfileById, fetchSamplesByUserId, profile: myProfile, isFollowingUser, toggleFollowUser, fetchUserStats, givePointsToMatch, blockUser, sendHireRequest, sendCollabRequest, fetchUserReviews, tipUser, boostArtistWithAd, fetchDailyBoostCount, fetchArtistRewards } = useApp()

  const [user, setUser] = useState(null)
  const [samples, setSamples] = useState([])
  const [stats, setStats] = useState({ followers: 0, likes: 0 })
  const [rating, setRating] = useState({ avg: 0, count: 0, reviews: [] })
  const [loading, setLoading] = useState(true)
  const [playingId, setPlayingId] = useState(null)
  const [isFollowing, setIsFollowing] = useState(false)
  const [followLoading, setFollowLoading] = useState(false)
  const [isBoosting, setIsBoosting] = useState(false)
  const [boostsUsed, setBoostsUsed] = useState(0)
  const [boostLoading, setBoostLoading] = useState(false)
  const [boostMsg, setBoostMsg] = useState('')
  const [artistRewards, setArtistRewards] = useState(null)
  const [tipOpen, setTipOpen] = useState(false)
  const [copied, setCopied] = useState('')
  const [audio] = useState(new Audio())

  useEffect(() => {
    if (id === myProfile?.id) {
      navigate('/profile', { replace: true })
      return
    }
    loadData()
  }, [id, myProfile])

  useEffect(() => {
    audio.onended = () => setPlayingId(null)
    return () => {
      audio.pause()
      audio.src = ''
    }
  }, [audio])

  async function loadData() {
    setLoading(true)
    setBoostMsg('')
    const [prof, samps, following, userStats, userRating, used, rewards] = await Promise.all([
      fetchProfileById(id),
      fetchSamplesByUserId(id),
      isFollowingUser(id),
      fetchUserStats(id),
      fetchUserReviews(id),
      fetchDailyBoostCount(),
      fetchArtistRewards(id)
    ])
    setUser(prof)
    setSamples(samps)
    setIsFollowing(following)
    setStats(userStats)
    setRating(userRating)
    setBoostsUsed(Number(used) || 0)
    setArtistRewards(rewards)
    setLoading(false)
  }

  async function handleWatchAdBoost() {
    if (boostLoading || !user) return
    setBoostLoading(true)
    setBoostMsg('')
    const res = await boostArtistWithAd(id)
    setBoostLoading(false)
    if (res.error) {
      setBoostMsg(res.error)
      return
    }
    const remaining = Number(res.remaining_today)
    if (Number.isFinite(remaining)) setBoostsUsed(5 - Math.max(0, Math.min(5, remaining)))
    setBoostMsg(`+10 Support Points added to ${user.name}.`)
    fetchArtistRewards(id).then(setArtistRewards)
  }

  async function copySupportLink() {
    const url = publicProfileUrl(id)
    try {
      await navigator.clipboard.writeText(url)
      setCopied(url)
      setTimeout(() => setCopied(''), 2200)
    } catch (e) {
      window.prompt('Copy this support link:', url)
    }
  }

  const boostsLeft = Math.max(0, 5 - boostsUsed)
  const hasTipDetails = Boolean(artistRewards?.direct_tip_qr_url || artistRewards?.direct_tip_number)

  async function handleFollow() {
    if (followLoading) return
    setFollowLoading(true)
    const nextState = !isFollowing
    setIsFollowing(nextState)
    await toggleFollowUser(id, isFollowing)
    // Update local stats after follow/unfollow
    setStats(prev => ({
      ...prev,
      followers: nextState ? prev.followers + 1 : prev.followers - 1
    }))
    setFollowLoading(false)
  }

  async function handleBoost() {
    if (!myProfile || isBoosting) return
    if (myProfile.coins < 5) {
      alert('You need at least 5 coins to boost a musician!')
      return
    }

    const amount = prompt('How many coins do you want to spend? (1 coin = 1 recommend point)', '10')
    const coinAmount = parseInt(amount)

    if (isNaN(coinAmount) || coinAmount < 1) return
    if (coinAmount > myProfile.coins) {
      alert(`You only have ${myProfile.coins} coins.`)
      return
    }

    if (window.confirm(`Use ${coinAmount} coins to give ${coinAmount} Recommend Points to ${user.name}?`)) {
      setIsBoosting(true)
      const res = await givePointsToMatch(id, coinAmount)
      if (res.success) {
        alert('Boost sent successfully! 🚀')
        // Update local user points in UI if needed, though we show stats.likes usually.
        // Actually recommend_points is a separate field.
        if (user) {
          setUser(prev => ({ ...prev, points: (prev.points || 0) + coinAmount }))
        }
      } else {
        alert(res.error)
      }
      setIsBoosting(false)
    }
  }

  async function handleBlock() {
    if (window.confirm(`Block ${user.name}? This will hide them from your discovery and remove any existing matches.`)) {
      const res = await blockUser(id)
      if (res.success) navigate('/home')
      else alert(res.error)
    }
  }

  async function handleHireMe() {
    if (!myProfile) return
    const msg = prompt(`Send a hire request to ${user.name}:`, "Hi! I'd like to hire you for a project/gig.")
    if (msg === null) return
    const res = await sendHireRequest(id, msg)
    if (res.success) {
      alert(`Hire request sent to ${user.name}! 💼`)
    } else {
      alert(res.error)
    }
  }

  async function handleRequestItem(itemLabel) {
    if (!myProfile) return
    const msg = prompt(`Request "${itemLabel}" from ${user.name}:`, `Hi! I'd like to request "${itemLabel}". Here are my details: `)
    if (msg === null) return
    const res = await sendHireRequest(id, msg)
    if (res.success) {
      alert(`Request sent to ${user.name}! 💼 They'll reply via notifications.`)
    } else {
      alert(res.error)
    }
  }

  async function handleCollab() {
    if (!myProfile) return
    const msg = prompt(`Send a collaboration request to ${user.name}:`, "Hi! I'd love to collaborate on music with you.")
    if (msg === null) return
    const res = await sendCollabRequest(id, msg)
    if (res.success) {
      alert(`Collab request sent to ${user.name}! 🤝`)
    } else {
      alert(res.error)
    }
  }

  function togglePlay(sample) {
    if (playingId === sample.id) {
      audio.pause()
      setPlayingId(null)
    } else {
      audio.src = sample.url
      audio.play()
      setPlayingId(sample.id)
    }
  }

  if (loading) {
    return (
      <div className="app-screen">
        <div className="skeleton-ticket" style={{ height: 300 }} />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="app-screen empty-state">
        <h3>User not found</h3>
        <button className="btn btn-outline" onClick={() => navigate(-1)}>Go back</button>
      </div>
    )
  }

  return (
    <div className="app-screen">
      <div className="section-title">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn btn-ghost" onClick={() => navigate(-1)} style={{ padding: 4 }}>
            <ChevronLeft size={24} />
          </button>
          <h2>Musician Profile</h2>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className={`btn ${isFollowing ? 'btn-outline' : 'btn-primary'}`}
            style={{ padding: '8px 16px', fontSize: 13 }}
            onClick={handleFollow}
            disabled={followLoading}
          >
            {isFollowing ? <UserCheck size={14} /> : <UserPlus size={14} />}
            {isFollowing ? 'Following' : 'Follow'}
          </button>
          <ShareButton
            title={user?.name}
            text={`${user?.name} on Missing Sound — find your lineup!`}
            url={publicProfileUrl(id)}
          />
        </div>
      </div>

      <TicketCard musician={user} />

      <section className="support-card">
        <div className="support-card__head">
          <div>
            <span className="eyebrow">Ad-supported boost</span>
            <h3>Support {user.name}</h3>
          </div>
          <span className="support-card__points">
            <Sparkles size={13} />
            {Number(artistRewards?.season_points || 0).toLocaleString('en-PH')} pts
          </span>
        </div>

        <p className="support-card__hint">
          Watch a rewarded ad to add <strong>+10 in-app Support Points</strong>. Ads never pay cash directly.
        </p>

        <button
          className="btn btn-primary btn-block support-boost-btn"
          onClick={handleWatchAdBoost}
          disabled={boostLoading || boostsLeft === 0}
        >
          {boostLoading
            ? <><Loader2 size={16} className="spin" /> Loading ad…</>
            : <><Play size={16} /> Watch Ad (+10 Support Points)</>}
        </button>

        <div className="support-card__row">
          <span>{boostsLeft}/5 boosts left today</span>
          <span>Resets at midnight, PH time</span>
        </div>

        {boostMsg && <div className="support-card__msg">{boostMsg}</div>}

        <div className="support-card__actions">
          <button className="btn btn-outline" onClick={copySupportLink}>
            <Copy size={14} /> {copied ? 'Copied!' : 'Copy Support Link'}
          </button>
          <button className="btn btn-outline" onClick={() => setTipOpen(true)} disabled={!hasTipDetails}>
            <Gift size={14} /> Direct Fan Tip
          </button>
        </div>

        {!hasTipDetails && (
          <div className="support-card__hint" style={{ marginTop: 8 }}>
            Direct fan tips appear once this artist adds a Maya/GCash QR or number in Creator Rewards.
          </div>
        )}
      </section>

      {tipOpen && (
        <div className="season-modal-backdrop" role="dialog" aria-modal="true" aria-label="Direct fan tip" onClick={() => setTipOpen(false)}>
          <div className="season-modal" onClick={(e) => e.stopPropagation()}>
            <div className="season-modal__head">
              <div>
                <span className="eyebrow">Optional</span>
                <h3>Direct fan tip</h3>
              </div>
              <button className="season-modal__close" onClick={() => setTipOpen(false)} aria-label="Close tip modal">
                <X size={18} />
              </button>
            </div>
            <p className="support-card__hint">
              Send a tip directly to {user.name} using the details below. This happens outside Missing Sound,
              so the app does not process, hold, or guarantee these payments.
            </p>
            {artistRewards?.direct_tip_qr_url && (
              <img
                className="tip-qr"
                src={artistRewards.direct_tip_qr_url}
                alt={`${user.name} Maya or GCash QR code`}
              />
            )}
            {artistRewards?.direct_tip_number && (
              <div className="tip-number">
                <span>{artistRewards.direct_tip_number}</span>
                <button
                  className="btn btn-outline"
                  style={{ padding: '6px 12px', fontSize: 12 }}
                  onClick={async () => {
                    try { await navigator.clipboard.writeText(artistRewards.direct_tip_number) } catch (e) { /* ignore */ }
                    setCopied('tip')
                    setTimeout(() => setCopied(''), 2000)
                  }}
                >
                  <Copy size={13} /> {copied === 'tip' ? 'Copied!' : 'Copy'}
                </button>
              </div>
            )}
            <button className="btn btn-primary btn-block" onClick={() => setTipOpen(false)}>Done</button>
          </div>
        </div>
      )}

      {(user.musicalInfluences || []).filter(Boolean).length > 0 && (
        <section className="ticket-card" style={{ marginTop: 14 }}>
          <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 8 }}>Musical influences</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {user.musicalInfluences.filter(Boolean).slice(0, 3).map((artist, i) => <span className="chip selected" key={`${artist}-${i}`}>{artist}</span>)}
          </div>
        </section>
      )}

      <UserTopRatedSongs userId={user.id} />

      <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line)', borderRadius: 14, padding: '14px 16px', marginTop: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <Star size={18} color="var(--amber)" fill="var(--amber)" />
          <span style={{ fontWeight: 800, fontSize: 16 }}>
            {rating.count > 0 ? `${rating.avg.toFixed(1)} / 5` : 'No ratings yet'}
          </span>
          {rating.count > 0 && <span className="field-hint">({rating.count} gig review{rating.count === 1 ? '' : 's'})</span>}
        </div>
        {rating.reviews.slice(0, 3).map((r) => (
          <div key={r.id} style={{ display: 'flex', gap: 10, marginTop: 12 }}>
            <AvatarCircle url={r.reviewer?.avatar_url} name={r.reviewer?.name} size={26} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12 }}>
                <strong>{r.reviewer?.name}</strong>
                <span style={{ color: 'var(--amber)', marginLeft: 8 }}>{'★'.repeat(r.rating)}<span style={{ opacity: 0.25 }}>{'★'.repeat(5 - r.rating)}</span></span>
              </div>
              {r.comment && <div style={{ fontSize: 13, opacity: 0.85, marginTop: 2 }}>{r.comment}</div>}
            </div>
          </div>
        ))}
      </div>

      {user.openForClients && (
        <div style={{ background: 'rgba(76, 175, 80, 0.12)', border: '1px solid rgba(76, 175, 80, 0.45)', borderRadius: 14, padding: '10px 14px', marginTop: 14, fontSize: 13, fontWeight: 800, color: '#4CAF50', textAlign: 'center' }}>
          ✓ Open for clients — request work below
        </div>
      )}

      {(user.accountType === 'Producer' || user.accountType === 'Audio Engineer') && (user.services || []).length > 0 && (
        <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 16, padding: 16, marginTop: 14 }}>
          <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 10 }}>Services & rates</div>
          {(user.services || []).map((s, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'var(--bg-soft)', borderRadius: 10, padding: '10px 12px', marginBottom: 8 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>{s.title} {s.price ? <span style={{ color: 'var(--amber)' }}>· {s.price}</span> : null}</div>
                {s.desc ? <div style={{ fontSize: 12, opacity: 0.7, marginTop: 2 }}>{s.desc}</div> : null}
              </div>
              <button className="btn btn-outline" style={{ padding: '6px 12px', fontSize: 12, flexShrink: 0 }} onClick={() => handleRequestItem(s.title)}>
                Request
              </button>
            </div>
          ))}
        </div>
      )}

      {user.accountType === 'Songwriter' && (user.catalog || []).length > 0 && (
        <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 16, padding: 16, marginTop: 14 }}>
          <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 10 }}>Song catalog</div>
          {(user.catalog || []).map((s, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'var(--bg-soft)', borderRadius: 10, padding: '10px 12px', marginBottom: 8 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>{s.title} {s.price ? <span style={{ color: 'var(--amber)' }}>· {s.price}</span> : null}</div>
                <div style={{ fontSize: 12, opacity: 0.7, marginTop: 2 }}>{[s.genre, s.link].filter(Boolean).join(' · ')}</div>
              </div>
              <button className="btn btn-outline" style={{ padding: '6px 12px', fontSize: 12, flexShrink: 0 }} onClick={() => handleRequestItem(s.title)}>
                Request
              </button>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', gap: 10, marginTop: 14, marginBottom: 18 }}>
        <button
          className="btn btn-primary"
          style={{ flex: 1, height: 48, fontSize: 14, fontWeight: 800, borderRadius: 14, background: 'var(--amber)', color: '#000' }}
          onClick={handleHireMe}
        >
          <Briefcase size={18} /> Hire Me
        </button>
        <button
          className="btn btn-outline"
          style={{ flex: 1, height: 48, fontSize: 14, fontWeight: 800, borderRadius: 14, borderColor: 'var(--amber)', color: 'var(--amber)' }}
          onClick={handleCollab}
        >
          <Users2 size={18} /> Collab
        </button>
      </div>
      <button
        className="btn btn-outline btn-block"
        style={{ marginBottom: 18, borderColor: '#FFD700', color: '#FFD700' }}
        onClick={async () => {
          const balance = myProfile?.coins || 0
          const raw = window.prompt(`Tip ${user?.name} how many coins? (You have ${balance})`, '5')
          if (raw === null) return
          const amt = Math.floor(Number(raw))
          if (!(amt >= 1)) {
            alert('Enter at least 1 coin.')
            return
          }
          const res = await tipUser(id, amt)
          alert(res.error || `Sent ${amt} coin${amt === 1 ? '' : 's'}! 🪙`)
        }}
      >
        <Coins size={16} /> Tip this musician
      </button>
      {user?.gcashNumber && (
        <button
          className="btn btn-outline btn-block"
          style={{ marginBottom: 18, borderColor: '#007DFF', color: '#007DFF' }}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(user.gcashNumber)
              alert('GCash number copied. Send payment directly for gigs — agree on scope and price in chat first.')
            } catch (e) {
              window.prompt('GCash number (copy it):', user.gcashNumber)
            }
          }}
        >
          GCash: {user.gcashNumber} (tap to copy)
        </button>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 24, padding: '0 4px', alignItems: 'center' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--amber)' }}>{stats.followers}</div>
          <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.05em', opacity: 0.6 }}>Followers</div>
        </div>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--amber)' }}>{user.points || 0}</div>
          <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.05em', opacity: 0.6 }}>Points</div>
        </div>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--amber)' }}>{stats.likes}</div>
          <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.05em', opacity: 0.6 }}>Likes</div>
        </div>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--amber)' }}>{samples.length}</div>
          <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.05em', opacity: 0.6 }}>Posts</div>
        </div>
        <div style={{ gridColumn: 'span 2', display: 'flex', justifyContent: 'center' }}>
          <button
            className="btn btn-primary"
            style={{ padding: '8px 20px', fontSize: 13, background: 'linear-gradient(135deg, #FFD700, var(--amber))', border: 'none', borderRadius: 20 }}
            onClick={handleBoost}
            disabled={isBoosting}
          >
            <Rocket size={16} style={{ marginRight: 8 }} />
            Boost Musician
          </button>
        </div>
      </div>

      <button className="btn btn-danger-outline btn-block" style={{ marginTop: 20 }} onClick={handleBlock}>
        <ShieldAlert size={16} /> Block Musician
      </button>

      <div style={{ marginTop: 24 }}>
        <h3 style={{ fontSize: 20, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Music size={20} color="var(--amber)" />
          Audio Samples
        </h3>

        {samples.length === 0 ? (
          <p className="field-hint">No samples uploaded yet.</p>
        ) : (
          <div className="samples-list">
            {samples.map(sample => (
              <div
                key={sample.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '12px 16px',
                  background: 'rgba(255,255,255,0.05)',
                  borderRadius: 12,
                  marginBottom: 10
                }}
              >
                <button
                  className="btn btn-circle"
                  style={{ background: 'var(--amber)', color: '#000', width: 40, height: 40, padding: 0 }}
                  onClick={() => togglePlay(sample)}
                >
                  {playingId === sample.id ? <Pause size={20} /> : <Play size={20} fill="currentColor" />}
                </button>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {sample.name}
                  </div>
                  {sample.caption && (
                    <div style={{ fontSize: 13, opacity: 0.7, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {sample.caption}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
