import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Camera, MapPin } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { INSTRUMENTS, GENRES, ACCOUNT_TYPES } from '../data/options.js'
import { consumePendingRedirect } from '../lib/appLinks.js'
import AvatarCircle from '../components/AvatarCircle.jsx'
import LoadingScreen from '../components/LoadingScreen.jsx'

const SWATCHES = ['#C1443C', '#3F6B63', '#F2A93B', '#8A5A44', '#B3122A']

function toggle(list, value) {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
}

// Per-account-type onboarding copy + field rules.
// All types save to the same `profiles` row, so no SQL change is needed.
const TYPE_CONFIG = {
  'Band Member': {
    heading: 'Join as a Band Member',
    sub: 'Find musicians to complete your lineup.',
    nameLabel: 'Your name',
    namePlaceholder: 'Rosa Delgado',
    showExperience: true,
    experienceLabel: 'Years playing',
    experiencePlaceholder: '6 years',
    showInstruments: true,
    instrumentsLabel: 'Instruments you play',
    requireInstruments: true,
    showLocation: true,
    showSocials: true,
    genresLabel: 'Genres you play',
    lookingForLabel: 'What are you looking for?',
    lookingForPlaceholder: 'A 3-piece band, gigging monthly',
    bioPlaceholder: 'What you play, how you play it, and what you\u2019re after.',
    submitLabel: 'Find my lineup'
  },
  'Solo Artist': {
    heading: 'Join as a Solo Artist',
    sub: 'Share your songs and hire players when you need them.',
    nameLabel: 'Artist / stage name',
    namePlaceholder: 'Rosa Delgado',
    showExperience: true,
    experienceLabel: 'Years performing',
    experiencePlaceholder: '4 years on stage',
    showInstruments: true,
    instrumentsLabel: 'Your main instruments',
    requireInstruments: true,
    showLocation: true,
    showSocials: true,
    genresLabel: 'Your genres',
    lookingForLabel: 'What are you looking for?',
    lookingForPlaceholder: 'Session guitarist, gigs, collaborators',
    bioPlaceholder: 'Your sound, your releases, and who you want to work with.',
    submitLabel: 'Start promoting'
  },
  Songwriter: {
    heading: 'Join as a Songwriter',
    sub: 'Pitch songs and connect with bands and producers.',
    nameLabel: 'Your name',
    namePlaceholder: 'Rosa Delgado',
    showExperience: true,
    experienceLabel: 'Years writing',
    experiencePlaceholder: '5 years writing songs',
    showInstruments: true,
    instrumentsLabel: 'Instruments you write with',
    requireInstruments: true,
    showLocation: true,
    showSocials: true,
    genresLabel: 'Genres you write',
    lookingForLabel: 'What are you looking for?',
    lookingForPlaceholder: 'A band to perform my songs, a producer',
    bioPlaceholder: 'What you write, credits, and what placements you want.',
    submitLabel: 'Pitch my songs'
  },
  Producer: {
    heading: 'Join as a Producer',
    sub: 'Offer beats, recording, and mixing to artists.',
    nameLabel: 'Producer / studio name',
    namePlaceholder: 'Delgado Beats',
    showExperience: true,
    experienceLabel: 'Years producing',
    experiencePlaceholder: '3 years, 50+ tracks',
    showInstruments: true,
    instrumentsLabel: 'Skills / instruments',
    requireInstruments: true,
    showLocation: true,
    showSocials: true,
    genresLabel: 'Genres you produce',
    lookingForLabel: 'What services do you offer?',
    lookingForPlaceholder: 'Beats, mixing, full production',
    bioPlaceholder: 'Your setup, rates style, and best work.',
    submitLabel: 'Offer my services'
  },
  'Audio Engineer': {
    heading: 'Join as an Audio Engineer',
    sub: 'Offer mixing, mastering, and live sound to artists.',
    nameLabel: 'Engineer / studio name',
    namePlaceholder: 'Delgado Sound',
    showExperience: true,
    experienceLabel: 'Years engineering',
    experiencePlaceholder: '4 years, 100+ mixes',
    showInstruments: true,
    instrumentsLabel: 'Skills / gear',
    requireInstruments: true,
    showLocation: true,
    showSocials: true,
    genresLabel: 'Genres you mix',
    lookingForLabel: 'What services do you offer?',
    lookingForPlaceholder: 'Mixing, mastering, live sound',
    bioPlaceholder: 'Your setup, rates style, and best work.',
    submitLabel: 'Offer my services'
  },
  'Audience / Listener': {
    heading: 'Join as a Listener',
    sub: 'Discover new artists and follow the feed.',
    nameLabel: 'Your name',
    namePlaceholder: 'Rosa Delgado',
    showExperience: false,
    experienceLabel: '',
    experiencePlaceholder: '',
    showInstruments: false,
    instrumentsLabel: '',
    requireInstruments: false,
    showLocation: false,
    showSocials: false,
    genresLabel: 'Genres you love',
    lookingForLabel: 'What do you want to discover?',
    lookingForPlaceholder: 'OPM, indie gigs near me',
    bioPlaceholder: 'Favorite artists, scenes you follow.',
    submitLabel: 'Explore music'
  }
}

