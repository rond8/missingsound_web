import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ChevronLeft, Users, MapPin, Plus, Trash2, Check, X, Shield, Search, Pencil, Camera, Send, MessageSquare, ListMusic, CalendarDays } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { supabase } from '../lib/supabaseClient.js'
import AvatarCircle from '../components/AvatarCircle.jsx'
import { BAND_STATUSES, GENRES } from '../data/options.js'

function nextTwoWeeks() {
  const days = []
  const now = new Date()
  for (let i = 0; i < 14; i++) {
    const d = new Date(now)
    d.setDate(now.getDate() + i)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    days.push({
      key,
      dow: d.toLocaleDateString([], { weekday: 'short' }),
      num: d.getDate(),
      month: d.toLocaleDateString([], { month: 'short' })
    })
  }
  return days
}

export default function BandDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { fetchBandById, inviteBandMember, respondToBandInvite, removeBandMember, updateBandMemberRole, updateBand, updateBandStatus, fetchBandMessages, sendBandMessage, userId, musicians, fetchSetlist, addSetlistSong, deleteSetlistSong, fetchBandAvailability, setAvailability } = useApp()

  const [band, setBand] = useState(null)
  const [loading, setLoading] = useState(true)

  // Invite Modal
  const [showInviteModal, setShowInviteModal] = useState(false)
  const [targetUserId, setTargetUserId] = useState('')
  const [role, setRole] = useState('Member')
  const [searchMusician, setSearchMusician] = useState('')
  const [inviting, setInviting] = useState(false)
  const [error, setError] = useState('')

  // Edit role (per member)
  const [editingRoleFor, setEditingRoleFor] = useState(null)
  const [roleDraft, setRoleDraft] = useState('')
  const [savingRole, setSavingRole] = useState(false)

  // Edit band modal (leader)
  const [showEditModal, setShowEditModal] = useState(false)
  const [editName, setEditName] = useState('')
  const [editBio, setEditBio] = useState('')
  const [editGenre, setEditGenre] = useState('Rock')
  const [editLocation, setEditLocation] = useState('')
  const [editStatus, setEditStatus] = useState('Looking for Members')
  const [editImageFile, setEditImageFile] = useState(null)
  const [editImagePreview, setEditImagePreview] = useState(null)
  const [savingBand, setSavingBand] = useState(false)
  const [editError, setEditError] = useState('')

  // Band group chat
  const [bandMessages, setBandMessages] = useState([])
  const [newBandMessage, setNewBandMessage] = useState('')
  const [loadingBandChat, setLoadingBandChat] = useState(false)
  const [sendingBandChat, setSendingBandChat] = useState(false)

  // Setlist
  const [setlist, setSetlist] = useState([])
  const [songTitle, setSongTitle] = useState('')
  const [songArtist, setSongArtist] = useState('')
  const [songKey, setSongKey] = useState('')
  const [addingSong, setAddingSong] = useState(false)

  // Availability (next 14 days)
  const [availability, setAvailabilityMap] = useState({})
  const fortnight = nextTwoWeeks()

  useEffect(() => {
    loadBand()
  }, [id])

  async function loadBand() {
    setLoading(true)
    const data = await fetchBandById(id)
    setBand(data)
    setLoading(false)
  }

  const isLeader = band && band.created_by === userId
  const myMemberRecord = band?.members?.find(m => m.user_id === userId)
  const isPendingInvite = myMemberRecord?.status === 'pending'
  const isActiveMember = myMemberRecord?.status === 'active'

  // Load setlist + availability for members
  useEffect(() => {
    if (!id || !isActiveMember) return
    fetchSetlist(id).then(setSetlist)
    fetchBandAvailability(id).then(setAvailabilityMap)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isActiveMember])

  async function handleAddSong(e) {
    e.preventDefault()
    if (!songTitle.trim() || addingSong) return
    setAddingSong(true)
    const res = await addSetlistSong(id, { title: songTitle, artist: songArtist, songKey, notes: '' })
    setAddingSong(false)
    if (res.error) {
      setError(res.error)
      return
    }
    setSongTitle('')
    setSongArtist('')
    setSongKey('')
    fetchSetlist(id).then(setSetlist)
  }

  async function handleDeleteSong(songId) {
    if (!window.confirm('Remove this song from the setlist?')) return
    const res = await deleteSetlistSong(songId)
    if (!res.error) setSetlist((prev) => prev.filter((s) => s.id !== songId))
  }

  async function handleToggleDay(day) {
    const mine = availability[userId] || {}
    const next = mine[day] === 'busy' ? 'free' : 'busy'
    const res = await setAvailability(id, day, next)
    if (!res.error) {
      setAvailabilityMap((prev) => ({
        ...prev,
        [userId]: { ...(prev[userId] || {}), [day]: next }
      }))
    }
  }

  // Load + subscribe to this band's group chat once membership is known
  useEffect(() => {
    if (!id || !isActiveMember) return
    let cancelled = false
    setLoadingBandChat(true)
    fetchBandMessages(id).then((data) => {
      if (!cancelled) {
        setBandMessages(data)
        setLoadingBandChat(false)
      }
    })

    const channel = supabase
      .channel(`band_chat:${id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'band_messages', filter: `band_id=eq.${id}` },
        async (payload) => {
          const { data } = await supabase
            .from('band_messages')
            .select('*, profiles:sender_id(name, avatar_url, swatch)')
            .eq('id', payload.new.id)
            .single()
          if (data) {
            const msg = {
              ...data,
              author: data.profiles ? { name: data.profiles.name, avatarUrl: data.profiles.avatar_url, swatch: data.profiles.swatch } : null
            }
            setBandMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]))
          }
        }
      )
      .subscribe()

    return () => {
      cancelled = true
      supabase.removeChannel(channel)
    }
  }, [id, isActiveMember])

  async function handleSendBandMessage(e) {
    e.preventDefault()
    if (!newBandMessage.trim() || sendingBandChat) return
    setSendingBandChat(true)
    const res = await sendBandMessage(id, newBandMessage)
    if (res.success) {
      setNewBandMessage('')
      if (res.message) {
        const { data } = await supabase
          .from('band_messages')
          .select('*, profiles:sender_id(name, avatar_url, swatch)')
          .eq('id', res.message.id)
          .single()
        if (data) {
          const msg = {
            ...data,
            author: data.profiles ? { name: data.profiles.name, avatarUrl: data.profiles.avatar_url, swatch: data.profiles.swatch } : null
          }
          setBandMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]))
        }
      }
    } else {
      alert(res.error)
    }
    setSendingBandChat(false)
  }

  async function handleInvite(e) {
    e.preventDefault()
    if (!targetUserId) {
      setError('Please select a musician')
      return
    }
    if (!role.trim()) {
      setError('Please specify a role in the band')
      return
    }

    setInviting(true)
    setError('')
    const res = await inviteBandMember(id, targetUserId, role)
    setInviting(false)

    if (res.success) {
      setShowInviteModal(false)
      setTargetUserId('')
      setRole('Member')
      setSearchMusician('')
      alert('Invitation sent!')
      loadBand()
    } else {
      setError(res.error)
    }
  }

  async function handleAccept() {
    const res = await respondToBandInvite(id, true)
    if (res.success) {
      alert(`Joined ${band.name}! 🎸`)
      loadBand()
    } else {
      alert(res.error)
    }
  }

  async function handleDecline() {
    const res = await respondToBandInvite(id, false)
    if (res.success) {
      alert('Invitation declined.')
      loadBand()
    } else {
      alert(res.error)
    }
  }

  async function handleRemove(memberUserId) {
    if (!window.confirm('Remove this member from the band?')) return
    const res = await removeBandMember(id, memberUserId)
    if (res.success) {
      loadBand()
    } else {
      alert(res.error)
    }
  }

  async function handleStatusChange(newStatus) {
    const res = await updateBandStatus(id, newStatus)
    if (res.success) {
      setBand(prev => ({ ...prev, status: newStatus }))
    } else {
      alert(res.error)
    }
  }

  function startEditRole(member) {
    setEditingRoleFor(member.user_id)
    setRoleDraft(member.role || 'Member')
  }

  async function handleSaveRole(memberUserId) {
    if (!roleDraft.trim()) {
      alert('Role cannot be empty')
      return
    }
    setSavingRole(true)
    const res = await updateBandMemberRole(id, memberUserId, roleDraft)
    setSavingRole(false)
    if (res.success) {
      setEditingRoleFor(null)
      setRoleDraft('')
      loadBand()
    } else {
      alert(res.error)
    }
  }

  function openEditBand() {
    setEditName(band.name || '')
    setEditBio(band.bio || '')
    setEditGenre(band.genre || 'Rock')
    setEditLocation(band.location || '')
    setEditStatus(band.status || 'Looking for Members')
    setEditImageFile(null)
    setEditImagePreview(band.image_url || null)
    setEditError('')
    setShowEditModal(true)
  }

  function handleEditImageSelect(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setEditImageFile(file)
    setEditImagePreview(URL.createObjectURL(file))
  }

  async function handleSaveBand(e) {
    e.preventDefault()
    if (!editName.trim()) {
      setEditError('Band name is required')
      return
    }
    setSavingBand(true)
    setEditError('')
    const res = await updateBand(id, {
      name: editName,
      bio: editBio,
      genre: editGenre,
      location: editLocation,
      status: editStatus
    }, editImageFile)
    setSavingBand(false)
    if (res.success) {
      setShowEditModal(false)
      loadBand()
    } else {
      setEditError(res.error)
    }
  }

  const filteredMusicians = musicians.filter(m =>
    m.id !== userId &&
    !band?.members?.some(bm => bm.user_id === m.id) &&
    (m.name.toLowerCase().includes(searchMusician.toLowerCase()) || m.instruments?.join(' ').toLowerCase().includes(searchMusician.toLowerCase()))
  )

  if (loading) {
    return (
      <div className="app-screen">
        <div className="empty-state">
          <div className="spinner" style={{ width: 40, height: 40 }} />
        </div>
      </div>
    )
  }

  if (!band) {
    return (
      <div className="app-screen empty-state">
        <h3>Band not found</h3>
        <button className="btn btn-outline" onClick={() => navigate('/bands')}>Back to Bands</button>
      </div>
    )
  }

  const activeMembers = band.members?.filter(m => m.status === 'active') || []
  const pendingMembers = band.members?.filter(m => m.status === 'pending') || []

  return (
    <div className="app-screen">
      <div className="section-title">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn btn-ghost" onClick={() => navigate('/bands')} style={{ padding: 4 }}>
            <ChevronLeft size={24} />
          </button>
          <h2>Band Lineup</h2>
        </div>
        {isLeader && (
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className="btn btn-outline"
              style={{ padding: '8px 16px', fontSize: 13 }}
              onClick={openEditBand}
            >
              <Pencil size={16} /> Edit Band
            </button>
            <button
              className="btn btn-primary"
              style={{ padding: '8px 16px', fontSize: 13 }}
              onClick={() => setShowInviteModal(true)}
            >
              <Plus size={16} /> Invite Member
            </button>
          </div>
        )}
      </div>

      {isPendingInvite && (
        <div
          style={{
            background: 'rgba(242, 169, 59, 0.15)',
            border: '2px solid var(--amber)',
            borderRadius: 16,
            padding: 16,
            marginBottom: 20,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12
          }}
        >
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Band Invitation</div>
            <div style={{ fontSize: 13, opacity: 0.85 }}>
              You've been invited as <strong>{myMemberRecord.role}</strong>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-primary" style={{ padding: '6px 14px', fontSize: 12, fontWeight: 700 }} onClick={handleAccept}>
              <Check size={14} /> Accept
            </button>
            <button className="btn btn-outline" style={{ padding: '6px 14px', fontSize: 12, fontWeight: 700 }} onClick={handleDecline}>
              <X size={14} /> Decline
            </button>
          </div>
        </div>
      )}

      {/* Band Profile Banner */}
      <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 24, padding: 24, marginBottom: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div
            style={{
              width: 90,
              height: 90,
              borderRadius: 20,
              background: band.image_url ? `url(${band.image_url}) center/cover` : 'rgba(242, 169, 59, 0.15)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              border: '2px solid var(--amber)'
            }}
          >
            {!band.image_url && <Users size={40} color="var(--amber)" />}
          </div>
          <div>
            <h2 style={{ fontSize: 28, fontWeight: 900, marginBottom: 4 }}>{band.name}</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, opacity: 0.7, marginBottom: 8 }}>
              <span>{band.genre}</span>
              <span>&middot;</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <MapPin size={12} /> {band.location}
              </span>
            </div>

            {isLeader ? (
              <select
                value={band.status || 'Looking for Members'}
                onChange={(e) => handleStatusChange(e.target.value)}
                style={{
                  background: 'var(--bg-soft)',
                  color: 'var(--amber)',
                  fontWeight: 800,
                  fontSize: 12,
                  border: '1px solid var(--amber)',
                  borderRadius: 12,
                  padding: '4px 10px',
                  cursor: 'pointer'
                }}
              >
                {BAND_STATUSES.map(s => <option key={s} value={s} style={{ background: 'var(--bg-soft)', color: 'var(--paper)' }}>{s}</option>)}
              </select>
            ) : (
              <span style={{
                fontSize: 11,
                fontWeight: 800,
                padding: '3px 10px',
                borderRadius: 12,
                background: band.status === 'Complete Lineup' ? 'rgba(76, 175, 80, 0.2)' : 'rgba(242, 169, 59, 0.2)',
                color: band.status === 'Complete Lineup' ? '#4CAF50' : 'var(--amber)',
                border: '1px solid ' + (band.status === 'Complete Lineup' ? 'rgba(76, 175, 80, 0.4)' : 'rgba(242, 169, 59, 0.4)'),
                textTransform: 'uppercase'
              }}>
                {band.status || 'Looking for Members'}
              </span>
            )}
          </div>
        </div>

        {band.bio && (
          <p style={{ marginTop: 16, fontSize: 14, opacity: 0.85, lineHeight: 1.5 }}>
            {band.bio}
          </p>
        )}
      </div>

      {/* Lineup Members */}
      <div style={{ marginBottom: 24 }}>
        <h3 style={{ fontSize: 20, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Users size={20} color="var(--amber)" />
          Active Lineup ({activeMembers.length})
        </h3>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {activeMembers.map(m => (
            <div
              key={m.id}
              onClick={() => navigate(`/profile/${m.user_id}`)}
              style={{
                background: 'var(--bg-soft)',
                borderRadius: 16,
                padding: '12px 16px',
                border: '1px solid var(--line)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                cursor: 'pointer'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <AvatarCircle url={m.profile?.avatarUrl} name={m.profile?.name} swatch={m.profile?.swatch} size={44} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{m.profile?.name}</div>
                  {isLeader && editingRoleFor === m.user_id ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }} onClick={(e) => e.stopPropagation()}>
                      <input
                        value={roleDraft}
                        onChange={(e) => setRoleDraft(e.target.value)}
                        placeholder="Role in band"
                        style={{ fontSize: 12, padding: '4px 8px', borderRadius: 8, border: '1px solid var(--amber)', background: 'var(--bg-soft)', color: 'var(--paper)', width: 140 }}
                      />
                      <button
                        className="btn btn-ghost"
                        style={{ color: 'var(--amber)', padding: 4 }}
                        disabled={savingRole}
                        onClick={(e) => { e.stopPropagation(); handleSaveRole(m.user_id) }}
                      >
                        <Check size={16} />
                      </button>
                      <button
                        className="btn btn-ghost"
                        style={{ padding: 4 }}
                        onClick={(e) => { e.stopPropagation(); setEditingRoleFor(null) }}
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ) : (
                    <div style={{ fontSize: 12, color: 'var(--amber)', fontWeight: 600, marginTop: 2, display: 'flex', alignItems: 'center', gap: 6 }}>
                      {m.role}
                      {isLeader && (
                        <button
                          className="btn btn-ghost"
                          style={{ padding: 2, color: 'var(--amber)', opacity: 0.7 }}
                          title="Edit role"
                          onClick={(e) => { e.stopPropagation(); startEditRole(m) }}
                        >
                          <Pencil size={12} />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {isLeader && m.user_id !== userId && (
                <button
                  className="btn btn-ghost"
                  style={{ color: 'var(--venue-red)', padding: 8 }}
                  onClick={(e) => {
                    e.stopPropagation()
                    handleRemove(m.user_id)
                  }}
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Pending Invitations */}
      {isLeader && pendingMembers.length > 0 && (
        <div style={{ marginBottom: 24 }}>
          <h3 style={{ fontSize: 18, marginBottom: 14, opacity: 0.7 }}>
            Pending Invitations ({pendingMembers.length})
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {pendingMembers.map(m => (
              <div
                key={m.id}
                style={{
                  background: 'rgba(255,255,255,0.03)',
                  borderRadius: 16,
                  padding: '12px 16px',
                  border: '1px dashed var(--line)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <AvatarCircle url={m.profile?.avatarUrl} name={m.profile?.name} swatch={m.profile?.swatch} size={38} />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{m.profile?.name}</div>
                    <div style={{ fontSize: 12, opacity: 0.6 }}>Role: {m.role} &middot; Pending response</div>
                  </div>
                </div>
                <button
                  className="btn btn-ghost"
                  style={{ color: 'var(--venue-red)', padding: 6 }}
                  onClick={() => handleRemove(m.user_id)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Setlist (members only) */}
      {isActiveMember && (
        <div style={{ marginBottom: 24 }}>
          <h3 style={{ fontSize: 20, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
            <ListMusic size={20} color="var(--amber)" />
            Setlist ({setlist.length})
          </h3>
          {setlist.length === 0 ? (
            <p className="field-hint" style={{ marginBottom: 12 }}>No songs yet — build the set together.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
              {setlist.map((s, i) => (
                <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 12, background: 'var(--bg-elevated)', border: '1px solid var(--line)', borderRadius: 12, padding: '10px 14px' }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, opacity: 0.5, width: 22 }}>{i + 1}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{s.title}</div>
                    <div style={{ fontSize: 11, opacity: 0.6 }}>
                      {[s.artist, s.song_key ? `Key ${s.song_key}` : ''].filter(Boolean).join(' · ') || '—'}
                    </div>
                  </div>
                  <button className="btn-ghost" style={{ color: 'var(--venue-red)', padding: 6 }} onClick={() => handleDeleteSong(s.id)}>
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
          <form onSubmit={handleAddSong} style={{ display: 'flex', gap: 8 }}>
            <input
              value={songTitle}
              onChange={(e) => setSongTitle(e.target.value)}
              placeholder="Song title"
              style={{ flex: 2, minWidth: 0, background: 'var(--bg-soft)', border: '1px solid var(--line-strong)', color: 'var(--paper)', borderRadius: 8, padding: '10px 12px', fontSize: 13 }}
            />
            <input
              value={songArtist}
              onChange={(e) => setSongArtist(e.target.value)}
              placeholder="Artist"
              style={{ flex: 1, minWidth: 0, background: 'var(--bg-soft)', border: '1px solid var(--line-strong)', color: 'var(--paper)', borderRadius: 8, padding: '10px 12px', fontSize: 13 }}
            />
            <input
              value={songKey}
              onChange={(e) => setSongKey(e.target.value)}
              placeholder="Key"
              maxLength={4}
              style={{ width: 64, background: 'var(--bg-soft)', border: '1px solid var(--line-strong)', color: 'var(--paper)', borderRadius: 8, padding: '10px 12px', fontSize: 13 }}
            />
            <button className="btn btn-primary" disabled={addingSong || !songTitle.trim()} style={{ padding: '10px 14px' }}>
              <Plus size={16} />
            </button>
          </form>
        </div>
      )}

      {/* Availability (members only) */}
      {isActiveMember && (
        <div style={{ marginBottom: 24 }}>
          <h3 style={{ fontSize: 20, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
            <CalendarDays size={20} color="var(--amber)" />
            Who's free?
          </h3>
          <p className="field-hint" style={{ marginBottom: 12 }}>Tap your days to toggle free / busy. Green = free.</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {activeMembers.map((m) => {
              const mine = m.user_id === userId
              const days = availability[m.user_id] || {}
              return (
                <div key={m.user_id} style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line)', borderRadius: 12, padding: '10px 12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <AvatarCircle url={m.profile?.avatarUrl} name={m.profile?.name} swatch={m.profile?.swatch} size={24} />
                    <span style={{ fontSize: 13, fontWeight: 700 }}>{mine ? 'You' : m.profile?.name}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2 }}>
                    {fortnight.map((d) => {
                      const status = days[d.key] || 'free'
                      const busy = status === 'busy'
                      return (
                        <button
                          key={d.key}
                          type="button"
                          disabled={!mine}
                          onClick={() => handleToggleDay(d.key)}
                          title={`${d.dow} ${d.month} ${d.num} — ${status}${mine ? ' (tap to toggle)' : ''}`}
                          style={{
                            minWidth: 44,
                            padding: '6px 0',
                            borderRadius: 10,
                            border: busy ? '1px solid var(--venue-red)' : '1px solid rgba(76,175,80,0.5)',
                            background: busy ? 'rgba(193,68,60,0.2)' : 'rgba(76,175,80,0.15)',
                            color: busy ? 'var(--venue-red)' : '#4CAF50',
                            cursor: mine ? 'pointer' : 'default',
                            textAlign: 'center'
                          }}
                        >
                          <div style={{ fontSize: 9, textTransform: 'uppercase', opacity: 0.8 }}>{d.dow}</div>
                          <div style={{ fontSize: 14, fontWeight: 800 }}>{d.num}</div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Band Group Chat (members only) */}
      {isActiveMember && (
        <div style={{ marginBottom: 24 }}>
          <h3 style={{ fontSize: 20, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
            <MessageSquare size={20} color="var(--amber)" />
            Band Chat ({bandMessages.length})
          </h3>

          <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 20, overflow: 'hidden' }}>
            <div style={{ maxHeight: 320, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
              {loadingBandChat ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}>
                  <div className="spinner" style={{ width: 28, height: 28 }} />
                </div>
              ) : bandMessages.length === 0 ? (
                <p className="field-hint" style={{ textAlign: 'center', padding: '12px 0' }}>
                  No messages yet — say hello to the band! 👋
                </p>
              ) : (
                bandMessages.map((m) => {
                  const isMe = m.sender_id === userId
                  return (
                    <div key={m.id} style={{ display: 'flex', gap: 8, flexDirection: isMe ? 'row-reverse' : 'row', alignItems: 'flex-end' }}>
                      {!isMe && <AvatarCircle url={m.author?.avatarUrl} name={m.author?.name} swatch={m.author?.swatch} size={30} />}
                      <div style={{ maxWidth: '80%', display: 'flex', flexDirection: 'column', alignItems: isMe ? 'flex-end' : 'flex-start' }}>
                        {!isMe && (
                          <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 3 }}>{m.author?.name}</div>
                        )}
                        <div style={{
                          padding: '9px 13px',
                          borderRadius: 16,
                          borderBottomRightRadius: isMe ? 2 : 16,
                          borderBottomLeftRadius: !isMe ? 2 : 16,
                          background: isMe ? 'var(--amber)' : 'var(--bg-soft)',
                          color: isMe ? '#000' : 'var(--paper)',
                          fontSize: 14,
                          lineHeight: 1.4,
                          border: isMe ? 'none' : '1px solid var(--line)'
                        }}>
                          {m.text}
                        </div>
                        <div style={{ fontSize: 9, opacity: 0.35, marginTop: 3 }}>
                          {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            <form
              onSubmit={handleSendBandMessage}
              style={{ padding: '12px 14px', borderTop: '1px solid var(--line)', display: 'flex', gap: 10, alignItems: 'center', background: 'var(--bg-soft)' }}
            >
              <input
                placeholder={`Message ${band.name}...`}
                value={newBandMessage}
                onChange={(e) => setNewBandMessage(e.target.value)}
                style={{ flex: 1, marginBottom: 0, borderRadius: 20 }}
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!newBandMessage.trim() || sendingBandChat}
                style={{ width: 42, height: 42, borderRadius: '50%', padding: 0, minWidth: 'auto', flexShrink: 0 }}
              >
                <Send size={17} />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Invite Member Modal */}
      {showInviteModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(6px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 24, padding: 24, width: '100%', maxWidth: 440, maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ fontSize: 20, fontWeight: 900 }}>Add Band Member</h3>
              <button className="btn-ghost" onClick={() => setShowInviteModal(false)}><X size={20} /></button>
            </div>

            <form onSubmit={handleInvite}>
              <div className="field">
                <label>Select Musician</label>
                <div style={{ position: 'relative', marginBottom: 8 }}>
                  <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', opacity: 0.4 }} />
                  <input
                    placeholder="Search musician by name..."
                    value={searchMusician}
                    onChange={e => setSearchMusician(e.target.value)}
                    style={{ paddingLeft: 36, marginBottom: 0, fontSize: 13 }}
                  />
                </div>

                <div style={{ maxHeight: 160, overflowY: 'auto', border: '1px solid var(--line)', borderRadius: 12, background: 'var(--bg-soft)' }}>
                  {filteredMusicians.length === 0 ? (
                    <div style={{ padding: 12, fontSize: 12, opacity: 0.6, textAlign: 'center' }}>No musicians found</div>
                  ) : (
                    filteredMusicians.map(m => (
                      <div
                        key={m.id}
                        onClick={() => setTargetUserId(m.id)}
                        style={{
                          padding: '10px 12px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          cursor: 'pointer',
                          background: targetUserId === m.id ? 'rgba(242, 169, 59, 0.2)' : 'transparent',
                          borderBottom: '1px solid var(--line)'
                        }}
                      >
                        <AvatarCircle url={m.avatarUrl} name={m.name} swatch={m.swatch} size={32} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: 13 }}>{m.name}</div>
                          <div style={{ fontSize: 11, opacity: 0.6 }}>{m.instruments?.join(', ')}</div>
                        </div>
                        {targetUserId === m.id && <Check size={16} color="var(--amber)" />}
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="field" style={{ marginTop: 16 }}>
                <label>Role in Band *</label>
                <input
                  required
                  value={role}
                  onChange={e => setRole(e.target.value)}
                  placeholder="E.g. Drummer, Lead Vocalist, Rhythm Guitar"
                />
              </div>

              {error && <p className="field-hint" style={{ color: 'var(--venue-red)', marginBottom: 12 }}>{error}</p>}

              <button type="submit" className="btn btn-primary btn-block" disabled={inviting || !targetUserId || !role.trim()}>
                {inviting ? 'Inviting...' : 'Send Invitation'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Edit Band Modal */}
      {showEditModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(6px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 24, padding: 24, width: '100%', maxWidth: 440, maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ fontSize: 20, fontWeight: 900 }}>Edit Band</h3>
              <button className="btn-ghost" onClick={() => setShowEditModal(false)}><X size={20} /></button>
            </div>

            <form onSubmit={handleSaveBand}>
              <div className="field">
                <label>Band Photo</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div style={{ width: 64, height: 64, borderRadius: 16, background: editImagePreview ? `url(${editImagePreview}) center/cover` : 'rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid var(--line)' }}>
                    {!editImagePreview && <Users size={24} color="var(--amber)" />}
                  </div>
                  <label className="btn btn-outline" style={{ cursor: 'pointer', fontSize: 13, padding: '8px 14px' }}>
                    <Camera size={14} /> Change Photo
                    <input type="file" accept="image/*" onChange={handleEditImageSelect} style={{ display: 'none' }} />
                  </label>
                </div>
              </div>

              <div className="field">
                <label>Band Name *</label>
                <input required value={editName} onChange={e => setEditName(e.target.value)} placeholder="Band name" />
              </div>

              <div className="field">
                <label>Genre</label>
                <select value={editGenre} onChange={e => setEditGenre(e.target.value)} style={{ width: '100%', background: 'var(--bg-soft)', color: 'var(--paper)', borderRadius: 8, padding: '12px 14px', border: '1px solid var(--line-strong)' }}>
                  {GENRES.map(g => <option key={g} value={g} style={{ background: 'var(--bg-soft)' }}>{g}</option>)}
                </select>
              </div>

              <div className="field">
                <label>Band Status</label>
                <select value={editStatus} onChange={e => setEditStatus(e.target.value)} style={{ width: '100%', background: 'var(--bg-soft)', color: 'var(--paper)', borderRadius: 8, padding: '12px 14px', border: '1px solid var(--line-strong)' }}>
                  {BAND_STATUSES.map(s => <option key={s} value={s} style={{ background: 'var(--bg-soft)' }}>{s}</option>)}
                </select>
              </div>

              <div className="field">
                <label>Location</label>
                <input value={editLocation} onChange={e => setEditLocation(e.target.value)} placeholder="E.g. Austin, TX" />
              </div>

              <div className="field">
                <label>Bio / Description</label>
                <textarea value={editBio} onChange={e => setEditBio(e.target.value)} placeholder="Tell us about the band..." rows={3} />
              </div>

              {editError && <p className="field-hint" style={{ color: 'var(--venue-red)', marginBottom: 12 }}>{editError}</p>}

              <button type="submit" className="btn btn-primary btn-block" disabled={savingBand || !editName.trim()}>
                {savingBand ? 'Saving...' : 'Save changes'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
