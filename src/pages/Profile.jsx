import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { LogOut, Pencil, Check, Camera, Music, MapPin, Calendar, Heart, Users, Coins, Trophy, Flame } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { INSTRUMENTS, GENRES, ACCOUNT_TYPES } from '../data/options.js'
import TicketCard from '../components/TicketCard.jsx'
import ShareButton from '../components/ShareButton.jsx'
import UserTopRatedSongs from '../components/songs/UserTopRatedSongs.jsx'
import { publicProfileUrl } from '../lib/appLinks.js'

function toggle(list, value) {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
}

export default function Profile() {
  const { profile, setProfile, signOut, session, uploadAvatar, fetchUserStats, userId, watchAdForCoins, collectDailyReward, myPracticeStreak, logPractice } = useApp()
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(profile)
  const [saving, setSaving] = useState(false)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [photoError, setPhotoError] = useState('')
  const [practiceLoading, setPracticeLoading] = useState(false)
  const [practiceMsg, setPracticeMsg] = useState('')
  const [stats, setStats] = useState({ followers: 0, likes: 0 })
  const [adLoading, setAdLoading] = useState(false)
  const [rewardLoading, setRewardLoading] = useState(false)
  const [timeLeft, setTimeLeft] = useState('')
  const [svcTitle, setSvcTitle] = useState('')
  const [svcPrice, setSvcPrice] = useState('')
  const [svcDesc, setSvcDesc] = useState('')
  const [songTitle, setSongTitle] = useState('')
  const [songGenre, setSongGenre] = useState('')
  const [songPrice, setSongPrice] = useState('')
  const [songLink, setSongLink] = useState('')

  useEffect(() => {
    if (userId) {
      fetchUserStats(userId).then(setStats)
    }
  }, [userId, fetchUserStats, profile?.points])

  useEffect(() => {
    const timer = setInterval(() => {
      if (!profile?.lastRewardAt) {
        setTimeLeft('')
        return
      }
      const now = new Date()
      const last = new Date(profile.lastRewardAt)
      const diff = now - last
      const wait = 24 * 60 * 60 * 1000

      if (diff < wait) {
        const remaining = wait - diff
        const h = Math.floor(remaining / 3600000)
        const m = Math.floor((remaining % 3600000) / 60000)
        const s = Math.floor((remaining % 60000) / 1000)
        setTimeLeft(`${h}h ${m}m ${s}s`)
      } else {
        setTimeLeft('')
      }
    }, 1000)
    return () => clearInterval(timer)
  }, [profile?.lastRewardAt])

  if (!profile) return null

  const streak = myPracticeStreak()
  const loggedToday = (() => {
    const d = new Date()
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    return (profile?.practiceDays || []).includes(key)
  })()

  async function handleLogPractice() {
    if (practiceLoading || loggedToday) return
    setPracticeLoading(true)
    const res = await logPractice()
    setPracticeLoading(false)
    if (res.error) setPracticeMsg(res.error)
    else if (res.already) setPracticeMsg('Already logged for today. Keep it up!')
    else setPracticeMsg(`Day ${res.streak} logged! +2 coins. 🔥`)
  }

  function startEdit() {
    setDraft(profile)
    setEditing(true)
  }

  async function save() {
    setSaving(true)
    await setProfile(draft)
    setSaving(false)
    setEditing(false)
  }

  async function handleSignOut() {
    if (window.confirm('Sign out of Missing Sound?')) {
      await signOut()
      navigate('/')
    }
  }

  async function handlePhotoChange(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadingPhoto(true)
    setPhotoError('')
    const { error } = await uploadAvatar(file)
    setUploadingPhoto(false)
    if (error) setPhotoError('Photo upload failed: ' + error.message)
  }

  if (editing) {
    return (
      <div className="app-screen">
        <h2 style={{ fontSize: 26, marginBottom: 18 }}>Edit profile</h2>

        <div className="field">
          <label>Name</label>
          <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        </div>

        <div className="field">
          <label>Account Type</label>
          <div className="chip-select">
            {ACCOUNT_TYPES.map((type) => (
              <button
                type="button"
                key={type}
                className={`chip${draft.accountType === type ? ' selected' : ''}`}
                onClick={() => setDraft({ ...draft, accountType: type })}
              >
                {type}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <label>Location</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              style={{ flex: 1 }}
              value={draft.location}
              onChange={(e) => setDraft({ ...draft, location: e.target.value })}
            />
            <button
              type="button"
              className="btn btn-outline"
              style={{ padding: '0 12px' }}
              onClick={() => {
                if (!navigator.geolocation) return
                navigator.geolocation.getCurrentPosition(async (pos) => {
                  const { latitude, longitude } = pos.coords
                  setDraft({ ...draft, latitude, longitude, location: `Lat: ${latitude.toFixed(2)}, Lng: ${longitude.toFixed(2)}` })
                })
              }}
            >
              <MapPin size={18} />
            </button>
          </div>
        </div>

        <div className="field">
          <label>Birthday</label>
          <input type="date" value={draft.birthday} onChange={(e) => setDraft({ ...draft, birthday: e.target.value })} />
        </div>

        <div className="field">
          <label>Years playing</label>
          <input value={draft.experience} onChange={(e) => setDraft({ ...draft, experience: e.target.value })} />
        </div>

        <div className="field">
          <label>Instruments</label>
          <div className="chip-select">
            {INSTRUMENTS.map((i) => (
              <button
                type="button"
                key={i}
                className={`chip${draft.instruments.includes(i) ? ' selected' : ''}`}
                onClick={() => setDraft({ ...draft, instruments: toggle(draft.instruments, i) })}
              >
                {i}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <label>Genres</label>
          <div className="chip-select">
            {GENRES.map((g) => (
              <button
                type="button"
                key={g}
                className={`chip${draft.genres.includes(g) ? ' selected' : ''}`}
                onClick={() => setDraft({ ...draft, genres: toggle(draft.genres, g) })}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <label>Musicians or singers who influence you (up to 3)</label>
          {[0, 1, 2].map((i) => (
            <input
              key={i}
              value={(draft.musicalInfluences || [])[i] || ''}
              onChange={(e) => {
                const influences = [...(draft.musicalInfluences || [])]
                influences[i] = e.target.value
                setDraft({ ...draft, musicalInfluences: influences.slice(0, 3) })
              }}
              placeholder={`Influence ${i + 1} (band, singer, or musician)`}
              style={{ marginBottom: 8 }}
              maxLength={80}
            />
          ))}
          <p className="field-hint">Share up to three artists who inspire your music.</p>
        </div>

        <div className="field">
          <label>Looking for</label>
          <input value={draft.lookingFor} onChange={(e) => setDraft({ ...draft, lookingFor: e.target.value })} />
        </div>

        <div className="field">
          <label>Bio</label>
          <textarea value={draft.bio} onChange={(e) => setDraft({ ...draft, bio: e.target.value })} />
        </div>

        <div className="field">
          <label>Client work</label>
          <button
            type="button"
            className={`chip${draft.openForClients ? ' selected' : ''}`}
            onClick={() => setDraft({ ...draft, openForClients: !draft.openForClients })}
          >
            {draft.openForClients ? 'Open for clients ✓' : 'Mark as open for clients'}
          </button>
          <p className="field-hint" style={{ marginTop: 6 }}>
            {(draft.accountType === 'Producer' || draft.accountType === 'Audio Engineer')
              ? `${draft.accountType}s open for clients appear in Discover filters and can be hired from their profile.`
              : draft.accountType === 'Songwriter'
                ? 'Songwriters open for clients can pitch their catalog from their profile.'
                : 'Turn this on if you want hire and collab requests for paid work.'}
          </p>
        </div>

        <div className="field">
          <label>GCash number (for gig payments)</label>
          <input
            value={draft.gcashNumber || ''}
            onChange={(e) => setDraft({ ...draft, gcashNumber: e.target.value.replace(/[^\d+ ]/g, '') })}
            placeholder="09xx xxx xxxx"
            inputMode="tel"
          />
          <p className="field-hint" style={{ marginTop: 6 }}>
            Shown on your profile so clients can pay you directly for gigs. Only share a number you're comfortable making public.
          </p>
        </div>

        {(draft.accountType === 'Producer' || draft.accountType === 'Audio Engineer') && (
          <div className="field">
            <label>Services & rates (what clients can hire you for)</label>
            {(draft.services || []).map((s, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--bg-soft)', borderRadius: 10, padding: '8px 10px', marginBottom: 8 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{s.title} {s.price ? <span style={{ color: 'var(--amber)' }}>· {s.price}</span> : null}</div>
                  {s.desc ? <div style={{ fontSize: 12, opacity: 0.7 }}>{s.desc}</div> : null}
                </div>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ color: 'var(--venue-red)', padding: 6 }}
                  onClick={() => setDraft({ ...draft, services: draft.services.filter((_, j) => j !== i) })}
                >
                  Remove
                </button>
              </div>
            ))}
            <input
              placeholder="Service (e.g. Full beat + mix)"
              value={svcTitle}
              onChange={(e) => setSvcTitle(e.target.value)}
              style={{ marginBottom: 8 }}
            />
            <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <input
                placeholder="Rate (e.g. ₱1,500)"
                value={svcPrice}
                onChange={(e) => setSvcPrice(e.target.value)}
                style={{ flex: 1, marginBottom: 0 }}
              />
            </div>
            <input
              placeholder="Short description (optional)"
              value={svcDesc}
              onChange={(e) => setSvcDesc(e.target.value)}
              style={{ marginBottom: 8 }}
            />
            <button
              type="button"
              className="btn btn-outline btn-block"
              disabled={!svcTitle.trim()}
              onClick={() => {
                setDraft({ ...draft, services: [...(draft.services || []), { title: svcTitle.trim(), price: svcPrice.trim(), desc: svcDesc.trim() }] })
                setSvcTitle('')
                setSvcPrice('')
                setSvcDesc('')
              }}
            >
              Add service
            </button>
          </div>
        )}

        {draft.accountType === 'Songwriter' && (
          <div className="field">
            <label>Song catalog (songs clients can request)</label>
            {(draft.catalog || []).map((s, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--bg-soft)', borderRadius: 10, padding: '8px 10px', marginBottom: 8 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{s.title} {s.price ? <span style={{ color: 'var(--amber)' }}>· {s.price}</span> : null}</div>
                  <div style={{ fontSize: 12, opacity: 0.7 }}>{[s.genre, s.link].filter(Boolean).join(' · ')}</div>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ color: 'var(--venue-red)', padding: 6 }}
                  onClick={() => setDraft({ ...draft, catalog: draft.catalog.filter((_, j) => j !== i) })}
                >
                  Remove
                </button>
              </div>
            ))}
            <input
              placeholder="Song title"
              value={songTitle}
              onChange={(e) => setSongTitle(e.target.value)}
              style={{ marginBottom: 8 }}
            />
            <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <input
                placeholder="Genre/mood (e.g. OPM ballad)"
                value={songGenre}
                onChange={(e) => setSongGenre(e.target.value)}
                style={{ flex: 1, marginBottom: 0 }}
              />
              <input
                placeholder="Price (e.g. ₱2,000)"
                value={songPrice}
                onChange={(e) => setSongPrice(e.target.value)}
                style={{ flex: 1, marginBottom: 0 }}
              />
            </div>
            <input
              placeholder="Demo link (optional)"
              value={songLink}
              onChange={(e) => setSongLink(e.target.value)}
              style={{ marginBottom: 8 }}
            />
            <button
              type="button"
              className="btn btn-outline btn-block"
              disabled={!songTitle.trim()}
              onClick={() => {
                setDraft({ ...draft, catalog: [...(draft.catalog || []), { title: songTitle.trim(), genre: songGenre.trim(), price: songPrice.trim(), link: songLink.trim() }] })
                setSongTitle('')
                setSongGenre('')
                setSongPrice('')
                setSongLink('')
              }}
            >
              Add song
            </button>
          </div>
        )}

        <div className="field">
          <label>Spotify Profile / Music Link</label>
          <input
            placeholder="https://open.spotify.com/artist/..."
            value={draft.spotifyUrl || ''}
            onChange={(e) => setDraft({ ...draft, spotifyUrl: e.target.value })}
          />
        </div>

        <div className="field">
          <label>Facebook Link</label>
          <input
            placeholder="https://facebook.com/..."
            value={draft.facebookUrl || ''}
            onChange={(e) => setDraft({ ...draft, facebookUrl: e.target.value })}
          />
        </div>

        <div className="field">
          <label>Instagram Link</label>
          <input
            placeholder="https://instagram.com/..."
            value={draft.instagramUrl || ''}
            onChange={(e) => setDraft({ ...draft, instagramUrl: e.target.value })}
          />
        </div>

        <div className="field">
          <label>YouTube Link</label>
          <input
            placeholder="https://youtube.com/..."
            value={draft.youtubeUrl || ''}
            onChange={(e) => setDraft({ ...draft, youtubeUrl: e.target.value })}
          />
        </div>

        <div className="field">
          <label>SoundCloud Link</label>
          <input
            placeholder="https://soundcloud.com/..."
            value={draft.soundcloudUrl || ''}
            onChange={(e) => setDraft({ ...draft, soundcloudUrl: e.target.value })}
          />
        </div>

        <button className="btn btn-primary btn-block" onClick={save} disabled={saving}>
          <Check size={16} />
          {saving ? 'Saving…' : 'Save changes'}
        </button>
        <button className="btn btn-outline btn-block" style={{ marginTop: 10 }} onClick={() => setEditing(false)}>
          Cancel
        </button>
      </div>
    )
  }

  return (
    <div className="app-screen">
      <div className="section-title">
        <div>
          <span className="eyebrow">Your ticket stub</span>
          <h2>Profile</h2>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-outline" onClick={startEdit}>
            <Pencil size={15} />
            Edit
          </button>
          {userId && (
            <ShareButton
              title={profile?.name}
              text={`${profile?.name} on Missing Sound — find your lineup!`}
              url={publicProfileUrl(userId)}
            />
          )}
        </div>
      </div>

      <TicketCard musician={profile} />

      <button className="pcx-shortcut" onClick={() => navigate('/cards')}>
        <span className="pcx-shortcut__icon">🎴</span>
        <span><strong>My Binder &amp; Daily Draw</strong><small>Scratch a free artist card every day</small></span>
        <span aria-hidden="true">›</span>
      </button>

      <section className="ticket-card" style={{ marginBottom: 16 }}>
        <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 8 }}>Musical influences</div>
        {(profile.musicalInfluences || []).filter(Boolean).length ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {profile.musicalInfluences.filter(Boolean).map((artist, i) => <span className="chip selected" key={`${artist}-${i}`}>{artist}</span>)}
          </div>
        ) : <div className="field-hint">Add up to three artists who inspire you in Edit profile.</div>}
        <button className="btn btn-outline" style={{ marginTop: 12 }} onClick={() => navigate('/favorite-artists')}>Vote for favorite bands & singers</button>
      </section>

      <UserTopRatedSongs userId={userId} isOwnProfile />

      <section className="ticket-card" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 48, height: 48, borderRadius: 14, flexShrink: 0,
            background: streak > 0 ? 'rgba(255,77,77,0.15)' : 'var(--bg-soft)',
            display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}>
            <Flame size={26} color={streak > 0 ? 'var(--amber)' : '#8a806a'} fill={streak > 0 ? 'var(--amber)' : 'none'} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: 15 }}>
              {streak > 0 ? `${streak}-day practice streak` : 'No practice streak yet'}
            </div>
            <div className="field-hint">{practiceMsg || 'Log each day you practice — +2 coins a day.'}</div>
          </div>
          <button
            className={`btn ${loggedToday ? 'btn-outline' : 'btn-primary'}`}
            style={{ padding: '10px 16px', fontSize: 13, flexShrink: 0 }}
            disabled={practiceLoading || loggedToday}
            onClick={handleLogPractice}
          >
            {practiceLoading ? '…' : loggedToday ? 'Logged ✓' : 'Log today'}
          </button>
        </div>
      </section>

      <button
        className="btn btn-outline btn-block"
        style={{ marginBottom: 16 }}
        onClick={() => navigate('/creator-rewards')}
      >
        <Trophy size={16} />
        Creator Rewards
      </button>

      {profile.openForClients && (
        <div style={{ background: 'rgba(76, 175, 80, 0.1)', border: '1px solid rgba(76, 175, 80, 0.4)', borderRadius: 14, padding: '10px 14px', marginBottom: 16, fontSize: 13, fontWeight: 700, color: '#4CAF50', textAlign: 'center' }}>
          ✓ Open for clients — people can hire you from your profile
        </div>
      )}

      {(profile.accountType === 'Producer' || profile.accountType === 'Songwriter' || profile.accountType === 'Audio Engineer') && (
        <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 16, padding: 16, marginBottom: 16 }}>
          <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 8 }}>How you get clients here</div>
          <div style={{ fontSize: 12, opacity: 0.8, lineHeight: 1.7 }}>
            {(profile.accountType === 'Producer' || profile.accountType === 'Audio Engineer') ? (
              <>1. Post beats & mixes to the <strong>feed</strong> so buyers hear you.<br />2. Keep <strong>services & rates</strong> below up to date.<br />3. Turn on <strong>open for clients</strong> to appear in Discover filters.<br />4. Answer <strong>hire requests</strong> in Notifications fast.</>
            ) : (
              <>1. Post demos & lyrics to the <strong>feed</strong> so artists find you.<br />2. List songs in your <strong>catalog</strong> with demo links.<br />3. Turn on <strong>open for clients</strong> to appear in Discover filters.<br />4. Answer <strong>hire requests</strong> in Notifications fast.</>
            )}
          </div>
        </div>
      )}

      {(profile.accountType === 'Producer' || profile.accountType === 'Audio Engineer') && (profile.services || []).length > 0 && (
        <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 16, padding: 16, marginBottom: 16 }}>
          <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 10 }}>My services & rates</div>
          {(profile.services || []).map((s, i) => (
            <div key={i} style={{ background: 'var(--bg-soft)', borderRadius: 10, padding: '10px 12px', marginBottom: 8 }}>
              <div style={{ fontWeight: 700, fontSize: 13 }}>{s.title} {s.price ? <span style={{ color: 'var(--amber)' }}>· {s.price}</span> : null}</div>
              {s.desc ? <div style={{ fontSize: 12, opacity: 0.7, marginTop: 2 }}>{s.desc}</div> : null}
            </div>
          ))}
        </div>
      )}

      {profile.accountType === 'Songwriter' && (profile.catalog || []).length > 0 && (
        <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 16, padding: 16, marginBottom: 16 }}>
          <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 10 }}>My song catalog</div>
          {(profile.catalog || []).map((s, i) => (
            <div key={i} style={{ background: 'var(--bg-soft)', borderRadius: 10, padding: '10px 12px', marginBottom: 8 }}>
              <div style={{ fontWeight: 700, fontSize: 13 }}>{s.title} {s.price ? <span style={{ color: 'var(--amber)' }}>· {s.price}</span> : null}</div>
              <div style={{ fontSize: 12, opacity: 0.7, marginTop: 2 }}>{[s.genre, s.link].filter(Boolean).join(' · ')}</div>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, margin: '0 0 24px' }}>
        <div style={{ background: 'var(--bg-soft)', padding: '12px', borderRadius: '12px', border: '1px solid var(--line)', textAlign: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--amber)', justifyContent: 'center', marginBottom: 2 }}>
            <Users size={14} />
            <span style={{ fontSize: 16, fontWeight: 700 }}>{stats.followers}</span>
          </div>
          <div style={{ fontSize: 9, textTransform: 'uppercase', letterSpacing: '0.05em', opacity: 0.6 }}>Followers</div>
        </div>
        <div style={{ background: 'var(--bg-soft)', padding: '12px', borderRadius: '12px', border: '1px solid var(--line)', textAlign: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--amber)', justifyContent: 'center', marginBottom: 2 }}>
            <Heart size={14} />
            <span style={{ fontSize: 16, fontWeight: 700 }}>{stats.likes}</span>
          </div>
          <div style={{ fontSize: 9, textTransform: 'uppercase', letterSpacing: '0.05em', opacity: 0.6 }}>Likes</div>
        </div>
        <div style={{ background: 'var(--bg-soft)', padding: '12px', borderRadius: '12px', border: '1px solid var(--line)', textAlign: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--amber)', justifyContent: 'center', marginBottom: 2 }}>
            <Trophy size={14} />
            <span style={{ fontSize: 16, fontWeight: 700 }}>{profile.points}</span>
          </div>
          <div style={{ fontSize: 9, textTransform: 'uppercase', letterSpacing: '0.05em', opacity: 0.6 }}>Points</div>
        </div>
        <div style={{ background: 'var(--bg-soft)', padding: '12px', borderRadius: '12px', border: '1px solid var(--line)', textAlign: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#FFD700', justifyContent: 'center', marginBottom: 2 }}>
            <Coins size={14} />
            <span style={{ fontSize: 16, fontWeight: 700 }}>{profile.coins}</span>
          </div>
          <div style={{ fontSize: 9, textTransform: 'uppercase', letterSpacing: '0.05em', opacity: 0.6 }}>Coins</div>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', marginTop: -6, marginBottom: 20 }}>
        <label className="btn btn-outline" style={{ cursor: 'pointer', fontSize: 13, padding: '9px 14px' }}>
          <Camera size={14} />
          {uploadingPhoto ? 'Uploading…' : profile.avatarUrl ? 'Change photo' : 'Add photo'}
          <input
            type="file"
            accept="image/*"
            onChange={handlePhotoChange}
            disabled={uploadingPhoto}
            style={{ display: 'none' }}
          />
        </label>
      </div>
      {photoError && (
        <p className="field-hint" style={{ color: 'var(--venue-red)', textAlign: 'center', marginTop: -14, marginBottom: 20 }}>
          {photoError}
        </p>
      )}
      <p className="field-hint" style={{ marginBottom: 16 }}>
        Signed in as {session?.user?.email}
      </p>

      <button
        className="btn btn-block"
        style={{
          marginBottom: 12,
          background: timeLeft ? 'var(--bg-soft)' : 'var(--amber)',
          color: timeLeft ? 'var(--paper)' : '#000',
          border: timeLeft ? '1px solid var(--line)' : 'none',
          opacity: rewardLoading ? 0.7 : 1
        }}
        onClick={async () => {
          if (timeLeft) return
          setRewardLoading(true)
          const res = await collectDailyReward()
          setRewardLoading(false)
          if (res.error) alert(res.error)
        }}
        disabled={rewardLoading}
      >
        <Trophy size={16} />
        {rewardLoading ? 'Claiming...' : timeLeft ? `Reward in ${timeLeft}` : 'Claim Daily Reward (+5 Coins)'}
      </button>

      <button
        className="btn btn-outline btn-block"
        style={{ marginBottom: 12, borderColor: '#FFD700', color: '#FFD700' }}
        onClick={async () => {
          setAdLoading(true)
          const res = await watchAdForCoins()
          setAdLoading(false)
          if (res.error) alert(res.error)
        }}
        disabled={adLoading}
      >
        <Coins size={16} />
        {adLoading ? 'Loading Ad...' : 'Earn 5 Coins (Watch Ad)'}
      </button>

      <button
        className="btn btn-outline btn-block"
        style={{ marginBottom: 12 }}
        onClick={() => navigate('/samples')}
      >
        <Music size={16} />
        Manage audio samples
      </button>

      <button className="btn btn-danger-outline btn-block" onClick={handleSignOut}>
        <LogOut size={16} />
        Sign out
      </button>
    </div>
  )
}
