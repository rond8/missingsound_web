import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useState } from 'react'
import { ArrowLeft, Trash2, Guitar, CheckCircle2, RotateCcw, HandCoins } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import AvatarCircle from '../components/AvatarCircle.jsx'
import ShareButton from '../components/ShareButton.jsx'
import { gearBadge, peso } from './Gear.jsx'

export default function GearDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { gearListings, session, profile, markGearSold, deleteGearListing, expressGearInterest } = useApp()
  const item = gearListings.find((g) => g.id === id)
  const [working, setWorking] = useState(false)
  const [interest, setInterest] = useState(null) // null | 'sent' | error string

  if (!item) return <Navigate to="/gear" replace />

  const isOwner = item.sellerId === session?.user?.id

  async function handleSoldToggle() {
    if (working) return
    setWorking(true)
    await markGearSold(id, !item.isSold)
    setWorking(false)
  }

  async function handleDelete() {
    if (!window.confirm('Delete this listing? This can\'t be undone.')) return
    setWorking(true)
    const { error } = await deleteGearListing(id)
    setWorking(false)
    if (!error) navigate('/gear')
  }

  async function handleInterest() {
    setInterest(null)
    const res = await expressGearInterest(item)
    setInterest(res.success ? 'sent' : (res.error || 'Could not send. Try again.'))
  }

  return (
    <div className="app-screen">
      <button className="btn btn-ghost" onClick={() => navigate('/gear')} style={{ padding: 4, marginBottom: 12 }}>
        <ArrowLeft size={22} />
      </button>

      {item.photoUrl ? (
        <img
          src={item.photoUrl}
          alt={item.title}
          style={{ width: '100%', maxHeight: 320, objectFit: 'cover', borderRadius: 20, border: '1px solid var(--line-strong)', background: '#000' }}
        />
      ) : (
        <div style={{ width: '100%', height: 180, borderRadius: 20, background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Guitar size={56} style={{ opacity: 0.25 }} />
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
        <h2 style={{ fontSize: 24, flex: 1, minWidth: 0 }}>{item.title}</h2>
        <ShareButton title={item.title} text={`${gearBadge(item)} · ${item.condition}`} />
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
        <span className="chip selected">{gearBadge(item)}</span>
        <span className="chip">{item.condition}</span>
        <span className="chip">{item.category}</span>
        {item.isSold && <span className="chip" style={{ borderColor: 'var(--venue-red)', color: 'var(--venue-red)' }}>SOLD</span>}
      </div>

      {(item.listingType === 'trade' || item.listingType === 'either') && item.tradeFor && (
        <p style={{ marginTop: 12, fontSize: 14 }}>
          <strong>Open to trade for:</strong> {item.tradeFor}
        </p>
      )}

      <div className="field-hint" style={{ marginTop: 8 }}>
        {item.location ? `${item.location} · ` : ''}{item.postedAgo}
      </div>

      {item.description && (
        <p style={{ marginTop: 12, fontSize: 14, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{item.description}</p>
      )}

      <Link
        to={isOwner ? '/profile' : `/profile/${item.sellerId}`}
        style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 18, padding: 14, background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 16, textDecoration: 'none', color: 'inherit' }}
      >
        <AvatarCircle url={item.sellerAvatar} name={item.sellerName} swatch={item.sellerSwatch} size={44} />
        <div>
          <div style={{ fontWeight: 800, fontSize: 14 }}>{isOwner ? `${profile?.name || item.sellerName} (you)` : item.sellerName}</div>
          <div className="field-hint" style={{ fontSize: 12 }}>Seller — view profile</div>
        </div>
      </Link>

      {!isOwner && !item.isSold && (
        <button className="btn btn-primary btn-block" style={{ marginTop: 14 }} disabled={interest === 'sent'} onClick={handleInterest}>
          <HandCoins size={16} /> {interest === 'sent' ? 'Interest sent ✓' : "I'm interested"}
        </button>
      )}
      {interest && interest !== 'sent' && (
        <p className="field-hint" style={{ color: 'var(--venue-red)', marginTop: 8 }}>{interest}</p>
      )}
      {interest === 'sent' && (
        <p className="field-hint" style={{ marginTop: 8 }}>The seller got your message. Arrange a public meet-up to test it.</p>
      )}

      {isOwner && (
        <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
          <button className="btn btn-outline" style={{ flex: 1 }} disabled={working} onClick={handleSoldToggle}>
            {item.isSold ? <><RotateCcw size={15} /> Relist</> : <><CheckCircle2 size={15} /> Mark sold</>}
          </button>
          <button className="btn btn-ghost" style={{ flex: 1, color: 'var(--venue-red)' }} disabled={working} onClick={handleDelete}>
            <Trash2 size={15} /> Delete
          </button>
        </div>
      )}

      <p className="field-hint" style={{ fontSize: 11, marginTop: 14 }}>
        Stay safe: meet in public, test the gear before paying{peso(item.price) ? ` ${peso(item.price)}` : ''}, and never send deposits or OTPs.
      </p>
    </div>
  )
}