export default function Onboarding() {
  const navigate = useNavigate()
  const { session, sessionLoading, profile, profileLoading, setProfile, uploadAvatarFile, redeemReferral } = useApp()

  const [accountType, setAccountType] = useState(() => localStorage.getItem('temp_account_type') || 'Band Member')
  const [name, setName] = useState('')
  const [location, setLocation] = useState('')
  const [coords, setCoords] = useState({ lat: null, lng: null })
  const [birthday, setBirthday] = useState(() => localStorage.getItem('temp_birthday') || '')
  const [experience, setExperience] = useState('')
  const [instruments, setInstruments] = useState([])
  const [genres, setGenres] = useState([])
  const [lookingFor, setLookingFor] = useState('')
  const [bio, setBio] = useState('')
  const [spotifyUrl, setSpotifyUrl] = useState('')
  const [facebookUrl, setFacebookUrl] = useState('')
  const [instagramUrl, setInstagramUrl] = useState('')
  const [youtubeUrl, setYoutubeUrl] = useState('')
  const [soundcloudUrl, setSoundcloudUrl] = useState('')
  const [avatarFile, setAvatarFile] = useState(null)
  const [avatarPreview, setAvatarPreview] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  if (sessionLoading || (session && profileLoading)) return <LoadingScreen />
  if (!sessionLoading && !session) return <Navigate to="/login" replace />
  if (!profileLoading && profile) return <Navigate to="/home" replace />

  const config = TYPE_CONFIG[accountType] || TYPE_CONFIG['Band Member']

  const needsInstruments = config.requireInstruments
  const canSubmit =
    name.trim() && (!config.showLocation || location.trim()) && birthday &&
    (!needsInstruments || instruments.length > 0) &&
    genres.length > 0 && lookingFor.trim()

  function handlePhotoChange(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setAvatarFile(file)
    setAvatarPreview(URL.createObjectURL(file))
  }

  function handleLocate() {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser')
      return
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords
        setCoords({ lat: latitude, lng: longitude })
        setLocation(`Lat: ${latitude.toFixed(2)}, Lng: ${longitude.toFixed(2)}`)

        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`)
          const data = await res.json()
          if (data.address) {
            const city = data.address.city || data.address.town || data.address.village || ''
            const state = data.address.state || ''
            if (city) setLocation(`${city}${state ? ', ' + state : ''}`)
          }
        } catch (e) { console.error(e) }
      },
      (err) => {
        alert('Could not get your location: ' + err.message)
      }
    )
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!canSubmit) return
    setSaving(true)
    setError('')

    let avatarUrl
    if (avatarFile) {
      const { url, error: uploadErr } = await uploadAvatarFile(avatarFile)
      if (uploadErr) {
        setSaving(false)
        setError('Photo upload failed: ' + uploadErr.message)
        return
      }
      avatarUrl = url
    }

    const { error: err } = await setProfile({
      accountType,
      name: name.trim(),
      location: location.trim() || 'Not specified',
      experience: experience.trim() || 'Not specified',
      instruments,
      genres,
      lookingFor: lookingFor.trim(),
      bio: bio.trim() || 'No bio yet.',
      swatch: SWATCHES[Math.floor(Math.random() * SWATCHES.length)],
      avatarUrl,
      birthday,
      latitude: coords.lat,
      longitude: coords.lng,
      spotifyUrl: spotifyUrl.trim(),
      facebookUrl: facebookUrl.trim(),
      instagramUrl: instagramUrl.trim(),
      youtubeUrl: youtubeUrl.trim(),
      soundcloudUrl: soundcloudUrl.trim()
    })
    setSaving(false)
    if (err) {
      setError(err.message)
      return
    }
    localStorage.removeItem('temp_birthday')
    localStorage.removeItem('temp_account_type')
    // Auto-redeem an invite code carried from a signup link (?ref=) — best effort
    const pendingRef = localStorage.getItem('pending_referral')
    localStorage.removeItem('pending_referral')
    if (pendingRef) {
      try { await redeemReferral(pendingRef) } catch (e) { console.error('Referral redeem failed', e) }
    }
    navigate(consumePendingRedirect() || '/home', { replace: true })
  }

  return (
    <div className="app-screen no-pad-bottom">
      <span className="eyebrow">Step 1 of 1 — {accountType}</span>
      <h2 style={{ fontSize: 30, margin: '8px 0 4px' }}>{config.heading}</h2>
      <p className="field-hint" style={{ marginBottom: 20 }}>{config.sub}</p>

      <form onSubmit={handleSubmit}>
        <div className="field">
          <label>Account Type</label>
          <div className="chip-select">
            {ACCOUNT_TYPES.map((type) => (
              <button
                type="button"
                key={type}
                className={`chip${accountType === type ? ' selected' : ''}`}
                onClick={() => setAccountType(type)}
              >
                {type}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <label>Profile photo (optional)</label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <AvatarCircle url={avatarPreview} name={name || '?'} swatch={SWATCHES[0]} size={64} />
            <label className="btn btn-outline" style={{ cursor: 'pointer', fontSize: 13, padding: '9px 14px' }}>
              <Camera size={14} />
              {avatarPreview ? 'Change photo' : 'Choose photo'}
              <input type="file" accept="image/*" onChange={handlePhotoChange} style={{ display: 'none' }} />
            </label>
          </div>
        </div>

        <div className="field">
          <label htmlFor="name">{config.nameLabel}</label>
          <input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder={config.namePlaceholder} />
        </div>

        {config.showLocation && (
          <div className="field">
            <label htmlFor="location">Location</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                id="location"
                style={{ flex: 1 }}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Austin, TX"
              />
              <button type="button" className="btn btn-outline" onClick={handleLocate} style={{ padding: '0 12px' }}>
                <MapPin size={18} />
              </button>
            </div>
          </div>
        )}

        <div className="field">
          <label htmlFor="birthday">Birthday</label>
          <div style={{ position: 'relative' }}>
            <input
              id="birthday"
              type="date"
              value={birthday}
              onChange={(e) => setBirthday(e.target.value)}
              style={{ width: '100%' }}
            />
          </div>
        </div>

        {config.showExperience && (
          <div className="field">
            <label htmlFor="experience">{config.experienceLabel}</label>
            <input
              id="experience"
              value={experience}
              onChange={(e) => setExperience(e.target.value)}
              placeholder={config.experiencePlaceholder}
            />
          </div>
        )}

        {config.showInstruments && (
          <div className="field">
            <label>{config.instrumentsLabel}</label>
            <div className="chip-select">
              {INSTRUMENTS.map((i, idx) => (
                <button
                  type="button"
                  key={i}
                  className={`chip${instruments.includes(i) ? ' selected' : ''}`}
                  onClick={() => setInstruments((prev) => toggle(prev, i))}
                  style={{ animationDelay: `${idx * 25}ms` }}
                >
                  {i}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="field">
          <label>{config.genresLabel}</label>
          <div className="chip-select">
            {GENRES.map((g, idx) => (
              <button
                type="button"
                key={g}
                className={`chip${genres.includes(g) ? ' selected' : ''}`}
                onClick={() => setGenres((prev) => toggle(prev, g))}
                style={{ animationDelay: `${idx * 20}ms` }}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <label htmlFor="lookingFor">{config.lookingForLabel}</label>
          <input
            id="lookingFor"
            value={lookingFor}
            onChange={(e) => setLookingFor(e.target.value)}
            placeholder={config.lookingForPlaceholder}
          />
        </div>

        <div className="field">
          <label htmlFor="bio">Bio</label>
          <textarea
            id="bio"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder={config.bioPlaceholder}
          />
        </div>

        {config.showSocials && (
          <>
            <div className="field">
              <label htmlFor="spotify">Spotify Profile / Link (optional)</label>
              <input
                id="spotify"
                value={spotifyUrl}
                onChange={(e) => setSpotifyUrl(e.target.value)}
                placeholder="https://open.spotify.com/artist/..."
              />
            </div>

            <div className="field">
              <label htmlFor="facebook">Facebook Link (optional)</label>
              <input
                id="facebook"
                value={facebookUrl}
                onChange={(e) => setFacebookUrl(e.target.value)}
                placeholder="https://facebook.com/..."
              />
            </div>

            <div className="field">
              <label htmlFor="instagram">Instagram Link (optional)</label>
              <input
                id="instagram"
                value={instagramUrl}
                onChange={(e) => setInstagramUrl(e.target.value)}
                placeholder="https://instagram.com/..."
              />
            </div>
          </>
        )}

        <button type="submit" className="btn btn-primary btn-block" disabled={!canSubmit || saving}>
          {saving ? 'Saving…' : config.submitLabel}
        </button>
        {error && (
          <p className="field-hint" style={{ color: 'var(--venue-red)', marginTop: 10 }}>
            {error}
          </p>
        )}
      </form>
    </div>
  )
}
