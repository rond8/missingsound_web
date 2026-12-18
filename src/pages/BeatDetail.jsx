import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useState } from 'react'
import { ArrowLeft, Trash2, Music, RotateCcw, CheckCircle2, HandCoins } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import AvatarCircle from '../components/AvatarCircle.jsx'
import ShareButton from '../components/ShareButton.jsx'
import { beatPrice } from './Beats.jsx'

export default function BeatDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { beats, session, markBeatSold, deleteBeat, expressBeatInterest } = useApp()
  const beat = beats.find((b) => b.id === id)
  const [working, setWorking] = useState(false)
  const [interest, setInterest] = useState(null)

  if (!beat) return <Navigate to="/beats" replace />

  const isOwner = beat.producerId === session?.user?.id

  async function handleSoldToggle() {
    if (working) return
    setWorking(true)
    await markBeatSold(id, !beat.isSold)
    setWorking(false)
  }

  async function handleDelete() {
    if (!window.confirm('Delete this beat? This can\'t be undone.')) return
    setWorking(true)
    const { error } = await deleteBeat(id)
    setWorking(false)
    if (!error) navigate('/beats')
  }

  async function handleInterest() {
    setInterest(null)
    const res = await expressBeatInterest(beat)
    setInterest(res.success ? 'sent' : (res.error || 'Could not send. Try again.'))
  }

  return (
    <div className="app-screen">
      <button className="btn btn-ghost" onClick={() => navigate('/beats')} style={{ padding: 4, marginBottom: 12 }}>
        <ArrowLeft size={22} />
      </button>

      <div style={{ position: 'relative', borderRadius: 20, overflow: 'hidden', border: '1px solid var(--line-strong)', background: '#000', marginBottom: 16 }}>
        {beat.audioUrl ? (
          <audio controls style={{ width: '100%', height: 60, display: 'block', background: '#000' }} src={beat.audioUrl} />
        ) : (
          <div style={{ width: '100%', height: 60, background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Music size={24} style={{ opacity: 0.25 }} />
          </div>
        )}
        {beat.isSold && <span style={{ position: 'absolute', top: 12, left: 12, background: 'rgba(193,68,60,.8)', color: '#fff', fontSize: 11, fontWeight: 900, padding: '2px 10px', borderRadius: 999 }}>SOLD</span>}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
        <h2 style={{ fontSize: 22, flex: 1, minWidth: 0 }}>{beat.title}</h2>
        <ShareButton title={beat.title} text={`${beatPrice(beat)} · ${beat.genre || 'Beat'}`} />
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
        <span className="chip selected">{beatPrice(beat)}</span>
        {beat.genre && <span className="chip">{beat.genre}</span>}
        {beat.bpm && <span className="chip">{beat.bpm} BPM</span>}
        {beat.mood && <span className="chip">{beat.mood}</span>}
        {beat.isSold && <span className="chip" style={{ borderColor: 'var(--venue-red)', color: 'var(--venue-red)' }}>SOLD</span>}
      </div>

      <div className="field-hint" style={{ marginBottom: 14 }}>
        {beat.producerName} · {beat.postedAgo}
      </div>

      <Link
        to={isOwner ? '/profile' : `/profile/${beat.producerId}`}
        style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14, padding: 14, background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 16, textDecoration: 'none', color: 'inherit' }}
      >
        <AvatarCircle url={beat.producerAvatar} name={beat.producerName} swatch={beat.producerSwatch} size={44} />
        <div>
          <div style={{ fontWeight: 800, fontSize: 14 }}>{isOwner ? `${profile?.name || beat.producerName} (you)` : beat.producerName}</div>
          <div className="field-hint" style={{ fontSize: 12 }}>Producer — view profile</div>
        </div>
      </Link>

      {!isOwner && !beat.isSold && (
        <button className="btn btn-primary btn-block" style={{ marginBottom: 10 }} disabled={interest === 'sent'} onClick={handleInterest}>
          <HandCoins size={16} /> {interest === 'sent' ? 'Interest sent ✓' : "I'm interested"}
        </button>
      )}
      {interest && interest !== 'sent' && (
        <p className="field-hint" style={{ color: 'var(--venue-red)', marginBottom: 8 }}>{interest}</p>
      )}
      {interest === 'sent' && (
        <p className="field-hint" style={{ marginBottom: 10 }}>The producer got your message. DM to agree on lease or exclusive rights.</p>
      )}

      {isOwner && (
        <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
          <button className="btn btn-outline" style={{ flex: 1 }} disabled={working} onClick={handleSoldToggle}>
            {beat.isSold ? <><RotateCcw size={15} /> Relist</> : <><CheckCircle2 size={15} /> Mark sold</>}
          </button>
          <button className="btn btn-ghost" style={{ flex: 1, color: 'var(--venue-red)' }} disabled={working} onClick={handleDelete}>
            <Trash2 size={15} /> Delete
          </button>
        </div>
      )}

      <p className="field-hint" style={{ fontSize: 11 }}>
        Stay safe: agree on lease vs exclusive rights before paying. No in-app payments — transfer files privately after the deal.
      </p>
    </div>
  )
}
