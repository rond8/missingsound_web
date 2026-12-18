import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Users, Plus, Search, MapPin, Music, ChevronRight, X, Camera } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { GENRES, BAND_STATUSES } from '../data/options.js'

export default function Bands() {
  const navigate = useNavigate()
  const { fetchBands, createBand, profile } = useApp()

  const [bands, setBands] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [selectedGenre, setSelectedGenre] = useState('All')

  // Create Modal
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [name, setName] = useState('')
  const [bio, setBio] = useState('')
  const [genre, setGenre] = useState('Rock')
  const [status, setStatus] = useState('Looking for Members')
  const [location, setLocation] = useState(profile?.location || '')
  const [imageFile, setImageFile] = useState(null)
  const [imagePreview, setImagePreview] = useState(null)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    loadBands()
  }, [])

  async function loadBands() {
    setLoading(true)
    const data = await fetchBands()
    setBands(data)
    setLoading(false)
  }

  function handleImageSelect(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setImageFile(file)
    setImagePreview(URL.createObjectURL(file))
  }

  async function handleCreate(e) {
    e.preventDefault()
    if (!name.trim()) {
      setError('Band name is required')
      return
    }

    setCreating(true)
    setError('')
    const res = await createBand({ name, bio, genre, location, status, imageFile })
    setCreating(false)

    if (res.success) {
      setShowCreateModal(false)
      setName('')
      setBio('')
      setImageFile(null)
      setImagePreview(null)
      navigate(`/bands/${res.band.id}`)
    } else {
      setError(res.error)
    }
  }

  const filteredBands = bands.filter(b => {
    const matchesSearch = b.name.toLowerCase().includes(search.toLowerCase()) ||
                          b.location?.toLowerCase().includes(search.toLowerCase()) ||
                          b.bio?.toLowerCase().includes(search.toLowerCase())
    const matchesGenre = selectedGenre === 'All' || b.genre === selectedGenre
    return matchesSearch && matchesGenre
  })

  return (
    <div className="app-screen">
      <div className="section-title">
        <div>
          <span className="eyebrow">Lineups & Groups</span>
          <h2>Bands</h2>
        </div>
        <button
          className="btn btn-primary"
          style={{ padding: '8px 16px', fontSize: 13, fontWeight: 700 }}
          onClick={() => setShowCreateModal(true)}
        >
          <Plus size={16} /> Create Band
        </button>
      </div>

      <div style={{ marginBottom: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ position: 'relative' }}>
          <Search size={18} style={{ position: 'absolute', left: 16, top: '50%', transform: 'translateY(-50%)', opacity: 0.4 }} />
          <input
            className="field input"
            placeholder="Search bands by name or location..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ paddingLeft: 46, marginBottom: 0 }}
          />
        </div>

        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4, scrollbarWidth: 'none' }}>
          {['All', ...GENRES].map(g => (
            <button
              key={g}
              className={`chip${selectedGenre === g ? ' selected' : ''}`}
              onClick={() => setSelectedGenre(g)}
              style={{ whiteSpace: 'nowrap' }}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="empty-state">
          <div className="spinner" style={{ width: 40, height: 40 }} />
        </div>
      ) : filteredBands.length === 0 ? (
        <div className="empty-state">
          <Users size={48} style={{ opacity: 0.2, marginBottom: 16 }} />
          <h3>No bands found</h3>
          <p>Be the first to start a lineup!</p>
          <button className="btn btn-primary" style={{ marginTop: 12 }} onClick={() => setShowCreateModal(true)}>
            Create a Band
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {filteredBands.map(b => (
            <div
              key={b.id}
              onClick={() => navigate(`/bands/${b.id}`)}
              style={{
                background: 'var(--bg-elevated)',
                border: '1px solid var(--line-strong)',
                borderRadius: 20,
                padding: 16,
                display: 'flex',
                alignItems: 'center',
                gap: 16,
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                boxShadow: '0 4px 16px rgba(0,0,0,0.3)'
              }}
            >
              <div
                style={{
                  width: 70,
                  height: 70,
                  borderRadius: 16,
                  background: b.image_url ? `url(${b.image_url}) center/cover` : 'rgba(242, 169, 59, 0.15)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  border: '1px solid rgba(255,255,255,0.1)'
                }}
              >
                {!b.image_url && <Users size={32} color="var(--amber)" />}
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <span style={{ fontSize: 18, fontWeight: 900, color: 'var(--paper)' }}>
                    {b.name}
                  </span>
                  <span style={{
                    fontSize: 10,
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: 10,
                    background: b.status === 'Complete Lineup' ? 'rgba(76, 175, 80, 0.2)' : 'rgba(242, 169, 59, 0.2)',
                    color: b.status === 'Complete Lineup' ? '#4CAF50' : 'var(--amber)',
                    border: '1px solid ' + (b.status === 'Complete Lineup' ? 'rgba(76, 175, 80, 0.4)' : 'rgba(242, 169, 59, 0.4)'),
                    textTransform: 'uppercase'
                  }}>
                    {b.status || 'Looking for Members'}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, opacity: 0.7, marginBottom: 6 }}>
                  <span>{b.genre}</span>
                  <span>&middot;</span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <MapPin size={11} /> {b.location}
                  </span>
                </div>
                {b.bio && (
                  <div style={{ fontSize: 12, opacity: 0.8, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {b.bio}
                  </div>
                )}
                <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--amber)', fontWeight: 700 }}>
                  <Users size={12} /> {b.activeMembers?.length || 1} Member{(b.activeMembers?.length || 1) > 1 ? 's' : ''}
                </div>
              </div>

              <ChevronRight size={20} style={{ opacity: 0.4 }} />
            </div>
          ))}
        </div>
      )}

      {/* Create Band Modal */}
      {showCreateModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(6px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 24, padding: 24, width: '100%', maxWidth: 440, maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ fontSize: 22, fontWeight: 900 }}>Create New Band</h3>
              <button className="btn-ghost" onClick={() => setShowCreateModal(false)}><X size={20} /></button>
            </div>

            <form onSubmit={handleCreate}>
              <div className="field">
                <label>Band Photo</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div style={{ width: 64, height: 64, borderRadius: 16, background: imagePreview ? `url(${imagePreview}) center/cover` : 'rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px border var(--line)' }}>
                    {!imagePreview && <Users size={24} color="var(--amber)" />}
                  </div>
                  <label className="btn btn-outline" style={{ cursor: 'pointer', fontSize: 13, padding: '8px 14px' }}>
                    <Camera size={14} /> Choose Photo
                    <input type="file" accept="image/*" onChange={handleImageSelect} style={{ display: 'none' }} />
                  </label>
                </div>
              </div>

              <div className="field">
                <label>Band Name *</label>
                <input
                  required
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="E.g. Electric Soundwave"
                />
              </div>

              <div className="field">
                <label>Genre</label>
                <select value={genre} onChange={e => setGenre(e.target.value)} style={{ width: '100%', background: 'var(--bg-soft)', color: 'var(--paper)', borderRadius: 8, padding: '12px 14px', border: '1px solid var(--line-strong)' }}>
                  {GENRES.map(g => <option key={g} value={g} style={{ background: 'var(--bg-soft)' }}>{g}</option>)}
                </select>
              </div>

              <div className="field">
                <label>Band Status</label>
                <select value={status} onChange={e => setStatus(e.target.value)} style={{ width: '100%', background: 'var(--bg-soft)', color: 'var(--paper)', borderRadius: 8, padding: '12px 14px', border: '1px solid var(--line-strong)' }}>
                  {BAND_STATUSES.map(s => <option key={s} value={s} style={{ background: 'var(--bg-soft)' }}>{s}</option>)}
                </select>
              </div>

              <div className="field">
                <label>Location</label>
                <input
                  value={location}
                  onChange={e => setLocation(e.target.value)}
                  placeholder="E.g. Austin, TX"
                />
              </div>

              <div className="field">
                <label>Bio / Description</label>
                <textarea
                  value={bio}
                  onChange={e => setBio(e.target.value)}
                  placeholder="Tell us about the band, style, and goals..."
                  rows={3}
                />
              </div>

              {error && <p className="field-hint" style={{ color: 'var(--venue-red)', marginBottom: 12 }}>{error}</p>}

              <button type="submit" className="btn btn-primary btn-block" disabled={creating || !name.trim()}>
                {creating ? 'Creating...' : 'Form Band'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
