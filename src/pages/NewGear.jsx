import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Camera, X } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { supabase } from '../lib/supabaseClient'
import { GEAR_CATEGORIES, GEAR_CONDITIONS, GEAR_TYPES } from '../data/options.js'

export default function NewGear() {
  const navigate = useNavigate()
  const { session, profile, postGearListing } = useApp()
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState(GEAR_CATEGORIES[0])
  const [condition, setCondition] = useState(GEAR_CONDITIONS[2])
  const [listingType, setListingType] = useState('sell')
  const [price, setPrice] = useState('')
  const [tradeFor, setTradeFor] = useState('')
  const [location, setLocation] = useState(profile?.location || '')
  const [description, setDescription] = useState('')
  const [photo, setPhoto] = useState(null)
  const [photoUrl, setPhotoUrl] = useState(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  const needsPrice = listingType === 'sell' || listingType === 'either'
  const needsTrade = listingType === 'trade' || listingType === 'either'
  const canSubmit = title.trim().length >= 3
    && (!needsPrice || Number(price) > 0)
    && (listingType !== 'trade' || tradeFor.trim().length > 0)
    && description.trim().length >= 10

  function pickPhoto(e) {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file.')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Photo is too large (max 10MB).')
      return
    }
    if (photoUrl) URL.revokeObjectURL(photoUrl)
    setPhoto(file)
    setPhotoUrl(URL.createObjectURL(file))
    setError('')
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!canSubmit || pending) return
    setPending(true)
    setError('')
    try {
      let publicUrl = null
      if (photo) {
        const ext = (photo.name.split('.').pop() || 'jpg').toLowerCase()
        const path = `${session.user.id}/gear_${Date.now()}.${ext}`
        const { error: upErr } = await supabase.storage.from('samples').upload(path, photo)
        if (upErr) throw upErr
        const { data } = supabase.storage.from('samples').getPublicUrl(path)
        publicUrl = data.publicUrl
      }
      const id = await postGearListing({
        title: title.trim(),
        category,
        condition,
        listingType,
        price: needsPrice ? Math.round(Number(price)) : null,
        tradeFor: needsTrade ? tradeFor.trim() : '',
        location: location.trim(),
        description: description.trim(),
        photoUrl: publicUrl
      })
      if (!id) throw new Error('Could not post listing. Please try again.')
      navigate(`/gear/${id}`)
    } catch (err) {
      console.error(err)
      setError(err.message || 'Something went wrong.')
      setPending(false)
    }
  }

  return (
    <div className="app-screen">
      <span className="eyebrow">New listing</span>
      <h2 style={{ fontSize: 26, margin: '8px 0 20px' }}>List your gear</h2>

      <form onSubmit={handleSubmit}>
        <div className="field">
          <label>What are you listing?</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Fender Stratocaster MIM 2019" />
        </div>

        <div className="field">
          <label>Listing type</label>
          <div className="chip-select">
            {GEAR_TYPES.map((t) => (
              <button
                type="button"
                key={t.id}
                className={`chip${listingType === t.id ? ' selected' : ''}`}
                onClick={() => setListingType(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <label>Category</label>
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {GEAR_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>

        <div className="field">
          <label>Condition</label>
          <div className="chip-select">
            {GEAR_CONDITIONS.map((c) => (
              <button
                type="button"
                key={c}
                className={`chip${condition === c ? ' selected' : ''}`}
                onClick={() => setCondition(c)}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {needsPrice && (
          <div className="field">
            <label>Price (₱)</label>
            <input value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, ''))} placeholder="8500" inputMode="numeric" />
          </div>
        )}

        {needsTrade && (
          <div className="field">
            <label>Looking to trade for</label>
            <input value={tradeFor} onChange={(e) => setTradeFor(e.target.value)} placeholder="e.g. Telecaster, bass + cash" />
          </div>
        )}

        <div className="field">
          <label>Location (meet-up area)</label>
          <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Makati, Metro Manila" />
        </div>

        <div className="field">
          <label>Details (min 10 characters)</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Year, issues, upgrades, what's included, meet-up only…"
            rows={4}
          />
        </div>

        <div className="field">
          <label>Photo (optional but sells 10× faster)</label>
          {photoUrl ? (
            <div style={{ position: 'relative', borderRadius: 14, overflow: 'hidden', border: '1px solid var(--line-strong)' }}>
              <img src={photoUrl} alt="Gear preview" style={{ width: '100%', maxHeight: 280, objectFit: 'cover', display: 'block' }} />
              <button
                type="button"
                className="btn btn-ghost"
                style={{ position: 'absolute', top: 8, right: 8, background: 'rgba(0,0,0,.6)', borderRadius: '50%', padding: 8 }}
                onClick={() => { setPhoto(null); URL.revokeObjectURL(photoUrl); setPhotoUrl(null) }}
              >
                <X size={16} />
              </button>
            </div>
          ) : (
            <label className="btn btn-outline btn-block" style={{ cursor: 'pointer' }}>
              <Camera size={16} /> Choose photo
              <input type="file" accept="image/*" style={{ display: 'none' }} onChange={pickPhoto} />
            </label>
          )}
        </div>

        <button type="submit" className="btn btn-primary btn-block" disabled={!canSubmit || pending}>
          {pending ? 'Posting…' : 'Post listing'}
        </button>

        {error && <p className="field-hint" style={{ color: 'var(--venue-red)', marginTop: 10 }}>{error}</p>}
        <p className="field-hint" style={{ marginTop: 10, fontSize: 11 }}>
          No payments happen in the app — buyers contact you, you meet up, they test, they pay. Never ask for deposits.
        </p>
      </form>
    </div>
  )
}
