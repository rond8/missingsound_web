import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, Mail, Check, X, Shield } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import AvatarCircle from '../components/AvatarCircle.jsx'

export default function Invitations() {
  const navigate = useNavigate()
  const { fetchMyInvitations, respondToInvite } = useApp()
  const [invites, setInvites] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadInvites()
  }, [])

  async function loadInvites() {
    setLoading(true)
    const data = await fetchMyInvitations()
    setInvites(data || [])
    setLoading(false)
  }

  async function handleResponse(id, status) {
    if (window.confirm(`Are you sure you want to ${status} this invitation?`)) {
      const res = await respondToInvite(id, status)
      if (res.success) {
        setInvites(prev => prev.map(inv => inv.id === id ? { ...inv, status } : inv))
      } else {
        alert(res.error)
      }
    }
  }

  return (
    <div className="app-screen">
      <div className="section-title">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn btn-ghost" onClick={() => navigate(-1)} style={{ padding: 4 }}>
            <ChevronLeft size={24} />
          </button>
          <h2>Official Invites</h2>
        </div>
      </div>

      {loading ? (
        <div className="empty-state">
          <div className="spinner" style={{ width: 40, height: 40 }} />
        </div>
      ) : invites.length === 0 ? (
        <div className="empty-state">
          <Mail size={48} style={{ opacity: 0.2, marginBottom: 16 }} />
          <h3>No invitations</h3>
          <p>You haven't received any official invites yet.</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {invites.map(invite => (
            <div
              key={invite.id}
              style={{
                padding: 20,
                background: 'var(--bg-elevated)',
                borderRadius: 24,
                border: invite.status === 'pending' ? '1px solid var(--amber)' : '1px solid var(--line-strong)',
                opacity: invite.status === 'pending' ? 1 : 0.7
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                <div style={{ position: 'relative' }}>
                  <AvatarCircle
                    url={invite.profiles?.avatarUrl}
                    name={invite.profiles?.name}
                    swatch={invite.profiles?.swatch}
                    size={40}
                  />
                  <div style={{ position: 'absolute', bottom: -2, right: -2, background: 'var(--amber)', borderRadius: '50%', padding: 2 }}>
                    <Shield size={10} color="#000" />
                  </div>
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{invite.profiles?.name}</div>
                  <div style={{ fontSize: 11, opacity: 0.6 }}>Official Administrator</div>
                </div>
              </div>

              <div style={{ background: 'rgba(255,255,255,0.05)', padding: 16, borderRadius: 16, marginBottom: 20, fontSize: 14, lineHeight: 1.5 }}>
                {invite.message}
              </div>

              {invite.status === 'pending' ? (
                <div style={{ display: 'flex', gap: 12 }}>
                  <button
                    className="btn btn-block"
                    onClick={() => handleResponse(invite.id, 'rejected')}
                    style={{ background: 'rgba(255, 77, 77, 0.1)', color: 'var(--venue-red)', border: 'none' }}
                  >
                    <X size={18} /> Reject
                  </button>
                  <button
                    className="btn btn-primary btn-block"
                    onClick={() => handleResponse(invite.id, 'accepted')}
                  >
                    <Check size={18} /> Accept
                  </button>
                </div>
              ) : (
                <div style={{ textAlign: 'center', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, fontSize: 12, color: invite.status === 'accepted' ? 'var(--amber)' : 'var(--venue-red)' }}>
                  Invitation {invite.status}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
